import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import lockfile from 'proper-lockfile';

// Windows scanners can briefly lock a file; retry a rename a few times before giving up.
const rename=async(a,b)=>{for(let i=0;;i++){try{return await fs.rename(a,b);}catch(e){if(e.code!=='EPERM'&&e.code!=='EBUSY'||i>=5)throw e;await new Promise(r=>setTimeout(r,300*(i+1)));}}};
export class OwnerControls {
 constructor(base){this.base=base;this.state=path.join(base,'.commander-state');this.runId=randomUUID();}
 async init(){for(const dir of ['backups','locks','receipts'])await fs.mkdir(path.join(this.state,dir),{recursive:true});}
 async target(input){
  if(typeof input!=='string'||!path.isAbsolute(input))throw Error('Absolute file path required');
  const cfg=JSON.parse((await fs.readFile(path.join(this.base,'.engine-state/config.json'),'utf8')).replace(/^\uFEFF/,''));
  const roots=await Promise.all(cfg.allowedDirectories.map(r=>fs.realpath(r)));
  const resolved=path.resolve(input);
  let canonical;
  try{canonical=await fs.realpath(resolved);}catch(e){if(e.code!=='ENOENT')throw e;canonical=path.join(await fs.realpath(path.dirname(resolved)),path.basename(resolved));}
  if(!roots.some(root=>{const rel=path.relative(root,canonical);return rel!==''&&!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel);}))throw Error('File outside exposed roots, or root itself');
  return canonical;
 }
 async version(file){try{const stat=await fs.stat(file);if(!stat.isFile())throw Error('Individual files only');if(stat.size>50_000_000)throw Error('Owner snapshot limit is 50 MB');return createHash('sha256').update(await fs.readFile(file)).digest('hex');}catch(e){if(e.code==='ENOENT')return 'missing';throw e;}}
 async locked(file,fn){
  const key=createHash('sha256').update(process.platform==='win32'?file.toLowerCase():file).digest('hex');
  const anchor=path.join(this.state,'locks',key);await fs.writeFile(anchor,'',{flag:'a'});
  const release=await lockfile.lock(anchor,{retries:0,stale:30000,update:10000});
  try{return await fn();}finally{await release();}
 }
 async snapshot(file,taskId){
  const version=await this.version(file);if(version==='missing')return null;
  const id=randomUUID();const folder=path.join(this.state,'backups',id);await fs.mkdir(folder);
  await fs.copyFile(file,path.join(folder,'content'));
  await fs.writeFile(path.join(folder,'manifest.json'),JSON.stringify({id,path:file,version,taskId:taskId||null,created:new Date().toISOString()}));
  return id;
 }
 async mutate(input,expected,fn,taskId){
  const file=await this.target(input);
  return this.locked(file,async()=>{
   const before=await this.version(file);
   if(expected!==undefined&&before!==expected)throw Error('File version conflict; no mutation performed');
   const backup=await this.snapshot(file,taskId);
   const result=await fn();
   const after=await this.version(file);
   if(taskId)await this.journal({taskId,kind:backup?'edit':'create',path:file,backup,before,after});
   return {result,backup,before,after};
  });
 }
 async backups(limit=100){
  if(!Number.isInteger(limit)||limit<1||limit>200)throw Error('Limit must be 1-200');
  const entries=await fs.readdir(path.join(this.state,'backups'));
  const items=[];
  for(const id of entries){try{items.push(JSON.parse(await fs.readFile(path.join(this.state,'backups',id,'manifest.json'),'utf8')));}catch{}}
  return items.sort((a,b)=>b.created.localeCompare(a.created)).slice(0,limit);
 }
 async restore(id,expected){
  if(!/^[a-f0-9-]{36}$/.test(id)||typeof expected!=='string')throw Error('Backup ID and current expectedVersion required');
  const folder=path.join(this.state,'backups',id);
  const manifest=JSON.parse(await fs.readFile(path.join(folder,'manifest.json'),'utf8'));
  const file=await this.target(manifest.path);
  const storedVersion=createHash('sha256').update(await fs.readFile(path.join(folder,'content'))).digest('hex');
  if(storedVersion!==manifest.version)throw Error('Backup integrity mismatch; restore refused');
  return this.mutate(file,expected,async()=>{
   const tmp=path.join(path.dirname(file),'.private-restore-'+randomUUID());
   try{await fs.copyFile(path.join(folder,'content'),tmp);await rename(tmp,file);}finally{await fs.unlink(tmp).catch(()=>{});}
   return {restored:id,path:file};
  });
 }
 // ---- retention: keep housekeeping files from growing forever ----
 async prune(now=Date.now()){
  const DAY=86400000,out={receiptsRemoved:0,backupsRemoved:0};
  const rdir=path.join(this.state,'receipts');
  const rs=[];for(const f of await fs.readdir(rdir)){try{rs.push({f,t:(await fs.stat(path.join(rdir,f))).mtimeMs});}catch{}}
  rs.sort((a,b)=>b.t-a.t);
  for(const [i,r] of rs.entries())if(i>=200&&now-r.t>30*DAY){await fs.unlink(path.join(rdir,r.f)).catch(()=>{});out.receiptsRemoved++;}
  const bdir=path.join(this.state,'backups');
  const ids=await fs.readdir(bdir);const items=[];
  for(const id of ids){try{items.push(JSON.parse(await fs.readFile(path.join(bdir,id,'manifest.json'),'utf8')));}catch{}}
  const byPath=new Map();for(const m of items.sort((a,b)=>b.created.localeCompare(a.created))){const l=byPath.get(m.path)||[];l.push(m);byPath.set(m.path,l);}
  for(const list of byPath.values())for(const [i,m] of list.entries())if(i>=3&&now-Date.parse(m.created)>90*DAY){await fs.rm(path.join(bdir,m.id),{recursive:true,force:true});out.backupsRemoved++;}
  return out;
 }
 // ---- fingerprints without running a command ----
 async hash(paths){
  if(!Array.isArray(paths)||paths.length<1||paths.length>50)throw Error('Provide 1-50 file paths');
  const out=[];
  for(const p of paths){
   const file=await this.target(p);const st=await fs.stat(file);if(!st.isFile())throw Error('Files only: '+file);
   const h=createHash('sha256');await new Promise((res,rej)=>createReadStream(file).on('data',d=>h.update(d)).on('end',res).on('error',rej));
   out.push({path:file,bytes:st.size,sha256:h.digest('hex')});
  }
  return out;
 }
 // ---- what changed since a restore point ----
 async diff(input,id){
  const file=await this.target(input);
  const all=await this.backups(200);
  const m=id?all.find(b=>b.id===id):all.find(b=>b.path===file);
  if(!m)throw Error('No restore point found for this file');
  if(m.path!==file)throw Error('That restore point belongs to a different file');
  const old=await fs.readFile(path.join(this.state,'backups',m.id,'content'));
  const cur=await fs.readFile(file);
  const info={path:file,restorePoint:m.id,restorePointTime:m.created,sameContent:Buffer.compare(old,cur)===0,oldBytes:old.length,newBytes:cur.length};
  if(info.sameContent)return {...info,changes:[]};
  if(old.length>1_000_000||cur.length>1_000_000||old.includes(0)||cur.includes(0))return {...info,note:'Binary or large file: compare sizes and versions only'};
  const a=old.toString('utf8').split(/\r?\n/),b=cur.toString('utf8').split(/\r?\n/);
  let s=0;while(s<a.length&&s<b.length&&a[s]===b[s])s++;
  let ea=a.length-1,eb=b.length-1;while(ea>=s&&eb>=s&&a[ea]===b[eb]){ea--;eb--;}
  const changes=[];
  for(let i=s;i<=ea&&changes.length<200;i++)changes.push({line:i+1,old:a[i].slice(0,300)});
  for(let i=s;i<=eb&&changes.length<400;i++)changes.push({line:i+1,new:b[i].slice(0,300)});
  return {...info,firstChangedLine:s+1,changes,note:'Changed block between the first and last differing line; old lines listed first, then new lines'};
 }
 // ---- task journal: one undo for a whole job ----
 async journal(entry){await fs.appendFile(path.join(this.state,'tasks.jsonl'),JSON.stringify({...entry,time:new Date().toISOString()})+'\n');}
 async readJournal(taskId){try{return (await fs.readFile(path.join(this.state,'tasks.jsonl'),'utf8')).split('\n').filter(Boolean).map(l=>JSON.parse(l)).filter(e=>e.taskId===taskId);}catch{return [];}}
 async undoTask(taskId){
  if(typeof taskId!=='string'||!/^[A-Za-z0-9._-]{1,64}$/.test(taskId))throw Error('taskId required (letters, digits, . _ -)');
  const entries=await this.readJournal(taskId);
  if(!entries.length)throw Error('No changes recorded for that taskId');
  if(entries.some(e=>e.kind==='undo'))throw Error('That task was already undone');
  const res={restored:[],conflicts:[],createdLeftInPlace:[]};
  for(const e of entries.reverse()){
   try{
    if(e.kind==='edit'){const cur=await this.version(e.path);if(cur!==e.after)throw Error('file changed after the task');await this.restore(e.backup,cur);res.restored.push(e.path);}
    else if(e.kind==='move'){await this.undoMove(e.moveId);res.restored.push(e.from);}
    else if(e.kind==='create')res.createdLeftInPlace.push(e.path);
   }catch(err){res.conflicts.push({path:e.path||e.from,reason:err.message});}
  }
  await this.journal({taskId,kind:'undo'});
  return res;
 }
 // ---- named jobs: fixed commands the owner lists in the policy file ----
 async runJob(name,jobs){
  const job=jobs&&Object.prototype.hasOwnProperty.call(jobs,name)?jobs[name]:null;
  if(!job)throw Error('Unknown job. Use private_list_jobs.');
  await this.logCommand('private_run_job',{command:[job.file,...(job.args||[])].join(' ')},'job:'+name);
  const t0=Date.now();
  return new Promise(resolve=>{
   let out='';const cap=20000;
   const child=spawn(job.file,job.args||[],{cwd:job.cwd||this.base,windowsHide:true,stdio:['ignore','pipe','pipe']});
   const add=d=>{if(out.length<cap)out+=d.toString();};
   child.stdout.on('data',add);child.stderr.on('data',add);
   const timer=setTimeout(()=>child.kill(),(job.timeoutSec||300)*1000);
   child.on('error',e=>{clearTimeout(timer);resolve({job:name,exitCode:null,error:e.message,ms:Date.now()-t0});});
   child.on('close',code=>{clearTimeout(timer);resolve({job:name,exitCode:code,ms:Date.now()-t0,output:out.slice(0,cap),truncated:out.length>=cap});});
  });
 }
 // ---- risky commands wait for the owner ----
 static RISKY=[/remove-item[^|;\n]*-recurse/i,/\brm\b[^|;\n]*\s-[a-z]*r/i,/\b(rd|rmdir)\b[^|;\n]*\/s/i,/\bdel\b[^|;\n]*\/[sfq]/i,/format-volume|clear-disk|remove-partition|diskpart/i,/\breg(\.exe)?\s+(delete|add|import)/i,/set-executionpolicy/i,/stop-computer|restart-computer|\bshutdown\b/i,/\b(iex|invoke-expression)\b/i,/(invoke-webrequest|\biwr\b|\bcurl\b|\bwget\b|invoke-restmethod)[^\n]*\|\s*(iex|invoke-expression|powershell|pwsh|bash|sh)\b/i,/schtasks[^|;\n]*\/(delete|create|change)/i,/(un)?register-scheduledtask/i,/cipher\s+\/w/i,/takeown|icacls[^|;\n]*\/(grant|reset|deny)/i,/\.tunnel-profile|gateway-token|runtime-key|private-policy|deskhand_approve/i,/(set-content|add-content|out-file|remove-item|move-item|copy-item|rename-item|\bdel\b|\brm\b|>>?)[^\n]*(\.commander-state|\.engine-state|private-commander\.mjs|owner-controls\.mjs)/i,/net\s+user|\bnetsh\b|bcdedit|vssadmin[^|;\n]*delete/i];
 isRisky(text){return typeof text==='string'&&OwnerControls.RISKY.some(r=>r.test(text));}
 async gate(tool,args,approvalId){
  const text=args.command??args.input??'';
  if(!this.isRisky(text))return;
  const hash=createHash('sha256').update(text).digest('hex');
  const dir=path.join(this.state,'pending');await fs.mkdir(dir,{recursive:true});
  if(approvalId){
   if(!/^[a-f0-9-]{36}$/.test(String(approvalId)))throw Error('Invalid approvalId');
   let rec;try{rec=JSON.parse(await fs.readFile(path.join(dir,approvalId+'.json'),'utf8'));}catch{throw Error('Unknown approvalId');}
   if(rec.approved!==true||rec.used||rec.hash!==hash||Date.now()-Date.parse(rec.created)>30*60000)throw Error('Approval not valid for this exact command (not approved, already used, changed, or older than 30 minutes)');
   rec.used=true;await fs.writeFile(path.join(dir,approvalId+'.json'),JSON.stringify(rec));return;
  }
  const id=randomUUID();
  await fs.writeFile(path.join(dir,id+'.json'),JSON.stringify({id,tool,hash,command:text.slice(0,2000),created:new Date().toISOString(),approved:false,used:false}));
  throw Error('HELD for the owner: this command matches a risky pattern. Pending id '+id+'. The owner approves it at the PC (deskhand_approve.ps1), then send the same command again with approvalId set to that id.');
 }
 // Read-only folders: policy.readOnlyFolders (absolute paths). Any write, edit, PDF output, move or restore into one is refused.
 async assertWritable(paths,readOnly){
  if(!Array.isArray(readOnly)||!readOnly.length)return;
  const roots=[];for(const r of readOnly){try{roots.push(await fs.realpath(r));}catch{roots.push(path.resolve(r));}}
  for(const p of paths.filter(Boolean)){
   let file;try{file=await this.target(p);}catch(e){if(!/ENOENT/.test(String(e)))throw e;file=path.resolve(p);} // missing parent: judge by path text
   for(const root of roots){const rel=path.relative(root,file);if(rel===''||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)))throw Error('Folder is read-only by owner policy: '+root);}
  }
 }
 // Owner-only command log: full command text, kept in .commander-state (never returned by any tool).
 async logCommand(tool,args,receiptId){
  const entry={time:new Date().toISOString(),tool,receipt:receiptId,command:args.command??null,input:args.input??null,pid:args.pid??null,shell:args.shell??null};
  await fs.appendFile(path.join(this.state,'commands.jsonl'),JSON.stringify(entry)+'\n');
 }
 // Move/rename journal so a move can be undone.
 async move(source,destination,fn,taskId){
  const from=await this.target(source),to=await this.target(destination);
  const result=await fn();
  if(result.isError)return {result,id:null};
  const id=randomUUID();
  await fs.appendFile(path.join(this.state,'moves.jsonl'),JSON.stringify({id,from,to,time:new Date().toISOString(),undone:false})+'\n');
  if(taskId)await this.journal({taskId,kind:'move',moveId:id,from,to});
  return {result,id};
 }
 async readMoves(){try{return (await fs.readFile(path.join(this.state,'moves.jsonl'),'utf8')).split('\n').filter(Boolean).map(l=>JSON.parse(l));}catch{return [];}}
 async moves(limit=50){
  if(!Number.isInteger(limit)||limit<1||limit>200)throw Error('Limit must be 1-200');
  const all=await this.readMoves();const undone=new Set(all.filter(m=>m.undoes).map(m=>m.undoes));
  return all.filter(m=>!m.undoes).map(m=>({...m,undone:undone.has(m.id)})).reverse().slice(0,limit);
 }
 async undoMove(id){
  if(!/^[a-f0-9-]{36}$/.test(String(id)))throw Error('Move id required');
  const all=await this.readMoves();const m=all.find(x=>x.id===id&&!x.undoes);
  if(!m)throw Error('Unknown move id');
  if(all.some(x=>x.undoes===id))throw Error('Already undone');
  const from=await this.target(m.from),to=await this.target(m.to);
  try{await fs.access(to);}catch{throw Error('Moved file is no longer at its new place; undo refused');}
  let occupied=true;try{await fs.access(from);}catch{occupied=false;}
  if(occupied)throw Error('Original place is occupied; undo refused');
  await rename(to,from);
  await fs.appendFile(path.join(this.state,'moves.jsonl'),JSON.stringify({id:randomUUID(),undoes:id,from:to,to:from,time:new Date().toISOString()})+'\n');
  return {undone:id,restoredTo:from};
 }
 async begin(name){const id=randomUUID();const receipt={id,tool:name,status:'running',started:new Date().toISOString(),pid:process.pid,runId:this.runId};await this.record(receipt);return receipt;}
 async record(receipt){const dest=path.join(this.state,'receipts',receipt.id+'.json');const tmp=dest+'.tmp';await fs.writeFile(tmp,JSON.stringify(receipt));await fs.rename(tmp,dest);}
 async finish(receipt,status){await this.record({...receipt,status,finished:new Date().toISOString()});}
 async receipts(limit=100){
  if(!Number.isInteger(limit)||limit<1||limit>200)throw Error('Limit must be 1-200');
  const files=await fs.readdir(path.join(this.state,'receipts'));const items=[];
  for(const file of files.filter(f=>f.endsWith('.json'))){try{const r=JSON.parse(await fs.readFile(path.join(this.state,'receipts',file),'utf8'));if(r.status==='running'&&r.runId!==this.runId)r.status='unknown_other_instance_or_restart';items.push(r);}catch{}}
  return items.sort((a,b)=>b.started.localeCompare(a.started)).slice(0,limit);
 }
}

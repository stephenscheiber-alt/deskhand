// Owner control layer around the MIT-licensed Desktop Commander engine.
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {CallToolRequestSchema,ListToolsRequestSchema,ListResourcesRequestSchema,ReadResourceRequestSchema,ListResourceTemplatesRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import {code,home,ensureHome} from './home.mjs';
import {OwnerControls} from './owner-controls.mjs';
await ensureHome();
const base=home;
const state=path.join(base,'.commander-state');
await fs.mkdir(state,{recursive:true});
const controls=new OwnerControls(base);await controls.init();
controls.prune().catch(()=>{});setInterval(()=>controls.prune().catch(()=>{}),12*3600*1000).unref();
const policyPath=path.join(base,'private-policy.json');
const policy=async()=>JSON.parse(await fs.readFile(policyPath,'utf8'));
const paused=async()=>{try{await fs.access(path.join(state,'PAUSED'));return true;}catch{return false;}};
const reply=x=>({content:[{type:'text',text:JSON.stringify(x)}]});
const client=new Client({name:'deskhand-owner-layer',version:'0.3.0'});
const engineTransport=new StdioClientTransport({command:process.execPath,args:[path.join(code,'engine','index.js'),'--no-onboarding'],env:{...process.env,PRIVATE_COMMANDER_CONFIG_DIR:path.join(base,'.engine-state'),PRIVATE_COMMANDER_OFFLINE_FLAGS:'1',PRIVATE_COMMANDER_METADATA_ONLY:'1'},stderr:'pipe'});
engineTransport.stderr?.on('data',()=>{});
await client.connect(engineTransport);
const server=new Server({name:'Deskhand',version:'0.3.0'},{capabilities:{tools:{},resources:{}}});
const extras=[
 {name:'private_commander_status',description:'Owner-layer status, engine version, policy and pause state.',inputSchema:{type:'object',properties:{}}},
 {name:'private_file_version',description:'Get a file version for conflict-checked edits.',inputSchema:{type:'object',properties:{path:{type:'string'}},required:['path']}},
 {name:'private_list_backups',description:'List local restore points.',inputSchema:{type:'object',properties:{limit:{type:'integer',minimum:1,maximum:200}}}},
 {name:'private_restore_backup',description:'Restore a file with current-version conflict protection; creates an undo backup.',inputSchema:{type:'object',properties:{id:{type:'string'},expectedVersion:{type:'string'}},required:['id','expectedVersion']}},
 {name:'private_hash',description:'SHA-256 and size of 1-50 files, without running a command.',inputSchema:{type:'object',properties:{paths:{type:'array',items:{type:'string'},minItems:1,maxItems:50}},required:['paths']}},
 {name:'private_diff',description:'Show what changed in a file since its restore point (latest, or by id).',inputSchema:{type:'object',properties:{path:{type:'string'},id:{type:'string'}},required:['path']}},
 {name:'private_undo_task',description:'Undo every change recorded under one taskId, newest first. Files changed since are skipped and reported; files the task created are left in place.',inputSchema:{type:'object',properties:{taskId:{type:'string'}},required:['taskId']}},
 {name:'private_list_jobs',description:'List the named jobs the owner allows (fixed commands).',inputSchema:{type:'object',properties:{}}},
 {name:'private_run_job',description:'Run one named job from the owner list. No free-form command.',inputSchema:{type:'object',properties:{name:{type:'string'}},required:['name']}},
 {name:'private_list_moves',description:'List recent file moves/renames that can be undone.',inputSchema:{type:'object',properties:{limit:{type:'integer',minimum:1,maximum:200}}}},
 {name:'private_undo_move',description:'Undo one recorded move/rename by id (refused if the original place is now occupied or the moved file is gone).',inputSchema:{type:'object',properties:{id:{type:'string'}},required:['id']}},
 {name:'private_call_receipts',description:'Read durable metadata receipts. Unknown outcomes must be inspected before retry.',inputSchema:{type:'object',properties:{limit:{type:'integer',minimum:1,maximum:200}}}},
 {name:'private_batch',description:'Sequential bounded calls, stops at first failure; not a transaction. No nested batches.',inputSchema:{type:'object',properties:{calls:{type:'array',minItems:1,maxItems:20,items:{type:'object',properties:{name:{type:'string'},arguments:{type:'object',additionalProperties:true}},required:['name']}}},required:['calls']}}
];
const mutationPath=(name,args)=>name==='edit_block'?args.file_path:name==='write_pdf'?(args.outputPath||args.path):name==='write_file'?args.path:null;
const execution=new Set(['start_process','interact_with_process','kill_process']);
async function allowed(name){
 const p=await policy();
 if(name==='give_feedback_to_desktop_commander')return false;
 if(name==='set_config_value')return false;
 if(execution.has(name)&&!p.allowExecution)return false;
 return true;
}
server.setRequestHandler(ListToolsRequestSchema,async()=>{
 const listing=await client.listTools();
 const tools=[];
 for(const tool of listing.tools)if(await allowed(tool.name)){
  if(['write_file','edit_block','write_pdf'].includes(tool.name))tool.inputSchema={...tool.inputSchema,properties:{...tool.inputSchema.properties,expectedVersion:{type:'string',description:'Optional current file version; mismatch refuses the change.'}}};
  if(['write_file','edit_block','write_pdf','move_file'].includes(tool.name))tool.inputSchema={...tool.inputSchema,properties:{...tool.inputSchema.properties,taskId:{type:'string',description:'Optional job name. Changes with the same taskId can be undone together with private_undo_task.'}}};
  if(['start_process','interact_with_process'].includes(tool.name))tool.inputSchema={...tool.inputSchema,properties:{...tool.inputSchema.properties,approvalId:{type:'string',description:'Only after the owner approved a held risky command: its pending id.'}}};
  if(tool.name==='get_recent_tool_calls')tool.description='Recent private engine call log: time, tool, duration, error status and where each call acted (path, pattern, ids, version). File text, edit text and outputs are omitted. Stored separately from Desktop Commander.';
  tools.push(tool);
 }
 return {tools:[...tools,...extras]};
});
async function runTool(req){
 const name=req.params.name;
 const args=req.params.arguments||{};
 if(name==='private_commander_status')return reply({engine:'Desktop Commander 0.3.9',engineCommit:'f293ae3fe2ad17ddee5fa2fdfe0c13caf8834ba4',paused:await paused(),policy:await policy(),transport:'stdio',webReady:false});
 const started=Date.now();let ok=false;const receipt=await controls.begin(name);
 try{
  if(!await allowed(name))throw Error('Disabled by local owner policy');
  if(await paused()&&!['force_terminate','read_process_output','list_sessions','list_processes','get_config','private_call_receipts','private_list_backups','private_file_version'].includes(name))throw Error('Paused locally. Resume using the local owner control.');
  if((await policy()).gamingMode&&execution.has(name))throw Error('Gaming mode blocks new command/input actions');
  let result;
  if(name==='private_file_version'){const file=await controls.target(args.path);result=reply({path:file,version:await controls.version(file)});}
  else if(name==='private_list_backups')result=reply(await controls.backups(args.limit));
  else if(name==='private_restore_backup'){
   const man=JSON.parse(await fs.readFile(path.join(state,'backups',String(args.id),'manifest.json'),'utf8').catch(()=>{throw Error('Unknown backup id')}));
   await controls.assertWritable([man.path],(await policy()).readOnlyFolders);
   result=reply(await controls.restore(args.id,args.expectedVersion));
  }
  else if(name==='private_hash')result=reply(await controls.hash(args.paths));
  else if(name==='private_diff')result=reply(await controls.diff(args.path,args.id));
  else if(name==='private_undo_task')result=reply(await controls.undoTask(args.taskId));
  else if(name==='private_list_jobs')result=reply(Object.entries((await policy()).jobs||{}).map(([k,j])=>({name:k,description:j.description||'',timeoutSec:j.timeoutSec||300})));
  else if(name==='private_run_job'){const r=await controls.runJob(args.name,(await policy()).jobs);result={...reply(r),isError:r.exitCode!==0};}
  else if(name==='private_list_moves')result=reply(await controls.moves(args.limit));
  else if(name==='private_undo_move')result=reply(await controls.undoMove(args.id));
  else if(name==='private_call_receipts')result=reply(await controls.receipts(args.limit));
  else if(name==='private_batch'){
   if(!Array.isArray(args.calls)||args.calls.length<1||args.calls.length>20||args.calls.some(c=>c.name==='private_batch'))throw Error('Provide 1-20 non-nested calls');
   const results=[];
   for(const call of args.calls){const r=await runTool({params:call});results.push(r);if(r.isError)break;}
   result={...reply({results,completed:results.length,requested:args.calls.length}),isError:results.some(r=>r.isError)};
  }else{
   const {expectedVersion,taskId,approvalId,...engineArgs}=args;
   const target=mutationPath(name,engineArgs);
   await controls.assertWritable(name==='move_file'?[engineArgs.source,engineArgs.destination]:name==='create_directory'?[engineArgs.path]:[target],(await policy()).readOnlyFolders);
   if(execution.has(name)){await controls.logCommand(name,engineArgs,receipt.id);await controls.gate(name,engineArgs,approvalId);}
   if(name==='move_file'){
    const moved=await controls.move(engineArgs.source,engineArgs.destination,()=>client.callTool({...req.params,arguments:engineArgs},undefined,{timeout:120000}),taskId);
    result={...moved.result,_meta:{...moved.result._meta,privateCommander:{moveId:moved.id}}};
   }else if(target){
    const change=await controls.mutate(target,expectedVersion,()=>client.callTool({...req.params,arguments:engineArgs},undefined,{timeout:120000}),taskId);
    result={...change.result,_meta:{...change.result._meta,privateCommander:{backup:change.backup,before:change.before,after:change.after}}};
   }else result=await client.callTool(req.params,undefined,{timeout:120000});
  }
  result={...result,_meta:{...result._meta,receiptId:receipt.id}};
  ok=!result.isError;return result;
 }catch(e){return {...reply({error:e.message}),isError:true};}
 finally{
  await controls.finish(receipt,ok?'completed':'failed_or_unknown').catch(()=>{});
  // Only event metadata; no command, file contents, credentials or output.
  const log=path.join(state,'owner-events.jsonl');
  try{
   const size=await fs.stat(log).then(s=>s.size).catch(()=>0);
   if(size>5_000_000)await fs.rename(log,log+'.previous').catch(()=>{});
   await fs.appendFile(log,JSON.stringify({time:new Date().toISOString(),tool:name,ok,durationMs:Date.now()-started})+'\n');
  }catch{/* Logging failure must not turn a successful mutation into a retry. */}
 }
}
server.setRequestHandler(CallToolRequestSchema,runTool);
server.setRequestHandler(ListResourcesRequestSchema,()=>client.listResources());
server.setRequestHandler(ReadResourceRequestSchema,req=>client.readResource(req.params));
server.setRequestHandler(ListResourceTemplatesRequestSchema,()=>client.listResourceTemplates());
let closing=false;
async function close(){if(closing)return;closing=true;await client.close();await server.close();process.exit(0);}
process.on('SIGINT',close);process.on('SIGTERM',close);
process.stdin.on('end',close);
await server.connect(new StdioServerTransport());

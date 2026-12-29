// Builds deskhand_activity.html: plain-words list of what Deskhand did (local file, owner only).
import fs from 'node:fs';
import path from 'node:path';
import {home as base, code} from './home.mjs';
const lines=f=>{try{return fs.readFileSync(path.join(base,f),'utf8').split('\n').filter(Boolean).map(l=>{try{return JSON.parse(l)}catch{return null}}).filter(Boolean);}catch{return [];}};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const calls=lines('.engine-state/tool-history.jsonl'),cmds=lines('.commander-state/commands.jsonl'),moves=lines('.commander-state/moves.jsonl').filter(m=>!m.undoes);
const day=new Date().toISOString().slice(0,10),today=calls.filter(c=>c.timestamp.startsWith(day));
const count={};for(const c of today)count[c.toolName]=(count[c.toolName]||0)+1;
const banner=fs.readFileSync(path.join(code,'lib','banner.txt'),'utf8');
const where=c=>c.arguments?.path||c.arguments?.file_path||(c.arguments?.source?c.arguments.source+' -> '+c.arguments.destination:'')||c.arguments?.pattern||'';
const row=a=>'<tr>'+a.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>';
const html=`<!doctype html><meta charset=utf-8><title>Deskhand activity</title><style>body{font:14px system-ui;margin:24px;background:#10131a;color:#e6e6e6}pre.b{color:#7fd1ff;font-size:9px;line-height:1}table{border-collapse:collapse;margin:8px 0 24px}td,th{border:1px solid #333;padding:4px 8px;text-align:left}h2{color:#7fd1ff}</style>
<pre class=b>${esc(banner)}</pre><p>Built ${esc(new Date().toLocaleString())}. Calls today: <b>${today.length}</b>. Commands logged: <b>${cmds.length}</b>.</p>
<h2>Today by tool</h2><table>${Object.entries(count).sort((a,b)=>b[1]-a[1]).map(([k,v])=>row([k,v])).join('')}</table>
<h2>Last 50 calls (where, how long, ok)</h2><table><tr><th>Time</th><th>Tool</th><th>Where</th><th>ms</th><th>OK</th></tr>${calls.slice(-50).reverse().map(c=>row([c.timestamp.replace('T',' ').slice(0,19),c.toolName,where(c),c.duration,c.output?.isError?'no':'yes'])).join('')}</table>
<h2>Commands run (full text, owner only)</h2><table><tr><th>Time</th><th>Tool</th><th>Command or input</th></tr>${cmds.slice(-50).reverse().map(c=>row([c.time.replace('T',' ').slice(0,19),c.tool,c.command??c.input??('pid '+c.pid)])).join('')}</table>
<h2>Moves you can undo (private_undo_move)</h2><table><tr><th>Time</th><th>From</th><th>To</th><th>Id</th></tr>${moves.slice(-20).reverse().map(m=>row([m.time.slice(0,19),m.from,m.to,m.id])).join('')}</table>`;
fs.writeFileSync(path.join(base,'deskhand_activity.html'),html);console.log('wrote deskhand_activity.html ('+calls.length+' calls, '+cmds.length+' commands, '+moves.length+' moves)');

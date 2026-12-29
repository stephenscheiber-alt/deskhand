#!/usr/bin/env node
// deskhand            start the MCP server (stdio), like `npx desktop-commander`
// deskhand setup      create your data folder (~/.deskhand) and print how to connect Claude / ChatGPT
// deskhand approve | roots <folder> | health | activity    owner tools
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {code, home, ensureHome} from '../lib/home.mjs';
const [cmd, ...rest] = process.argv.slice(2);
const ps = (f, args = []) => spawnSync('pwsh', ['-NoProfile', '-File', path.join(code, 'scripts', f), ...args], {stdio: 'inherit', env: {...process.env, DESKHAND_HOME: home}}).status ?? 1;
if (!cmd || cmd === 'serve') await import('../lib/private-commander.mjs');
else if (cmd === 'setup') {
  await ensureHome();
  console.log(`Deskhand is ready.\n  Data folder (the only folder it can change): ${path.join(home, 'CommanderFiles')}\n  Settings: ${path.join(home, 'private-policy.json')}\n\nClaude Code:  claude mcp add deskhand -- npx -y github:stephenscheiber-alt/deskhand\nClaude Desktop / other MCP apps, add to the config:\n  "deskhand": { "command": "npx", "args": ["-y", "github:stephenscheiber-alt/deskhand"] }\nChatGPT: see CHATGPT.md (your own private tunnel).`);
}
else if (cmd === 'approve') process.exit(ps('deskhand_approve.ps1', rest));
else if (cmd === 'roots') process.exit(ps('deskhand_roots.ps1', ['-AddReadOnly', ...rest]));
else if (cmd === 'health') process.exit(ps('deskhand_health.ps1', rest));
else if (cmd === 'activity') await import('../lib/activity.mjs');
else { console.error('Unknown command. Try: deskhand, deskhand setup, approve, roots <folder>, health, activity'); process.exit(2); }

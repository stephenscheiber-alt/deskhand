# Deskhand

Deskhand gives your AI app hands on your own PC: it can read, search, write and edit files, work with PDF, Word and Excel, and (if you switch it on) run commands, but only inside folders you choose. Every change can be undone, and every command is logged.

It is built on the open-source Desktop Commander engine (MIT, v0.3.9) with an owner layer on top. 36 tools when commands are on (33 when off): 23 Desktop Commander file, search, process and info tools, plus 13 Deskhand tools for safety and audit.

## What you get

| Area | Tools |
|---|---|
| Files and documents | read_file (text, PDF, Excel, Word, images, web address), read_multiple_files, write_file, edit_block (text, Excel range, Word XML), write_pdf, create_directory, move_file, get_file_info, list_directory |
| Search | start_search, get_more_search_results, list_searches, stop_search |
| Commands (optional, off in the example policy) | start_process, interact_with_process, read_process_output, list_sessions, list_processes, force_terminate, kill_process |
| Info | get_config, get_recent_tool_calls, get_usage_stats |
| Safety and audit (Deskhand) | private_file_version, private_list_backups, private_restore_backup, private_diff, private_hash, private_undo_task, private_list_moves, private_undo_move, private_list_jobs, private_run_job, private_call_receipts, private_batch, private_commander_status |

## What makes it different

- **Restore points.** A copy of every file is kept before each change. See what changed with `private_diff`, roll back one file, or undo a whole job at once with a task id.
- **Stale-edit protection.** An edit is refused if the file changed since you read it.
- **Folder limits.** Writes go only to your allowed folder. Other folders can be added read-only. Secret areas (keys, credentials, the tool's own state) are always refused.
- **Risky-command hold.** Recursive deletes, registry edits, download-and-run, credential files and scheduled-task changes are held until you approve them at the PC.
- **Logs you can read.** A call log (paths and result sizes, never file or edit text), an owner-only command log with full command text, and a receipt for every call.
- **Named jobs.** Run only fixed commands you list in the policy file.
- **Self-checking.** A self-check script, a health file, an activity page and an automatic restart.

## Install (same way as Desktop Commander)

Needs Windows 10/11 and Node.js 22.12 or newer.

**Claude Code**
```
claude mcp add deskhand -- npx -y github:stephenscheiber-alt/deskhand
```

**Claude Desktop and other MCP apps:** add this to the app's MCP config.
```
"deskhand": { "command": "npx", "args": ["-y", "github:stephenscheiber-alt/deskhand"] }
```

**Claude plugin:** this repository is also a Claude Code plugin (`.claude-plugin/plugin.json`), with the `deskhand-overview` skill.

**ChatGPT:** see CHATGPT.md. You create your own private plugin through your own Secure MCP Tunnel.

**First run.** `npx github:stephenscheiber-alt/deskhand setup` creates `~/.deskhand` with your one allowed folder, `CommanderFiles`, and a settings file, `private-policy.json`. It never overwrites anything. Set `DESKHAND_HOME` to use another location.

**Check it.** Ask your AI: "List the files in CommanderFiles." Then ask it to create a new, uniquely named test file and read it back. Outside-folder access must be refused. Repository check: `npm test` (11 checks).

**Owner tools** (run at the PC):
| Command | What it does |
|---|---|
| `npx github:stephenscheiber-alt/deskhand approve` | approve or refuse a held risky command |
| `npx github:stephenscheiber-alt/deskhand roots <folder>` | give read-only access to one more folder (secret areas are refused) |
| `npx github:stephenscheiber-alt/deskhand health` | tunnel, engine and key-age check |
| `npx github:stephenscheiber-alt/deskhand activity` | plain-words page of what Deskhand did |

## Connecting

- **Claude:** local stdio, no tunnel needed.
- **ChatGPT:** your own OpenAI Secure MCP Tunnel, private to your account (CHATGPT.md). OpenAI does not accept tunnels in public store submissions, so ChatGPT users add Deskhand to their own account, the same way as any custom MCP server.

## Safety defaults

Command running is OFF in the example policy. Turn it on in `private-policy.json` only if you want it; the risky-command hold then applies.

## Limits, stated plainly

- The risky-command hold matches text patterns, so a disguised command can slip past it.
- Read-only folders limit file tools, not commands. Restore points cover file edits, not what a command does.
- Contents of files the AI reads travel to that AI service. Put only files you are happy to share in the allowed folders.
- Windows only. The PC must be on and signed in.
- Tunnel keys expire (up to 30 days) and need renewing.

## Licence

MIT. Desktop Commander is copyright Eduard Ruzga and Desktop Commander Contributors; keep UPSTREAM_LICENSE.txt when sharing.

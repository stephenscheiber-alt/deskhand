# Deskhand: one-page guide (2026-12-29)
Deskhand = Private Desktop Commander. Same engine as the real Desktop Commander (0.3.9) plus an owner layer. 36 tools.

## Same as the real Desktop Commander (verified by 4 paired passes, `DESKHAND_VS_REAL_DC_COMPARISON_20261229.md`)
Files: read_file (text, PDF, Excel, Word, images, web address), read_multiple_files, write_file (needs mode on existing files), edit_block (text, Excel range, Word XML), write_pdf (create, insert/delete pages), create_directory, move_file, get_file_info, list_directory.
Search: start_search, get_more_search_results, list_searches, stop_search.
Commands: start_process, interact_with_process, read_process_output, list_sessions, list_processes, force_terminate, kill_process.
Info: get_config, get_recent_tool_calls, get_usage_stats.

## Extra in Deskhand
| Tool / feature | What it does |
|---|---|
| private_commander_status | engine, policy, paused state |
| private_file_version / expectedVersion | refuse an edit if the file changed since you read it |
| private_list_backups / private_restore_backup | restore points kept before every change |
| private_diff | what changed in a file since its restore point |
| private_hash | SHA-256 and size of 1-50 files, no command needed |
| taskId on write/edit/pdf/move + private_undo_task | undo a whole job at once (files changed since are skipped; created files stay) |
| private_list_moves / private_undo_move | undo a move or rename |
| private_list_jobs / private_run_job | run only named jobs from the policy file (self-check, music tests, MVIE tests) |
| private_call_receipts | durable receipt per call; unknown outcomes must be inspected before retry |
| private_batch | up to 20 calls in order, stops at first failure |
| Call log | get_recent_tool_calls keeps path/pattern/ids/version and result size, never file or edit text |
| Command log (owner only) | `.commander-state\commands.jsonl`: full command text, time, receipt |
| Risky-command hold | recursive deletes, registry edits, download-and-run, credential files, scheduled-task changes are HELD; The owner approves at the PC with `deskhand_approve.ps1`, then resend with approvalId |
| One-folder reach + read-only folders | writes only inside CommanderFiles; project folders (MusicNarrationEngine, MovieIngestionBrain, SuperBrain) read-only; QA folder + approved-voice file locked; secrets areas refused. Add with `deskhand_roots.ps1` |
| Retention | receipts >30 days (beyond newest 200) and restore points >90 days (beyond newest 3 per file) are cleaned |
| Pause | `.commander-state\PAUSED` stops changes |

## Not in Deskhand (by design)
set_config_value, give_feedback, hosted cloud tools (devices, remote support).

## Owner scripts (project folder)
deskhand_selfcheck.ps1 (6 checks) | deskhand_health.ps1 (every 5 min via task PDC-Health-Check -> deskhand_health.json) | deskhand_activity.mjs (plain activity page) | deskhand_approve.ps1 | deskhand_roots.ps1 | tests: test_history_isolation.mjs, test_enhancements.mjs (11), test_enhancements2.mjs (18).

## Limits (honest)
The risky-command hold matches text patterns, so a disguised command can slip past it. Read-only folders do not constrain commands. Restore points cover file edits, not what a command does. Needs the PC awake and the owner logged on (Windows locked is fine). Saved key lasts <= 30 days (renew ~2027-01-21).

## If something looks wrong
1. `pwsh -File deskhand_selfcheck.ps1`  2. check `deskhand_health.json`  3. tunnel auto-restarts within 3 minutes via task PDC-Start-Old-Tunnel; engine child restarts in about 1 second.

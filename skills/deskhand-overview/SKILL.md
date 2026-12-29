---
name: deskhand-overview
description: Use for Deskhand MCP tools: reading, searching, editing and restoring files and documents (PDF, Word, Excel) in the owner's allowed folders, undoing changes, hashing files, running named jobs, and (if enabled) running commands behind a risky-command hold.
---

# Deskhand

Deskhand works like Desktop Commander (same file, search, process and info tools) with an owner layer for safety and audit.

## How to work with it
- Use absolute paths. Writes only succeed inside the allowed folder; other folders may be read-only; secret areas are always refused. If a path is refused, tell the user and do not retry.
- Before editing a file, read it (or call `private_file_version`) and pass `expectedVersion`; the edit is refused if the file changed since.
- Existing files need `mode` on `write_file` ('rewrite' or 'append').
- Group a multi-file job with one `taskId` on write_file/edit_block/write_pdf/move_file, so `private_undo_task` can undo the whole job.
- See what changed with `private_diff`; roll back one file with `private_restore_backup`; undo a move with `private_undo_move`.
- `private_hash` gives SHA-256 of 1-50 files without running a command.
- `private_run_job` runs only fixed jobs named in the policy file.
- A command that matches a risky pattern is HELD: tell the user the pending id; they approve it at the PC with `deskhand_approve.ps1`; then resend the same command with `approvalId`. Never try to get around the hold.
- After an unclear result (timeout, lost connection) call `private_call_receipts` before retrying a write.
- `get_recent_tool_calls` shows paths and result sizes, never file or edit text.

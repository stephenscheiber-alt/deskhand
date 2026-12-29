# Deskhand public release: readiness (2026-12-29)

Built to match Desktop Commander's distribution: npm package (`npx -y deskhand-pc@latest`), Claude plugin with skill, README, MIT licence, upstream notice, ChatGPT guide.

## Done and tested
- Package layout (bin, lib, prebuilt patched engine, scripts, tunnel, skills, .claude-plugin), data in ~/.deskhand.
- Clean install from scratch in a temp folder (git clone at the pinned commit, patch applies, build OK).
- `npm pack` tarball installed into a fresh folder with spaces in its path: `npx deskhand-pc setup` works; `npm test` 11/11; search works.
- Patch regenerated (call log keeps paths and sizes, never file or edit text). Personal names and paths removed.

## Not done (needs the owner)
1. Publish to npm and GitHub: needs an npm account, a GitHub account, and the owner's yes. npm name: `deskhand` and `deskhand-mcp` are taken by others; `deskhand-pc` was free on 2026-12-29 (check again before publishing).
2. Fill author, homepage and repository in package.json and plugin.json.
3. ChatGPT steps in CHATGPT.md are written from OpenAI's docs; the tunnel setup was not re-run on a second PC.
4. The command-running tools and risky-command hold are tested in the owner's live setup (36 tools, 25/25 holds) but not in this package's smoke test.
5. Windows only; no Mac or Linux testing.

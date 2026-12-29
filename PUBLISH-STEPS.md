# Publish Deskhand (you push it)

Package name: `deskhand-pc` (`deskhand` and `deskhand-mcp` are taken). Run everything in a PowerShell window opened in this folder.

## A. npm
1. Make a free account at https://www.npmjs.com/signup and verify your email.
2. Turn on two-factor sign-in (Account, Two-Factor Authentication). npm requires it to publish.
3. In PowerShell: `npm login` (a browser page opens; sign in).
4. Before publishing, fill in your name in `package.json`: add `"author": "Your Name"` (and, once GitHub exists, `"repository"` and `"homepage"`).
5. `npm install` then `npm test` (should say ALL PASS 11/11).
6. `npm publish`  (it asks for a one-time code from your 2FA app).
7. Check: `npm view deskhand-pc version`  and  `npx -y deskhand-pc@latest setup`.

## B. GitHub
1. Make a free account at https://github.com/signup.
2. Create a new PUBLIC repository named `deskhand` (no README, no licence; they are already here).
3. In this folder:
```
git init
git add .
git commit -m "Deskhand 1.0.0"
git branch -M main
git remote add origin https://github.com/<your-username>/deskhand.git
git push -u origin main
```
(Git must be installed; sign in when it asks.)
4. Put the GitHub address into `package.json` (`repository`, `homepage`) and in `.claude-plugin/plugin.json`, then `npm version patch` and `npm publish` again.

## C. After it is up
- Claude Code users install with: `claude mcp add deskhand -- npx -y deskhand-pc@latest`
- ChatGPT users follow CHATGPT.md.

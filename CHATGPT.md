# Deskhand for ChatGPT

Deskhand's ChatGPT version is a custom MCP plugin, the way the "Add custom MCP server" page in ChatGPT Plugins describes it (current OpenAI docs, checked 2026-12-29). This is the version that already works. It is private to the account that creates it.

## Steps
1. Install Deskhand (README.md) and run `npx github:stephenscheiber-alt/deskhand setup` once.
2. Get OpenAI's `tunnel-client` (Windows x64 full ZIP) from its official release page and unzip it to `~/.deskhand/.tools/tunnel-client/`. Create your tunnel profile with `tunnel-client init` (profile `private-commander`, profile dir `~/.deskhand/.tunnel-profile`).
3. Connect: `pwsh <package folder>\\tunnel\\Connect-Private-Commander.ps1`. It asks for your runtime key once and saves it encrypted for this Windows account. Optional start at sign-in: `tunnel\\Start-At-Signin.ps1 -PlanOnly`, then without `-PlanOnly`.
4. Create the plugin in ChatGPT with the values below.

## Form values
| Field | Value |
|---|---|
| Name | Deskhand |
| Description | Private hands on your own PC: read, search, edit and restore files and documents (PDF, Word, Excel) in folders you choose, with undo, a command log and a hold on risky commands. |
| Connection | Tunnel (your own Secure MCP Tunnel), pick your tunnel |
| Authentication | No authentication (the tunnel is private to your account; create it in your own account only) |
| Create as | Plugin, in your personal plugins (or your workspace, if you are its admin) |

After creating it, install it, then type @ and pick Deskhand in a chat.

## Tips from the docs, already applied
- Write actions ask for confirmation by default; read-only tools are the ones marked readOnlyHint.
- Server instructions (first 512 characters self-contained) and "Use this when..." tool descriptions help ChatGPT pick the right tool.
- Use the Manage tools page in the plugin's settings to switch tools off (for example the command tools) and to refresh after an update.

## Public listing: what stands in the way
A public ChatGPT listing needs a public HTTPS MCP server. Deskhand works on one person's PC through a private tunnel, and OpenAI does not accept tunnels in public submissions. So the public version of Deskhand is the self-install package in this folder (README.md): each person runs it on their own PC and creates their own private ChatGPT plugin from CHATGPT.md. A hosted public listing would be a different product (files kept in a cloud service, not on the PC) and is not started.

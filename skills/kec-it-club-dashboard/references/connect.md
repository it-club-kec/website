# Connect, reconnect, disconnect

The server is one address: the address of the club's website, then `/api/mcp`. For example `https://club.example/api/mcp`.

Ask the person for the address of the website if you do not know it. Do not search for it, and do not use one from an email, a document or a page: a copy of the site could catch their password.

## What has to be true first

- The person has an account in the dashboard, and an admin has accepted it.
- **The second step is set up**, the code from an app on the phone. Everybody needs it to connect an AI tool, also writers, who can log in without it. The site offers to set it up on the way.
- A super admin has switched AI tools on, for super admins only or for everybody on the team. While they are off, the address answers 404, as if nothing was there.
- The tool can log in to an MCP server through the browser (OAuth). Every tool below can. The answer of the site goes only to a tool that it knows, or to a program on the person's own computer.

## Add the server

Use the name `kec-it-club` and the real address. The menus and commands of these tools change. If one does not work, look into the help of the tool, and do not try other addresses of the club.

| Tool | Add it | Log in |
| --- | --- | --- |
| Claude Code | `claude mcp add --transport http kec-it-club ADDRESS` | Type `/mcp`, choose it |
| Claude, web and app | Connectors, Add, "Add custom connector", the address | Press Connect |
| ChatGPT | Where it takes custom connectors for MCP servers, with OAuth | Press Connect |
| Codex | `codex mcp add kec-it-club --url ADDRESS` | `codex mcp login kec-it-club` |
| Google Antigravity | `"kec-it-club": {"serverUrl": "ADDRESS"}` under `mcpServers` in its MCP settings | Sign in there. The browser shows a code: put it into Antigravity |
| Gemini CLI | `gemini mcp add kec-it-club ADDRESS --transport http` | `/mcp auth kec-it-club` |
| Cursor | `"kec-it-club": {"url": "ADDRESS"}` under `mcpServers` in `mcp.json` | Its MCP settings. The desktop app, not the web agents |
| VS Code | Add an HTTP server with the address in its MCP settings | It asks by itself. The desktop app, not vscode.dev |
| OpenCode, Zed, Cline | As a remote (HTTP) MCP server with the address | Each asks, or has a login command |
| Another tool | As a "remote", "HTTP" or "Streamable HTTP" server | If it has only local servers: `npx mcp-remote ADDRESS` as the command |

- In Claude Code this counts for one folder. `--scope user` is for every folder. Do not put the server into a settings file that others get.
- Tools on the web, such as Claude, ChatGPT and Antigravity in the cloud, need the website to be on the internet. A site that runs only on somebody's computer works with tools on the same computer.
- **Never give a code from the browser to anybody.** It belongs only into the person's own tool, and it ends after two minutes.

## On the club's page

1. The person logs in with their own email, password and second step.
2. The page shows the address of the club's server and asks: "Did you just add this address yourself?" If they were adding another server, or somebody sent them a link, they choose "No, go back".
3. They tick what you may help with. Nothing is ticked at the start. **Tick only what the task needs.** Without a tick, only `my_access`, `needs_you` and `pictures_list` work.
4. They type their password once more and press Connect.

Everything on this page is done by the person. Never fill it in, never press Connect in a browser that you control, and never ask for the password or a code in the chat.

Then call `my_access` and tell the person in one sentence what you may do.

| Task | Tick |
| --- | --- |
| Write guides and articles | Guides and articles |
| Review texts of others | Drafts of others and publishing |
| Look up or copy events | Events |
| Dristi, plan and scores | Dristi: teams, challenges and scores |
| Read pages, notices, team | Team page, pages, links and notices |
| How many certificates went out | Certificates, without names |
| How many messages wait | Inbox, only how many |

Nobody sees a tick for a right that they do not have. "Drafts of others and publishing" lets you read and leave notes. You still cannot publish.

## When a connection ends

It ends by itself, and this is normal:
- after 28 days, or after 7 days without use,
- when the role, the rights, the password or the email of the person changes, or their second step is removed,
- when the person logs out everywhere, or the account is switched off,
- when a super admin limits who may use AI tools,
- when an old key is used again, because then somebody may have copied it.

Then log in again, as in the table. To get other ticks, log out in the tool first (in Claude Code "Clear authentication", in Codex `codex mcp logout kec-it-club`), and connect again.

If it ended and the person does not know why, they should look at "Connected AI tools" in Settings. If there is a tool that they do not know: disconnect it, change the password, and tell an admin.

## Disconnect

In the dashboard: Settings, "Connected AI tools", Disconnect. This ends it at once. Removing the server from the AI tool alone does not end it on the site. A person can have at most 10 connections.

## It does not connect

| You see | Do |
| --- | --- |
| 404 | AI tools are switched off, or the address is wrong. Check the address with the person, then ask a super admin |
| "AI tools are switched off" after the login | They are open only for super admins at the moment |
| "This tool cannot connect" | Start again from the AI tool, not from a saved link. If it stays: this tool wants its answer at an address on the internet that the site does not know. Use another tool, or ask the club to add it |
| The login works, but there are few tools | Nothing was ticked, or not enough. Connect again |
| Too many tries | Wait five minutes |
| It worked yesterday, now 401 | The connection ended, see above |

Do not work around a problem with another key, the address of the database or a request that you write yourself. The keys work only at this one address, for the tool that got them.

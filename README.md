# KEC IT Club website

The website and staff dashboard of **KEC IT Club**, the IT club of Kathmandu Engineering College in Kathmandu, Nepal. Built and looked after by students.

[Who we are](#who-we-are) · [The idea](#the-idea) · [Start](#start) · [Contribute](#contribute) · [Commit messages](#commit-messages) · [Tests](#tests) · [AI tools](#ai-tools)

## Who we are

KEC IT Club is where students of Kathmandu Engineering College build, compete and learn together. We run workshops, hackathons, CTF, game contests, typing challenges and our part of **Dristi**, the festival where the clubs of the college come together.

Students plan every event and teach the workshops. You do not need to know how to code to join. Our motto is _Build. Innovate. Lead._

Come and say hi: [Discord](https://discord.gg/8ysxUc9UYD) · [Instagram](https://www.instagram.com/kecitclub/) · [Facebook](https://www.facebook.com/kecitclub/) · [LinkedIn](https://www.linkedin.com/company/kec-it-club/)

The website is made for [itclub.kecktm.edu.np](https://itclub.kecktm.edu.np).

## The idea

A new team runs the club every year. What lives in chats, forms and spreadsheets is easily lost when the team changes, so this website keeps it in one place:

- **For visitors:** events, guides, a blog, photos, the team of every year, and a page to check if a certificate is real.
- **For people who take part:** sign up without an account, get a ticket, a place on the waiting list and a certificate.
- **For Dristi:** teams, live scores for the hackathon, the CTF and the games.
- **For the club team:** a dashboard where everything can be changed without touching the code.

Three things guide every decision:

1. **Simple first.** The next team must be able to understand it.
2. **Free to run.** Everything works on free plans.
3. **Safe with people's data.** We ask for little and protect what we have.

## Built with

[Next.js](https://nextjs.org) and React, TypeScript, [Tailwind CSS](https://tailwindcss.com), [Supabase](https://supabase.com) (database, login, files), Zod for checking input and Resend for email. Tests run with Vitest and Playwright.

```
src/app          pages and addresses: (site) is public, (dashboard) is for staff
src/features     one folder for each part: events, posts, dristi, certificates …
src/components   buttons, cards, layout and the mascot
src/lib          database, login, email and other shared code
src/styles       colors, sizes and fonts, made from our Figma file
tests            browser tests, database tests and saved answers
skills           teaches AI tools to work in the dashboard
```

## Start

You need [Node 24](https://nodejs.org), [pnpm](https://pnpm.io/installation) and Git.

### The quick way: public pages only

Good for design, words and most fixes. It needs no database and no keys, because saved made-up answers stand in for them. You cannot log in or save anything this way.

```bash
git clone https://github.com/PixelPlatypus/KEC-IT-Club.git
cd KEC-IT-Club
git config core.hooksPath .githooks
pnpm install
node tests/support/ci-env.mjs > .env.local
node tests/replay/server.mjs replay -- pnpm dev
```

Open http://localhost:3000.

### The full way: with the database and the dashboard

You also need [Docker](https://www.docker.com). Ask the club team for the private `docs` and `supabase` folders and put them in this folder first.

```bash
npx supabase start
cp .env.example .env.local
pnpm dev
```

`supabase start` prints the local keys for `.env.local`. Make the other secrets with `openssl rand -base64 32`, a different one each time.

## Contribute

Everybody is welcome, also with a first pull request. A clearer sentence helps as much as new code.

1. **Say what you plan.** Open an issue or write on Discord, so two people do not do the same work.
2. **Make a branch** from `main`. Name it after the work, such as `fix/menu-on-phones` or `feat/event-photos`.

   ```bash
   git switch main
   git pull
   git switch -c fix/menu-on-phones
   ```

3. **Keep it small.** One branch does one thing.
4. **Look at it** on a computer and a phone size, in the light and the dark theme, and once with only the keyboard.
5. **Check it:** `pnpm check:static` and `pnpm test` must pass.
6. **Open a pull request** into `main`. Say what changed, why, and how you tested it. Add a picture before and after when people can see the change.

The owner of this repository reads it, and may ask for changes. That is normal and happens to all of us.

**The `main` branch is protected.** It is what the live website is made from. Only the owner ([PixelPlatypus](https://github.com/PixelPlatypus)) can push to it. Everybody else needs a pull request with one approval, and every comment in it must be answered. Nobody can delete it, and nobody else can force push.

**Please keep in mind**

- Never commit passwords, keys, real names, emails or phone numbers. Use made-up people in tests and examples.
- Use the color, size and space names we have, never a raw color such as `#c6ff3a`.
- Write few comments. Explain why, not what.
- Add a new package only when there is no simple way without it, and say why in the pull request.
- Found a security problem? Do not open an issue. Tell the club team in private.

## Commit messages

```
<type>: <what is different now>
```

| Type       | Use it for                                       | Example                                                |
| ---------- | ------------------------------------------------ | ------------------------------------------------------ |
| `feat`     | Something new that people can see or use         | `feat: guides show how long they take to read`         |
| `fix`      | Something was broken                             | `fix: the menu closes after a link is pressed`         |
| `docs`     | Only documents, such as this file                | `docs: explain how to start without a database`        |
| `style`    | Looks or formatting, nothing works differently   | `style: more space between the cards on phones`        |
| `refactor` | Cleaner code, nothing works differently          | `refactor: one function reads all the dates`           |
| `perf`     | Faster or smaller                                | `perf: load the calendar only when it is opened`       |
| `test`     | Only tests                                       | `test: two people cannot take the last seat`           |
| `chore`    | Packages, settings and tools                     | `chore: update Next.js`                                |

- Write in English, in small letters after the colon, and without a full stop at the end.
- Say what changed for people, not which file you touched. "fix: bug" and "update page.tsx" help nobody.
- Keep it under about 100 characters. Need more? Leave an empty line and explain below.
- One commit does one thing. If you need "and" twice, make two commits.
- Only people are named as authors, no tools.

## Tests

| Command                      | What it does                                                 |
| ---------------------------- | ------------------------------------------------------------ |
| `pnpm check:static`          | Formatting, code rules and types                             |
| `pnpm test`                  | Small, fast tests                                            |
| `pnpm test:integration`      | Server code with the local database                          |
| `pnpm test:e2e`              | A real browser in computer and phone size. Build first       |
| `BROWSERS=all pnpm test:e2e` | The same, also in Firefox and Safari                         |
| `pnpm check`                 | Everything except the browser. Must pass before a release    |
| `pnpm tokens`                | Makes `tokens.css` again after `figma-variables.json` changed |

GitHub runs the important ones by itself on every pull request.

## AI tools

**To write code:** the rules for AI coding tools are in [AGENTS.md](AGENTS.md). You are responsible for what you send in, so read and understand it first.

**To work in the dashboard:** `skills/kec-it-club-dashboard` teaches an AI to connect to the website, and what each role may do. It holds no password and no key. Everybody logs in with their own account. Copy it once into the folder of your tool:

| Tool                                          | Folder             |
| --------------------------------------------- | ------------------ |
| Claude Code                                   | `~/.claude/skills` |
| Codex, Gemini CLI, Antigravity, Zed, OpenCode | `~/.agents/skills` |
| Cursor                                        | `~/.cursor/skills` |
| Cline                                         | `~/.cline/skills`  |

```bash
mkdir -p ~/.agents/skills
cp -R skills/kec-it-club-dashboard ~/.agents/skills/
```

For the Claude app, make a ZIP of the folder and upload it where the app keeps its skills.

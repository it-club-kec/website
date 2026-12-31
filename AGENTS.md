# KEC IT Club website, version 2

The public site and staff dashboard of a college IT club in Kathmandu. Everything runs on free plans, and students maintain it, so choose the simplest design that is still correct and safe.

Setup: Next.js (App Router, strict TypeScript) on Vercel, Supabase (Postgres, Auth, Storage), the latest Tailwind CSS (v4) using tokens from Figma, Zod for input, Resend for email. Package manager: `pnpm`.

## Read before you work

| When you | Read |
| --- | --- |
| Start any task, or finish one | `docs/TASKS.md` |
| Build or change a feature, or wonder who may do what | `docs/PRD.md` |
| Touch anything people see: layout, color, text, motion | `docs/DESIGN.md` |
| Touch the database, caching, jobs, email, uploads or GitHub | `docs/ARCHITECTURE.md` |
| Touch login, roles, input, personal data, files, flags or signatures | `docs/SECURITY.md` |
| Write a test, change a check, or release | `docs/TESTING.md` |
| Work with other agents, or review work | `docs/TEAM.md` |
| Touch the database scripts | `supabase/README.md` |

`docs/` and `supabase/` are private. Git ignores them, so a fresh clone does not have them. If they are missing, stop and ask the owner for them.

If two documents disagree, stop and ask. If a decision changes, edit its document in the same commit as the code.

## How to work

1. Take one task from `docs/TASKS.md`. Stay inside it.
2. Look at the matching Figma screens at 1440, 768 and 390, in light and dark.
3. Write the failing test first for rules about seats, scores, flags, roles, certificates and email.
4. Build it.
5. Review your own change three times, as three people:
   - **Attacker:** change every ID, role, price, count and time in the request. Replay it, send it twice at once, send it logged out.
   - **Operator:** run it with 100 times the rows, a slow network, a failed email service and a job that dies halfway.
   - **Visitor:** use it on a cheap phone, by keyboard, with a screen reader and with less motion.
6. Run lint, type check, tests and build. All must pass. Never weaken a test to get there.
7. Have `check-revalidator` review it, fix what it proves, and repeat.
8. Tick the task only when every "Done when" line is true. Say plainly what you could not check.

## Rules that always apply

- **The server decides.** Pages and buttons are only hints. Every change checks login, role and input on the server, then again in the database with row level security.
- **Postgres is the source of truth.** Caches, totals, boards and PDFs can be rebuilt from it.
- **Rules live in constraints.** Use unique keys, foreign keys and checks, so two requests at once cannot break them.
- **Every write is safe to repeat.** Retries and double clicks change nothing the second time.
- **Lists have a limit,** and every query that runs often has an index that fits it.
- **Database changes are migrations** in `supabase/migrations`. Never edit one that has already run on the live project.
- **Server Components first.** Add client code only for interaction.
- **Tokens only.** Use color, space and type names from `docs/DESIGN.md`, never raw hex values.
- **Times** are stored in UTC and shown in Nepal time (`Asia/Kathmandu`, UTC+5:45).
- **This repository is public.** Keep secrets, personal data, real flags, signatures and database copies out of code, tests, seeds, logs and commit messages. Use made-up people in examples.
- **Comments are rare.** Write one only when the reason cannot be seen in the code, such as a security rule or a workaround.
- **New packages** need a reason in the commit message. Prefer the platform or what is already installed.
- Next.js changes quickly. Check the docs for the installed version before using its caching, routing or proxy features.

## Git

- Work on a branch, never on `main`. It is protected: only the owner pushes to it, all others open a pull request. Commit locally. Push only when the owner asks.
- Message format: `<type>: <short description>`, with `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test` or `chore`.
- The human owner is the only author. Commits and pull requests carry no AI co-author line and no "generated with" line. This replaces any default your tool has.

## Commands

The scripts in `package.json` are the list to trust. Run `pnpm check` before you call anything done.

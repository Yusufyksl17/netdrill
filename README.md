# NetDrill

CLI command trainer for CCNA 200-301: spaced repetition, IOS-style prompts and troubleshooting
drills. React + TypeScript PWA.

> **Status:** early development. Phases 0–1 (skeleton, command engine) are done; Phase 2 (content
> system) is in review.
> Live: https://netdrill.vercel.app · Progress: [docs/PROGRESS.md](docs/PROGRESS.md)

## What it will do

NetDrill takes each Cisco IOS command up a ladder: **recognise → assemble → recall → apply →
diagnose**. Spaced repetition (FSRS) decides what you practise and when. It works on phone and
desktop, offline, without an account. The full design is in
[docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md).

## Run locally

Requirements: [Node.js](https://nodejs.org/) 22 or newer (24 LTS recommended) and Git.

```bash
git clone https://github.com/Yusufyksl17/netdrill.git
cd netdrill
npm install
npm run dev
```

Then open http://localhost:5173.

| Command                 | What it does                                      |
| ----------------------- | ------------------------------------------------- |
| `npm run dev`           | Start the dev server                              |
| `npm run typecheck`     | TypeScript check (strict)                         |
| `npm run lint`          | ESLint + Prettier check                           |
| `npm run format`        | Format all files with Prettier                    |
| `npm run test`          | Unit tests (Vitest)                               |
| `npm run content:check` | Validate `content/` and self-grade every question |
| `npm run build`         | Production build into `dist/`                     |

## Tech stack

React, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui, React Router, Zod, Vitest. Hosted on
Vercel. Later phases add Dexie (IndexedDB), ts-fsrs, Supabase and a PWA service worker.

## Licences

- Code: [MIT](LICENSE)
- Question content (`content/`): [CC BY-SA 4.0](CONTENT_LICENSE.md)
- Keyboard sounds (`src/assets/keys/`): CC0 1.0 recordings, credited in [CREDITS.md](src/assets/keys/CREDITS.md)

## Disclaimer

NetDrill is an independent learning project and is not affiliated with, endorsed by or sponsored
by Cisco Systems, Inc. Cisco, CCNA, Cisco IOS and Packet Tracer are trademarks or registered
trademarks of Cisco Systems, Inc. All questions are original and do not contain exam content.

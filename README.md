# NetDrill

[![CI](https://github.com/Yusufyksl17/netdrill/actions/workflows/ci.yml/badge.svg)](https://github.com/Yusufyksl17/netdrill/actions/workflows/ci.yml)
[![Code: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Content: CC BY-NC-SA 4.0](https://img.shields.io/badge/content-CC%20BY--NC--SA%204.0-lightgrey.svg)](CONTENT_LICENSE.md)
[![Live demo](https://img.shields.io/badge/demo-netdrill.vercel.app-2dd4bf.svg)](https://netdrill.vercel.app)

CLI command trainer for CCNA 200-301: spaced repetition, IOS-style prompts and troubleshooting
drills. React + TypeScript PWA.

<p>
  <img src="docs/images/demo.gif" alt="Typing a NAT command at R1> with abbreviations; NetDrill marks it correct and shows the full form" width="270">
  <img src="docs/images/phone-home.png" alt="Home screen on a phone: daily goal ring and Start review" width="200">
  <img src="docs/images/phone-session.png" alt="A typing question graded correct, with the full form of each line" width="200">
</p>

<p>
  <img src="docs/images/desktop-practice.png" alt="Practice: quick drills and the topic grid on a desktop" width="420">
  <img src="docs/images/desktop-lab.png" alt="An OSPF config lab: topology, tasks and a terminal for R1 and R2" width="420">
</p>

## Why

- **Retrieval practice:** every screen is a question. The Library is only for looking things up.
- **Spaced repetition (FSRS):** each question comes back just before you would forget it.
- **Typing beats picking:** you climb from recognising a command to typing it at the right
  prompt, and typing counts most towards mastery.
- **Real context:** real prompts (`SW1(config-if)#`), IOS error messages, abbreviations, Tab and
  `?`, real `show` outputs and topology diagrams.
- **Feedback that names the mistake:** wrong mode, missing keyword, wrong value, or a common
  misconception, each with its own message.

## Features by level

| Level | What you do                                        | Where                                       |
| ----- | -------------------------------------------------- | ------------------------------------------- |
| L0    | Read a worked example before the first question    | Learn card                                  |
| L1    | Recognise the command or its meaning               | Multiple choice, multi-select, match        |
| L2    | Build it with support                              | Fill the blank, put lines in order, tokens  |
| L3    | Type it from memory, starting at `R1>`             | Commands                                    |
| L4    | Configure a small topology until every task passes | Config labs                                 |
| L5    | Read outputs, find the fault, fix it               | Exhibits, investigate scenarios, fault labs |

Also: a daily review queue, an exam mode (20 questions in 30 minutes), scenario sets, 35 topics
from CLI basics to NAT, ACLs, IPv6, HSRP, switch security, wireless and automation, step-by-step
animations (OSPF DR/BDR, STP, OSPF neighbor states), subnetting and port-number drills, and an
optional account that syncs progress between devices.

## Try it

Open **https://netdrill.vercel.app**. No account needed; progress stays on your device.

**Install as an app:** after your second session the Home screen offers **Install NetDrill**
(Chrome, Edge, Android). On iPhone or iPad, use Safari's **Share → Add to Home Screen**. Once
installed, practice works offline.

## Tech stack

React 19, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui, React Router, Zod, Dexie
(IndexedDB), ts-fsrs, Supabase (optional sign-in and sync), vite-plugin-pwa (Workbox). Tests with
Vitest and Testing Library. CI on GitHub Actions; hosted on Vercel.

```mermaid
flowchart LR
  content["content/<br/>topics, questions,<br/>grammar packs (JSON)"] --> core
  subgraph core["src/core (pure TypeScript)"]
    engine["engine<br/>IOS parser + grader"]
    cnt["content<br/>schemas, loader, checks"]
    srs["srs<br/>FSRS scheduling"]
    sim["sim<br/>lab simulator"]
  end
  core --> data
  subgraph data["src/data"]
    db["Dexie<br/>(on the device)"]
    sync["Supabase sync<br/>(optional)"]
  end
  data --> ui["src/features + src/app<br/>React screens, PWA"]
```

`src/core` has no React and no browser APIs, so the engine and the grading rules are tested on
their own.

## Run locally

Requirements: [Node.js](https://nodejs.org/) 22 or newer (24 LTS recommended) and Git. The same
commands work on Windows (CMD or PowerShell), macOS and Linux.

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
| `npm run test`          | Unit and screen tests (Vitest)                    |
| `npm run content:check` | Validate `content/` and self-grade every question |
| `npm run build`         | Production build into `dist/`                     |

Sign-in and sync need a Supabase project (`.env.example`); without it the app runs as a guest.

## Content

Questions are JSON files under `content/`, one folder per topic. Every question is checked
against its schema and graded against its own answer in CI. How questions are written, and how
to report a wrong one, is in [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md). Commands and
outputs were checked in Cisco Packet Tracer 9.0; the result for each one, and where Packet Tracer
differs from real IOS, is in [docs/VERIFY.md](docs/VERIFY.md).

## Roadmap

Phases 0–8 (engine, content system, practice, spaced repetition, diagnose, accounts, labs,
v1.0) are done, and Phase 9 added animations, generated lab outputs, drills and the CCNA v2.0
topics; see [docs/PROGRESS.md](docs/PROGRESS.md). Next: design polish before a wider release.
The app is English only. Design choices are in [docs/DECISIONS.md](docs/DECISIONS.md).

## Licences

- Code: [MIT](LICENSE)
- Question content (`content/`): [CC BY-NC-SA 4.0](CONTENT_LICENSE.md)
- Keyboard sounds (`src/assets/keys/`): CC0 1.0 recordings, credited in [CREDITS.md](src/assets/keys/CREDITS.md)

## Disclaimer

NetDrill is an independent learning project and is not affiliated with, endorsed by or sponsored
by Cisco Systems, Inc. Cisco, CCNA, Cisco IOS and Packet Tracer are trademarks or registered
trademarks of Cisco Systems, Inc. All questions are original and do not contain exam content.

# Progress

Phase plan: project spec §9 (kept outside this repository). Each phase ends with tests green, a deployed preview,
Joseph's check and this file updated.

## Phase checklist

- [x] **P0 Setup** — live URL shows the shell on phone and PC; CI green (done 2026-10-15)
  - [x] Vite + React + TypeScript (strict) + Tailwind CSS + shadcn/ui
  - [x] ESLint, Prettier, Vitest
  - [x] App shell: sidebar (desktop) / tab bar (phone), five sections, dark + light theme
  - [x] Docs: README, licences, DECISIONS, PROGRESS, CONTENT_GUIDE, VERIFY, spec copy
  - [x] GitHub Actions CI (`.github/workflows/ci.yml`)
  - [x] CI green on GitHub
  - [x] Vercel project connected; production URL live: https://netdrill.vercel.app
  - [x] Joseph's check (phone + PC)
- [x] **P1 Engine core** — all §5.9 cases pass; playground shows normalised output + errors
      (done 2026-10-15)
  - [x] `src/core/engine`: tokenizer, grammar loader (pattern DSL), prefix resolution,
        interface and value parsing, mode tracker, matcher, IOS error messages
  - [x] Misconception detectors: M-WRONG-MODE, M-SHOW-IN-CONFIG, M-TRUNK-ENCAP-AUTO,
        M-ALLOWED-SPACES, M-ENCAP-NOT-SUPPORTED, M-MASK-AS-WILDCARD, M-ALLOWED-OVERWRITE
  - [x] Grammar packs: `cli-basics`, `l2-access-trunk` (VLANs + trunking), `router-subif`,
        plus `static-routing`, `ospf`, `stp`, `etherchannel` (see DECISIONS D-P1-01/02)
  - [x] Tests: every §5.9 case, App. C abbreviations, DSL, all pack paths, matcher, and a
        regression test for each bug found in the engine review (519 tests)
  - [x] Dev playground at `/playground` (Profile → Developer tools)
  - [x] Joseph's check (below), PC (Catalyst 3560) and phone
  - [ ] Packet Tracer checks in `docs/VERIFY.md` (V-001 … V-017); not blocking Phase 2
- [x] **P2 Content system** — `content:check` passes; every seed item self-grades
  - [x] Zod schemas for topics, atoms, all ten question types, params, misconceptions,
        topologies and grammar packs (`src/core/content/schema.ts`)
  - [x] Loader (`loader.ts`), seeded PRNG (`prng.ts`), params and variants (`params.ts`)
  - [x] Graders for mcq, multi-select, match, fill-blank, order-lines, type-command, exhibit,
        investigate (`grade.ts`) and the cross-file checks (`check.ts`)
  - [x] `npm run content:check` (`scripts/content-check.ts`), also in CI
  - [x] `content/topics.json` (29 topics), `content/misconceptions.json` (47, App. D)
  - [x] Seed content: 48 atoms and 76 question templates for cli-basics (26), vlans (21),
        trunking (29); 1056 variants self-grade correct
  - [x] Developer page `/content-preview` (Profile → Developer tools)
  - [x] Tests: params, PRNG, graders, checks (with broken fixtures), seed content, App. B samples
  - [x] Joseph's check (below), PC and phone
  - [ ] Packet Tracer checks V-018 … V-024 in `docs/VERIFY.md`; not blocking Phase 3
- [x] **P3 Practice MVP** — Joseph completes 3 sessions on phone and PC; no blocking bugs
  - [x] Topic grid (`/practice`) and topic page with Commands and Quiz activities (D-P3-09)
  - [x] Session player (`/session/<topic>`): one question at a time, progress bar, hint,
        relearning step, end-of-session summary
  - [x] Question screens: `mcq`, `multi-select`, `match`, `fill-blank`, `order-lines`,
        `type-command` (mini terminal with Tab completion and `?` help, plus token builder)
  - [x] Feedback bar: verdict, right answer, IOS error with `^`, misconception, "Why?" details
  - [x] Local attempts in Dexie with FSRS rating (§6.2); "I guessed"
  - [x] Basic stats (Profile → Stats); Home start button
  - [x] Library v1: search, atoms by topic, atom pages with "Practise this command"
  - [x] Tests: completion and help, session builder, token builder, rating, stats, each question
        screen (answer → feedback), a full session (602 tests)
  - [x] Joseph's check (below), PC and phone
- [ ] **P4 SRS + mastery** — due items appear on following days; mastery breakdown explains itself
  - [x] `ts-fsrs` 5.4.2 scheduler: cards rebuilt from the attempt log (`src/core/srs/scheduler.ts`)
  - [x] Rating mapping (§6.2); a re-asked item counts as a second try (assisted)
  - [x] Mastery ladder: level points, memory, gates, atom and topic mastery
        (`src/core/srs/mastery.ts`), breakdown on the topic page and atom pages
  - [x] Daily Review (due first, then new up to the daily limit, interleaved) and Mistakes queue
        (`/review`), with an "Everything / Commands only" switch
  - [x] Home "today": daily goal ring, streak with one freeze per week, start review, weak spots
  - [x] Exam-date cap, daily goal and new-per-day settings (Profile → Learning)
  - [x] Onboarding (`/welcome`, 3 screens) and L0 Learn card for new commands
  - [x] End-of-session "Level up!" and reviews due tomorrow; Stats: due forecast, mastery by topic
  - [x] Tests (scheduler, mastery, streak, review builder, learning state, screens): 643 tests
  - [x] Joseph's check (below), PC and phone: passed 2026-10-17
- [x] **P5 Topology + diagnose** — Joseph solves an investigate scenario by typing show
      commands on PC and by menu on phone
  - [x] SVG topology renderer (`src/features/topology/TopologyView.tsx`): device glyphs, interface
        labels, thicker trunks, EtherChannel oval, serial zigzag, annotations, text alternative
  - [x] `exhibit` screen (outputs, configs, topology + questions) and `investigate` screen
        (tap a device, type show commands with abbreviations, Tab, `?`, history and
        `| include/exclude/begin/section`; command list on phone)
  - [x] Stored-output engine (`src/core/diagnose/`) and `content:check` rules for outputs and
        topologies
  - [x] Diagnose activity on topic pages; exhibits and scenarios also come up in Daily Review
  - [x] "Which protocol is this?" scenarios for RIP, EIGRP and OSPF (+ static/OSPF route
        detective, OSPF passive-interface fault) in `troubleshooting-tools`; 4 topologies
  - [x] Wave 1 content: 13 topics, 448 templates (30 exhibit/investigate), 214 atoms
  - [x] Tests: stored outputs, filters, topology helpers, Wave 1 coverage (987 tests)
  - [x] Joseph's check (below), PC and phone: passed 2026-10-18
  - [ ] Packet Tracer checks V-100 … V-204 in `docs/VERIFY.md`; not blocking Phase 6
- [x] **P6 Accounts + sync** — progress made on phone appears on PC after sign-in; deleting the
      account removes all rows (done 2026-10-23)
  - [x] `supabase/migrations/0001_init.sql`: attempts + user_settings with RLS, grants,
        `pull_attempts` and `delete_my_account` functions (D-P6-02, D-P6-03, D-P6-08)
  - [x] Sync engine (`src/data/sync.ts`): batched insert-only push, cursor pull with overlap,
        settings last-write-wins, guest merge; runtime and triggers in `src/data/account.ts`
  - [x] Email sign-in (link, or code once custom SMTP exists, D-P6-09), Sync now, sign out,
        delete account (Profile → Account and sync)
  - [x] Download my data, Import data, Erase progress on this device (Profile → Your data)
  - [x] Privacy page (`/privacy`)
  - [x] Tests: sync with a fake server (idempotent push, paging, late rows, union of two devices,
        settings), export/import, sign-in → sync → delete with a mocked client, sign-in link (1022 tests)
  - [x] Joseph's Supabase project (EU, Frankfurt) set up; URL + publishable key in `.env.production`
  - [x] Joseph's check (below), phone and PC: passed 2026-10-23
- [x] **P7 Config labs** — the ROAS lab and the OSPF passive-interface troubleshoot lab are
      graded on the device state (done 2026-10-23)
  - [x] One router mode per routing protocol (D-P7-01, replaces D-P5-08)
  - [x] Device simulator `src/core/sim`: interfaces, VLANs, access/trunk + DTP, subinterfaces,
        static routes, OSPFv2 (neighbors, DR/BDR, SPF), generated show outputs, console
        messages on both ends of a link (D-P7-05)
  - [x] Lab grading per task on the final state; troubleshoot root cause as its own part
  - [x] `content:check` replays every lab: start-up config, initial fail, solution accepted,
        tasks pass after the solution (D-P7-03)
  - [x] Lab screen: terminal per device (Tab, `?`, history), Guided mode on the phone (D-P7-04),
        per-task marks and model answers from `R1>` (D-P7-02)
  - [x] Labs activity on topic pages, out of Daily Review (D-P7-06)
  - [x] 16 labs: VLANs (2), trunking (3), inter-VLAN ROAS (2), static routing (4), OSPF (5),
        incl. the ROAS lab (B.9) and the OSPF passive lab (B.10); 6 lab topologies
  - [x] Tests: simulator, lab grading, lab content checks, lab screen (1146 tests)
  - [x] Joseph's check (below), PC and phone: passed 2026-10-23
  - [ ] Packet Tracer checks V-300 … V-315 in `docs/VERIFY.md`; not blocking
- [x] **P8 v1.0 release** — release checklist (spec §11) complete (done 2026-10-24); Packet
      Tracer checks stay open in `docs/VERIFY.md`
  - [x] PWA: install (manifest, icons, install card after the 2nd session, iPhone explainer),
        offline after the first load, offline chip in the header, "New version available"
        toast (D-P8-01)
  - [x] Exam mode: 20 items / 30 min, no going back, score and full review at the end (D-P8-04)
  - [x] Wave 2 content: fhrp, ipv6, acl, cdp-lldp, ntp, dns, dhcp, snmp, syslog, ssh, nat
        (D-P8-05)
  - [x] Wave 3 content: port-security, dhcp-snooping, dai, host-os (D-P8-05, D-P8-08)
  - [ ] Packet Tracer checks V-400 … V-424 in `docs/VERIFY.md`
  - [x] Accessibility pass: axe-core on every screen, no violations (D-P8-09)
  - [x] Lighthouse: first visit 94 / 100 / 100; per-topic content packs left for Phase 9 (D-P8-10)
  - [x] README with screenshots and demo GIF; CHANGELOG with the v1.0.0 notes
  - [x] Joseph's check (below): passed 2026-10-24
  - [x] `v1.0.0` tag and GitHub Release, notes from `CHANGELOG.md`
- [ ] **P9+ Later** — growth items from spec §9, one at a time, each after Joseph's go
  - [x] Explainer pilot: OSPF DR/BDR election, 10 steps + quick check (D-P9-01)
  - [x] Joseph's check of the pilot (below): passed 2026-11-07, no changes, text stays English
  - [x] Session counter fix: only unsolved questions while some are left (D-QA-11)
  - [x] Subnetting drill (D-P9-02) and port number flash cards (D-P9-03)
  - [x] Port cards: CCNA ports only, 27 → 19 (D-P9-13)
  - [x] Port cards: CAPWAP added (21 ports), simple shuffled loop instead of FSRS (D-P9-14)
  - [x] Explainers: STP root bridge and port roles, OSPF neighbor states (D-P9-04)
  - [x] CCNA v2.0 exam codes on every topic (D-P9-05)
  - [ ] Joseph's check of the overnight work and of 2026-11-16 (below)
  - [x] Wireless principles concept quiz, the first v2.0 gap (D-P9-06)
  - [x] ~~Turkish explanations (D-P9-07)~~ removed: English only (D-P9-12)
  - [x] v2.0 gaps as concept quizzes: 5 new topics + OSPFv3, VRRP, SCP/SFTP facts (D-P9-08)
  - [ ] v2.0 command items: Packet Tracer checks V-500 … V-504, then typed practice
  - [x] Generated OSPF show outputs in labs; no stored lab outputs left (D-P9-09)
  - [x] Per-topic content packs: not needed (D-P9-10, D-P9-12)
  - [x] Daily reminder as a calendar event (D-P9-11)

## Joseph's check — Phase 7

On https://netdrill.vercel.app (Ctrl+Shift+R first), PC and phone:

1. PC: Practice → **Inter-VLAN routing** → **Labs**. The terminal starts at `R1>`. Type
   `enable`, `conf t`, configure R1 and SW1 (tap a device to switch), then **Check my work**.
   Each task gets a mark; a wrong task shows the model answer.
2. PC: in a lab, try `show ip interface brief`, `show vlan brief`, `do show ip route` and Tab /
   `?`. A link that comes up prints `%LINK-5-CHANGED` on both devices.
3. PC: Practice → **OSPF** → **Labs** → "R1 has no OSPF neighbor": find the cause with show
   commands, fix it, pick the root cause, Check. The neighbor comes up (`%OSPF-5-ADJCHG …
FULL`).
4. Phone: open any Labs. **Guided** is on: tap the lines in order for each task, Check.
5. Phone and PC: the topology fits the screen and nothing scrolls sideways.
6. Daily Review does not show labs; a wrong lab appears under Review → Mistakes.

## Joseph's check — Phase 6

On https://netdrill.vercel.app, phone and PC:

1. PC: Profile → Account and sync → type your email (the one your Supabase account uses) →
   **Send sign-in email**. Open the email in the same browser and click **Sign in**. NetDrill
   opens on Profile with "Signed in as …" and "Synced just now".
2. Phone: sign in with the same email. Your PC answers appear (Home ring, Stats, topic rings).
3. Phone: answer 5 questions. PC: switch to the tab (or press **Sync now**): the 5 answers are
   there.
4. Change the daily goal on PC; on the phone it changes after a sync.
5. Profile → **Download my data** saves a `netdrill-data-….json` file.
6. Profile → Privacy link opens the privacy page.
7. Last (only when you are done testing): **Delete account** → **Delete for good**. You are
   signed out; the progress on the device stays. Signing in again starts an empty account that
   gets this device's progress.

## Joseph's check — Phase 0

On PC and on phone, open the live URL and check:

1. The page loads with the dark theme and the NetDrill logo.
2. PC: the sidebar shows Home, Practice, Review, Library, Profile. Phone: the same five tabs at
   the bottom.
3. Each link opens its page and is highlighted as active.
4. Profile → Appearance → Light switches the theme; reloading the page keeps it.
5. Reloading on a sub-page (e.g. `/library`) does not show a 404.

## Joseph's check — Phase 1

Open https://netdrill.vercel.app/playground (or Profile → Developer tools → Engine playground).
On PC and on phone:

1. The example commands show one row per line: the prompt, what you typed, and below it the
   full command (e.g. `en` → `enable`) and the mode change.
2. `switchport trunk allowed vlan 10, 20` shows `% Invalid input detected at '^' marker.` with
   the `^` under the space after the comma.
3. `vtp mode transparent` (typed in interface mode) says it is a command for global
   configuration mode.
4. Set **Device model** to Catalyst 3560. `sw mo tr` now shows the "Command rejected" message.
5. Clear the commands box and type `c` with start mode `priv-exec`: you get
   `% Ambiguous command:  "c"`.
6. In "Grade against an expected answer", type `enable`, `configure terminal`, `vlan 10`,
   `name SALES` (one per line). Replace the commands with `en`, `conf t`, `vlan 10`,
   `name sales`: the result says **Correct**.
7. Phone: the page fits the screen; no sideways scrolling.

## Joseph's check — Phase 2

Open https://netdrill.vercel.app/content-preview (or Profile → Developer tools → Content
preview). On PC and on phone:

1. The box at the top says **Every item grades itself correct** in green.
2. Three topic buttons: CLI navigation (26), VLANs (21), 802.1Q trunks (29).
3. VLANs → the card "On SW1, create VLAN … and name it …": press **New variant** a few times.
   The VLAN number and name change in the question and in the answer; Self-grade stays
   **correct**.
4. 802.1Q trunks → the card "Make this Catalyst 3560 port a static 802.1Q trunk". Type
   `sw mo tr`: the result is **incorrect** with the "Command rejected" message. Replace it with
   `sw tr enc dot1q`, Enter, `sw mo tr`: the result is **correct**.
5. Read a few questions from topics you have studied. Anything that looks wrong: write it in the
   chat.
6. Phone: the page fits the screen; no sideways scrolling.

## Joseph's check — Phase 3

Open https://netdrill.vercel.app on PC and on phone.

1. Practice → **802.1Q trunks** → **Commands**: only "type the command" questions. Then
   **Quiz**: only choice, match, fill-in and order questions. Nothing turns red while you type.
   The topic ring grows with questions solved (not accuracy).
2. On a "Type the command" question (PC): type `sw`, press **Tab**: it becomes `switchport `.
   Type `mo ` and press `?`: a list (access, dynamic, trunk) appears.
3. On phone, a typed question opens in **Tokens**: tap the word chips, then **Check**.
4. Answer one question wrong on purpose: it comes back a few questions later ("Try again").
5. Finish 3 sessions in total (any topics, PC and phone together). Profile → Stats shows your
   answers.
6. Library → **Create a VLAN** → **Practise this command** starts a short session.
7. Anything that feels slow, confusing or boring: write it in the chat.

## Joseph's check — Phase 5

Open https://netdrill.vercel.app on PC and on phone.

1. Practice → **ping, traceroute, filters, debug, cross-topic diagnosis** (last topic) →
   **Diagnose**.
2. PC: on an "Investigate" question, tap a router in the drawing, type `sh ip prot` and press
   Enter: the output appears. Try `sh ip route | include D` and Tab after `sh ip ro`.
3. Answer the questions and press **Check**: each wrong answer is red, the right one green.
4. Phone: the same question; open a router and tap a command in the list instead of typing.
5. Practice → **OSPF** (or any Wave 1 topic): Commands, Quiz and Diagnose all have questions.
6. Anything that is hard to read on the phone (drawing, outputs): write it in the chat.

## Joseph's check — Phase 4

Open https://netdrill.vercel.app on PC and on phone.

1. Home shows the goal ring (0/20), the streak and "Today: … to review · … new".
2. Review → **Daily Review**: answer the questions. A command you have never practised first
   shows a "New command" card; press **Got it**.
3. Practice → a topic: under **Mastery**, tap a command. The list says what each level needs
   (points, memory) and why the percentage is what it is.
4. Answer one question wrong: it appears in Review → **Mistakes**. Fix it there.
5. **The next day:** Home and Review show items "to review". Do the Daily Review again; the
   streak goes up when you reach the daily goal.
6. Profile → Learning: change the daily goal; Home's ring follows.
7. Anything confusing, too much text or boring: write it in the chat.

## Session log

### 2026-10-15

- Read the spec; set up Joseph's machine (Node 24.14, npm 11.11, Git 2.53, VS Code 1.141).
- Created the private GitHub repo `Yusufyksl17/netdrill` and the Phase 0 skeleton.
- Pushed the skeleton; CI green on the first run.
- Connected Vercel (Hobby, `main` → production): https://netdrill.vercel.app
- Joseph's check passed on PC and phone (all 5 items). **Phase 0 done.**
- Next: Phase 1 (engine core): normaliser, grammar loader, prefix resolution, mode tracker,
  matcher, IOS error messages, grammar packs for `cli-basics`, `vlans`, `trunking`, dev playground.
- Phase 1 (engine core) built on `feat/engine-core`: engine, seven grammar packs, playground,
  272 tests green (all §5.9 cases). Decisions D-P1-01…08; Packet Tracer items V-001…V-009.
- Claude cannot merge PRs in this environment (blocked without a human review), so Joseph
  merges green PRs. The Phase 1 PR includes the Phase 0 docs commit from PR #1.
- Next: Joseph's check for Phase 1, then Phase 2 (content system: Zod schemas, loader,
  params + PRNG, `content:check`, misconceptions file, seed content for 3 topics).
- Reviewed the engine adversarially (five areas, each claim reproduced or refuted): about 37
  bugs confirmed and fixed with regression tests (519 tests). Main fixes: `no` forms without a
  value, mode-aware grading of blocks typed in any order, navigation lines in answers, Ctrl+Z
  crash, output filters and VLAN lists in grading, device-model gating, the subinterface
  encapsulation rule. Decisions D-P1-09…14; Packet Tracer items V-010…V-017.
- Joseph squash-merged PR #2 (engine + playground) into `main`; the site redeployed. PR #1
  (Phase 0 docs, already part of #2) was closed.
- Joseph's check for Phase 1 passed on PC (Catalyst 3560) and phone. **Phase 1 done.**
- Joseph paused for the day. Phase 2 starts when Joseph says so.
- Next: Phase 2 (content system): Zod schemas (§4, grammar packs included), content loader,
  params + seeded PRNG, `npm run content:check` (also in CI), misconceptions file, seed content
  for 3 topics (~60 templates).

### 2026-10-16

- Joseph said "Faz 2 başla". Phase 2 (content system) built on `claude/project-thread-osb71m`.
- Zod schemas, loader, params + PRNG, graders for every non-lab question type, cross-file
  checks and `npm run content:check` (now a CI step). Decisions D-P2-01 … D-P2-09.
- Content: 29 topics, 47 misconceptions, 48 atoms, 76 question templates for cli-basics, vlans
  and trunking; App. B.1 and B.6 copied in. `content:check` passes: 1056 variants self-grade.
- Packet Tracer items V-018 … V-024 added to `docs/VERIFY.md` (not blocking).
- Next: Joseph merges the PR and does the Phase 2 check. Then Phase 3 (Practice MVP) when
  Joseph says "Faz 3 başla": topic grid, session player for the six L1–L3 types (+ token
  builder), feedback panel, local attempts in Dexie, basic stats, Library v1.
- PR #5: the answer box on `/content-preview` got a visible border and placeholder (Joseph could
  not find it). PR #6: answers are checked only on Enter or **Check**, not while typing, and the
  answer and details sit under "Answer and details".
- Joseph's check for Phase 2 passed on PC and phone. **Phase 2 done.**
- Joseph's input for the Phase 3 practice screen (from testing `/content-preview`):
  - Little text on screen, one question at a time; simple and fun, closer to Duolingo.
  - No grading while typing; feedback comes when he submits.
  - Tab completion (`sw` + Tab) is expected (spec §5.6; marks the answer assisted).
  - Choice options must be tappable (the preview only lists them).
- Next: Phase 3 (Practice MVP) when Joseph says "Faz 3 başla".

### 2026-10-16 (Phase 3)

- Joseph said "Faz 3 başla". Phase 3 (practice MVP) built on `claude/phase-3-practice-koeg7n`,
  shaped by his feedback: simple, little text, Duolingo-like, grading only on Check, Tab
  completion like IOS, tappable options.
- Engine: `completeLine` (Tab) and `helpAt` (`?`) on top of the prefix resolver.
- Practice: topic grid, session player for the six L1–L3 types with token builder, feedback
  bar, relearning step, summary. Attempts in Dexie; basic stats; Library v1.
- Decisions D-P3-01 … D-P3-08. No new IOS syntax, so no new `VERIFY.md` items.
- Next: Joseph merges the PR and does the Phase 3 check (3 sessions on phone and PC). Then
  Phase 4 (SRS + mastery) when Joseph says so.
- Joseph's first check: the topic ring jumped to 50% after two answers (it showed accuracy),
  and he wants typing separate from choice questions. Rings now show questions solved
  (D-P3-10); topics offer Commands and Quiz instead of Quick / Standard / Long (D-P3-09).
- Order questions: Check waits for a line per step; wrong lines are struck through with the
  right line next to them (D-P3-11).
- PR #9 merged. Joseph's check for Phase 3 passed on PC and phone: no problems.
  **Phase 3 done.**
- He did not get the `show running-config | include hostname` question (output filters were
  new to him). The question now says "Use an output filter", has a hint with `| include <word>`,
  and a plainer explanation. Hints render `code` like explanations.
- Joseph found that Tab did nothing after `do` (`do sho` + Tab). Tab and `?` now work on the
  command after `do` as in privileged EXEC (V-025 to confirm in Packet Tracer).
- Next: Phase 4 (SRS + mastery) when Joseph says "Faz 4 başla".

### 2026-10-17 (Phase 4)

- Joseph said go for Phase 4 and asked the work to continue overnight.
- Built the learning loop: FSRS cards from the attempt log, mastery ladder with breakdown,
  Daily Review, Mistakes, goal ring and streak, onboarding, Learn cards, exam-date cap
  (D-P4-01 … D-P4-10). No database change: Phase 3 attempts are used as they are.
- Next: Joseph merges the PR, then the Phase 4 check (it needs two days: item 5).
- After deploys, an old open tab crashed on a missing chunk; it now reloads once and shows a
  friendly screen otherwise (D-P4-11).
- Joseph's check: the match question felt like a chore and the percentages were confusing.
  Match is now a tile game that checks itself (D-P4-12); the topic page shows levels per
  command and "X of Y mastered" instead of small percentages (D-P4-13).

### 2026-10-17 (learning quality check 1)

- Joseph asked for regular checks that the app is built around real learning. The checklist and
  findings live in `docs/LEARNING_AUDIT.md`; a check runs weekly and at each phase end.
- Fixes (D-QA-01 … D-QA-04): 9 questions so every atom can be practised and every command can
  reach "mastered"; facts show "Known"; the answer right after a Learn card is assisted; typed
  questions without a hint show the command's syntax. `content:check` warns about coverage gaps.

### 2026-10-17 (Phase 5)

- Joseph said go for Phase 5 (the Phase 4 two-day check is still open in its own thread).
- Built the diagnose level: topology renderer, `exhibit` and `investigate` screens, stored
  outputs with IOS output filters, a Diagnose activity, content checks for outputs and
  topologies (D-P5-01 … D-P5-05).
- Wave 1 content written per topic pair in parallel and reviewed: device-hardening,
  switch-basics, interfaces-ipv4, inter-vlan, stp, etherchannel, static-routing, rip, eigrp,
  ospf, plus the protocol-detective scenarios. 448 templates, `content:check` passes
  (D-P5-06 … D-P5-09). Packet Tracer items V-100 … V-204.
- Merged learning quality check 1 (#14). Its coverage check finds no gaps in Wave 1 except
  draft questions waiting on Packet Tracer (V-1xx); added an EIGRP basics question.
- Joseph's check (first pass): repeated Diagnose questions fixed (D-P5-10), topic cards all
  the same height, exhibit outputs fit without sideways scrolling on a laptop, R1 prompt for
  routing examples (D-P5-11).
- Next: Joseph merges the PR and does the Phase 5 check. Then Phase 6 (accounts + sync) when
  Joseph says so.

### 2026-10-18 (test pass before Phase 6)

- Joseph asked for a full test of the site and of the content's accuracy before Phase 6.
- Every topic × activity (Commands, Quiz, Diagnose) was played through automatically on a PC
  and a phone screen size, plus every page; no crashes, console errors or sideways overflow.
- Content accuracy review of all 458 questions and 214 commands (D-TP-01). Fixes include a
  2911 exhibit that used a FastEthernet port (2911s have only GigabitEthernet), an `ip route`
  IOS would refuse, the reload save prompt, a RIP "passive-interface" claim, wrong atoms on two
  diagnose scenarios and missing Gi0/2 lines in stored outputs. 12 new Packet Tracer items.
- Engine: bridge priority step of 4096, `show ip route connected` (D-TP-02).
- Screens: one score number on the summary, stable question counter, folded Library, topics
  editing from Profile (D-TP-03, D-TP-04).
- Next: Joseph merges the PR and checks it on his phone. Then Phase 6 (accounts + sync) when he
  says so.

### 2026-10-18 (Joseph's feedback)

- "I don't know" button under every question and a **Don't know** list in Review with the
  topics where the gaps are (D-QA-05).
- The per-command level panel shows steps with marks instead of point fractions (D-QA-06).

### 2026-10-18 (keyboard sound)

- Mechanical keyboard sound while typing commands, from real CC0 recordings (D-KS-01).
  Profile → Sound: on/off, Deep / Tactile / Office, volume, a box to try it. Off by default on
  phones. The first, synthesised version was replaced after Joseph's feedback.
- Next: Joseph listens on the preview and picks a switch; then Phase 6 when he says so.

### 2026-10-18 (Phase 5 done)

- Joseph checked the live site after the Phase 5 fixes, the test pass and the follow-ups
  (#16 … #19) and said everything is OK: **Phase 5 is done**. Packet Tracer items stay open and
  do not block Phase 6.
- Queued: an animation pilot (OSPF DR/BDR, step by step) after the test pass, as Joseph asked.
- Next: Phase 6 (accounts + sync) when Joseph writes "Faz 6 başla". It needs a free Supabase
  account from him.

### 2026-10-23 (Phase 6)

- Joseph resumed after a week's pause. Phase 6 built in PR #21: Supabase migration with RLS,
  sync engine, sign-in, Download/Import my data, delete account, privacy page (D-P6-01 …
  D-P6-09). Joseph created the Supabase project (EU, Frankfurt) and ran the migration.
- Supabase now locks email templates unless custom SMTP is set up, so sign-in uses the default
  email's link (D-P6-09). Custom SMTP (for codes, and for the installed PWA) is left for Phase 8.
- Joseph's check: signed in on PC and phone by email link, progress matched on both after a
  sync; Delete account left the `attempts` table and Users list empty while progress stayed on
  the device. **Phase 6 is done.**
- Next: Phase 7 (config labs) when Joseph writes "Faz 7 başla". Still queued: the animation
  pilot (OSPF DR/BDR election).

### 2026-10-23 (Phase 7)

- Joseph started Phase 7. One PR: router modes per protocol (D-P7-01), the lab simulator,
  state grading, the lab screen with Guided mode, 16 labs, docs (D-P7-01 … D-P7-07,
  V-300 … V-315).
- Joseph noticed that typing questions start in the right mode, so he does not practise getting
  there (`enable`, `conf t`), which the exam needs. Labs start at `R1>` now (D-P7-02); moving the
  Commands questions to `R1>` is queued for right after Phase 7.
- Joseph's check found that the terminal's command line slid under the Check bar as output
  grew; fixed in PR #24 (the page now scrolls with it). Joseph then passed the check.
  **Phase 7 is done.**
- Next: Commands questions start at `R1>` (Joseph), then Phase 8 when Joseph says go. The
  animation pilot (OSPF DR/BDR election) stays queued.

### 2026-10-23 (Commands start at `R1>`)

- Every Commands question now starts at `R1>`/`SW1>`; the learner types `enable`,
  `configure terminal` and the interface or process line (D-CMD-01). 50 sub-mode questions
  name their interface or process now; questions about a mode itself keep their start.
- Joseph's check: Practice → any topic → Commands. The prompt shows `SW1>`/`R1>`; a command
  typed in the wrong mode gets the IOS message, and the correct answer starts with `enable`.

### 2026-10-23 (simpler screens, Joseph's feedback)

- Joseph found the screens cluttered and the mistakes rule unclear. One PR (D-UX-01 … D-UX-06):
  every wrong answer comes back at the end of the session; Home shows one number (the daily
  goal); the per-command level list left the topic page; Profile is one stats card and a short
  settings list; 20 or 40 questions per session; precise feedback for a missing `| include`.
- Scenario sets (D-UX-07): pilot with two OSPF sets on the OSPF topic page.
- Next: Joseph tries the pilot (OSPF → Scenarios) and says whether other topics get sets.
  V-316 added to the Packet Tracer list.

### 2026-10-23 (scenario sets for the main topics)

- Joseph liked the OSPF pilot. Scenario sets now exist for VLANs, trunking, inter-VLAN, static
  routing, STP, EtherChannel and EIGRP too (D-UX-08), one set each.
- Next: Phase 8 when Joseph says go. Still queued: the animation pilot (OSPF DR/BDR election).

### 2026-10-24 (repeated question fix)

- Joseph saw one question eight times in a row in a long Commands session. Fixed (D-QA-07): one
  template at most three times per session, spread apart; small topics give shorter sessions.
- Joseph saw a question that needs `router ospf 1` before the one that teaches it. Fixed for all
  topics (D-QA-08): path commands are taught first, by order and by a Learn card.

### 2026-10-24 (Phase 8: PWA)

- Joseph said go for Phase 8. Plan: PWA, Exam mode, Wave 2 content in a few PRs, Wave 3, then
  polish, README and the `v1.0.0` tag, one PR after another.
- Joseph's decisions: sign-in stays the email link (no custom SMTP for now, D-P8-02); the
  animation pilot (OSPF DR/BDR election) is the first job of Phase 9 (D-P8-03).
- PWA (D-P8-01): NetDrill installs as an app and practice works offline after the first visit.
- Joseph's check (PWA): on the Android phone in Chrome, finish two sessions, then Home shows
  **Install NetDrill**; after installing, open it from the home screen, turn on airplane mode:
  practice still works and the header says **Offline**. After the next deploy the app shows
  **New version available → Reload**.

### 2026-10-24 (Phase 8: Exam mode)

- Review → **Exam mode** (D-P8-04): 20 questions in 30 minutes from the studied topics (or all),
  no going back and no feedback until the end; then the score, a per-topic list and a review of
  every answer.
- Joseph's check (Exam mode): Review → Exam mode → Start exam. Answer a few, skip a few; the
  clock counts down. At the end the score and topics show; **Review answers** walks through each
  question with the right answer.

### 2026-10-24 (Phase 8: Wave 2 and Wave 3 content)

- 15 new topics (D-P8-05): ssh 34 templates, cdp-lldp 31, ntp 31, dns 21, syslog 26, snmp 21,
  dhcp 33, acl 46, nat 29, ipv6 38, fhrp 29, port-security 29, dhcp-snooping 22, dai 18,
  host-os 36. 175 atoms and 444 templates in all, every topic with Learn cards, Commands, Quiz and exhibits.
- Each topic played through in Commands, Quiz and Diagnose with no errors on a phone-sized
  screen. 25 new Packet Tracer checks (V-400 … V-424).
- PC commands (host-os) are typed at `C:\>`, `$` or `%` and graded by exact words (D-P8-08).
- Joseph's check (content): Practice → **NAT**, **ACLs**, **IPv6**, **Port security** and **PC commands** (type `ipconfig /all` at `C:\>`): each has
  Learn cards, and Commands and Quiz sessions run to the end. Exam mode → All topics now asks
  questions from the new topics too.
- Next: the accessibility pass, Lighthouse, README and `v1.0.0`.

### 2026-10-24 (Phase 8: accessibility, performance, README)

- Accessibility (D-P8-09): axe-core found low contrast in the light theme and on the disabled
  Review card, two screens without a `main` landmark, and scroll boxes the keyboard could not
  reach. All fixed; no violations left on any screen.
- Performance (D-P8-10): Lighthouse mobile went from 57 to 94 on a first visit. A practice page
  opened cold is about 72, because all content is one package; per-topic packages are a Phase 9
  item.
- README rewritten for v1.0 with phone and desktop screenshots, a demo GIF, the learning
  approach, features by level and an architecture diagram. `CHANGELOG.md` holds the v1.0.0 notes;
  the version is 1.0.0.

### 2026-10-24 (v1.0.0)

- Joseph's Phase 8 check passed. GitHub reviewed: CI green on main, no open PRs or issues,
  description and website set, README images and licences in place. Joseph created the
  `v1.0.0` tag and GitHub Release from the Releases page (the cloud session cannot push
  tags). The Phase 4 check box, passed on 2026-10-17, is now ticked too.

## Joseph's check — Phase 8

On https://netdrill.vercel.app (Ctrl+Shift+R first):

1. Phone: install NetDrill (Home → Install, or Chrome menu → Install app). Open it from the home
   screen, turn on airplane mode, and practise a topic.
2. Practice → **NAT**, **ACLs**, **IPv6**, **Port security**, **PC commands**: Learn cards,
   Commands and Quiz run to the end.
3. Review → **Exam mode** → Start exam: finish it and open **Review answers**.
4. Profile → Theme → Light: text and buttons are easy to read.
5. GitHub: the repository page shows the new README with pictures and the moving demo.

Passed 2026-10-24: Joseph checked the live site and found no problems. **Phase 8 done; v1.0.0
tagged.** The Packet Tracer checks in `docs/VERIFY.md` stay open and are tracked there.

### 2026-10-25 (typo in a typed answer)

- Joseph got "Not quite" for a right answer with one mistyped line before it. Fixed (D-QA-09):
  rejected lines are left out of grading; a retry of the command itself counts as helped.
- Joseph questioned the EIGRP `network .184 0.0.0.3` question. Wording made clear and distractors
  that IOS might accept replaced in the EIGRP and OSPF `network` questions (D-QA-10, V-425).

### 2026-11-07 (Phase 9: explainer pilot)

- Joseph said continue: Phase 9 starts with the animation pilot he chose (D-P8-03).
- OSPF → **How it works** → **DR/BDR election** (D-P9-01): ten steps with a moving picture and a
  quick check at the end. Facts checked by a test that runs the election rules.
- Next: Joseph's check of the pilot, then the next Phase 9 item from the list in the thread.

## Joseph's check — Phase 9 pilot

On https://netdrill.vercel.app (Ctrl+Shift+R first), phone and PC:

1. Practice → **OSPF** → **How it works** → **DR/BDR election**.
2. Go through all ten steps with **Next** (on the PC also the → key). The dots move on the
   Hellos and updates steps; roles and FULL / 2-WAY lines appear as the text says.
3. Last step: answer the question; the right answer turns green and R1's role appears.
4. Tell Claude: is it clear, too fast or slow, too much text? Which topics should get one next?

Passed 2026-11-07: after the clearer-text round Joseph said everything is fine, no more changes.

### 2026-11-13 (explainer easier to find)

- Joseph could not find the DR/BDR explainer. It now sits at the top of the OSPF topic page, and
  the Practice list shows an **Animation** chip on the topic.

### 2026-11-14 (overnight: drills, explainers, v2.0 tags)

- Joseph gave full autonomy for the night. Done in one PR: the session counter fix (D-QA-11),
  the subnetting drill (D-P9-02), port number flash cards (D-P9-03), the STP and OSPF neighbor
  explainers (D-P9-04) and CCNA v2.0 exam codes on every topic (D-P9-05).
- Next: Joseph's check (below). Then the v2.0 content gaps, starting with the ones that are
  pure knowledge (wireless, virtualization) and need no Packet Tracer check.

### 2026-11-14 (learning check 4)

- OSPFv3 questions moved from OSPF to IPv6, after link-local addresses are taught (D-QA-12).
  Two wordings fixed (SCP/SFTP, AH and NAT).

### 2026-11-23 (content licence)

- Content licence changed to CC BY-NC-SA 4.0 (D-LIC-01); code stays MIT. Joseph's check: Profile →
  About and developer tools shows "Question content: CC BY-NC-SA 4.0".

### 2026-11-23 (Packet Tracer checks)

- All 156 items in `docs/VERIFY.md` were run in Packet Tracer 9.0.0 and have a result
  (D-PT-01). 24 draft items moved to `review`; 5 stay `draft` because Packet Tracer lacks the
  command. Content fixes: SVI up/down (V-127, V-311), EIGRP/OSPF `network` with a mask (V-183),
  `ip ospf priority 0` on the DR (V-221), `ip routing` default (V-223), the `show controllers`
  DCE/DTE lines (V-123), 25 Packet Tracer platform notes and the keyword lists. Simulator:
  V-307, V-308, V-320.

### 2026-11-25 (before going public)

- Feedback for a different command fixed (D-PUB-02), phone lab layout and topology labels
  (D-PUB-03), README brought up to date (35 topics, roadmap, VERIFY, two new screenshots), the
  spec removed from the repository (D-PUB-01).
- First visit: Select all / Clear on the topics screen, no answer-mode question (D-PUB-04).

### 2026-11-28 (learning check 6)

- The 24 questions that the Packet Tracer checks moved out of draft read for accuracy. Two
  fixed: the duplex question now describes a real mismatch (100/full against auto), and the
  password length fits the minimum (D-QA-13). A duplicated D-PT-01 entry in DECISIONS removed.

### 2026-11-28 (wrong value that looks right)

- A "value is different" answer now says which value and names look-alike characters, after
  `LAN1O` (letter O) looked identical to `LAN10` (D-QA-14).

### 2026-12-04 (global examples)

- Turkey-specific example values replaced with global ones: `clock timezone EST -5` and SNMP
  location `Building1-Floor2` (D-CNT-01).

### 2026-12-14 (port cards loop)

- Port cards: CAPWAP control 5246 and data 5247 added (21 ports, one card each, service → port).
  Every round shows all 21 in a new random order: Show answer, then Next; no grading and no
  spaced repetition (D-P9-14).

### 2026-12-26 (scenario output questions)

- The STP, OSPF ("not neighbors") and inter-VLAN scenario sets no longer repeat a Diagnose
  exhibit: each has a new output question that only the set asks (`scenarioOnly`, D-UX-09).
  New outputs wait on V-520 … V-522.

### 2026-12-30 (equivalent ACL answers)

- Commands answers for ACL entries accept the equivalent IOS forms: `host X` / `X 0.0.0.0`,
  `any` / `0.0.0.0 255.255.255.255`, bare `X` in standard ACLs, and port names or numbers after
  `eq` (D-QA-16). `ftp-data` added to the TCP port keywords. Tests:
  `tests/engine/acl-equivalence.test.ts`.

### 2026-12-30 (finished activity shows its review length)

- A finished Commands, Quiz, Diagnose or Labs card keeps `✓ 9/9` and says
  `Done · Review N questions`, N = the session's real length (D-UX-10). Test in
  `tests/app/practice.test.tsx`.

### 2027-01-02 (learning check 9: equivalent answers)

- The grader accepts more spellings of a correct answer: syslog level numbers, IPv6 addresses,
  `ip domain name` / `ip domain lookup`, `end` after the RIP answers, and ports or VTY lines
  configured in two steps (D-QA-19). V-523 asks for a check of `ip domain name`.

### 2027-01-01 (Start over on a topic)

- A topic page that has answers shows **Start over** next to "Commands in this topic". After a
  confirmation the topic's ring, counts, cards, mastery and mistakes go back to 0; other topics,
  the streak and the answer log stay (D-UX-11). The reset is a synced setting merged per topic,
  so a second device follows it. Tests: `tests/srs/resets.test.ts`, `tests/data/sync.test.ts`,
  `tests/app/practice.test.tsx`.

### 2027-01-01 (exam review shows your answers)

- Exam review shows what the learner answered on every question type (chosen options, blanks,
  typed lines, order, matches, labs); chosen options say **Your answer** (D-UX-12). Test in
  `tests/app/exam.test.tsx`.

### 2027-01-01 (channel-protocol accepted in EtherChannel answers)

- Commands answers may add `channel-protocol lacp` (with mode active/passive) or
  `channel-protocol pagp` (with desirable/auto); a mismatched protocol or `mode on` is still
  wrong (D-QA-17). Tests in `tests/engine/regressions.test.ts`.

### 2027-01-01 (Tab and ? know interface types)

- `interface port?` no longer says `% Unrecognized command`: Tab and `?` now complete and list
  interface types of the device model (D-QA-18), in Commands, Labs and Diagnose. Tests in
  `tests/engine/complete.test.ts`.

### 2026-12-28 (OSPF timer lab accepts either side)

- `ospf.timers.troubleshoot.001` (rev 2) passes when the adjacency comes back, whether R2 returns
  to the default timers or R1 matches R2's 5/20 (D-QA-15). Other troubleshoot labs checked: none
  rejects a valid fix the same way.

## Joseph's check — Phase 9, 2026-11-16

On https://netdrill.vercel.app (Ctrl+Shift+R first), phone:

1. Practice → **Single-area OSPFv2** → Labs → a troubleshoot lab. Type `show ip ospf interface
brief` and `show ip protocols`, fix the fault, type them again: the outputs change.
2. Profile → **Daily reminder** → pick a time → **Add to calendar**. The phone asks to add the
   event; check that the alert comes at that time.

## Joseph's check — Phase 9 overnight work

On https://netdrill.vercel.app (Ctrl+Shift+R first), phone:

1. Practice → **Quick drills → Subnetting** → Easy → Start: answer ten questions; after each
   one the steps explain the answer. Try Medium too.
2. Practice → **Quick drills → Port numbers**: flip cards, tap "I didn't know" once (the card
   comes back a few cards later), finish the round, then **Keep going**.
3. Practice → **STP/RSTP** → How it works → **Root bridge and port roles**: all 8 steps and
   the question. Then **Single-area OSPFv2** → **Neighbor states**.
4. A topic you have mostly solved → Quiz: the counter shows only the questions still left.
5. Topic pages show "Exam v1.1 … · v2.0 …"; RIPv2 says "Not in CCNA v2.0".
6. Practice → **Wireless principles** (new, at the end of the list) → Quiz: 19 questions on
   bands, channels, SSID/BSS/ESS and interference.
7. Practice → the end of the list: **Virtualization**, **IPsec and VPNs**, **Storm control and RA
   guard**, **Network management and automation**, **AI in network operations**. Each Quiz runs to
   the end; the AI topic page says "Exam v2.0: 5.1, 5.2 (new in v2.0)".

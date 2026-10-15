# Progress

Phase plan: `PROJECT_SPEC.md` §9. Each phase ends with tests green, a deployed preview,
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
- [ ] **P2 Content system**
- [ ] **P3 Practice MVP**
- [ ] **P4 SRS + mastery**
- [ ] **P5 Topology + diagnose**
- [ ] **P6 Accounts + sync**
- [ ] **P7 Config labs**
- [ ] **P8 v1.0 release**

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

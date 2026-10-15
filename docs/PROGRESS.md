# Progress

Phase plan: `PROJECT_SPEC.md` §9. Each phase ends with tests green, a deployed preview,
Joseph's check and this file updated.

## Phase checklist

- [ ] **P0 Setup** — live URL shows the shell on phone and PC; CI green
  - [x] Vite + React + TypeScript (strict) + Tailwind CSS + shadcn/ui
  - [x] ESLint, Prettier, Vitest
  - [x] App shell: sidebar (desktop) / tab bar (phone), five sections, dark + light theme
  - [x] Docs: README, licences, DECISIONS, PROGRESS, CONTENT_GUIDE, VERIFY, spec copy
  - [x] GitHub Actions CI (`.github/workflows/ci.yml`)
  - [ ] CI green on GitHub
  - [ ] Vercel project connected; production URL live
  - [ ] Joseph's check (phone + PC)
- [ ] **P1 Engine core**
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

## Session log

### 2026-10-15

- Read the spec; set up Joseph's machine (Node 24.14, npm 11.11, Git 2.53, VS Code 1.141).
- Created the private GitHub repo `Yusufyksl17/netdrill` and the Phase 0 skeleton.
- Next: push, CI green, connect Vercel, Joseph's check.

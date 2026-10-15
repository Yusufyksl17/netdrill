# Decisions

Deviations from `PROJECT_SPEC.md` and choices the spec leaves open. Newest first.

## 2026-10-15 — Phase 0 setup choices

**D-P0-05 · Branch protection deferred while the repo is private.**
Spec §8.9 asks for branch protection on `main` (CI must pass). Joseph chose to keep the repo
private for now, and GitHub Free does not offer branch protection on private repositories. CI
still runs on every push and PR. Branch protection is turned on when the repo becomes public.

**D-P0-04 · `content:check` not in CI yet.**
Spec §8.9 lists `npm run content:check` as a CI step. The script is built in Phase 2, so CI
runs typecheck, lint, test and build until then. The step is added in Phase 2.

**D-P0-03 · `npm run lint` also runs `prettier --check`.**
Formatting is checked in CI through the lint step, so unformatted code fails the build. Line
endings are forced to LF (`.gitattributes`) so Windows checkouts pass the same check.

**D-P0-02 · Versions pinned at setup (spec §8.1: "current stable versions").**
Node 24 LTS (`engines: >=22`), Vite 8.3, React 19.3, React Router 8.4, TypeScript 6.0,
Tailwind CSS 4.3, ESLint 10, Vitest 5.0. TypeScript 7 was available but `typescript-eslint`
supports only `<6.1`, so TypeScript 6.0 is used. Exact versions are in `package.json`.

**D-P0-01 · shadcn/ui helpers live in `src/lib/utils.ts`.**
Spec §8.2 has no `lib/` folder. shadcn/ui expects its `cn()` helper at `@/lib/utils`, so that
path is kept to make `npx shadcn add <component>` work without extra configuration.

# Decisions

Deviations from `PROJECT_SPEC.md` and choices the spec leaves open. Newest first.

## 2026-10-15 — Phase 1 engine review fixes

An adversarial review of the engine confirmed about 37 bugs; the fixes needed these choices.

**D-P1-14 · Device rules tracked per session.**
3560 trunk encapsulation is remembered per interface, for every member of an interface range,
and for "the current interface" when a session starts in interface mode without a name.
`no switchport trunk encapsulation` resets it. A router subinterface needs
`encapsulation dot1q` before `ip address` (spec App. E message, App. D
M-SUBIF-IP-BEFORE-ENCAP); a session that starts in a subinterface is treated as a fresh one.

**D-P1-13 · Canonical values.**
VLAN lists are stored as the sorted set merged into ranges (`20,10` → `10,20`, `10,11,12` →
`10-12`), and interface ranges as the sorted, merged member list, so equal sets compare equal
(spec §5.5). The typed text is still validated (no spaces after commas; at most five range
groups, V-012). OSPF areas normalise to decimal (`0.0.0.0` → `0`).

**D-P1-12 · Number ranges and masks.**
The pattern DSL accepts `<number:min-max>` (e.g. `ip ospf priority <number:0-255>`), so
out-of-range values are `% Invalid input` (ranges in V-015). Subnet masks must be contiguous; a
non-contiguous mask is shown as `% Invalid input` until the real IOS message is checked (V-011).

**D-P1-11 · Show commands also run in user EXEC.**
Every show command except `show running-config` and `show startup-config` is accepted at the
`>` prompt, as IOS does at privilege level 1 (V-010). The spec tables mark them "priv" because
that is where they are usually typed.

**D-P1-10 · Commands are gated by device model (spec App. C.3).**
`switchport`, VLAN, VTP, STP and EtherChannel commands exist only on the switches; `ip routing`,
`ip route`, `router ospf` and `ip ospf` exist on the 3560, 3650 and the routers, not on the
L2-only 2960 (V-013). A first word that exists only on another model is `% Invalid input`, not
"not simulated".

**D-P1-09 · `noPattern` for negated forms.**
IOS usually lets the value go after `no` (`no description`, `no switchport access vlan`,
`no ip ospf cost`). A signature can now give `noPattern`, the form accepted after `no`. The
field is optional, so existing packs keep working; it is part of the grammar schema in Phase 2.

## 2026-10-15 — Phase 1 engine choices

**D-P1-08 · `src/core` is kept pure by a lint rule.**
ESLint blocks imports of React, UI, app or data code and browser globals inside `src/core`, so
the engine stays a plain TypeScript library that runs in tests, scripts and (later) a worker.

**D-P1-07 · Pack validation is hand-written until Phase 2.**
`compileGrammar` checks pack shape and patterns and throws clear errors. The Zod content
schemas (§4) arrive in Phase 2 with `content:check`; grammar packs move onto them then.

**D-P1-06 · `?` help, Tab completion and `semantic` checks are deferred.**
§5.6 help and Tab belong to the type-command player, so they are built in Phase 3 (the
resolver already has the candidate lists they need). `semantic` checks such as
`ospfNetworkCoversInterface` need device state, so they come with topology work (Phase 5/7).

**D-P1-05 · Matcher details the spec leaves open.**
The expected answer is parsed from the same start state as the learner, and an expected answer
that does not parse is a content error (thrown; `content:check` will catch it in Phase 2).
`do show …` and `show …` typed after `end` count as the same line. With `nameCase:
"insensitive"`, word and rest-of-line arguments (names, descriptions) compare case-insensitively;
passwords always compare case-sensitively. Value errors report the learner's raw text.
Updated after the review: `strict` and `mode-aware` compare each line together with the mode and
context it ran in (a mode-entering line typed from a sub-mode counts as global, because IOS
jumps there); `any` stays plain multiset equality. `exit`/`end` lines are optional on both sides
when `allowExtra` is `"navigation"` or the answer contains a show command (leaving config mode is
as good as `do show`), and required otherwise; an answer made only of navigation lines (`end`)
always needs them. Extra `do` lines are tolerated only for `do show`. Strict order is checked as
a subsequence, so tolerated extras do not break it. The diff lists every differing line; a
line in the wrong context points at the line that entered the context. Output filters are part
of the answer. Misconceptions are reported only when the answer is not correct (spec §5.2).

**D-P1-04 · Real keywords the engine does not model yet are "not supported", not "wrong".**
A first word (or the word after `no`) that is a real IOS keyword for the mode (from `siblings`)
but has no signature in any pack returns `NetDrill does not simulate "<word>" in <mode> yet.` (error class
`not-supported`) instead of `% Invalid input`, so a learner is never told a real command is
wrong. Unknown words still get the IOS message.

**D-P1-03 · Wrong-mode policy.**
Commands that enter a mode (`interface`, `vlan`, `router ospf`) are accepted from any config
sub-mode, as IOS does (§5.4). Other global commands typed in a sub-mode are graded
`wrong-mode`, as the §5.9 test (`ip route …` in config-if) requires, even though real IOS may
accept them (`VERIFY.md` V-003). EXEC commands typed in config mode get a hint to use `do` or
`end`. The 3560 trunk rejection (M-TRUNK-ENCAP-AUTO) is graded `wrong-order`, because the fix
is to set the encapsulation first. A real keyword of the current mode that is not simulated is
reported as not supported, never as wrong-mode, and interface commands typed on a subinterface
are not wrong-mode either (a subinterface is still an interface).

**D-P1-02 · Extra packs beyond the Phase 1 list.**
§5.9 needs `router ospf` and `network … area`, so `ospf` and `static-routing` packs exist now.
`stp` and `etherchannel` hold only their show commands so `do show spanning-tree` and similar
lines parse. Their config commands are added with each topic's content.

**D-P1-01 · Pack IDs follow §5.3 and the lab example, not the phase table.**
The phase table names packs for `cli-basics`, `vlans` and `trunking`. §5.3 and the ROAS lab
example (`commandProfile`) use `l2-access-trunk` and `router-subif`. VLAN and trunk commands
share `l2-access-trunk`; router subinterface commands live in `router-subif`.

## 2026-10-15 — Working mode

**D-P0-06 · Claude runs the GitHub flow end to end.**
Joseph asked Claude to handle the project in the background. Claude works on feature branches,
opens a PR per logical change, and merges it once CI is green. Joseph's involvement is the
"Joseph's check" at the end of each phase (spec §9) and Packet Tracer checks for items in
`docs/VERIFY.md` (spec §4.9). Spec rules still apply: ask before stack swaps, breaking
content-schema changes or deleting user data (§10.8).

Update (2026-10-15): this cloud environment does not let Claude merge a PR without a human
review. Until that changes, Joseph merges each green PR with **Squash and merge**.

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

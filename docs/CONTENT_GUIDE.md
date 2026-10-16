# Content guide

How NetDrill questions are written and reviewed. The full content model is in
`PROJECT_SPEC.md` §4; this page is the short version for contributors.

## Where content lives

| Path                                      | What                                        |
| ----------------------------------------- | ------------------------------------------- |
| `content/topics.json`                     | All 29 topics (spec §4.2)                   |
| `content/misconceptions.json`             | Misconception library (spec App. D)         |
| `content/grammar/*.json`                  | Grammar packs for the command engine (§5.3) |
| `content/topics/<topic>/atoms.json`       | Command atoms of one topic (§4.3)           |
| `content/topics/<topic>/questions/*.json` | Questions, one file per type (`mcq.json` …) |
| `content/topologies/*.json`               | Topologies (from Phase 5)                   |

The schemas are in `src/core/content/schema.ts` (Zod). Objects are strict: a misspelt field
name is an error.

## Ids

- Atom: `<topic>.<slug>`, e.g. `trunking.allowed-vlan-add`.
- Question: `<topic>.<atom-slug>.<kind>.<nnn>`, e.g. `vlans.access-vlan.type.002`. `kind` is
  `mcq`, `multi`, `match`, `fill`, `order`, `type`, `lab`, `exhibit`, `investigate` or
  `troubleshoot`. Ids are stable forever; bump `rev` when the meaning changes.
- Misconception: `M-UPPER-CASE`. `"detector": "engine"` when `src/core/engine` reports it,
  `"content"` when questions only test it.

## Parameters

`{name}` placeholders in a question are filled from `params` (spec §4.5). `vlanId` defaults to
2–1001 and never produces 1002–1005; `distinct` keeps values apart (e.g. data ≠ voice VLAN). An
`ipv4Subnet` param is written as `a.b.c.d/p`; use `derived` params for its mask, first host and
so on. The same question id and attempt number always give the same variant.

## `npm run content:check`

Runs in CI. It checks:

- every file against its schema, and unique ids;
- links: atoms, `verifyWith`, misconceptions, topologies, prerequisites, and the atoms named by
  grammar packs (for topics that have an `atoms.json`);
- atom `example` commands parse in the atom's mode;
- question shape: id format, prompt matches device + mode, one correct option for `mcq`,
  `selectCount` correct options for `multi-select`, blanks match the template, blocks are valid;
- **self-grading:** 50 variants of each parameterised question (one for the others); every
  variant's own answer must grade `correct` through the real graders, and command lines shown in
  `fill-blank` and `order-lines` questions must parse on the stated device model.

Warnings (e.g. a config atom without `verifyWith`) are printed but do not fail the check.

The developer page `/content-preview` (Profile → Developer tools) shows every question with one
variant, its answer and its self-grade, and lets you type answers to `type-command` questions.

## Status

- `draft`: depends on something listed in `docs/VERIFY.md`; hidden unless "Show drafts" is on.
- `review`: passes `content:check`; waiting for a Packet Tracer spot check.
- `published`: checked.

## Workflow

1. **Draft:** atoms and questions are written per topic with `status: "draft"`.
2. **Check:** `npm run content:check` validates schema, IDs, self-grading and parameter variants.
3. **Review:** commands listed in `docs/VERIFY.md`, every `authored` output and captured `?`
   keyword lists are checked in Packet Tracer (or real IOS).
4. **Publish:** after review, set `status: "published"`.

## QA checklist (per question)

- [ ] One clear task; the stem says device + mode or shows the prompt.
- [ ] Canonical answer is valid IOS syntax for the stated device model.
- [ ] Every distractor is wrong for one specific, explainable reason.
- [ ] Explanation says _why_, not only _what_; at most 3 sentences + anatomy.
- [ ] Related verify command named (config items).
- [ ] No copied text from Cisco, Jeremy's IT Lab, Boson or any exam dump.
- [ ] Parameters can't produce invalid values (VLAN 1002–1005, overlapping subnets…).
- [ ] Outputs realistic, column-aligned, consistent with the topology (IPs, interface names, RIDs).

## Language

Stems, options, commands, outputs and UI are always English. Only explanations are localisable
(English default; Turkish planned first).

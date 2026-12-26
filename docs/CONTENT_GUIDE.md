# Content guide

How NetDrill questions are written and reviewed. The full content model is in
the project spec §4 (kept outside this repository); this page is the short version for contributors.

## Where content lives

| Path                                      | What                                        |
| ----------------------------------------- | ------------------------------------------- |
| `content/topics.json`                     | All 29 topics (spec §4.2)                   |
| `content/misconceptions.json`             | Misconception library (spec App. D)         |
| `content/grammar/*.json`                  | Grammar packs for the command engine (§5.3) |
| `content/topics/<topic>/atoms.json`       | Command atoms of one topic (§4.3)           |
| `content/topics/<topic>/questions/*.json` | Questions, one file per type (`mcq.json` …) |
| `content/topics/<topic>/scenarios.json`   | Scenario sets of one topic (optional)       |
| `content/topologies/*.json`               | Topologies for exhibits and scenarios       |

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

- **Diagnose items:** exhibit commands must be show commands; every stored output in an
  `investigate` scenario must be a plain show command the engine accepts on that model (no
  two that normalise to the same), and every device must be in the topology; topology links
  must name real devices and valid interface names.

- **Labs** (`config-lab`, `troubleshoot-lab`): every device is in the topology with the same
  model, and topology links use canonical interface names; each `initialConfig` runs on the
  simulator; stored outputs are valid and are not commands the lab generates; a config lab fails
  every task before any change, a troubleshoot lab at least one; every `solution` line is
  accepted, every task passes after the full solution, and each task passes once its own
  solution has run (Guided mode applies them one by one).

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

Everything is English: stems, options, commands, outputs, explanations and the UI (D-P9-12). The
schema still accepts other languages next to `en`, but the app shows only `en`.

## Outputs (exhibits and scenarios)

Keep IOS columns exactly; IPs, interface names and router IDs must agree across all outputs of
one item. Hand-written outputs use `source: "authored"`, stay `review` and get a row in
`docs/VERIFY.md` so they can be compared with Packet Tracer. In an `investigate` scenario a
learner can only run the stored commands, so store every command the questions need on each
device, plus one or two that help rule things out.

## Typing questions

A `type-command` terminal starts at user EXEC (`R1>`), and the learner types the way in
(D-CMD-01). `context.mode` and `context.prompt` describe where the answer runs. For a sub-mode,
add `context.enter` with the lines that enter it from global configuration and name that
interface or process in the stem ("On Fa0/7 of SW1 …", "In OSPF process 1 on R1 …"). Set
`context.from` to `context.mode` only when the question is about that mode itself (`exit`, `end`,
"without leaving configuration mode"). `answer.lines` hold only the answer, not the way in.

## Labs

A lab (spec §4.4) is graded on the final device state, never on the keystrokes, so any valid way
of reaching the goal passes. Fields:

- `topologyId`: a topology under `content/topologies/` with every lab device in it. Keep lab
  topologies within about 80 grid units wide so they fit a phone without scrolling.
- `devices.<name>`: `model` and `initialConfig`, typed from global configuration mode. Type
  `exit` before a global command that follows interface lines. A troubleshoot lab may add
  `outputs` for show commands the simulator does not generate (they get a "saved before your
  changes" note once the learner changes that device).
- `tasks[]`: `text` (one goal), `checks` (state checks, see `src/core/sim/checks.ts` for the
  view fields), `solution` (lines per device, from global configuration mode; the screen adds
  `enable`, `configure terminal` and `end`) and optional `distractors` (wrong lines shown in
  Guided mode).
- `troubleshoot-lab` also has `symptom` and an optional `rootCause` sub-question.

Every lab terminal starts at user EXEC (`R1>`), as in the exam. Check the effect, not the
command: "OSPF runs on G0/0 in area 0" (`ospfInterfaces`) instead of "a network statement exists".
Generated show outputs are listed in `GENERATED_SHOW` (`src/core/sim/show.ts`).

## Scenario sets

A scenario set (D-UX-07) is one problem worked through with several questions in a fixed order,
so the learner compares the commands that look at it back to back. Fields: `id`
(`<topic>.<slug>`), `topicId`, `title`, `problem` (shown above every step), `steps` (question
ids of the same topic, at least 3) and `status`. The steps are ordinary questions and also appear
in normal sessions, so write each stem so it reads well alone. Do not reuse an `exhibit` or
`investigate` question in a set: write a new one with `"scenarioOnly": true`, which keeps it out
of normal sessions, reviews and exams (D-UX-09). A good set moves from the most
direct check to the cause and ends with a comparison (a match of "question I have" → "command
that answers it") or a check that proves the fix.

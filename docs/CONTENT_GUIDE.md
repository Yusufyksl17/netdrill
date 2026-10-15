# Content guide

How NetDrill questions are written and reviewed. The full content model is in
`PROJECT_SPEC.md` §4; this page is the short version for contributors.

> The content system (schemas, `npm run content:check`) arrives in Phase 2.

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

# Learning quality checks

Joseph asked (2026-10-17) that NetDrill is checked from time to time for one thing: is it built
around the learner actually learning? A check runs weekly and at the end of each phase. Each
check walks the list below, fixes what it can in a small PR, and adds a dated entry to the log.

## Checklist

Spec §3 (learning design) is the yardstick.

1. **Retrieval, not re-reading.** Every practice screen asks something; nothing scores reading.
2. **Worked example first.** A new command shows its Learn card (L0) before its first question;
   an answer copied from the card does not count as recall.
3. **Ladder and production.** Each command atom has questions up to Recall (L3); typing counts
   more than choosing; recognition alone never shows as mastered. `content:check` warns about
   gaps.
4. **Spacing.** Due items come back on later days; level points need different days.
5. **Help costs.** Hint, `?`, Tab, "I guessed" and second tries are assisted and earn no points.
   Typed questions offer a hint.
6. **Feedback explains.** Every wrong option says why; typed answers show the IOS error, the
   right answer and the explanation; misconceptions are named.
7. **Relearning.** A wrong answer comes back in the same session with new values, and stays in
   Mistakes until answered right.
8. **Variety.** Parameters change values each time; sessions mix question types and topics.
9. **Concepts before use.** A question never needs an idea the learner has not met yet (or it
   gives a hint).
10. **Honest numbers.** One clear number per screen; every goal shown is reachable; the breakdown
    says why.
11. **Accuracy.** No invented IOS: unsure items are drafts with a `VERIFY.md` entry.
12. **Joseph's feedback.** Recent remarks in the project chat are handled (simple, little text,
    fun).

## Log

### 2027-01-02 — check 9 (after PRs #2 and #4 to #11)

What changed: port cards as a plain loop (D-P9-14), output questions that only scenario sets ask
(D-UX-09), finished cards with their review length (D-UX-10), Start over on a topic (D-UX-11),
the learner's answers in the exam review (D-UX-12), and the grader accepting more correct answers
(D-QA-15 to D-QA-18). On 2026-12-26 nothing had changed since check 8, so there is no entry.

Checked: `content:check` (3 warnings) and all tests pass. The ports loop, the exam review and Start over
work on a phone-size screen with no page errors. The three new output questions were read for
accuracy and concepts before use (their exact outputs wait as V-520 to V-522).

Found and fixed (D-QA-19): other valid IOS forms of the Commands answers were typed into the
grader, and some were marked wrong: `logging trap 4`, long IPv6 addresses, `ip domain name`,
`end` after the RIP answers, and two ports or VTY ranges configured one by one.

Note: port cards no longer use spacing or grading (checklist 1 and 4). That is Joseph's choice
(D-P9-14), so it stays.

Open: the same 3 `content:check` warnings; V-520 to V-523.

### 2026-12-19 — check 8 (new repository; covers the missed 2026-12-12 check)

What changed: the global examples (D-CNT-01: `clock timezone EST -5`,
`snmp-server location Building1-Floor2`) and the move to a clean repository (D-PUB-05, docs
only). The 2026-12-12 run did not fire, so this entry covers both weeks. The open port cards
change (D-P9-14, CAPWAP UDP 5246 and 5247) is on its own pull request and was read: the numbers
are right.

Checked: `content:check` (3 warnings) and 3204 tests pass on the new `main`. The new NTP and SNMP
examples are valid IOS, and the NTP explanation now says a zone behind UTC takes a negative
offset. Home, Practice, a topic page, both drills, Review and Profile load on a phone-size screen
with no page errors.

Nothing to fix. Open: the same 3 `content:check` warnings.

### 2026-12-05 — check 7 (after PRs #46 and #47)

What changed: the port cards keep only the 21 CCNA ports (D-P9-13), and a wrong value now gets
a line that names it, with O/0 and l/1 look-alikes spelled out (D-QA-14). PR #48 (global
examples: `clock timezone EST -5`, `snmp-server location Building1-Floor2`) is open; its
commands are correct IOS.

Checked: `content:check` (3 warnings) and 3204 tests pass. All 21 port cards match the IANA
numbers and transports. In the browser, a wrong VLAN name in a Commands answer showed "You typed
FINANCO, the answer has FINANCE", and a different command showed the D-PUB-02 message, with no
page errors. In the grader, a wrong interface or IP names the value, and `1O` or `192.168.1.l`
is refused by IOS syntax first, as on a real device.

Nothing to fix. Open: the same 3 `content:check` warnings.

### 2026-11-28 — check 6 (after the Packet Tracer checks and going-public work)

What changed: every VERIFY item was run in Packet Tracer (D-PT-01) and 24 questions left draft;
wrong-command feedback (D-PUB-02); phone lab layout (D-PUB-03); first visit with Select all and no
answer-mode screen (D-PUB-04); the content licence (D-LIC-01).

Checked: `content:check` (3 warnings, down from 9) and 3201 tests pass. All 24 newly visible
questions read for accuracy and concepts before use (MDI-X, clock rate and `show controllers`,
duplex, static MAC entries, `clear mac address-table dynamic`, ROAS `native`, SVI up
conditions, `security passwords min-length`, OSPFv3, SCP server, storm control, RIP on a 3650,
output filters). The first-visit screens tried on a phone-size screen, with no page errors.

Fixed:

- The duplex question said R1 was fixed at 100/half against an auto switch. The auto side then
  also runs half duplex, so there is no mismatch and no reason for late collisions. It now says
  100/full, and the explanation says why the auto side falls back to half (M-DUPLEX-MISMATCH).
- The username question could set a minimum of 10 and then a 9-character password, which IOS
  refuses (D-QA-13).
- D-PT-01 appeared twice in DECISIONS.md.

Open: the 3 `content:check` warnings (`show interfaces description` and `mac address-table
aging-time` wait on real IOS; `vtp version` has no question).

### 2026-11-21 — check 5 (after PR #38)

What changed: OSPF labs generate `show ip ospf interface` (and `brief`) and `show ip protocols`
from the lab state (D-P9-09) and the daily calendar reminder (D-P9-11). Turkish was removed in
PR #39 (D-P9-12), so it is no longer checked.

Checked: `content:check` (13 724 variants self-grade) and 3198 tests pass (after PR #39). In the three OSPF
troubleshoot labs (passive interface, area mismatch, hello timers) the generated outputs point
at the fault: `No Hellos (Passive interface)` and `Passive Interface(s)`, `Area 1` and
`Number of areas … 2`, `Hello 5, Dead 20`. Field names, DR/BDR, the passive LAN as DR and the
empty `show ip ospf neighbor` match IOS as far as known; exact layout stays on V-317 … V-320.
The reminder `.ics` (daily, 10 minutes, alert at start, CRLF lines) and a Learn card were
tried on a phone-size screen, with no page errors.

Nothing to fix. Open: the same 9 `content:check` warnings, V-317 … V-320, V-425 and
V-500 … V-504.

### 2026-11-14 — check 4 (after Phase 9)

What changed: explainers (OSPF DR/BDR, STP, OSPF neighbor states), subnetting drill, port
number cards, Turkish explanations, CCNA v2.0 codes, six new concept topics (wireless,
virtualization, VPN, storm control and RA guard, automation, AI), and sessions that ask only
unsolved questions (D-QA-11).

Checked: `content:check` (13 724 variants self-grade) and 3197 tests pass; every MCQ of the new
topics, the OSPFv3, VRRP and SCP/SFTP facts and the 27 port numbers read for accuracy; 12
random Turkish explanations read (correct, terms kept in English); the subnetting drill, port
cards and STP explainer tried on a phone-size screen; topic order checked for concepts before
use.

Fixed:

- OSPFv3 questions (link-local, FF02::5) sat in OSPF, before IPv6 is taught; moved to IPv6
  (D-QA-12).
- "Which two send files and passwords in clear text?" had TFTP as an answer, which has no
  passwords; now "send files without encryption".
- The AH option "breaks through NAT" read as if AH passes NAT; now "NAT breaks it".

Open: the same 9 `content:check` warnings, V-425 and the new V-500 … V-504 (v2.0 commands).

### 2026-10-31 — check 3 (after Phase 8)

What changed: Wave 2 and 3 content (29 topics, 946 templates, 389 atoms), PC commands, Exam
mode, PWA, and the fixes from Joseph's reports this week: no question back to back (D-QA-07),
commands taught before use (D-QA-08), a typo no longer fails an answer (D-QA-09), clearer EIGRP
and OSPF `network` questions (D-QA-10).

Checked: `content:check` (13 637 variants self-grade) and 3163 tests pass; every typing
question's way into its mode maps to a command of its own or an earlier topic; MCQs of ACL, NAT,
IPv6, FHRP, port security and DHCP read for accuracy (no errors found); PC commands, a typo then
the right answer, and Exam mode tried on a phone-size screen.

Fixed:

- Exam mode rated a retry after IOS rejected the command itself as unhelped; it now counts as
  helped, as in practice (D-QA-09).
- A wrong answer with a typo earlier in it showed the typo's IOS error instead of the real
  mistake (Joseph's case with the wrong interface). The IOS error is now shown only when a
  required line is missing; otherwise the feedback names the wrong value.

Open:

- The same 9 `content:check` warnings as check 2 (8 Recall questions waiting on Packet Tracer,
  `vtp version` on V-005), plus V-425 (a subnet mask in `network`).
- DNS questions use `ip domain-name`, which belongs to the later SSH topic. The Learn card
  teaches it on first use, so they are left as they are.

### 2026-10-24 — check 2 (after Phases 5–7)

What changed: Wave 1 content (502 templates, 214 atoms), diagnose and labs, accounts and sync,
"I don't know", Commands questions that start at `R1>`, wrong answers back at session end,
scenario sets.

Checked: `content:check` (8538 variants self-grade) and 1154 tests pass; Commands, Learn card,
hint and "I don't know" tried on a phone-size screen; labs mark Tab, `?` and show help as
assisted and Guided mode counts as ordering (0.6); "I don't know" and wrong answers come back
at the end of the session and stay out of the score; Learn-card answers stay assisted.

Nothing to fix in code. Open:

- 8 commands can't be mastered yet because their Recall question is a draft waiting on Packet
  Tracer: `security passwords min-length` (V-102), `encapsulation dot1q … native` (V-125),
  `clock rate` and `show controllers` (V-123), `mdix auto` (V-122), `show interfaces
description` (V-121), `mac address-table aging-time` (V-111), `clear mac address-table
dynamic` (V-110); `vtp version` has no question until V-005. These checks unlock the most
  learning per minute of Joseph's time.
- Two questions name a command from a later topic: `vlans.show-vlan-brief.match.001` (`show
interfaces trunk`, as a contrast pair) and `rip.network.exhibit.001` (`show ip protocols`,
  shared by every routing protocol). Both are understandable without the later topic; left
  as they are.

### 2026-10-17 — check 1 (after Phase 4)

What exists: engine, 3 topics (cli-basics, vlans, trunking), practice screen, FSRS + mastery.

Fixed (D-QA-01 … D-QA-04):

- 7 atoms had no question and 3 commands had no Recall question, so "mastered" was out of reach
  for them. Added 9 questions; `content:check` now warns about such gaps (`vtp version` waits on
  V-005).
- Facts counted as commands that could never be mastered; they are now "Known".
- The answer right after a Learn card earned full recall points; it is now assisted.
- 81 of 85 questions had no hint; typed questions now get a syntax hint.

Looked fine: per-option feedback on every choice question, relearning step with new values,
level gate in Daily Review, points per day, interleaving, IOS-style errors, content accuracy of
the seed items.

Open, for later:

- Level 1 (choice, 0.4 a day) needs five different days to pass. Mastery only needs L3, so it
  does not block, but the L1 pip stays grey a long time. Revisit if Joseph finds it confusing.
- Token-builder distractors are random words from the topic, not likely mistakes.
- Turkish explanations exist for 4 of 85 questions; the language switch waits for Phase 6+.

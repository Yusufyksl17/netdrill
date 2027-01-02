# Changelog

## Unreleased

- More correct answers count as correct: syslog levels as numbers, IPv6 addresses in any spelling,
  `ip domain name` / `ip domain lookup`, and ports or VTY lines configured one group at a time.
- Exam review now shows your own answers on every question type; the options you chose say
  **Your answer**.
- Topic pages: **Start over** sets one topic back to 0 (after a confirmation), on every
  synced device. Other topics and the streak stay.
- First visit: **Select all** / **Clear** for topics; the answer-mode question is gone (Auto by
  default, still in Profile).
- Typing a different command (e.g. `show vlan` for "create VLAN") now says so, instead of
  "Part of the configuration is missing".
- Labs on a phone show the tasks first; interface labels in diagrams no longer overlap.
- Content licence is now CC BY-NC-SA 4.0 (was CC BY-SA 4.0); code stays MIT.
- OSPF topic: **How it works → DR/BDR election**, a step-by-step animated explainer with a quick
  check at the end (pilot).
- More explainers: **STP root bridge and port roles**, **OSPF neighbor states**.
- Practice → **Quick drills**: **Subnetting** (ten generated questions per round, three levels,
  worked steps after each answer) and **Port numbers** (two-way flash cards with spaced
  repetition).
- Topic pages show the CCNA 200-301 v1.1 and v2.0 exam topic codes.
- New topic **Wireless principles** (bands, channels, SSID/BSS/ESS, interference, WPA): 19 quiz
  questions.
- CCNA v2.0 topics as quizzes: **Virtualization**, **IPsec and VPNs**, **Storm control and RA
  guard**, **Network management and automation**, **AI in network operations**; OSPFv3, VRRP and
  SCP/SFTP questions in their topics.
- Labs: `show ip ospf interface` (also `brief` and one interface) and `show ip protocols` are
  generated from the lab, so they change after your fix.
- Profile → **Daily reminder**: add a daily practice reminder to your phone's calendar.
- Fixed: a topic session with a few unsolved questions left asks just those.

## v1.0.0 — 2026-10-24

The first complete release: every CCNA 200-301 topic in the plan has practice, from CLI basics
to NAT, ACLs, IPv6, HSRP, switch security and PC commands.

### Learn and practise

- 29 topics, about 390 command and fact cards, and about 950 question templates whose values
  change each time.
- A six-level ladder for each command: Learn card, recognise, assemble, type from `R1>`, apply in
  a lab, diagnose from `show` output.
- An IOS command engine: modes and prompts, abbreviations, Tab completion, `?` help, IOS error
  messages, output filters, and feedback that names the mistake.
- Config labs on small topologies with a simulator that grades the final state, and fault-finding
  labs and investigate scenarios.
- PC commands for Windows, Linux and macOS (`ipconfig /all`, `ip route`, `netstat -rn`…).

### Remember it

- FSRS spaced repetition with a daily review queue, a daily goal and a gentle streak.
- Wrong answers come back at the end of the session; "I don't know" saves them for later.
- Exam mode: 20 questions in 30 minutes, no feedback until the end, then a full review.

### Everywhere

- Installable app (PWA) that works offline after the first visit, with an update prompt.
- Optional account (email link) that syncs progress between devices; data export and account
  deletion.
- Dark and light themes, phone and desktop layouts, keyboard and screen reader support.

### Known limits

- Stored `show` outputs are hand-written (`authored`); the items still to be checked in Packet
  Tracer are in `docs/VERIFY.md`.
- All content ships in one package, so a first visit straight to a practice page loads more than
  the spec's per-topic budget; the app caches it after the first visit (see D-P8-10).

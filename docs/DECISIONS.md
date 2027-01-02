# Decisions

Deviations from the project spec (kept outside this repository since 2026-11-25, D-PUB-01) and
choices the spec leaves open. Newest first.

## 2027-01-02 — Same config, other spelling

**D-QA-19 · A correct answer written another way is correct.** Four of Joseph's reports in one
week were the same kind of bug: a right answer marked wrong (OSPF timers, ACL forms,
`channel-protocol`). Learning check 9 typed other valid forms of the Commands answers to find the
rest before he does. Now accepted:

- a syslog level as number or name, for `logging trap`, `console` and `monitor`. The `trap`
  question rejected `logging trap 4`, while its own explanation says both work;
- an IPv6 address in any spelling (`2001:0DB8:1:0:0:0:0:1` = `2001:db8:1::1`). A text that is not
  an IPv6 address (`1:2:3`) is now refused, as IOS does, instead of counted as a wrong value;
- `ip domain name` and `ip domain lookup` (V-106 had verified the second; the first is V-523).
  They gave `% Ambiguous command`, which no router prints for them;
- `end` or `exit` after the RIP answers, as in every other routing question;
- PAgP on two ports one interface at a time, and `line vty 0 4` plus `line vty 5 15` for all 16
  lines, when the task does not ask for one range.

The syslog and `ip domain` rules are in `src/core/engine/equivalent.ts`, IPv6 in `values.ts`; the
last two points are changes to the questions' answers. Still wrong on purpose: another banner delimiter than the one the task names, and single
interfaces where the task says "one interface range". A host address under a wider wildcard
(`network 10.0.5.77 0.0.0.255 area 0` for the network 10.0.5.0/24) also stays wrong: IOS stores
the same line, but the task gives the network address to use.

## 2027-01-01 — Exam review shows the learner's own answers

**D-UX-12 · The exam player stays mounted under the results screen.** Joseph reviewed an exam
and could not see what he had answered: a multi-select showed only the right options in green, a
fill-blank graded correct had an empty blank, and a typed command showed only `R1>`. The answers
were graded and kept, but the "Exam finished" screen replaced the player, so every question view
(which holds the learner's picks, chips or typed lines) unmounted; "Review answers" mounted them
again empty. The player now stays mounted and hidden under the results screen, so the review
shows each answer as given, with its marks, for every question type. A question with no saved
answer (skipped, or on screen when time ran out) is mounted fresh after the exam, so a half-made
choice does not look like an answer; it shows "Not answered". In the review, a chosen option
also says **Your answer** (green if right, red if wrong), so a missed right option is the green
one without it. Exams finished before this change cannot show answers: the picks were never
stored, only the attempt outcome.

## 2027-01-01 — Tab and ? know interface types

**D-QA-18 · Tab and `?` complete and list interface types.** Joseph typed `interface port` on a
switch, pressed `?` and got `% Unrecognized command`, though `interface port-channel 5` is right.
The interface name was one argument (`<interface>`), so help only knew keywords and a partial type
word matched nothing, for every type (`int gi`, `int lo`, `int vl` too). Now, wherever a command
expects an interface (`interface`, `interface range`, `show interfaces`, …), the types of the
device model are candidates: `interface port?` lists `Port-channel`, `interface ?` lists `range`
and the model's types instead of `<interface>`, `interface gig ?` shows `<number>`, and Tab turns
`int po` into `int Port-channel` with no space, so `5` can follow directly, like IOS. Tab only
completes a prefix the parser accepts (`po`, not `p`, spec App. C.2). Grading is unchanged.

## 2027-01-01 — A matching channel-protocol line is accepted

**D-QA-17 · `channel-protocol` that matches the channel-group mode is not an extra command.**
Joseph typed `channel-protocol lacp` before `channel-group 1 mode active` on a Layer 3 LACP item
and got "There is a command that the task does not need." On IOS the line is optional and
harmless: `active`/`passive` already mean LACP and `desirable`/`auto` already mean PAgP. The
Commands grader now tolerates a `channel-protocol lacp|pagp` line when the answer has a
`channel-group … mode …` line in the same interface (or range) whose mode uses that protocol,
before or after it (`redundantProtocol`, `src/core/engine/matcher.ts`). It applies to every
EtherChannel item, no content change. A protocol that does not match the mode (`pagp` with
`active`) and any protocol with `mode on` are still extra, and so is a range that selects more
ports than asked (`f0/8 - 13` for `f0/8 , f0/13`).

## 2027-01-01 — Start a topic over

**D-UX-11 · "Start over" on a topic hides its old answers instead of deleting them.** Joseph
wanted to repeat a topic he had half done and forgotten (Commands 7/12), but a session only asks
what is not solved yet. A topic page with answers now shows a small **Start over** next to
"Commands in this topic"; it asks "Start this topic over?" first. Confirming stores the time in
the synced setting `topicResets` (topic id → ISO time). Answers in that topic from before the
time stop counting for the ring, the activity counts, FSRS cards, mastery, Mistakes and weak
spots (`visibleAttempts`, `src/core/stats/resets.ts`, applied in `learningState` and on the
topic grid), so every question comes back as new. Nothing is deleted: attempts are append-only
and synced as a union (spec §8.6), so deleting rows on one device would bring them back from
the account or from a second device that still holds them. A time mark works on every device
once it syncs, also for old answers a second device pushes later. The streak and "Download my
data" still include every answer. Resets are merged per topic (later time wins) instead of last
write wins, so another device changing, say, the daily goal cannot undo a reset; a device on an
older app version that drops the key is repaired at the next sync of an updated device. No
database change is needed.

## 2026-12-30 — A finished activity says how long its review is

**D-UX-10 · A finished activity card keeps "9/9" and names the review length.** Joseph finished
all 9 NAT Commands questions, tapped the card to repeat them and saw `1/17`: once every question
is solved, a session is a review (D-QA-11) in which the 4 templates with parameters come back up
to 3 times with new values (D-UX-05, D-QA-07), so 9 + 4 + 4 = 17. He did not want the count
replaced: the learner must still see that the activity is done, and review is their choice. Now a
finished card shows `✓ 9/9`, and its description reads `Done · Review 17 questions`; tapping it
starts that review. The number comes from the same `buildSession` call as the session
(`plannedSessionSize`, `src/features/practice/topicSession.ts`), so it matches the counter for
20 or 40. Unfinished cards are unchanged. A wrong answer in a review does not lower the topic
ring: a question counts as solved once it was answered correctly.

## 2026-12-30 — Equivalent ACL entries are the same answer

**D-QA-16 · The Commands grader compares ACL entries in their canonical form.** An answer like
`access-list 135 permit tcp 192.168.147.0 0.0.0.255 10.0.0.80 0.0.0.0 eq 80` was marked wrong
when the item expected `… host 10.0.0.80 eq www`, though IOS stores both the same. Both the
learner's line and the expected line now go through `canonicalAclParts`
(`src/core/engine/acl.ts`) before comparing, for numbered and named ACLs: `X 0.0.0.0` = `host X`,
`0.0.0.0 255.255.255.255` = `any`, a bare `X` = `host X` (standard ACLs only; in an extended ACL
IOS rejects a bare address, and so does the parser), and a port name after `eq` = its number.
Port names stay tied to their protocol: the grammar only accepts TCP names after `tcp` and UDP
names after `udp` (`tcp … eq tftp` is invalid IOS), so the check rejects them as before. Each
address slot is rewritten in place, so source and destination order still matter. `ftp-data`
(TCP 20) was added to the TCP port keywords. A real wildcard (e.g. `0.0.0.255`) is never
rewritten.

## 2026-12-28 — A troubleshoot lab grades the fixed state, not one way to fix it

**D-QA-15 · The OSPF timer lab accepts matching the timers from either router.** Joseph fixed
`ospf.timers.troubleshoot.001` by typing `ip ospf hello-interval 5` and `ip ospf dead-interval 20`
on R1. The adjacency came up, but the lab said "Almost!": its task asked for "the default timers"
and checked that R2 had no hello-interval line, so only `no ip ospf hello-interval` on R2 passed.
On a real network, and on the exam, both fixes are right: hello and dead only have to match. The
task now reads "Make R1 and R2 OSPF neighbors again." and checks that each router lists the
other as a neighbor (rev 2). The explanation names both fixes. A review of the other troubleshoot
labs found none that rejects a working fix: the area lab says "Fix R2 without changing R1" and
checks that, and the others check only the end state.

## 2026-12-26 — Scenario sets without repeated output questions

**D-UX-09 · A scenario set's output question is its own (`scenarioOnly`).** Joseph met the STP
set's exhibit (`stp.bpduguard.exhibit.001`) in Diagnose first and noticed the set asked the very
same question. D-UX-08 had reused existing questions, and STP, OSPF and inter-VLAN each have only
two Diagnose items, so the repeat was easy to spot and asked nothing new the second time. Joseph
chose new questions that only sets ask:

- New optional question field `scenarioOnly: true`. Such a question is left out of topic
  sessions (Commands, Quiz, Diagnose), daily reviews and exams; it is reached only through its
  set. It still counts for mastery, and a wrong answer still returns with the other mistakes.
  The loader reports a `scenarioOnly` question that no set uses.
- New steps with different outputs: `stp.bpduguard.exhibit.002` (log + port config: global
  BPDU Guard default, which message means err-disable, `errdisable recovery cause`),
  `ospf.timers.exhibit.002` (both running-configs: the two timer lines, how to restore the
  defaults) and `inter-vlan.roas-encapsulation.exhibit.002` (`show ip interface brief` and
  `show interfaces trunk` both healthy: the fault must be the dot1Q tag; placed after the trunk
  step). The `.001` exhibits stay in Diagnose.
- Typed, mcq and match steps are still shared with Commands and Quiz, as the format says; only
  the output questions repeated whole stories.

## 2026-12-14 — Port cards: full CCNA list, simple loop

**D-P9-14 · Port cards are a shuffled loop of every CCNA port (changes D-P9-03, D-P9-13).**
Joseph found CAPWAP missing and the deck showing "2/11" because spaced repetition picked only
due and new cards. He wants to see every port, every round, as often as he likes. Changes:

- CAPWAP control UDP 5246 and data UDP 5247 added (wireless architectures, lightweight APs and the WLC): 21 ports. IMAP
  and BGP stay out (D-P9-13).
- One card per port, service → port. The port → service side is dropped, so a round of N ports is
  N cards.
- A round shows all cards once in a random order: **Show answer**, then **Next**. No "I knew it"
  / "I didn't", no FSRS, nothing stored. At the end, **Shuffle and go again** starts the same
  cards in a new order (the last card never opens the next round).
- Trade-off noted to Joseph: without grading, ports he already knows take as much time as the
  ones he does not; he preferred the full deck every time. Old answers under
  `drill.ports.reviews` are no longer read; Erase progress still clears them.

## 2026-12-05 — Clean history before going public

**D-PUB-05 · The repository restarts with a history that never held the spec.** D-PUB-01 took
`docs/PROJECT_SPEC.md` out of the tree, but old commits still held it. The history was rewritten
with `git filter-repo` to drop that one file; every other file and commit message is unchanged,
and the `main` tree is identical. GitHub keeps every pull request's commits in hidden refs that
only GitHub Support can remove, so a rewrite in place would still show the file on old pull
request pages. Joseph chose a new repository instead: the old one stays private as
`netdrill-archive` (full pull request history), and this repository starts from the rewritten
`main`. Pull request numbers such as (#46) in commit messages refer to the archive. A scan of
the whole history found no secrets: `.env.production` holds only the public Supabase URL and
publishable key (D-P6-01).

## 2026-12-04 — Global examples

**D-CNT-01 · Examples are global, not Turkey-specific.** NetDrill is for learners everywhere, so
values in commands do not point at one country. `clock timezone TRT 3` becomes
`clock timezone EST -5` (a well-known zone, and it shows that a zone behind UTC takes a negative
offset); `snmp-server location Istanbul-HQ` becomes `snmp-server location Building1-Floor2`. The
two typing questions moved to rev 2. A sweep of all content found no other Turkish names,
places, domains or +3 offsets.

## 2026-11-28 — Port cards: CCNA only

**D-P9-13 · The port deck keeps only the ports the CCNA uses (changes D-P9-03).** Joseph noticed
ports he never meets in CCNA material. The deck drops 8 cards: IMAP 143 and BGP 179 (outside the
exam) and LDAP 389, SMB 445, LDAPS 636, IMAPS 993, POP3S 995, RDP 3389 (Network+/Security+
material). 19 ports stay: the services in the exam topics (FTP, SSH, Telnet, SMTP, DNS, DHCP,
TFTP, HTTP, POP3, NTP, SNMP, HTTPS, Syslog) and AAA (TACACS+, RADIUS). Joseph chose removing over
a "CCNA / extra" setting. Old reviews of removed cards stay in storage and are ignored.

## 2026-11-28 — A wrong value that looks right

**D-QA-14 · "A value is different" names the value.** Joseph got "Not quite" for
`ip dhcp pool LAN1O` (letter O) against `LAN10` (zero); on screen the two looked the same, so the
verdict looked wrong. The grader was right. The feedback now adds a line such as "You typed
`LAN1O`, the answer has `LAN10`: the letter O, not the number 0." for every wrong value, and
names look-alike characters (O/0, l/1, I/1).

## 2026-11-28 — Learning check 6

**D-QA-13 · A generated password must satisfy the generated minimum length.**
`device-hardening.username.fill.001` set `security passwords min-length` up to 10 and then a
password that can be 9 characters, which real IOS refuses. The length now goes up to 9, the
shortest password in the list. Any question that sets a minimum and a password together keeps
the password at least that long.

## 2026-11-25 — Before going public

**D-PUB-04 · First visit: Select all, and no answer-mode question.** The topics screen gets
**Select all** and **Clear** (someone who finished the course had to tap 35 topics). The answer
mode screen is gone: a newcomer cannot judge Auto / Type / Tokens, and Auto (type on a PC, tap
words on a phone) is the default; it stays in Profile. The third screen now asks only the daily
goal. Joseph approved on 2026-11-25.

**D-PUB-01 · The project spec leaves the repository.** `docs/PROJECT_SPEC.md` held Joseph's full
name and personal notes. Before the repository goes public it is removed; the spec stays in the
project's own files and is still the reference (docs cite it as "project spec §…"). The test that
parsed the spec's Appendix B samples went with it; every real question is still checked against
the schema by `content:check`. The file stays in the git history.

**D-PUB-02 · A different command is not "part of the configuration".** When none of the task's
lines was typed, the feedback no longer says "Part of the configuration is missing". If another
command was typed (for example `show vlan` for "create VLAN 783"), it says "This is a valid
command, but not the one the task asks for."; if only `enable` / `configure terminal` were typed,
it says "The command the task asks for is missing." (new class `missing-command`).

**D-PUB-03 · Labs on a phone: tasks first, labels apart.** On a narrow screen the task list comes
above the diagram and the terminal (it was below the terminal). Interface labels that would
overlap each other or a device name move further along their link or to the other side of it.
Labs stay open on phones; a lock was not needed.

## 2026-11-23 — Packet Tracer checks

**D-PT-01 · Real IOS wins where Packet Tracer differs; every VERIFY item gets a result.**
All 156 items in `docs/VERIFY.md` were run in Packet Tracer 9.0.0 (Claude drove Joseph's
Packet Tracer). Each item now has one of four results: `verified`, `fixed`, `pt-differs` or
`ios-only`. Where Packet Tracer and real IOS disagree (for example the Dead interval after a
new Hello, `.STEP.` instead of `.INIT.`, VLANs 1002–1005 shown as `active`), NetDrill keeps the
real IOS form, because the exam and real devices follow IOS. Commands that Packet Tracer lacks
(`errdisable recovery`, `show lacp neighbor`, `snmp-server host`, …) stay in the content with a
Packet Tracer platform note on the atom, so a learner who tries them in Packet Tracer knows why
they fail. Items that test only such a command stay `draft` (hidden) until they are checked on
real IOS: `mac address-table aging-time`, `show interfaces description`, `show vrrp brief`.
Fixed because both Packet Tracer and IOS disagreed with NetDrill: a VLAN that exists with no
active port gives an SVI `up/down`, not `down/down` (V-127); a new SVI other than Vlan1 starts
enabled in Packet Tracer (V-311); the IP-on-a-switchport message is `% Invalid input` (V-307);
the overlap check runs only on an enabled interface (V-308); `show ip ospf interface` on an
interface without OSPF prints `%OSPF: OSPF not enabled on …` (V-320); and the keyword lists
behind abbreviations gained the missing keywords (V-001, V-100).

## 2026-11-23 — Content licence

**D-LIC-01 · Content moves from CC BY-SA 4.0 to CC BY-NC-SA 4.0; code stays MIT (changes D-009).**
Joseph wants the project to stay open, and a paid plan may come later (SaaS idea, 2026-10-23).
CC BY-SA lets anyone copy the questions, explanations and Learn cards into a paid product; the
NonCommercial term stops that while still letting learners and teachers share and adapt them.
Changed: `CONTENT_LICENSE.md`, README badge and Licences section, Profile → About and developer tools text and the
spec copy (D-009, file tree). The keyboard sound credits (CC0) are unchanged. The repository
stays private until the project is complete and Joseph has tested it.

## 2026-11-17 — English only

**D-P9-12 · The app is English only; the Turkish explanations are removed (reverses D-P9-07 and
D-P9-10).** Joseph did not ask for Turkish (on 2026-11-07 he said to keep English) and wants one
language. Removed: Profile → Explanations, the `explainLang` setting, every `tr` text in
`content/`, the translation-pack Vite plugin and its loader. A synced `explainLang` left in an old
settings record is ignored. The content package is about 232 KB gzip. Per-topic packs stay
undone, for the reason in D-P9-10. Lesson: Phase 9 items need Joseph's go one by one, even when
they are on the spec's later list.

## 2026-11-16 — Phase 9, continued

**D-P9-11 · Daily reminder through the phone's calendar, not push.**
Profile → Learning → **Daily reminder**: pick a time, tap **Add to calendar**. NetDrill saves a
small `.ics` file (a daily 10-minute event with an alert and a link to Review); iPhone and
Android open it in the calendar app, which does the reminding. Real push needs a server that
sends at the right time (a Supabase function, a schedule and VAPID keys set up by Joseph) and on
iPhone works only for the installed app, so it waits until there are users who ask for it. The
time is kept per device, like sound and theme. Joseph can still choose push on the decision card.

**D-P9-10 · Content splits by language, not by topic.**
The Turkish texts (D-P9-07) had grown the one content package from about 217 to 317 KB gzip.
They now build into a separate pack (`virtual:translations/tr`, 93 KB gzip) that loads only when
the learner picks Türkçe; the English content is 229 KB gzip. A Vite plugin removes `tr` from the
bundled JSON and maps `textKey(en)` (a 32-bit hash) to the Turkish text; the app writes the pack
into the loaded content, so `text.tr` works as before. Until the pack arrives the English text
shows, without EN badges. Content files keep `en` and `tr` side by side, so authors and
`content:check` see no change. The same plugin takes a third language with one line.
Per-topic packs (spec §8.11) stay undone: Daily Review, the Exam, the Library and search need
every topic at once, so splitting by topic would make most screens wait on many requests for
little gain, and after the first visit the service worker serves the content from the device.

**D-P9-09 · Labs generate every OSPF show output; no stored lab outputs remain.**
`show ip ospf interface` (all, one interface, `brief`) and `show ip protocols` now come from the
simulated state, like the Phase 7 outputs, so they change after the learner's fix (spec §4.4
item 10, v2). The last stored lab output (`show ip ospf interface g0/0` in
`ospf.passive-interface.troubleshoot.001`) is removed. The long form is the short form NetDrill
already used in exhibits (no Topology-MTID, NSF or flood lines). Labs have at most two routers per
segment, so DR/BDR follows the same rule as `show ip ospf neighbor`; a router alone on a broadcast
segment (passive, or no adjacency) is DR. Formats are V-317 … V-320.

## 2026-11-14 — Learning check 4

**D-QA-12 · OSPFv3 lives in the IPv6 topic.**
The OSPFv3 facts (link-local Hellos, FF02::5, a 32-bit router ID) were in the OSPF topic, which
comes before IPv6, so a learner met link-local and FF02:: addresses before they were taught. The
atom and its five questions moved to IPv6 (`ipv6.ospfv3…`), which comes after OSPF. Their v1.1
exam code was dropped: v1.1 3.4 is OSPFv2 only; v2.0 3.3 stays. Answers already given to the
old question ids stay in the history but no longer count for the new ids.

## 2026-11-14 — Phase 9: drills, more explainers, v2.0 tags (overnight, Joseph's full go-ahead)

Joseph went to sleep and said: do everything, decide yourself, don't ask. These are the choices
made without him; each can be changed after his check.

**D-QA-11 · While an activity has unsolved questions, a session asks only those, each once.**
Joseph saw 18/23 on the Quiz card (5 left) but the session counted 1/20: it filled up with
solved questions and parameter repeats (D-UX-05). Now the count on the card and the session
agree: 5 left → 5 questions (plus wrong ones again at the end, D-UX-01). Once every question of
the activity is solved, sessions are normal reviews of the chosen length. Library "Practise this
command" is unchanged.

**D-P9-02 · Subnetting drill: generated, no IOS, method shown after every answer.**
Practice → Quick drills → Subnetting. Ten questions a round, ten kinds (network, broadcast,
first and last host, usable hosts, prefix → mask, mask → prefix, wildcard, smallest subnet for N
hosts, same subnet yes/no), three levels by where the boundary falls (/24–/30, /16–/23,
/8–/15). Addresses come from the private ranges. After each answer the block-size method is
shown step by step; a cheat sheet (mask values and block sizes) is on the start screen. /31 and
/32 are left out. Tests recompute every generated answer independently. The best score per level
is kept on the device.

**D-P9-03 · Port number flash cards: two-way, self-graded, FSRS.**
Practice → Quick drills → Port numbers. 27 well-known ports (FTP 20/21 … RDP 3389, IANA
numbers, transport noted), each as two cards (service → port, port → service). Tap to flip,
then "I knew it" (FSRS Good) or "I didn't know" (Again). A round is everything due plus up to 8
new cards; a missed card comes back 4 cards later (at most twice). When nothing is due or new,
"Keep going" runs the whole deck again (Joseph wanted an endless loop). The reviews are kept in
the device's key-value table, not the attempt log, so they do not mix with question statistics
and are not synced; "Erase progress" removes them too. The buttons are in English like the rest
of the app (Joseph's idea said Bildim / Bilemedim).

**D-P9-04 · Two more explainers: STP root bridge and port roles, OSPF neighbor states.**
Same player as D-P9-01, each explainer kind with its own picture. STP: three switches, bridge
ID = priority + MAC, lowest wins, root ports by cost (1 Gbps = 4), designated by tie-break on
bridge ID, the blocked port, then `spanning-tree vlan 1 priority 4096` on SW3 (shown as 4097)
takes over (preemptive, unlike the OSPF DR) and a quick check on the new blocked port. OSPF
neighbors: Down → Init → 2-Way → ExStart (higher router ID is master) → Exchange (DBD, MTU
mismatch sticks here) → Loading (LSR/LSU/LSAck) → Full, with what must match in Hellos, and a
quick check on a Hello timer mismatch (`ip ospf hello-interval 5`). Both commands are already in
the content. Tests check the STP roles against the 802.1D rules.

**D-P9-05 · CCNA 200-301 v2.0 exam codes on every topic.**
From Cisco's v2.0 exam topics PDF (the exam starts 3 Feb 2027). The schema allows top-level
codes only (`2.1`, not `2.1.c`), so sub-points map to their parent. The topic page shows both
versions; RIP, EIGRP and NTP have no v2.0 topic and say "Not in CCNA v2.0". v2.0 adds topics
NetDrill does not cover yet: wireless, virtualization, OSPFv3, VRRP status, SFTP/SCP, IPsec VPNs,
storm control, RA guard, Ansible and AI in network operations. Writing them needs Packet Tracer
checks, so they are proposed to Joseph, not written overnight.

**D-P9-06 · Wireless principles as a concept quiz.**
The one v2.0 gap that needs no IOS commands (v1.1 1.11, v2.0 1.5): 8 fact atoms (2.4/5/6 GHz
bands, channels 1/6/11, SSID/BSSID/BSS/ESS, WPA/WPA2/WPA3, interference, RSSI/SNR,
autonomous and lightweight APs, 802.11 standards) and 19 Quiz questions (MCQ, multi-select, matching). No Commands mode, so nothing
needs a Packet Tracer check. Status `review`, like the other content.

**D-P9-07 · Turkish explanations: a Profile setting, Learn cards first.**
Profile → Learning → **Explanations: English / Türkçe** (`explainLang`, synced with the account).
Only the localisable fields of spec §4.8 change; stems, options, commands, outputs and the UI stay
English. The Turkish text sits next to the English one in the same field (`{ "en": …, "tr": … }`),
which the schema already allowed, instead of separate `content/i18n/` packs: one file to edit, and
`content:check` sees both. All 397 Learn cards (purpose, anatomy, default, watch out, look for) are
translated, with technical terms kept in English (Joseph's preference, spec §4.8). A text with no
translation yet shows the English one with a small **EN** badge. A test checks that every Learn
card has a Turkish text with the same `code` spans.
Addendum (same night): every answer explanation (1,004 published questions), every hint, every
wrong-option feedback and every misconception message is translated too. A second test checks
each one exists and keeps the English text's `code` spans and `{param}` placeholders. Draft
questions stay English until they are verified.

**D-P9-08 · The CCNA v2.0 gaps as concept quizzes; commands stay draft.**
Five new topics: Virtualization (v1.1 1.12, v2.0 1.2), IPsec and VPNs (5.5 / 4.5), Storm control
and RA guard (v2.0 4.7), Network management and automation (v1.1 6.x, v2.0 5.3 and 5.5) and AI in
network operations (v2.0 5.1 and 5.2). New facts in existing topics: OSPFv3 (ospf), VRRP states
(fhrp), SCP and SFTP (ssh). 27 fact atoms (with Turkish text) and about 70 questions. Questions
about concepts are `review`, like the rest of the content. The five questions whose answer is an
IOS command (OSPFv3 interface command and router ID, `show vrrp brief`, `ip scp server enable`,
`storm-control broadcast level`) are `draft`, so the app does not show them, and wait in
docs/VERIFY.md (V-500 … V-504). No new typed-command practice: that needs grammar for the engine
and Packet Tracer checks first. A topic page says "Exam v2.0: … (new in v2.0)" when the topic has
no v1.1 code.

## 2026-11-07 — Phase 9: explainer pilot

**D-P9-01 · Step-by-step explainers, piloted with the OSPF DR/BDR election.**
Joseph asked for animations that show how a protocol works (queued 2026-10-17, D-P8-03). The
pilot is one explainer on the OSPF topic page under **How it works**: a full-screen player like a
session, ten steps, Back / Next (or the arrow keys), and a quick check at the end. The scene is
our own SVG (four routers on one switch); each step changes roles, priorities, neighbor states
(FULL / 2-WAY) or sends packets as moving dots, with one or two sentences of text. The story:
Hellos to 224.0.0.5, priority 0 stays out, highest priority wins DR, a tie goes to the higher
router ID (BDR), DROTHERs go FULL only with DR and BDR, updates to 224.0.0.6 and from the DR to
224.0.0.5, a higher priority later does not take over (not preemptive), the DR fails and the BDR
takes over, then "R1 comes back: what is its role?".

- Moving packets are CSS animations, so `prefers-reduced-motion` stops them (spec §7.5); a chip
  under the scene names every packet in words, and the SVG has a text description.
- Kept as code (`src/features/explainers/explainers.ts`), not as content JSON, while it is a
  pilot: a content format would be a schema change, asked first (spec §10). If Joseph likes it,
  the next explainers decide the format.
- Joseph's first look (2026-11-07): the text felt faint and not clear enough. Now every step has
  plain, short sentences in bigger full-contrast text and one highlighted **rule** box (the one
  thing to remember); labels in the picture use full-contrast text too.
- Joseph could not find the explainer at the bottom of the topic page (2026-11-07). Now it is the
  first thing on the topic page (highlighted card), and the topic list marks the topic with an
  **Animation** chip.
- Facts are tested: a test computes the election from the priorities and router IDs and compares
  it with the roles the steps show. The only command shown, `ip ospf priority 255`, is already in
  the OSPF content.

## 2026-10-25 — A typo no longer fails a typed answer (Joseph's bug report)

**D-QA-09 · A line IOS rejects does not fail the answer when the rest is right.**
Joseph typed `em` instead of `en`, then the whole answer correctly, and got "Not quite". On a
real router (and on the exam) a rejected line changes nothing: you read the error and type it
again. Rejected lines are now left out of grading. If the rest is right, the answer is right and
the feedback says IOS rejected a line. A typo on the way into the answer's mode (`em`, `cnof t`)
costs nothing. A rejected line in the answer's own mode was a try at the command itself, so that
answer counts as helped (rated Hard, like a hint) and comes back sooner: guessing until IOS
accepts something is not recall. If the rest is wrong too, the IOS message is shown as before.
PC (host) commands have no grammar to tell a typo from a wrong command, so they are unchanged.

**D-QA-10 · A distractor must be wrong on a real router too.**
Joseph asked why "enable EIGRP on that interface only" for `.185/30` answers `network .184
0.0.0.3`. The wording was loose (`network .185 0.0.0.0` is the true interface-only form), and two
distractors used a subnet mask, which IOS may accept and turn into a wildcard (V-425). The EIGRP
and OSPF `network` questions now say "subnet" or "use a wildcard mask", the explanation names the
four addresses of the /30, and the mask distractors were replaced by forms that are wrong in any
case (a /24 wildcard, no wildcard, the broadcast address, OSPF's `area` in EIGRP).

## 2026-10-24 — Phase 8: accessibility, performance, release

**D-P8-09 · Accessibility pass with axe-core.**
axe-core (WCAG 2.1 A/AA and best practices) ran on 13 screens and on question, feedback and exam
screens, dark and light, phone and desktop. Fixes: the light theme's accent is darker
(#0f766e → #0c655e) so accent text on tinted buttons reaches 4.5:1; the disabled Review card
uses muted text instead of 60% opacity; Exam mode's intro and results are `main` landmarks; a
terminal box or topology that scrolls sideways becomes focusable so it can be scrolled from the
keyboard. Result: no violations; Lighthouse accessibility 100.

**D-P8-10 · Performance: content is trusted in production; one content package stays for v1.0.**
Lighthouse mobile on the production build (local, gzip): first visit 94 performance / 100
accessibility / 100 best practices; a practice page opened cold scores about 72. Two changes got
there: the production app no longer validates every content file with Zod on start (CI does it
in `content:check`; the schemas have no defaults, so the data is the same), and a first visit
goes to Welcome without waiting for the content (Welcome reads `topics.json` directly). The spec's
"topic content pack ≤ 150 KB gzip" (§8.11) is not met: all content is one package of about
217 KB gzip. Splitting it per topic changes how every screen gets its content, so it is left for
Phase 9; after the first visit the service worker serves it from the device.

**D-P8-05 · 15 new topics written in one pass, all `review`, outputs `authored`.**
Wave 2 (ssh, cdp-lldp, ntp, dns, syslog, snmp, dhcp, acl, nat, ipv6, fhrp) and Wave 3
(port-security, dhcp-snooping, dai, host-os): 175 atoms and 444 question templates, each topic
with every question type and at least one exhibit, one grammar pack per topic. Every stored
`show` output is hand-written from IOS 15 formats and marked `authored`; the formats and the
few ranges and messages that are not certain are listed for Packet Tracer as V-400 … V-424.
The Learning check reviews the new topics like Wave 1.

**D-P8-06 · IPv6 values are fixed or picked from short lists.**
The params system makes IPv4 subnets but no IPv6 prefixes. IPv6 questions use the
documentation range (2001:db8::/32) with a third group picked from a short list, which keeps
answers short and correct without a new param kind.

**D-P8-07 · Switch security commands are for Catalyst switches only.**
Port security, DHCP snooping and DAI grammar is limited to the 2960/3560/3650 models; HSRP,
NAT and IPv6 routing to the routers and layer 3 switches. Typing them on the wrong device gives
the normal "Invalid input" message, as on real gear.

**D-P8-08 · Host shell commands are graded by plain text match.**
host-os (Windows, Linux, macOS; spec A.28) has no grammar: a typed answer is compared word by
word after extra spaces are removed. Windows answers ignore case; Linux and macOS answers do
not, as in their shells. Nothing is abbreviated (`ipconf` is wrong), and common short forms
are listed as alternatives (`ip a`, `ip addr`). Tab and `?` do nothing at a PC prompt. Prompts
are `C:\>`, `$` and `%`. Host outputs in exhibits carry their shell and skip the IOS `show`
check.

## 2026-10-24 — Phase 8: PWA, sign-in, animations

**D-P8-01 · PWA with vite-plugin-pwa, everything precached.**
`vite-plugin-pwa` 2.0.0 (`generateSW`, `registerType: "prompt"`), as spec §8.1/§8.7 name it.
The whole build is precached (about 2.6 MB, content packs and keyboard sounds included) instead
of runtime-caching content packs: the app has one content chunk, and a learner who goes offline
must find every topic there, not only the ones already opened. The worker checks for a new
version on load and every hour; the toast's Reload switches over. A tab from a first visit has
no worker in control yet, so Reload simply reloads. The install card waits for the second
finished session (counted on the device), shows the browser's prompt on Android/desktop and a
"Share → Add to Home Screen" explainer on iPhone/iPad, and stays hidden after "Not now".

**D-P8-02 · Sign-in stays the email link; no custom SMTP for now (Joseph).**
Without a domain the only free, reliable sender would be a separate Gmail account. Joseph chose
to keep the default email link until a domain exists. Consequence: on Android the installed app
shares Chrome's storage and the link signs it in; on iPhone the link opens Safari, whose storage
is separate, so an installed app there stays a guest. The sign-in form says so in the installed
app on iPhone.

**D-P8-04 · Exam mode: quick types, studied topics, answers count.**
Review → Exam mode: 20 questions, 30 minutes, no going back, no hint or "I don't know", no
feedback until the end, then a score, a per-topic list and a review of every question with the
learner's own answer and its marks (spec §7.2). Choices the spec leaves open:

- Question types: mcq, multi-select, fill-blank, order-lines, type-command and exhibit. Labs and
  investigate scenarios take minutes each; the match game shows right and wrong pairs while it
  is played, which would be feedback during the exam.
- Scope: the topics chosen in onboarding/Profile ("Topics I studied"), or all topics. Topics
  tagged `extra` (RIP, EIGRP configuration) are left out; they are not exam objectives.
- Topics take turns, so every topic in scope is asked before one is asked twice.
- Answers are saved as normal attempts (unassisted unless Tab or `?` was used), so they feed
  spaced repetition and Mistakes. Skipped and timed-out questions are not saved; they count as
  wrong in the score.
- "Skip" exists so a learner is never stuck; the real exam has no skip, but a blind guess there
  is the same as a skip here.

**D-P8-03 · The animation pilot (OSPF DR/BDR election) moves to Phase 9 (Joseph).**
Phase 8 is already the largest phase; the pilot becomes the first job of Phase 9 so it gets its
own feedback round.

## 2026-10-24 — The same question back to back (Joseph's bug report)

**D-QA-07 · A session asks one template at most three times, never close to itself.**
A 40-question Commands session on CLI basics asked "Enter interface configuration mode for
GigabitEthernet0/1" eight times in a row. Not an endless loop: the topic has 14 typing
templates and only one with parameters, so the repeat rounds (D-UX-05) filled every remaining
slot with it. Now a template appears at most `SESSION_MAX_REPEATS` (3) times, with at least
`SESSION_REPEAT_GAP` (3) other questions between copies; a topic with few templates gives a
shorter session instead. Wrong answers still come back at the end (D-UX-01, at most twice).

**D-QA-08 · A command is taught before a question needs it on the way to the answer.**
Typing questions start at `R1>` (D-CMD-01), so `network …` in OSPF also needs `router ospf 1`
typed first. A session asked such questions before the one that teaches `router ospf`. Each
typing question now knows the commands of its own topic on its path (`pathAtoms`, matched from
the path lines to the atoms' syntax). In a topic session the question that practises such a
command moves up to just before the first question that needs it, and any session shows a
Learn card for a path command the learner has never practised before the question's own card.
Commands of earlier topics (`enable` and `interface …` in OSPF) are left out: the topic order
teaches them, and a card for each would bury a beginner's first question.

## 2026-10-23 — Simpler screens, one rule for mistakes (Joseph's feedback)

**D-UX-01 · A wrong answer comes back at the end of the same session.**
Replaces spec §3.6's "re-asked once, 3–5 items later". Joseph saw wrong answers come back
sometimes and not other times: a re-asked item answered wrong again was never asked a third
time, and the 3–5 gap was invisible. Now every wrong (or "I don't know") answer is appended to
the end of the session with new values; wrong again, it comes back again, at most
`RELEARN_MAX` (2) times. The end of the session is a visible "Fix your mistake" round with a
counter of what is left. Re-asked answers still count as assisted and are not in the score.

**D-UX-02 · One number on Home and on a topic page.**
Home showed the daily goal (16/20) next to "Today: 85 to review · 5 new", two unrelated counts.
Home now keeps the goal ring and a Start review button with one line on what a review is; the
due count stays on the Review page. A topic page shows "N of M questions solved" only.

**D-UX-03 · The per-command level list leaves the topic page.**
Joseph: nobody comes to check which command they type well; they come to practise. The mastery
data is unchanged and still drives scheduling and the ladder gate; a command's steps are still
in the Library ("Your progress").

**D-UX-04 · Profile is one stats card and a settings list.**
Removed from Profile: the 7-day review forecast, commands mastered per topic, accuracy per
topic and per answer mode, and the weak-spot list (it is on Home). Settings are rows grouped
under Account, Learning and Practice; "Your data" and "About and developer tools" are folded.

**D-UX-05 · Session length 20 or 40 (replaces the fixed 10 of D-P3-09).**
Joseph wants long typing sessions. The topic page has "Questions per session: 20 | 40"
(default 20, synced setting `sessionLength`); it applies to Commands, Quiz and Diagnose. A topic
with few templates still gives a shorter session, because only templates with parameters repeat.
Daily Review and Mistakes stay at 15.

**D-UX-06 · Precise feedback for a line that stops short or goes on too long.**
`show running-config` for `show running-config | include hostname` said "a value (VLAN,
address…) is different". The matcher now reports `missing-filter` (the missing part starts with
`|`), `missing-part` or `extra-part`, each with its own message.

**D-UX-07 · Scenario sets: one problem, the commands that look at it, back to back.**
Joseph wants to learn which `show` command reveals what, by typing them in varied situations one
after another. Normal sessions stay mixed (interleaving is what builds the exam skill of
choosing the command); the comparison lives in scenario sets instead. A set is a problem plus an
ordered list of the topic's questions (`content/topics/<topic>/scenarios.json`), listed on the
topic page under Scenarios and played with the problem shown above every step. Mistakes come
back at the end as in any session. Pilot: two OSPF sets ("R1 and R2 are not neighbors", "A LAN
is missing from the routing table") with 8 new typed steps, a new mcq and a new match; Joseph
decides after trying them whether other topics get sets.

**D-UX-08 · Scenario sets for the main topics (Joseph liked the pilot).**
One set each for VLANs (a PC in the wrong VLAN), trunking (a VLAN does not cross the trunk),
inter-VLAN (one VLAN cannot reach its ROAS gateway), static routing (a ping with no reply),
STP (a port err-disabled by BPDU Guard), EtherChannel (the bundle does not form) and EIGRP (no
neighbor). 19 new typed steps; the rest reuse existing questions whose story matches. Steps
whose output would differ on a down port (e.g. `show spanning-tree interface` on an err-disabled
port) were left out rather than guessed.

## 2026-10-23 — Commands questions start at `R1>`

**D-CMD-01 · Typing questions start in user EXEC, like the labs and the exam.**
Joseph: starting at the right prompt let him type a correct command without noticing where he
was, and the exam starts at `R1>`. Every `type-command` terminal now starts at `R1>`/`SW1>`; the
learner types `enable`, `configure terminal` and, for a sub-mode, the line that enters it.

- Schema (additive): `context.from` (start mode, default user EXEC) and `context.enter` (lines
  from global configuration that reach the sub-mode). 50 questions that said "this port" or ran
  inside a routing process now name the interface or process (rev bumped), e.g. "Make Fa0/7 on
  SW1 a static access port …" with `enter: ["interface f0/7"]`.
- Grading still compares where each answer line runs (spec §5.5). The way in is shown in the
  model answer but not required line by line: lines that only move between modes are harmless,
  and a show command that works in user EXEC needs no `enable`, as on a real router.
- Questions about a mode itself keep their start (`from`): `exit`, `end`, "without leaving
  configuration mode … `do show`", "From privileged EXEC …", `disable`.
- Tokens mode (Assemble, phone) types the way in for the learner and the chips build the
  command, so a beginner's puzzle stays about the new command.
- `content:check` fails a sub-mode question without `enter` or `from`, and checks that the way in
  parses and ends in the answer's mode.
- Fill-in and ordering questions keep their prompt: they show lines in one mode, not a terminal.

## 2026-10-23 — Phase 7: config labs

**D-P7-01 · One router configuration mode per routing protocol.**
Replaces D-P5-08 and the known limit of the test pass. `router ospf`, `router rip` and
`router eigrp` enter `config-router-ospf`, `-rip` and `-eigrp`; all keep the `(config-router)#`
prompt, as IOS does. Each grammar pack registers its commands in its own mode, so `version 2`
under `router ospf 1` gets the IOS `% Invalid input` caret, and the new misconception
M-WRONG-ROUTER-PROTOCOL explains it. `config-router` remains the union of the three for
questions that do not say which protocol (none do today).

**D-P7-02 · Every lab terminal starts at `R1>` (user EXEC).**
Joseph: in the exam the learner types `enable` and `configure terminal` first, so the labs do
too, and the model answer shows those lines. A typed command in the wrong mode keeps the
engine's existing hint ("… is an EXEC command; you are in user EXEC mode") rather than only the
IOS caret, because noticing the mode is the point. The start mode is one constant
(`LAB_START_MODE`) and `linesToConfig(mode)` gives the lines to reach configuration mode, so the
same logic can move the Commands questions to `R1>` after Phase 7 (queued, Joseph 2026-10-23).

**D-P7-03 · Lab tasks carry a model `solution`; `content:check` proves every lab.**
Spec §4.4 gives tasks checks only. Each task now also has `solution` (lines per device, from
global configuration) and optional `distractors` (spec samples B.9 and B.10 amended; schema is
additive). `content:check` replays each lab on the simulator: the start-up config must run, a
config lab must fail every task at the start (a troubleshoot lab at least one), every solution
line must be accepted and every task must pass after the full solution and after its own one.
So a lab whose answer does not work cannot ship.

**D-P7-04 · Guided mode on the phone: put each task's lines in order.**
Typing a whole lab on a phone keyboard is slow. Guided (default on touch, a toggle on both) turns
each task and device into a line-ordering step with the task's distractors mixed in. It is
graded the same way, on the final state, but counts as an ordered answer (weight 0.6) instead of
typed (lab, 1.0).

**D-P7-05 · What the simulator simplifies.**
`src/core/sim` simulates only what the labs check: interfaces and IPv4, VLANs, access/trunk ports
with DTP, 802.1Q subinterfaces, static routes, OSPFv2 (single and multi-area, passive, cost,
priority, timers, router ID, DR/BDR, SPF with ECMP). Choices:

- A new OSPF router ID applies at once; real IOS needs `clear ip ospf process` (or a reload).
  The explanation of the first OSPF lab says so.
- The DR/BDR election is deterministic (priority, then router ID), as if all routers booted
  together; real IOS keeps an existing DR.
- Adjacencies form at once (no INIT/2WAY/EXSTART steps or timers); the messages are the final
  `LOADING to FULL` and `FULL to DOWN` lines.
- `show running-config` lists only the simulated parts, with a first line saying so.
- Link messages use the Packet Tracer form (`%LINK-5-CHANGED`, `%LINEPROTO-5-UPDOWN`).
- Commands the simulator does not model are refused with "NetDrill does not simulate … yet",
  never accepted silently; `ping` and `traceroute` are not simulated.
  Generated show formats and messages are listed for Packet Tracer in `VERIFY.md` V-300 ….

**D-P7-06 · Labs are their own activity and stay out of Daily Review.**
A lab takes minutes, so it would block a review session. Labs appear under **Labs** on the topic
page, never open with a Learn card, and a Labs session is each lab of the topic once. A wrong lab
still appears under Mistakes.

**D-P7-07 · Lab topologies fit a phone.**
Lab topologies stay within 80 grid units wide, so they need no sideways scroll on a phone, and
subnet labels now sit on the other side of a link from the interface names (they overlapped on
short links).

## 2026-10-23 — Phase 6: accounts and sync

**D-P6-01 · The public Supabase URL and key live in `.env.production`.**
Spec §8.8 puts `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel's settings. Both are
public by design (they ship inside the JavaScript, and RLS protects the rows), so they are
committed in `.env.production` instead. Production and preview builds get them without a Vercel
step for Joseph. Without them the app builds as guest-only ("Sign-in is not set up yet") and the
Supabase library is left out of the bundle. No secret key exists in the client or the repo.

**D-P6-02 · Account deletion is a SQL function, not an Edge Function.**
Spec §8.5 calls an Edge Function with the service-role key. `public.delete_my_account()` (in
`supabase/migrations/0001_init.sql`) is a `security definer` function that deletes
`auth.users` where `id = auth.uid()`; attempts and settings go with it (`on delete cascade`).
Same result, one setup step less, and the service-role key is not needed anywhere. Only signed-in
users can execute it, and only on themselves. Progress on the device stays and counts as a
guest's again (unsynced).

**D-P6-03 · Pull uses a small RPC with a two-minute overlap.**
PostgREST has no tuple comparison, so `public.pull_attempts(after_created, after_id, max_rows)`
returns rows after the `(created_at, id)` cursor (RLS still applies, `security invoker`). The
cursor is the server's own timestamp string (microseconds kept). Each pull starts two minutes
before the cursor: `created_at` is set when a transaction starts, so a slow insert from another
device could otherwise commit behind the cursor and never arrive. Rows already on the device are
skipped by id.

**D-P6-04 · Which settings sync.**
Synced (last write wins): daily goal, new per day, exam date, studied topics, onboarding done,
Tab/`?` help. Per device: answer mode (phone vs PC), keyboard sound, volume and pack, and theme.

**D-P6-05 · One device, more than one account.**
The device remembers which account it last synced with. When a different account signs in, all
progress on the device is marked unsynced and joins that account (the spec's guest merge), and
on a device's first sign-in the account's settings replace the device's.

**D-P6-06 · Sync waits while a practice session runs.**
"I guessed" can still change the last answer after it is saved, and the server's attempts are
immutable. Sync is held during a session and runs when it ends (spec §8.6 "after each
session"), plus on sign-in, app focus, coming back online, every 2 minutes, a few seconds after
a synced setting changes, and "Sync now".

**D-P6-07 · Import and erase next to "Download my data".**
The spec asks for export; its risk table (§12) also mentions import as the fallback if the free
Supabase project is paused. "Import data" adds the answers from an export file (duplicates by id
are skipped; settings are not applied). "Erase progress on this device" (signed out only, after
a confirmation) completes the privacy page's "how to delete it".

**D-P6-09 · Sign-in works with the default email's link as well as a code.**
Spec §8.5 wants a 6-digit code in the email. Supabase now lets a project edit its email
templates only after setting up custom SMTP; the default email has a "Sign in" link and no code.
So the app accepts both: opening the link returns to the site with the session in the URL hash,
which `src/app/authLink.ts` takes out of the address bar before the router starts and Profile
finishes the sign-in (an expired link shows a plain message). The code box stays: once custom
SMTP is set up (needed anyway for an installed PWA in Phase 8, or for addresses outside the
Supabase team, since the default sender only mails team members) a template with
`{{ .Token }}` turns on codes with no app change. The link signs in the browser it opens in.

**D-P6-08 · The migration grants table access explicitly.**
Since 2026 new Supabase tables are no longer exposed to the Data API automatically, so the
migration grants `authenticated` exactly what the app uses (attempts: select, insert; settings:
select, insert, update) and nothing to `anon`. The script can be run again safely.

## 2026-10-18 — Keyboard sound

**D-KS-01 · Mechanical keyboard sound from real CC0 recordings.**
Joseph asked for a "red switch" sound on each key while typing commands. A first version
synthesised the sound in code; Joseph rejected it (hollow, "like hitting an empty pipe", and a
slight delay), so it uses real recordings instead: CC0 mechanical keyboard takes from Freesound
and OpenGameArt (sources and processing in `src/assets/keys/CREDITS.md`). Three packs to pick by
ear: Deep (tactile switch recordings pitched down for a thockier sound, default), Tactile (the
same recordings as recorded) and Office (a Cherry office keyboard). No CC0 recording of a red
(linear) switch was found, so Deep is the closest. For low latency the silence before each
keystroke is cut, the pack is decoded when a terminal gets focus, and the sound starts on
keydown. Twelve takes per pack with a small pitch and level spread; Space and Enter play
deeper, Backspace lighter. Volume goes down to 5 % (squared gain, so low settings stay quiet).
Sound plays only in the command terminals; on by default except on touch phones; Profile →
Sound. Not synced until Phase 6.

## 2026-10-18 — Test pass before Phase 6

**D-TP-01 · Content accuracy review of every item.**
Joseph asked for a full check that what the app teaches is what CCNA 200-301 and real IOS treat
as correct. Every atom (214), question (458), stored output, topology (4), misconception (47) and
topic entry was reviewed against IOS behaviour and the exam. Wrong facts were fixed (rev bumped
where the question or its answer changed); anything not certain went to `docs/VERIFY.md`
(V-220 … V-231) instead of being guessed.

**D-TP-02 · Bridge priority must be a multiple of 4096.**
The engine accepted `spanning-tree vlan 10 priority 100`. It now answers with the IOS message
(wording to confirm in V-141). `show ip route connected` is accepted.

**D-TP-03 · Session score counts each question once.**
The summary showed "0/20 correct" for a 10-question session because re-asked items counted, and
a ring with a percentage next to the same number. It now shows one number: questions right the
first time, out of the session's questions. The header counter no longer grows when a question
is re-asked; a re-asked item shows a "try again" icon instead.

**D-TP-04 · Library topics fold; "Topics I have studied" edits in place.**
The Library listed all 214 commands in one long page on a phone. Topics are now folded rows that
open on tap (open when searching or when one topic is picked), with a message when a search finds
nothing. Profile → Topics I have studied opens only the topics screen with Save/Cancel and returns
to Profile, instead of restarting onboarding.

**Known limit (not changed):** all routing protocols share one `(config-router)` mode in the
engine, so e.g. `network 10.0.0.0 0.0.0.255 area 0` under `router rip` is not rejected (the
answer is still graded wrong). Splitting the mode per protocol is planned with the Phase 7
config labs, where it matters most.

## 2026-10-17 — Phase 5 check fixes

**D-P5-10 · Only templates with parameters repeat in a session.**
Joseph's check: a 10-question Diagnose session in OSPF showed the same 2 exhibits five times.
Repeating a template is only practice when it shows new values, so a template without
parameters is asked once per session and a small pool gives a shorter session (2/2 instead of
10). Typed and fill-blank templates with parameters still repeat with new values.

**D-P5-11 · Example prompts use R1 for routing commands.**
Learn cards and Library examples showed `SW1#` for every command; routing topics and router-only
modes now show `R1#`.

## 2026-10-17 — Phase 5 topology + diagnose

**D-P5-01 · Own SVG topology, no pan/zoom library.**
Topologies are small (2–8 devices), so the drawing is plain SVG scaled to the screen. On a
phone a wide topology keeps a readable size and scrolls sideways instead of using
`react-zoom-pan-pinch` (spec §7.6). Devices are tappable in investigate scenarios, and a text
description is generated from the JSON for screen readers.

**D-P5-02 · How show commands run in a scenario.**
A typed line goes through the engine in privileged EXEC on the device's model, so abbreviations
and IOS errors (with `^`) work, and is matched to a stored output by its normalised form. The
four output filters run on the stored lines; a pattern that is not a valid JavaScript regex is
matched as plain text. Other commands answer "Only show commands work in this scenario"; a
valid show command without stored output lists the ones that exist (spec §4.4).

**D-P5-03 · Exploring is free.**
Tab, `?`, the up arrow and the command list do not mark an exhibit or investigate answer
assisted: finding the right show command is part of the task, and the grade is on the
questions. Answers count with the `choice` weight (0.4) toward mastery.

**D-P5-04 · One page instead of tabs on the phone.**
Spec §7.2 has `Topology · Terminal · Questions` tabs on the phone. The screen is one column
instead: drawing, device chips, terminal, command list (open by default on touch screens),
questions. On a PC the drawing and terminal sit left of the questions.

**D-P5-05 · Diagnose activity; level 5 opens with the ladder.**
Topic pages offer a third activity, **Diagnose** (`exhibit`, `investigate`), next to Commands
and Quiz. In Daily Review the per-atom ladder gate (D-P4-05) opens level 5 items after the
level below; the spec's topic rule (60% of atoms past L2) is not added.

**D-P5-06 · Authored outputs are `review`, not `draft`.**
Every Wave 1 output is written by hand (`source: "authored"`). They are `review` with a
`VERIFY.md` row, like the Phase 2 seed facts (D-P2-04), so the Diagnose activity has content;
`draft` is kept for items whose command syntax is uncertain (24 items).

**D-P5-07 · More templates than the target.**
Wave 1 has 448 templates (target ~350) because every command atom got its own L1, L2 and L3
items, and 30 exhibit/investigate items (target 10). Content was written per topic pair in
parallel and reviewed together; each pair has its own `VERIFY.md` id range (V-100 … V-204).

**D-P5-08 · One `config-router` mode for RIP, EIGRP and OSPF.** (Replaced by D-P7-01.)
The engine has no per-process sub-mode, so `network <ipv4>` (RIP), `network <ipv4> <wildcard>`
(EIGRP) and `network … area …` (OSPF) all parse in `config-router`. Grading compares with the
expected answer, so a RIP-style line under OSPF is still wrong, but with "different command"
feedback instead of `% Incomplete command`.

**D-P5-09 · Grammar test limits number ranges.**
`tests/engine/grammar.test.ts` samples every number argument as 10, so ranges that exclude 10
(`clock rate`, `errdisable recovery interval`) are written without a range and `line console 0`
uses a literal `0`. `channel-group` accepts 1–48 on every switch (V-151). To fix with the test.

## 2026-10-18 — "I don't know" and a simpler level panel (Joseph)

**D-QA-05 · "I don't know" under every question.**
Joseph wants to mark a gap honestly instead of guessing. The button shows the right answer and
the explanation, saves an incorrect attempt (FSRS Again, no points) with
`errorClass: "dont-know"`, and re-asks the question 3–5 items later with new values, so it is
not a skip. Review gets a **Don't know** list (latest answer was "I don't know") with the topics
where the gaps are; it leaves Mistakes, which keeps the questions answered wrong. No database
change: `errorClass` already exists on attempts.

**D-QA-06 · The per-command level panel shows marks, not points.**
"0.6 of 2 points" and the per-mode weights were hard to read, and "L5" after "L3" looked like a
missing level. Each step now has a name, what you do ("type it") and a mark (done, in progress,
review once more); the right side shows one status (Mastered, Known, the current step or New);
one line says how to move up. The scoring itself is unchanged (D-P4-04).

## 2026-10-17 — Learning quality check 1

Joseph asked for regular checks that the app is built around the learner actually learning
(checklist and findings: `docs/LEARNING_AUDIT.md`). Fixes from the first check:

**D-QA-01 · Every atom can be practised, and every command can reach "mastered".**
Seven atoms had no question and three commands had no Recall (L3) question, so "X of Y commands
mastered" could never reach Y. Nine questions were added for existing atoms (no new IOS syntax;
`vtp version` waits on V-005). `content:check` now warns about an atom without questions and a
command atom without a level-3 question.

**D-QA-02 · Facts are "Known", not "mastered".**
Fact atoms only have Recognise questions (spec §3.3: recognition never counts as mastered), so
they are left out of "commands mastered" counts and show **Known** once their levels are passed.

**D-QA-03 · The answer right after a Learn card is assisted.**
Typing a command seconds after reading its example is copying, not recall. That one answer is
rated Hard (§6.2) and earns no level points; FSRS brings it back sooner.

**D-QA-04 · Typed questions without a hint get one from the syntax.**
81 of 85 questions had no hint, so "Show hint" (§3.4) was missing where beginners need it most.
A typed question without its own hint shows its commands' syntax (`vlan <vlan-id>`); a command
without arguments shows only its first word or letter, so the hint helps without giving the
answer. Using it marks the answer assisted, as before.

## 2026-10-17 — Phase 4 SRS + mastery

**D-P4-12 · Match is a two-column tile game that checks itself (Joseph's Phase 4 check).**
The list with "…" rows and a pile of chips felt like a chore. Items and answers are now two
columns of tiles: tap one on either side, then its partner. A right pair turns green and stays
done; a wrong pair shakes red and lets go. When every item is matched the round checks itself
(no Check button). This is the one place with feedback before the end, because finding pairs
is the game; grading still uses the first answer tried for each item, so a wrong first try
makes the answer partial (Hard) and a lucky retry does not count as correct.

**D-P4-13 · Levels instead of tiny mastery percentages (updates D-P4-07).**
On the topic page the ring said 62%, the activities 75% and 53%, and mastery 2%, which read as
contradictory. The ring and the activities show questions solved (now as "9/12"); the command
list shows each command's current level ("Level 2 · Assemble", "New", "Mastered") with the
pips, and the header says "N of M commands mastered". No mastery percentage is shown; Stats
shows commands mastered per topic. The tap-to-open breakdown explains points per level.

**D-P4-11 · Stale tabs after a deploy reload once by themselves.**
Joseph got "Failed to fetch dynamically imported module" on a tab opened before the Phase 4
deploy: the old build's lazy chunk no longer existed. A failed chunk (route error or Vite's
`vite:preloadError`) now reloads the page once; a timestamp in sessionStorage stops a loop.
Every route has a friendly error screen with a Reload button instead of React Router's raw
error. `vercel.json` no longer rewrites `/assets/*` to `index.html`, so a missing chunk is a
plain 404 instead of HTML served as JavaScript.

**D-P4-01 · Cards are computed in memory; no Dexie migration.**
Cards are rebuilt from the attempt log on each change (§6.1) with `ts-fsrs` 5.4.2. With a few
hundred templates this takes milliseconds, so the `cards` table stays unused (it is only a
cache in the spec). The database schema is unchanged and Phase 3 attempts count as they are.

**D-P4-02 · Whole-day scheduling: short-term steps and fuzz are off.**
`enable_short_term: false`: every answer schedules at least one day ahead; the same-day repeat
is the session's relearning step (§3.6). A card is due for the whole local day of its due time,
so "tomorrow 22:00" shows from tomorrow morning. Fuzz is off so the same log gives the same
dates on every device (Phase 6 sync).

**D-P4-03 · Exam date also clamps due dates.**
FSRS keeps Again < Hard < Good < Easy, which can push an interval past `maximum_interval`.
Besides the cap, a due date after the exam is moved to the day before it (§6.4: everything is
reviewed at least once before exam day).

**D-P4-04 · How mastery numbers are computed (§6.3 left open).**
Points: per day, the best answer mode weight among unassisted correct answers at that level
(two typed answers on one day = 1.0). Unassisted = correct with rating ≥ 3 (no hint, `?`, Tab,
"I guessed" or second try). Memory: the best retrievability among that level's answered cards.
Partial progress counts toward the next level that has questions. Topic mastery is the mean of
its atoms that have questions. Domain readiness waits for more topics (Phase 5).

**D-P4-05 · The ladder gate applies to Daily Review only.**
New items in Daily Review open level by level (§3.3). Topic activities (Commands, Quiz) and
"Commands only" in Review skip the gate, like the spec's challenge mode: the learner chose
the question type (Joseph: someone who wants to type must not be sent through choice first).

**D-P4-06 · A re-asked item is a second try.**
The relearning copy of a wrong item is rated as assisted (§6.2 "second try"), so it never
earns mastery points. Phase 3 attempts keep their stored ratings.

**D-P4-07 · Topic rings still show progress; mastery is on the topic page.**
D-P3-10 stays: the Practice grid ring shows questions solved (Joseph found accuracy confusing,
and mastery grows slowly over days). The topic page adds "Mastery N%" and a tappable list of
commands with level pips and the breakdown. To be revisited after Joseph's check.

**D-P4-08 · Streak and goal are derived; freezes are automatic.**
The streak is computed from the attempt log with the current daily goal. One missed day per
calendar week (Monday to Sunday) is covered automatically; today never breaks the streak
before it ends. Changing the goal recomputes past days.

**D-P4-09 · Onboarding is short; existing learners skip it.**
`/welcome` has three screens: welcome, topics studied + exam date, answer mode + daily goal.
The explanation-language choice waits until a second language exists. Someone with attempts
is never redirected; Profile → Learning → "Topics I have studied" reopens it. The new settings
live in localStorage with the others (D-P3-06).

**D-P4-10 · L0 Learn card for commands never practised.**
Before the first question on a command with no attempts, the session shows a short "New
command" card (title, purpose, syntax and example) with "Got it". Fact atoms have no card.
Home and Review now load the content chunk on demand; the first load of Home is about 225 KB
gzip (budget 250 KB, §8.11).

## 2026-10-16 — Phase 3 practice MVP

**D-P3-09 · Topic activities instead of session lengths (Joseph's Phase 3 check).**
A topic page offers **Commands** (only `type-command`, typed or with tokens) and **Quiz**
(`mcq`, `multi-select`, `match`, `fill-blank`, `order-lines`, mixed), so someone who wants to
type commands is not sent through choice questions. This replaces the Quick / Standard / Long
buttons; an activity session has 10 questions (`SESSION_LENGTHS.activity`). Spec §3.6 mixes all
types in Topic Practice; the Library's "Practise this command" still mixes them for one atom.

**D-P3-11 · Order-lines: a line for every step, marked per line.**
Check is enabled once the learner has placed as many lines as the answer has steps ("4 / 5
lines" under the terminal), so a forgotten last step is noticed before checking. After Check,
each placed line is green when it sits where an accepted order has it; a wrong line is struck
through in red with the right line next to it, like fill-blank. With `blockOrder: "any"` the
accepted order closest to the answer is used. Grading itself is unchanged (D-P2-02).

**D-P3-10 · Topic rings show progress, not accuracy.**
After two answers (one right) a VLAN ring showed 50%, which read as "half done". The rings on
the topic grid and topic page now show the share of the topic's questions solved at least
once (1 of 21 → 5%). Accuracy stays in Profile → Stats. Phase 4 replaces this with mastery
(§6.3).

**D-P3-01 · Session player shaped by Joseph's feedback (Duolingo-like).**
One question at a time on a full-screen page (no navigation bar), a progress bar, a short
label per question type ("Type the command"), big tap targets and a coloured feedback bar at
the bottom: a one-word verdict, the right answer, one line on why, and "Why?" for the rest
(explanation, anatomy, verify command, report link). Nothing is graded while typing. The
feedback bar sits at the bottom on PC too (spec §7.2 says right side panel on desktop), so
both look the same. A "N in a row" badge and the summary's best run add a little fun without
points or leaderboards (§3.7).

**D-P3-02 · Tab completion and `?` help are on by default.**
Spec §5.6 has Tab "off by default for typed recall items". Joseph expects `sw` + Tab to work,
so both are on by default; using them still marks the answer "helped" (assisted, §3.4), shown
under the terminal. Profile → Practice turns them off. When a prefix is ambiguous, Tab lists
the candidates (real IOS only redraws the line). `?` lists keywords, `<argument>` placeholders
and `<cr>`, without the per-keyword descriptions of real IOS (the grammar has none yet).

**D-P3-03 · Session selection before the scheduler.**
Phase 4 brings FSRS. Until then a topic session takes the least-seen templates of each question
type in turns (so a 5-question session mixes choosing, building and typing), puts easier levels
first, and never shows one type three times in a row. A wrong answer comes back once, 3–5
questions later, with new values (§3.6). Each template's variant changes per session.

**D-P3-04 · Tap-only order-lines and match; values as chips in the token builder.**
`order-lines` and `match` use tap-tap on every device; drag and drop (dnd-kit, §4.4) is not
added, since the tap version works with mouse, touch and keyboard (§7.7) and keeps the bundle
small. In the token builder, values (VLAN ids, names, interfaces) are chips like the keywords
instead of a separate typed field, and a line break is its own chip (↵).

**D-P3-05 · Answer mode "Auto" checks the pointer only.**
§7.3: touch-only devices open typed questions in Tokens, others in Type. Switching to Type when
a hardware key is pressed is not done; the Type / Tokens chip above the answer switches by hand,
and Profile → Practice sets a fixed default.

**D-P3-06 · Attempts in Dexie; settings in localStorage.**
Attempts are stored as in §8.4 (Dexie 4.4.6, database `netdrill`), with the FSRS rating from
§6.2 already filled in (`src/core/srs/rating.ts`), so Phase 4 can replay them. "I guessed"
updates the stored attempt. The two practice settings live in localStorage next to the theme,
because the screens need them synchronously; Phase 6 moves settings into sync. Tests use
`fake-indexeddb` (dev dependency).

**D-P3-07 · Content is one lazy chunk, not per-topic packs yet (updates D-P2-08).**
The practice, Library and stats pages load on demand and share one content chunk (about 56 KB
gzip, under the 150 KB per-pack budget of §8.11). Per-topic packs and the build-time index wait
until the content grows (Wave 1, Phase 5). The first load is about 144 KB gzip (budget 250 KB).

**D-P3-08 · Basic stats on Profile, a start button on Home.**
Profile → Stats shows total and today's answers, accuracy per topic and per answer mode, the
last 7 days and the atoms that need work. Home has a "Start practising" button and today's
count; the daily goal ring and streak are Phase 4.

## 2026-10-16 — Phase 2 content system

**D-P2-01 · Content files and schema details.**
Schemas are strict Zod objects in `src/core/content/schema.ts`, so a misspelt field is an error.
Questions live in one file per type per topic (`content/topics/<topic>/questions/mcq.json`, …);
a file holds a list (a single question also works). Each misconception has an extra field,
`detector`: `engine` when `src/core/engine` reports it, `content` when only questions test it;
`content:check` keeps that in sync with the engine. `topics.json` lists all 29 topics from §4.2
now, so prerequisites and misconception topics resolve; the prerequisites were chosen by Claude.

**D-P2-02 · Graders for every non-lab type live in `src/core/content/grade.ts`.**
Self-grading (§8.10) needs a grader per type, so they are built now rather than in Phase 3.
Choices follow §4.4 (multi-select: all = correct, some and none wrong = partial). A fill-blank
is graded per blank: the learner's word is put into the line and the line goes through the
engine, so `tr` for `trunk` passes; one wrong blank of two is partial. In order-lines, lines that
are in no block count as blocks of one; right lines in a wrong order are partial; using a
distractor is incorrect. `exhibit` and `investigate` grade their sub-items. Labs are graded on
device state in Phase 7, so `content:check` only validates their shape.

**D-P2-03 · Parameter details the spec leaves open.**
An `ipv4Subnet` value is written `a.b.c.d/p` (default pool `192.168.0.0/16`); `derived` params
give its parts. Params are drawn in the order they are listed, then `distinct` groups are
retried up to 500 times with the same random stream, so a seed still gives one variant. The
hash is 32-bit FNV-1a and the generator mulberry32.

**D-P2-04 · Seed questions are `review`, not `draft`.**
§4.9 has draft → check → Joseph's review → published. The seed questions use only commands
already in the grammar packs and pass `content:check`, so they are `review` (shown in Phase 3).
Exact IOS messages and defaults they quote are listed in `VERIFY.md` (V-018 … V-023) for a
Packet Tracer spot check. One question that depends on V-004 (`| section` in PT) is `draft`.

**D-P2-05 · Only App. B.1 and B.6 are copied into `content/`.**
App. B asks for its samples to be the first seed items. B.1 (trunking) and B.6 (VLANs) are seed
topics and are in `content/` as written. The others belong to topics that have no atoms yet
(OSPF, inter-VLAN, troubleshooting tools); a test checks that all ten samples fit the schema,
and they are added with their topics.

**D-P2-06 · Grammar packs are validated by Zod in `content:check` (closes D-P1-07).**
The engine keeps its own `validatePack`, so `src/core/engine` does not depend on the content
schema; `content:check` also validates every pack against `GrammarPackSchema` and checks that
the atoms they name exist once a topic has atoms.

**D-P2-07 · `tsx` runs the TypeScript scripts; `scripts/` has its own tsconfig.**
`npm run content:check` is `tsx scripts/content-check.ts`. `tsconfig.scripts.json` gives the
scripts Node types without adding them to the browser code. Zod 4.6.7 and tsx 4.23.15 are
pinned.

**D-P2-08 · Content preview page instead of the build-time index for now.**
`/content-preview` (Profile → Developer tools) loads all content with `import.meta.glob`, runs
the checks on 5 variants per template and shows each question with its answer, so the phase
has something to look at on the live site. The per-topic lazy packs and
`scripts/build-content-index.ts` of §8.3 come in Phase 3, when the practice screens need them.

**D-P2-09 · 76 seed templates instead of ~60.**
cli-basics 26, vlans 21, trunking 29: every atom with a command has at least one L3
`type-command` item, and every topic has all six L1–L3 types. A typed answer of `end` then
`show …` still counts the same as `do show …` (D-P1-05), including in
`cli-basics.do.type.001`.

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

Update (2026-10-16): Phase 2 added `npm run content:check` to CI, between test and build.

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

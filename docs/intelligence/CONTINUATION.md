# Continuation protocol and session 001
Date: 2026-12-04. G0: deterministic software intelligence without AI. G1: documentation-first design and audit. G2: read-only audit of existing CodeSight after baseline is pushed.
## Required audit
Pin main commit; inventory tracked source, docs, tests, manifests, CI, commands, graph/index/storage, language adapters, UI, security boundaries and release workflow. Read actual implementations, not README claims. For R01-R12 and P03-P21 record implemented/partial/missing/unknown, file/line evidence, tests, reuse decision, risks and exact next increment. Run baseline checks only in suitable trusted environment; otherwise UNVERIFIED. Do not install dependencies or execute untrusted code without approval. Publish AUDIT.md, GAP-MATRIX.md and IMPLEMENTATION-PLAN.md before coding.
## Turn protocol
Read PRD, architecture, design, roadmap, acceptance and latest continuation; verify branch/commit and open PR status. Select first unblocked work package; state G0/G1/G2, exact scope and acceptance. Reuse before creating. Keep changes minimal; test failure modes; record commands/results, changed paths, commits, PASS/FAIL/UNVERIFIED, decisions, blockers, risks and next G2. Commit continuation with work. Never claim tests passed without output. Never silently change G0. Ask approval for new dependencies, architecture changes, lock-in or >1 day work. Preserve working code; remove obsolete only after verified cutover.
## Session log
1. User approved deterministic direction and documentation-first Git workflow.
2. Target requirements/design/roadmap authored; actual implementation not yet audited.
3. No application changes or tests authorized in this stage.
Git commit/PR evidence is maintained by Git itself; next session records verified baseline SHA and audit results.

## Session 002 update
PR #41 merged at 774c5b2d62a1017d2d92224465f98793c4eca9e6. Focused audit recorded in AUDIT.md, GAP-MATRIX.md, IMPLEMENTATION-PLAN.md and SESSION-002.md. P01 remains partial; next A03 completes remaining source review and P02 reconciliation. Coding gate closed; tests unverified.


## Session 003
PR42 merged at 8c523023614ecd83e533c614936f8af4dc909abf. A03 inventory-level audit and A04 scoped reconciliation recorded; exhaustive source/test review remains UNVERIFIED. A05 pending owner acceptance of scoped audit and P03a plan. Next G2: P03a only after acceptance, no dependency or storage decision. CI evidence in AUDIT.md; no local execution. Coding gate remains closed until acceptance.

## Session 004
PR43 merged at 80c252cd807999d754b727ccbcf4a83775291570; merge treated as acceptance of scoped audit. P03a projection and three test cases committed. No dependency or UI changes. Execution UNVERIFIED; require CI and review before merge. Next G2: verify P03a then P03b integration; preserve legacy graph authority.

## Session 005
PR44 merged at 7122ab6a85628a39a4ec81f15943c545e8b730ca. PR44 head CI, Extension CI, CodeQL and Dependency Review succeeded; merge checkpoint workflows in progress. P03b integrates projection in trusted scan with URI identity, byte hashes, completeness metadata and multi-root fixture extensions. New execution UNVERIFIED. Next G2: verify P03b then P04a explicit inventory. No new dependencies.

## Session 006
PR45 merged at b6dd7c2bac3d04f890a52690cf88eeab2715fa11; all four PR head workflows succeeded. P04a bounded inventory classification implemented; exclusions policy reported without fabricated counts, full inventory remains unknown. New tests unverified. Next G2: verify P04a then evaluate semantic adapter options P04b; dependency approval required. Full repository enumeration remains future work.

## Session 007
PR46 merged at 76d035e60830409abb55b91d455ce0d7da6a27e4; four PR-head workflows succeeded. P04b proposal in SEMANTIC-ADAPTER-DECISION.md. G2 explicit approval of TypeScript runtime dependency and bounded worker approach, then P04b1 metadata/package verification. No dependency or code changes. External docs and benchmarks unverified.

## Session 008 — ACTIVE RESUME CHECKPOINT
Owner approved lightweight native-first extension and future paid desktop/server API platform, including Git graph, code graph, incremental indexes, code view and optional AI-assisted implementation. G0 unchanged: deterministic intelligence without requiring AI. G1 lightweight extension. G2 P04b native provider adapter after PR47 merge; no compiler dependency approval needed. PR46 merged and four head checks PASS. PR47 updated in place; no application changes. Read this latest checkpoint, PRD/ARCHITECTURE/DESIGN/ROADMAP/ACCEPTANCE overrides and SEMANTIC-ADAPTER-DECISION before continuing. Verify PR47 merge and checks, then implement G2 directly; do not repeat prior explanations, restart planning or ask for already-approved decisions. Historical sessions are evidence, not active instructions. Each turn update checkpoint and session log with actual commits/checks/blockers and next bounded increment. Paid platform deferred, requirements preserved. No new dependencies or release tag without approval.

## Session 009 — ACTIVE RESUME CHECKPOINT
Owner agreed commercial direction/expansion and requires ClusterAssets-hosted licensing authority even for self-hosted deployments; expired or tampered license stops paid processing. Only licensing traffic external by default in self-hosted mode. Preserve prior Git/code graph, incremental index and optional AI context requirements. G0/G1 unchanged; G2 remains P04b native provider adapter after PR47 merge/checks. No licensing code or desktop work now. Lease duration, outage policy, exact pricing, stack and tamper controls deferred. Read Session 008 and this checkpoint; continue without repeating design discussions.

## Session 010 — ACTIVE RESUME CHECKPOINT
PR47 merged at b68c09088eb98886ee63a6ed5de3b9c89cea23c2; all four head workflows PASS. P04b native document symbol adapter and mock tests committed; execution UNVERIFIED. No UI integration yet. One global outstanding provider slot retained until underlying operation settles even after timeout. Next G2 verify P04b PR checks, then P05a selected-file Explorer integration with stale selection/disposal guards. No dependencies, commercial work or release tag.

## Session 011 — ACTIVE RESUME CHECKPOINT
PR48 merged at 4fb6601553ebaad7a0f513ac75febb046cc21312; four head workflows PASS. P05a selected-file explicit symbol inspection and navigation integrated in existing Explorer, with selection generation, edit/root invalidation and disposal guards. Rendering fixture added; new execution and real UI lifecycle UAT UNVERIFIED. Next G2 verify P05a then P05b selected-symbol call hierarchy/references using native providers and shared bounded request authority. No new dependencies or commercial work.

## Session 012 — ACTIVE RESUME CHECKPOINT
PR49 merged at 240c938bbb6ce58cb0a06957af749d97939de2b3; four head checks PASS. P05b native selected-symbol references/incoming/outgoing calls integrated in existing Explorer, shared provider slot, ambiguous preparation rejected, outside admitted graph unresolved. Mock fixtures added; new CI and real-provider UAT UNVERIFIED. Next G2 verify P05b then P05c canonical projection with source evidence and bounded relationship normalization; callsite ranges and target navigation remain incomplete. No new dependencies or commercial work.

## Session 013 — ACTIVE RESUME CHECKPOINT
PR50 merged at 179f41f0e3a388a098000f15853d478a538a0d9e; four head checks PASS. P05c first increment: ephemeral canonical semantic overlay, bounded callsite spans, shared slot retained through normalization, conservative cross-file edit invalidation. New CI/UAT UNVERIFIED. Next G2 P05c completion: render semantic graph from overlay, safe target navigation and verify remaining evidence/deadline limitations before P06 cache. No dependencies or commercial work.

## Session 014 — ACTIVE RESUME CHECKPOINT
PR51 merged at 3dd30332ba40cd7367e95747d31642c6ec2720a1; four head checks PASS. P05c.2 bounded selected-symbol map and evidence buttons added to existing Explorer, guarded target navigation and disk watcher invalidation; rendering fixture added. New CI/UAT UNVERIFIED. Next G2 verify PR then P06 bounded session cache; preserve conservative invalidation, address deadline and cross-file freshness limitations before release. No dependencies or commercial work.

## Session 015 — ACTIVE RESUME CHECKPOINT
PR52 merged at e5e6335445535fdae124d8087d0ce021e3a57655; four head checks PASS. P06 panel-owned symbol cache, 8 entries, 15s monotonic TTL, document identity/version/language/root, epoch invalidation, no relationship caching. New CI/UAT UNVERIFIED. Next G2 verify PR then P07 native search integration. Preserve release risks from Session014. No dependencies or commercial work.

## Session 016 — ACTIVE RESUME CHECKPOINT
PR53 merged at 28a724cfda7e6a54879102a328aa3394d6c82e8b; four head checks PASS. P07 native workspace symbol search integrated in Explorer, shared provider slot, admitted-root filtering, bounded results and guarded navigation. New CI/UAT UNVERIFIED. Next G2 verify PR then P08 simplify existing Explorer UX. No dependencies or commercial work.

## Session 017 — ACTIVE RESUME CHECKPOINT
PR54 merged at 25155a3f8239962c4fd9fc96932bf07645b8a262; four head checks PASS. P08 prioritizes dependency map, visible file selector, full admitted-file search (1000), explicit Find and match count, progressive disclosure of symbols/evidence/coverage, saved expansion and focus, nonce stylesheet. New CI/UAT UNVERIFIED. Next G2 verify PR then P09 potential disconnected code indicators. No dependencies or commercial work.

## Session 018 — ACTIVE RESUME CHECKPOINT
User approved colorful iconic UI with Tabler Icons. PR55 remains open; extended P08 in place with 15 upstream MIT SVGs, license/blob provenance, shared icon helper, theme-aware metric tiles, icon-led controls and disclosure headings. Apply same visual language to remaining CodeSight surfaces as they are implemented; preserve labels/accessibility and evidence semantics. CI and actual visual UAT UNVERIFIED. Next G2 verify revised P08 then P09. No new package dependency.

## Session 019 — ACTIVE RESUME CHECKPOINT
PR55 merged at 4f346d06be676b41f156f632f2fc1da25284e2d1; all four head checks PASS. P09 snapshot-only disconnected indicators: absent incoming local edges, isolated local nodes, unresolved/external flags, 100 displayed candidates, Tabler metrics and existing navigation. Not reachability proof or unused-code detection. New CI/UAT UNVERIFIED. Next G2 verify PR then P10 framework/config insights. No dependencies or commercial work.

## Session 020 — ACTIVE RESUME CHECKPOINT
PR56 merged at 123ed23efc5beaf4123e8cf88dd91cb62af14d50; four head checks PASS. P10 shares existing framework rules, projects admitted manifest/config evidence and exact local declared main/module/types targets, Tabler metrics and navigation, 100 records per list. Nested tsconfig and pytest.ini admitted. New CI/UAT UNVERIFIED. Next G2 verify PR then P11 software intelligence overview. No dependencies or commercial work.

## Session 020 — ACTIVE RESUME CHECKPOINT
PR56 merged 123ed23efc5beaf4123e8cf88dd91cb62af14d50; four checks PASS. P10 branch feat/codesight-framework-insights contains partial implementation; not accepted, no PR or CI verified. User approved W01–W05 expansion, free/commercial split and context-first single-click UX rather than dashboard consolidation. Next G2 inspect and complete P10 branch, verify tests and create PR; P11–P14 then W01–W05 then P15–P20. No commercial implementation or new dependencies approved. Exact native contribution compatibility and UAT pending.

### Owner clarification — commercial parity
Commercial Desktop + Server is a functional superset of the free extension, independently usable, with server-side instructions and AI features. Preserve standalone free extension and licensing boundary. No change to current G2 (complete P10); commercial architecture details deferred to D01.

## Session 021 — ACTIVE RESUME CHECKPOINT
PR57 merged at 4fd03770aadff2c91ce4ef1488627da2c736a25a; all four head checks PASS. Supersedes earlier partial P10 checkpoint. P11 extends existing Project Overview with Tabler evidence tiles, direct readiness/architecture/script actions and collapsed task/debug/service/command details. No new scan or dependency. New CI/UAT UNVERIFIED. Next G2 verify PR then P12 basic diagrams; P13–P14, W01–W05, P15–P20 remain approved. Commercial parity preserved.

## Session 022 — ACTIVE RESUME CHECKPOINT
PR58 merged at 94e8c3d6b14db344f34e9b2bedb5f2cf8585a0a1; four head checks PASS. Owner approved architecture audit additions. P12 reuses existing file and symbol maps and adds a bounded declared-entry relationship diagram with existing source navigation. New CI and visual UAT UNVERIFIED. Next G2 verify P12 then P13 basic metrics and performance baseline. W01–W05 and release gates remain. No new dependencies or commercial implementation.

## Session 023 — UAT checkpoint
P12 merged. Owner UAT: missing Activity Bar, zero graph, unclear readiness, divergent scores. P13 paused. First correction: native sidebar actions, monochrome icon, npm local dependency absence guidance, descriptive status, Windows case-insensitive URI prefix with existing realpath containment, empty graph explanation. CI and Windows retest pending. Remaining: verify icon visibility and graph root cause, improve shared readiness snapshot and guided onboarding, branding. No automatic installation or new dependencies.

## Session 024 — ACTIVE RESUME CHECKPOINT
PR59 and PR64 merged; all four head workflows passed. PR64 merge 77d619d32d4d8a9ab6695352ed4ed2376a53ca2e. Obsolete PRs 3–6 and 40 closed after comparison. P13 adds unique directed coupling counts, iterative SCC candidate groups and observed scan elapsed time/admitted bytes. CI and UAT pending; aggregate memory budget and real baseline remain release gates. Next G2 verify P13 then P14 trust/security indicators. W01–W05 and release gates unchanged.

Session 023 installed Windows UAT corrections remain subject to fresh VSIX verification (sidebar icon, graph inventory, readiness and npm guidance). P13 does not close those gates; reconcile before P14/release. Session 024 report is authoritative for this increment.

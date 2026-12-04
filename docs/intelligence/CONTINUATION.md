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

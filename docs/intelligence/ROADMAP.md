# Delivery roadmap
All packages are planned, not implemented. Each turn selects one bounded increment (<= one working day without approval); split larger packages. Dependencies sequential unless audit proves reuse. Every package requires source evidence, positive/negative fixtures, regression checks and continuation update.
| ID | Increment | Exit evidence |
|---|---|---|
| P00 | Design baseline | Documentation-only Git PR |
| P01 | Read-only repository audit | Pinned commit, inventory, existing tests and R01-R12 gap matrix |
| P02 | Reconciled implementation plan | Reuse/extend/replace decisions, approved dependencies, exact paths and tests |
| P03 | Canonical graph contract | Schema and fixture invariants; existing graph compatibility |
| P04 | Discovery and semantic indexing | Multi-root, imports/exports/symbols, unresolved evidence |
| P05 | Function calls and references | Direct/indirect/dynamic fixtures and source jumps |
| P06 | Persistent incremental index | Full/incremental equivalence, deletion/cancel/restart tests |
| P07 | Search | Exact/text/filter/relationship results and pagination fixtures |
| P08 | Architecture explorer | Clickable nodes/edges, breadcrumb, source navigation, bounded rendering |
| P09 | Reachability and duplication | Roots, SCC, isolated clusters, dynamic uncertainty fixtures |
| P10 | Framework and data adapters | Route/auth/schema/event/config evidence with coverage |
| P11 | Blueprint documents | R07 catalogue, provenance and deterministic output |
| P12 | Diagram catalogue | R04 views, source links and uncertainty labels |
| P13 | Quality metrics | Formula fixtures, scope and unknown handling |
| P14 | Security and dependency assessment | Safe fixtures, advisory freshness, no secret disclosure |
| P15 | Runtime/test evidence | Explicit consent, coverage import and observed/static distinction |
| P16 | Snapshot and change governance | Baseline diff, rule violations and critical gates |
| P17 | Offline export | Interactive navigation/search without network; redaction |
| P18 | CLI/CI | Reuse core, reproducible exit status and machine-readable findings |
| P19 | Language expansion | Per-language capability matrix and fixtures |
| P20 | Release acceptance | Existing regressions, UAT, packaging, performance and security checks |
| P21 | Enterprise evaluation | Separate approval, cross-repo permissions and scaling design |
No application coding before P02 acceptance. No release tag until checks and owner approval. Existing features must not regress. Performance budgets set after baseline measurement, not fabricated.

## Active roadmap override — Session 008
P00–P03 accepted; P04a bounded inventory accepted (exhaustive inventory deferred). P04b native provider adapter (next); P05a on-demand symbols; P05b selected-symbol calls/references; P05c canonical graph/UI integration; P06 bounded in-memory cache/invalidation; P07 native search; P08 simplify existing explorer; P09 potential disconnected indicators; P10 existing framework/config insights; P11 lightweight overview; P12 basic diagrams; P13 basic metrics; P14 trust/security indicators; P15–P20 extension regression, provider capability matrix, performance, packaging and release acceptance. Original deep requirements transfer to P21+ paid platform, not deleted: D01 desktop/API/server design; D02 Git DAG and revision-aware incremental code graph/index; D03 code view and linked history/diff/impact; D04 comprehensive search/diagrams/metrics/security; D05 living documentation/export; D06 optional AI-assisted implementation context; D07 governance/enterprise/release. Sequence and technology decisions subject to separate approval. Do not start desktop/server during extension implementation.

## Future commercial expansion — approved direction
D01 includes local/managed/self-hosted deployment and ClusterAssets licensing authority design; commercial release gated on license enforcement and privacy tests. Git/code incremental intelligence, desktop, document export, optional AI context, team and enterprise remain future phases. Pricing and technical implementation decisions deferred. Current P04b unchanged.

## Approved workflow expansion — W01–W05
Complete P10–P14 first; then W01 history/Pickaxe and removal review, W02 guided Wolf Fence and supervised isolated Git Bisect, W03 assisted characterization and existing property-test runners, W04 existing profilers and offline estimation, W05 evidence-backed boundary/type checks; then P15–P20 release gates. Split each into bounded increments. Commercial D01+ retains persistent Mikado, managed delta minimization, revision-aware Git/code index, cross-repo governance and deep analysis. No mandatory paid service for free workflows.

## Commercial parity gate
D01 must inventory every released free extension capability and map equivalent Desktop + Server workflows, including workstation bootstrap, readiness, debugging, testing, Git investigation, graph/navigation, metrics, security and utilities. D02+ add server-driven instructions, persistent Git/code intelligence, AI-assisted planning/implementation/verification and advanced governance. Commercial release requires functional parity plus advanced acceptance; do not start commercial coding during G1.

## Approved architecture audit reconciliation
D02–D07 retain revision-aware blast radius, persistent ADR and Implementation Briefs, deterministic CI governance and commercial CLI/MCP adapters over shared contracts. No new standalone paid plugins or extension AST engine. P12 remains basic diagrams; performance baseline and aggregate scan budget review belong to P13/release gates. No new dependencies or commercial coding approved.

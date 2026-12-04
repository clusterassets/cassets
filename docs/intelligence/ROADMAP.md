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

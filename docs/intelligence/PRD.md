# CodeSight product requirements
Status: approved product direction; detailed acceptance baseline proposed.
G0: deterministic software understanding, search, measurement and governance without AI. G1: design and audit. G2: evidence-backed reuse/gap inventory.
Users: developers, reviewers, architects and maintainers. Local VS Code first; CLI/CI next; enterprise optional later.
## Requirements
R01 Inventory every workspace root, file, language, manifest, entry point and exclusion; report unsupported and failed analysis.
R02 Resolve imports, exports, symbols, callers/callees, inheritance and references using language semantics; preserve unresolved dynamic edges.
R03 Discover framework routes, middleware, data access, schemas, events, configuration and deployment where supported.
R04 Provide C4 context/container/component/code, file/module dependencies, UML, call/control/data flow, sequence, activity, ER, event, state, deployment, security and change-impact views. Every node/edge links to evidence; drill down and back; distinguish inferred from observed.
R05 Identify orphan files, disconnected clusters, unused exports, cycles and duplicates; never equate missing static edges with proof of dead code.
R06 Search names, source, documents, findings and graph relationships; exact, prefix, text, filters, ranking and pagination; open source and graph from results.
R07 Generate living technical blueprint: overview, architecture, system design, modules, API, database, data/execution/event flow, auth, security, dependencies, configuration, deployment, testing, quality, disconnected code, change impact, developer guide and drift.
R08 Measure complexity, maintainability, coupling, cohesion, duplication, security, reliability, performance indicators, dependencies, type safety, testing, API/database/concurrency/operational hygiene. Report scope, method, raw evidence and unknowns.
R09 Compare snapshots and declared architecture rules; block critical violations independently of aggregate score.
R10 Export offline interactive HTML, Markdown, SVG and machine-readable graph/findings; evaluate SARIF and other formats.
R11 Incremental, cancellable, bounded local analysis; no source upload, inference service or required server.
R12 Preserve existing Workspace Doctor, project understanding, run/test/debug and change impact.
## Non-goals
No automatic deletion, invented PRDs/business intent, autonomous code changes, universal language accuracy claims or mandatory cloud infrastructure. No new dependency without approval. Generated documents never overwrite declared intent.

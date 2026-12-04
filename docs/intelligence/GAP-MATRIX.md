# Requirement gap matrix — preliminary
Pinned baseline 774c5b2d62a1017d2d92224465f98793c4eca9e6. PARTIAL means evidence of some implementation; UNKNOWN means not established. No runtime PASS.
| Requirement | Status | Evidence / next action |
|---|---|---|
| R01 inventory | PARTIAL | architecture-explorer.js:10-44; explicit full inventory/exclusion/error records needed |
| R02 semantics | PARTIAL | architecture-core.js:48-105; file references only; symbol/call adapter needed |
| R03 framework/data | PARTIAL | architecture-analyzers.js:36-47; SQL/Terraform patterns only; audit framework detectors |
| R04 diagrams | PARTIAL | architecture-explorer.js:46-120; view-core.js:4-37; preserve clickable file graph; expand semantic views |
| R05 disconnected | UNKNOWN | workspace-graph-core.js:62-87 topological order; inspect reachability elsewhere |
| R06 search | PARTIAL | architecture-explorer.js:103-120 filename filtering; structured/text/graph search not established |
| R07 documents | UNKNOWN | inspect templates and generation paths |
| R08 metrics | PARTIAL | workspace-doctor.js:48-100 diagnostics; quality/security score evidence not established |
| R09 governance | UNKNOWN | policy.js:1-45; inspect actual rule and change-impact paths |
| R10 export | PARTIAL | architecture-explorer.js:46-56 Mermaid; offline portal not established |
| R11 incremental | PARTIAL | architecture-explorer.js:10-44 bounded scan; persistence/cancellation not established |
| R12 preservation | PARTIAL | project-understanding.js and extension.js existing integration; regression execution unverified |
All P03-P21 remain planned; P03-P08 have reuse candidates, P09-P21 require further audit. No missing classification for uninspected modules.

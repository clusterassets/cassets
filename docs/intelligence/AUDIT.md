# Source audit — session 002
Baseline: 774c5b2d62a1017d2d92224465f98793c4eca9e6. PR #41 merged. Recursive tree returned non-truncated. Scope: focused source audit, not exhaustive repository certification. Local clone unavailable per prior session; no tests executed this session.
## Evidence (paths relative to pinned commit)
- src/modules/architecture-analyzers.js:3-41,49-74: regex extractors for JS/TS, Python, Go, Rust, JVM, .NET, C/C++, SQL and Terraform; no semantic symbol resolution. Comments/strings can produce false positives.
- src/modules/architecture-core.js:9-46,48-105: alias resolution, file IDs, local edges, external/unresolved records, coverage and truncation. Files analyzed twice. Default edge cap 4000. Coverage counts types, not semantic completeness. No function graph in this module.
- src/modules/architecture-explorer.js:10-44: trusted scan, exclusions, max 1000 candidates, max 1 MiB per file, bounded discovery, containment. Skips aggregate errors and oversize files; unsupported inventory absent from projection. 46-56 Mermaid first 120 nodes; 62-120 interactive SVG and filename filter.
- src/modules/architecture-view-core.js:4-37: bounded neighborhood (4 hops, 300 nodes maximum), incoming/outgoing details. Reuse projection.
- src/modules/architecture-navigation.js:8-28: canonical relative IDs, known-source check, line clamp and realpath containment; non-file URI fails closed. Preserve.
- src/modules/workspace-graph-core.js:27-87: package dependency graph/topological order. Reuse as input, not duplicate.
- src/modules/intelligence-core.js:31-104 and intelligence.js:18-151: tool/runtime/environment discovery; preserve.
- src/modules/project-understanding.js:38-276: existing project UI, trust gates and doctor integration. workspace-doctor.js:48-100 diagnostics; policy.js:1-45 existing policy.
- src/extension.js:35-49,165-167,526-535,737-757: inspection, trust, commands/watchers. Further integration review required.
- package.json:84-101: existing validation, unit/integration, packaging commands; only three declared dev dependencies, no runtime parser dependency declared in inspected section.
- test/unit/architecture-core.test.js:6-56 and architecture-multiroot.test.js:9-48: existing reference, alias, truncation and containment fixtures. CI .github/workflows/ci.yml:53-120 invokes validation, unit and integration.
## Findings
Reuse graph, adapters, projection, navigation, project UI and tests. Current graph is provisional file-reference evidence, not semantic authority. Do not remove limits; improve completeness via bounded batches and explicit inventory. No persistent index or full-text engine established by inspected core. Do not infer absence elsewhere without remaining inspection.
## Remaining audit
Inspect all remaining source/test files, existing docs and release/security workflows; record full inventory and exact integration call sites. Baseline execution UNVERIFIED. Public web access failed; connector reads succeeded. No dependency selection or coding authorized.

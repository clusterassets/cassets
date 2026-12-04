# P04b — Semantic adapter decision (PROPOSED)
Baseline 76d035e60830409abb55b91d455ce0d7da6a27e4. No dependency or architecture change approved by this document alone.
## Evidence
package.json declares only three dev dependencies; no runtime parser. architecture-core.js discover uses analyzeFile and heuristic path resolution; projectIntelligence marks edges candidate and semantic completeness unknown. architecture-analyzers.js uses regex. P04a inventory is bounded, not exhaustive.
## Options
- TypeScript Compiler API: JS/TS AST, Program, TypeChecker, symbol/declaration and call signature resolution. Apache-2.0; candidate official reference https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API . Pure JS distribution; actual version, license, VSIX size and runtime compatibility must be verified before adoption.
- Tree-sitter: multi-language syntax, not cross-file semantic binding by itself; native/WASM and grammar packaging costs. https://tree-sitter.github.io/tree-sitter/
- VS Code LSP/provider commands: reuse installed providers where available, but coverage, version, cancellation and determinism vary; no required provider dependency or activation of untrusted extensions. https://code.visualstudio.com/api/references/commands
- SCIP: interchange/index format, requires language indexers; not a parser. https://github.com/sourcegraph/scip
- Regex: retain as candidate-only fallback, never promote to semantic proof.
External documentation links are reference pointers, not independently fetched in this session. Package sizes, benchmarks and exact versions UNVERIFIED.
## Recommendation
Approve evaluation of one pinned TypeScript runtime dependency, no native addons or network service. Do not load workspace-installed compiler/plugins or execute project code. Lazy load extension-owned compiler only for trusted explicit analysis. Custom in-memory compiler host restricted to admitted files and approved compiler-owned libraries; no arbitrary filesystem reads, package installs, config plugins, subprocesses or network. Unsupported module resolution is explicit. Keep legacy graph and navigation until verified cutover. One canonical projection, no parallel persisted authority.
## Increment gates
P04b1: verify package metadata/license/advisories, select exact version compatible with extension host, lockfile and VSIX package inclusion, measure baseline/delta; stop if dependency approval absent.
P05a: bounded worker-backed JS/TS symbol extraction from admitted files, declarations and source spans; deterministic IDs scoped by workspace/file/declaration identity; overloads and aliases explicit. No UI rewrite.
P05b: resolve direct call targets and references through checker; distinguish declaration target from runtime dispatch; dynamic/ambiguous/external/unresolved explicit. No claim of runtime call completeness.
P05c: integrate into canonical projection and existing Explorer, source navigation, fallback and coverage. No new storage.
## Acceptance
Positive fixtures: local/imported functions, aliases, class methods, overloads, nested scopes, JS and TS. Negative: comments/strings, missing imports, dynamic calls, shadowing, malformed code, root escape, malicious config, unsupported language, cancellation and budget exhaustion. Repeat scan deterministic; no workspace execution or network. Measure cold/warm wall time, peak worker memory, package size, cancellation latency on fixed fixtures; budgets proposed only after baseline, owner approval before release. Existing validate/unit/integration and packaging must pass. Worker termination and bounded output required; no timeout claim for synchronous main-thread compiler calls.
## Approval
Owner must explicitly approve adding TypeScript as the sole runtime dependency and the bounded worker approach before implementation. No package installed, code changed or tests executed in this decision session.

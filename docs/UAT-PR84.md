# PR84 readiness consistency

G0 deterministic engineering intelligence; G1 beginner-first unified board; G2 truthful readiness and safe probes.

- Verified PR83 merged at e9724c6.
- Probe cwd moved to home; Windows npm probe disables implicit current-directory executable search. PATH remains trusted host configuration; not a complete executable provenance guarantee.
- Unsupported declared package manager is explicitly unverified. Doctor reports failed probes as warnings, not confirmed missing tools. Onboarding does not recommend unknown manager commands or classify standalone root as monorepo; unchecked readiness is false.
- Regression fixtures added; CI and real Windows UAT UNVERIFIED.
- Remaining: audit all rendered messages, npm task execution path, command provenance and timeout descendants. No board implementation in this increment. No new dependencies. UAT FAIL. Next: finish readiness gates and integrate first unified board slice.

## CI correction
Observed Node 20/22 and Extension CI failure: legacy Doctor test expected two errors, actual one. Reconciled assertions to one confirmed mismatch error and one unverified prerequisite warning, retaining both IDs and exact diagnostic count. New CI pending.

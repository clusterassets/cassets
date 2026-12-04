# Session 023
G0 deterministic software intelligence; G1 standalone extension; G2 UAT correction before P13.

Owner screenshots: VSIX installed, 145ms activation, missing icon, zero graph, status 71 vs popup 63, missing npm setup guidance.

Commits: b4c1f33 sidebar; 45bbfdd status; 38e0fe3 Windows prefix; 66debf9 shared npm absence helper and trust guard; 2bd7bc6 manifest; 730eaff icon; a919899 empty graph guidance.

PASS: repository writes. UNVERIFIED: CI, Windows root cause, icon visibility, runtime tests. npm directory absence is a heuristic, not dependency integrity proof. Numerical status removed rather than implementing full shared snapshot. Guided onboarding and branding remain incomplete. No new dependency or automatic install.

Next: verify CI, install fresh VSIX, check sidebar and scan inventory on Windows, reconcile remaining UAT defects before P13.

# Session 025 — UAT blocker

G0 deterministic software intelligence; G1 standalone extension; G2 consolidated P00–P13 UAT.

User screenshot: CodeSight 0.7.0 active in 228ms; VS Code rejects activity container id with periods. Status bar present, view moved into Explorer; Project Intelligence reported not opening. Installed artifact commit unknown (first VSIX selected).

15c71d4 fixes container id and views mapping, preserves view id. d4eb5b4 validates id, icon and mapping. 79c2f51 adds native focus command registration assertion. dd662aa adds manifest regression test. Project Intelligence now shows progress and a safe error notification. Repository writes PASS; CI and fresh installed UAT UNVERIFIED. Command failure root cause remains unknown. No dependency changes. No P14 or release tag.

Next: merge after checks, download exact fresh VSIX, reload, verify sidebar and both overview/intelligence commands, then consolidated UAT.

Follow-up: 9a181bd scan progress/error feedback, message handler failure notification, restore collapsed details and avoid edge-click pan; a3fefa5/aaa525c overview loading/error fallback. Graph script syntax assertion added. These are source-audit corrections, not proof of installed rendering. No new dependencies. Remaining: fresh CI, exact VSIX, Windows graph discovery and interaction UAT; no P14.

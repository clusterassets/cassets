# PR83 prerequisite recovery

G0 deterministic engineering intelligence. G1 beginner-first unified board. G2 accurate prerequisite evidence before board integration.

- Verified PR81 and PR82 merged.
- Added fixed Windows npm.cmd version probe using cmd.exe /d /c; no project arguments interpolated. Other probes retain shell:false.
- Bounded retained stdout/stderr to 4096 characters each; distinguished timeout and unverified results; restricted package manager probes to known names.
- Updated extension warning/status/title wording. Other consumers and unsupported manager handling require review.
- Added executable success, failure and npm host regression tests. Execution UNVERIFIED.

Risks: Windows command lookup still depends on host PATH/current directory; npm script execution uses a separate path and is not fixed here. Timeout does not guarantee descendant termination. No new dependencies. No board changes. UAT FAIL until real workspace verification. Next: harden command resolution and reconcile all diagnostic consumers, then board vertical slice.

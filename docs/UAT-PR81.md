# CodeSight UAT candidate — PR81

G0: deterministic software understanding and governance without mandatory AI.
G1: standalone VS Code extension.
G2: verify consolidated P00–P13 and A01–A09 candidate on Windows before P14.

## Preconditions
- Merge only after CI succeeds; use VSIX from successful workflow for exact merged revision.
- Record commit, VSIX SHA256, VS Code version, OS, workspace and installed extension version.
- Test CAssets and VAMSHA separately, with existing dependencies and language providers; no automatic installation.
- Record PASS / FAIL / UNVERIFIED per check with screenshot or log.

## Acceptance
| ID | Check | Expected |
|---|---|---|
| U01 | Fresh VSIX install and reload | Activity bar and commands available |
| U02 | Overview and Doctor | Consistent readiness, actionable evidence |
| U03 | Windows npm and scripts | Correct detection and approved execution |
| U04 | Multi-root and untrusted workspace | Correct root; restricted operations blocked |
| U05 | Project architecture without focused file | Connected graph and explicit isolated inventory |
| U06 | Component drill-down | Correct file and source navigation |
| U07 | File graph and filters | Known imports and unresolved references distinguished |
| U08 | Entry and integration evidence | Declared evidence, no runtime claims |
| U09 | Native symbol search and relationships | Correct direction, overloads and navigation |
| U10 | Project call discovery | Incoming/outgoing, bounded 24 requests, unknown coverage |
| U11 | Cancellation and stale evidence | Late results discarded, stale navigation rejected |
| U12 | Recursive calls and filters | Visible loops, independent filters |
| U13 | Infrastructure inventory | Dockerfile, Compose, Terraform, Kubernetes candidate; open source |
| U14 | Metrics | Fan-in/out and cycles match fixture; no dead-code claims |
| U15 | UX | Keyboard, zoom, pan, themes, feedback |
| U16 | Performance | Record scan time, bytes, peak memory and provider latency |
| U17 | Security | No source escape, unintended writes or automatic network operations |
| U18 | Packaging | Successful VSIX artifact and exact revision recorded |

All checks initially UNVERIFIED. Inventory is not deployment topology; A03–A05 and A07–A08 remain partial. UAT may proceed as candidate testing, not final release acceptance. P14 remains gated.

## Session log
- PR80 merge previously verified; cancelled macOS run noted.
- Added bounded infrastructure configuration inventory and source navigation.
- Added unit regression fixtures; execution pending CI.
- No dependencies added. No runtime deployment claims.
- Next: verify CI, install exact VSIX, collect UAT evidence and correct blockers.

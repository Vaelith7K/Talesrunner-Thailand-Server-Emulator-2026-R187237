# Client Profile RX/TX Mapping Isolation

Date: 2026-12-28
Baseline: c859cffc237f25dbc3d1803f32dc08d8ac069c75

Agent outer and Room inner maps are materialized as separate files for each Client profile and direction. Agent resolvers will consume the selected Client's own RX or TX files; Room will also load direction-specific files. No profile fallback is allowed.

Each Client directory contains four Agent files (broad RX/TX and approved RX/TX) and two Room files (RX/TX). RX and TX are independent. A present mapping does not establish handler, payload, ACK, DB or Live Client readiness.

| Client | Agent broad RX | Agent broad TX | Approved RX | Approved TX | Room RX | Room TX |
|---|---:|---:|---:|---:|---:|---:|
| R187237 | 635 | 636 | 10 | 14 | 260 | 260 |
| R188607 | 725 | 725 | 1 | 1 | 260 | 260 |

Older comments/tests quoted 633/708/711. Baseline tables contain 738 R187237 Agent rows (634 non-identity) and 743 R188607 rows (725 non-identity). R187237 broad maps additionally include the separate approval lists, producing RX/TX counts 635/636. R188607's one approved Farm Craft pair is already part of its broad files.

Future Client pre-patch work adds an Agent table and Room translator source tuple to tools/gen_client_opcode_maps.js, then runs the exporter. Wildcard project content rules copy all new profile map files. Unknown and unproven entries remain absent instead of borrowing numbers from older Client profiles.

Build, deployed startup map-count verification and Live Client testing remain required after this source/data milestone.


## Runtime wiring completion

At commit 5bece29885bccfb70a4eeff643270139f678434b, Agent RX/TX resolvers were rewired to ClientOpcodeMappingCatalog and Agent startup reads selected-profile counts from loaded files. At commit 7fad6e5a69298ac9dce9062085e5cfb8d57197fa, RoomServer boot validation and Room RX/TX map loading were wired, with wildcard packaging on both projects. The old no-profile resolver overloads fail explicitly. The selected Client profile is now the only runtime key; neither Agent nor Room uses the old hard-coded profile selector.

R188607 retains startup-enforced full RX/TX/Broad mode. R187237 and future profiles use their selected independent files and configured gates. Exact source parity passed for all 12 files across both profiles. The committed JS acceptance compares Room files with their profile dictionaries and validates both build wildcard declarations. Build, deployed runtime and Live Client remain pending.

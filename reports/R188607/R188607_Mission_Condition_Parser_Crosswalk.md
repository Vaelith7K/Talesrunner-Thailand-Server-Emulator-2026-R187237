# R188607 Mission Condition Parser Crosswalk

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Branch: `work/r187237-room-inner-opcode-compat`

## Scope

Static disassembly follow-up to the Mission descriptor condition-reference chain documented in `R188607_Collection_Helper_Server_Dispatch_Gap_Audit.md`. This increment identifies the embedded Condition Group and Condition Group List loaders/parsers and records their observed index destinations. It does not assign business meanings to unnamed fields and does not change production code.

## Embedded resources and loader callsites

The executable contains these exact resource paths:

- `script/mission/EssenMissionConditionGroup.txt`
- `script/mission/EssenMissionConditionGroupList.txt`
- `script/mission/EssenMissionConditionGroupDesc.txt`

The two loader blocks for the first two resources are adjacent in the mission configuration loader:

| Resource | Loader block | Parser |
|---|---:|---:|
| `EssenMissionConditionGroup.txt` | `0x141722eb0` | `0x14171da90` |
| `EssenMissionConditionGroupList.txt` | `0x141722fc7` | `0x14171e8e0` |

Both loader blocks obtain their parser context from the parent object's `[rdi+0x08]` field. The third resource, `EssenMissionConditionGroupDesc.txt`, has a separate loader/parser path at `0x1401a2060`; it is not treated as interchangeable with either Group or GroupList.

## Condition Group parser

Parser `0x14171da90` builds a parsed row record and calls `0x141721760` to insert it into ordered indexes.

The insertion helper proves the following destinations and key sources:

- An ordered tree rooted at `context+0x20`, keyed by the record DWORD at `record+0x00`.
- A second ordered tree rooted at `context+0x10`, keyed by the record DWORD at `record+0x04`.
- The associated payload is allocated as a `0x50`-byte object; the parsed record is copied into that payload.

The parser's record construction includes multiple DWORD fields and a string-derived flag. Their column labels and domain meanings are not established by this binary-only pass. No field is labelled as a reward ID, mission ID, condition type, or unlock threshold.

## Condition Group List parser

Parser `0x14171e8e0` calls `0x141721af0` with the destination tree at `context+0x30`.

The insertion helper:

- Uses the first DWORD of the parsed key structure as the ordered-tree key.
- Allocates a `0xa0`-byte associated payload.
- Copies the remaining parsed structure into the payload beginning at `+0x28`.

This proves a distinct GroupList index at `context+0x30`. It does not prove that this tree is the second tree used by the Mission descriptor validator.

## Reconciliation with the Mission descriptor validator

Validator `0x1417242e0` was rechecked:

1. It resolves the Mission descriptor through `0x141726d80`.
2. It requires the descriptor vector at `descriptor+0x98` to contain exactly one DWORD.
3. It looks up that DWORD through `0x140cc57c0`. That helper reads the ordered tree at `[context+0x20]` and returns the associated payload at node `+0x28`.
4. It converts the payload's pointer sequence to a DWORD vector through `0x14171cc30`, copying each pointed element's DWORD at `+0x04`.
5. It uses the first converted DWORD in `0x1417218c0`. This helper searches the ordered tree at `[context]` and returns node payload `+0x28`.
6. The returned payload must satisfy DWORD `+0x08 == 1` and DWORD `+0x10 == 1,000,000`.

Important boundary: the Group parser's observed secondary index is at `context+0x10`, and the GroupList parser's observed index is at `context+0x30`. Neither destination is literally the validator's second lookup root `[context]`. The first lookup's `context+0x20` shape matches the Group parser's primary index, but full object-pointer identity between the parser context and validator context has not yet been proven. Therefore the second lookup must remain unnamed until the pointer/subobject relationship is traced.

## Next investigation

Trace the construction and ownership of the context pointer passed to `0x1417242e0`, then prove whether its root `[context]` is a nested/subobject view of the GroupList index, a separate Condition Group index, or another configuration structure. Follow the parser context pointers from the shared loader into the mission descriptor's validation callsite. Only after that identity is proven should the two lookup trees receive semantic labels.

## Verification boundary

- Client executable SHA-256: verified against the Library copy.
- Static disassembly: performed for the listed loader, parser, insertion-helper, and validator addresses.
- Resource file contents: not read in this increment; embedded paths alone do not disclose row data or headers.
- Server source changes: none.
- SQL/DB changes: none.
- Build: not run.
- Runtime/client test: not run.

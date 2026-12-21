# R188607 Emblem Loader — Column-Count and Record-Layout Trace

- Client binary: `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- ImageBase: `0x140000000`
- Scope: static disassembly of the Emblem initialization loaders; read-only Client analysis.
- No server source, opcode manifest, SQL/schema, runtime configuration, or database was changed.

## 1. Initialization-to-loader mapping

Initialization function `0x141043C70` calls the following loaders in order:

1. `0x141043D80` — `script/mission/tblEmblemInfo.txt`
2. `0x1410454B0` — `script/mission/tblEmblemPositionInfo.txt`
3. `0x141045E60` — `script/mission/EssenEmblemMissionInfo.txt`
4. `0x14104A1A0` — CharTitleInfo loader

The path-to-function association is confirmed by the initialization call sequence and the path objects prepared immediately before each call.

## 2. Confirmed fixed row widths

### 2.1 `tblEmblemInfo.txt` — exactly 20 fields

Loader: `0x141043D80`

- The parser builds a sequence of field/token descriptors with a 24-byte stride.
- The computed field count is checked against a minimum of 2 and then compared for exact equality with `0x14` (20).
- Rows whose field count is not exactly 20 take the failure/cleanup path.
- The loader then processes indexed fields through a series of explicit field-index checks, including indices 3 through 19.
- This is a real schema-width check in the loader, not an estimate from sample text.

### 2.2 `EssenEmblemMissionInfo.txt` — exactly 7 fields

Loader: `0x141045E60`

- The parser builds a sequence of field/token descriptors with a 24-byte stride.
- It checks the computed field count is at least 2 and then requires exact equality with 7.
- Rows with any other count take the failure/cleanup path.
- Field indices 3, 4, 5, and 6 are explicitly retrieved and passed through the same indirect scalar-conversion call slot at `0x141C67320`; the returned 32-bit values are stored into the row's temporary record.
- This establishes four scalar-valued positions, but the semantic names and types of all seven columns remain unproven.

## 3. EmblemInfo record layout evidence

The copy routine at `0x1410453C0`, called when a parsed EmblemInfo record is inserted into the manager-owned collection, copies the following destination offsets from a source record:

- `+0x00`: DWORD
- `+0x08`: string-like object
- `+0x28`: BYTE
- `+0x2C`, `+0x30`, `+0x34`: DWORDs
- `+0x38`: BYTE
- `+0x3C`, `+0x40`, `+0x44`, `+0x48`: DWORDs
- `+0x4C`: WORD
- `+0x4E`: BYTE
- `+0x50`: string-like object
- `+0x70`: string-like object
- `+0x90`, `+0x94`: DWORDs

This gives a concrete minimum object extent of `0x98` bytes for the copied record layout. It does **not** yet establish which text column populates each destination offset; that crosswalk still needs to be recovered from the stack-temporary assignments preceding the insertion call.

The manager insertion path is visible around `0x141045181..0x1410451A8`: it calls `0x14104BC30` with the manager-side collection and parsed record, then copies the resulting record using `0x1410453C0`.

## 4. What remains unresolved

- `tblEmblemPositionInfo.txt` loader `0x1410454B0`: it splits rows on commas, requires at least 5 tokens (token descriptors are 32-byte apart), and converts the first five tokens through the same indirect scalar-conversion slot at `0x141C67320`. The five 32-bit results are assembled into a 20-byte row record. The row is inserted/located in a key-ordered tree using the first DWORD as the search key. The disassembly checks a minimum of five tokens, not an exact five-token width; any additional tokens are not shown being consumed by this five-field record path.
- Semantic names for the 20 EmblemInfo fields and 7 Essen mission fields.
- Exact column-to-record-offset crosswalk for EmblemInfo.
- Essen mission row insertion/storage layout and its link to mission challenge/acquisition state.
- CharTitleInfo relationship to Emblem/title ownership.
- Server protocol handler and persistence mapping for the Emblem request/ACK names. The ASCII packet-name strings alone are not treated as proof of handler registration.

## 5. Verification boundary

- Binary SHA-256 was revalidated against the previously recorded Client hash.
- Static disassembly used GNU objdump on the exact binary above.
- No runtime instrumentation or live Client test was performed.
- No production server code, opcode mapping, SQL/schema, DB, or runtime configuration was changed.
- This is a structural/schema discovery milestone, not proof of end-to-end Emblem support.


## 6. Deeper parser details recovered (second pass)

### 6.1 EmblemInfo token-to-temporary-field evidence

The 20-field validation is based on a 24-byte token descriptor stride. In the indexed extraction path, the loader explicitly routes these token indices through the indirect converter at `0x141C67320`:

- index 3 -> DWORD temporary at stack `[rsp+0xC0]`
- index 6 -> WORD temporary at `[rsp+0x10C]`
- index 7 -> DWORD temporary at `[rsp+0xEC]`
- index 8 -> DWORD temporary at `[rsp+0xF4]`
- index 9 -> DWORD temporary at `[rsp+0xF0]`
- index 11 -> DWORD temporary at `[rsp+0xFC]`
- index 12 -> DWORD temporary at `[rsp+0x100]`
- index 13 -> DWORD temporary at `[rsp+0x104]`
- index 14 -> DWORD temporary at `[rsp+0x108]`
- index 18 -> DWORD temporary at `[rsp+0x150]`
- index 19 -> DWORD temporary at `[rsp+0x154]`

The loader has separate string-copy / byte-processing paths for other token positions; do not infer their semantic labels from this alone. This list is a confirmed subset of the 20-column conversion crosswalk, not a complete semantic schema.

### 6.2 PositionInfo row and index structure

Loader `0x1410454B0`:

- The parser splits the line on comma (byte `0x2C`).
- Token descriptors are exactly `0x20` bytes apart; the parsed descriptor span is divided by `0x20`.
- It rejects rows with fewer than five tokens.
- It reads token indices 0–4, converts each through `0x141C67320`, and writes five DWORDs at temporary offsets `+0x00,+0x04,+0x08,+0x0C,+0x10`.
- The first DWORD is the search key for a balanced tree. Tree nodes hold the key at node `+0x20`; the inserted node is allocated as `0x40` bytes.
- The five-DWORD row is stored as a 20-byte element in a manager-owned contiguous collection. The loader uses a key-based lookup/insertion path as well as the collection storage path. Do not yet assume duplicate-key replacement semantics; the exact equal-key branch is still being followed.

### 6.3 Essen mission row width re-confirmed

Loader `0x141045E60` calculates token count from 24-byte descriptors and accepts exactly seven. The parser retrieves indices 3, 4, 5, and 6 through `0x141C67320`, storing the converted 32-bit values in four adjacent DWORD temporaries at `[rsp+0x50]`, `[rsp+0x58]`, `[rsp+0x54]`, and `[rsp+0x5C]` (the physical order is not the logical token order; the extraction sites must be read individually). No semantic labels are assigned yet.

## 7. Third-pass: PositionInfo duplicate-key behavior and Essen mission record

### 7.1 PositionInfo duplicate-key behavior (0x1410454B0)

- The five-DWORD PositionInfo row is first appended to the manager-owned contiguous row collection (20-byte element path around 0x1410459B8..0x1410459DF) before the tree lookup/insertion branch.
- The tree search is a lower-bound traversal using the first DWORD as key (node key at +0x20). When the candidate node has the same key, control takes the existing-node path at 0x141045A29..0x141045AA3; it does not allocate a new 0x40-byte node or copy a replacement payload into that node.
- Therefore the evidence supports first-wins tree lookup for duplicate keys, while the row collection append occurs separately and can still retain the later 20-byte row. Do not describe this as replacing the earlier tree entry.
- The equality conclusion is limited to the tree index. The contiguous collection is a distinct storage path and must not be conflated with the tree's one-node-per-key behavior.

### 7.2 EssenEmblemMissionInfo record layout and duplicate handling (0x141045E60)

- Exact seven-token validation is at 0x141046380..0x141046384. The four converted token values are:
  - token index 3 -> DWORD [rsp+0x50]
  - token index 4 -> DWORD [rsp+0x58]
  - token index 5 -> DWORD [rsp+0x54]
  - token index 6 -> DWORD [rsp+0x5C]
- The manager's ordered-tree key is loaded from [rsp+0x50] at 0x14104666F, so token index 3 is the mission-number/key field used by the duplicate check. The duplicate diagnostic call at 0x1410466A7..0x1410466B0 passes that key to the loadEmblemMissionInfoFile_Duplication_MissionNum[%d] format string at VA 0x141ECCC00.
- For a non-duplicate key, the loader allocates a 0x40-byte tree node at 0x14104674D..0x141046752, writes the key at node +0x20, and copies the 24-byte temporary payload from [rsp+0x50..0x67] into node +0x28..+0x3F. The payload consists of the four converted DWORD values followed by the zero-initialized eight-byte tail. Thus the tree node carries the mission key plus the four converted values; the key is also repeated as the first DWORD of the payload.
- The loader then updates a second manager-owned collection through calls around 0x141046795..0x1410467AE (manager +0xE0 path). The collection helper's complete container semantics are not yet named, but the call is reached only on the non-duplicate path.
- If the mission key already exists, the duplicate-log branch jumps to 0x1410467B4, bypassing both the tree-node allocation/insertion and the subsequent manager collection calls. This is stronger than the PositionInfo behavior: duplicate Essen mission keys are rejected from both observed stores.
- Semantic names/types for the remaining three unconverted columns (indices 0–2), and the semantic labels for converted indices 4–6, remain unresolved. Do not infer them from their positions.

### 7.3 Current evidence boundary

- Loader structure now establishes exact row widths (20 / at-least-5 / 7), partial conversion crosswalks, record storage, and two distinct duplicate-key policies.
- It still does not establish the server packet handler, opcode values, database procedures/schema, reward persistence, or complete mission state machine. Static Client loader evidence is not a substitute for server-side protocol/persistence proof.
## 8. Fourth-pass: EmblemInfo complete stored-column crosswalk and duplicate policy

### 8.1 Stored column-to-record crosswalk

The source temporary passed to the manager helper at 0x14104BC30 is based at [rsp+0xC0]. The record copy routine 0x1410453C0 reads that same source layout. Comparing the indexed extraction sites against the copy offsets establishes the following stored-column crosswalk:

| Input token index | Source temporary | Destination record offset | Stored representation |
|---:|---:|---:|---|
| 3 | [rsp+0xC0] | +0x00 | DWORD; also the manager tree key |
| 4 | [rsp+0xC8] | +0x08 | string-like object |
| 5 | [rsp+0xE8] | +0x28 | BYTE; derived from a string comparison path |
| 6 | [rsp+0x10C] | +0x4C | WORD |
| 7 | [rsp+0xEC] | +0x2C | DWORD |
| 8 | [rsp+0xF4] | +0x34 | DWORD |
| 9 | [rsp+0xF0] | +0x30 | DWORD |
| 10 | [rsp+0xF8] | +0x38 | BYTE; derived from a string comparison path |
| 11 | [rsp+0xFC] | +0x3C | DWORD |
| 12 | [rsp+0x100] | +0x40 | DWORD |
| 13 | [rsp+0x104] | +0x44 | DWORD |
| 14 | [rsp+0x108] | +0x48 | DWORD |
| 15 | [rsp+0x110] | +0x50 | string-like object |
| 16 | [rsp+0x130] | +0x70 | string-like object |
| 17 | [rsp+0x10E] | +0x4E | BYTE |
| 18 | [rsp+0x150] | +0x90 | DWORD, with an additional conditional normalization before copy |
| 19 | [rsp+0x154] | +0x94 | DWORD |

- Input token indices 0–2 are not copied into the 0x98-byte record by 0x1410453C0 and are not part of the indexed stored-field crosswalk established here. Their role remains open.
- For index 5 and index 10, the loader compares the token text against a shared constant via the indirect string-compare slot at 0x141C67570 and stores the Boolean result in the corresponding BYTE field. The constant's semantic meaning is not assigned here.
- Index 17 is converted through a one-byte temporary and copied to record +0x4E. Index 18 is converted to DWORD, then normalized to value 2 when the record's +0x00 key is <= 0x174; otherwise its converted value is retained.
- This is a structural field crosswalk, not a semantic naming of the columns. No labels such as emblem type, category, rarity, or reward are inferred.

### 8.2 EmblemInfo tree key and duplicate policy

- The manager helper 0x14104BC30 receives the manager tree and the source record. It searches using the DWORD at source +0x00 (token index 3).
- On an equal key, the helper returns the existing tree node and marks the result as an existing entry; it does not allocate another node.
- The caller at 0x141045181..0x1410451A8 unconditionally takes the returned node pointer, adds +0x28, and calls 0x1410453C0 to copy the newly parsed record. Therefore a duplicate EmblemInfo key updates/overwrites the existing node payload: **last parsed row wins** for the indexed record.
- For a new key, the helper allocates a 0xC0-byte tree node, stores the key at node +0x20, and reserves the record payload beginning at +0x28. The copy routine writes a record of at least 0x98 bytes into that payload.
- This differs from EssenEmblemMissionInfo duplicate handling (duplicate mission rows are rejected) and PositionInfo tree behavior (equal key reuses the existing tree node without overwriting its tree payload).

### 8.3 Remaining boundaries

- Input-column semantic labels, indices 0–2 roles, the shared string-comparison constant's meaning, and the full downstream consumers remain unresolved.
- No server-side packet mapping, handler, database schema/procedure, reward persistence, or end-to-end mission behavior is proven by this Client loader trace.
## 9. Fifth-pass: Essen mission records are consumed by runtime condition evaluation

### 9.1 Mission-condition lookup (`0x141048510`)

- This helper receives the Emblem manager pointer and a DWORD key. It searches the manager's `+0xE0` ordered tree using that key and, when found, copies the vector stored at the tree payload (`node +0x28`) into a temporary DWORD list.
- It iterates the resulting DWORD identifiers and queries the manager's `+0xD0` ordered tree through helper `0x1410477D0`. For a returned payload, it tests the DWORD at payload `+0x08` against value 1.
- For the matching branch, it obtains another global manager through `0x141722140`, searches its `+0x20` tree using the payload's first DWORD, and checks the resulting node's DWORD at `+0x30` against value 2. The helper combines these lookups into a Boolean return.
- The data flow proves that the Essen `+0xE0` records are not passive configuration: their associated identifier vectors are consumed by a runtime condition-check path. The business meaning of the identifiers and status values (1 and 2) is not yet proven; do not label them as specific item/reward/status types.

### 9.2 Mission processing caller (`0x141055410`)

- Function `0x141055410` traverses a collection of mission-like records and uses a loop counter bounded by `0x0B` (11 iterations).
- For a record whose byte at `+0x50` is clear, it passes the DWORD at record `+0x28` as the key to `0x141048510`.
- When the condition helper returns true, the caller invokes `0x1410519B0` with the current record context and associated parameters. When false, it follows a separate call path with a value sourced from record `+0x6C`.
- This establishes a concrete consumer chain: Essen mission record key/identifier vector -> runtime condition evaluation -> mission processing/update routine. The exact side effects inside `0x1410519B0` are still being traced; this is not yet proof of server persistence or reward grant.

### 9.3 Emblem challenge dialog lookup (`0x14104C3F0`)

- The routine contains the exact diagnostic string `CTREmblemMissionChallenge::showDialog No Info EmblemMissionNum=[%d]` at the missing-information path (`0x14104CD03..0x14104CD0C`).
- It reads the mission number from the dialog/object field `[this+0x7C]`, uses it in a keyed-tree lookup, and branches through helper checks before constructing the dialog content. If the required information path fails, it emits the diagnostic with that mission number.
- This ties the Client's challenge-dialog path to a mission-number keyed lookup, but does not yet identify the server request/ACK that supplies the user-specific challenge state.

### 9.4 Evidence boundary

- We now have a loader-to-consumer connection for Essen mission records and a separate challenge-dialog lookup keyed by mission number.
- Still unresolved: exact semantic labels for all Essen columns, full side effects of `0x1410519B0`, user-specific mission progress acquisition, packet dispatch/serialization, server handlers, DB persistence, and reward grant semantics.
## 10. EmblemInfo +0x3C is fdItemNum: verified against the R188607 resources

The earlier structural crosswalk in §8 can now be semantically named for the field used by Type155:

- `tblEmblemInfo.txt` Emblem row 155 contains `fdNum=155`, `fdItemNum=41013`, and `fdFarmItemNum=41014`.
- The record copy layout in §3 places parser token index 11 at Emblem record offset `+0x3C`.
- The Type155 enumerator at `0x14104B1A2` reads the DWORD at Emblem record `+0x3C`, then uses it as the key into the ItemDescEx descriptor tree at `0x14298A300`.
- The R188607 `tblAvatarItemDescEx.txt` resource contains `41013,76183,76177,false,0,100` and separately `41014,76185,76184,false,0,1`.

This establishes the actual field semantics for the Type155 first-stage lookup: **Emblem `fdItemNum`**, not `fdFarmItemNum`. It also independently validates the earlier live SQL bridge where Emblem 155's `fdItemNum=41013` matches ItemDescEx `fdNum=41013`.

The parser's internal token-index namespace starts at 3 for the first Emblem row value (`fdNum`) and reaches token index 11 for the ninth row value (`fdItemNum`). The origin of the three-index offset is an internal parser detail and is not assigned a business meaning here.

| Emblem resource field | Value for Emblem 155 | Type155 / ItemDescEx behavior |
|---|---:|---|
| `fdNum` | 155 | Emblem tree key |
| `fdItemNum` | 41013 | Read from record `+0x3C`; ItemDescEx lookup key |
| `fdFarmItemNum` | 41014 | Not used by this Type155 lookup; separate ItemDescEx row |

### ItemDescEx resource rows

| `fdNum` | `fdVirtualItemDescNum` | `fdSupplyItemDescNum` | `fdHasExpireTime` | `fdExpireMinute` | `fdCount` |
|---:|---:|---:|---|---:|---:|
| 41013 | 76183 | 76177 | false | 0 | 100 |
| 41014 | 76185 | 76184 | false | 0 | 1 |

The two rows must remain distinct. The second row is associated with `fdFarmItemNum` and is not substituted for the ItemDescEx key used by the Type155 Emblem enumerator.

Source files: Research repository `script/mission/tblEmblemInfo.txt` and `script/clientiteminfo/tblavataritemdescex.txt` (blob IDs in §47 of the Server/Mission crosswalk), plus the uploaded R188607 Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. This is static resource/disassembly evidence; it does not identify the base descriptor type or establish the Type-4 child graph for Emblem 155.


## 11. `_loadItemDescEx` proves which ItemDescEx field becomes the recursive edge

The item-manager initialization passes `script\\ClientItemInfo\\tblAvatarItemDescEx.txt` to `CClientItemList::_loadItemDescEx` (`0x140CC02E0`). The loader parses row fields in order and builds two different relation shapes:

- `fdNum` selects the current base ItemDesc record.
- `fdVirtualItemDescNum` selects a referenced base ItemDesc record. If the current descriptor is Type 4, the referenced pointer is appended to parent `+0xD0` and the parent is added to child `+0xE8`. For non-Type-4, the referenced pointer is stored in parent `+0xB0` (first link) and the parent is added to target `+0xB8`.
- `fdSupplyItemDescNum` is parsed as an integer scalar at `+0x90`; it is not the child pointer inserted into Type-4 `+0xD0`.
- `fdHasExpireTime` is parsed as TRUE/FALSE into byte `+0x8A`.

For Emblem155, the exact row `41013,76183,76177,false,0,100` therefore has distinct virtual-link ID `76183` and supply ID `76177`. This means the Server's `m_packageItemNums` value sourced from `supplyItemDescNum` cannot stand in for the Client's recursive virtual-link graph.

Evidence: uploaded R188607 Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; call chain `0x141908387 -> 0x140CE5200 -> 0x140CC02E0`; relation construction at `0x140CC0E8F–0x140CC0F39`; boolean parse at `0x140CC0F8D–0x140CC0FC2`.

## 12. Type155 initial lookup root and EmblemInfo field identity correction

The EmblemInfo +0x3C member identified in §10 is `fdItemNum`; it is not `fdHiddenRank`. In Client resource row 155, `fdHiddenRank=true` is the boolean stored at +0x38, `fdItemNum=41013` is the DWORD stored at +0x3C, and `fdFarmItemNum=41014` is separate.

The Type155 enumerator reads +0x3C at `0x14104B1A2`, then searches root `0x14298A300` at `0x14104B1A6`. This is the Base ItemDesc tree at CClientItemList manager `0x14298A2E0` member +0x20 (accessor `0x140031CD0`), not an ItemDescEx tree. It resolves the parent Base ItemDesc by Emblem `fdItemNum`; only after this lookup does the enumerator inspect parent descriptor type and optionally follow +0xB0 for Type 3.

ItemDescEx remains a relation builder, not the initial lookup index. Its `fdVirtualItemDescNum` field resolves the related Base ItemDesc descriptor pointer used for +0xB0 or Type-4 +0xD0 edges; `fdSupplyItemDescNum` is a separate scalar at +0x90. See recursive trace §§123–124 and Server/Mission crosswalk §§50–51 for the full correction and diagnostic.

This supersedes any remaining description in this loader report that says the Type155 enumerator searches the ItemDescEx tree at 0x14298A300. The resource/parser identity in §10 and relation-field mapping in §11 remain valid.

Evidence: uploaded Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; enumerator 0x14104B1A2–0x14104B210; Base ItemDesc manager accessor 0x140031CD0; Research resource blob `a4a0a507f4f5c273006143832a92ee942dcaed91`. Static disassembly/resource inspection only; no production code, SQL, build or live test.

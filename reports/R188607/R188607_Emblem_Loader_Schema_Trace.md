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
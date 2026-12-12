# Task 14.8-D — Equipment Slot Corruption (a Costume value reaching an Avatar slot): trace, fix, regression and retest packet

> **Historical report — superseded for current SaveCharSetting wire analysis.** The SaveCharSetting tail-offset interpretation, parser-guard conclusions, old binary/build status, and retest steps in this November 2026 report are not the current R187237 wire contract. The uploaded Client binary and 13 retained raw frames were re-audited in [Task14.8f](evidence/Task14_8f_R187237_SaveCharSetting_client_disassembly.md) and [Task14.8g](evidence/Task14_8g_SaveCharSetting_flags_and_persistence_audit_20261212.md). The corrected contract is `mode + three change flags`, then `Real Map -> Costume Map -> Diff Vector`; the old `[mode][skipped][3 bools]` interpretation is invalid. Current source correction is commit `7c206ff8ebd753949ce8b1a30fc5c9fbad8d06b7`. Do not use the old build timestamps or guard-retest instructions as current acceptance status.


**Level 4 — built, not booted, and therefore NOT Live Client Verified.** The Owner's answer to the Task 14.8
checkpoint was `BUG` with a follow-up directive (`# TASK 14.8-C FOLLOW-UP — EQUIPMENT SLOT CORRUPTION`). This
document answers that directive. Nothing here is claimed as verified on the Client: no Client was started, no
socket was opened, no packet was sent, no login was performed, and the database was never connected to. Every
SQL statement quoted below was read as text out of the starter dump, and every byte-level claim comes from the
Owner's own retained logs and captures under `bin/Logs/Agent`.

Scope kept exactly as instructed: Inventory / Item / Equipment / Avatar. **Shop was not started.** No other
system was opened. The Private Room loop is recorded as fixed per the Owner's own Client test and was not
reopened; the Item Cube is recorded as Owner-accepted and closed inside 14.8; the Tales-Book Background stays
deferred and was not investigated.

| Input (as read) | SHA-256 | Role in this document |
|---|---|---|
| [AgentServer/AgentServer.Packet/MyRoomHandle.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs) | `14cdd95ca7646239c9cd16fff8eb5702ba3859bd7dc57c1c52e4af622ddcdc90` | the one production file changed — the worktree copy, guard included |
| [reports/Task14/evidence/Task14_8d_savecharsetting_boots_measured.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8d_savecharsetting_boots_measured.tsv) | `04a843415735f4c7034b6e95fcb984e132f25b73bb08fd5d803bee9ea725b092` | 14 Owner boots, 196 logged SaveCharSetting saves, read as text |
| [reports/Task14/evidence/Task14_8d_savecharsetting_frames_measured.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8d_savecharsetting_frames_measured.tsv) | `1ada0e801a8a1fd27a642019108f098ecd7b5bb3bfb1506bae3a5e1c2baad246` | 67 captured C->S frames with the tail geometry decoded |
| [database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql) | `aec309aad702dd96b10ceaed490768ac0485d8ca8a4ef8a7d6136e0afde9213a` | the two persistence procedures and both table DDLs, as text only |
| [tools/tests/Task14EquipSlotIntegrity.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14EquipSlotIntegrity.cs) | `ac460be146ca2f50b9b373aa857741b83975fb5e7092be769ce936cf5c942fbc` | the 51-check suite; sections A-E and G read sources, F runs the shipped store types |
| [tools/run_task14_8d_equip_slot_acceptance.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_task14_8d_equip_slot_acceptance.sh) | `57fc8ec15c3c8c503b2dddaf7cbee167e82d739de12a1dcaae6452a014922713` | the four-step runner whose output is quoted throughout |

The starter dump is **not** evidence about the Owner's live database. Section D says which claims are text claims
about shipped SQL and which would need rows.

Classification follows Task 14 §4. **CONFIRMED SOURCE BUG** = shipped source plus a captured frame or a shipped
log line establish it. **CONFIRMED RUNTIME BUG** = the Owner's Client reported it. **UNVERIFIED SUSPICION** = a
shape in the tree that could do it but is not reached, or whose consequence needs a row. Nothing in this
document upgrades a suspicion.

---

## 1. The exact point, and the byte that proves it

The Owner asked for "the exact point where a Costume item is incorrectly associated with an Avatar slot". Two
different things turned out to be true, and they must not be merged.

**1.1 What is proven, and now stopped.** [MyRoomHandle.cs:251](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L251)
`ReadCharSettingPartPairs` reads an int32 count and then walks `(u16 slot, u16 kind)` pairs on a **4-byte
stride**. The block the Owner's client actually sends after that count is a run of **8-byte** records. The
misalignment is not inferred; it is arithmetic on the Owner's own frames:

| measured over the retained capture | value | what it means |
|---|---|---|
| SaveCharSetting C->S frames still holding a body | **67** (5 dump files, 7 connections) | the population, all raw 1299 / inner 11 |
| frames whose body is complete (`hex_bytes_in_row == pkt_len`) | **67 / 67**, max 581 bytes | the capture truncated **none** of them |
| frames whose tail matches `length = 16 + 8*records + 1` | **66 / 66 locatable** | the record width is 8, not 4 |
| `int32 @ tail+9` equals `records @ tail+12` multiplied by 2^24 | **66 / 66** | the count the reader lands on is the *records* field read **three bytes early** (frame 1: 10 becomes 167,772,160) |
| the same int32 treated as a pair count, clamped and walked | **1,706** pairs across 66 frames | every one of them fabricated from record interiors |
| `(character 10, slot 0..14, kind != 0)` at the 8-byte stride | **820 / 820** records | the real records decode cleanly; the 4-byte walk never saw a whole one |
| the int32 at tail+5 (the Avatar-half count) | **0 in 66 / 66** | the half the reader reaches first is the one the client left empty |
| the leading byte of each 8-byte record | only **0x00** and **0x01** | the single Avatar-versus-Costume candidate on this wire — still **not given a meaning** here |

One frame (artifact row 32, 381 bytes, `protocol_dump.tsv.1`, connection `5fc78be1-000001`,
2026-11-18T15:53:17.454Z) carries bytes that do not match that
geometry; it is reported as unlocatable in the artifact and excluded from the 66, not quietly dropped.

What a fabricated pair does is short and bad: `map[slot] = value` at
[MyRoomHandle.cs:287](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L287)
feeds the ownership veto `ItemHandle.checkInvalidItemDescNum`
([ItemHandle.cs:118](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ItemHandle.cs#L118)),
which writes each accepted pair with `AvatarInfo.setItemPart`
([AvatarInfo.cs:169](file:///D:/TRTH_SERVER_20261028-main/AgentServer/TRCommon/AvatarInfo.cs#L169)) into the
store it was handed, and that store is then persisted by one of the two character-setting procedures. So a
number the client never named as a slot receives an item value, and it is written to the database. That is
**CONFIRMED SOURCE BUG**, and section C measures its population: across the 14 Owner boots the shipped server
logged **196** saves, of which **184** handed at least one pair to the Costume half (up to 4 at a time) and **0**
handed any pair to the Avatar half.

**1.2 What the Owner sees and this increment could not localize.** "The Costume slot's item value is routed or
applied to an Avatar slot, overwriting what was worn there" needs a write into `m_realAvatarInfo` carrying a
costume-designated kind. No reachable code in the tree does that. The two stores are read into separate objects
([:120](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L120)
and
[:122](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L122)),
vetoed with their own maps
([:146](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L146)),
and persisted by two procedures that never mention each other's table (A1-A3). The five shapes that could cross
them — `AdvancedAvatarInfo.setItemPart(2, ...)`, its three sibling helpers, `checkWearThisItem`'s `REAL_ONLY`
label, `Account.checkAvatar`, `Account.checkEquipmentItem` — are all recorded in section E with a measured call
count of **zero**, i.e. latent, not live. This increment therefore does **not** claim to have found the Avatar
direction of the Owner's sentence; it names the two missing inputs that would settle it (§8) and asks for them.

**1.3 Not a display-layer answer.** The directive said not to assume the Client is at fault. Neither store was
blamed on the Client, and the fabrication found here is on the server's read path, one line above the database
call.

---

## 2. The twelve investigation areas, answered one by one

| # | Area the directive listed | Where it is | Verdict | Evidence |
|---|---|---|---|---|
| 1 | Equip / unequip request decoding | [MyRoomHandle.cs:1288](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L1288) `Handle_ItemOnOff` | correct — the request is 8 bytes and performs 2 reads; **no slot field exists in it at all** | B6 |
| 2 | RX opcode and logical mapping | wire 118 -> logical 1956 in, 1408 -> wire 716 out | unchanged by this increment; both directions are the wires this client uses | B4, B6 |
| 3 | Field interpretation | item number = int32, on/off = bool, trailing byte = the dispatcher's sequence | correct against the captured bytes | B6 |
| 4 | Item-number resolution | `ShopItemTable.getItemDataFromItemDescNum` and the two `usp_item_*` procedures keyed on the item number alone | correct — identity, not position, is sent to the database | B1 |
| 5 | Slot identification | `itemData.m_iPosition`, read **after** the write | correct — the answer reports the item's own definition slot, never one taken from the request | B1, B5 |
| 6 | Avatar-versus-Costume mapping | the two halves at [:120](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L120) / [:122](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L122), persisted by two procedures | separated in shipped source; the **wire byte that would declare the store per record** is unidentified (§8) | A1-A6, C8 |
| 7 | `MyRoomHandle` and related handlers | `Handle_SaveCharSetting` at [:58](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L58) | **defect found and fixed here** — the part-list walk (§1.1, §3) | C1-C8, F12, F13 |
| 8 | Stored-procedure parameters | 31 parameters each, 30 of them kinds | correct per store, zero cross-store parameters | A1, A2, A5 |
| 9 | Database persistence and retrieval | both procedures plus the load path | **text claims only** — nine asymmetries recorded, and no row was read | A1-A4, D1-D9, G2 |
| 10 | TX serialization | `ITEM_ONOFF_ACK` field order | matches the captured 19-byte answer byte for byte | B4, B5 |
| 11 | Response slot / item association | [:2118](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2118) and [:2122](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2122) | correct, and the only two send sites are inside the success block | B2 |
| 12 | State refresh after the change | the client's own load procedure and the server's load join | **cannot be settled from source** — the read path deletes and repoints | D8, D9, F9 |

Areas 1-6, 8, 10 and 11 came back clean. Area 7 is the defect this increment removed. Areas 9 and 12 are where
the remaining uncertainty lives, and both need the Owner's database rows or session, not more reading.

---

## 3. The fix, its limits, and each prohibition checked

The whole production change is six lines replacing six lines, in one method, in one file. It **removes a clamp
and refuses instead**:

```csharp
int count = reader.ReadLEInt32();
int maxPairs = reader.Remaining / 4;
if (count < 0 || count > maxPairs)
{
    Log.Warning("SaveCharSetting part-list layout not understood declared={0} bytesLeft={1} capacity={2} body=not-logged",
        count, reader.Remaining, maxPairs);
    return;
}
```

Previously `count > maxPairs` set `count = maxPairs` and the loop walked anyway — which is exactly the behaviour
that cut across record boundaries, because "too many pairs claimed" was treated as "the client over-claimed, read
what fits". The measurement in §1.1 shows the truth: the number is never a pair count at all, so no value of it
can be salvaged by clamping.

What the guard changes on the Owner's own frames: **66 of 66** locatable tails are refused — the thirteen from the
newest session among them (C4, F12) — both pair maps stay empty,
`checkInvalidItemDescNum` is fed nothing, and nothing fabricated reaches either store. Replaying the
same bytes through the pre-increment reader reproduces the damage: **13 pairs accepted, 13 naming a slot whose
kind the frame's own records do not carry** (F13).

What the guard does **not** do, stated plainly: the save still proceeds. The kinds the fixed-offset half-reads
produced are still persisted; only the part-list that cannot be understood is dropped, and it is dropped loudly.
`return` here means "this optional list contributes nothing", not "the request is discarded" — see the
prohibition check below.

| The directive's rule | How this change complies |
|---|---|
| Correct the underlying slot/item association | The association stopped being invented: no slot is written from bytes the frame does not present as a pair |
| Avatar and Costume must remain independent | A1-A6 prove the two stores are read, vetoed and persisted apart; A3 shows neither procedure mentions the other's table |
| Existing equipped Avatar items preserved | F3 and F5: an equip changed 1 slot in its own store and 0 in the other; the other fourteen kept their values in both |
| DB persistence must match the intended slot | asserted only as the parameters handed to the shipped procedures (G2). No row was read or written; the row-level claim belongs to §8 |
| Response serialization must match the slot | B1/B5: the answer's position is `itemData.m_iPosition`, read back from the item's own definition |
| Do not fake successful equipment operations | nothing was added to any answer; B2 confirms the only send sites are inside the success block, and 14.8-C's silence-on-refusal is intact |
| Do not silently discard failed operations | the refusal is a `Log.Warning` carrying three numbers that already prove or disprove the layout claim (declared, bytes left, capacity) — DG4 |
| Do not weaken item ownership validation | `checkInvalidItemDescNum` is untouched and still runs on both halves; the guard gives it fewer lies to validate |
| Do not invent packet fields, opcodes, schema | the record width was **measured** from the Owner's frames (C5, C6, C7), not assumed; the leading record byte is explicitly left uninterpreted (C8) |
| If the cause cannot be proven, do not guess | §1.2 and §8 do exactly this for the Avatar direction |

One deliberate omission: the handler still forces both store-change flags to true
([:125](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L125) region), which
is inherited behaviour. G3 records it as unchanged, because which of the four wire bytes declares each store is
**not established by any evidence in this tree**, and guessing it would be the invented field the directive
forbids.

---

## 4. Regression: the Owner's ten cases, run against the shipped store types

`tools/tests/Task14EquipSlotIntegrity.cs` compiles twelve files out of `AgentServer/TRCommon` — the dependency
closure of `AvatarInfo`, `AdvancedAvatarInfo` and `NetCommonFunc`, with the same `-unsafe` switch the shipped
project uses — so section F prints what **production code** returned, not what a model of it returns. Every case
checks item identity and slot identity.

| Case | What was executed | Result |
|---|---|---|
| 1 equip Avatar | wear 2927 at slot 2 of the avatar store | F1 — slot 2 holds 2927, `isWearThisItem` answers for that pair; the costume store keeps its own 202 in the same slot |
| 2 equip Costume while an Avatar item is worn | shipped routing, costume mode on | F2 — the kind lands in costume slot 2 **and only there** |
| 3 Avatar unchanged by that equip | fifteen slots + seven accessories + the effect field | F3 — identical, and the avatar item is still 2927 in slot 2 |
| 4 slot and item identity stay separated | `isWearThisItem` on both stores | F4 — neither store reports wearing the other's item at slot 2 |
| 5 unequip Costume | costume slot 2 cleared | F6 — avatar store still wears 2927 there |
| 6 unequip Avatar | avatar slot 2 cleared | F7 — costume store still wears 2046 there |
| 7 re-equip both | avatar 2927 @2 and 5054 @8; costume 2046 @2 and its own @8 | F8 — two items in one slot of two stores, no overwrite either way |
| 8 reconnect / reload | the fifteen `cos_` columns assigned exactly as `ReadAvatarRow` assigns them | F9 — costume halves fill, the avatar store stays bit-identical. **This does not prove the row** (D8, D9) |
| 9 unrelated slots unchanged | per-slot diff of both stores | F5 — 1 slot changed in its own store, 0 in the other |
| 10 failed operation corrupts nothing | position 126, avatarType 3, slot 99 | F10 — nothing written by any of the three; recorded as **silence, not refusal**, because no store type tells its caller a write was dropped |

Three further cases run the bytes, not the model. F11: positions 106 and 117 fold onto slot 2 **inside** the
store they are written to (the shipped schema agrees — D7), so the last of the three wins there; a within-store
hazard, not a cross-store write, and unchanged here. F12: the guarded walk replayed over all 13 captured tails
against a live `AvatarInfo` accepted **0** pairs, refused **13/13**, and moved no slot in either store. F13: the
same replay with the pre-increment clamp accepted **13** pairs and **13** of them name a slot the frame's own
records do not carry — the fabrication reproduced byte for byte.

The directive's own caution is respected: a handler-only pass is **not** offered as proof of database
persistence. G2 says so inside the suite, and §8 keeps the row-level question open.

Runner output, 2026-11-19 02:01: **51 checks, all green** (`TASK 14.8-D EQUIP SLOT INTEGRITY PASSED (51 checks)`),
plus DG1-DG7 from `tools/check_task14_8d_guard.js`, the evidence re-render claims, and R1-R5 from
`tools/check_deferred_register_shape.js`.

---

## 5. Why this is not something Task 14.8-B or 14.8-C introduced

The directive asked for a comparison against those two commits specifically.

| commit | files it touched on this path | what it did | could it move a kind between stores |
|---|---|---|---|
| `2b60832` (14.8-B) | `MyRoomHandle.cs` (`Handle_ItemOnOff`, `ItemOnOff`), `Account.cs` (removed `ChangedTalesBook`), `CubeHandle.cs`, `ShopHandle.cs`, `BroadTestMappingSet.cs` | stopped swallowing the first 58018 of a session; answered refusals; added the storage-list demand TX 993 -> 2040 | **no** — it never touched `m_realAvatarInfo` / `m_costumeAvatarInfo`, the two setting procedures, or the SaveCharSetting reader |
| `b765a6e` (14.8-C) | `MyRoomHandle.cs` only | removed the invented refusal answer, so a refused equip answers nothing | **no** — same reason; and B2 proves 14.8-D did not reintroduce it |

The misaligned walk is older than both: it is shipped-base behaviour, and it is measurable in the Owner's boots
from **2026-11-13 16:14:11** (the earliest log still retained) onward — 196 saves, 184 of them carrying Costume
pairs, under binaries that predate 14.8-B entirely. What changed is the Owner's *visibility* of it: 14.8-B and
14.8-C made equips answer and stop looping, so sessions now last long enough to save a corrupted costume half.
That is a disclosure, not a regression, and it is stated as such rather than used to close the Owner's report.

---

## 6. The Owner's own boots, as the shipped server logged them

Read as text from `bin/Logs/Agent/Warning/*_Agent.log`. `pairs` is the size of the two `(slot, kind)` maps the
handler hands to the ownership veto, printed by the handler itself, so this is the walk's own output.

| boot log | user | saves | Avatar-half | Costume-half | max Costume pairs | guard lines |
|---|---|---|---|---|---|---|
| 20261113_155312 | sage093 | 21 | 0 | 19 | 3 | 0 |
| 20261115_021520 | sagex092 | 26 | 0 | 23 | 3 | 0 |
| 20261115_083013 | sagex092 | 3 | 0 | 3 | 1 | 0 |
| 20261115_122736 | sagex092 | 11 | 0 | 7 | 3 | 0 |
| 20261116_164623 | sagex092 | 23 | 0 | 23 | 3 | 0 |
| 20261116_172857 | sagex092 | 6 | 0 | 6 | 3 | 0 |
| 20261116_173725 | sagex092 | 5 | 0 | 5 | 3 | 0 |
| 20261116_180101 | sagex092 | 5 | 0 | 5 | 3 | 0 |
| 20261116_222409 | sage093 and sagex092 | 37 | 0 | 35 | 4 | 0 |
| 20261118_041952 | sagex092 | 15 | 0 | 15 | 2 | 0 |
| 20261118_070010 | sagex092 | 9 | 0 | 9 | 2 | 0 |
| 20261118_105636 | sagex092 | 2 | 0 | 2 | 1 | 0 |
| 20261118_112251 | sagex092 | 3 | 0 | 3 | 2 | 0 |
| 20261118_224927 | sagex092 | 30 | 0 | 29 | 2 | 0 |
| **total** | 2 accounts | **196** | **0** | **184** | **4** | **0** |

Window: 2026-11-13 16:14:11.143 to 2026-11-18 23:04:00.381 (Asia/Bangkok). Every boot is classified
`pre_guard`, and `guard_refusal_lines` is 0 in all fourteen — **no binary carrying this guard has been booted
yet**, which is precisely why this increment is Level 4 and not Level 5.

A note kept because it is a rule, not a footnote: those logs rotate and the oldest get deleted. If they are gone,
the artifact above is the surviving record, and the population floor has to be re-pointed **deliberately** — never
loosened to buy a green (C2).

Re-measured tonight from the same dumps, the Owner's newest session (`5fc78be1-000001`, 1,218 frames from
2026-11-18T15:50:21.566Z to 16:08:06.386Z) shows the equip path in two regimes at once. The refused one:
item **58018 — 7 requests, 0 answers**, sequence bytes (in time order) `128, 1, 2, 4, 8, 16, 32`, and the burst stops
there — the same connection then carried on for **986** more frames and, at 16:02, ran the succeeding regime:
items **58027 — 3 requests / 3 answers** and **58029 — 4 requests / 4 answers**, every one `result 0, OnOffType 2,
Position 126, isOn 1`. Those two succeed and report position **126** (`eFuncItemPosition_SKIN`), which is not a wear
slot — further confirmation that the equip ACK is not the route a costume value travels into an avatar slot.

That boot is also a **discriminator, and it identifies the binary the Owner ran at 22:49:27**. Its Error log holds
exactly **7** `item on failed - invalid itemnum!!` lines against those 7 requests, and the capture holds **0** answers
to them. A pre-14.8-B build would have logged **6** of the 7, because `ChangedTalesBook` swallowed the session's first
58018; a 14.8-B build would have answered all 7 with `isOn = 0` and the client would not have stopped — those four
boots sum to 16,301 + 3,998 + 777 + 2,405 = **23,481** refusals, exactly the 23,481 requests the burst artifact decodes.
Only the 22:16 / 22:17 binaries produce "7 logged, 0 answered, session continues". So 14.8-C's own §6 falsifiable
prediction — silence ends the loop, seven refusals instead of six — is **measured, not predicted**, and 14.8-C is at
Level 5 for the loop. None of that touches 14.8-D's level: no binary carrying the *guard* has been booted, which is the
`guard_refusal_lines = 0` in the table above.

`tools/check_equip_burst_reproduction.js` still reports **OK** against the frozen 14.8-C artifact (8 shipped bursts,
11 re-measured, 3 NOTEs that are corpus growth, 0 rotated away).

---

## 7. What the shipped database does with the two stores (read as text, nothing executed)

Nine findings, all from the starter dump, none changed by this increment:

| # | Finding | Why it matters here |
|---|---|---|
| D1 | `tblAvatarCharacterSetting` is keyed per setting row and unique on `(fdUserNum, fdCharacter)`; `UserCostumeCharacterSetting` is keyed on `fdUserNum` **alone** | the two stores are not symmetric: one costume row per account, shared by every character setting that account owns |
| D2 | the Avatar procedure selects by account **and** character; the Costume procedure selects by account alone and never mentions its character argument | which costume row is written does not depend on which setting was saved |
| D3 | the Costume procedure INSERTs when its UPDATE matched nothing, on a table keyed by account | a costume save replaces the shared row; it is never added beside the one another setting reads |
| D4 | the Costume store treats `0` as "keep" in 14 slots; the Avatar store treats `0` as a value to write (0 keep-guards) | an unequip clears an avatar slot and can leave a costume slot holding the item it was meant to drop |
| D5 | the Avatar procedure's `fdACWrist` branch bounds-checks `transExpansion` instead of `transAcWrist` | a shipped copy/paste in the Avatar store: a wrist transform written or withheld on a condition about another slot |
| D6 | `usp_checkMyAvatarSetting` clears an unowned kind only in the setting it walks (14 statements, each scoped); `usp_checkMyCostumeSetting` clears it for the whole account (14, none scoped) | the costume repair acts on the single shared row every setting reads |
| D7 | both check procedures validate an `fdTopBody` kind against `fdPosition` 2, 106 **or** 117 | `NetCommonFunc`'s fold of three positions into slot 2 is the shipped design — contention **inside** a store, never between them |
| D8 | the procedure the Client calls when it loads the avatar **deletes** the setting row it re-derives, deletes the costume row for the current character, and repoints `UserInfoGame` from an unordered `SELECT ... LIMIT 1` | a read path that rewrites both stores, so "reload shows what was saved" cannot be settled from C# |
| D9 | the server's load joins the costume row `on t1.fdCharacter = t2.fdCharacter` and `IFNULL`s every `cos_` column to 0 | if the shared costume row carries a different character than the avatar row read, the fourteen costume columns arrive as zeros while the avatar store keeps its values |

D1-D9 are the most likely explanation for the *shape* of what the Owner sees — a costume state that is one row per
account, being joined on a per-character key and defaulting to zero. They are recorded as what the shipped SQL
says, and explicitly not as a diagnosis of the Owner's rows, which were never read.

---

## 8. Remaining blockers, and the two inputs that would close them

| ID | Blocker | What is needed |
|---|---|---|
| Level 5 | no binary carrying the guard has been booted (`guard_refusal_lines = 0` in 14/14 boots) | the Owner boots `bin/AgentServer.exe` and reproduces once — the guard's live behaviour is currently carried only by F12's replay of the Owner's own frames |
| Level 6 | the Owner's symptom itself | the Owner's Client test. No absence of a reply counts as PASS, and nothing in this document is Live Client Verified |
| DW-033 | the equip path still refuses for want of rows | the Owner's `tblAvatarUser` / `tblAvatarItemDesc` rows before and after **one** Costume equip |
| DW-036 | no authoritative definition of the SaveCharSetting block that follows the two halves | a layout authority — a client-side struct, a reference server, or one frame where the Owner changes exactly one costume and saves |
| DW-032 | 8 of tonight's 11 sweep reds are the Owner's staged, uncommitted `git revert --no-commit 36a7920` (17 files) | the Owner's decision to keep or drop it. It was not reset, checked out, stashed or amended here |
| #201 | dumps rotate by rename and delete the oldest, so rows move between files | already forced this increment's comparators to key on `timestamp / connection / length` with a measured corpus floor, never on a file name |

The Owner's directive said to report the missing evidence rather than guess, and §1.2 plus this table are that
report. Two inputs — the before/after rows and the record-layout authority — would let the Avatar direction be
named in source instead of left as the zero-call-site list in section E.

---

## 9. Latent defects recorded, deliberately not changed

| # | Shape | Measured reach | Why it is not this fix |
|---|---|---|---|
| E1 | `AdvancedAvatarInfo.setItemPart(2, ...)` / `setCostumeItemPart` write `m_realAvatarInfo` whenever `m_bIsUseCostume` is false ([AdvancedAvatarInfo.cs:322](file:///D:/TRTH_SERVER_20261028-main/AgentServer/TRCommon/AdvancedAvatarInfo.cs#L322), [:361](file:///D:/TRTH_SERVER_20261028-main/AgentServer/TRCommon/AdvancedAvatarInfo.cs#L361)) | **0 call sites** outside the defining class | it is literally the Owner's sentence in code, and it is unreachable — so it is a hazard, not the cause |
| E2 | the sibling mode-gated crossings `setAvatarInfo(2, ...)`, `setCostumeAvatarInfo(...)`, `setGameAcc(2, ...)`, `setEFItem(2, ...)` | **0 call sites** outside their own class | no shipped request routes through them |
| E3 | `checkWearThisItem` labels a Costume-half match `REAL_ONLY` ([AdvancedAvatarInfo.cs:566](file:///D:/TRTH_SERVER_20261028-main/AgentServer/TRCommon/AdvancedAvatarInfo.cs#L566)) | **0 call sites** | would answer a wrong store wherever it is read; recorded, excluded as this bug's cause |
| E4 | `Account.checkAvatar` declares `bool result = false` at [Account.cs:889](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring/Account.cs#L889), never assigns it, returns it | live | answers false for every account and every item; shipped, unchanged |
| E5 | `Account.checkEquipmentItem` — the repair that re-derives worn kinds from owned items — runs only inside the `flag`/`flag2` disjunction at [Account.cs:932](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring/Account.cs#L932), and the account is then reassigned from `advancedAvatarInfo3.ShallowCopy()` at [Account.cs:940](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring/Account.cs#L940) | unreachable through E4 | no automatic re-derivation can undo a wrong-slot write, which is why the §3 guard is the only defence standing |

Changing any of these is a separate decision with its own evidence requirement. None was touched.

---

## 10. Instruments added or repaired in this increment

| Tool | Purpose | State |
|---|---|---|
| [tools/check_task14_8d_guard.js](file:///D:/TRTH_SERVER_20261028-main/tools/check_task14_8d_guard.js) | DG1-DG7: the guard must compare against real capacity, must `return`, must not clamp, must name three numbers, must keep the halves apart, and must not become a byte-to-text sink | 7/7 green |
| [tools/gen_task14_8d_evidence.js](file:///D:/TRTH_SERVER_20261028-main/tools/gen_task14_8d_evidence.js) + [tools/check_task14_8d_evidence.js](file:///D:/TRTH_SERVER_20261028-main/tools/check_task14_8d_evidence.js) | re-render both artifacts into a temp directory and compare them **as claims, not bytes** — the capture is a live sink, so a digest would call the Owner's next session tampering | 14/14 boots and 67/67 frames re-render identically |
| [tools/mutate_task14_8d_guard.js](file:///D:/TRTH_SERVER_20261028-main/tools/mutate_task14_8d_guard.js) | three mutations of the reader in a temp tree: clamp restored, guard deleted, warning kept but `return` dropped | each trips exactly the check that names it — `G1 -> DG3`, `G2 -> DG1`, `G3 -> DG2` |
| [tools/check_deferred_register_shape.js](file:///D:/TRTH_SERVER_20261028-main/tools/check_deferred_register_shape.js) | R1-R5 on the Deferred Work Register: one line per row, header-derived cell count, one status token, unique padded IDs, the §2 tally equal to the table, gaps named in prose | 5/5 green; validated against three deliberate damages (literal pipe, spilled row, stale tally) |
| [tools/run_task14_1_sweep.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_task14_1_sweep.sh) | the delivery sweep | summary greps `^RESULT <verdict> tools/` now, because a runner that prints its own closing banner was counted twice: 32 real PASS printed as 33 after 14.8-C, and 33 as 35 once 14.8-D added a second banner. Verified against the retained log; no runner re-executed for it |
| [tools/check_equip_burst_reproduction.js](file:///D:/TRTH_SERVER_20261028-main/tools/check_equip_burst_reproduction.js) | re-keyed so rotation cannot masquerade as a changed fact | green against the frozen 14.8-C artifact |

The redaction rule from Increment 9J was preserved rather than worked around: the refusal logs **numbers only**
(`declared / bytesLeft / capacity / body=not-logged`) because a handler that converts a client buffer into text is
exactly the sink that audit exists to keep out of the tree — MyRoomHandle.cs carries **0** byte-to-text sinks, and
DG7 fails if that changes. Gating the bytes behind the opcode classifier was tested and rejected: SaveCharSetting's
inner `11` collides with `Opcodes.eServer_DUMMY_11`, so the classifier cannot call it safe.

---

## 11. Build, binaries and the automated-test state

| Item | Measured |
|---|---|
| Release build | **0 errors**, 123 warnings — every one pre-existing in the shipped projects, none from this change |
| `bin/AgentServer.exe` | 1,681,408 bytes, **2026-11-19 01:27:05** (+07) |
| `bin/RoomServer.exe` | 764,928 bytes, **2026-11-19 01:27:07** (+07) |
| guard present in the binary the Owner boots | the refusal string `SaveCharSetting part-list layout not understood` is found in the `AgentServer.exe` string heap (UTF-16) and absent from `RoomServer.exe`, which is correct — `MyRoomHandle` is Agent-side |
| `bin/settings.ini` | **untouched** by this increment |
| 14.8-D runner | all four steps green (`RESULT PASS task14_8d equip slot integrity`) |
| delivery sweep, 02:01 | **33 PASS / 11 FAIL / 2 SKIPPED** over 46 runners |
| the 11 FAILs | 3 belong to **DW-016** (historical guard runners refusing to re-pin dormant records) and 8 to **DW-032** (the Owner's staged revert of `36a7920`). **No red is new**, and none is caused by this increment |
| `tools/run_increment22_mutation_controls.sh` | **SKIPPED — never run, at the Owner's standing instruction.** Its line is printed so a reader cannot mistake an omission for a pass |

Owner Test Build is ready in the sense that the binaries above carry the change and nothing else was altered. It is
**not** in the sense that Level 5 requires the Owner to boot them; that has not happened.

---

## 12. Retest instructions for the Owner

1. Boot `bin/AgentServer.exe` (01:27:05) and, if the Room is used, `bin/RoomServer.exe` (01:27:07). `bin/settings.ini`
   is unchanged, so no configuration step is needed.
2. Log in with one Client per Server Instance, as the master prompt requires.
3. Equip an Avatar item, then equip a Costume item into the same slot, then save the character setting (the action
   that sends SaveCharSetting).
4. Reconnect and check: the Avatar item is still worn, the Costume item is in its own slot, unrelated slots are
   unchanged.
5. Then look for one new line in `bin/Logs/Agent/Warning/<boot>_Agent.log`:
   `SaveCharSetting part-list layout not understood declared=... bytesLeft=... capacity=... body=not-logged`.
   Its presence means the guard fired and the fabricated pairs were refused; **it does not by itself mean the
   Avatar slot is safe**, which is what step 4 answers.
6. If it is convenient, note the account and the two item numbers used. With those, the before/after rows of
   `tblAvatarCharacterSetting` and `UserCostumeCharacterSetting` (DW-033) can be compared **by the Owner** — the
   agent does not connect to the database.

Answer `PASS` only for the functions retested; `BUG` keeps this task open and the increment stays here; `WAIT`
halts; no reply is never a PASS. **Shop does not start until Task 14.8 receives an explicit Owner `PASS` or `SKIP`.**

---

## 13. The nine items the directive requires

1. **Exact root cause.** A 4-byte walk over an 8-byte record block in `ReadCharSettingPartPairs` turned the
   records count — read three bytes early — into a pair count, which the shipped reader clamped and walked,
   fabricating 1,706 `(slot, kind)` pairs across 66 locatable Owner frames and writing them into the Costume
   store. Proven. The Avatar-side direction of the Owner's sentence is **not** localized in shipped source; the
   five shapes that could do it have zero call sites (§1.2, §9).
2. **Exact source files and functions changed.** `AgentServer/AgentServer.Packet/MyRoomHandle.cs`,
   `ReadCharSettingPartPairs` only
   ([:251](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L251)-[:270](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L270)).
   One file, one method, six lines.
3. **How the association is separated now.** Two stores are read into two objects and vetoed with two maps
   (A1-A6); nothing is written from bytes the frame cannot present as a pair (C4, F12); and the two procedures
   never reference each other's table (A3). The separation is enforced by refusal, not by a new routing rule.
4. **Database persistence verification.** Parameters proven from source; **rows not read**. D1-D9 record the nine
   asymmetries in the shipped SQL, and G2 states inside the suite that persistence is a source claim. Level of
   truth: CONFIRMED as text, UNVERIFIED as data.
5. **Automated test results.** 51/51 suite checks, DG1-DG7, both evidence re-render claim sets, R1-R5, three
   mutation controls — all green; `run_increment22_mutation_controls.sh` SKIPPED by standing order.
6. **Regression results.** The Owner's ten cases plus three byte replays (§4), executed against `TRCommon`'s own
   compiled store types, item identity and slot identity both checked in every case.
7. **Release build and binary timestamps.** 0 errors, 123 pre-existing warnings; `AgentServer.exe` 1,681,408 B at
   2026-11-19 01:27:05 and `RoomServer.exe` 764,928 B at 01:27:07, with the guard string verified present in the
   Agent binary's heap.
8. **Remaining blockers.** Level 5 and 6 (this increment has not been booted); DW-033's rows; DW-036's layout
   authority; DW-032's staged revert; #201's rotation. Full table in §8.
9. **Client retest instructions.** §12, six steps, ending in the one warning line that shows the guard bit.

---

## 14. Boundary of these claims

This document proves: the two stores are written apart in shipped source; the equip answer reports the slot the
item's own definition carries; the Owner's SaveCharSetting frames carry a worn-item block whose 8-byte records the
shipped reader could not see; the guard refuses those frames and reproduces nothing; and the shipped store types
keep two accounts of wearing apart for all ten of the Owner's cases.

It does not prove: a row in the database, the behaviour of a binary that has not been booted, or that the Owner's
Client now keeps a costume item out of an avatar slot. Those three are the Owner's session to answer.

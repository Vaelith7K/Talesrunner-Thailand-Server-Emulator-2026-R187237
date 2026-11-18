# Task 14.8-C — Equip Ownership and TalesBookBG Database Proposal

**Status: NOT EXECUTED — awaiting Owner Approval.** This is a proposal, not a migration runner. No database was
connected to, no statement was prepared or executed, no procedure was created, altered or dropped, and no row was
read from or written to a live server. Everything below comes from reading the retained SQL text as a file, from
the Owner's own captured frames, and from the Agent's own error logs. Nothing here invents a table, a column, a
reward, an item definition, a response value or an error code.

**Reviewed:** 2026-11-18 (Asia/Bangkok). Method: text-only inspection of the stored routines and table DDL, the
C# callers of each, and the frames the Owner's client actually sent and received. The starter dump is **not**
evidence about the live database — every patch anchor must be re-anchored against `SHOW CREATE PROCEDURE` output
from the Owner's running instance before anything in §5 is applied.

| Input | SHA-256 | Role |
|---|---|---|
| [database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql) | `aec309aad702dd96b10ceaed490768ac0485d8ca8a4ef8a7d6136e0afde9213a` | 62,480 lines of stored text; every SQL line reference below |
| [reports/Task14/evidence/Task14_8c_equip_burst_measured.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8c_equip_burst_measured.tsv) | `8dfb40f3b8867e222d8eb19542475bfb81b810726a3f1dc964e07bca885e99d0` | the nine equip bursts decoded from the Owner's dumps — the runtime half of the argument |
| [bin/Logs/Agent/Error/20261118_041952_Agent.log](file:///D:/TRTH_SERVER_20261028-main/bin/Logs/Agent/Error/20261118_041952_Agent.log) | `def60575a1f69c2cb311db3d9e5e280ee3529431b7f0b1b71bd6847c7c105c29` | 6 `usp_item_On` refusals for a 7-request burst — the pre-14.8-B boot |
| [bin/Logs/Agent/Error/20261118_070010_Agent.log](file:///D:/TRTH_SERVER_20261028-main/bin/Logs/Agent/Error/20261118_070010_Agent.log) | (in the tree, 1,427,967 B) | 16,301 refusals = 10,661 + 5,640, exactly the two answered bursts of that boot |
| [bin/Logs/Agent/opcodes_seen.tsv](file:///D:/TRTH_SERVER_20261028-main/bin/Logs/Agent/opcodes_seen.tsv) | `1c7ccc0ca570ec2b562b75947bdc212f855800166af084d198575735d76e09cd` | 7,727 rows / 50 connections; proves 118 and 716 are the wires this client uses |

Classification follows Task 14 §4: **CONFIRMED** = the stored text plus a captured frame establish it; **LIKELY** =
the consequence depends on live rows this proposal cannot read; **UNKNOWN** = no evidence exists and none is being
invented. No row of this document is Live Client Verified.

## 1. What the Owner's boots measured

The loop the Owner reported is item 58018 on wire 118 (`eServer_ITEM_ONOFF_REQ`, RX 118 → logical 1956), answered
on wire 716 (`eServer_ITEM_ONOFF_ACK`, TX logical 1408 → 716). Both regimes are in the frozen artifact:

| regime | boots (Asia/Bangkok) | requests | answers | answer shape | frames on that connection after the last request |
|---|---|---|---|---|---|
| refusal answered (14.8-B binaries) | 07:00, 10:56, 11:03, 11:22 on 2026-11-18 | 23,481 | 23,481 | `result=0, OnOffType=2, Position=126, isOn=0` on every one | 0, 1, 4, 4, 5 — the session ends almost immediately |
| refusal unanswered (before 14.8-B) | 03:36 2026-11-16, 01:36 and 04:19 2026-11-18 | 7, 7, 7 | 0 | — | 8,216 / 381 / 22,809 — the client gives up and plays on |
| equip succeeds | 04:19 2026-11-18, item 61231 | 1 | 1 | `result=0, OnOffType=2, Position=136, isOn=1` | 13,096 |

Three facts come straight out of that table. The request decoding is **not** the problem: the same connection, the
same opcode and the same serializer answer item 61231 correctly with `isOn=1`. The retransmit is the client's own
doubling sequence — the request's trailing byte walks `04, 08, 10, 20, 40, 80, 01` in the seven-request bursts, and
cycles `1, 2, 4, 8, 16, 32, 64, 128` in the answered ones, so an answer is what keeps the sequence going. And an
answered refusal is the only regime that never stops.

## 2. Why 58018 is refused — the chain, with the text that says so

1. **The server itself names 58018 to the client.** `usp_getUserInfo` reads the equipped Tales Book background as
   [SQL:31755](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L31755)
   — `SELECT t1.fdItemDescNum INTO talesbookbg FROM tblAvatarUser AS T1 JOIN tblAvatarItemDesc AS T2 ... WHERE
   fdUserNum = pfdUserNum AND fdPosition = 126 AND fdUsing = 1 LIMIT 1` — and then projects
   [SQL:31828](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L31828)
   `IFNULL(talesbookbg, 58018) as TalesBookBG`. So when no position-126 item is equipped, the reply to the client
   is the literal **58018**, and [GetUserInfo.cs:31](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/GetUserInfo.cs#L31)
   calls that procedure while
   [GetUserInfo.cs:180](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/GetUserInfo.cs#L180)
   writes the value into the packet. **CONFIRMED** in text; the client's behaviour that follows is what §1 measured.
2. **The equip asks the ownership question, and the answer is 0.**
   [MyRoomHandle.cs:2095](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2095)
   calls `usp_item_On` / `usp_item_Off`.
   [SQL:40497](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L40497)
   calls `usp_hasUserItem(UserNum, ItemDescNum, @ItemCount)` and
   [SQL:40499-40502](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L40499)
   raises `SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'item on failed - invalid itemnum!!'` when the count is NULL
   or ≤ 0. That SIGNAL sits **before** `START TRANSACTION` at
   [SQL:40530](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L40530),
   so a refusal cannot leave a half-written equipped state — which is why silence is a safe answer (§3).
3. **For position 126 the ownership question only ever reads one table.** In `usp_hasUserItem`,
   [SQL:37098](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L37098)
   takes the `itemPosition <> 1000` branch; 58018's position is 126, which is neither 200/201 nor the
   character case, so the count comes from
   [SQL:37107](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L37107)
   `SELECT fdCount INTO itemcount FROM tblAvatarUser WHERE fdUserNum = UserNum AND fdItemDescNum = realItemDescNum
   LIMIT 1` and `SET retval = IFNULL(itemcount,0)` at
   [SQL:37117](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L37117).
   With no `tblAvatarUser` row for 58018 the count is 0 for **every** account, so an item the server just
   presented as this character's background can never be equipped. **CONFIRMED** as a Database/Data issue.
4. **Nothing writes the background choice.** A text search of the same 62,480-line file finds `talesbookbg` in
   exactly three places — the DECLARE at :31677, the SELECT at :31755 and the IFNULL at :31828 — and no `UPDATE`
   or `INSERT` anywhere that stores a chosen Tales Book background. So "route the equip request to a background
   writer" is not a repair this evidence supports; the routine does not exist, and writing one would be inventing
   game mechanics. **UNKNOWN by design, and refused.**

## 3. What 14.8-C already shipped, and the part it cannot ship

The equip path now refuses in silence, exactly as the inherited source did: the arm that answered a refusal with
`isOn = !bOnOff` is deleted from
[MyRoomHandle.cs:2120](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2120)
and the only remaining `ITEM_ONOFF_ACK` construction is the success arm at
[MyRoomHandle.cs:2117](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2117).
That stops the freeze and it stops the loop, and it is guarded by
[tools/run_task14_8_c_acceptance.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_task14_8_c_acceptance.sh)
against all three ways a developer normally "fixes" a silent server.

Two alternatives were rejected on the rules, not on taste:

- **echo `isOn = bOnOff`** ends the loop by telling the client that an item the database refused is equipped —
  a fake success, forbidden by Task 14 §6.
- **a non-zero `result`** for "refused" would end it honestly, but
  [ITEM_ONOFF_ACK.cs:11](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/ITEM_ONOFF_ACK.cs#L11)
  writes the literal `0` on every path in this codebase, and no captured S→C 716 frame in any retained dump has
  ever carried anything else (`A2-E2-00-00` appears only in these answers). A code value would be an invented
  response field.

What silence cannot do is make the item equippable. The player still cannot use the Tales Book background the
server shows them, and every session that re-asserts it still hits `usp_item_On` and is refused — now quietly.
That half is a database decision, which is what §4 and §5 propose.

## 4. Open question the Owner must answer before any SQL runs

**Is 58018 meant to be a free default background that every character owns, or is it a purchasable item that the
Owner's test character simply does not have?** The text supports both readings and nothing in the retained corpus
decides it: `tblAvatarItemDesc` resolves 58018 to `OnOffType=2, Position=126` (the client and the server agree on
that, measured in every answered frame), the starter dump ships no `tblAvatarUser` rows at all (it is a schema
dump), and there is no shop, reward or grant routine that hands out 58018. Choosing A means P1; choosing B means
P1 is not applied and the item stays unpurchasable-but-shown, which is a separate finding for the Shop checkpoint,
not a fix here.

## 5. Proposals — all NOT EXECUTED

### P1. Data: grant the ownership row for the background the server already shows (needs §4 = A)

Insert into `tblAvatarUser`
([DDL SQL:9768-9780](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L9768))
one row per account that must be able to equip it. The columns are exactly those the DDL declares — `fdCount` is
`NOT NULL` with no default and is the column `usp_hasUserItem` reads, and `fdUsing` is the column `usp_item_On`
sets:

```sql
-- proposed, NOT executed; one row per (fdUserNum, 58018), re-anchored against the live table first
INSERT INTO tblAvatarUser (fdUserNum, fdItemDescNum, fdCount, fdUsing)
SELECT u.fdUserNum, 58018, 1, 0 FROM <the owner's chosen account list> AS u
WHERE NOT EXISTS (SELECT 1 FROM tblAvatarUser a
                  WHERE a.fdUserNum = u.fdUserNum AND a.fdItemDescNum = 58018);
```

`fdUsing = 0` is deliberate: the row grants ownership, and the equip request then does the turning-on through
`usp_item_On`'s own `OnOffType = 2` branch at
[SQL:40535-40539](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L40535),
so no cosmetic state is written outside the procedure that owns it. The source of `<the owner's chosen account
list>` is **not** proposed here — a blanket `SELECT fdUserNum FROM tblUser` would grant an item to every account
in production, which is exactly the kind of unapproved write Task 14 §7 forbids.

- **Impact:** `usp_hasUserItem` returns ≥ 1 for 58018, `usp_item_On` stops signalling, and the equip answers
  `isOn=1` on wire 716 like item 61231 does. Nothing else in `usp_hasUserItem` changes, so no other position's
  ownership answer moves.
- **Rollback:** `DELETE FROM tblAvatarUser WHERE fdItemDescNum = 58018 AND fdUserNum IN (<the same list>);` —
  the UNIQUE key `(fdUserNum, fdItemDescNum)` at :9777 makes the deletion exact, and the rows did not exist
  before, so the rollback restores the current state with nothing to recover.

### P2. Routine: `usp_hasUserItem`'s branch chain falls through and overwrites its own answer

**CONFIRMED defect in the stored text, independent of 58018.** At
[SQL:37098-37110](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L37098)
the `IF itemPosition <> 1000` block runs an `IF`/`ELSEIF` for card recipes (200/201) and for the character case,
and then executes a `SELECT fdCount INTO itemcount FROM tblAvatarUser ...` **unconditionally**, outside that
inner `END IF`. For a card or a character item, the row found by the first SELECT — or its absence — is replaced
by the `tblAvatarUser` lookup for the same `fdItemDescNum`. If that second query returns no row, `itemcount`
becomes NULL and `retval` becomes 0 even though the item is owned in its real table; if it returns a row, the
count of a different ownership table wins.

- **Proposed edit (text only, to be re-anchored):** make the three reads mutually exclusive by turning the
  trailing `SELECT` into the `ELSE` of the inner chain, i.e. `ELSE SELECT fdCount INTO itemcount FROM
  tblAvatarUser WHERE ... END IF;` — the same shape the `itemPosition = 50000` / farm branch already uses at
  :37108-37114.
- **Impact:** widens ownership answers for card-recipe and character items only; 58018 and every other
  position-126 item keep reading `tblAvatarUser` exactly as now, so **P2 does not fix the equip loop** and is not
  offered as a substitute for P1.
- **Rollback:** recreate the procedure from the retained starter text; no data is touched by P2.
- **Verification before applying:** this is a routine-body change; it needs `SHOW CREATE PROCEDURE
  usp_hasUserItem` from the live instance, because the starter text may not be what is deployed.

### P3. NOT proposed: a Tales Book background writer

No routine, table or column in the retained text stores a chosen background (§2 item 4). Proposing one would mean
inventing a table, a column and a mechanic, so this stays **UNKNOWN** and is recorded instead as DW-028's open
question. If the Owner knows production has such a writer, its `SHOW CREATE PROCEDURE` output is the evidence this
proposal is waiting for.

## 6. What was deliberately not done

No database connection, no statement executed, no schema touched, no item definition or reward created, no opcode
or mapping changed for this finding, and no throttle, suppression or timer added to the equip path — Task 14 §6
names arbitrary suppression as a prohibited "fix" and it would have hidden the loop instead of ending it. The
RX/TX authorization set is unchanged (RX 5 / TX 3 approved, broad table 470/471 as pinned by the gate probe).

## 7. Decision requested from the Owner

| # | Decision | If yes | If no |
|---|---|---|---|
| D-1 | §4: is 58018 a default every character owns, or an unowned purchasable? | apply P1 to a named account list | carry as a Shop/Item data finding; the loop stays fixed by silence |
| D-2 | approve P1 for the Owner's own test account only, before any live client test | the equip answers `isOn=1` and the panel shows the background | the 14.8-C build is tested with the refusal still silent |
| D-3 | approve P2 as a separate routine change | re-anchor and patch `usp_hasUserItem` | leave DW-031 open with the measured fall-through text |

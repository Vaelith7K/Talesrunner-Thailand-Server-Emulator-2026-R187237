# Task 14.7 — Shu Database Recovery Proposal

**Status: NOT EXECUTED — awaiting Owner Approval.** This document is a proposal, not a migration runner. No database connection, procedure execution, DML, DDL, schema change or production-data write was performed. No new table, column, reward, response layout or error code is proposed from guesswork.

**Reviewed:** 2026-11-16. Method: read procedure definitions, table definitions and seed tuples as local text; trace their C# callers; run the text-only transaction-location probe. The starter dump is not evidence of the current live database. Every patch anchor below must be re-anchored against the owner's live `SHOW CREATE PROCEDURE` output before implementation.

| Input | SHA-256 | Role |
|---|---|---|
| [database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql) | `aec309aad702dd96b10ceaed490768ac0485d8ca8a4ef8a7d6136e0afde9213a` | 62,480-line starter text; all SQL line references in this proposal |
| [bin/database/tr_game_db_utf8mb4.sql](file:///D:/TRTH_SERVER_20261028-main/bin/database/tr_game_db_utf8mb4.sql) | `0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076` | Separate 1,517,379-line reference dump; not interchangeable with the starter or the live DB |
| [tools/probe_shu_transaction_hygiene.js:19](file:///D:/TRTH_SERVER_20261028-main/tools/probe_shu_transaction_hygiene.js#L19) | Re-run against the local starter text | Locates START / COMMIT / ROLLBACK / LEAVE; does not execute or semantically interpret SQL |

Classification: **CONFIRMED** means the stored text establishes the control-flow defect; **LIKELY** means the observed runtime consequence depends on session reuse/data; **UNKNOWN** means client intent or live data is unavailable. None means Live Client Verified.

## 1. Transaction evidence and its limits

Probe command, read-only:

```text
node tools/probe_shu_transaction_hygiene.js usp_shu_buyItem usp_shu_useItem usp_shu_deleteItem usp_shu_managerAction usp_shu_gift usp_shu_exploreReward usp_shu_giveItem usp_shu_hatch usp_shu_changeAvatarInfo usp_shu_changeCurrentShu
```

| Routine | Body | START | COMMIT | LEAVE between START and COMMIT | ROLLBACK statements |
|---|---|---|---|---|---|
| buyItem | 51142–51180 | 51160 | 51171 | None; ignores subtraction return values instead | 0 |
| useItem | 52450–52557 | 52481 | 52537 | 52485, 52492, 52503, 52521, 52525, 52530 (`proc1`) | 0 |
| deleteItem | 51576–51611 | 51584 | 51608 | 51590, 51596 (`proc1`) | 0 |
| managerAction | 52353–52434 | 52365 | 52422 | 52368, 52376, 52386, 52393, 52402, 52406, 52417 (`proc1`) | 0 |
| gift | 52106–52140 | 52121 | 52131 | 52126 (`proc1`) | 0 |
| exploreReward | 51659–51690 | 51666 | 51680 | 51673 (`tran`) | 0 |
| giveItem | 52156–52203 | 52173 | 52196 | None | 0 |
| hatch | 52219–52337 | 52283 | 52313 | 52296 (`read_loop`) — normal cursor termination, not a transaction exit | 0 |
| changeAvatarInfo | 51196–51357 | 51295 | 51331 | None; errors/temp-table lifetime are a separate issue | 0 |
| changeCurrentShu | 51373–51420 | 51395 | 51413 | 51410 (`proc1`) with preceding ROLLBACK at 51409 | 1 |

The location probe is not a SQL interpreter: `LEAVE read_loop` in hatch continues toward COMMIT. Conversely, `LEAVE tran` in exploreReward skips the entire labelled block, including its COMMIT, reward SELECT **and temporary-table DROP**. It does not run the reward SELECT after leaving. Ordinary errors are not automatically full-transaction rollbacks, and nested `START TRANSACTION` is not a nested transaction: it implicitly commits the current transaction.

MySql.Data 8.0.19 is the shipped connector. No explicit `ConnectionReset` or `Pooling` override was found in AgentServer. With the connector defaults (pooling on, connection reset off), open transactions, user variables, temporary tables and session isolation can affect a reused session. That runtime leakage is **LIKELY**, not measured here. Closing a C# reader or disposing a connection is not evidence of a stored-procedure COMMIT.

Existing recovery patterns are already present in the starter text:

- [SQL:14748](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L14748) and `14755–14757`: test the `usp_subtractByType` return, ROLLBACK, LEAVE.
- [SQL:51408](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L51408): changeCurrentShu rolls back before leaving.
- [SQL:15262](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L15262): repairItem sets its existing retval, rolls back to its named savepoint, commits the enclosing work and leaves.

## 2. Proposed changes — all NOT EXECUTED

### P1. buyItem — ignored payment refusal (CONFIRMED; highest priority)

[SQL:51160](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L51160) calls `usp_subtractByType` at 51162/51164/51166 and then unconditionally calls `usp_shu_giveItem` at 51169. [SQL:53884](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L53884) and 53923–53929 prove insufficient funds set the internal return to 1 instead of raising an error. The caller never tests `@rettr` or `@retcash`.

[ShopHandle.cs:648](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L648) has no C# funds pre-check for this path. If the procedure returns the granted item row, lines 665–671 subtract the reported prices from the cache and return true. Thus insufficient funds can still grant an item and produce success, under the starter routine; live reachability is not measured.

**Migration edit proposed:** immediately before START at 51160, initialize both session variables:

```sql
SET @rettr = 0, @retcash = 0;
```

Immediately after the payment branch's END IF at 51167, and **before** giveItem at 51169:

```sql
IF IFNULL(@rettr, 0) <> 0 OR IFNULL(@retcash, 0) <> 0 THEN
    ROLLBACK;
    LEAVE proc1;
END IF;
```

Both variables must be initialized because only one branch runs and the other value may survive a previous pooled call. Checking after giveItem is too late: its START at 52173 commits the enclosing work. This patch restores the existing no-result refusal path; C# then returns false with its existing UNKNOWN reason. It does not invent a funds-specific packet reason or a result set. General atomicity still requires P7.

**Owner/staging verification:** exact funds, insufficient TR, insufficient cash, each payment branch, free item, inventory-full path, and repeated mixed-currency calls on one reused connection. Refusal must grant nothing and debit nothing; success must debit the selected currency once. Live testing is not authorized by this proposal.

### P2. useItem — consumption outside supported branches and unclosed refusals (CONFIRMED)

[SQL:52458](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L52458) loads position; only 2001/2002/2003 have an effect branch at 52483/52508/52514. There is no ELSE refusal before deleteItem at 52536. Other accepted types can therefore consume an item without an effect. [ShuSystemHandle.cs:1115](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShuSystemHandle.cs#L1115) requires the second result set to have rows and returns false at 1198; the handler sends the existing UseItemFail. Database consumption plus client failure is not a successful use.

Corrected seed measurement: **132 of 157 Shu definitions** have no effect branch and have `fdType=1`. Of those, **130** have positive positions (1–5 or 2000) and pass the C# position gate; the two position-0 definitions are blocked by [ShuSystemHandle.cs:307](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShuSystemHandle.cs#L307). The remaining 25 definitions are branch-supported (23 type 1, two type 2). These are definition counts, not observed consumptions; there are **0 captured inner-13 requests**, so what the client sends is UNKNOWN.

**Migration edit proposed:** in proc1, before START at 52481:

```sql
IF position IS NULL OR position NOT IN (2001, 2002, 2003) THEN
    LEAVE proc1;
END IF;
```

Add ROLLBACK immediately before each in-transaction `LEAVE proc1` at 52485/52492/52503/52521/52525/52530. Do not invent effects for the other 132 definitions. Preserve the three supported result shapes. P3/P7 must be resolved before calling the supported use atomic.

**Owner/staging verification:** all three supported positions; a positive-position non-branch item; missing definition; exhausted/full statuses; motion already present; nonexistent instance; exact/insufficient stack. Refused uses must leave both inventory and effects unchanged.

### P3. deleteItem — failure is invisible to its callers (CONFIRMED)

[SQL:51584](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L51584) begins a transaction; the no-update/no-delete exits at 51590/51596 have neither rollback nor a failure signal. The routine has no output status. Its only two CALL sites in the starter text are hatch at 52311 and useItem at 52536; both continue toward their own COMMIT/result production.

**Migration direction proposed:** ROLLBACK before both exits and propagate a checked deletion outcome to both callers before they emit results. The owner must select the internal OUT-status or exception contract with both callers; no arbitrary client error code or new result set is drafted. This is not fixed by adding a C# HasRows test.

**Impact/order:** hatch grants items through giveItem before attempting egg deletion. Those child commits cannot be rolled back by the late deletion failure. P3 therefore depends on P7 for all-or-nothing hatch; otherwise only transaction hygiene, not duplicate prevention, is improved.

### P4. managerAction — MP debit precedes refusal checks (CONFIRMED; branch intent partly UNKNOWN)

[SQL:52372](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L52372) debits MP before the full-status, satiety and no-change exits at 52386/52393/52402/52406/52417. All seven exits in the probe table skip COMMIT without ROLLBACK; the pre-debit exits 52368/52376 also need closure.

**Migration edit proposed:** add ROLLBACK before all seven exits, or move evidence-backed preconditions before the debit while retaining a checked transactional update. Preserve the existing success result sets. The `ROW_COUNT()=2` test after `SELECT ... INTO` at 52390–52393 is **not validated as a two-row fullness test**; its intended semantics are UNKNOWN and must be tested on the owner's DB version rather than silently rewritten.

All four `EssenShuManagerActionType` seed rows have requireMP=1 (SQL:60783), so the zero-cost gate is not exercised by starter data. Do not invent new MP costs or status rules. No-result actions now receive no synthetic C# success ACK; a failure packet not present in legacy source is not fabricated.

### P5. gift and exploreReward — early-exit transaction closure (CONFIRMED)

- [gift SQL:52126](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L52126): add ROLLBACK before `LEAVE proc1` when the EXP debit changed no row. The earlier 52117 `ROW_COUNT()` test after `SELECT INTO` has unverified intent and is not rewritten here.
- [exploreReward SQL:51673](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L51673): add ROLLBACK before `LEAVE tran` when no finished expedition was updated. This exits the block and skips the reward SELECT and DROP too; it does not itself prove a stale reward is sent. Reused-session temporary-table consequences remain LIKELY.

Preserve `usp_giveReward` and its existing reward rows; do not synthesize a reward or EXP amount. General error paths and child transaction behavior need the staging call-graph review in P7.

### P6. hatch body-slot call — UNKNOWN intent, diagnostic only

[SQL:52290](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L52290) passes the final parsed `position` and `characterItemID` to wearAvatarItem for the newly granted body. The sibling call at 52304 passes the cursor position and insertedItemID. The first call's intent is **UNKNOWN**, not a confirmed corruption finding. **No edit is proposed.** Check existing avatar rows using the read-only diagnostics below and compare a working hatch capture before deciding whether position should be 0.

The C# hatch parser already reads the egg instance as Int64; the earlier suggestion of C# ID truncation is withdrawn. The stored routine's INT parameter is a different observation, not permission to widen the schema without live evidence.

### P7. transaction ownership — nested START/COMMIT (CONFIRMED structure; design decision)

[giveItem SQL:52173](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L52173) / 52196 and deleteItem 51584 / 51608 each own START/COMMIT. giveItem has five CALL sites: 32163, 32304 (inside usp_giveItemByDescNum), 51169, 52285, 52299. deleteItem has two (P3). Removing transaction statements blindly would affect callers outside Shu purchase/hatch.

**Owner decision required:** designate the top-level transaction owner for each complete purchase/hatch/use operation, review the full transitive CALL graph, then make child routines participate without implicitly committing their parent. Savepoints may support internal failure handling, but are invalidated by implicit commits; a C# wrapper alone cannot override them. No wholesale replacement procedure or caller-independent transaction shim is proposed from the local dump alone.

### P8. changeAvatarInfo — stale temporary tables on reused sessions (LIKELY runtime effect)

[SQL:51207](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L51207), 51219 and 51273 CREATE temporary `avatarInfo`, `resultItemList` and `avatarInfo2` without an IF NOT EXISTS/reset. Successful paths drop them at 51285/51353/51355; an intervening error can leave them for the next pooled use.

**Migration edit proposed, subject to confirming routine ownership of these names:** place `DROP TEMPORARY TABLE IF EXISTS avatarInfo`, `... resultItemList`, and `... avatarInfo2` immediately before the respective CREATE, and review exit/error cleanup with P7. This resets only the routine-owned temporary tables; it is not a permanent schema change and does not justify dropping another caller's table. Exercise a failed call followed by a valid call on the same staging connection.

### P9. hasUserItem — shared session isolation and virtual-item assignment (documented only)

[SQL:37079](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L37079) changes SESSION isolation to READ UNCOMMITTED and never restores it. Line 37086 SELECTs the comparison `realItemDescNum = fdSupplyItemDescNum` INTO realItemDescNum rather than directly assigning the supply item. There are **50 CALL sites** in the starter text. The text is confirmed; the intended virtual-item rule and deployed effects remain unverified.

**No edit proposed in this Shu increment.** Obtain the live definition, audit all callers and determine the authoritative virtual-item mapping before a shared-helper change. Do not repair 58018 or wardrobe ownership by guessing through this helper.

### P10. repairItem — NULL RepairType false success (latent; unreachable with starter definitions)

[SQL:15189](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L15189) reads attribute 58; the NOT IN gate at 15195 does not reject NULL. Without a type-1/type-2 branch, the repair item can still be consumed at 15272 and retval 0 selected at 15277. [MyRoomHandle.cs:2018](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2018) forwards the existing retval.

**Seed qualification:** all 18 attribute-58 rows are 1 or 2 (six 1, twelve 2), and every attribute-59 item has attribute 58. The NULL path is **latent, not a demonstrated defect for those starter items**. No repair behavior or retval is invented. A live read-only attribute comparison is required before proposing an explicit NULL refusal; the ownership-table asymmetry remains separately gated by DB-1.

## 3. Read-only diagnostic requests — NOT EXECUTED

The owner should first obtain the live table/routine definitions and MySQL version. Names below are verified against the starter CREATE text (usershuavatarinfo 12856, usershucharacterinfo 12872, usershuinfo 12908, usershuiteminfo 12924, essenshuiteminfo 6185). Use live spelling/case from SHOW CREATE TABLE; do not guess casing on a different installation. Return counts/definitions, not account names or credentials.

```sql
SHOW CREATE PROCEDURE usp_shu_buyItem;
SHOW CREATE PROCEDURE usp_subtractByType;
SHOW CREATE PROCEDURE usp_shu_useItem;
SHOW CREATE PROCEDURE usp_shu_deleteItem;
SHOW CREATE PROCEDURE usp_shu_managerAction;
SHOW CREATE PROCEDURE usp_shu_gift;
SHOW CREATE PROCEDURE usp_shu_exploreReward;
SHOW CREATE PROCEDURE usp_shu_giveItem;
SHOW CREATE PROCEDURE usp_shu_hatch;
SHOW CREATE PROCEDURE usp_shu_changeAvatarInfo;
SHOW CREATE PROCEDURE usp_hasUserItem;
SHOW CREATE PROCEDURE usp_alchemist_repairItem;

SELECT COUNT(*) AS body_self_links
FROM usershuavatarinfo WHERE fdItemID = fdCharacterItemID;

SELECT fdPosition, COUNT(*) AS body_self_links
FROM usershuavatarinfo WHERE fdItemID = fdCharacterItemID
GROUP BY fdPosition;

SELECT COUNT(*) AS accounts_with_multiple_selected_shu
FROM (SELECT fdUserNum FROM usershucharacterinfo WHERE fdState = 1
      GROUP BY fdUserNum HAVING COUNT(*) > 1) AS selected;

SELECT COUNT(*) AS mp_above_twenty FROM usershuinfo WHERE fdMP > 20;

SELECT i.fdPosition, d.fdType, COUNT(*) AS definition_count
FROM essenshuiteminfo AS i
JOIN tblavataritemdesc AS d ON d.fdItemNum = i.fdAvatarItemNum
GROUP BY i.fdPosition, d.fdType;

SELECT COUNT(*) AS orphan_avatar_links
FROM usershuavatarinfo AS a
LEFT JOIN usershuiteminfo AS i
  ON i.fdUserNum = a.fdUserNum AND i.fdShuItemID = a.fdItemID
WHERE a.fdItemID <> -1 AND i.fdShuItemID IS NULL;
```

The self-link query is a diagnostic, not proof that such a link is wrong. No diagnostic CALL is authorized: even a routine named get/check may mutate state or session settings.

## 4. Migration order, impact and rollback

1. **Owner approval per proposal and environment first.** Capture the live `SHOW CREATE PROCEDURE` for each affected routine and every transitive caller/helper, including DEFINER, SQL mode, character set/collation and privileges. Compare against these dump anchors; stop if definitions differ. Capture schema and relevant baseline counts read-only. No step in this list has run.
2. Prepare the exact routine-definition patch against those live definitions in an isolated staging database owned/approved for testing. No permanent tables or fields are needed for P1/P2/P4/P5/P8. P3/P7 need a reviewed internal failure/transaction contract, not invented client packets.
3. Resolve P7's transaction ownership with P3's propagation before claiming full atomicity. P1's pre-giveItem return check is a narrowly bounded mitigation; it does not repair every later error. Keep P6/P9/P10 diagnostic-only until evidence resolves them.
4. Use authorized staging fixtures for the success/refusal/repeated-session/concurrent scenarios above. Compare balances, item counts, selected state, status values, reward rows, and transaction/session cleanup. Existing C# tests cannot execute this proposed migration and do not prove its correctness.
5. Schedule a separately authorized production change only after staging acceptance; take an owner-managed backup and restore plan for stateful data, then deploy only approved routine definitions. Recheck Login, Lobby, Channel Info, wardrobe, shop, repair, Shu and reward flows. No mutation or deployment is authorized by merely receiving this report.
6. **Routine rollback:** restore each affected routine from its captured live definition, with its original security/SQL/charset properties, in dependency-safe order. Verify the restored definitions against their saved digests. Do not restore the starter dump over a live routine or reuse a different installation's DEFINER blindly.
7. **Data rollback is separate:** reverting a routine cannot undo already committed debits, grants or rewards. Use the owner-approved snapshot/reconciliation plan for affected state; no compensating UPDATE/DELETE is invented here. Stop on an unexpected partial commit rather than retrying a purchase or grant.

C# compatibility: refusal gates use existing no-result paths and the existing UseItemFail packet. No success-layout or reward-layout change is part of this database proposal. P7 has a wider blast radius because giveItem also has non-Shu callers and hasUserItem has 50 callers. Pool-reset/isolation policy changes are not silently added to the connection string.

## 5. Corrections and remaining boundaries

- `gamedatashoppurchasinglimit` **exists** in the starter CREATE text at SQL:8944; the earlier missing-table claim was a case-sensitive search error and is withdrawn. Its presence does not establish live monthly enforcement data or the wire-1681 counter layout.
- The no-useItem-branch count is **132**, not 116; **130** pass the C# positive-position gate. This is conditional reachability, not 130 observed consumptions.
- Hatch's 52290 call is **UNKNOWN intent**, not a confirmed defect, and no position rewrite is proposed.
- C# hatch already reads Int64; no C# truncation repair is needed. Stored INT parameters are not silently widened.
- repairItem's NULL-type path is latent with the starter definitions, not proof of the owner's repair symptom.
- Shu prices among all 157 definitions are **117 TR-only / 38 cash-only / 2 free / 0 with both prices**. C# subtracts both returned price fields, but a double-currency debit is latent with these seeds; no payment-selection rewrite is justified solely by it.
- Shop monthly-limit live rows, buy-count format, wardrobe ownership authority, unusable item provenance, durability and repair scope, and daily reward configuration retain their distinct owner/data gates. None is closed by the Shu routing fix.

**Delivery ceiling:** source/text verified, with reproducible offline location checks. Database migration correctness, live data and Client behavior remain unverified; every proposed database change remains **NOT EXECUTED — awaiting Owner Approval**.

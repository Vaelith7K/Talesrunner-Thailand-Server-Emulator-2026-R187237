# Task 13 — Increment 23 — Lobby activation + live-session authorization (consolidated request)

**One decision, asked once.** The Scope Correction's milestone is: connect → log in → character flow →
**Lobby screen visibly reached in the real Client R187237**. This document is the single §7 authorization
request for that milestone. It supersedes
`reports/Task12/Task13/Task13_Increment22_Lobby_Critical_Path_Activation_Decision.md` **as the thing to
answer**, and keeps it as the detailed record (per-row handler evidence, the nine dry-run scenarios, the
toolchain's refusal rules). Nothing in either document has been applied.

State of the shipped tree at the time of writing, re-read rather than remembered — `bash
tools/run_increment23_acceptance.sh` re-proves all of it in one command:

| item | value |
|---|---|
| `Conf.cs:201` | `ClientProfileId = "R187237"` |
| `Conf.cs:210` / `:219` | `EnableRxTranslation = false` / `EnableTxTranslation = false` |
| `R187237OpcodeTable.cs:768` / `:773` | both approval lists empty (`new List<KeyValuePair<ushort, ushort>>().AsReadOnly()`) |
| table sha256 | `c2d2db0ba5aa214656732bf72e4f9c5b3176a72c4642f02edd5e6fbbc13478cf` |
| `LoginPathRegister.cs:28` / `:33` | every descriptor `activationPermission: false` |
| live sessions run by this campaign | **0** |

## 1. Why the campaign cannot finish this milestone on its own

Two authorities are held by the owner, and the measured evidence says both are needed:

1. **Activation.** With both gates off, the wire numbers the client sends do not select the handlers.
   Increment 23's reply register counts the consequence: of the 13 replies the request-side walk predicts
   for the observed post-login burst, **9 never appear on the socket**, and for **8 of those 9** every
   request that should have caused one is `IGNORED_TODAY` or `MISDISPATCH_TODAY`
   (`318←217`, `815←858`, `1287←217`, `1377←1004`, `1555←111/1800`, `1746←217/780`, `1816←1004`,
   `1960←217`). The handler code exists; it is unreachable. That is a switch the owner owns, not a missing
   implementation.
2. **A live Client session.** The milestone is explicitly *visible* Lobby, and §7 of the Master Task says
   "No live Client/Server experiments may be performed until the owner explicitly authorizes them" — a
   rule the Scope Correction §4 keeps unchanged. Every number in this packet is level 1/2/3 evidence.

The two are not alternatives. Activation without a session leaves Lobby unproven; a session without
activation reproduces the blocker that is already measured (after wire `858`, the server emitted **0
frames for 9.912 s**, in **13 of 13** captured instances, and the client then sent its own `LOG_OUT_REQ`).

**A route deliberately not taken:** renumbering the shipped `Opcodes.cs` members to the R187237 wire values
would make identity dispatch "work" with the gates closed. This campaign rejects it: it performs by editing
constants the very act §4 reserves to the owner ("Do not treat this task as permission to activate
mappings"), while destroying the mechanism — descriptors, `mappingApplied`, the chain guards — that makes
each mapping decision visible, auditable and reversible, and it breaks the R186632 numbering the rest of the
tree reasons in. An activation that has not been signed is not ours to smuggle in through an enum.

## 2. Authority A — the mapping set (approve / refuse / subset, by digest)

RX — these six in `R187237OpcodeTable.ApprovedRxEntries`, with `Conf.EnableRxTranslation = true`:

| # | raw → logical | client name | handler it reaches | note |
|---|---|---|---|---|
| 1 | `858 → 653` | `GAME_OPTION_GET_REQ` | `LobbyHandle.Handle_GetGameOption` | not manifest-derivable: costs a permanent generator NOTE (dry-run S1 vs S3 isolates it to this one pair) |
| 2 | `1800 → 1203` | `GET_AVATAR_REQ` | `ItemHandle.Handle_GetCurrentAvatarInfo` | reply body unknown → TX row 8 |
| 3 | `1761 → 1129` | `LIVE_MSG` | inline `case` body | also lifts a pre-login drop |
| 4 | `217 → 716` | `GET_SERVER_TIME_REQ` | `LobbyHandle.HandlePingTime` | 5 reply classes on that path |
| 5 | `1004 → 429` | `GAME_OPTION_SET_REQ` | `LobbyHandle.Handle_SetGameOption` | its reply bypasses TX entirely (§4) |
| 6 | `780 → 1764` | `LOG_OUT_REQ` | `ClientConnection.PackedLogout` | reply needs a third TX row (§4) |

TX — these two in `ApprovedTxEntries`, with `Conf.EnableTxTranslation = true`:

| # | logical → raw | reply class | manifest row that justifies it |
|---|---|---|---|
| 7 | `815 → 377` | `GameOptionGetAck` | `R187237OpcodeTable.cs:164` `Entry("eServer_GAME_OPTION_GET_ACK", 377, 815)` |
| 8 | `1555 → 71` | `GET_AVATAR_ACK` and `GET_AVATAR_FAIL_ACK` | `R187237OpcodeTable.cs:59` `Entry("eServer_GET_AVATAR_ACK", 71, 1555)` |

Digests, measured by the compiled probe and re-verified by the dry-run suite on every run of
`run_increment23_acceptance.sh` (step 3) — quoting the digest pins the set; one member changed changes it:

| set | digest |
|---|---|
| RX six (rows 1–6) | `2e7cb3af49f979c1372b0ef8a719e1c4eeca517c399a3f40ae0857c6fc3db606` |
| TX two (rows 7–8) | `d11adacf0e1d249d4ffa1bdc0660e893e3d65d9415a3b196b009f2b600be293b` |
| RX seven (six + `111 → 720`, §5.2) | `511a837d2f8e65d9136b15590be3a483f9eeaf57f96c2b38d8ada56b616d4702` |
| Divination `71 → 914` (excluded, §5.1) | `0481f8355ac73644e908218519bb9d47147386d8dc5c6405b8039d9da3993ff0` |

## 3. What Increment 23 adds to the TX question — read this before deciding rows 7–8

The reply-side register answers the safety half and the necessity half separately, and they point in
different directions.

* **Safety: the TX two touch 0 of the 23 replies the client was actually seen receiving.** Nothing that
  already arrives moves. (The different question — full-table activation — is published separately and is
  **not** proposed here: it would move **17** of those 23 and leave 6 already correct.)
* **Necessity: that is because those two replies were never sent — and where they would land without
  approval is decided by the manifest itself.**
  * unapproved, `GAME_OPTION_GET_ACK` goes out on raw **815**, and `R187237OpcodeTable.cs:297` gives raw 815
    to `eServer_DISCONNECT_FROM_SERVER_ACK` (logical 1746) — the client's own table calls that wire a
    disconnect;
  * unapproved, `GET_AVATAR_ACK` goes out on raw **1555**, which is **no entry's raw wire at all** — the
    client has no semantic for it, i.e. silence;
  * approved, they go out on raw 377 and 71, which the client CSV names `eServer_GAME_OPTION_GET_ACK`
    (`str16 str16 str16 b1×8`) and `eServer_GET_AVATAR_ACK` (`b4`) —
    `csv/trgame_unpacked_opcode.csv`.

So rows 7–8 are recommended **with** rows 1–6, not after them: approving RX alone makes those two replies
exist on wires the client's own authorities read as a disconnect or as nothing.

## 4. Two reply-path facts that no mapping fixes

* **`1004 → 429` answers with a wire no TX table can change.** `Handle_SetGameOption` sends `PackedEmptyAck`,
  which writes caller-supplied **1816** straight into the opcode slot (`REPLY_WIRE_BYPASSES_TX`), and
  `R187237OpcodeTable.cs:612` gives raw 1816 to `eServer_ANNIVERSARY_RECEIVE_REWARD_REQ`. If R187237 rejects
  that, the fix is a source change the owner sees first, not an approval.
* **`780 → 1764` has a provable reply that needs a third TX row.** `PackedDisconnectFromServerAck` stamps
  `eServer_DISCONNECT_FROM_SERVER_ACK` = logical **1746**, which the manifest pairs with raw **815**
  (`:297`). It is registered, not assumed: this packet deliberately does not sweep it into rows 7–8 without
  its own evidence line, so if the owner approves only the two, the logout ack still travels on 1746.
* **And it cannot simply be added.** A TX set of `815→377` + `1555→71` + `1746→815` puts raw **815** — the
  *output* of the third pair — in the position of logical **815**, the *key* of the first, and the guard at
  [OpcodeTxResolver.cs:60-66](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L60)
  throws `TX mapping chain detected: logical 1746 -> raw 815 is itself a logical key`. This is the same rule
  dry-run scenario S2 measured in the mirror direction (`1555→71` + `71→914`), read the other way, so it is
  stated here as a rule-level prediction: **it has not yet been run as a scenario.** Before anyone proposes a
  three-pair TX set, this campaign would dry-run it in scratch first, and if it refuses — which the source
  says it will — the logout reply needs a different basis (a body-level fix in the packet class, or leaving
  1746 untranslated), not a wider table.

## 5. Explicitly NOT in this request

1. **Divination `71 → 914` cannot ride with row 8.** `1555 → 71` makes logical 71 an output; `71 → 914`
   makes it a key, and the real `OpcodeTxResolver` constructor throws `TX mapping chain detected`
   ([OpcodeTxResolver.cs:64](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L64))
   — the server would not boot. Dry-run S2 shows the generator refusing it at edit time.
2. **`111 → 720` is its own yes/no.** Wire 111 today misdispatches into
   `CoupleHandle.Handle_GetFamilyInfo`; approving the pair corrects it and is structurally free (S4
   carries), but it is not Lobby-critical.
3. **`363` has no candidate and a live hazard.** Absent from the manifest and the client CSV, yet cased to
   `GameRoomHandle.Handle_KickPlayer`
   ([GameRoomHandle.cs:264](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/GameRoomHandle.cs#L264)),
   which reads an unbounded `Int16` length and asks for that many Big5 bytes from a 35-byte payload. Reported,
   not edited; the retained rows carry no hex body for 363, so the length value is stated nowhere.
   Decision asked: gate it out, or leave it pending evidence.
4. **No descriptor permission granted, no DG-01…DG-04 result bypassed, no resolver guard relaxed, no
   production list pre-filled in scratch or otherwise.**
5. **Room, gameplay and post-Lobby systems are out of scope for this milestone** (Scope Correction §2).

## 6. Authority B — the live Client session, with its bounds stated before it is run

Requested scope, minimal and reversible:

* one server start on this tree, **after** the owner's decision on §2, with the approved set compiled in;
* the owner drives the real Client R187237 through login → character flow → Lobby; Qoder does not automate,
  log into, or act as the client, and does not touch Anti-Cheat;
* protocol capture on (`ProtocolDump`, schema v4) so the same pass records the two unknown reply bodies, and
  the redaction rules already shipped in Increment 9J stay in force — **no credentials are captured,
  computed, hashed or published**; no account name appears in any report;
* the observation is written to `reports/Task12/Task13/` as evidence: which screen the client reached, which
  frames the server answered, which it did not;
* **databases, stated exactly because §7 forbids this campaign from touching them**: a real login is served
  by the shipped server reading and writing its own account tables, so authorizing the session is also
  authorizing that inherent data access — which is why this request names the server's own access rather than
  pretending a Lobby session can be run against nothing. What Qoder will not do, with or without this
  authorization, is change a schema, edit or insert rows by hand, run a SQL statement outside the shipped
  code path, or modify anything under `database/` (also a standing rule of this project, and none of it is
  needed to see the Lobby screen).
* rollback is two files and four lines: both `Conf` gates back to `false`, both lists back to the empty
  initializer — which is exactly the state every suite in this campaign has been testing in, and
  `run_increment23_acceptance.sh` re-proves it;
* if a single pass does not reach Lobby, each further pass reuses this same authorization and is reported;
  the campaign does not treat one "yes" as a blanket for unbounded experimentation.

What the campaign will **not** do with it: no live test before the owner answers, no client automation, no
credential handling, no push, no gate opened by editing a shipped file first and asking afterwards.

## 7. What each answer buys, stated so nothing is over-promised

| owner answer | what this campaign then does | what is still not proven |
|---|---|---|
| RX six only | re-measure the burst, rebuild, hand back the armed tree; 8 gated replies become reachable | the two replies land on wires the client reads as disconnect/nothing (§3); Lobby still unseen |
| RX six + TX two (§2) | same, plus the two replies move to 377/71 | the two reply **bodies** are still unverified (§8); Lobby still unseen without a session |
| + live session authorized | run it, record which screen was reached, and stop at Lobby per Scope Correction §2 | Room/gameplay, which this milestone must not claim |
| refuse everything | the campaign returns to offline work it can do without authority and says so; **Lobby is not reachable and will not be claimed** | everything client-visible |
| approve a subset | implement exactly that subset; nothing is quietly widened | the rows left out |

## 8. The two unknown bodies, and why they are a session and not a tool

`GAME_OPTION_GET_ACK` (`815 → 377`) and `GET_AVATAR_ACK` (`1555 → 71`) have documented **name and field
signature** in the client CSV (§3) but no byte-verified body. The retained corpus holds **176** server→client
rows with recorded bytes and **none** of them is either reply on either wire, and the capture cap is
**65536** (`bin/settings.ini:37`), so these replies fit in one row. The gap is a session, not instrument
capability — and the session in §6 closes both bodies in the same pass. The campaign will not invent the
bodies, and per §5 of the Master Task will not re-analyse them without new evidence.

## 9. Answer form — one message is enough

> RX six (digest `2e7cb3af…db606`) — approve / refuse / subset:
> TX two (digest `d11adacf…be293b`) — approve / refuse / subset:
> `111→720` (digest `511a837d…4702`) — approve / refuse:
> `71→914` Divination stays excluded — acknowledged / propose different set:
> `858→653` permanent generator NOTE — accept / require the manifest-derivable-only five:
> `363` hazard — gate it out / leave pending evidence:
> live Client session per §6 (bounds included) — authorize / refuse:
> the session's inherent server-side data access, as §6 scopes it — acknowledged / must be re-scoped:
> capture during that session for the two reply bodies — yes / no:

## 10. Verification level of everything asserted here

Level 1 (source read line by line), level 2 (synthetic: 24 + 31 + 26 checks) and level 3 (regression: the
full runner sweep and 9 + 28 mutation controls that go red when any cited fact moves). **Not level 5, 6 or
7**: no server or client has been started, no R187237 behaviour observed by this campaign, and no playable
session exists. **R187237 does not reach the Lobby today, and nothing in this packet claims otherwise** —
which is exactly why §6 asks for the session authorization instead of a stronger-sounding register.

## 11. Recommendation

Approve RX six + TX two as one digest-pinned set (§2), accept the `858 → 653` NOTE rather than lose the
game-option read, decide `111 → 720` and `363` on their own lines, and authorize §6's single live pass with
capture in the same message — because the activation only produces Lobby-relevant evidence if someone
looks at the client, and the two unknown bodies close only in that same pass.

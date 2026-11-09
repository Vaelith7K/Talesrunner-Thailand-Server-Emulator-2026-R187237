# Task 12 — Increment 6: Protocol Surface Closure (Room / Akka / LBS / Community)

Date: 2026-11-09
Continues from Increment 5 (`Task12_Increment5_Report.md`). No Recovery was redone, no Export `.md`
was re-read as a source of truth, and the TX collision (`1555 → 71` / `71 → 914`) was **not**
re-investigated — it stays closed with its B-11/B-12 sub-blockers and its "answer: wire 71,
NAME_MATCHED only" verdict.

Scope of this increment: close the protocol-surface holes B-05…B-10 by proving, per layer, the
Opcode / Namespace / Direction / Envelope / Serialization Contract, and stating explicitly what
still lacks evidence.

Constraints honoured (all re-checked after build, §10): `EnableRxTranslation=false`,
`EnableTxTranslation=false`, `ApprovedRxEntries`/`ApprovedTxEntries` empty, no runtime consumer added
for the offline catalog, no login experiment, no server started for client testing, no `Opcodes.cs`
value change, no anti-cheat change, no TX-resolver semantics change, no TX chain-guard change, no
approved-architecture change, **no invented evidence**, and no new serializer / message contract.

Verification entry points used in this report:
- `bash tools/run_rx_acceptance.sh` → 46 PASS / 0 FAIL / EXIT 0
- `bash tools/run_descriptor_acceptance.sh` → 30 PASS / 0 FAIL / EXIT 0
- `bash tools/run_tx_collision_proof.sh` → 32 PASS / 0 FAIL / EXIT 0 (Increment 5 suite, unchanged)
- `bash tools/run_protocol_surface_acceptance.sh` → 62 PASS / 0 FAIL / EXIT 0 (new this increment)
- `"Program Files (x86)/Microsoft Visual Studio/18/BuildTools/.../MSBuild.exe" TR_SERVER.sln -t:Rebuild -p:Configuration=Release -nologo` → EXIT 0, all six `bin/*.exe` 2026-11-09 11:47
- `node tools/room_authored_opcode_audit.js` → reproducible Room-authorship measurement (§6/B-13)

---

## 1. B-05 … B-10 Closure Matrix

Definitions taken from the canonical register [reports/Task11_7/Task11_7_Blocker_Register.csv](file:///D:/TRTH_SERVER_20261028-main/reports/Task11_7/Task11_7_Blocker_Register.csv).
Statuses use the Increment-1…5 vocabulary only; **no UNKNOWN was promoted by inference.**

### B-05 — target body layouts unproven (CSV `Wire` column is a signature only)

| Field | Finding |
|---|---|
| Must be proven | Field-level layout the **R187237 client** expects on target wires (1456, 2050, 983, 653, 190, 815, 1004) and sends on target RX wires |
| Source file / method | Server-side truth only: serializers under `AgentServer/AgentServer.Packet.Send/*_Ack.cs` (e.g. [GameOptionGetAck.cs:14-19](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/GameOptionGetAck.cs#L14)) and readers in [ClientConnection.cs:476](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L476) `switch ((Opcodes)num)` |
| Ingress / egress | RX-01 [:423-:425](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L423) / TX-01 [:245-246](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L245) |
| Protocol / Namespace / Direction | Client-facing, `OuterGameProtocol`, both RX and TX |
| Actual opcode / envelope | 2-byte LE opcode at wire offset 0, then body |
| Serialization boundary | `PacketWriter` field writes → `NetPacket.ToArray()` → `EncryptPacket` |
| Evidence held | server-side serializer layout (R186632 semantics); capture lengths only (`opcodes_seen.tsv`) |
| Evidence missing | target client field layout for the wires above |
| Status | **UNKNOWN** (unchanged). Server side of 653 and 1555/71 is SourceVerified-as-emit-shape, not client-layout proof |
| Closable from Source? | **NO** — needs external target-client evidence; per Increment 5 rule the CSV `Wire` prefix column is disqualified as body proof |
| New sub-finding | B-14: dump truncation (`hexMax = 256`) hides exactly the two bodies this blocker needs (1004 = 734 B, 1200 = 23,846 B) — see the B-14 entry below |

### B-06 — LBS relay producer unknown

| Field | Finding |
|---|---|
| Must be proven | who produces the bytes LBS relays, namespace provenance, whether LBS translates |
| Source file / method | producer side: [AgentServer/AgentServer/LBServer.cs:27](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/LBServer.cs#L27) `_lbserver = ActorSelection(LBSPath)`, [:100-103](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/LBServer.cs#L100) `Receive(NetPacket np) → _lbserver.Tell(np.ToArray())`, [:159-162](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/LBServer.cs#L159) `Receive(byte[] np) → ServerStatus.ServerActor.Tell(np)`; LBS side: [LoadBalanceServer/AgentServer.cs:63-68](file:///D:/TRTH_SERVER_20261028-main/LoadBalanceServer/LoadBalanceServer/AgentServer.cs#L63) `byte[]` fan-out to `_agentClients` (registered at `:15-27`) |
| Ingress | [LoadBalanceServer/.../ClientConnection.cs:37-51](file:///D:/TRTH_SERVER_20261028-main/LoadBalanceServer/LoadBalanceServer.Network.Conn/ClientConnection.cs#L37) (4-byte LE length, verbatim `BlockCopy`) |
| Egress | [:65-68](file:///D:/TRTH_SERVER_20261028-main/LoadBalanceServer/LoadBalanceServer.Network.Conn/ClientConnection.cs#L65) `packet.Compile()` on LBS's **own** socket |
| Protocol / Namespace / Direction | two surfaces: `LBSOpcodes` (client-facing, on LBS's own port 9500, both directions) and **verbatim relay** of the game protocol (no namespace of its own) |
| Actual opcode | `LBSOpcodes.cs:3-7` = `HASH_CHECK_REQ=1`, `HASH_CHECK_ACK=2` only; [:78-79](file:///D:/TRTH_SERVER_20261028-main/LoadBalanceServer/LoadBalanceServer.Network.Conn/ClientConnection.cs#L78) accepts 1, everything else → "Unhandle opcode" log |
| Serialization boundary | 4-byte length framing only — **no CRC on this path** (grep for `CheckSum`/`crc` in the LBS connection file returns nothing, unlike the Relay UDP path); body never re-serialized |
| Evidence held | full source path, both directions, framing, the 2-value namespace |
| Evidence missing | deployed `NetMsg.LBS`/binary identity vs this repo + one live relay capture |
| Status | **SOURCE_VERIFIED** (was UNKNOWN) — with residual deployment/capture evidence |
| Closable from Source? | **PARTIALLY** — producer is now proven from source; the blocker's own old citation [LoadBalanceServer/LoadBalanceHandler.cs:21](file:///D:/TRTH_SERVER_20261028-main/LoadBalanceServer/LoadBalanceServer/LoadBalanceHandler.cs#L21) is **dead code** (zero references outside its own file) **and describes a different framing** — a 2-byte LE length at offset 2, whereas the live client path uses a 4-byte length. It must be retired from the register |

### B-07 — no per-connection protocol profile carrier; reload semantics unknown

| Field | Finding |
|---|---|
| Must be proven | a profile carrier exists, is bound per connection, and reload behaviour is defined |
| Source file / method | [ClientConnection.cs:68](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L68) `public ProtocolProfile Profile;`, [:90](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L90) `Profile = ProtocolProfile.Create(...)`, [ProtocolProfile.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs) |
| Ingress / egress | RX-01 `:425`, TX-01 `:246` — the only two consumers |
| Protocol / Namespace / Direction | `AgentServer / OuterGameProtocol / RX+Tx` (profile is direction-split by construction) |
| Actual opcode | n/a (carrier) |
| Serialization boundary | profile holds resolved `ushort→ushort` maps built once at boot from `Conf` + approval lists |
| Evidence held | gates read in `Boot()` before the listener is created → settings snapshot; profile is immutable per connection ⇒ reload affects **new connections only** |
| Evidence missing | none for the carrier itself |
| Status | **SOURCE_VERIFIED / CLOSED from source** (was CONFIRMED-gap) |
| Closable from Source? | **YES** — already implemented in Task 12 Increment 1/2; nothing left to design |

### B-08 — liveness chain depends on unreachable LIVE_MSG

| Field | Finding |
|---|---|
| Must be proven | what refreshes `LastPingTime`, under which opcode, and whether timeout can fire |
| Source file / method | only three writers of `LastPingTime`; refresh happens under **logical** 1129 and 716 at [ClientConnection.cs:648-655](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L648) |
| Ingress | RX-01 `:423-425` |
| Egress | none required (`LIVE_MSG` has no ACK; `TcpLiveMsgAck` is dead — C-03) |
| Protocol / Namespace / Direction | client-facing, `OuterGameProtocol`, RX (`1761 → 1129`, `217 → 716`) |
| Actual opcode | raw 1761 / 217; logical 1129 / 716 |
| Serialization boundary | case bodies read nothing but the opcode (3-byte packets) |
| Evidence held | writer enumeration; captures show raw 1761 and 217 currently falling to "ignored" and no 1287 ACK; the server-side timeout is **disabled in the shipped deployment** — [bin/settings.ini:22](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L22) `EnableTimedOutCheck=false` (read at [Form1.cs:637](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L637), gates the check at `:599`, default `true` in [Conf.cs:176](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L176)) **and** the timer body `SocketTimeoutCheck()` at [Form1.cs:677-679](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L677) is empty |
| Evidence missing | a post-translation live capture proving 1761/217 arrive and refresh |
| Status | **SOURCE_VERIFIED for the source half / risk currently deferred**; the disconnect risk itself remains **capture-dependent**, not verified |
| Closable from Source? | **PARTIALLY** — the "premature timeout" failure mode is provably inert today because the timeout check is disabled; closing the *dependency* needs a live capture, which requires a login run that is **not** approved in Task 12 |

### B-09 — Community forwarded inner payload namespace opaque

| Field | Finding |
|---|---|
| Must be proven | Community envelope/namespace from source; whether `remain` body is parsed or relayed opaquely; where its opcode lives |
| Source file / method | [ClientConnection.cs:147-159](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs#L147) `ReadLEUInt32(); short num = ReadLEInt16(); switch ((eCommunityAgentOpcode)num)`; [CommonHandle.cs:54-55, 80-81](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Packet/CommonHandle.cs#L54) read `length` then `remain`; [:82](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Packet/CommonHandle.cs#L82) `remain[0]==18 && remain[1]==0`; [:102](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Packet/CommonHandle.cs#L102) `inner == 7||11||33||34`; [:122](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Packet/CommonHandle.cs#L122) `inner == 8` |
| Ingress | [:147-159](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs#L147) (opcode at wire offset **8**, i.e. after a 4-byte length + 4-byte header — see `:65` framing) |
| Egress | [:130-139](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs#L130) `packet.Compile()`, `op = wire[8] | wire[9]<<8` |
| Protocol / Namespace / Direction | outer: `eCommunityAgentOpcode` (`enum : short`, `LOGIN_REQ=2`, `FORWARD_MULTI_REQ=6`, `FORWARD_ONE_REQ=7`, `CHECK_GIFT_REQ=18`), RX+TX; inner: unknown namespace, relayed |
| Actual opcode | outer 2/6/7/18; inner tested only as **raw literals** 7/8/11/18/33/34 |
| Serialization boundary | `NP_0x07(nick, remain)` / `NP_0x08(nick, remain)` write `remain` verbatim — no field decode anywhere in the process |
| Evidence held | transport, framing, outer namespace, dispatch, egress, verbatim re-send; and the **negative** proof that there is no Agent↔Community transport at all in this repo |
| Evidence missing | the inner payload's namespace and field layout |
| Status | outer **SOURCE_VERIFIED**; inner **UNKNOWN** (unknown **by evidence**, not by omission — the inner numbers are never cast to an enum in the source, so the source itself cannot name them) |
| Closable from Source? | **NO** for the inner surface |

### B-10 — numeric diagnostic gates and dump truncation

| Field | Finding |
|---|---|
| Must be proven | every numeric gate on the RX/TX path: raw-fed or logical-fed, and whether truncation hides body fields |
| Source file / method | [ClientConnection.cs:427](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L427) `wire != 322 && wire != 1254`; [:431](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L431) `wire == 1 \|\| num == 1`; [:435](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L435) `wire >= 8192`; [:443](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L443) pre-login whitelist on `num`; [:1806](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1806) `PackedAckMap.TrySendEmptyAck(..., wire, ...)` vs [:1810](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1810) `LobbyUnhandledHandle.TryHandle(..., num, ...)`; [ProtocolDump.cs:23,33](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L23), [:49](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L49), [:61-71](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L61), [:77](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L77), [:121](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L121), [:189-191](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L189) |
| Status of each gate | `:427` RAW (misses a remapped 322/1254); `:431` hybrid (both); `:435` RAW — **benign today**, max R187237 wire is 2498; `:443` TRANSLATED (correct); `:1806` RAW (B-02); `:1810` TRANSLATED; `ProtocolDump.cs:49` mixes raw `wire` with logical `server` and none of 322/699/648 exists in the target table → live rows never fire; `SeenWires.Add(wire)` dedupes on RAW; `hexMax=256` default truncates; `NameOf` reads `tools\trgame_client_opcodes.tsv`, **which does not exist** → every `name` column is `?` |
| Evidence missing | none for the enumeration; closing requires a code change (out of Task 12 approval) plus full-body capture |
| Status | **SOURCE_VERIFIED enumeration / CONFIRMED-gap remains open as a defect list** |
| Closable from Source? | The audit is source-closable (done). The fixes are **not** approved work in Task 12 → logged as B-10 open items |

### New blockers opened by this increment (not previously in the register)

- **B-13 — Room-authored client-facing opcodes are outside the manifest's authorship.** RoomServer
  keeps its own copy of the client `Opcodes` enum and writes client packets that reach the Agent TX
  hook. Live divergence: `eServer_LEVEL_UP_ME_ACK` Room = **1375** vs Agent = **498**
  ([RoomServer.Structuring.Opcode/Opcodes.cs:323](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs#L323)
  vs [AgentServer Opcodes.cs:331](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L331)).
  1375 is neither a TX key nor a TX target in `R187237OpcodeTable` (asserted by the suite), while
  [csv:1366](file:///D:/TRTH_SERVER_20261028-main/csv/trgame_unpacked_opcode.csv#L1366) assigns 1375 to `eServer_RAINBOWLEAGUE_SEARCHING_CANCEL_ACK` → a wrong-dispatch
  exposure that exists **independently of translation**. Latent second case: `eServer_GET_EXP_ACK`
  Room = 1920 → CSV name `eRoom_AIR_SHIP_FISHING_REGION_UPDATE_NOTIFY`. Status: divergence
  **SOURCE_VERIFIED**, target meaning **NAME_MATCHED**. Closable from source for the *list*; the
  *decision* (re-key Room's copy, or route Room-authored packets through an author-aware TX map) is
  a design decision, not an evidence gap.
- **B-14 — diagnostics cannot capture the bodies B-05 needs.** `hexMax = 256` (default,
  [ProtocolDump.cs:71](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L71))
  truncates the two longest login-path payloads — `1200` S→C len **23,846** and `1004` C→S len **734**
  ([bin/Logs/Agent/opcodes_seen.tsv:9 and :27](file:///D:/TRTH_SERVER_20261028-main/bin/Logs/Agent/opcodes_seen.tsv#L9))
  — and the missing `tools\trgame_client_opcodes.tsv` makes every `name` column `?` in the very same
  rows. Closable only by a (currently unapproved) diagnostics change plus a capture run.

Design gaps DG-01…DG-04 are in §6.

---

## 2. Agent ↔ Room call flow (two different protocol surfaces)

### 2.1 Envelope

Every Agent↔Room message is an Akka **byte payload whose first 2 bytes are a little-endian opcode**,
written by `PacketWriter.WriteOP` (`Convert.ToInt16`), i.e. the same envelope convention as the
client protocol but in a **different namespace** (`NetMsg.Room.RMProtocol`, a compiled enum in
`packages/NetMsg.dll` with **underlying type `byte`**, max member 39). Proven by reflection in the
suite: `RMProtocol.AG_TO_RM_TO_User = 22`, `AG_TO_RM_TO_User_OnlyMe = 38`, `RM_TO_User = 3`, max
value 39 — so this namespace can never produce a ≥8192 value, and its numbers are unrelated to the
client `Opcodes` numbers.

### 2.2 Creation → send → receive → dispatch

| Step | Site |
|---|---|
| Agent creates envelope | `new AG_TO_RM_TO_User(Session, ID, packet)` at [AgentServer.Structuring/NormalRoom.cs:77-83](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring/NormalRoom.cs#L77) (`.ToArray()` → byte[]), `BroadcastToMe` → `AG_TO_RM_TO_User_ME` at `:85-91` |
| Agent creates envelope (typed) | `new RM_Packet(...)` at `AgentServer.Packet/GameRoomHandle.cs:150,173` and `AgentServer.Packet/TowerEvent.cs:27,40,53` |
| Send (which actor/serializer) | [ServerStatus.cs:59-70](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring/ServerStatus.cs#L59) `ToRoomServer(NetPacket, id) → value.Tell(np.ToArray())`; [:72-83](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring/ServerStatus.cs#L72) `ToRoomServer(RM_Packet, id) → value.Tell(np)` (63 call sites; the 2 overloads above are the only definitions) |
| Room receives | [RoomServer/AgentServer.cs:54-58](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer/AgentServer.cs#L54) `Receive(byte[])` → `BlockCopy` → `HandlePacket(Sender, array)`; [:42-45](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer/AgentServer.cs#L42) `Receive(RM_Packet req)` → `Handle_RoomPacket(req.Session, req.data)` (**single caller**) |
| Room dispatch | [:80-85](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer/AgentServer.cs#L80) `short num = packetReader.ReadLEInt16(); switch ((RMProtocol)num)` |
| Envelope → user | [:130-134](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer/AgentServer.cs#L130) `AG_TO_RM_TO_User` → `Handle_Agent_To_RoomUser`, `_OnlyMe` → `Handle_Agent_To_RoomUser_Me` |
| Relay of client bytes | [:537-547](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer/AgentServer.cs#L537) read Session (LEInt32), **skip** RoomID, read `length` (LEUInt16), `ReadByteArray(length)`, `room.BroadcastToAll(np)` **verbatim** |
| Inner-room wrapper | [:161-165](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer/AgentServer.cs#L161) `packetReader.Offset = 2; if (num == (short)eRoomAgentProtocol.eRoomAgentProtocol_WRAP_ROOM_REQ)` and [:567-570](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer/AgentServer.cs#L567) `reader.ReadLEInt16(); switch ((RoomOpcodes)reader.ReadLEInt16())` |

The Room-side consumer that Task 11 recorded as "not located" **is** located: the two `Receive`
overloads above. That closes the missing half of B-03's evidence.

### 2.3 Outer envelope vs inner payload — where conversion happens

`eRoomAgentProtocol_WRAP_ROOM_REQ = 10017` occupies the **same 2-byte envelope field** as
`RMProtocol`. Because `RMProtocol` is byte-underlying, 10017 matches no `case`, and dispatch
continues to the numeric re-test at `:162`; the **inner** opcode is a *separate* 16-bit field at
offset 4 read as `RoomOpcodes`. Therefore:

- **Opcode conversion happens after (de)serialization of the envelope, and only on the inner field**
  for wrapped traffic. There is no translation of the envelope opcode anywhere — it is an internal
  wire, not a client wire.
- **Agent TX/RX hooks are NOT involved** on Agent→Room→(broadcast) traffic: `EncryptPacket` is only
  on the client egress path. Room's `BroadcastToAll(np)` re-sends Agent-authored client bytes into
  Room-internal fan-out, not back into the TX hook.
- **Client-facing opcode ≠ internal Room opcode.** They are different protocol surfaces: different
  namespaces, different width semantics (client 16-bit dense-to-2498; `RMProtocol` byte/≤39),
  different dispatch sites, and different trust (only the client surface is encrypted + hooked).

### 2.4 The one path where Room-authored traffic **does** reach the client TX hook

[RoomServer.Structuring/Account.cs:240-250](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer.Structuring/Account.cs#L240)

```csharp
public void SendAsync(NetPacket packet)
{
    byte[] bytes = packet.ToArray();               // :242  opcode already inside, bytes 0..1
    ...
    AgentConnect.Tell(bytes);                      // :249  Agent actor receives raw client bytes
}
```

`AgentConnect` is the Agent connection actor (`Sender` captured at `RoomServer.Packet/GameRoomHandle.cs:369`),
so those bytes enter `ClientConnection.SendAsync(byte[])` → `EncryptPacket` → `Profile.Tx.Resolve`
and are translated **producer-blind**. Combined with §6/B-13 this is the reason the manifest must be
understood as *Agent-authored only*; the audit script measures that surface (71 names / 99 `WriteOP`
sites) rather than assuming it.

---

## 3. Akka serializer contract

| Item | Finding | Evidence |
|---|---|---|
| Repo-side serializer configuration | **none exists** — no `serialization-bindings`, no `serializer` block anywhere in the repo HOCON | grep over `AgentServer/AgentServer/Form1.cs:499`, `RoomServer/RoomServer/Form1.cs:298`, `LoadBalanceServer/.../Program.cs:57`, all `.ini`/`.conf` |
| Effective binding (defaults) | `System.Byte[] → "bytes"` = `Akka.Serialization.ByteArraySerializer`, identifier **4**, verbatim copy; `System.Object → "json"` = `NewtonSoftJsonSerializer`, identifier **1** | shipped `Akka.Configuration.Pigeon.conf` inside `bin/bin/Akka.dll`, read by reflection in `PropertyHolderProbe()` (suite section 5) |
| `serialize-messages` | **off** ⇒ messages are not re-encoded for immutability; cross-process traffic is serialized, local `Ask`/`Tell` is not | same resource |
| Message type → serializer mapping | envelope types (`AG_TO_RM_TO_User`, `RM_Packet`, …) and raw `byte[]` are what crosses the boundary; `byte[]` uses the identity serializer, everything else uses JSON by field name | `ServerStatus.cs:59-83`, `RoomServer/AgentServer.cs:42-58` |
| Serialized envelope layout | **not changed by the serializer**: the 2-byte LE envelope opcode written by `PacketWriter.WriteOP` stays at offset 0 inside the `byte[]` payload | `ClientConnection.cs` (Agent) + `RoomServer/AgentServer.cs:83-85` reading offset 0 |
| Deserialize entry point | the two `Receive(...)` delegates above | `RoomServer/AgentServer.cs:42,54` |
| Version/compatibility assumptions | Newtonsoft JSON is field-name based and assembly-qualified-type-lenient, but **not proven** here; the repo ships identical `NetMsg.dll` bytes in `packages/`, `bin/bin/` (hash-equality asserted) — a single-machine deployment; **other hosts unproven** | file-hash comparison in the suite; `RM_Packet.data` is the **only** `byte[]`-typed member in the entire NetMsg assembly (`lbsWithBytes == 1`) |
| Where opcode/message type is encoded | opcode: `PacketWriter.WriteOP` (offset 0 of the byte payload). Message type: **not** encoded in a manifest for `byte[]`; only JSON messages carry a .NET type header | `ProtocolEvidence`/`R187237OpcodeTable` are unrelated to Akka |

**Conclusion:** the Akka layer never re-encodes opcodes, so envelope opcodes are safe from TX-hook
interference — but the *manifest/type resolver* behaviour for `RM_Packet`/POCO traffic is
**UNKNOWN at the level of "is it stable across separately-deployed binaries"**. Class/method needed
to prove it further: `Akka.Serialization.NewtonSoftJsonSerializer` (`ToBinary`/`FromBinary`,
`TypeHandling`) plus the deployed `NetMsg.dll` version identity on the Room host. **No serializer was
created and no message contract was changed.**

---

## 4. LBS relay flow (end-to-end)

```
Agent serializers (client-facing ACK bodies, Agent namespace)
   └─ AgentServer/AgentServer/LBServer.cs:27   _lbserver = ActorSelection(LBSPath)   [ActorSelection to LBS "AgentClient"]
        └─ LBServer.cs:100-103  Receive(NetPacket np) → _lbserver.Tell(np.ToArray())        (byte[] payload)
             └─ Akka  byte[] → ByteArraySerializer (id 4, verbatim)   [HOCON Program.cs:57, remote port Conf.LBSLocalPort, actor "AgentClient" at :60]
                  └─ LoadBalanceServer/AgentServer.cs:63-68  Receive(byte[] np) → foreach _agentClients.Tell(np)   (fan-out bus, registration at :15-27)

client socket 9500 (LoadBalance.cs:12-18  Tcp.Bind + Connected → Register(new ClientConnection))
   └─ LBS ClientConnection.cs:37-51   4-byte LE length, body BlockCopy verbatim
        └─ :75-79  ReadLEUInt32() discarded; ReadLEInt16() == LBSOpcodes.HASH_CHECK_REQ ?
             ├─ yes → CommonHandle.Handle_0x01 (:10-26) → HashCheckOK (:14-31) / HashCheckFail  → :65-68 packet.Compile() on 9500
             └─ no  → "Unhandle opcode" log only (:81-89)     — LBS relays nothing to the client

return leg to the Agent:  LBServer.cs:159-162  Receive(byte[] np) → ServerStatus.ServerActor.Tell(np)
                          → Agent client connections → EncryptPacket → Profile.Tx.Resolve  (the TX hook lives here, never in LBS)
```

| Question | Answer | Source |
|---|---|---|
| Producer | the Agent's own serializers (no LBS-authored client protocol beyond `HASH_CHECK_*`) | `AgentServer/AgentServer/LBServer.cs:100-103` |
| Consumer | LBS for `HASH_CHECK_REQ`; otherwise the Agent's own handlers after the return leg | `ClientConnection.cs:75-79`, `LBServer.cs:159-162` |
| Relay protocol | 4-byte LE length + verbatim body (client socket); `byte[]` fan-out over Akka (Agent bus) | `ClientConnection.cs:37-51`, `AgentServer.cs:63-68` |
| Are original opcodes preserved? | **yes** — LBS reads only to classify, never rewrites bytes 0..1 | `:75-79` |
| Is anything translated? | **no** translation exists in this process | whole-process grep |
| Client Packet / Internal Message / Wrapper? | three surfaces: `HASH_CHECK_REQ/ACK` = **Client Packet** (LBS's own socket, own namespace); `AgentToLBSRequest`/`AccountCheckRequest`/… = **Internal Message** (typed, `NetMsg.LBS`); relayed `byte[]` = **Wrapper/bus payload** | `LBSOpcodes.cs:3-7`, `AgentServer.cs:15-68`, `Program.cs:60` |
| Does traffic pass the Agent TX/RX hook? | **No.** LBS egress is its own `Tcp.Write` on 9500; the bus legs are Akka `Tell`. Only when the Agent itself sends does `EncryptPacket`/`HandleReceived` run | `:65-68`, `LBServer.cs:159-162` |
| Can LBS change body/envelope? | body: no. envelope: never. `HASH_CHECK_ACK` is the only packet whose body LBS composes (server IP + chosen Agent port + flag) | `:37-51`, `:65-68`, `HashCheckOK.cs:14-31` |

Residual for B-06 (external): deployed `NetMsg.LBS` binary identity + one live relay capture.

---

## 5. Community protocol boundary

| Question | Answer | Source |
|---|---|---|
| Entry point | `Tcp.Received` framing with 4-byte LE length; `BitConverter.ToInt32(array, num)` | [ClientConnection.cs:60-70](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs#L60) |
| Ingress dispatch | `ReadLEUInt32(); short num = ReadLEInt16(); switch ((eCommunityAgentOpcode)num)`; cases `LOGIN_REQ / FORWARD_MULTI_REQ / FORWARD_ONE_REQ / PING_REQ / PROFILE_REQ / CHECK_GIFT_REQ` | [:147-172](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs#L147) |
| Exit point | `packet.Compile()` → `Tcp.Write.Create`, opcode re-read at **wire offset 8** for the interceptor only | [:130-139](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs#L130) |
| Envelope + namespace provable? | **yes**: `eCommunityAgentOpcode` is `enum : short` — `IGNORE_0=0, LOGIN_REQ=2, IGNORE_4=4, FORWARD_MULTI_REQ=6, FORWARD_ONE_REQ=7, FORWARD_ONE_ACK=7, FORWARD_OFFLINE_ACK=8, PING_REQ=9, IGNORE_12=12, PROFILE_REQ=14, PROFILE_ACK=15, CHECK_GIFT_REQ=18`; a sibling `eCommunityAgentProfile` (`SET_PROFILE_REQ=2`/`SET_PROFILE_ACK=2`, `GET_MY_PROFILE_REQ=3`, `GET_BY_NICK_REQ=11`) also exists | [eCommunityAgentOpcode.cs:3-30](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Structuring.Opcode/eCommunityAgentOpcode.cs#L3) |
| Body parsed or relayed opaquely? | **relayed opaquely**: `short length = ReadLEInt16(); byte[] remain = ReadByteArray(length)`, then `ns.Write(remain, 0)` verbatim in `NP_0x07` (`FORWARD_ONE_ACK`) / `NP_0x08` (`FORWARD_OFFLINE_ACK`) | [CommonHandle.cs:54-64, 80-92](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Packet/CommonHandle.cs#L54); [NP_0x07.cs:11-13](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Packet.Se/NP_0x07.cs#L11), [NP_0x08.cs:11-13](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer.Packet.Se/NP_0x08.cs#L11) |
| Opcode in outer packet or inner payload? | outer opcode at offset 8 (this framing); inner discriminator at `remain[0..1]` read as a **raw ushort literal** (`18`, `7/11/33/34`, `8`) and **never** cast to any enum | `:82`, `:102`, `:122` |
| Number-reuse hazard (why namespace scoping is mandatory) | the inner literals **7 and 8** numerically collide with the **outer** `FORWARD_ONE_REQ=7` / `FORWARD_OFFLINE_ACK=8` inside the same process, at different payload positions; `CHECK_GIFT_REQ=18` (outer) also equals the inner literal `18` | as cited above |
| Unprovable boundary | the inner payload namespace, its field layout, and whether those literals are the same numbering the R187237 client uses → **UNKNOWN** | — |
| Agent ↔ Community transport | **none exists in this repo** (no actor/socket pair between the two processes) | negative grep |

No inner opcode or body layout was inferred from packet names; the six raw literals above
(7, 8, 11, 18, 33, 34) are reported exactly as they appear in the source, and are **not** evidence of
a namespace.

---

## 6. Multi-unit register / descriptor coverage

### 6.1 What the structures already support (proven, not asserted)

`ProtocolMappingDescriptor` carries `Process + Namespace + Direction + RawWire + Logical` and
`MappingAdmissionCatalog` is constructed per scope and excludes anything else
([MappingAdmissionCatalog.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs)).
The new suite proves all six required separations against **real** enum values:

| Requirement | Proof |
|---|---|
| Client-facing vs Agent-internal vs Room-internal vs LBS vs Community | distinct namespaces instantiated as descriptors and admitted only in their own scope (`AG_TO_RM_TO_User`, `eRoom_UPDATE_AVATAR_INFO`, `LBSOpcodes.HASH_CHECK_ACK`, `eCommunityAgentOpcode.LOGIN_REQ`, `RMProtocol`) |
| Outer envelope vs inner payload | section 4 fixtures: envelope (`RMProtocol`) and inner (`RoomOpcodes`) descriptors in different namespaces, both excluded from the outer resolver |
| Different namespaces never share a mapping | 7 foreign-namespace descriptors → `ScopeExcludedCount == 7`, `AdmittedCount == 1` |
| Cross-namespace number reuse is real | `eServer_LOGIN_OK_ACK == 2` **and** `eCommunityAgentOpcode.LOGIN_REQ == 2`; `LBSOpcodes.HASH_CHECK_ACK == 2` → prefix/name matching alone would collide |
| Name match alone cannot pass admission | `EvidenceClass.NameMatched` → `Candidate`, never `Admitted`, `ActivePairs == 0` |
| UNKNOWN has no activation permission | `EvidenceClass.Unknown`/`Conflict` → `Rejected`; `LoginPathRegister.All` has 28 descriptors with **0** `ActivationPermission` |
| Process isolation | Room-authored descriptor excluded from the Agent scope and counted |
| Direction isolation | RX `1800→1203` and the reversed TX pair cannot both resolve in one direction |
| No runtime activation | approval lists empty; `FromManifest(true)` → `Count == 0`; resolve is identity for 1555/71/914/1375/1920/2014 |

### 6.2 Design gaps found (reported, **not** fixed — architecture unchanged)

- **DG-01 — payload position / unit is not part of descriptor identity.** Two descriptors that differ
  only in *where* the number sits (envelope offset 0 vs inner offset 4) both `Admit`, produce
  `Collisions == 0`, and **duplicate into two identical `ActivePairs` entries**. Impact: a multi-unit
  register cannot express "this mapping applies only to the envelope field" as data; it would have to
  become resolver structure. Needs approval before change.
- **DG-02 — no AuthorProcess vs EmitProcess distinction.** `LoginPathRegister` hardcodes a single
  scope ([LoginPathRegister.cs:18-19](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L18)
  `Process="AgentServer"`, `OuterNamespace="OuterGameProtocol"`), so a packet **authored by Room**
  but **emitted by the Agent TX hook** has nowhere to be described. This is exactly B-13's structural
  cause.
- **DG-03 — the catalog chain guard is one-sided.** With `1555→71` and `71→914` co-present, the
  upstream descriptor is `Rejected` ("chain risk") but the downstream `71→914` is **`Admitted`** and
  is present in `ActivePairs`. Impact: activating only one side of a two-step chain is possible today.
  (Consistent with Increment 5's B-11; the guard was **not** modified.)
- **DG-04 — descriptor width is `ushort`-only** while real namespaces are narrower/wider:
  `RMProtocol` underlying `byte` (≤39), NS-04/NS-05 8-bit, NS-07 32-bit. A faithful multi-unit
  register needs a per-namespace width, otherwise an out-of-domain value is silently in-range.

### 6.3 Descriptors added this increment

**Zero.** Per the task rule ("add only descriptors with clear Source evidence"), none of the newly
audited surfaces yielded an additional **client-facing** RX/TX mapping that reaches
`SourceVerified/CaptureConfirmed + BodyVerified`: Room/LBS/Community numbers are internal or opaque
(§2–§5), and the B-13 divergence is a *wrong-value* finding, not an admissible mapping. They are
recorded as evidence and as acceptance-test fixtures in `tools/tests/` only. **No runtime consumer was
created for the offline catalog** (`MappingAdmissionCatalog` is referenced solely by
`AgentServer.Structuring.Opcode` and `tools/tests/*`, verified by grep; `tools/tests` is compiled by
no `.csproj`).

---

## 7. Source evidence index (SourcePath:Line)

Gates/state: [AgentServer/Conf.cs:210](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L210) `EnableRxTranslation=false`, `:219` `EnableTxTranslation=false`; settings read [Form1.cs:646-649](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L646) (both gates) and `:637` `EnableTimedOutCheck`; timeout gate `Form1.cs:599`, timer call `:607`, empty body `:677-679`; deployment value `bin/settings.ini:22`.
Agent RX: `ClientConnection.cs:423,424,425,426,427,431,435,443,476,1806,1810`. Agent TX: `:241-275` (`:245,:246,:252-256,:258,:260,:267`), egress sites `:216`, `:232`.
Room: `RoomServer/AgentServer.cs:42-45,54-58,80-85,130-134,161-165,168-172,537-547,567-570`; `RoomServer.Structuring/Account.cs:240-250`; `RoomServer.Packet/GameRoomHandle.cs:369`; `RoomServer.Structuring.Opcode/Opcodes.cs:38 (1920), :323 (1375)`; `RoomOpcodes.cs:159 (2014)`; `eRoomAgentProtocol.cs (WRAP=10017)`.
Agent→Room: `ServerStatus.cs:59-70,72-83,85+` (63 call sites); `NormalRoom.cs:77-83,85-91`; `GameRoomHandle.cs:150,173`; `TowerEvent.cs:27,40,53`; `FarmHandle.cs:469-470`, `AvatarLock.cs:57`, `FishingHandle.cs:209,233,330`, `Account.cs:604,628,661`.
Akka: `bin/bin/Akka.dll` → `Akka.Configuration.Pigeon.conf` (`"System.Byte[]" = bytes`, `"System.Object" = json`, `ByteArraySerializer = 4`, `serialize-messages = off`); HOCON `AgentServer/Form1.cs:499`, `RoomServer/Form1.cs:298`, `LoadBalanceServer/Program.cs:57`; `packages/NetMsg.dll` reflection (`RMProtocol` byte, `RM_Packet.data` the only `byte[]` member).
LBS: `LoadBalanceServer/Program.cs:56-61` (HOCON `Conf.LBSLocalPort`, actors "Client"/"AgentClient"); `LoadBalanceServer/LoadBalance.cs:12-18`; `LoadBalanceServer/Network.Conn/ClientConnection.cs:37-51,65-68,70-73,75-89`; `LBSOpcodes.cs:3-7`; `LoadBalanceServer.Packet/CommonHandle.cs:10-31`; `Packet.Send/HashCheckOK.cs:14-31`; `LoadBalanceServer/AgentServer.cs:15-27,63-68`; `AgentServer/AgentServer/LBServer.cs:27,100-103,159-162`; `bin/settings.ini:7-8` (9500 / 9600); `LoadBalanceServer/LoadBalanceHandler.cs:21` (**dead**, zero references, 2-byte framing).
Community (note the truncated project directory names, `…Network.C` and `…Packet.Se`): `Network.C/ClientConnection.cs:60-70,130-139,147-172`; `Packet/CommonHandle.cs:54-55,60,64,75,80-82,88,92,96,102,110,122`; `Structuring.Opcode/eCommunityAgentOpcode.cs:3-30`; `Packet.Se/NP_0x07.cs:11-13`, `Packet.Se/NP_0x08.cs:11-13`.
Relay: `RawUdpHost.cs:44,54-60,84-88,117-121,151-155`; `Network.Connection/ClientConnection.cs:28-29,32,47-52,59,92,122-144`; `Packet/UDPHandle.cs:112-122`; `Packet.Sen/Connect_04FF5804.cs:11-12`; `Structuring.Opcode/Opcodes.cs:6-18`; `Program.cs:77` (`InstallAgentServer` never called).
Diagnostics: `ProtocolDump.cs:23,33,49,61-73,77,86-87,121,175-180,189-191`.

---

## 8. External evidence still necessary

| # | Needed | Unblocks | Why source cannot supply it |
|---|---|---|---|
| E-1 | S→C capture of `GET_AVATAR_ACK` and `GAME_OPTION_GET_ACK` on R187237 (full bytes, not truncated) | B-05, B-12, and the "wire 71 vs 914" NAME_MATCHED → CAPTURE_CONFIRMED promotion | the emitted value is a client-layout question; CSV `Wire` is a disqualified prefix signature |
| E-2 | Field-level client body layout for wires 1456, 2050, 983, 653, 190, 815, 1004 | B-05 | offsets exist only inside the client binary |
| E-3 | Full-length dump of the two large payloads (1004 = 734 B, 1200 = 23,846 B) — requires the `hexMax`/tsv diagnostics change to be approved | B-14, then E-2 | current dump truncates at 256 bytes and names resolve to `?` |
| E-4 | `tools\trgame_client_opcodes.tsv` equivalent (client opcode name table for R187237) | B-10 (name column), B-13 target meaning | file is absent from this workspace |
| E-5 | One live capture of the `eRoomAgentProtocol_WRAP_ROOM_REQ` (10017) envelope + inner RoomOpcodes traffic | B-04 inner namespaces, NS-11 | NS-11's mapping role is *inferred* today |
| E-6 | Deployed `NetMsg.dll` / `Akka.dll` hashes **from the Room and LBS hosts** (not this machine) | B-06 residual, §3 compatibility | repo can only prove its own copies are identical |
| E-7 | Target client's Community inner-payload table | B-09 | inner numbers appear only as raw literals; no enum in source |
| E-8 | Live post-translation liveness capture (1761/217 arrival + `LastPingTime` refresh) | B-08 residual | requires a login run — **not approved inside Task 12** |

---

## 9. Acceptance tests and build results

New suite [tools/tests/ProtocolSurfaceAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/ProtocolSurfaceAcceptance.cs), runner [tools/run_protocol_surface_acceptance.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_protocol_surface_acceptance.sh) (Roslyn `csc.exe`, real enum values + provenance-labelled fixtures; NetMsg.dll copied next to the exe):

| Section | What it proves | Result |
|---|---|---|
| 0 surface inventory | 7 protocol namespaces read from real enums — outer Agent `Opcodes`, `eCommunityAgentOpcode`, `RoomOpcodes`, `eRoomAgentProtocol`, `LBSOpcodes`, Relay `Opcodes`, plus compiled-only `NetMsg.Room.RMProtocol` via reflection (byte underlying, max 39) | PASS |
| 1 process isolation | Room-authored descriptor excluded, counted, Agent pair survives | PASS |
| 2 namespace isolation | 7 foreign descriptors → 7 excluded, 1 admitted | PASS |
| 3 direction isolation | RX/TX pair cannot resolve in the wrong direction | PASS |
| 4 envelope vs payload + opaque inner | DG-01 duplicate finding; inner-namespace descriptor never reaches the outer resolver; opaque inner payload with `ActivationPermission=false` → `ActivePairs == 0` | PASS |
| 5 serializer boundary | `Pigeon.conf` byte[]→bytes id 4, json default, `serialize-messages = off`; exactly one NetMsg type carries `byte[]` | PASS |
| 6 duplicate/ambiguous/shared/chain | `ambiguous key 1555`, `shared target 71`, `chain risk` all reported; DG-03 one-sided guard observed | PASS |
| 7 evidence bar | NameMatched → Candidate; Unknown/Conflict → Rejected; identity → Candidate | PASS |
| 8 activation inertness | 28 descriptors, 0 permitted, all in one hardcoded scope (DG-02); lists empty; `FromManifest(true)` → 0 pairs; profile resolves identity | PASS |
| 9 Room-authorship (B-13) | 498 vs 1375, 140 vs 1920, 1375/1920 absent from manifest, CSV names at those wires | PASS |
| 10 RX/TX regression | TX single-pass, chain guard intact, RX resolves once | PASS |

Freshness re-run for this report: `46 + 30 + 32 + 62 = 170 PASS / 0 FAIL`, all four EXIT 0.
Build: full `TR_SERVER.sln -t:Rebuild -p:Configuration=Release` → **EXIT 0**, warnings only
(pre-existing CS0169/CS0414/CS0649 in RoomServer), all six exes rebuilt at 11:47.
Reproducible measurement: `node tools/room_authored_opcode_audit.js` → 71 Room-authored client-facing
names / 99 `WriteOP` sites / **1 live divergence** / 2 declared divergences / 0 manifest-unreachable.

---

## 10. Gate / approval state and remaining Task 12 criteria

Verified **after** the fresh Release build:

- `Conf.EnableRxTranslation = false` (`Conf.cs:210`), `Conf.EnableTxTranslation = false` (`:219`)
- `R187237OpcodeTable.ApprovedRxEntries.Count == 0`, `ApprovedTxEntries.Count == 0` (`:768,773`)
- `Profile.Rx.Count == 0 && Profile.Tx.Count == 0`; identity resolve for 1555, 71, 914, 1375, 1920, 2014, 1800, 858
- No new runtime consumer for the offline catalog (referenced only inside `AgentServer.Structuring.Opcode` + `tools/tests`)
- `Opcodes.cs` values untouched; no anti-cheat/XIGNCODE change; TX resolver and chain guard unchanged (regression-checked)
- No production `.cs` modified during Increment 6 — newest production timestamp is `LoginPathRegister.cs` 10:24 (Increment 4/5 window); all Increment 6 work is in `tools/` and `reports/`

### Remaining Task 12 criteria

1. Runtime translation stays OFF until E-1…E-3 evidence exists **and** an explicit activation approval is given.
2. No mapping may be admitted on a name match (B-05/B-12/B-13 still NAME_MATCHED).
3. Body layouts (B-05) and inner namespaces (B-04, E-5) remain the binding evidence gap.
4. DG-01…DG-04 need an explicit architecture decision before any multi-unit register is built.
5. B-10/B-14 diagnostic defects must be fixed **before** further capture work, or captures will keep
   arriving truncated and unnamed.
6. Login completion for R187237 has **not** been demonstrated and no login experiment has been run.

### Proposed next increment (from blockers that actually remain — not a repeat)

**Increment 7 — Evidence Capture Readiness (instrument + Room-authorship decision).**
Choose the *smallest* increment that unblocks the remaining evidence-bound blockers:

1. **B-14 / B-10 (instrument first, no protocol semantics touched):** make capture evidence usable —
   remove the 256-byte truncation for the login-path wires, ship/restore the client opcode name table
   so `ProtocolDump` names stop being `?`, and split the raw-vs-logical gates (`:427`, `ProtocolDump.cs:49`,
   `SeenWires` at `:121`) onto one documented basis. Requires approval because it edits shipped code.
2. **B-13 / DG-02 (decision, no runtime change):** decide how Room-authored client packets are
   governed — either re-key `RoomServer.Structuring.Opcode/Opcodes.cs` to the Agent values, or give the
   register an `AuthorProcess`/`EmitProcess` pair. Note that 1375 is a wrong-dispatch exposure **today,
   with translation off**, so this is not purely a Task 12 translation concern.
3. Only after 1–2, request the external evidence set (E-1…E-8), and specifically the full-body captures
   that close B-05 so that any future activation can be admitted on `CaptureConfirmed + BodyVerified`.

Items deliberately **not** proposed: re-running the TX collision (closed in Increment 5), re-locating
Room envelope consumers or Akka serializer binding (closed this increment), and any login experiment.

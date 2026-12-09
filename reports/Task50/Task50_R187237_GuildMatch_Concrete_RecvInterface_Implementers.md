# Task50 — R187237 GuildMatch Concrete Receive-Interface Implementers

## Scope

Continue the static trace after Task49 by resolving the concrete classes behind CGuildMatchRecvInterface and following the three interface virtual calls made by callback slots 12, 22, and 23. This is read-only analysis of the identified unpacked R187237 client. No server source or packet serializer is changed.

## Input identity

- File: trgame_unpacked.exe
- Size: 49,935,360 bytes
- SHA-256: caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922
- ImageBase: 0x140000000

## RTTI hierarchy result

The callback code calls the imported MSVC runtime helper __RTDynamicCast through thunk 0x141A78022 (IAT slot at 0x141B0A198). The three relevant callback bodies pass:

- source TypeDescriptor: CTRGameRoomUIBase at VA 0x142789BA8 in R8;
- target TypeDescriptor: CGuildMatchRecvInterface at VA 0x142793478 in R9.

Parsing the class-hierarchy descriptors and base-class arrays identifies two concrete classes that contain both CTRGameRoomUIBase and CGuildMatchRecvInterface:

1. GUILD_MATCH_UI::CTRGameRoomUIGuildMatchParty
2. GUILD_MATCH_UI::CTRGameRoomUIOccupationGuildMatchParty

Both hierarchy descriptors contain 16 base-class entries. In both, CGuildMatchRecvInterface is base entry 15 at member displacement 0x3930. This matches the callback-side interface pointer adjustment: the concrete object/interface subobject relation is consistent with subtracting 0x3930 from the interface-subobject pointer when recovering the containing UI object.

### Class hierarchy descriptors

| Concrete class | CHD RVA | Base-class count | Interface base entry |
|---|---:|---:|---|
| CTRGameRoomUIGuildMatchParty | 0x24E7228 | 16 | entry 15, displacement 0x3930 |
| CTRGameRoomUIOccupationGuildMatchParty | 0x24E7870 | 16 | entry 15, displacement 0x3930 |

The CTRGameRoomUIBase hierarchy itself does not list CGuildMatchRecvInterface as one of its own bases. The cast succeeds because the concrete GuildMatch UI classes provide the additional interface subobject.

## Interface vtables and callback-to-method mapping

The interface subobject has a separate vftable in each concrete class. The CompleteObjectLocator entries identify the interface subobject offset 0x3930; the vftable pointer is found immediately after the COL pointer in the corresponding vftable region.

| Concrete class | Interface vftable VA | +0x18 | +0x20 | +0x28 |
|---|---:|---|---|---|
| CTRGameRoomUIGuildMatchParty | 0x141D70B78 | 0x141099460 | 0x141099660 | 0x141099A40 |
| CTRGameRoomUIOccupationGuildMatchParty | 0x141D72560 | 0x1410A0C20 | 0x1410A0D70 | 0x1410A0EC0 |

The three network-event callbacks invoke these exact virtual offsets:

| Client callback pointer slot | Callback function | Virtual offset invoked |
|---:|---:|---:|
| 12 | 0x141524160 — SearchingPartyStartACK | +0x18 |
| 22 | 0x141524260 — semantic event still unresolved | +0x20 |
| 23 | 0x141524320 — SearchingMatchStop | +0x28 |

### Method-level diagnostic evidence

- 0x141099460 references GUILD_MATCH_UI::CTRGameRoomUIGuildMatchParty::onRecvGuildMatchSearchingPartyStartACK.
- 0x1410A0C20 references GUILD_MATCH_UI::CTRGameRoomUIOccupationGuildMatchParty::onRecvGuildMatchSearchingPartyStartACK.
- 0x141099660 references GUILD_MATCH_UI::CTRGameRoomUIGuildMatchParty::onRecvGuildMatchSearchingPartyRetry.
- 0x1410A0D70 references the diagnostic "recv GuildMatchArea Point Info !!".
- 0x141099A40 and 0x1410A0EC0 implement the +0x28 interface method but no direct semantic diagnostic was found in those function bodies.

The two concrete classes therefore share the same three interface method positions, but their +0x20 implementations have different diagnostic text and behavior. The slot-22 network callback cannot safely be renamed to one event solely from the standard GuildMatch Party implementation. It remains unresolved at the network-event layer.

## Callback behavior boundary

This establishes the post-receive path:

1. a GuildMatch network-event callback runs;
2. it obtains the UI object through its callback context;
3. it dynamically casts CTRGameRoomUIBase to CGuildMatchRecvInterface;
4. it invokes the appropriate interface virtual method;
5. the concrete UI implementation handles the event differently for standard GuildMatch Party and Occupation GuildMatch Party.

It does not establish which socket opcode or body decoder selected callback slot 12, 22, or 23. It also does not identify the receive routine that constructs the 72-byte GetGuildInfo vector.

## Engineering implications

- The callback family is concretely connected to the standard GuildMatch Party UI and Occupation GuildMatch Party UI.
- Callback slot 12's UI-side target is confirmed as the SearchingPartyStartACK handler in both classes.
- Callback slot 22 reaches a shared interface method whose concrete behavior differs by UI class (SearchingPartyRetry diagnostic in one, Area Point Info diagnostic in the other). Keep its network semantic name unresolved.
- Callback slot 23 reaches the third interface method in both classes; no stronger event name than the existing SearchingMatchStop callback is asserted.
- These UI paths are downstream of receive dispatch. They do not prove that any of the current room-entry packets are the packet that should trigger these callbacks.

Keep ACK646 serialization unchanged, raw80 fail-closed, and ACK1991 withheld. Do not infer a wire-opcode map from callback or vtable order.

## Validation limits

Static PE RTTI parsing, IAT import-name resolution, function-pointer inspection, .pdata function-boundary checks, and disassembly/string cross-references only. No server source changed. No C# build, automated test, packet capture, or live client acceptance test is claimed.


## Callback gate follow-up (Task51)

Task51 disassembles the three callback bodies and records their shared RoomKind allowlist (79, 80, 143, 144, 185, 186), the required state DWORD at +0xD4 equal to 10, and the state writes performed by slots 12, 22, and 23. RoomKind 79 is explicitly accepted. This still does not prove that any of these callbacks was dispatched in the user's runtime trace or identify the wire opcode/body. See [Task51](../Task51/Task51_R187237_GuildMatch_Callback_UI_State_Gates.md).

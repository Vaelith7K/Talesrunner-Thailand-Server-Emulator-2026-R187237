# R188607 EventChannelRenewal UI Bootstrap Trace — Increment 2

- Target Client: `trgame_unpacked(1).exe`
- Size: 50,590,720 bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Branch: `work/r187237-room-inner-opcode-compat`
- Date: 2026-12-13
- Scope: follow the EventChannelRenewal Lobby UI loader into its initialization path and identify packet-factory use.
- Read-only static disassembly. No production code, SQL, runtime configuration, Release build, or live Client test was changed/performed.

## 1. Confirmed UI entry/load path

The R188607 Client contains the resource path at VA `0x141ce40d8`:

```
script/EventChannelRenewal/Main/EventChannelRenewalUI.data
```

The loader routine begins at VA `0x1401f5ff0`. Its code:
- constructs the above resource path from embedded data at VA `0x141ce40d8`;
- passes the path and resource descriptor to the UI/resource loader at VA `0x1418f2790`;
- continues with script/control initialization and setup.

Two callers were observed in the surrounding Lobby/UI state routine:
- `0x1401f334c -> 0x1401f5ff0`
- `0x1401f3435 -> 0x1401f5ff0`

The first caller checks a date/period condition before loading the EventChannelRenewal UI. This is a local UI gate; it does not establish server schedule availability.

## 2. New packet-factory lead during UI initialization

Within the same loader routine, after the UI initialization calls, the Client executes:

- `0x1401f6781`: obtains the CNetClientManager singleton through `0x140150f00`.
- `0x1401f6790`: loads a dynamic size/value from `[rsi+0xe40]` into `r8d`.
- `0x1401f6790`: sets `edx = 0x4e20` (decimal 20000).
- `0x1401f6798`: calls `0x140151260`, the packet/object factory.
- `0x1401f681b`: calls the returned object's virtual method at vtable offset `+0x8`, with a buffer assembled from data associated with the key at `0x141cd8588`.

Factory dispatch at `0x140151260` delegates to `0x140152a20` for the 20000-range identifier family. The latter explicitly subtracts `0x4e20` and dispatches a range of 17 IDs. This confirms 20000 is a recognized identifier in a distinct factory family, not a random immediate or a UI control ID.

The associated data key begins within the embedded string `MONEY_GUILD_POINT` (the referenced four-byte position is inside that token). The loader retrieves an associated data record and copies a 16-byte region from offset `+0xd0` into the call buffer. The exact semantics of that record and the virtual method are not yet proven.

### Evidence classification

- **CONFIRMED:** EventChannelRenewal resource loader path and its callers.
- **CONFIRMED:** UI initialization invokes the CNetClientManager packet/object factory with identifier 20000.
- **STRONGLY SUPPORTED, NOT YET PROVEN:** this factory-created object represents an outbound EventChannelRenewal bootstrap message.
- **UNKNOWN:** whether 20000 is the actual outer wire opcode or an internal protocol/message identifier; exact body schema; response opcode/parser; whether this is the first network request triggered by opening the Event page.

Do not add raw opcode 20000 to `R188607OpcodeTable.cs` based on this trace. The extracted Client opcode manifest contains the named EventChannelRenewal family in the 450–2036 range and does not list 20000. The difference may be a separate internal message namespace and must be resolved by tracing the factory's virtual method and the actual network framing path.

## 3. Distinct nearby value 0x4e22

The surrounding Lobby/UI state routine also contains a call using `edx = 0x4e22` (decimal 20002) at `0x1401f33ed`. It is guarded by a UI/resource lookup and is separate from the 20000 call inside the EventChannelRenewal loader. Its role is not established. Do not group 20002 with the EventChannelRenewal bootstrap without further evidence.

## 4. Next exact reverse-engineering steps

1. Resolve the concrete type/vtable returned by the 20000 factory branch and identify its `+0x8` method.
2. Follow that method to determine whether it serializes, queues, or transmits a network frame, and identify any outer wire opcode mapping.
3. Trace the matching receive/ACK dispatch and parser, including the state update consumed by EventChannelRenewal UI.
4. Compare with the other EventChannelRenewal request builders (726, 799, 1070, 1227, 1579, 1797, 1811) only after the first request is identified.
5. Keep direct Auction System, TR Auction nested protocol, Nickname Auction, and EventChannelRenewal Auction separate.

## 5. Safety/implementation gate

No production change is justified yet. Do not add guessed RX mappings, empty ACKs, hard-coded event rows, or DB writes until the outer wire ID, payload, ACK, and state effects are proven. Preserve the existing Thank Offering logical 2170 route and all legacy mappings.


## 6. Follow-up correction — factory object is not yet proven to be a send

A follow-up inspection of the object returned for the 20000 factory branch found that its vtable slot `+0x8` points to `0x14002f640`, whose implementation is only `xor al, al; ret` (returns false). Therefore the call at `0x1401f681b` is **not evidence of a successful send** and must not be described as a transmitted request. The factory call establishes an object/identifier construction path, but its network role is still unknown.

Updated classification:
- **CONFIRMED:** the EventChannelRenewal UI loader requests a factory object using identifier 20000 and a dynamic size argument.
- **UNKNOWN:** whether this object is network-facing, a local event/UI data object, or an intermediate protocol wrapper; no successful transmission is proven by the observed virtual call.
- **NOT PROVEN:** outbound wire opcode 20000, request body schema, first network request, or matching ACK.

The next trace must follow the factory object's full type hierarchy and all relevant call paths, then locate an actual socket/queue submission before assigning any network meaning to identifier 20000.

## 7. Final vtable correction — the 20000 object is a UI data/resource accessor

The earlier §6 statement that the invoked slot `+0x8` points to the false-return stub was based on reading the allocation's primary vtable rather than the adjusted interface pointer returned by the factory. That statement is superseded.

Correct pointer chain for the factory's identifier-20000, variant-1 branch:
- Factory allocates the object and runs constructor `0x1401c1b30`.
- It installs the adjusted interface vtable at `[object+0x10] = 0x141cd7d00` and returns `object+0x10`.
- The loader stores that returned interface pointer in `[rsi+0xe18]`.
- The caller's `[returned_interface_vtable+0x8]` resolves to `0x1401c2a20`, **not** `0x14002f640`.

Method `0x1401c2a20`:
- copies the supplied four-byte key;
- calls `0x1401c1c50` to resolve the key against the associated resource/data context;
- accesses the GUI/resource manager singleton at `0x14003b050`;
- passes resource key `0xFA1` to the manager's virtual method at offset `+0x18`.

The resource/data context is associated with the embedded `MONEY_GUILD_POINT` key and the EventChannelRenewal UI resource. This behavior is consistent with a UI data/resource accessor and does not show socket submission, network queue insertion, or packet framing.

Therefore:
- **CONFIRMED:** identifier 20000 is used by this UI initialization path to create a resource/data-access interface.
- **NOT PROVEN / SHOULD NOT BE CLAIMED:** identifier 20000 is an outbound packet, outer wire opcode, or EventChannelRenewal bootstrap request.
- The previous §6 note naming `0x14002f640` as the invoked slot is withdrawn; it is an unrelated primary-vtable stub, not the adjusted interface method called by this loader.

## 8. Opcode-immediate false-positive check

A scan of immediate constants for several EventChannelRenewal raw values found occurrences that are UI/resource lookups or object-key comparisons, not packet sends. For example:
- raw-looking `1227 (0x4CB)` at `0x140f245fd` is passed to `0x1419d3a10`, a generic key lookup routine that searches a hash-backed string/resource table and returns a value; it is not a network send.
- `726 (0x2D6)` occurs in the UI data path previously identified as a `DIFFICULTY` resource key.
- `1070 (0x42E)` appears in local object/control comparisons and construction paths in the inspected occurrences.

This demonstrates why numeric immediates alone cannot identify EventChannelRenewal request builders. Any future request claim must show the packet writer/serializer and a call path into the actual network submission layer, or a clearly named `CNetClientManager::request_...` method with verified serialization.


## 9. CTREventChannelRenewalManager RTTI/vtable follow-up

The Client's MSVC RTTI was followed from the type descriptor string `.?AVCTREventChannelRenewalManager@@` at file offset `0x2927908`. Its Complete Object Locator is at file offset `0x25b0540`; the associated vtable begins at VA `0x141ce3650`.

Selected vtable entries:
- `0x1401f2790`: constructor/initialization path; installs the manager vtable and initializes UI/event-related members.
- `0x1401f46b0`: substantial callback taking a data/control argument; validates local data and control identifiers and routes into UI/control/resource helpers.
- `0x1401f4690`: thunk to `0x1413e0c30`.
- `0x1401f46a0`: thunk to `0x141028f70`.
- `0x1401f3940`: cleanup/destruction path for owned UI/resource members.
- `0x1401f68e0`: layout/progress/update calculation and UI update path.
- Other entries include UI object initialization, destruction, and forwarding thunks.

The inspected manager vtable methods are UI/control lifecycle and presentation paths; none of the inspected bodies establishes an EventChannelRenewal packet send. The manager type name alone therefore does not identify a network protocol handler. The actual network receive dispatch and request builders may reside in the separate CNetClientManager / net-event handling layer.

## 10. Current reverse-engineering conclusion

The original plan to trace the identifier-20000 factory call into a network send is closed: that call is a UI data/resource accessor. The next search target is now the actual network layer:
- correlate the named EventChannelRenewal raw opcodes with CNetClientManager request builders or protocol dispatch tables;
- follow receive-side registrations for ACK IDs 450, 748, 927, 1007, 1237, 1277 and 2036;
- distinguish UI/resource key lookups from packet construction by proving serialization and network submission.

No production changes are justified by the current evidence.


## 11. EventChannelRenewal Auction → TR Auction protocol linkage

A new RTTI/vtable pass identified the concrete Client type `CTREventChannelRenewalAuction`:
- Type descriptor string: file offset `0x29265e8`.
- Its primary vtable/RTTI group is located around file offset `0x1cdaa00`; selected virtual methods include `0x140184030`, `0x140184cf0`, `0x140184ea0`, and `0x140185500`.
- The class initializer at `0x140184030` installs the Auction UI object's vtables and initializes its member objects.
- In that initializer's state/setup path, the Client calls:
  - `0x140759a50` at callsite `0x140184e5f`;
  - `0x140759b70` at callsite `0x140184e6c`.

The two callees are named Client request methods:
- `0x140759a50` → `CNetClientManager::request_AuctionUnRegist`; serializes outer opcode `0x087A` (decimal 2170), inner command `14`, four-byte body.
- `0x140759b70` → `CNetClientManager::request_GetAuctionInfo`; serializes outer opcode `0x087A` (decimal 2170), inner command `4`, four-byte body.

A separate callsite at `0x14018a24e` invokes `0x140759c90`, the named `request_AuctionJoin` method. That method serializes outer opcode `0x087A`, inner command `12`, followed by two 32-bit arguments (12 bytes total).

### Verified TR Auction request family

All six named builders inspected use the same outer opcode 2170 (`0x087A`) and send through the common packet submission routine `0x1406e8f90`:

| Client request method | Inner command | Body after inner command |
|---|---:|---|
| `request_GetAuctionInfo` | 4 | none observed |
| `request_Auction_AttendanceResult` | 6 | none observed |
| `request_Auction_GetRewareded` | 8 | none observed |
| `request_AuctionRegist` | 10 | none observed |
| `request_AuctionJoin` | 12 | two 32-bit arguments |
| `request_AuctionUnRegist` | 14 | none observed |

For commands 4, 6, 8, 10 and 14, the serialized body length is four bytes: the inner command itself. For command 12, the body length is twelve bytes: command 12 plus two 32-bit values. The methods initialize the packet with outer opcode 2170 and call the shared network submission routine; this is stronger evidence than an isolated numeric immediate.

### Consequence and separation

- **CONFIRMED LINK:** the R188607 `CTREventChannelRenewalAuction` UI initialization path invokes the TR Auction request builders for Unregister and GetAuctionInfo. The UI-related code also reaches the named Join builder.
- **CONFIRMED:** the six named TR Auction builders use outer wire opcode 2170 and the inner commands listed above.
- **NOT ESTABLISHED:** this does not prove that every Auction feature in the Client (direct Lobby Auction, EventChannelRenewal Auction, Nickname Auction) shares this protocol. Keep their UI and protocol families separately identified unless a concrete call path links them.
- The EventChannelRenewal UI class is therefore not itself a network handler; it delegates relevant actions to `CNetClientManager` request methods.

### Server-side collision implication

The raw R188607 value 2170 is now a **confirmed outbound Client request** for the TR Auction nested protocol, not merely a theoretical identity-fallback collision. The existing legacy mapping raw 2162 → logical 2170 (`THANK_OFFERING_PROTOCOL`) must remain unchanged. Do not add a global mapping that steals raw 2162. Instead, the server's R188607 raw receive path must recognize raw 2170 before identity-fallback/legacy dispatch and route it to a dedicated TR Auction protocol parser. The Thank Offering parser is not compatible with the observed TR Auction body layout.

No server code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed in this trace.


## 12. Auction receive-side callback inventory (ACK IDs still unresolved)

The Client contains named receive-side methods on `CTRNetEventHandler` for the TR Auction family. Their method-name strings and code references identify these callback entry points:

| Receive callback | Code entry identified |
|---|---:|
| `OnRecvGetAuctionInfo` | around `0x14163d520` |
| `OnRecvUnRegist` | `0x14163d580` |
| `OnRecvRegist` | `0x14163d660` |
| `OnRecvGameJoinNotify` | `0x14163d780` |
| `OnRecvGameReadyNotify` | `0x14163d7e0` |
| `OnRecvGameBidReadyNotify` | `0x14163d960` |
| `OnRecvGameBidStartNotify` | `0x14163dab0` |
| `OnRecvGameEndNotify` | `0x14163dc00` |
| `OnRecvGetAttendanceResult` | `0x14163dd80` |
| `OnRecvGetRewarded` | `0x14163df50` |
| `OnRecvJoin` | `0x14163e390` |

The callback function pointers are present in a contiguous read-only data table around file offset `0x1f54648` (the entries are stored as 32-bit image-relative addresses with adjacent flag/padding values). This confirms a callback inventory/table exists, but the inspected table segment does not itself expose the corresponding wire opcode or nested command IDs. Do not infer the ACK IDs from callback order.

### What the inspected callbacks do

- `OnRecvUnRegist` (`0x14163d580`) and `OnRecvRegist` (`0x14163d660`) both obtain the CNetClientManager/factory path, request internal factory identifier `0x4e2d` (decimal 20013), then invoke a virtual method at offset `+0x40` with a locally assembled data object. This is consistent with forwarding the result into an internal Auction/UI object; `0x4e2d` is a factory identifier here, not proven to be a wire opcode.
- `OnRecvJoin` (`0x14163e390`) follows the same internal factory-20013 path and invokes the returned object's `+0x40` method with a locally assembled data object.
- `OnRecvGetRewarded` (`0x14163df50`) also resolves an internal factory-20014 object and invokes its callback method with a local data structure.
- These are receive-result/UI callback routines, not the packet serializers themselves. The exact protocol dispatch that invokes them, and the incoming outer/inner IDs, still need to be followed.

### Boundary of this finding

- **CONFIRMED:** named `CTRNetEventHandler` Auction callbacks and their code locations.
- **CONFIRMED:** the callback routines forward state/data into internal factory-created objects.
- **NOT YET PROVEN:** which raw outer ACK value and nested command dispatch to each callback; whether the ACK uses the same outer 2170 or a separate raw ID; the exact ACK payload schema.
- The EventChannelRenewal generic ACK candidates 450, 748, 927, 1007, 1237, 1277 and 2036 remain a separate investigation. This TR Auction callback inventory does not establish their routing.


## 13. TR Auction receive parser: exact nested ACK command IDs

The receive-side parser was located at `0x1407bcf20`. It reads a 32-bit command from the TR Auction protocol body, subtracts 5, bounds-checks the result against `0x13`, and uses a relative jump table at `0x1407bd390` for command values 5–24. This is the nested command dispatcher, not a scan of unrelated immediates: the selected branches call the Auction-specific callback slots and/or reference the explicitly named `CNetClientManager::TR_Auction_Protocol_*_ACK` strings.

The six request/response pairs can now be matched:

| Request method | Request inner command | Receive inner ACK command | Receive path evidence |
|---|---:|---:|---|
| `request_GetAuctionInfo` | 4 | **5** | switch case 5 → callback slot `+0x3340`; `CTRNetEventHandler::OnRecvGetAuctionInfo` callback is in the adjacent callback table |
| `request_Auction_AttendanceResult` | 6 | **7** | case 7 → helper `0x1407bd6c0`; references `TR_Auction_Protocol_GET_ATTENDANCE_RESULT_ACK` |
| `request_Auction_GetRewareded` | 8 | **9** | case 9 → `TR_Auction_Protocol_GET_REWARDED_ACK` callback path |
| `request_AuctionRegist` | 10 | **11** | case 11 → `TR_Auction_Protocol_REGIST_ACK` callback path |
| `request_AuctionJoin` | 12 | **13** | case 13 → `TR_Auction_Protocol_JOIN_ACK` callback path |
| `request_AuctionUnRegist` | 14 | **15** | case 15 → `TR_Auction_Protocol_UNREGIST_ACK` callback path |

The request builders write the even command IDs. The receive parser dispatches the corresponding odd ACK IDs. The command-to-branch mapping is directly encoded in the jump table; for example, command 11 targets `0x1407bd014`, command 13 targets `0x1407bd33c`, and command 15 targets `0x1407bd054`. The named ACK strings are referenced in those branch bodies. Command 7 is handled by `0x1407bd6c0`, which explicitly references the AttendanceResult ACK string. Command 5 routes through the `+0x3340` callback slot and matches the named `OnRecvGetAuctionInfo` callback entry.

### What this closes / what remains

- **CONFIRMED:** outer request opcode 2170 (`0x087A`); request inner commands 4/6/8/10/12/14; corresponding receive inner ACK commands 5/7/9/11/13/15.
- **CONFIRMED:** the Client's receive parser uses a nested command switch and Auction-specific callback routing, rather than treating each odd ACK command as an independent outer packet opcode.
- **NOT YET FULLY DECODED:** the complete payload schema for every ACK command, especially the GetAuctionInfo and AttendanceResult variable-length data; all success/failure result semantics; exact callback argument structures.
- This nested TR Auction protocol must be implemented as a dedicated subprotocol under outer raw opcode 2170. It must not be conflated with the separate direct `eServer_AUCTION_*` opcode family.


## 14. ACK payload read-shapes from the actual nested parser

A second disassembly pass on `0x1407bcf20` and its helper `0x1407bd6c0` now establishes the parser's read-shapes. The protocol reader is `0x1402df230`; each call below reads exactly the requested byte count from the packet cursor. The first 4-byte read in the dispatcher is the inner command itself.

| Inner ACK | Parser branch | Reads after command | Callback/result route |
|---:|---:|---|---|
| 5 — GetAuctionInfo | `0x1407bcf7d` | 4-byte result/status; if status is `1` or `6`, an additional 8-byte value; then 4 bytes and 8 bytes | callback vtable slot `+0x3340`, passed status, optional 8-byte value, and pointer to trailing 4+8-byte fields |
| 7 — AttendanceResult | helper `0x1407bd6c0` | 4-byte entry count; for each entry, five 4-byte fields plus one 1-byte field (21 bytes/entry); then trailing 4-byte and 8-byte values | callback slot `+0x3360`, passed a locally built list and trailing values |
| 9 — GetRewarded | `0x1407bd259` | 4-byte result/status | nonzero → generic error callback `+0x3338` with message; zero → success callback `+0x3388` |
| 11 — Register | `0x1407bd014` | 4-byte result/status | nonzero → generic error callback `+0x3338`; zero → callback `+0x3348` |
| 13 — Join | `0x1407bd33c` | 4-byte result/status | nonzero → generic error callback `+0x3338`; zero → callback `+0x33A0` |
| 15 — Unregister | `0x1407bd054` | 4-byte result/status | nonzero → generic error callback `+0x3338`; zero → callback `+0x3350` |

### Payload interpretation limits

- The 4-byte value used as `result/status` is passed into the relevant callback and tested for zero in the simple ACK branches. The code supports describing zero as the success branch and nonzero as the error branch for commands 9, 11, 13 and 15. Do not assign named server error codes without enum/string evidence.
- For ACK 5, the parser conditionally consumes an 8-byte value only when the status equals 1 or 6, then always consumes 12 trailing bytes. The semantic names and meaning of those fields remain unresolved.
- For ACK 7, the parser reads a count and constructs one list node per entry. Each entry consists of 20 bytes of fixed-width fields followed by one byte. The field meanings/types beyond their widths are not proven. The callback also receives a trailing 4-byte and 8-byte value.
- These are parser-level read shapes, not yet a complete semantic schema. A server implementation should preserve exact widths, order, conditional reads, and list cardinality; do not replace the variable-length ACKs with empty ACKs.

### Correction to the earlier ACK summary

The ACK command pairing in §13 remains correct, but the earlier statement that all six ACK bodies were still essentially unknown is now superseded by this section. Commands 9, 11, 13 and 15 have a confirmed 4-byte status/result body after the inner command; commands 5 and 7 have structured/conditional payloads as documented above. The full semantic field names and error-code enum are still unknown.


## 15. EventChannelRenewal opcode-manifest name correction and current boundary

The supplied R188607 opcode inventory CSV was re-read directly. It confirms the following exact ACK names:

| Raw opcode | Exact Client enum name |
|---:|---|
| 450 | `eServer_EVENT_CHANNEL_USE_DAY_PERIOD_POINT_ACK` |
| 748 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_MATERIAL_ACK` |
| 927 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_RECEIVE_REWARD_ACK` |
| 1007 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_ACK` |
| 1237 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_ACK` |
| 1277 | `eServer_EVENT_CHANNEL_GET_USER_POINT_ACK` |
| 2036 | `eServer_EVENT_CHANNEL_USE_EVENT_PERIOD_POINT_ACK` |

**Correction:** an earlier working summary had the names for raw 450 and raw 2036 reversed. The CSV is authoritative for the Client enum labels: 450 is the **day-period** ACK, and 2036 is the **event-period** ACK. Do not use the reversed labels.

A static scan of the seven enum-name strings and their numeric immediates did not establish a direct code xref to the receive parser. The enum strings are present in the binary, but their presence and isolated numeric occurrences are not enough to identify the handler or payload schema. No EventChannelRenewal generic ACK has been assigned a receive callback or parser yet. Keep these seven entries in the investigation queue; do not create handlers or ACK stubs from the names alone.

Current proven protocol work remains the separate TR Auction nested protocol under outer raw opcode 2170, with its request/ACK command pairs and parser read-shapes documented in §§11–14.

## 16. EventChannelRenewal ACK enum string-reference cross-check

A further reference scan was performed for the seven ACK enum strings listed in §15. Each string has a single 64-bit pointer reference in the read-only data region. The referenced locations sit in adjacent pointer/length-style records (the neighboring 32-bit values match string-length-sized metadata), rather than in an executable code reference or a demonstrated receive-handler table.

The same pass searched the Client's embedded CTRNetEventHandler method-name strings. It did not find explicitly named CTRNetEventHandler callbacks corresponding to the seven generic EventChannelRenewal ACK names:
- USE_DAY_PERIOD_POINT_ACK (450)
- GET_TEAM_LUCKYBAG_MATERIAL_ACK (748)
- SCHEDULE_REWARD_RECEIVE_REWARD_ACK (927)
- SCHEDULE_REWARD_GET_USER_INFO_ACK (1007)
- GET_TEAM_LUCKYBAG_ACK (1237)
- GET_USER_POINT_ACK (1277)
- USE_EVENT_PERIOD_POINT_ACK (2036)

### Evidence boundary

- **CONFIRMED:** the seven enum-name strings are present and referenced by read-only string metadata.
- **CONFIRMED:** the inspected embedded CTRNetEventHandler method-name inventory contains no directly matching callback names for these seven ACKs.
- **NOT PROVEN:** that no receive handler exists. A handler may be registered through a generic callback, an unnamed function, a separate manager, or a dispatch structure that does not retain a matching method-name string.
- **NOT PROVEN:** any ACK parser, payload shape, or server-side response contract for these seven values.

This cross-check narrows the search target but does not close the receive-side investigation. The next valid evidence must come from an executable dispatch/registration path or a parser body reached from that path. Do not infer a handler from the enum string table, nearby numeric constants, or the absence of a descriptive method name.

No production code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed.

## 17. Numeric ACK candidate cross-check against executable references

A full x64 disassembly of the supplied R188607 executable was generated and the seven candidate ACK values from §15 were checked as immediate operands. This pass did **not** reveal a common seven-entry receive switch or a direct handler-registration table.

Several inspected occurrences are demonstrably unrelated to network dispatch:
- `0x1C2` (450, day-period ACK) at `0x1415ac163` is loaded into `edx` and passed with a locally calculated count/size to `0x1416f6010` from a UI/object routine. Another occurrence at `0x14198b06c` is a threshold in a size-bucketing calculation. Neither is an ACK dispatch branch.
- `0x7F4` (2036, event-period ACK) at `0x1416b795a` is used as an offset in a hash-backed string/resource lookup, not as a packet opcode switch.
- `0x4FD` (1277, Get User Point ACK) at `0x1417281a6` is likewise passed to the hash-backed lookup helper `0x1419d3a10`, followed by local string/resource handling.
- `0x4D5` (1237, Get Team Luckybag ACK) appears in a string/hash container size/key lookup path at `0x14169ec08` and is not a receive dispatcher in the inspected context.
- `0x3EF` (1007, Schedule Reward Get User Info ACK) appears in local item/control/state handling, including comparisons against values `0x3ED` and `0x3EE` at `0x14127d945–0x14127d971`; this is not a network receive switch.

The remaining candidate values (`0x2EC` / 748 and `0x39F` / 927) also have noisy occurrences in the executable, but this scan has not tied any occurrence to a socket receive path or parser. Numeric coincidence is not enough to assign those sites to the ACKs. In particular, the fact that the opcode manifest names a value does not mean every literal occurrence of that number is a network reference.

### Result and next step

- **CONFIRMED:** the examined numeric occurrences above are local resource, hash-container, or UI/state operations, not evidence of EventChannelRenewal ACK dispatch.
- **NOT PROVEN:** a receive handler or parser for any of the seven ACKs. This is not evidence that handlers are absent; they may be reached through generic registration tables, indirect dispatch, or non-literal opcode data.
- The next search should anchor on the Client's network receive framing/dispatcher and follow its actual callback registration data, using known working opcodes as controls. A raw-value search by itself has reached diminishing returns.

No production code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed.

## 18. Main receive-dispatch jump-table result for the seven EventChannelRenewal ACKs

The main Client receive dispatcher has now been identified directly in executable code. Its dispatch body begins at `0x1406c7380`; after extracting the packet's 16-bit outer opcode, it computes `opcode - 2`, bounds-checks the index (`0x9c6` maximum), and jumps through a relative-offset table based at image VA `0x140000000`. The table address used by the instruction is `0x1406e5b88` (`[image_base + index*4 + 0x6e5b88]`).

For an opcode whose table entry points to the common fallback, execution reaches `0x1406e59d7`. That path formats the packet/protocol value and logs the explicit message template `[%s]Unknown. protocol=%s` using the function label `CNetClientManager::dispatchPacket`.

### Seven ACK entries

The actual table entries for all seven EventChannelRenewal ACK values resolve to that same Unknown fallback address, `0x1406e59d7`:

| Raw outer opcode | Client enum name | Jump-table target | Dispatch result |
|---:|---|---:|---|
| 450 | `eServer_EVENT_CHANNEL_USE_DAY_PERIOD_POINT_ACK` | `0x1406e59d7` | Unknown fallback |
| 748 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_MATERIAL_ACK` | `0x1406e59d7` | Unknown fallback |
| 927 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_RECEIVE_REWARD_ACK` | `0x1406e59d7` | Unknown fallback |
| 1007 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_ACK` | `0x1406e59d7` | Unknown fallback |
| 1237 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_ACK` | `0x1406e59d7` | Unknown fallback |
| 1277 | `eServer_EVENT_CHANNEL_GET_USER_POINT_ACK` | `0x1406e59d7` | Unknown fallback |
| 2036 | `eServer_EVENT_CHANNEL_USE_EVENT_PERIOD_POINT_ACK` | `0x1406e59d7` | Unknown fallback |

### Positive controls

The same table correctly routes known receive protocols to distinct parser bodies:
- raw 2170 (`eServer_TR_Auction_PROTOCOL`) → table target `0x1406e55f3` → nested TR Auction parser `0x1407bcf20`;
- raw 1330 (`eServer_NEW_SEASON_PASS_USER_INFO_ACK`) → table target `0x1406e5623` → parser `0x1407bdef0`;
- raw 1743 (`eServer_NEW_SEASON_PASS_REWARD_ACK`) → table target `0x1406e563b` → parser `0x1407be020`.

These positive controls establish that the table is not simply an uninitialized or globally disabled dispatch structure: known Client receive protocols have dedicated entries while the seven EventChannelRenewal ACK candidates do not.

### Interpretation and implementation consequence

- **CONFIRMED for this main `CNetClientManager::dispatchPacket` path:** the seven named EventChannelRenewal ACK opcodes are not registered to dedicated receive parsers in this R188607 executable. If one arrives through this path, it falls through to the logged `Unknown` branch rather than reaching an EventChannelRenewal ACK handler.
- **NOT PROVEN:** that no alternate/secondary receive path exists elsewhere in the executable, or that the features are intended to use these raw ACK IDs in all modes. A separate channel/dispatcher or generic wrapper could exist, although no such alternate route has yet been found.
- The enum names alone therefore overstate the implemented receive coverage in this Client build. Do not infer ACK payloads or implement server responses solely because the manifest lists these values.
- Next, inspect the EventChannelRenewal UI's outbound actions and compare them with the actual Client request serializers and dispatch entries. If these features issue requests but their nominal ACKs have no receive handlers, determine whether the Client expects a different/legacy response opcode, a generic notification, or whether the feature is intentionally incomplete/dormant in this build.

No production code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed.

## 19. Outbound EventChannelRenewal request-builder cross-check

The R188607 opcode manifest contains seven EventChannelRenewal request labels: 726 (Use Event Period Point), 799 (Schedule Reward Get User Info), 1070 (Use Day Period Point), 1227 (Get Team Luckybag), 1579 (Schedule Reward Receive Reward), 1797 (Get Team Luckybag Material), and 1811 (Get User Point).

A full `.text` disassembly was searched for direct immediate-operand uses of these seven values, with the known TR Auction request builders and their common network submission path as a control. This did **not** identify a request method that serializes one of these EventChannelRenewal request opcodes and submits it to the network layer. The inspected literal occurrences resolve to local UI/resource/hash-key or unrelated state/control operations; none of the inspected sites establishes packet framing, a packet writer, or a call into the common network submission routine.

The opcode-name strings themselves are present in the Client's read-only protocol-name data, but that is a protocol manifest/name inventory, not proof that a corresponding outbound request implementation is wired into the EventChannelRenewal UI. In particular, the presence of a `..._REQ` enum label must not be treated as proof that a click handler emits that packet.

### Current feature-level evidence matrix

| Feature/protocol | Outbound request evidence | Main receive-dispatch evidence | Current conclusion |
|---|---|---|---|
| TR Auction nested protocol (2170) | Named builders serialize and submit | Dedicated parser and ACK subcommands | Implemented Client protocol path confirmed |
| EventChannelRenewal generic ACKs (450, 748, 927, 1007, 1237, 1277, 2036) | Not established | All seven route to `dispatchPacket` Unknown fallback | No dedicated main-dispatch receive implementation found |
| EventChannelRenewal request labels (726, 799, 1070, 1227, 1579, 1797, 1811) | No serializer/send path established by the immediate-operand pass | These are request IDs, so the receive table is not their dispatch mechanism | Treat as manifest candidates only until a real UI-to-send path is proven |

### Important limits

- **CONFIRMED:** the seven request names/values exist in the supplied R188607 opcode manifest.
- **CONFIRMED:** the inspected main receive dispatcher does not route the seven ACK IDs to dedicated parser bodies.
- **NOT PROVEN:** that the Client can never emit any of the seven request packets. A request may be generated indirectly through a data-driven serializer, a generic wrapper, or a different channel path where the opcode is not present as a direct immediate.
- **NOT PROVEN:** that the corresponding EventChannelRenewal features are wholly dormant. UI controls/resources and generic systems may still operate through other protocol families.

### Implementation gate

Do not implement these seven request/ACK pairs as live Server features based only on the enum manifest. First capture or statically prove at least one concrete UI action → request serialization → network submission path, and determine the response family the Client actually consumes. For now, keep the proven TR Auction subprotocol separate and do not add guessed EventChannelRenewal mappings or empty ACK handlers.

No production code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed.


## 20. Stock Exchange UserPointReceive — confirmed separate request/ACK protocol

The investigation of the EventChannelRenewal Exchange/UserPoint area found a concrete named request method and its receive-side parser. This is a distinct protocol family from the seven generic EventChannelRenewal request/ACK enum candidates in §§15–19.

### Outbound request

The Client string `request_StockExchangeSystem_UserPointReceive (%d)(%d)` is referenced at VA `0x141cdda10` from the call path at `0x1401ae7cc`. That path forwards two 32-bit values to `0x140758c70`.

The callee `0x140758c70` is a confirmed packet builder:
- initializes an outer packet with opcode `0x0878` (decimal **2168**);
- writes nested command **20** (`0x14`);
- writes two 32-bit arguments after the command (total nested body length: 12 bytes);
- submits the packet through the common network routine `0x1406e8f90`.

This proves a real outbound Stock Exchange UserPointReceive request, rather than a protocol-name string or an isolated immediate.

### Receive parser and ACK

The main `CNetClientManager::dispatchPacket` table routes raw outer opcode **2168** to handler `0x1407bb5b0` (dispatch table entry target `0x1406e557b`). That handler reads a 32-bit nested command, subtracts 2, and dispatches commands 2–21 through its own relative jump table.

The command **21** branch at `0x1407bb8c2`:
- reads a 4-byte status/result;
- if nonzero, calls the error callback slot `+0x3258` with the associated error text;
- if zero, reads three additional 4-byte values and invokes callback slot `+0x32a8` with the three values in the x64 argument registers. As detailed in §21, the forwarding thunk passes only the first two values to the named success callback; the third is not forwarded.

Thus the observed request/response pairing is:

| Direction | Outer opcode | Nested command | Payload after nested command |
|---|---:|---:|---|
| Request | 2168 (`0x878`) | 20 | two 32-bit arguments |
| ACK | 2168 (`0x878`) | 21 | 4-byte status; on status 0, three additional 32-bit values |

A named receive-side log string, `OnRecvStockExchangeSystem_UserPointReceiveOK (%d)(%d)`, is referenced at `0x1401becbf`. Section §21 confirms the binding from parser vtable slot `+0x32a8` through thunk `0x14163c730` to callback `0x1401bec90`. The callback consumes only the first two values; the third is discarded by the thunk. Semantic names for the consumed values remain unknown.

### Separation from generic EventChannel UserPoint

Do **not** conflate this protocol with:
- raw 1811 `eServer_EVENT_CHANNEL_GET_USER_POINT_REQ`;
- raw 1277 `eServer_EVENT_CHANNEL_GET_USER_POINT_ACK`.

Those two manifest values still route/behave as documented in §§18–19: raw ACK 1277 falls through the main dispatcher's Unknown path, and no outbound serializer for request 1811 has been proven. The newly confirmed Stock Exchange flow instead uses outer opcode 2168 with nested commands 20/21.

### Evidence boundary and implementation status

- **CONFIRMED:** named request call path, outer 2168, nested request 20, two 32-bit arguments, and submission through `0x1406e8f90`.
- **CONFIRMED:** outer 2168 receive dispatch, nested ACK 21, and parser read-shape/conditional callback routing.
- **NOT YET PROVEN:** semantic names/units for the request arguments and the two ACK values consumed by the named callback; database persistence and the exact business meaning of the local UI/collection update.
- This protocol is a stronger candidate for the Exchange UserPoint feature than the generic 1811/1277 pair, but the precise UI-to-Server feature relationship and state effects must still be validated before implementing business logic.

No Server code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed by this static trace.


## 21. Stock Exchange UserPointReceive success callback binding — third ACK value is discarded by the forwarding thunk

The previous §20 identified the nested ACK-21 parser and its call through the event-handler vtable slot `+0x32A8`. The follow-up traced that slot's concrete forwarding thunk and the named success callback.

### Parser → vtable slot → callback

- The outer-2168 nested parser's ACK-21 success branch at `0x1407bb8f4–0x1407bb93f` reads three consecutive 32-bit values after the zero status.
- It calls the event-handler vtable slot `+0x32A8` with those values in the x64 argument registers: first value in `edx`, second in `r8d`, third in `r9d`.
- The corresponding forwarding thunk at `0x14163c730` saves the first two values, obtains the callback target object through `0x1401bcca0`, and tail-jumps to `0x1401bec90`.
- The concrete callback `0x1401bec90` uses the first argument as its local key/index (`ebx = edx`) and the second as the second logged argument (`r9d = r8d`); it does not consume the third incoming value.
- At callback entry, `0x1401becbf` passes the string at VA `0x141cddfe0` to the Client logging helper. That string is `OnRecvStockExchangeSystem_UserPointReceiveOK (%d)(%d)`, confirming the named callback identity.
- The callback then clears a local pending/busy flag at object offset `+0xA5`, performs local UI/resource updates, and scans a local collection keyed by the first argument and removes the matching 0x18-byte entry by compacting the remaining entries. This establishes a local state/UI completion path, but not the database meaning or unit of the key/value.

### Important correction to the payload interpretation

The parser **reads three** 32-bit success values, but the concrete forwarding thunk for callback slot `+0x32A8` forwards only the first two to `0x1401bec90`. The third value is therefore not consumed by this named success callback path as currently traced. The previous §20 wording that the success callback receives all three values should be read as the parser/vtable-call ABI shape, not as proof that the final named callback uses all three.

The exact meaning of the two consumed values remains unknown. Do not name them as point balance, item ID, quantity, or currency without tracing the UI collection and its data source.

### Request argument boundary

The UI callsite at `0x1401ae7f2` invokes the confirmed request builder `0x140758c70` with two 32-bit values. They originate from two local UI/data lookups in the surrounding handler; the callsite proves the values are selected from UI state, but the semantic field names and validation rules are not yet established. Keep them as opaque 32-bit arguments in any protocol model.

### Updated evidence status

- **CONFIRMED:** ACK-21 status-zero branch reads three 32-bit values.
- **CONFIRMED:** callback slot `+0x32A8` reaches the named `OnRecvStockExchangeSystem_UserPointReceiveOK (%d)(%d)` callback through thunk `0x14163c730`.
- **CONFIRMED:** the named callback consumes the first two values; the third is not forwarded by this thunk.
- **CONFIRMED:** callback clears its local pending flag and updates local UI/collection state.
- **UNKNOWN:** semantic names/units for request arguments and the two consumed success values; persistence behavior; corresponding Server-side data source.


## 22. Stock Exchange UserPointReceive — Exchange UI values feed the request builder

The R188607 Client's Exchange UI action was traced backward from the confirmed request builder at `0x140758c70`. This establishes the UI-origin of both 32-bit request arguments, while keeping their business meaning deliberately conservative.

### UI action → request

At the action path around `0x1401ae7a4–0x1401ae7f7`:

- The handler obtains the Exchange UI callback/context object and checks its pending flag at object offset `+0xA5`. If the flag is already set, this action does not submit another request.
- It resolves a numeric UI value using the adjacent key strings `Cost` and `piece` (addresses `0x141cd22cc` and `0x141cd22d1`). The returned UI value is converted/read as an integer by helper `0x1419503b0` and retained in `r15d`.
- It resolves a second numeric UI value using key `UesBtn_{}` and property `index` (addresses `0x141cd0cac` and `0x141cd0cb1`). The value is read through the same helper and retained in `edi`.
- At `0x1401ae7c6–0x1401ae7d8`, it logs the request using the named string `request_StockExchangeSystem_UserPointReceive (%d)(%d)`, passing the two values.
- It sets the pending flag at `object+0xA5` to 1, then calls `0x140758c70` with `edx=r15d` and `r8d=edi`.
- The request builder stores those arguments in that order after outer opcode 2168 / nested command 20 and submits through the common network routine, as established in §20.

The concrete argument-source mapping is therefore:

| Request argument | UI source | Confidence |
|---|---|---|
| First 32-bit value | numeric value read from `Cost.piece` | Confirmed UI property source; business meaning/unit not confirmed |
| Second 32-bit value | numeric value read from `UesBtn_{}.index` | Confirmed UI property source; exact semantic meaning not confirmed |

The names suggest a cost-related field and a selected button/index field, but do not establish whether either value is a currency amount, product ID, quantity, or server-side key. Keep both as opaque 32-bit integers in a protocol implementation until the UI data model or a live packet capture establishes their semantics.

### ACK-side state handling cross-check

The success callback at `0x1401bec90` confirms the UI pending flag at `object+0xA5` is cleared. It uses the first ACK value as a key to remove a matching entry from a local collection whose entries are 0x18 bytes wide; the observed loop compacts nonmatching entries and omits the matching one. The second ACK value is passed to the named log call but is not otherwise consumed in the inspected callback body; the third ACK value is not forwarded by the thunk, as documented in §21.

This does not yet identify the collection's item schema, prove persistent balance changes, or identify a Server database procedure. Do not infer those semantics from the UI property names alone.

### Evidence status

- **CONFIRMED:** the UI action checks and sets the pending flag around the request.
- **CONFIRMED:** the first request argument is read from UI property `Cost.piece`; the second from `UesBtn_{}.index`.
- **CONFIRMED:** the two values are passed in that order to the outer-2168 / inner-20 request builder.
- **CONFIRMED:** the ACK callback clears pending and uses the first ACK value as a local collection key.
- **UNKNOWN:** semantic names/units of both request arguments and the two ACK values consumed by the callback; collection entry meaning; persistence and Server-side data source.

No Server code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed by this static analysis.


## 23. Separate StockExchangeSystem_POINT_RECEIVE_ACK-named routine — do not merge with the confirmed inner-21 path

A second routine family was found around `0x1407af7f0`. Its branch at `0x1407afa24` calls `0x1407b0110`, which references the internal label `CNetClientManager::StockExchangeSystem_Protocol_POINT_RECEIVE_ACK` (string VA `0x141d7f8e0`). That routine has a different parser shape from the confirmed outer-2168 / inner-21 UserPointReceive path:

- The dispatcher at `0x1407af7f0` first reads an 8-byte selector and dispatches values 0–8.
- The POINT_RECEIVE_ACK-named branch passes a status/selector value to `0x1407b0110`.
- The zero-status path in `0x1407b0110` reads a 4-byte count, then reads 20 bytes per record into a local collection and forwards that collection through a different callback slot (`+0x2DF0`); the nonzero path reports the named protocol error through another slot.

This is not the read shape established for the main dispatcher route of raw outer opcode 2168: that route reaches `0x1407bb5b0`, whose nested command 21 reads a 4-byte status and, on success, three 4-byte values before invoking callback slot `+0x32A8` (see §§20–21).

The current evidence does **not** establish that the separate 8-byte-selector routine at `0x1407af7f0` is reachable from the main outer-2168 dispatcher, nor that its POINT_RECEIVE_ACK label is an alias for the UserPointReceive request/ACK pair. Treat it as a separate or legacy-looking parser path pending a call-graph/registration proof. Do not combine its count/20-byte-record schema with the confirmed inner-21 response, and do not use the method-name string alone to define Server behavior.

### Evidence status

- **CONFIRMED:** the separate routine and its POINT_RECEIVE_ACK-named branch exist in the Client binary.
- **CONFIRMED:** that branch's zero-status read shape is count + 20-byte records and uses callback slot `+0x2DF0`.
- **CONFIRMED:** the main outer-2168 dispatcher path separately reaches `0x1407bb5b0` and nested command 21.
- **UNKNOWN:** registration/reachability of the separate routine from any active receive path; relationship, if any, to the UserPointReceive UI operation.

No Server code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed by this analysis.


## 24. StockExchangeSystem outer-2168 receive parser — complete nested-command read-shape inventory

The receive handler reached by the main Client packet dispatcher for outer opcode **2168** is **0x1407bb5b0**. It reads a 32-bit nested command, computes command minus 2, bounds-checks the result against 0–19, and dispatches through the relative jump table at **0x1407bb964**. This section records the parser's actual branches and read widths without assigning business names to undocumented values.

### Nested command inventory

| Nested command | Parser behavior after command | Callback / outcome | Evidence boundary |
|---:|---|---|---|
| 2 | Read 4-byte status | Nonzero → error slot +0x3258; zero → callback +0x3260 | Status-only response |
| 3 | No branch body | Return | No payload parsed here |
| 4 | No branch body | Return | No payload parsed here |
| 5 | Helper 0x1407bb9c0: read 4-byte status; on zero read two 32-bit values, a 32-bit count, then count records of four 32-bit fields (16 bytes each) | Callback slot +0x3268 receives the two leading values and the record collection | Variable-length list response; field meanings unknown |
| 6 | No branch body | Return | No payload parsed here |
| 7 | Read 4-byte status; on zero read four 32-bit values | Callback slot +0x3270 | Four-value response; meanings unknown |
| 8 | No branch body | Return | No payload parsed here |
| 9 | Read 4-byte status; on zero read two 32-bit values | Callback slot +0x3278 | Two-value response; meanings unknown |
| 10 | No branch body | Return | No payload parsed here |
| 11 | Read 4-byte status; on zero read two 32-bit values | Callback slot +0x3280 | Two-value response; meanings unknown |
| 12 | No branch body | Return | No payload parsed here |
| 13 | Read 4-byte status; on zero read one 32-bit value | Callback slot +0x3288 | One-value response; meaning unknown |
| 14 | No branch body | Return | No payload parsed here |
| 15 | Helper 0x1407bbb80: read 4-byte status; on zero read a 32-bit count, then count records of five 32-bit fields (20 bytes each) | Callback slot +0x3290 receives the record collection | Variable-length 20-byte records; field meanings unknown |
| 16 | No branch body | Return | No payload parsed here |
| 17 | Helper 0x1407bbd60: read 4-byte status; on zero read a 32-bit count, then count records with field widths 4 + 4 + 8 + 4 + 4 bytes (24 bytes each) | Callback slot +0x3298 receives the record collection | Variable-length 24-byte records; field meanings unknown |
| 18 | No branch body | Return | No payload parsed here |
| 19 | Read 4-byte status; on zero read one 32-bit value | Callback slot +0x32A0 | One-value response; meaning unknown |
| 20 | No branch body | Return | This is the confirmed outbound UserPointReceive command in §20, not a receive ACK branch |
| 21 | Read 4-byte status; on zero read three 32-bit values | Callback slot +0x32A8 | Confirmed UserPointReceive response path; see §§20–22 for the forwarding thunk and UI callback |

For commands with a status field, the parser routes nonzero status to the shared error callback slot +0x3258 with a command-specific error string. The table records parser-level read shapes and callback slots only; it does not assign undocumented command names or status meanings.

### Request/response interpretation guardrails

- **CONFIRMED:** outer 2168 is handled by the main receive dispatcher and reaches 0x1407bb5b0.
- **CONFIRMED:** nested command 21 is the receive branch associated with the proven outbound UserPointReceive request at nested command 20.
- **CONFIRMED:** the parser has additional response branches at nested commands 2, 5, 7, 9, 11, 13, 15, 17, and 19, with the read shapes above.
- **NOT PROVEN:** that every no-body/even-numbered branch is necessarily an outbound request ID. The observed pattern must not be generalized into a complete request/ACK numbering rule without locating each outbound serializer.
- **NOT PROVEN:** semantic field names, units, validation rules, or database effects for any of the other response branches.
- Do not implement the remaining Stock Exchange subcommands from this table alone. Each feature still needs a concrete UI action → outbound serializer → network submission path and a confirmed receive callback/data effect.

No Server code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed by this parser inventory.


## 25. Stock Exchange outer-2168 outbound request builders — UI-to-wire paths confirmed

A backward trace from the named Stock Exchange request log strings located the corresponding UI action paths and packet serializers. The serializers initialize outer opcode **2168 (0x0878)** and submit through the common network routine **0x1406e8f90**. This closes the outbound side for the named Exchange operations listed below; it does not assign undocumented business meanings to opaque arguments.

### Confirmed request inventory

| Client request name | UI/action code or builder | Nested command | Payload after command | Evidence |
|---|---:|---:|---|---|
| `request_StockExchangeSystem_Search` | UI path around `0x1401b5729`; builder `0x140758670` | **3** | two 32-bit zero/default fields, followed by a serialized string | Builder writes outer 2168, command 3, both 32-bit fields, string, then submits |
| `request_StockExchangeSystem_ListInfo` | UI path `0x1401bcdc0`; builder `0x1407584a0` | **4** | two 32-bit arguments | Builder writes outer 2168, command 4, two 32-bit values, then submits |
| `request_StockExchangeSystem_ListInfoRefresh` | UI path around `0x1401b43c5`; builder `0x1407584a0` | **4** | two 32-bit arguments | Same confirmed serializer as ListInfo; separate named UI action/log path |
| `request_StockExchangeSystem_DetailInfo` | UI path `0x1401bce60` | **6** | one 32-bit argument | Inline serializer writes command 6 and one 32-bit value |
| `request_StockExchangeSystem_UserBuyItem` | UI path around `0x1401b1405`; builder `0x140758870` | **8** | two 32-bit arguments | Builder writes command 8 and two 32-bit values |
| `request_StockExchangeSystem_UserSellItem` | UI path around `0x1401abf8d`; builder `0x140758a40` | **10** | three 32-bit arguments | Builder writes command 10 and three 32-bit values |
| `request_StockExchangeSystem_UserSellCount` | UI path `0x1401bd010` | **12** | none observed | Inline serializer writes command 12 and submits |
| `request_StockExchangeSystem_UserSellLIst` | UI path `0x1401bd160` | **14** | none observed | Inline serializer writes command 14 and submits |
| `request_StockExchangeSystem_UserFinishLIst` | UI path `0x1401ac2b0` | **16** | none observed | Inline serializer writes command 16 and submits |
| `request_StockExchangeSystem_UserSellCancel` | UI path `0x1401bd2b0` | **18** | one 32-bit argument | Inline serializer writes command 18 and one 32-bit value |
| `request_StockExchangeSystem_UserPointReceive` | UI path around `0x1401ae7a4`; builder `0x140758c70` | **20** | two 32-bit arguments | Previously confirmed in §§20–22 |

All listed request paths use outer opcode 2168 and reach `0x1406e8f90`. For the helper builders, the relevant serializer bodies were inspected directly: `0x1407584a0` (command 4), `0x140758670` (command 3), `0x140758870` (command 8), `0x140758a40` (command 10), and `0x140758c70` (command 20). The remaining commands are written inline in their respective UI action handlers.

### Correlation with the receive parser

The outbound commands now align with several receive branches already documented in §24:

| Outbound request | Receive branch candidate | Status |
|---:|---:|---|
| 4 (ListInfo / ListInfoRefresh) | 5 | **Strong structural pairing:** response branch reads status, two values, count, then 16-byte records; UI callback association still being traced |
| 6 (DetailInfo) | 7 | **Strong structural pairing:** response branch reads status plus four 32-bit values; semantic callback still being traced |
| 8 (UserBuyItem) | 9 | **Strong structural pairing:** response branch reads status plus two 32-bit values |
| 10 (UserSellItem) | 11 | **Strong structural pairing:** response branch reads status plus two 32-bit values |
| 12 (UserSellCount) | 13 | **Strong structural pairing:** response branch reads status plus one 32-bit value |
| 14 (UserSellList) | 15 | **Strong structural pairing:** response branch reads status, count, then 20-byte records |
| 16 (UserFinishList) | 17 | **Strong structural pairing:** response branch reads status, count, then 24-byte records |
| 18 (UserSellCancel) | 19 | **Strong structural pairing:** response branch reads status plus one 32-bit value |
| 20 (UserPointReceive) | 21 | **Confirmed pairing:** named UI request, serializer, receive parser, and callback chain are traced in §§20–22 |
| 3 (Search) | Not assigned | The outbound request is proven, but no corresponding receive branch is assigned here; do not infer it from numeric adjacency |

The even/odd pattern is now supported for the listed commands 4–20 by concrete outbound serializers and matching parser read-shapes. This is not a license to assume that every even command has an odd ACK, or that command 3's response is command 4 or 5. In particular, Search command 3 remains unpaired until its response path is traced.

### Argument semantics and implementation boundary

- **CONFIRMED:** named UI request paths, outer opcode 2168, nested command IDs, argument widths/counts, and network submission for the eleven request labels above.
- **NOT YET CONFIRMED:** business meanings, units, validation, or database effects of the integer arguments; Search response mapping; and the exact UI callback/data effects for the non-UserPointReceive response branches.
- The two UI labels ListInfo and ListInfoRefresh share the same command-4 serializer. Preserve that fact rather than inventing separate command IDs.
- Do not implement database behavior or Server response payloads from the request names alone. Continue with parser callback-slot → concrete UI callback → local data model, then validate the server-side data source.

No Server code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed by this static analysis.


## 26. Stock Exchange receive callback slots — concrete CTRNetEventHandler vtable mapping

The outer-2168 parser's indirect callback slots were resolved against the Client's MSVC RTTI/vtable for `CTRNetEventHandler`. This identifies the concrete forwarding thunk and destination UI callback for each parsed response branch.

### RTTI and vtable evidence

- Type descriptor string: `.?AVCTRNetEventHandler@@` at file offset `0x296e710`.
- Type descriptor object begins at file offset `0x296e700`, VA `0x14296f300`.
- A valid x64 Complete Object Locator referencing that type descriptor is at file offset `0x2688b28`.
- The associated vtable begins at VA `0x141f51f08` (file offset `0x1f51308`).
- The parser obtains the callback object from `[rsi+0x6618]` and invokes the vtable offsets listed below. The corresponding vtable entries resolve to the forwarding thunks shown.

### Parser slot → thunk → concrete callback

| Receive inner command | Vtable slot | Forwarding thunk | Destination / identified behavior |
|---:|---:|---:|---|
| 2 | `+0x3260` | `0x14163c320` | Calls `0x1401bd160`, which is the named `request_StockExchangeSystem_UserSellLIst` sender (outer 2168 / inner 14). This branch therefore triggers a follow-up UserSellList request after the status-only response. |
| 5 | `+0x3268` | `0x14163c340` | Forwards to `0x1401bd870`; its log string identifies `OnRecvStockExchangeSystem_List`. |
| 7 | `+0x3270` | `0x14163c380` | Forwards to `0x1401bdd20`; its log string identifies `OnRecvStockExchangeSystem_ContentInfo`. |
| 9 | `+0x3278` | `0x14163c3a0` | Forwards to `0x1401bdef0`; its log string identifies `OnRecvStockExchangeSystem_UserBuyOK`. |
| 11 | `+0x3280` | `0x14163c3d0` | Forwards to `0x1401be4f0`; its log string identifies `OnRecvStockExchangeSystem_UserSellOK`. |
| 13 | `+0x3288` | `0x14163c400` | Implements the named `OnRecvStockExchangeSystem_UserSellCount` callback directly. |
| 15 | `+0x3290` | `0x14163c4c0` | Implements the named `OnRecvStockExchangeSystem_UserFinishList` callback and processes the 20-byte-record collection. |
| 17 | `+0x3298` | `0x14163c600` | Implements the named `OnRecvStockExchangeSystem_UserSellList` callback and processes the 24-byte-record collection. |
| 19 | `+0x32A0` | `0x14163c710` | Forwards to `0x1401be840`; its log string identifies `OnRecvStockExchangeSystem_UserSellCancelOK`. |
| 21 | `+0x32A8` | `0x14163c730` | Forwards to `0x1401bec90`; its log string identifies `OnRecvStockExchangeSystem_UserPointReceiveOK` (also traced in §§20–22). |

The shared error slot `+0x3258` resolves to thunk `0x14163c2f0`, which forwards to `0x1401bd470`, the common Stock Exchange error-handling path.

### Corrected request/ACK pairings

This concrete callback-name mapping supersedes the provisional UserSellList/UserFinishList pairings in §25:

| Outbound request | Request inner | Receive inner | Concrete receive callback |
|---|---:|---:|---|
| Search | 3 | 2 | Status-only callback then sends UserSellList request (inner 14) |
| ListInfo / ListInfoRefresh | 4 | 5 | `OnRecvStockExchangeSystem_List` |
| DetailInfo | 6 | 7 | `OnRecvStockExchangeSystem_ContentInfo` |
| UserBuyItem | 8 | 9 | `OnRecvStockExchangeSystem_UserBuyOK` |
| UserSellItem | 10 | 11 | `OnRecvStockExchangeSystem_UserSellOK` |
| UserSellCount | 12 | 13 | `OnRecvStockExchangeSystem_UserSellCount` |
| UserSellList | 14 | **17** | `OnRecvStockExchangeSystem_UserSellList` |
| UserFinishList | 16 | **15** | `OnRecvStockExchangeSystem_UserFinishList` |
| UserSellCancel | 18 | 19 | `OnRecvStockExchangeSystem_UserSellCancelOK` |
| UserPointReceive | 20 | 21 | `OnRecvStockExchangeSystem_UserPointReceiveOK` |

The Search → inner-2 association is supported by the inner-2 success callback thunk directly invoking the UserSellList request sender. This is a concrete follow-up action in the receive path; the semantic meaning of the Search result and its UI query state still requires a data-model trace.

### Evidence boundary

- **CONFIRMED:** RTTI owner, vtable, exact callback slot addresses, forwarding thunk targets, and named UI callback destinations where present.
- **CONFIRMED:** UserSellList is receive inner 17; UserFinishList is receive inner 15. The earlier provisional assignment in §25 is superseded.
- **CONFIRMED:** inner 2's success callback initiates the UserSellList request (inner 14).
- **NOT YET CONFIRMED:** business meanings of callback fields, the record schemas' semantic field names, and all UI collection/data-model persistence effects.
- No undocumented request or ACK ID should be added from naming alone. The command pairings above are based on the concrete serializer and callback paths.

No Server code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed by this analysis.


## 27. Stock Exchange callback-side UI state effects — local data structures and follow-up requests

A focused pass over the concrete callback destinations in §26 establishes several UI-state effects. This section deliberately records only operations visible in the Client code; it does not infer database persistence or undocumented business meanings.

| Callback | Confirmed local behavior |
|---|---|
| `OnRecvStockExchangeSystem_List` (`0x1401bd870`) | Receives two leading 32-bit values plus a collection of 16-byte records. Stores the two values in local state, merges records into a local 16-byte-entry collection keyed by the first 32-bit field, replacing an existing matching key or adding a new one, then refreshes the relevant UI. |
| `OnRecvStockExchangeSystem_ContentInfo` (`0x1401bdd20`) | Receives a 16-byte/four-32-bit record, clears pending flag `+0x9E`, and updates/removes a local 16-byte-entry record using the first 32-bit field as the lookup key. It retains the received 16-byte record in local detail state and refreshes the detail UI. |
| `OnRecvStockExchangeSystem_UserBuyOK` (`0x1401bdef0`) | Clears pending flag `+0x9F`, updates UI/resource controls identified by local keys `0x4B1` and `0x4B2`, and invokes the DetailInfo action path `0x1401bce60`, which emits the already-confirmed outer-2168 / inner-6 request. |
| `OnRecvStockExchangeSystem_UserSellOK` (`0x1401be4f0`) | Clears pending flag `+0xA0` and performs local UI refresh/state work. The inspected callback does not establish a DB write or a separate follow-up request. |
| `OnRecvStockExchangeSystem_UserSellCount` (thunk `0x14163c400`) | Clears pending flag `+0xA1` and stores the returned 32-bit value at local object offset `+0x88`. |
| `OnRecvStockExchangeSystem_UserFinishList` (thunk `0x14163c4c0`) | Clears pending flag `+0xA2` and processes the parser-provided 20-byte-record collection into the local finished-list UI data. |
| `OnRecvStockExchangeSystem_UserSellList` (thunk `0x14163c600`) | Clears pending flag `+0xA3` and processes the parser-provided 24-byte-record collection into the local user-sell-list UI data. |
| `OnRecvStockExchangeSystem_UserSellCancelOK` (`0x1401be840`) | Clears pending flag `+0xA4`, removes the matching record from a local 24-byte-entry collection using the first 32-bit field as the key, then calls `0x1401bd010` to issue a UserSellCount request (outer 2168 / inner 12). |
| `OnRecvStockExchangeSystem_UserPointReceiveOK` (`0x1401bec90`) | Clears pending flag `+0xA5` and removes a matching local 24-byte-entry record; the callback's two consumed values and UI collection are described in §§21–22. |

### Data-shape observations

- The List callback's record collection uses 16-byte entries. The code compares the first 32-bit field as a key and replaces an existing record or appends a new one.
- ContentInfo is represented locally as four 32-bit fields (16 bytes); its first field is used to locate the corresponding entry.
- UserFinishList records are 20 bytes each; UserSellList records are 24 bytes each. These widths are independently visible in both the receive parser and the callback-side collection iteration.
- UserSellCancel and UserPointReceive both operate on local 24-byte entries and remove a matching key. This similarity does not prove the two collections have identical business meaning.
- The callback-local pending flags are independent offsets `+0x9E` through `+0xA5`; they should not be collapsed into one global busy flag in a Server model.

### Follow-up flow confirmed

Two UI follow-up requests are now directly visible:
1. Receive inner **2** invokes the UserSellList request sender (inner **14**) through callback slot `+0x3260`.
2. UserBuyOK invokes the DetailInfo action path, which sends inner **6**. UserSellCancelOK invokes the UserSellCount sender, which sends inner **12**.

These are Client-side follow-up actions, not additional ACK pairings. They matter when testing the Exchange UI because one successful response may immediately trigger another request.

### Implementation boundary

- **CONFIRMED:** callback-local pending-flag transitions, record widths, key-based local collection operations, and the two follow-up request paths above.
- **UNKNOWN:** the semantic meaning of each record field, currency/item identifiers and units, server-side validation, authoritative persistence, and database procedure/table mapping.
- A compatible Server implementation must preserve the observed payload widths/order and response sequencing, but must not treat Client-side local collection updates as proof that the Server persisted the corresponding state.

No Server code, opcode mapping, SQL, runtime configuration, Release build, or live Client test was changed/performed by this analysis.


## 28. R188607 Stock Exchange — AgentServer route and handler gap audit

The current AgentServer branch `work/r187237-room-inner-opcode-compat` was inspected against the Client protocol proven in §§20–27. This is a read-only audit of the checked-in Server source, not a live runtime capture.

### RX boundary and dispatch findings

1. `AgentServer.Structuring.Opcode.R188607OpcodeTable` contains a legacy-name intersection table. Its approved RX list is intentionally empty; the production resolver therefore leaves unlisted raw values unchanged.
2. `OpcodeRxResolver.Resolve` returns the raw wire value unchanged when there is no approved mapping.
3. `ClientConnection.HandleReceived` resolves the outer opcode once, then has explicit R188607 raw interception branches for packed Room and GuildMatch traffic. There is no raw-2168 branch in that interception block.
4. The legacy `Opcodes` enum contains `eServer_THANK_OFFERING_PROTOCOL = 2170`, but no enum member with value **2168**. The R188607 mapping table preserves the existing raw **2162 → logical 2170** Thank Offering mapping.
5. The ordinary switch has no Stock Exchange outer-2168 case. Its default path calls `PackedAckMap.TrySendEmptyAck`, then `LobbyUnhandledHandle.TryHandle`, then logs an unhandled opcode when neither claims it.
6. Neither `PackedAckMap` nor `LobbyUnhandledHandle` contains a handler for logical/raw **2168**.

**Conclusion:** under the current R188607 profile, an incoming Client outer opcode 2168 remains 2168 and reaches the default/unhandled path. It is not routed to a Stock Exchange parser or an Exchange business handler. This is a source-code routing conclusion; a live packet capture is not required to establish the missing switch path, but runtime behavior still depends on the selected profile and configuration.

### Existing Exchange-like systems are separate protocols

The repository has older systems with similar names. They must not be reused as if they implement the new Stock Exchange outer-2168 protocol:

| Existing Server system | R188607 raw → legacy logical | Existing route | Why it is not the new Stock Exchange |
|---|---|---|---|
| `EXCHANGE_SYSTEM_GET_USE_INFO` | 65 → 1422 (request); 486 → 2023 (ACK) | `ExchangeHandle.Handle_GetExchangeSystemInfo` | Separate outer opcode; reads a single 32-bit system number and sends legacy ACK 2023 |
| `EXCHANGE_SYSTEM_EXCHANGE` | 1855 → 351 (request); 1555 → 526 (ACK) | `ExchangeHandle.Handle_ExchangeItem` | Separate outer opcode; reads key, exchange ID, count and calls `usp_exchangeSystem_ExchangeEx` |
| `ITEM_TRADING` | 112 → 406 (check); 892 → 920 (trade); 845 → 307 (complete) | `ItemTradeHandle` | Separate item-conversion/ticket system using `usp_ItemTrading_*` procedures |
| `USERPOINT_VER2` | 1127 → 1924 (request); 364 → 1010 (ACK) | `LobbyHandle.Handle_GetUserPoint` | Separate generic user-point protocol |
| `THANK_OFFERING_PROTOCOL` | 2162 → 2170 | Thank Offering nested protocol switch | Must remain intact; raw 2162 must not be stolen by Stock Exchange routing |

The Server source confirms these systems have their own handlers, packet classes and/or stored-procedure calls. Their names and data types do not establish compatibility with Stock Exchange's outer 2168, nested commands 2–21, or its 16/20/24-byte response records.

### Data/persistence evidence currently missing from this repository

- The checked-in repository tree contains no `.sql` / `.mysql` source files and no files named for Stock Exchange or Auction.
- The Client resource path `script/EventChannelRenewal/Exchange/EssenStockExchangeItemInfo.txt` is present in the Client binary, but the Server repository does not contain the corresponding resource or a matching data model.
- The old `ExchangeHandle` calls `usp_exchangeSystem_Exchange` / `usp_exchangeSystem_ExchangeEx`; these procedures are not defined in this repository tree. This does not prove they are absent from the user's live database.
- No matching Stock Exchange procedure names, tables, authoritative catalog, price rules, listing ownership, or transaction model can be established from the checked-in Server source alone.

### Safe implementation decision

Do **not** map raw 2168 to legacy logical 2170, do not alter raw 2162 → 2170, and do not route it into `ThankOfferingSystem`, `ExchangeHandle`, `ItemTradeHandle`, or generic UserPoint handlers.

The correct future boundary is a dedicated R188607 raw-opcode interception for outer 2168 before the legacy enum switch, followed by a dedicated nested-command parser. However, adding only a parser would not make the feature functional: valid response construction and transactional behavior still require the authoritative Stock Exchange data schema and business rules. No empty ACK should be emitted for the variable-length response branches.

### Evidence and files inspected

- `AgentServer.Network.Connection/ClientConnection.cs`: RX resolution, R188607 raw interception, legacy switch and default path.
- `AgentServer.Structuring.Opcode/OpcodeRxResolver.cs`: unchanged-raw behavior for unapproved opcodes.
- `AgentServer.Structuring.Opcode/R188607OpcodeTable.cs`: existing 2162 → 2170 mapping and no approved Stock Exchange route.
- `AgentServer.Structuring.Opcode/Opcodes.cs`: legacy Exchange, ItemTrading, UserPoint and Thank Offering enum values.
- `AgentServer.Packet/PackedAckMap.cs` and `AgentServer.Packet/LobbyUnhandledHandle.cs`: no 2168 handler.
- `AgentServer.Packet/ExchangeHandle.cs`, `AgentServer.Packet/ItemTradeHandle.cs`, `AgentServer.Holders/ItemTradingHolder.cs`: separate existing feature implementations.

No production Server code, opcode table, SQL, configuration, Release build, or live Client test was changed/performed by this audit.


## 29. TR Auction ACK 5 / ACK 7 — callback binding and corrected wire schemas (2026-12-22)

A second parser-to-vtable pass used the SHA-256-identified R188607 executable (`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) to follow the two variable-length TR Auction responses beyond the nested dispatcher. This section supersedes the **ACK 7 row in §14** where it says five Int32 values + one byte (21 bytes) and callback slot `+0x3360`, and supersedes the trailing-scalar description for ACK 7. The exact helper and callback code show a different layout.

### Callback vtable cross-check

The `CTRNetEventHandler` vtable address point is `0x141f51f08`. The function pointers at the slots used by the TR Auction parser resolve as follows:

| Vtable slot | Target function | Named Client callback / behavior |
|---:|---:|---|
| `+0x3338` | shared error callback | `CNetClientManager` TR Auction error path; receives the command-specific ACK error string |
| `+0x3340` | `0x14163d520` | `CTRNetEventHandler::OnRecvGetAuctionInfo` |
| `+0x3348` | `0x14163d580` | `CTRNetEventHandler::OnRecvUnRegist` |
| `+0x3350` | `0x14163d660` | `CTRNetEventHandler::OnRecvRegist` |
| `+0x3380` | `0x14163dd80` | `CTRNetEventHandler::OnRecvGetAttendanceResult` |
| `+0x3388` | `0x14163df50` | `CTRNetEventHandler::OnRecvGetRewarded` |
| `+0x33A0` | `0x14163e390` | `CTRNetEventHandler::OnRecvJoin` |

The function pointers were read from the vtable data at the exact offsets calculated from the address point; callback names were independently verified from the strings referenced in each function body. In particular, ACK 7's helper ends by calling `+0x3380`, not `+0x3360`.

### ACK 5 — GetAuctionInfo

Parser branch: `0x1407bcf7d`. Outbound request command 4 → receive command 5.

The receive parser reads this body after nested command 5:

1. `status`: Int32.
2. `optionalValue`: Int64 only when `status` is 1 or 6.
3. `state`: Int32.
4. `time`: Int64.

It invokes callback slot `+0x3340` with the status, optional Int64 (zero-initialized if the conditional read is skipped), and pointer to the trailing state/time pair. The target callback `0x14163d520` is named `OnRecvGetAuctionInfo`; its log format records the status and optional 64-bit value. It then forwards the trailing Int32/Int64 pair into the local `CTREventAuctionManager::setAuctionState` path, whose diagnostic format explicitly labels the values `state(%d), time(%I64d)`.

**Confirmed meanings:** trailing Int32 = Auction state; trailing Int64 = Auction deadline/time. The Client compares the state-2 `time` value against its synchronized Server clock and formats the remaining interval as MM:SS. The active Server GET_SERVER_TIME path sends `DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()` through raw ACK1926; therefore the Auction deadline consumed by this Client must use the same absolute Unix-millisecond clock domain. Client state labels are mapped in §31. **Still unknown:** what Auction schedule/data chooses the state and deadline, the optional Int64 business meaning (it is another deadline-like value on the same clock), and status semantics beyond the parser's `1`/`6` conditional-read behavior. Do not substitute a local wall-clock or a GUI duration.

### ACK 7 — AttendanceResult

Parser helper: `0x1407bd6c0`. Outbound request command 6 → receive command 7.

The helper reads:

1. `status`: Int32. Nonzero routes to shared error slot `+0x3338` with `CNetClientManager::TR_Auction_Protocol_GET_ATTENDANCE_RESULT_ACK`.
2. On status zero, `count`: Int32.
3. `count` records. Each record is **25 bytes**, in this exact wire order:

| Within each record | Type | Width | Evidence / Client interpretation |
|---:|---|---:|---|
| 0 | Int32 | 4 | Copied to the Client record's `type` field (`+0x38`) |
| 4 | Byte | 1 | Normalized to boolean (`byte == 1`) and copied to `take` (`+0x3C`) |
| 5 | Int32 | 4 | Bid key/value; copied to the tree key and the `bid` / `order` fields |
| 9 | Int32 | 4 | `item` field |
| 13 | Int32 | 4 | `bidCost` field |
| 17 | Int32 | 4 | `minCost` field |
| 21 | Int32 | 4 | `maxCost` field |

The parser creates an internal Client record with fields read by the callback at offsets `+0x1C` through `+0x3C`. The callback log string at `0x141f4dbd0` labels those values, in order, as `bid`, `order`, `item`, `bidCost`, `minCost`, `maxCost`, `rank`, `type`, and `take`. The Client duplicates the bid value into its `bid` and `order` slots and initializes the `rank` slot to zero; those two internal values are not two separate wire Int32s. The `type` and `take` internal fields come from the first Int32 and Boolean byte respectively. This distinction is important: the wire record is six Int32 values plus one byte, not nine serialized fields.

After constructing the list, the helper calls vtable slot `+0x3380` with the list pointer. It does **not** read a trailing Int32 and Int64 after the records. The target callback `0x14163dd80` is named `OnRecvGetAttendanceResult`; it iterates the Client records and emits the named field log above, then forwards the result to an internal Auction manager object identified by factory key `0x4E2E` (20014). That factory key is a Client object/factory identifier, not a wire opcode or DB key.

**Confirmed:** status/count framing, 25-byte row wire layout, boolean normalization, internal field mapping, callback slot and local callback name. **Still unknown:** the business validation and meaning of `type`, whether the duplicated `bid`/`order` value has distinct Server-side semantics, ranking rules, authoritative item catalogue/cost source, and how the Client manager mutates UI state after the callback. No Server DB table or settlement rule is established by this callback.

### Server capture diagnostic updated

`TRAuctionR188607Handle` now records a parser-derived expected ACK body shape alongside the request/ACK command association:

- request 4 → ACK 5: status Int32, conditional Int64 for statuses 1/6, state Int32, time Int64;
- request 6 → ACK 7: status Int32, success count Int32, then 25-byte rows in the order above;
- requests 8/10/12/14 → ACK 9/11/13/15: status Int32 only.

This is diagnostic metadata only. Raw outer opcode 2170 remains R188607-only capture; no Auction ACK is sent and no DB mutation is performed. A focused static acceptance assertion now protects the ACK5/ACK7 shape strings. The test has not been executed in GitHub Actions or locally, and no Release build or live Client test has been performed.

### Updated implementation boundary

The Client parser shapes are now sufficiently specific to write byte-accurate serializers for ACK5 and ACK7, but not to produce truthful Server data. Before enabling responses, still resolve the R188607 authoritative Auction phase and deadline source, optional Int64 business meaning, attendance row source, bid/item/cost meaning, result status codes, transaction behavior, and failure rules. The Client clock basis is now established as synchronized Unix milliseconds, but that does not supply the runtime Auction data. Keep ACK9/11/13/15 as status-only protocol shapes; their success/error semantics and DB operations remain feature-specific and unproven. Preserve raw 2162 → logical 2170 Thank Offering and use raw-send transport for any future raw-2170 ACK.


## 30. TR Auction Join request — BiddingPrice field traced from the Atelier GUI

This section extends §§11–14 and §29 with the Client-side source of the second Int32 in `request_AuctionJoin` (raw outer 2170 / nested command 12). It does not establish the Server's authoritative bid validation or settlement rules.

### GUI resource and input constraint

- Resource: `gui3/2025_atelier/lobby/2025_atelier_auctionpopup.gui`
- Client blob SHA: `d9ca496c3f9a4bc808e9bb8894331e972749371f`
- Control: `Edit` named `BiddingPrice`
- `MaxNumChars`: 20 (Int32; raw bytes `14 00 00 00`)
- `PasswordMode`: 0
- `TextOptionOffset`: raw bytes `00 00 80 3F` (IEEE-754 1.0); its GUI property meaning is not established by this trace.

The detailed raw values and the Server/client configuration boundary are recorded in the separate parameter report [`R188607_PointGathering_Configurable_Parameters.md`](R188607_PointGathering_Configurable_Parameters.md), section “Atelier TR Auction — BiddingPrice input constraint”.

### UI callback → validation → request builder

The Bidding popup child `buyBtn` callback is at `0x140189D10`. Its request path reaches callsite `0x14018A24E`, which invokes the named `CNetClientManager::request_AuctionJoin` builder at `0x140759C90`.

The callback does the following:

1. Uses the Edit-control value path at `0x141c67320` to obtain an integer from the `BiddingPrice` input.
2. Stores the parsed value temporarily at callback context `+0xE8`.
3. Compares it with the 32-bit value at callback context `+0xE4`. The comparison gates the send path; the exact semantic source of `+0xE4` is not yet identified, so it is recorded as a local upper-bound candidate rather than a confirmed price limit.
4. Checks the pending flag at context `+0xF0`; if already pending, the callback does not issue another Join request. Otherwise it sets the flag.
5. Copies the parsed `BiddingPrice` value into context `+0xEC` and passes it as the **second** Int32 argument (`r8d`) to the request builder.
6. Passes the separate Int32 at context `+0xE0` as the **first** request argument (`edx`). The business meaning of this first value remains unknown.

Therefore the concrete Join request body after the nested command is:

| Position | Width | Source | Meaning / confidence |
|---|---:|---|---|
| Argument 0 | Int32 (4 bytes) | Bidding dialog context `+0xE0` | Opaque value; source/meaning not yet identified |
| Argument 1 | Int32 (4 bytes) | Parsed `BiddingPrice` Edit value, staged at context `+0xEC` | Confirmed to originate from the user-entered BiddingPrice field |

The command-12 wire shape remains 8 argument bytes after the 4-byte nested selector. The Server capture adapter now logs both values, labelling the second as `biddingPrice`; this is diagnostic only and does not authorize a bid or mutate state.

### Implementation boundary

- **CONFIRMED:** the GUI control exists, `MaxNumChars=20`, the callback parses the control's value, the parsed value is the second Int32 sent in command 12, and the callback guards duplicate pending submissions.
- **STRONGLY SUPPORTED:** context `+0xE4` is an upper-bound value because the parsed value is compared against it before the send branch. Its origin and authoritative semantics are not yet identified.
- **UNKNOWN:** first argument `+0xE0` meaning; source/unit of the `+0xE4` bound; allowed price increments, minimum/maximum values, currency/item cost, Server-side eligibility/ownership checks, Auction DB schema and transaction/settlement behavior.
- `MaxNumChars=20` is only a GUI text-length setting. It is not a proven numeric maximum, currency precision, database column width or server validation rule.
- Server must independently validate a received bid against authoritative R188607 auction state and pricing rules. Do not trust Client-side input validation and do not use the logged value as a charge/grant instruction.

No Auction ACK was enabled and no SQL, database mutation, Release build, GitHub Actions run or live Client test was performed by this static trace.

## 31. R188607 Server-time synchronization and TR Auction deadline domain (2026-12-23)

### Server-time protocol crosswalk

The R188607 manifest (`tools/trgame_client_opcodes_R188607.tsv`, blob `32dad2c7b2b50c2722244571ded5dd295989d280`) identifies `eServer_GET_SERVER_TIME_REQ` raw `762` and `eServer_GET_SERVER_TIME_ACK` raw `1926`. Server `R188607OpcodeTable.cs` (blob `72baf3793eeb60ab2081f0cf73f8970483d88a76`) maps request `762 → logical716` and ACK `logical1287 → raw1926`.

On the Server, `ClientConnection` dispatches logical `eServer_GET_SERVER_TIME_REQ` to `LobbyHandle.HandlePingTime`. That method generates `DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()` and sends `PingTime`; `PingTime` writes logical ACK `eServer_GET_SERVER_TIME_ACK` followed by the Int64. The separate `eServer_GET_SERVER_TIME_ACK` serializer using `Utility.CurrentTimeMilliseconds()` is not the serializer called by this handler.

### Client callback and synchronized clock

The Client function `0x1415CE570` is named by its referenced diagnostic/source strings as `CTRNetEventHandler::onRecvServerTime(const __int64 &,bool)`. Its pointer occupies `CTRNetEventHandler` vtable slot `+0x2F0` (entry `0x141F521F8`, address point `0x141F51F08`). It passes the received Int64 to Clock sync routine `0x140ECD890` via Clock manager `0x140ECD820` (`0x1428F02A0`). The sync routine compares Server time with the local high-resolution counter converted to milliseconds and existing offset; it refreshes the offset when the absolute difference exceeds 100 ms.

This closes the time basis: the active Server response is Unix epoch milliseconds, and the Client Clock uses that Server value as its synchronized time domain. It is not a local machine wall-clock value and must not be silently timezone-shifted.

### Auction ACK5 state/deadline consumers

`OnRecvGetAuctionInfo` (`0x14163D520`, callback slot `+0x3340`) writes conditional `optionalValue:Int64` to Auction manager `+0x18`, then writes `{state:Int32,time:Int64}` to `+0x20/+0x28`. The state consumer `0x14015F140` maps state 1 to `AuctionStart`, state 2 to a countdown, state 3 to `BattleState7`, state 4 to `AuctionResultWait`, state 5 to `AuctionResultEnd`, and unknown values to the `BattleState7` fallback. State 2 compares manager `+0x28` against the synchronized clock and formats the remaining milliseconds as `%02d:%02d`.

Timer-update consumer `0x140184190` reads the optional Int64 from manager `+0x18`, subtracts the same synchronized clock and converts the remaining milliseconds to seconds before updating a timer control. Thus the optional field is deadline-like and shares the Unix-millisecond clock domain; its exact business meaning remains unknown.

**No Server Auction implementation is enabled by this finding.** The source for current phase/state, phase schedule/deadline and optional-value meaning remains missing. `JoinWaitTime=5`, `BiddingTime=10`, and `BreakTime=5` in the selected Atelier GUI resource are raw duration settings with unknown unit; they are not Unix-millisecond timestamps. Keep `TRAuctionR188607Handle` capture-only until those data/transaction contracts are proven.

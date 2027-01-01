# CURRENT G01 NEXT ACTION — prove the Client-side Atelier Event Tab / TypeID47 root gate (2027-01-01)

**Primary goal:** explain why Lobby Event → 2025 Atelier does not open / remains blank. SeasonPass visibility is not the root-page fix.

## Proven and closed for this symptom
- useCompetitionEvent=34 is ClientVisible in supplied runtime evidence and satisfies the TypeID47 pre-factory setting predicate.
- EventChannelListInfo contains 2025Atelier,45,47; native builder has a TypeID47 factory branch.
- PartyUserInfo server path sends PartyType 148 (valid TypeID47 window is exactly 148 or 149); PlayerCount and raw2117 Schedule include all ten Atelier RoomKinds.
- SeasonPass Kind19 now reaches UserInfo ACK (4 rows / payloadBytes130) after the controlled DB test. This is nested feature data, not evidence the Event root opens.
- User confirms Client and GUI resources are complete official-server files. Do not frame blocker as missing resources or ask for package again.
- EventChannelRenewal is a separate UI family; do not mix it into TypeID47.

## Exact remaining Client proof
Use one fresh Client session and capture these state transitions in order:
1. TypeID47 activation callback 0x14016CCC0.
2. Immediately before root gate in 0x140D3F510, read Client manager word manager+0x9788. It must be 148 or 149.
3. At root loadGUI call 0x140D3F5AC, record RAX return and TypeID47 owner +0x30.
4. At readiness predicate 0x140D3FFF0, record result and DWORD at rootUI+0x18; pass condition is (value & 0x2) != 0.
5. Record whether execution continues past the TypeID47 callback or enters cleanup.
6. If root succeeds, separately record SelectMode child 0x140D4DEFA and Sylinder child 0x1400C4730 return pointers. Then verify visible Join_1–Join_10 controls and MyAtelierBtn.

Interpretation:
- PartyType outside 148/149 → trace Client receive/order of PartyUserInfo ACK; do not change LOGIN_OK reserved bytes speculatively.
- Root loader returns null → inspect Client loadGUI diagnostic and resource-provider result.
- Root non-null but readiness bit clear → investigate root UI initialization/ready state.
- Root ready but child missing → inspect dedicated child load and parent binding path.
- All GUI ready but Join controls disabled → continue into Atelier room data/control binding; only then test Join_1 and capture raw207.

## Do not change while this proof is pending
- No PartyType, PlayerCount, Schedule, raw2117, ACK serializer, opcode-map, or DB map-row changes.
- Do not add an ACK for TR Auction raw2170 without proven command-5 data semantics.
- Do not patch parent SubDlgRouteJ/N based only on Research snapshot; TypeID47 also directly supplies Atelier child paths.
- Keep Kind19 test row and rollback ledger until SeasonPass sub-UI test concludes; this is separate evidence.

## Next checkpoint
After Client state trace, update this file with observed gate outcome and decide whether the next fix belongs to Client state/order, GUI initialization, or a specific child/data handler. No new user-side test is claimed by this checkpoint.
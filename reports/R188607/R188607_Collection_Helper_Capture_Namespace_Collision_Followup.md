# R188607 Collection Helper — Capture Namespace Collision Follow-up

Date: 2026-12-14

## Scope

This note narrows the interpretation of the retained `intercept.txt` entries for Collection Helper Mission. It does not change production source or approve new opcode mappings.

## Direct source facts

The current `csv/trgame_unpacked_opcode.csv` contains these raw-wire rows:

- `312,eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK,b4`
- `615,eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ,`
- `742,eServer_RESETTABLE_COMPETITION_EVENT_PARTY_JOIN_REQ,`
- `1485,eRoom_ROOM_OPTION_MODIFY_ITEMMODE_REQ,`

The current generated `R188607OpcodeTable.cs` contains:

- `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK`: raw 312 -> logical 1976
- `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ`: raw 615 -> logical 1747

`R188607BroadTestMappingSet` derives its RX and TX maps only from `R188607OpcodeTable.All`. Its RX direction is raw -> logical; its TX direction is the inverse. Therefore, based on this source, the broad mapping set does not define 1485 -> 1747 or 1976 -> 742.

## Capture interpretation

The retained capture log labels these packets:

- C->S raw 1485, logical 1747, Collection Helper request, bytes `CD-05-01`
- S->C raw 742, logical 1976, Collection Helper ACK, bytes `E6-02-00-00-00-00`

However, the CSV assigns raw 1485 and raw 742 to different names/namespaces. Thus the capture's combined raw/logical/name fields are not sufficient to prove a valid AgentServer outer-opcode translation. The trace may be joining raw IDs and logical enum names across namespaces, or may be recording a separate translation layer. The exact logger provenance must be established before using these labels as mapping evidence.

## Required next proof

1. Inspect the capture-generation script/source that emitted `raw`, `logical`, `map=yes`, and both name columns.
2. Determine whether `raw` is the socket-level AgentServer opcode, an intermediate opcode, or a room/inner namespace value.
3. Trace the Client request sender from its candidate pre-transport opcode through the final socket payload.
4. Trace Server TX at the final SendAsync boundary and establish which opcode bytes are actually emitted.
5. Only then add a narrowly scoped namespace-aware mapping and regression test.

## Safety decision

Do not add 1485 -> 1747 or 1976 -> 742 to the shared outer opcode table based only on the current capture annotation. Do not change the CSV rows for raw 1485 or 742: they currently identify other protocol names. No production source changes are made by this note.

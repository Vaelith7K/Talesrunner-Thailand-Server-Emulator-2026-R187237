# G01 — 16:25 Runtime confirms raw2117 ID-first payload; TypeID47 setting preflight remains open

Date: 2026-12-31
Target: R188607 / G01 Lobby Event / 2025 Atelier
Branch: `work/r187237-room-inner-opcode-compat`

## Runtime evidence supplied by user

Connection: `a354054c-000001`, userNum=1, session=-540212746.

```text
R188607 SeasonChannelSchedule TX submitted connection=a354054c-000001 userNum=1 logical=2125 raw=2117 map=true payloadBytes=93 frameBytes=103 logicalPayloadHex=4D-08-01-00-00-00-01-00-00-00-13-00-32-30-32-36-2D-30-31-2D-30-31-20-30-30-3A-30-30-3A-30-30-13-00-32-30-39-39-2D-31-32-2D-33-31-20-32-33-3A-35-39-3A-35-39-27-00-33-39-32-2C-33-39-33-2C-33-39-34-2C-33-39-35-2C-33-39-36-2C-33-39-37-2C-33-39-38-2C-33-39-39-2C-34-30-30-2C-34-30-32
```

## Decode and proof boundary

- `4D-08` = logical opcode 2125.
- `01-00-00-00` = one schedule row.
- `01-00-00-00` = row ID 1, confirming ID-first order.
- `13-00` = Start string length 19, followed by `2026-01-01 00:00:00`.
- Next `13-00` = End string length 19, followed by `2099-12-31 23:59:59`.
- `27-00` = RoomKinds string length 39, followed by `392,393,394,395,396,397,398,399,400,402`.
- `map=true`, raw=2117, payloadBytes=93 and frameBytes=103 show the running AgentServer submitted the correctly laid out logical packet through its configured TX translation path.

This closes the previous uncertainty about whether the live process had the ID-first serializer. It does not prove Client raw2117 receipt or UI rendering, and it does not explain missing Join controls by itself.

## Other lines in the supplied excerpt

- raw957/logical65 arrived; Type47 gate writer queued with PartyType148/SubPartyType0.
- Server logged activeEventType34 and schedule row1 with the ten Atelier RoomKinds.
- raw1280/logical598 and raw1682/logical301 followed. They are PartyInfo and TodayGame requests, not QuickJoin.
- No raw207 QuickJoin appears. With no visible Join button, this is expected and is not a Server RoomKind failure signal.
- The excerpt contains no `TraceR188607Type47ServerSetting` line. That marker is emitted during login, before sending cached logical1200/raw193 GameServerSetting. Because the provided excerpt begins at 16:25:49 and shows an already logged-in session, missing marker here is inconclusive.

## Next gate: Client-visible useCompetitionEvent=34

R188607 Client pre-factory predicate `0x141058C50` looks up `useCompetitionEvent` in CNetClientManager+0x93C8, applies `atoi`, and requires 34 at `0x141059287`. A failed predicate prevents TypeID47 construction before factory `0x141059330`.

ServerSettingHolder adds a memory-only Client-visible value 34 only if the DB has no explicit key. An explicit row suppresses that fallback; a ServerOnly row is omitted from raw193, and a Client-visible wrong value fails the predicate. Existing server diagnostic `TraceR188607Type47ServerSetting` records the startup-loaded snapshot immediately before cached raw193 packet submission.

## Required next evidence

Capture one fresh login from the first login lines through:

```text
TraceR188607Type47ServerSetting ... key=useCompetitionEvent state=... source=... value=... fdOnlyServerSetting=... clientWireSettingCount=... logicalOpcode=1200 expectedRaw=193 packetBytes=...
```

Then inspect raw193 TX mapping in that same login. Interpret:

1. `ServerOnly` or value not parsing to 34: run the existing read-only SQL query and review the exact DB row before any correction.
2. `ClientVisible`, value 34: Server's settings snapshot is correct; verify raw193 delivery and Client map-complete flag before tracing LobbyChannelDlgEvent root/resource and TypeID47 descriptor loading.

Do not change RoomKind/PlayerCount rows, PartyType, Schedule row ID, dates, or raw2117 serializer. No Client source exists and no Client rebuild is possible/required. No Release build or raw193 Client-receive test is claimed in this report.

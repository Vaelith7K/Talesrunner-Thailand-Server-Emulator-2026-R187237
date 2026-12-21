# ACTIVE NEXT TASKS — R188607

Last consolidated: 2026-12-22
Canonical scope authority: `.ai/WORK_REGISTRY.md`
Historical detailed queue preserved verbatim: `.ai/archive/NEXT_TASKS_pre_registry_20261222.md`

## Active execution: G01 — Lobby Event ONLY

Do not start Type155, Type49, MyRoom, PC Room, Emblem, or unrelated system implementation while G01 is active. Their findings remain preserved and are registered under their owning group in `.ai/WORK_REGISTRY.md`.

### G01 task sequence

1. **G01-001 — Event Channel entry and gate**
   - Prove the Lobby GUI callback for `EventChannelBtn` and keep it separate from `GoToPark_169`.
   - Resolve the final writer/value for Client manager +0x9788 (accepted values 148/149). Server source tracing found that login-time PartyUserInfo can overwrite the initial LOGIN_OK value using persisted UserCompetitionEventPartyInfo.fdPartyType; an R188607-only diagnostic now records the exact PartyType queued. Verify runtime value/order before changing either packet.
   - Do not reapply the withdrawn incorrect reserve-field patch or fabricate TeamIndex.

2. **G01-002 — Type47 activation / Event page bootstrap**
   - Preserve the traced Type47 path and activation requests: raw2169 ItemCollection inner2/theme23/flag0; raw2170 TR Auction command4.
   - Establish which responses/data populate the page and what currently prevents the Event page from displaying correctly.
   - Keep already-handled ItemCollection theme reads on the existing path.

3. **G01-003 — PointGathering and TR Auction**
   - Resolve raw2184 PointGathering command0 response/data/schedule against the Client nested ACK parser and resource family. Client resources expose board identity/lifecycle, default reward groups, level thresholds, point-add logic, step/special-step rewards and charge rules; entry 82 is enabled through 2026-12-22 07:00 in the checked-in resource, but this is not Server DB proof. Keep raw2184 capture-only; do not reuse the older CompetitionEvent PointGathering_MyInfoAck without proving wire/body equivalence. See `reports/R188607/R188607_PointGathering_Client_Resource_Crosscheck.md`.
   - Resolve TR Auction raw2170 commands and ACK/data/transaction semantics individually (cmd4, cmd6, cmd10/ACK11, cmd12/ACK13).
   - Preserve capture-only guards until response contracts and authoritative data are proven.

4. **G01-004 — My Atelier individual reward**
   - Resolve CollectionType187 reward data source, selected-row argument meaning, atomic claim rules, and exact inner7 EVENT_REWARD_ACK fields.
   - Keep current R188607 inner6 capture-only guard fail-closed until evidence supports implementation.

5. **G01-005 — Remaining Lobby Event controls and mission status**
   - Trace SeasonPassBtn, ExchangeBtn, CollectionBtn and remaining child actions from R188607 Client callsites.
   - Resolve Event Mission Status ACK field semantics and Lobby Quest User Info payload.
   - Do not conflate Emblem Event List/User Info with Lobby Event.

6. **G01-006 — Integration verification**
   - Build the exact changed solution/configuration.
   - Run focused acceptance tests, including the four R188607 Lobby Event capture/dispatch checks now wired into the manual compatibility workflow (EventChannelRenewal, PointGathering, TR Auction and My Atelier claim isolation).
   - Test clean server startup and live R188607 path: Lobby → Event Channel → Event page → feature actions.
   - Record each evidence level; no completion claim without live Client evidence.

## Change boundary

- Production changes are limited to G01-owned Lobby Event handlers, serializers, data access, narrowly required LOGIN_OK integration, and focused tests.
- Do not change unrelated Type155/Type49/PC Room/MyRoom/Emblem/social/gameplay logic.
- Do not change shared opcode translation or generic ACK behavior unless an exact G01 packet path proves it necessary and regression tests cover other profiles.
- Keep ClientProfileId=R188607 behavior isolated from other profiles.
- Client R188607 is the specification; 2021 DB/server is reference-only.

## Nine-group board

See `.ai/WORK_REGISTRY.md` for the canonical nine groups, scope ownership, exclusions, dependencies and acceptance gates. G01 is the only active implementation queue; G02–G09 remain registered and queued.

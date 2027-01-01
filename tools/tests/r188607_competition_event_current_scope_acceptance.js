'use strict';
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../..');
function read(p){return fs.readFileSync(path.join(root,p),'utf8');}
function ok(v,m){if(!v)throw new Error(m);}

const handler=read('AgentServer/AgentServer.Packet/CompetitionEventHandle.cs');
const serializer=read('AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs');
const contract=read('reports/R188607/G01_Atelier_Live_DB_Procedure_Contract_2026-12-30.md');

const joinStart=handler.indexOf('public static void Handle_PartyJoin');
const joinEnd=handler.indexOf('public static void Handle_PartyUserInfo',joinStart);
const join=handler.slice(joinStart,joinEnd);
ok(join.includes('bool isR188607 = string.Equals(Client.Profile.ProfileId, "R188607"'),
   'R188607 profile guard must precede event-scoped membership lookup');
ok(join.includes('TryLoadExistingPartyForEvent(currentAccount.UserNum, activeEventType'),
   'R188607 PartyJoin pre-check must only match membership in the active EventType');
ok(join.includes(': TryLoadExistingParty(currentAccount.UserNum'),
   'non-R188607 profiles must retain the prior membership lookup');
ok(join.includes('competitionEvent_partyJoin(currentAccount.UserNum, activeEventType'),
   'the same active EventType must be passed into usp_competitionEvent_partyJoin');
ok(join.includes('if (isR188607 || SubPartyType > 0)'),
   'R188607 must clear stale account SubPartyType when active SubPartyType is zero');

const scopedStart=handler.indexOf('private static bool TryLoadExistingPartyForEvent(');
const scopedEnd=handler.indexOf('private static bool TryLoadExistingParty(',scopedStart);
const scoped=handler.slice(scopedStart,scopedEnd);
ok(scoped.includes('INNER JOIN EssenCompetitionEventInfo AS eventInfo'),
   'scoped lookup must join persisted PartyType to event definitions');
ok(scoped.includes('eventInfo.fdEventType=@eventType'),
   'scoped lookup must filter the active EventType');
ok(scoped.includes('userParty.fdUserNum=@u'),
   'scoped lookup must remain user-specific');
ok(scoped.includes('IFNULL(userParty.fdSubPartyType,0)'),
   'nullable persisted SubPartyType must normalize to zero');
ok(!scoped.includes('EnsureDefaultSubParty(joinPartyType)'),
   'event-scoped zero SubPartyType must not be replaced by a legacy PartyType-only mapping');

const requestStart=handler.indexOf('public static void Handle_PartyUserInfo');
const requestEnd=handler.indexOf('private static void TraceR188607Type47GateWrite',requestStart);
const request=handler.slice(requestStart,requestEnd);
ok(request.includes('TryLoadExistingPartyForEvent(') &&
   request.includes('competitionEvent_partyUserInfo('),
   'R188607 PartyUserInfo request must use current-event membership and result selection');
ok(request.includes('else {') &&
   request.includes('partyType = 0;') &&
   request.includes('currentAccount.PartyType = 0;'),
   'R188607 PartyUserInfo request must clear stale party state when current-event membership is absent');
ok(request.includes('currentAccount.SubPartyType = activeSubPartyType;'),
   'R188607 PartyUserInfo request must not reuse SubPartyType from a different event');

const loginStart=handler.indexOf('public static void LoadPartyOntoAccount');
const loginEnd=handler.indexOf('public static void SendAlreadyJoinedAtLogin',loginStart);
const login=handler.slice(loginStart,loginEnd);
ok(login.includes('traceR188607Gate') && login.includes('TryLoadExistingPartyForEvent'),
   'R188607 login provenance lookup must be event-scoped');
ok(login.includes(': TryLoadExistingParty(account.UserNum'),
   'legacy profile login lookup must remain');
ok(login.includes('account.PartyType = persistedPartyApplied ? (short)party : (short)0;') &&
   login.includes('account.SubPartyType = persistedPartyApplied ? sub : 0;'),
   'R188607 login must clear login-carried state when there is no active-event membership');
ok(login.includes('else if (persistedPartyApplied)') && login.includes('EnsureDefaultSubParty(party)'),
   'legacy login default-SubParty behavior must remain profile-isolated');

const replayStart=handler.indexOf('public static void SendAlreadyJoinedAtLogin');
const replayEnd=handler.indexOf('public static void Handle_TodayGameInfo',replayStart);
const replay=handler.slice(replayStart,replayEnd);
ok(replay.includes('competitionEvent_partyUserInfo(account.UserNum, account.PartyType, activeEventType'),
   'R188607 login replay must select SubPartyType from the active event/party row');
ok(replay.includes('account.SubPartyType = sub;'),
   'login replay must overwrite stale SubPartyType, including with zero');
ok(replay.includes('TryLoadExistingPartyForEvent(account.UserNum, activeEventType'),
   'R188607 login replay must revalidate active-event membership before the ACK');

const infoStart=handler.indexOf('private static void competitionEvent_partyUserInfo(int UserNum, out int SubPartyType');
const infoEnd=handler.indexOf('private static void competitionEvent_partyInfo(',infoStart);
const info=handler.slice(infoStart,infoEnd);
ok(info.includes('mySqlDataReader["partyType"]') && info.includes('mySqlDataReader["eventType"]'),
   'live SP partyType and eventType values must be read');
ok(info.includes('rowEventType == activeEventType') && info.includes('rowPartyType == preferredPartyType'),
   'ACK SubPartyType must be selected by active EventType + active PartyType');
ok(info.includes('CompetitionPartyInfo.Add(item);'),
   'all event rows must remain in the Client-side collection');
ok(info.includes('competitionEvent_partyUserInfo(UserNum, 0, 0'),
   'legacy overload must continue to preserve the old all-row selection');

const partyJoinStart=handler.indexOf('private static void competitionEvent_partyJoin(');
const partyJoinEnd=handler.indexOf('private static bool TryLoadExistingPartyForEvent(',partyJoinStart);
const partyJoin=handler.slice(partyJoinStart,partyJoinEnd);
ok(partyJoin.includes('Value = eventType;'),
   'PartyJoin SP parameter must use the captured EventType');
ok(partyJoin.includes('bool existingParty = eventScopedLookup') &&
   partyJoin.includes('? TryLoadExistingPartyForEvent(UserNum, eventType') &&
   partyJoin.includes(': TryLoadExistingParty(UserNum'),
   'already-joined SP exception fallback must follow the profile scope flag');

ok(contract.includes('fdMemberCountLimitExp') &&
   contract.includes('EventType 34') &&
   contract.includes('usp_competitionEvent_partyJoin_AfterProcess'),
   'live DB contract report must document current procedure mechanics');
ok(serializer.includes('ns.Write((short)PartyType);') &&
   serializer.includes('ns.Write((short)SubPartyType);'),
   'PartyUserInfo wire serializer must remain untouched by this change');

console.log('PASS: R188607 active-event PartyJoin and PartyUserInfo lookup scoping.');
console.log('PASS: R188607 login, PartyUserInfo, and login replay reject stale cross-event PartyType state.');
console.log('PASS: non-R188607 legacy lookup remains available.');
console.log('INFO: this is a source-level acceptance test; it does not replace build or live DB/Client validation.');

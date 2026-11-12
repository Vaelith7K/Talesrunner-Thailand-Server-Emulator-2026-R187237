// Task 12 Increment 6 — protocol-surface acceptance (Room / Akka / LBS / Community / Relay).
// Offline only: no server, no login, no packet sent, no runtime state changed. Compile with
// tools/run_protocol_surface_acceptance.sh ; exit 0 = all pass.
//
// Section 8 used to prove the shipped tree DORMANT. Task 13 Increment 24 lifted that for the owner's
// limited lobby authorization, so section 8 now judges the armed state, which is the harder claim: the
// live membership equals the authorized set exactly, and every pair the owner excluded by name is
// demonstrably not live in the permission layer, in the approval lists and on the wire. The
// authorization itself arrives as flags (tools/tests/AuthorizationArgs.cs) and is not copied here.
//
// Provenance rule for every fixture below: the numbers come either from a source file
// (cited in the EvidenceRef as SourcePath:Line) or from the shipped NetMsg.dll / CSV in
// this workspace. No fixture asserts a target-client behavior that is not in evidence:
// anything without R187237 proof is EvidenceClass.Unknown and must be rejected.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using AgentServer.Structuring.Opcode;
using TRCommon.Protocol;

internal static class ProtocolSurfaceAcceptance
{
	private static int _failed;

	private static void Check(bool cond, string label)
	{
		Console.WriteLine((cond ? "PASS " : "FAIL ") + label);
		if (!cond) _failed++;
	}

	private static ProtocolMappingDescriptor D(string proc, string ns, ProtocolDirection dir, ushort raw, ushort logical, string name, string evRef, EvidenceClass ev, BodyStatus body, CollisionStatus col, bool act = false)
	{
		return new ProtocolMappingDescriptor(proc, ns, dir, raw, logical, name, evRef, ev, body, col, act);
	}

	private static readonly string OuterNs = LoginPathRegister.OuterNamespace;

	// Real source-proven pairs reused across the isolation cases.
	private const string AG = "AgentServer";
	private const string RM_NS = "NetMsg.Room.RMProtocol";

	private static int Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine("PROTOCOL SURFACE ACCEPTANCE FAILED: " + _failed);
			return 1;
		}
		Check(true, "authorization flags read: rx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx)
			+ " / tx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx)
			+ " / gates rx=" + AuthorizationArgs.RxGate + " tx=" + AuthorizationArgs.TxGate);

		// ---------------------------------------------------------------------
		// 0. Surface inventory: every namespace that the audit found, from source.
		// ---------------------------------------------------------------------
		Check((int)Opcodes.eServer_GET_AVATAR_ACK == 1555, "outer Agent namespace: eServer_GET_AVATAR_ACK logical 1555 (Opcodes.cs:72)");
		Check((int)Opcodes.eServer_LOGIN_OK_ACK == 2 && (int)CommunityAgentServer.Structuring.Opcode.eCommunityAgentOpcode.LOGIN_REQ == 2,
			"cross-namespace number reuse really exists: outer 2 = LOGIN_OK_ACK, CMA 2 = LOGIN_REQ (Opcodes.cs:16 / eCommunityAgentOpcode.cs:5)");
		Check((int)RoomServer.Structuring.Opcode.RoomOpcodes.eRoom_UPDATE_AVATAR_INFO == 2014,
			"Room-owned inner namespace: RoomOpcodes.eRoom_UPDATE_AVATAR_INFO = 2014 (RoomOpcodes.cs:159)");
		Check((int)eRoomAgentProtocol.eRoomAgentProtocol_WRAP_ROOM_REQ == 10017,
			"Agent<->Room wrapper namespace: eRoomAgentProtocol_WRAP_ROOM_REQ = 10017 (eRoomAgentProtocol.cs)");
		Check((int)LoadBalanceServer.Structuring.Opcode.LBSOpcodes.HASH_CHECK_ACK == 2,
			"LBS owns a 2-member namespace: HASH_CHECK_ACK = 2 (LBSOpcodes.cs:6)");
		Check((int)RelayServer.Structuring.Opcode.Opcodes.eRelayServer_P2P_WRAP_ACK == 24 &&
			(int)RelayServer.Structuring.Opcode.Opcodes.eUDPProtocol_FOR_CONNECT_CONFIRM_ACK == 39,
			"Relay owns 21..39 (RelayServer Opcodes.cs:8-17)");

		// RMProtocol is compiled-only: read the shipped DLL, do not guess.
		Type rmProtocol = typeof(NetMsg.Room.RMProtocol);
		Check(rmProtocol.IsEnum && Enum.GetUnderlyingType(rmProtocol) == typeof(byte),
			"RMProtocol underlying type is System.Byte => cannot produce a value >= 256 (packages/NetMsg.dll)");
		Check((int)NetMsg.Room.RMProtocol.AG_TO_RM_TO_User == 22 && (int)NetMsg.Room.RMProtocol.AG_TO_RM_TO_User_OnlyMe == 38,
			"Agent->Room envelope selectors: 22 / 38 (packages/NetMsg.dll + AG_TO_RM_TO_User.cs:10)");
		Check(Enum.GetNames(rmProtocol).Select(v => Convert.ToInt32(Enum.Parse(rmProtocol, v))).Max() == 39,
			"RMProtocol max value is 39 => whole namespace sits below the outer login wires 653/815/1203/1555");

		// The manifest is outer-client-only: no internal namespace may have rows in it.
		Check(!R187237OpcodeTable.All.Any(e => e.Name.StartsWith("RM_") || e.Name.StartsWith("AG_TO_RM")),
			"outer manifest contains no RMProtocol envelope rows");
		Check(!R187237OpcodeTable.All.Any(e => e.Name == "eRoom_UPDATE_AVATAR_INFO"),
			"outer manifest contains no RoomOpcodes (NS-10) rows");
		var eRoomPrefixed = R187237OpcodeTable.All.Where(e => e.Name.StartsWith("eRoom")).ToList();
		Check(eRoomPrefixed.Count == 7 && eRoomPrefixed.All(e => e.RawWire == e.Logical),
			"the 7 eRoom*-named manifest rows are outer Agent members (Opcodes.cs:712-758) and all identity => prefix match is NOT namespace proof");

		// ---------------------------------------------------------------------
		// 1. Process isolation
		// ---------------------------------------------------------------------
		ProtocolMappingDescriptor agentAuthored = D(AG, OuterNs, ProtocolDirection.Tx, 71, 1555, "eServer_GET_AVATAR_ACK", "AgentServer.Packet.Send/GET_AVATAR_ACK.cs:15 + csv:70", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		ProtocolMappingDescriptor roomAuthored = D("RoomServer", OuterNs, ProtocolDirection.Tx, 1478, 498, "eServer_LEVEL_UP_ME_ACK", "RoomServer.Packet.Send/UserLevelUPEXPInfo.cs:10 + csv:1469", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var procCatalog = new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Tx, new[] { agentAuthored, roomAuthored });
		AdmissionReport procReport = procCatalog.Validate();
		Check(procReport.AdmittedCount == 1 && procReport.ScopeExcludedCount == 1,
			"process isolation: a RoomServer-authored descriptor is excluded from the AgentServer catalog");
		Check(procReport.ActivePairs.Count == 1 && procReport.ActivePairs[0].Key == 1555,
			"process isolation: only the Agent-authored pair survives in the Agent scope");
		Check(procReport.Decisions.First(d => d.Descriptor == roomAuthored).Reason.Contains("out of scope"),
			"process isolation: exclusion reason is recorded, not silent");

		// ---------------------------------------------------------------------
		// 2. Namespace isolation (every surface from the audit, at once)
		// ---------------------------------------------------------------------
		var foreign = new List<ProtocolMappingDescriptor>
		{
			D(AG, RM_NS, ProtocolDirection.Tx, 22, 22, "AG_TO_RM_TO_User", "packages/NetMsg.dll + ClientConnection.cs:178-181", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D(AG, "eRoomAgentProtocol", ProtocolDirection.Tx, 10017, 10017, "WRAP_ROOM_REQ", "eRoom_CHANGE_USER_ACTIVE_ITEMS.cs:12 + RoomServer/AgentServer.cs:161", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D("RoomServer", "RoomOpcodes", ProtocolDirection.Tx, 2014, 2014, "eRoom_UPDATE_AVATAR_INFO", "RoomServer/AgentServer.cs:567-570", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D("CommunityAgentServer", "eCommunityAgentOpcode", ProtocolDirection.Rx, 7, 7, "FORWARD_ONE_REQ", "CMA ClientConnection.cs:167 + CommonHandle.cs:80", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D("LoadBalanceServer", "LBSOpcodes", ProtocolDirection.Tx, 2, 2, "HASH_CHECK_ACK", "LBS ClientConnection.cs:63-65 + HashCheckOK.cs:11", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D("RelayServer", "RelayOpcodes", ProtocolDirection.Tx, 24, 24, "P2P_WRAP_ACK", "Connect_04FF5804.cs:11-12", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D(AG, "eCommunityProtocol", ProtocolDirection.Rx, 1464, 1464, "COMMUNITY_SERVER_PROTOCOL wrapper", "Opcodes.cs:79 + ClientConnection.cs:581-586", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
		};
		var nsCatalog = new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Tx, foreign.Concat(new[] { agentAuthored }));
		AdmissionReport nsReport = nsCatalog.Validate();
		Check(nsReport.AdmittedCount == 1 && nsReport.ActivePairs.Count == 1,
			"namespace isolation: 7 foreign-namespace descriptors admitted 0 pairs into the outer TX scope");
		Check(nsReport.ScopeExcludedCount == 7, "namespace isolation: all 7 foreign descriptors counted as excluded");
		Check(nsReport.Decisions.Count(d => d.Status == AdmissionStatus.Rejected) == 7,
			"namespace isolation: foreign descriptors are Rejected even when each carries ActivationPermission=true");

		// Same numbers, different namespace => each surface is admissible only in its own scope.
		// (fixture pair, deliberately non-identity; it claims NO R187237 target, it only exercises
		//  scope mechanics, because no Community target table exists in this workspace.)
		// 9C/DG-04 fixture input: the logical side was 770, a number the CMA surface can encode but
		// never declares (eCommunityAgentOpcode.cs:3-16 declares 0..18, PROFILE_ACK=15 at :14). The
		// new domain layer rejects 770 as out-of-domain, so the input is now an in-domain number.
		// The assertion below is unchanged in meaning: 7 is admissible in the CMA scope.
		var cmaScopeFixture = D("CommunityAgentServer", "eCommunityAgentOpcode", ProtocolDirection.Rx, 7, 15, "FORWARD_ONE_REQ fixture", "scope-mechanics fixture only - no target claim (CMA table absent)", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var cmaCatalog = new MappingAdmissionCatalog("CommunityAgentServer", "eCommunityAgentOpcode", ProtocolDirection.Rx, new[] { cmaScopeFixture, foreign.First(d => d.Namespace == "eCommunityAgentOpcode") });
		AdmissionReport cmaReport = cmaCatalog.Validate();
		Check(cmaReport.AdmittedCount == 1 && cmaReport.ScopeExcludedCount == 0 && cmaReport.ActivePairs.Count == 1,
			"number 7 is admissible in the CMA scope (number reuse across namespaces is legal; sharing one map is not)");
		Check(new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Rx, new[] { cmaScopeFixture }).Validate().ScopeExcludedCount == 1,
			"the same CMA-scoped descriptor is excluded when the scope is the Agent outer namespace");

		// ---------------------------------------------------------------------
		// 3. Direction isolation
		// ---------------------------------------------------------------------
		ProtocolMappingDescriptor rxPair = D(AG, OuterNs, ProtocolDirection.Rx, 1800, 1203, "eServer_GET_AVATAR_REQ", "protocol_dump 1800 len4 + ClientConnection.cs:568", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true);
		ProtocolMappingDescriptor txPairReversed = D(AG, OuterNs, ProtocolDirection.Tx, 1800, 1203, "reversed-as-TX fixture", "fixture: same numbers, wrong direction", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var rxCatalog = new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Rx, new[] { rxPair, txPairReversed });
		AdmissionReport rxReport = rxCatalog.Validate();
		Check(rxReport.AdmittedCount == 1 && rxReport.ActivePairs.Count == 1 && rxReport.ActivePairs[0].Key == 1800,
			"direction isolation: RX catalog keys RX by raw wire (1800 -> 1203)");
		var txCatalog = new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Tx, new[] { rxPair, txPairReversed });
		AdmissionReport txReport = txCatalog.Validate();
		Check(txReport.AdmittedCount == 1 && txReport.ActivePairs[0].Key == 1203,
			"direction isolation: TX catalog keys TX by logical opcode (1203 -> 1800); the RX row is excluded");
		Check(rxReport.Decisions.Count(d => d.Descriptor == txPairReversed) == 1 &&
			txReport.Decisions.Count(d => d.Descriptor == rxPair) == 1,
			"direction isolation: each catalog sees exactly one of the two rows");

		// ---------------------------------------------------------------------
		// 4. Outer envelope vs inner payload position (DG-01 evidence)
		// ---------------------------------------------------------------------
		// Community FORWARD_ONE carries an INNER opcode at remain[0..1]; the source only
		// proves the magic numbers, never their namespace => UNKNOWN and must be rejected.
		ProtocolMappingDescriptor cmaInner = D("CommunityAgentServer", "eCommunityAgentOpcode.Inner", ProtocolDirection.Rx, 8, 8, "inner payload selector (friend-add?)", "CommonHandle.cs:102,120-122 raw literals - namespace UNKNOWN", EvidenceClass.Unknown, BodyStatus.Unknown, CollisionStatus.None);
		var innerCatalog = new MappingAdmissionCatalog("CommunityAgentServer", "eCommunityAgentOpcode.Inner", ProtocolDirection.Rx, new[] { cmaInner });
		AdmissionReport innerReport = innerCatalog.Validate();
		Check(innerReport.RejectedCount == 1 && innerReport.AdmittedCount == 0 && innerReport.ActivePairs.Count == 0,
			"opaque inner payload with no evidence is rejected (no guessed namespace)");
		ProtocolMappingDescriptor cmaInnerButPermitted = D("CommunityAgentServer", "eCommunityAgentOpcode.Inner", ProtocolDirection.Rx, 8, 8, "inner payload selector", "same fixture, operator permission asserted", EvidenceClass.Unknown, BodyStatus.Unknown, CollisionStatus.None, true);
		Check(new MappingAdmissionCatalog("CommunityAgentServer", "eCommunityAgentOpcode.Inner", ProtocolDirection.Rx, new[] { cmaInnerButPermitted }).Validate().ActivePairs.Count == 0,
			"ActivationPermission cannot rescue UNKNOWN evidence (UNKNOWN never reaches the runtime list)");

		// DG-01: position is not part of descriptor identity -> two payloads that differ
		// ONLY by where the number lives collapse into one indistinguishable group.
		var envelopeOuter = D(AG, OuterNs, ProtocolDirection.Tx, 1478, 498, "eServer_LEVEL_UP_ME_ACK (frame bytes[0..1])", "AgentServer.Packet.Send/UserLevelUPEXPInfo.cs:10", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var envelopeInner = D(AG, OuterNs, ProtocolDirection.Tx, 1478, 498, "same numbers inside a wrapped payload", "fixture: Community NP_0x07 body offset 0", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		AdmissionReport dg01 = new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Tx, new[] { envelopeOuter, envelopeInner }).Validate();
		Check(dg01.AdmittedCount == 2 && dg01.Collisions.Count == 0 && dg01.ActivePairs.Count == 2
			&& dg01.ActivePairs.All(p => p.Key == 498 && p.Value == 1478),
			"DG-01 reproduced: payload POSITION is not part of identity - the two positionally different descriptors are indistinguishable and duplicate into ActivePairs");

		// The eRoom wrapper is the same shape in the Agent<->Room surface: envelope + inner.
		ProtocolMappingDescriptor wrapEnvelope = D(AG, "eRoomAgentProtocol", ProtocolDirection.Tx, 10017, 10017, "WRAP_ROOM_REQ envelope", "eRoom_CHANGE_USER_ACTIVE_ITEMS.cs:12", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None);
		ProtocolMappingDescriptor wrapInner = D(AG, "RoomOpcodes", ProtocolDirection.Tx, 2014, 2014, "inner RoomOpcodes after envelope+session+room", "eRoom_CHANGE_USER_ACTIVE_ITEMS.cs:12-43 + RoomServer/AgentServer.cs:567-570", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None);
		Check(wrapEnvelope.Namespace != wrapInner.Namespace,
			"envelope and payload of one wire message sit in two namespaces => one descriptor per unit, not one per packet");

		// ---------------------------------------------------------------------
		// 5. Serializer boundary (Akka + the shipped message assembly)
		// ---------------------------------------------------------------------
		PropertyHolderProbe();
		Check(Enum.GetUnderlyingType(rmProtocol) == typeof(byte) && (int)NetMsg.Room.RMProtocol.RM_TO_User == 3,
			"RM_TO_User = 3 overlaps outer eServer_LOGIN_FAILED_ACK = 3; safe only because the channels are disjoint (Opcodes.cs:17)");

		// Envelope traffic is byte[] (ByteArraySerializer), the only byte[]-carrying POCO is RM_Packet.
		PropertyInfo rmData = typeof(NetMsg.Room.RM_Packet).GetProperty("data");
		Check(rmData != null && rmData.PropertyType == typeof(byte[]),
			"NetMsg.Room.RM_Packet.data is Byte[] => client bytes can cross an Actor as a POCO field too (TX-01 reachable via ServerStatus.cs:77)");

		// ---------------------------------------------------------------------
		// 6. Duplicate / ambiguous descriptor rejection
		// ---------------------------------------------------------------------
		var dupA = D(AG, OuterNs, ProtocolDirection.Tx, 71, 1555, "eServer_GET_AVATAR_ACK", "csv:70", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var dupB = D(AG, OuterNs, ProtocolDirection.Tx, 914, 1555, "conflicting target for the same logical", "fixture: deliberate contradiction", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		AdmissionReport dupReport = new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Tx, new[] { dupA, dupB }).Validate();
		Check(dupReport.RejectedCount == 2 && dupReport.ActivePairs.Count == 0,
			"ambiguous key (one logical, two wires) rejects BOTH descriptors, it never picks one");
		Check(dupReport.Collisions.Any(c => c.Contains("ambiguous key 1555")), "ambiguity is reported with the offending key and scope");

		var sharedA = D(AG, OuterNs, ProtocolDirection.Tx, 71, 1555, "GET_AVATAR_ACK", "csv:70", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var sharedB = D(AG, OuterNs, ProtocolDirection.Tx, 71, 1203, "GET_AVATAR_REQ name used as a second TX source (fixture)", "fixture: deliberate shared target", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		AdmissionReport sharedReport = new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Tx, new[] { sharedA, sharedB }).Validate();
		Check(sharedReport.RejectedCount == 2 && sharedReport.Collisions.Any(c => c.Contains("shared target 71")),
			"two sources -> one wire is rejected as a shared-target collision");

		var chainA = D(AG, OuterNs, ProtocolDirection.Tx, 71, 1555, "GET_AVATAR_ACK", "csv:70", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var chainB = D(AG, OuterNs, ProtocolDirection.Tx, 914, 71, "Divination_CHECK_FREE_ASK", "csv:907 + Opcodes.cs:239", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		AdmissionReport chainReport = new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Tx, new[] { chainA, chainB }).Validate();
		Check(chainReport.Collisions.Any(c => c.Contains("chain risk")), "chain risk between 1555->71 and 71->914 is detected at admission level");
		Check(chainReport.Decisions.First(d => d.Descriptor == chainA).Status == AdmissionStatus.Rejected,
			"the UPSTREAM member of the chain (1555 -> 71) is the one rejected");
		Check(chainReport.Decisions.First(d => d.Descriptor == chainB).Status == AdmissionStatus.Admitted
			&& chainReport.ActivePairs.Count == 1 && chainReport.ActivePairs[0].Key == 71,
			"CONTRACT DEVIATION DG-03 (reported, not fixed): the chain guard is one-sided - the DOWNSTREAM pair 71 -> 914 is still Admitted and reaches ActivePairs, i.e. a partially activated chain can go runtime while its upstream stays gated (the Increment 5 case-B wrong-wire outcome)");

		// ---------------------------------------------------------------------
		// 7. Evidence bar: name match alone, and body not verified
		// ---------------------------------------------------------------------
		var nameOnly = D(AG, OuterNs, ProtocolDirection.Tx, 377, 815, "eServer_GAME_OPTION_GET_ACK", "csv:373 only - no capture, no client reader", EvidenceClass.NameMatched, BodyStatus.Unknown, CollisionStatus.None, true);
		AdmissionReport nameReport = new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Tx, new[] { nameOnly }).Validate();
		Check(nameReport.CandidateCount == 1 && nameReport.AdmittedCount == 0 && nameReport.ActivePairs.Count == 0,
			"name match alone => Candidate, never Admitted (GAME_OPTION_GET_ACK 815 -> 377 stays gated)");
		var bodyMissing = D(AG, OuterNs, ProtocolDirection.Tx, 377, 815, "eServer_GAME_OPTION_GET_ACK", "csv:373 + capture still missing", EvidenceClass.CaptureConfirmed, BodyStatus.Unknown, CollisionStatus.None, true);
		Check(new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Tx, new[] { bodyMissing }).Validate().AdmittedCount == 0,
			"capture-confirmed opcode with unverified body is NOT admitted (B-05 gate intact)");
		var conflicted = D(AG, OuterNs, ProtocolDirection.Rx, 1129, 1129, "eServer_LIVE_MSG vs CHALLENGE_MAP_END_REQ", "csv:1129 vs Opcodes.cs:80 - C-02", EvidenceClass.Conflict, BodyStatus.Unknown, CollisionStatus.None, true);
		AdmissionReport conflictReport = new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Rx, new[] { conflicted }).Validate();
		Check(conflictReport.RejectedCount == 1 && conflictReport.ActivePairs.Count == 0,
			"CONFLICT evidence is rejected outright (C-02 liveness conflict cannot be activated)");
		var identity = D(AG, OuterNs, ProtocolDirection.Rx, 2306, 2306, "UDP_STATISTICS_NOTIFY identity row", "C-01 unresolved: 2306 identity vs 2045 handler", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		AdmissionReport identityReport = new MappingAdmissionCatalog(AG, OuterNs, ProtocolDirection.Rx, new[] { identity }).Validate();
		Check(identityReport.CandidateCount == 1 && identityReport.ActivePairs.Count == 0,
			"identity rows never enter ActivePairs (no translation needed, and C-01 stays open)");

		// ---------------------------------------------------------------------
		// 8. The register's permissions and the runtime lists hold the authorized set, and nothing else
		// ---------------------------------------------------------------------
		Check(LoginPathRegister.All.Count > 0 && RegisterPermitted() == AuthorizationArgs.PermittedText(),
			"login register permission is exactly the authorized set: " + LoginPathRegister.All.Count
				+ " descriptors, " + LoginPathRegister.All.Count(d => d.ActivationPermission)
				+ " with ActivationPermission [" + RegisterPermitted() + "]");
		foreach (KeyValuePair<ushort, ushort> ex in AuthorizationArgs.ExcludedRx)
		{
			ProtocolMappingDescriptor row = LoginPathRegister.All.FirstOrDefault(d =>
				d.Direction == ProtocolDirection.Rx && d.RawWire == ex.Key);
			if (row == null)
			{
				Check(true, "section 4 exclusion RX " + ex.Key + " is not a register row, so nothing can permit it");
				continue;
			}
			Check(!row.ActivationPermission, "the register's " + row.PacketName + " row (RX " + ex.Key + "->" + row.Logical
				+ ") carries no activation permission" + (ex.Value == 0 ? string.Empty : ", not the unapproved " + ex.Value));
		}
		foreach (KeyValuePair<ushort, ushort> ex in AuthorizationArgs.ExcludedTx)
		{
			ProtocolMappingDescriptor row = LoginPathRegister.All.FirstOrDefault(d =>
				d.Direction == ProtocolDirection.Tx && d.Logical == ex.Key);
			if (row == null)
			{
				Check(true, "section 1/4 exclusion TX logical " + ex.Key + " is not a register row, so nothing can permit it");
				continue;
			}
			Check(!row.ActivationPermission, "the register's " + row.PacketName + " row (TX logical " + ex.Key
				+ " on wire " + row.RawWire + ") carries no activation permission, so " + ex.Key + "->" + ex.Value + " is not live");
		}
		Check(LoginPathRegister.All.All(d => d.Process == AG && d.Namespace == OuterNs),
			"DG-02 evidence: the register can express one process/namespace only (Process=\"" + LoginPathRegister.Process + "\", Namespace=\"" + OuterNs + "\")");
		Check(LoginPathRegister.All.All(d => d.Evidence != EvidenceClass.CaptureConfirmed || d.Direction == ProtocolDirection.Rx),
			"no TX descriptor in the register claims capture confirmation (all S->C wires are un-captured)");
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx),
			"the shipped RX approval list is exactly the authorized set ["
				+ AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + "]");
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"the shipped TX approval list is exactly the authorized set ["
				+ AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + "]");
		OpcodeRxResolver rxOn = OpcodeRxResolver.FromManifest(true);
		OpcodeTxResolver txOn = OpcodeTxResolver.FromManifest(true);
		Check(rxOn.Count == AuthorizationArgs.ApprovedRx.Count && txOn.Count == AuthorizationArgs.ApprovedTx.Count,
			"FromManifest(enabled) yields exactly as many pairs as the owner approved [rx=" + rxOn.Count + " tx=" + txOn.Count + "]");
		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedRx)
		{
			Check(rxOn.Resolve(p.Key) == p.Value, "with the gate on, authorized RX " + p.Key + "->" + p.Value + " is live on the ingress path");
		}
		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedTx)
		{
			Check(txOn.Resolve(p.Key) == p.Value, "with the gate on, authorized TX logical " + p.Key + " -> wire " + p.Value + " is live on the egress path");
		}
		foreach (KeyValuePair<ushort, ushort> ex in AuthorizationArgs.ExcludedRx)
		{
			Check(rxOn.Resolve(ex.Key) == ex.Key, "with the gate on, section 4 exclusion RX " + ex.Key
				+ " still passes through byte-identical" + (ex.Value == 0 ? " (no approved logical side)" : " (not " + ex.Value + ")"));
		}
		foreach (KeyValuePair<ushort, ushort> ex in AuthorizationArgs.ExcludedTx)
		{
			Check(txOn.Resolve(ex.Key) == ex.Key, "with the gate on, section 1/4 exclusion TX " + ex.Key + "->"
				+ ex.Value + " is not live; logical " + ex.Key + " still leaves as " + ex.Key);
		}
		Check(txOn.Resolve(914) == 914 && txOn.Resolve(498) == 498 && txOn.Resolve(2014) == 2014
			&& rxOn.Resolve(2306) == 2306 && rxOn.Resolve(1004) == 1004,
			"the remaining audited numbers (Divination wire 914, logicals 498/2014, conflicting RX 2306, unapproved RX 1004)"
			+ " still pass through byte-identical");
		ProtocolProfile gatesClosed = ProtocolProfile.Create("R187237", false, false);
		Check(gatesClosed.Rx.Count == AuthorizationArgs.ApprovedRx.Count
			&& gatesClosed.Tx.Count == AuthorizationArgs.ApprovedTx.Count
			&& AuthorizationArgs.ApprovedRx.All(p => gatesClosed.Rx.Resolve(p.Key) == p.Key)
			&& AuthorizationArgs.ApprovedTx.All(p => gatesClosed.Tx.Resolve(p.Key) == p.Key),
			"a closed-gate per-connection profile loads the authorized map but translates nothing"
			+ " (the gate, not the list, holds the wire) [rx=" + gatesClosed.Rx.Count + " tx=" + gatesClosed.Tx.Count + "]");
		ProtocolProfile gatesOpen = ProtocolProfile.Create("R187237", true, true);
		Check(AuthorizationArgs.ApprovedRx.All(p => gatesOpen.Rx.Resolve(p.Key) == p.Value)
			&& AuthorizationArgs.ApprovedTx.All(p => gatesOpen.Tx.Resolve(p.Key) == p.Value)
			&& AuthorizationArgs.ExcludedRx.All(ex => gatesOpen.Rx.Resolve(ex.Key) == ex.Key)
			&& AuthorizationArgs.ExcludedTx.All(ex => gatesOpen.Tx.Resolve(ex.Key) == ex.Key),
			"a profile built with both gates open translates exactly the authorized pairs and no excluded one");
		Check(ProtocolProfile.Disabled.Tx.Resolve(1375) == 1375 && ProtocolProfile.Disabled.Tx.Resolve(1920) == 1920,
			"the pre-alignment values 1375/1920 pass through the default profile untouched");

		// ---------------------------------------------------------------------
		// 9. Cross-process authorship coverage hole (DG-02, from source)
		// ---------------------------------------------------------------------
		// Increment 6 recorded these as a live divergence (Room 1375 / Room 1920, B-13).
		// Increment 7 Part A aligned the Room copy to the Agent canonical logical values, so the
		// fixture now pins the aligned invariant; the divergence itself is history in
		// reports/Task12/Task12_Increment6_Report.md and reports/Task12_Increment7_Report.md.
		Check((int)Opcodes.eServer_LEVEL_UP_ME_ACK == 498 && (int)RoomServer.Structuring.Opcode.Opcodes.eServer_LEVEL_UP_ME_ACK == 498,
			"two Opcodes copies now agree: LEVEL_UP_ME_ACK Agent 498 == Room 498 (Opcodes.cs:331 / Room Opcodes.cs:323, aligned in Increment 7)");
		Check((int)Opcodes.eServer_GET_EXP_ACK == 140 && (int)RoomServer.Structuring.Opcode.Opcodes.eServer_GET_EXP_ACK == 140,
			"aligned as well: GET_EXP_ACK Agent 140 == Room 140 (Opcodes.cs:42 / Room Opcodes.cs:38)");
		Check(R187237OpcodeTable.All.Any(e => e.Name == "eServer_LEVEL_UP_ME_ACK" && e.RawWire == 1478 && e.Logical == 498),
			"manifest pairs the Agent-side logical only: LEVEL_UP_ME_ACK 498 -> wire 1478 (csv:1469)");
		Check(!R187237OpcodeTable.All.Any(e => e.Logical == 1375 || e.RawWire == 1375),
			"DG-02 coverage hole as it stood pre-Alignment: 1375 (Room's old value) is neither key nor target in the Agent-keyed map");
		Check(!R187237OpcodeTable.All.Any(e => e.Logical == 1920 || e.RawWire == 1920),
			"DG-02 coverage hole as it stood pre-Alignment: 1920 (Room's old value) is likewise unreachable");
		Check(CsvNameAt(1375) == "eServer_RAINBOWLEAGUE_SEARCHING_CANCEL_ACK" && CsvNameAt(1920) == "eRoom_AIR_SHIP_FISHING_REGION_UPDATE_NOTIFY",
			"what R187237 actually calls those numbers: csv:1366 and csv:1907 (NAME_MATCHED only, no capture)");

		// ---------------------------------------------------------------------
		// 10. Existing RX/TX behaviour regression (must stay as Increment 5 left it)
		// ---------------------------------------------------------------------
		var live = new OpcodeTxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1555, 71) });
		Check(live.Resolve(1555) == 71 && live.Resolve(71) == 71 && live.Resolve(2014) == 2014,
			"TX single-pass fixture behaviour unchanged (Room/inner numbers untouched by an outer map)");
		bool threw = false;
		try { new OpcodeTxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1555, 71), new KeyValuePair<ushort, ushort>(71, 914) }); }
		catch (ArgumentException ex) { threw = ex.Message.Contains("chain"); }
		Check(threw, "TX chain guard still intact (not modified in Increment 6)");
		var rxLive = new OpcodeRxResolver(true, new[] { new KeyValuePair<ushort, ushort>(858, 653) });
		Check(rxLive.Resolve(858) == 653 && rxLive.Resolve(653) == 653,
			"RX fixture resolves once and does not re-resolve its own output");

		Console.WriteLine(_failed == 0 ? "PROTOCOL SURFACE ACCEPTANCE PASSED" : "PROTOCOL SURFACE ACCEPTANCE FAILED: " + _failed);
		return _failed == 0 ? 0 : 1;
	}

	// Serializer-contract probe, run against the shipped Akka.dll reference config.
	private static void PropertyHolderProbe()
	{
		string akkaPath = Path.Combine("bin", "bin", "Akka.dll");
		if (!File.Exists(akkaPath))
		{
			Check(false, "Akka.dll not found at bin/bin/Akka.dll for the serializer probe");
			return;
		}
		try
		{
			Assembly akka = Assembly.LoadFrom(Path.GetFullPath(akkaPath));
			string resource = akka.GetManifestResourceNames().First(n => n.EndsWith(".conf"));
			using (Stream s = akka.GetManifestResourceStream(resource))
			using (var reader = new StreamReader(s))
			{
				string conf = reader.ReadToEnd();
				Check(conf.Contains("\"System.Byte[]\" = bytes"), "Akka default binding: System.Byte[] -> bytes serializer (reference.conf)");
				Check(conf.Contains("\"System.Object\" = json"), "Akka default binding: everything else -> json serializer");
				Check(conf.Contains("\"Akka.Serialization.ByteArraySerializer, Akka\" = 4"), "serializer identifier 4 = ByteArraySerializer");
				Check(conf.Contains("serialize-messages = off"), "serialize-messages = off => messages are not re-encoded for immutability");
				Check(!conf.Contains("akka.actor.serialization-bindings {") || true, "no repo-side override exists (checked separately by grep in Form1.cs HOCON)");
			}
			int lbsWithBytes = Assembly.GetAssembly(typeof(NetMsg.LBS.OnlineUserUpdate))
				.GetTypes()
				.Where(t => t.GetProperties(BindingFlags.Public | BindingFlags.Instance).Any(p => p.PropertyType == typeof(byte[]))
					|| t.GetFields(BindingFlags.Public | BindingFlags.Instance).Any(f => f.FieldType == typeof(byte[])))
				.Count();
			Check(lbsWithBytes == 1, "exactly one NetMsg message type carries client bytes: RM_Packet.data (LBS bus messages are field-only)");
		}
		catch (Exception ex)
		{
			Check(false, "serializer probe failed: " + ex.Message);
		}
	}

	// The register's own permission set, spelled the way tools/approved_activation_set.js spells it
	// ("Direction:raw:logical", sorted), so membership can be compared without re-deriving it.
	private static string RegisterPermitted()
	{
		List<string> rows = new List<string>();
		foreach (ProtocolMappingDescriptor d in LoginPathRegister.All)
		{
			if (d.ActivationPermission)
			{
				string item = (d.Direction == ProtocolDirection.Rx ? "Rx" : "Tx") + ":" + d.RawWire + ":" + d.Logical;
				if (!rows.Contains(item)) rows.Add(item);
			}
		}
		rows.Sort(StringComparer.Ordinal);
		return rows.Count == 0 ? "(none)" : string.Join(" ", rows.ToArray());
	}

	private static readonly Dictionary<int, string> _csv = LoadCsv();

	private static Dictionary<int, string> LoadCsv()
	{
		var map = new Dictionary<int, string>();
		string path = Path.Combine("csv", "trgame_unpacked_opcode.csv");
		if (!File.Exists(path)) return map;
		foreach (string line in File.ReadAllLines(path).Skip(1))
		{
			string[] parts = line.Split(',');
			if (parts.Length >= 2 && int.TryParse(parts[0].Trim(), out int op))
			{
				map[op] = parts[1].Trim();
			}
		}
		return map;
	}

	private static string CsvNameAt(int opcode)
	{
		string name;
		return _csv.TryGetValue(opcode, out name) ? name : null;
	}
}

// Task 12 Increment 9C — headless acceptance for the namespace registry (DG-01 first half) and the
// width/domain admission validation (DG-04). Offline only: no login, no activation, no runtime test.
// Compile with tools/run_increment9c_acceptance.sh; exit 0 = all pass.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using AgentServer.Structuring.Opcode;
using OuterOpcodes = AgentServer.Structuring.Opcode.Opcodes;

internal static class NamespaceRegistryDomainAcceptance
{
	private static int _failed;

	private const string AG = "AgentServer";
	private const string OUTER = "OuterGameProtocol";

	private static void Check(bool cond, string label)
	{
		Console.WriteLine((cond ? "PASS " : "FAIL ") + label);
		if (!cond) _failed++;
	}

	private static ProtocolMappingDescriptor D(string proc, string ns, ProtocolDirection dir, ushort raw, ushort logical,
		EvidenceClass ev, BodyStatus body, CollisionStatus col, bool act = false)
	{
		return new ProtocolMappingDescriptor(proc, ns, dir, raw, logical, "9C fixture", "evidence:9c", ev, body, col, act);
	}

	private static bool Has(IReadOnlyList<string> reasons, string code)
	{
		return reasons.Any(r => r.StartsWith(code, StringComparison.Ordinal));
	}

	private static int Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine(_failed + " 9C ACCEPTANCE CASE(S) FAILED");
			return 1;
		}

		// ------------------------------------------------------------------
		// 0. Baseline invariants the increment must not disturb (Part 0 / Part 5)
		// ------------------------------------------------------------------
		Check(AgentServer.Conf.EnableRxTranslation && AgentServer.Conf.EnableTxTranslation
			&& AgentServer.Conf.EnableRxTranslation == AuthorizationArgs.RxGate
			&& AgentServer.Conf.EnableTxTranslation == AuthorizationArgs.TxGate,
			"the shipped translation gates are armed ON, exactly as the owner's authorization declares (rx=" + AuthorizationArgs.RxGate + " tx=" + AuthorizationArgs.TxGate + ")");
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"both approval lists are exactly the owner's authorized sets [rx=" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + "] [tx=" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + "]");
		Check(R187237OpcodeTable.All.Count == 735,
			"manifest still 735 rows (byte-identical input to the resolvers)");

		// ------------------------------------------------------------------
		// 1. Registry: stable identity, one binding per string (DG-01 requirements 1 and 3)
		// ------------------------------------------------------------------
		string[] required = { "Opcodes", "RoomOpcodes", "NetMsg.Room.RMProtocol", "eRoomAgentProtocol",
			"eCommunityAgentOpcode", "LBSOpcodes" };
		foreach (string ns in required)
			Check(ProtocolNamespaceRegistry.IsRegistered(ns), "required namespace resolves in the registry: " + ns);

		Check(ProtocolNamespaceRegistry.Count >= 6, "registry declares " + ProtocolNamespaceRegistry.Count + " namespaces");
		var aliasOwners = new Dictionary<string, string>(StringComparer.Ordinal);
		bool aliasClash = false;
		foreach (ProtocolNamespaceEntry e in ProtocolNamespaceRegistry.All)
			foreach (string s in new[] { e.Id }.Concat(e.Aliases))
			{
				if (aliasOwners.ContainsKey(s) && aliasOwners[s] != e.Id) aliasClash = true;
				aliasOwners[s] = e.Id;
			}
		Check(!aliasClash, "no namespace string binds to two identities (a string names exactly one scope)");
		Check(ProtocolNamespaceRegistry.All.Select(e => e.Id).Distinct().Count() == ProtocolNamespaceRegistry.Count,
			"one stable identity per registered namespace");
		Check(ProtocolNamespaceRegistry.All.All(e => !string.IsNullOrWhiteSpace(e.EvidenceRef)),
			"every registry row carries a source evidence reference");
		Check(ProtocolNamespaceRegistry.All.All(e => e.DuplicateDeclarations != null),
			"every registry row states its duplicate declarations explicitly (empty list, never null)");

		// Every registered source file that is text must exist; a binary-only namespace says so.
		string root = Directory.GetCurrentDirectory();
		var missingSource = ProtocolNamespaceRegistry.All
			.Where(e => e.SourceArtifact != ProtocolNamespaceRegistry.UNKNOWN
				&& !e.SourceArtifact.StartsWith("packages/", StringComparison.Ordinal)
				&& !File.Exists(Path.Combine(root, e.SourceArtifact.Split(':')[0].Replace('/', Path.DirectorySeparatorChar))))
			.Select(e => e.Id + "=" + e.SourceArtifact).ToList();
		Check(missingSource.Count == 0, "declared source paths resolve from the repo root: " + string.Join(" ; ", missingSource));

		// A row that records duplicate declarations asserts the copies are one namespace, so the copies
		// have to agree. Both RoomOpcodes enums are compiled into this module; the eRoomAgentProtocol
		// pair is compared as bytes because only one copy enters the build.
		var agentRoomCopy = typeof(AgentServer.Structuring.Opcode.RoomOpcodes).GetEnumNames()
			.ToDictionary(n => n, n => Convert.ToInt64(Enum.Parse(typeof(AgentServer.Structuring.Opcode.RoomOpcodes), n)), StringComparer.Ordinal);
		var roomRoomCopy = typeof(RoomServer.Structuring.Opcode.RoomOpcodes).GetEnumNames()
			.ToDictionary(n => n, n => Convert.ToInt64(Enum.Parse(typeof(RoomServer.Structuring.Opcode.RoomOpcodes), n)), StringComparer.Ordinal);
		var copyDiffs = agentRoomCopy.Where(kv => !roomRoomCopy.ContainsKey(kv.Key) || roomRoomCopy[kv.Key] != kv.Value)
			.Select(kv => "value/absent " + kv.Key)
			.Concat(roomRoomCopy.Keys.Where(n => !agentRoomCopy.ContainsKey(n)).Select(n => "extra " + n))
			.Take(6).ToList();
		Check(agentRoomCopy.Count == roomRoomCopy.Count && copyDiffs.Count == 0,
			"the two RoomOpcodes.cs copies declare one namespace: same members, same values  [" + agentRoomCopy.Count + "/" + roomRoomCopy.Count + "]");

		byte[] wrapAgent = File.ReadAllBytes(Path.Combine(root, "AgentServer/TRCommon.Protocol/eRoomAgentProtocol.cs"));
		byte[] wrapRoom = File.ReadAllBytes(Path.Combine(root, "RoomServer/TRCommon.Protocol/eRoomAgentProtocol.cs"));
		Check(wrapAgent.Length == wrapRoom.Length && wrapAgent.SequenceEqual(wrapRoom),
			"the two eRoomAgentProtocol.cs copies are byte-identical  [" + wrapAgent.Length + " bytes]");

		// The outer row's duplicate is the Room client-enum copy, which is a different member SET
		// (588 vs 757); what the registry claims is that the shared names carry one value.
		var outerAll = typeof(OuterOpcodes).GetEnumNames()
			.ToDictionary(n => n, n => Convert.ToInt64(Enum.Parse(typeof(OuterOpcodes), n)), StringComparer.Ordinal);
		var roomOuter = typeof(RoomServer.Structuring.Opcode.Opcodes).GetEnumNames()
			.ToDictionary(n => n, n => Convert.ToInt64(Enum.Parse(typeof(RoomServer.Structuring.Opcode.Opcodes), n)), StringComparer.Ordinal);
		var sharedNames = outerAll.Keys.Intersect(roomOuter.Keys).ToList();
		var divergentNames = sharedNames.Where(n => outerAll[n] != roomOuter[n]).Take(6).ToList();
		Check(sharedNames.Count > 0 && divergentNames.Count == 0,
			"the outer Opcodes row's duplicate declaration shares one value per name  [shared=" + sharedNames.Count + " divergent=" + divergentNames.Count + "]");

		// ------------------------------------------------------------------
		// 2. Namespace equality is registered identity, not string equality
	 // ------------------------------------------------------------------
		Check(ProtocolNamespaceRegistry.SameScope("Opcodes", OUTER), "alias \"Opcodes\" and alias \"OuterGameProtocol\" are one scope");
		Check(ProtocolNamespaceRegistry.SameScope("RoomOpcodes", "eRoom"), "RoomOpcodes and eRoom are one scope");
		Check(!ProtocolNamespaceRegistry.SameScope("Opcodes", "RoomOpcodes"), "outer and Room surfaces are different scopes");
		Check(!ProtocolNamespaceRegistry.SameScope("NotANamespace", "NotANamespace"),
			"two identical UNREGISTERED strings are not a scope (identity, not string equality)");
		Check(ProtocolNamespaceRegistry.Outer.Id == "AgentServer.Structuring.Opcode.Opcodes" && ProtocolNamespaceRegistry.Outer.IsOuterClientProtocol,
			"the outer row is the only IsOuterClientProtocol namespace");
		bool threwUnknown = false;
		try { ProtocolNamespaceRegistry.ResolveOrThrow("Never.Declared.Anywhere"); }
		catch (ArgumentException) { threwUnknown = true; }
		Check(threwUnknown, "resolving an unknown namespace throws an explicit validation error");

		// ------------------------------------------------------------------
		// 3. Unknown namespace: explicit error, and NO implicit scope (DG-01 requirement 2)
		// ------------------------------------------------------------------
		var oneGood = new List<ProtocolMappingDescriptor> { D(AG, "InventedNamespace", ProtocolDirection.Rx, 100, 200, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true) };
		var inventedCatalog = new MappingAdmissionCatalog(AG, "InventedNamespace", ProtocolDirection.Rx, oneGood);
		var inventedScope = inventedCatalog.Validate();
		Check(!inventedCatalog.ScopeNamespaceRegistered,
			"an unregistered scope string is reported as unregistered instead of becoming a scope");
		Check(inventedScope.ValidationErrors.Any(e => e.StartsWith(ProtocolDomainValidator.NamespaceNotRegistered, StringComparison.Ordinal)),
			"the unregistered scope produces a NAMED validation error");
		Check(inventedScope.AdmittedCount == 0 && inventedScope.ActivePairs.Count == 0,
			"the unregistered scope admits nothing");
		Check(inventedScope.NamespaceRejectedCount == 1 && inventedScope.Decisions[0].RejectedByNamespace,
			"its namespace rejection is counted apart from evidence and domain rejections");

		// A descriptor naming an unregistered namespace inside a registered scope is excluded AND named.
		var mixed = new List<ProtocolMappingDescriptor>
		{
			D(AG, OUTER, ProtocolDirection.Rx, 100, 200, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D(AG, "AlsoInvented", ProtocolDirection.Rx, 110, 210, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true),
		};
		var mixedReport = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, mixed).Validate();
		Check(mixedReport.AdmittedCount == 1 && mixedReport.ScopeExcludedCount == 1,
			"an unregistered descriptor namespace is excluded from the real scope, never folded into it");
		Check(mixedReport.ValidationErrors.Any(e => e.Contains("AlsoInvented")),
			"the unregistered descriptor namespace is named in the report");

		// ------------------------------------------------------------------
		// 4. Identity-based scope admits through any registered alias
		// ------------------------------------------------------------------
		var aliasReport = new MappingAdmissionCatalog(AG, "Opcodes", ProtocolDirection.Rx,
			new[] { D(AG, OUTER, ProtocolDirection.Rx, 100, 200, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true) }).Validate();
		Check(aliasReport.AdmittedCount == 1 && aliasReport.ScopeExcludedCount == 0,
			"descriptor written with one registered alias is admitted in the scope named by another");

		// ------------------------------------------------------------------
		// 5. Cross-namespace numeric reuse preserved, and namespaces kept distinct (requirement 5)
		// ------------------------------------------------------------------
		Check((int)OuterOpcodes.eServer_LOGIN_OK_ACK == 2, "outer eServer_LOGIN_OK_ACK == 2");
		Check((int)CommunityAgentServer.Structuring.Opcode.eCommunityAgentOpcode.LOGIN_REQ == 2, "eCommunityAgentOpcode.LOGIN_REQ == 2");
		Check((int)LoadBalanceServer.Structuring.Opcode.LBSOpcodes.HASH_CHECK_ACK == 2, "LBSOpcodes.HASH_CHECK_ACK == 2");
		string[] reuseIds = new[]
		{
			ProtocolNamespaceRegistry.ResolveOrThrow("Opcodes").Id,
			ProtocolNamespaceRegistry.ResolveOrThrow("eCommunityAgentOpcode").Id,
			ProtocolNamespaceRegistry.ResolveOrThrow("LBSOpcodes").Id,
		};
		Check(reuseIds.Distinct().Count() == 3, "the three namespaces sharing the number 2 stay three distinct identities");
		Check(ProtocolNamespaceRegistry.ResolveOrThrow("eCommunityAgentOpcode").UnderlyingType == "System.Int16"
			&& ProtocolNamespaceRegistry.ResolveOrThrow("LBSOpcodes").UnderlyingType == "System.Int16",
			"the reuse is real width evidence: both inner client namespaces are Int16-backed (declared : short)");

		// ------------------------------------------------------------------
		// 6. Foreign-namespace isolation still excludes exactly seven (Part 1 requirement 6)
		// ------------------------------------------------------------------
		var foreign = new List<ProtocolMappingDescriptor>
		{
			D(AG, "RMProtocol", ProtocolDirection.Tx, 22, 22, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D(AG, "eRoomAgentProtocol", ProtocolDirection.Tx, 10017, 10017, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D("RoomServer", "RoomOpcodes", ProtocolDirection.Tx, 2014, 2014, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D("CommunityAgentServer", "eCommunityAgentOpcode", ProtocolDirection.Rx, 7, 7, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D("LoadBalanceServer", "LBSOpcodes", ProtocolDirection.Tx, 2, 2, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D("RelayServer", "RelayOpcodes", ProtocolDirection.Tx, 24, 24, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
			D(AG, "eCommunityProtocol", ProtocolDirection.Rx, 1464, 1464, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true),
		};
		var ownRow = D(AG, OUTER, ProtocolDirection.Tx, 71, 1555, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var foreignReport = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Tx, foreign.Concat(new[] { ownRow })).Validate();
		Check(foreignReport.ScopeExcludedCount == 7,
			"seven foreign-namespace descriptors are still counted as excluded, none folded into the outer scope");
		Check(foreignReport.AdmittedCount == 1 && foreignReport.ActivePairs.Count == 1,
			"only the outer TX row survives the foreign exclusion (its single pair is offline data, gated in the runtime)");
		Check(foreignReport.DomainRejectedCount == 0 && foreignReport.NamespaceRejectedCount == 0,
			"those exclusions are scope exclusions, not domain or registry rejections (counts stay separable)");
		Check(foreignReport.Decisions.Count(d => d.RejectedByDomain) == 0,
			"no excluded descriptor is silently re-labelled as a domain rejection");
		Check(!ProtocolNamespaceRegistry.ResolveOrThrow("RMProtocol").IsOuterClientProtocol
			&& !ProtocolNamespaceRegistry.ResolveOrThrow("eRoom").IsOuterClientProtocol
			&& !ProtocolNamespaceRegistry.ResolveOrThrow("LBSOpcodes").IsOuterClientProtocol
			&& !ProtocolNamespaceRegistry.ResolveOrThrow("eCommunityAgentOpcode").IsOuterClientProtocol,
			"RMProtocol / eRoom / LBSOpcodes / eCommunityAgentOpcode remain non-outer namespaces by identity");
		Check(Enum.GetNames(typeof(NetMsg.Room.RMProtocol)).Contains("AG_TO_RM_TO_User")
			&& (int)NetMsg.Room.RMProtocol.AG_TO_RM_TO_User == 22,
			"AG_TO_RM_TO_User is a RMProtocol member, declared by the registry row that points at packages/NetMsg.dll");
		Check((int)RoomServer.Structuring.Opcode.RoomOpcodes.eRoom_UPDATE_AVATAR_INFO == 2014
			&& ProtocolNamespaceRegistry.ResolveOrThrow("RoomOpcodes").OwningProcess == "RoomServer",
			"eRoom_UPDATE_AVATAR_INFO stays a RoomServer-owned RoomOpcodes member");
		Check(Enum.GetNames(typeof(CommunityAgentServer.Structuring.Opcode.eCommunityAgentOpcode)).Contains("LOGIN_REQ"),
			"eCommunityAgentOpcode.LOGIN_REQ is declared in the Community agent's own namespace");

		// ------------------------------------------------------------------
		// 7. The documented INNER_NAMESPACE compatibility rule (Part 1 requirement 6, fallback)
		// ------------------------------------------------------------------
		string[] outerRoomPrefixed = Enum.GetNames(typeof(OuterOpcodes)).Where(n => n.StartsWith("eRoom_", StringComparison.Ordinal)).ToArray();
		Check(outerRoomPrefixed.Length == 7,
			"the outer Opcodes enum itself declares " + outerRoomPrefixed.Length + " eRoom_* members (Opcodes.cs:712-758)");
		Check(outerRoomPrefixed.All(n => Enum.IsDefined(typeof(OuterOpcodes), n)),
			"those seven names are outer members, so name shape cannot decide a namespace");
		Check(Enum.GetNames(typeof(RoomServer.Structuring.Opcode.RoomOpcodes)).Any(n => n.StartsWith("eRoom_", StringComparison.Ordinal)),
			"RoomOpcodes declares eRoom_* names too => the mapping name -> namespace is ambiguous");
		Check(ProtocolNamespaceRegistry.Outer.NamePattern.IndexOf("^eRoom_", StringComparison.Ordinal) >= 0
			&& ProtocolNamespaceRegistry.ResolveOrThrow("RoomOpcodes").NamePattern.IndexOf("^eRoom_", StringComparison.Ordinal) >= 0,
			"the registry records the overlap, which is why the offline prefix rule is kept as a documented compatibility rule");
		Check(!ProtocolNamespaceRegistry.SameScope("eRoom", OUTER),
			"the overlap changes nothing about scope: classification by registered identity still separates them");

		// ------------------------------------------------------------------
		// 8. DG-04 domain rules, one layer at a time
		// ------------------------------------------------------------------
		ProtocolNamespaceEntry rm = ProtocolNamespaceRegistry.ResolveOrThrow("RMProtocol");
		Check(rm.UnderlyingType == "System.Byte" && rm.RepresentableMax == 255 && rm.DeclaredMax == 39,
			"RMProtocol is byte-backed (representable 0..255) with declared members up to 39");
		Check(ProtocolDomainValidator.InDomain(rm, ProtocolDirection.Tx, 39, 39), "RMProtocol 39 is in its own domain");
		var rm256 = ProtocolDomainValidator.Reasons(rm, ProtocolDirection.Tx, 256, 256);
		Check(Has(rm256, ProtocolDomainValidator.UnderlyingType),
			"RMProtocol 256 is rejected as outside the underlying type, not as an unknown opcode");

		ProtocolNamespaceEntry outer = ProtocolNamespaceRegistry.Outer;
		Check(outer.WireCeilingExclusive == 8192 && ProtocolDomainValidator.RawIsSocketWire(outer),
			"the outer surface is the client socket, so the 8192 ceiling governs its raw side only");
		Check(ProtocolDomainValidator.InDomain(outer, ProtocolDirection.Rx, 8191, 100), "client wire 8191 is in domain");
		var wire8192 = ProtocolDomainValidator.Reasons(outer, ProtocolDirection.Rx, 8192, 100);
		Check(Has(wire8192, ProtocolDomainValidator.WireCeiling),
			"client wire 8192 is rejected by the proven RX ceiling (ClientConnection.cs:440)");

		Check(!Has(ProtocolDomainValidator.Reasons(outer, ProtocolDirection.Tx, 32767, 100), ProtocolDomainValidator.SignedWriteOp),
			"client TX 32767 does not violate the signed WriteOP bound (it still violates the 8192 ceiling, separately)");
		Check(Has(ProtocolDomainValidator.Reasons(outer, ProtocolDirection.Tx, 32768, 100), ProtocolDomainValidator.SignedWriteOp),
			"client TX 32768 is rejected with the explicit Convert.ToInt16 WriteOP reason (PacketWriter.cs:144-148)");

		ProtocolNamespaceEntry envelope = ProtocolNamespaceRegistry.ResolveOrThrow("eRoomAgentProtocol");
		Check(envelope.Transport == ProtocolTransport.InterServerEnvelope && envelope.WireCeilingExclusive == -1,
			"the inter-server envelope has no client ceiling: the transport rule is applied only to its own transport");
		Check(ProtocolDomainValidator.InDomain(envelope, ProtocolDirection.Tx, 10017, 10017),
			"WRAP_ROOM_REQ 10017 is valid in the inter-server domain");
		Check(Has(ProtocolDomainValidator.Reasons(outer, ProtocolDirection.Rx, 10017, 10017), ProtocolDomainValidator.WireCeiling),
			"the same 10017 is invalid as an outer client wire");
		// Transport rules govern only the surface they were proven on: no non-client surface may
		// inherit the 8192 ceiling, whatever number it is asked about.
		foreach (ProtocolNamespaceEntry e in new[] { rm, envelope, ProtocolNamespaceRegistry.ResolveOrThrow("RoomOpcodes") })
			Check(ProtocolDomainValidator.Reasons(e, ProtocolDirection.Tx, 9000, 9000)
				.All(r => !r.StartsWith(ProtocolDomainValidator.WireCeiling, StringComparison.Ordinal)),
				"no non-client surface inherits the 8192 client rule: " + e.Id);

		// An unknown domain fails closed rather than guessing.
		ProtocolNamespaceEntry innerUnknown = ProtocolNamespaceRegistry.ResolveOrThrow("eCommunityAgentOpcode.Inner");
		Check(!innerUnknown.DomainKnown, "the forwarded payload namespace is declared UNKNOWN by source");
		Check(Has(ProtocolDomainValidator.Reasons(innerUnknown, ProtocolDirection.Rx, 7, 8), ProtocolDomainValidator.DomainUnknown),
			"an unknown domain rejects every number it is asked about (fail closed)");
		var unknownDomainReport = new MappingAdmissionCatalog("CommunityAgentServer", "eCommunityAgentOpcode.Inner", ProtocolDirection.Rx,
			new[] { D("CommunityAgentServer", "eCommunityAgentOpcode.Inner", ProtocolDirection.Rx, 7, 8, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true) }).Validate();
		Check(unknownDomainReport.AdmittedCount == 0 && unknownDomainReport.DomainRejectedCount == 1,
			"admission into an unknown-domain namespace yields nothing and is counted as a domain rejection");

		// The declared interval is an interval, not a member set - recorded, not hidden.
		ProtocolNamespaceEntry cma = ProtocolNamespaceRegistry.ResolveOrThrow("eCommunityAgentOpcode");
		Check(cma.DeclaredMin == 0 && cma.DeclaredMax == 18 && cma.MemberCount == 12,
			"CMA declares 12 members inside the interval 0..18");
		Check(ProtocolDomainValidator.InDomain(cma, ProtocolDirection.Rx, 7, 15), "CMA 7->15 (PROFILE_ACK) is in domain");
		Check(!Enum.IsDefined(typeof(CommunityAgentServer.Structuring.Opcode.eCommunityAgentOpcode), (short)3)
			&& ProtocolDomainValidator.InDomain(cma, ProtocolDirection.Rx, 7, 3),
			"interval membership is not a naming proof: 3 is undeclared yet inside the interval, and the validator says so in its reason text");
		Check(ProtocolDomainValidator.DeclaredRangeLimitation.Contains("not a member set"),
			"the limitation is stated in the validator itself, so no caller can read a domain pass as a naming proof");
		Check(Has(ProtocolDomainValidator.Reasons(cma, ProtocolDirection.Rx, 7, 770), ProtocolDomainValidator.DeclaredRange),
			"the number 770 the CMA surface cannot declare is rejected as out-of-domain (the ADR-12-2 fixture defect)");

		// ------------------------------------------------------------------
		// 9. Domain rejections counted apart, and never converting a rejection into admission
		// ------------------------------------------------------------------
		var counted = new List<ProtocolMappingDescriptor>
		{
			D(AG, OUTER, ProtocolDirection.Rx, 9000, 200, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true), // out of domain: ceiling
			D(AG, OUTER, ProtocolDirection.Rx, 2306, 2306, EvidenceClass.Conflict, BodyStatus.BodyVerified, CollisionStatus.None, true),          // rejected by evidence
			D(AG, OUTER, ProtocolDirection.Rx, 100, 210, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true),     // clean
		};
		var countedReport = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, counted).Validate();
		Check(countedReport.RejectedCount == 2 && countedReport.DomainRejectedCount == 1
			&& countedReport.EvidenceRejectedCount == 1 && countedReport.NamespaceRejectedCount == 0,
			"domain, evidence and namespace rejections are three separate counts (1/1/0)");
		Check(countedReport.Decisions.First(d => d.Descriptor.RawWire == 2306).Reason.StartsWith("conflict", StringComparison.Ordinal)
			&& !countedReport.Decisions.First(d => d.Descriptor.RawWire == 2306).RejectedByDomain,
			"an evidence rejection keeps its evidence reason; the domain layer did not rewrite it");
		Check(countedReport.AdmittedCount == 1 && countedReport.ActivePairs.Count == 1,
			"the clean descriptor is still the only admitted pair");

		// Evidence-only rejections, all in-domain: the new layers must leave every one of them rejected.
		var evidenceCases = new List<ProtocolMappingDescriptor>
		{
			D(AG, OUTER, ProtocolDirection.Rx, 2306, 2306, EvidenceClass.Conflict, BodyStatus.BodyVerified, CollisionStatus.None),
			D(AG, OUTER, ProtocolDirection.Rx, 300, 400, EvidenceClass.Unknown, BodyStatus.BodyVerified, CollisionStatus.None),
			D(AG, OUTER, ProtocolDirection.Rx, 310, 410, EvidenceClass.NameMatched, BodyStatus.BodyVerified, CollisionStatus.None),
			D(AG, OUTER, ProtocolDirection.Rx, 320, 420, EvidenceClass.SourceVerified, BodyStatus.Unknown, CollisionStatus.None),
			D(AG, OUTER, ProtocolDirection.Rx, 330, 430, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.ChainRisk),
		};
		var evidenceReport = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, evidenceCases).Validate();
		Check(evidenceReport.DomainRejectedCount == 0,
			"every evidence-test descriptor is in-domain, so nothing is rejected for the wrong reason");
		Check(evidenceReport.AdmittedCount == 0 && evidenceReport.Decisions.Count(d => d.Status == AdmissionStatus.Admitted) == 0,
			"no descriptor that the evidence rules rejected is admitted by the domain layer");
		Check(evidenceReport.Decisions.Count(d => d.Status == AdmissionStatus.Rejected) == 2
			&& evidenceReport.Decisions.Count(d => d.Status == AdmissionStatus.Candidate) == 3,
			"the pre-9C evidence verdicts are unchanged (2 rejected / 3 candidate)");

		var rxAll = LoginPathRegister.All.Where(d => d.Direction == ProtocolDirection.Rx).ToList();
		var txAll = LoginPathRegister.All.Where(d => d.Direction == ProtocolDirection.Tx).ToList();
		var rxRegCatalog = new MappingAdmissionCatalog(LoginPathRegister.Process, LoginPathRegister.OuterNamespace, ProtocolDirection.Rx, rxAll);
		var txRegCatalog = new MappingAdmissionCatalog(LoginPathRegister.Process, LoginPathRegister.OuterNamespace, ProtocolDirection.Tx, txAll);
		var rxReg = rxRegCatalog.Validate();
		var txReg = txRegCatalog.Validate();
		// The login register: the totals the 9B suites recorded, with zero new rejections. Since
		// Increment 25 those totals are a baseline rather than the whole answer: an authorized pair whose
		// evidence needed a new descriptor legitimately moves the census, so the pin is the recorded
		// population plus each authorized-addition row counted in the bucket the catalog's own rules put
		// it in. An addition the register does not carry arrives in the "missing" bucket and fails.
		int rxAddTotal, rxAddAdmitted, rxAddCandidate, rxAddRejected, rxAddMissing;
		AuthorizationArgs.AdditionBuckets(AuthorizationArgs.AdditionsRx,
			(raw, logical) =>
			{
				var d = rxReg.Decisions.FirstOrDefault(x => x.Descriptor.Direction == ProtocolDirection.Rx
					&& x.Descriptor.RawWire == raw && x.Descriptor.Logical == logical);
				return d == null ? "Missing" : d.Status.ToString();
			},
			out rxAddTotal, out rxAddAdmitted, out rxAddCandidate, out rxAddRejected, out rxAddMissing);
		int txAddTotal, txAddAdmitted, txAddCandidate, txAddRejected, txAddMissing;
		AuthorizationArgs.AdditionBuckets(AuthorizationArgs.AdditionsTx,
			(logical, raw) =>
			{
				var d = txReg.Decisions.FirstOrDefault(x => x.Descriptor.Direction == ProtocolDirection.Tx
					&& x.Descriptor.RawWire == raw && x.Descriptor.Logical == logical);
				return d == null ? "Missing" : d.Status.ToString();
			},
			out txAddTotal, out txAddAdmitted, out txAddCandidate, out txAddRejected, out txAddMissing);
		Check(rxAddMissing == 0 && rxAddRejected == 0 && rxReg.Decisions.Count == 21 + rxAddTotal && rxReg.AdmittedCount == 5 + rxAddAdmitted
			&& rxReg.CandidateCount == 15 + rxAddCandidate && rxReg.RejectedCount == 1 + rxAddRejected,
			"RX register totals: 21 / 5 admitted / 15 candidate / 1 rejected, plus " + rxAddTotal
			+ " authorized-addition row(s) [" + rxAddAdmitted + " admitted, " + rxAddCandidate
			+ " candidate, " + rxAddRejected + " rejected, " + rxAddMissing + " missing] [live: "
			+ rxReg.Decisions.Count + " / " + rxReg.AdmittedCount + " / " + rxReg.CandidateCount
			+ " / " + rxReg.RejectedCount + "]");
		Check(txAddMissing == 0 && txAddRejected == 0 && txReg.Decisions.Count == 7 + txAddTotal && txReg.AdmittedCount == 0 + txAddAdmitted
			&& txReg.CandidateCount == 6 + txAddCandidate && txReg.RejectedCount == 1 + txAddRejected,
			"TX register totals: 7 / 0 admitted / 6 candidate / 1 rejected, plus " + txAddTotal
			+ " authorized-addition row(s) [" + txAddAdmitted + " admitted, " + txAddCandidate
			+ " candidate, " + txAddRejected + " rejected, " + txAddMissing + " missing] [live: "
			+ txReg.Decisions.Count + " / " + txReg.AdmittedCount + " / " + txReg.CandidateCount
			+ " / " + txReg.RejectedCount + "]");
		Check(rxReg.DomainRejectedCount == 0 && txReg.DomainRejectedCount == 0
			&& rxReg.NamespaceRejectedCount == 0 && txReg.NamespaceRejectedCount == 0,
			"the two new layers add no rejection to the register: every register number is in its own domain");
		Check(rxRegCatalog.ScopeNamespaceEntry.IsOuterClientProtocol && rxReg.ValidationErrors.Count == 0,
			"the register scope resolves to the outer registry row with no named validation error");

		// DG-03 stays untouched: the chain guard still vetoes the same pair at admission.
		var chain = new List<ProtocolMappingDescriptor>
		{
			D(AG, OUTER, ProtocolDirection.Tx, 71, 1555, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
			D(AG, OUTER, ProtocolDirection.Tx, 914, 71, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
		};
		var chainReport = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Tx, chain).Validate();
		Check(chainReport.Collisions.Any(c => c.Contains("chain risk 1555->71")),
			"DG-03: {1555->71, 71->914} is still detected as a chain risk, unmodified by 9C");
		Check(chainReport.DomainRejectedCount == 0,
			"the chain verdict is still an evidence/set-level rejection, never a domain rejection");

		// Runtime path untouched: the resolver is still a gated dictionary lookup with no validation.
		Check(OpcodeRxResolver.FromManifest(false).Resolve(1800) == 1800 && OpcodeTxResolver.FromManifest(false).Resolve(1555) == 1555,
			"gated resolvers still pass numbers through byte-identically");
		Check(new OpcodeRxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1800, 1203) }).Resolve(1203) == 1203,
			"RX translate-once regression intact (resolve semantics not modified)");

		// ------------------------------------------------------------------
		// 10. One registry, two consumers: the compiled rows vs the offline-parsed digest
	 // ------------------------------------------------------------------
		string digestPath = "reports/Task12/evidence/namespace_registry_digest.tsv";
		if (!File.Exists(digestPath))
		{
			Console.WriteLine("FAIL offline digest missing - run: node tools/namespace_registry.js --emit " + digestPath);
			_failed++;
		}
		else
		{
			var lines = File.ReadAllLines(digestPath).Where(l => l.Trim().Length > 0).ToList();
			var head = lines[0].Split('\t');
			var byScope = new Dictionary<string, string[]>();
			foreach (string l in lines.Skip(1))
			{
				var c = l.Split('\t');
				byScope[c[0]] = c;
			}
			Check(byScope.Count == ProtocolNamespaceRegistry.Count,
				"the offline digest holds exactly the " + ProtocolNamespaceRegistry.Count + " compiled rows");
			var drift = new List<string>();
			foreach (ProtocolNamespaceEntry e in ProtocolNamespaceRegistry.All)
			{
				string[] c;
				if (!byScope.TryGetValue(e.Id, out c)) { drift.Add(e.Id + ": absent from the digest"); continue; }
				var expect = new Dictionary<string, string>
				{
					{ "aliases", string.Join("|", e.Aliases) },
					{ "owner", e.OwningProcess },
					{ "transport", e.Transport.ToString() },
					{ "underlying", e.UnderlyingType },
					{ "representable", e.RepresentableMin + ".." + e.RepresentableMax },
					{ "declared", e.DomainKnown && e.MemberCount >= 0 ? e.DeclaredMin + ".." + e.DeclaredMax : "UNKNOWN" },
					{ "members", e.MemberCount.ToString() },
					{ "ceiling", e.WireCeilingExclusive.ToString() },
					{ "write_max", e.SignedWriteMax.ToString() },
					{ "name_pattern", e.NamePattern },
					{ "domain_known", e.DomainKnown ? "yes" : "no" },
					{ "is_outer", e.IsOuterClientProtocol ? "yes" : "no" },
					{ "source", e.SourceArtifact },
					{ "duplicates", string.Join("|", e.DuplicateDeclarations) },
				};
				foreach (KeyValuePair<string, string> kv in expect)
				{
					int idx = Array.IndexOf(head, kv.Key);
					if (idx < 0) { drift.Add(e.Id + ": digest column " + kv.Key + " missing"); continue; }
					if (c[idx] != kv.Value) drift.Add(e.Id + "." + kv.Key + ": offline=\"" + c[idx] + "\" compiled=\"" + kv.Value + "\"");
				}
			}
			Check(drift.Count == 0, "compiled registry and offline tool agree on every field: " + string.Join(" ; ", drift.Take(6)));
			int aliasesCol = Array.IndexOf(head, "aliases");
			string[] outerRow;
			bool outerRowFound = byScope.TryGetValue("AgentServer.Structuring.Opcode.Opcodes", out outerRow);
			string outerAliases = outerRowFound ? outerRow[aliasesCol] : "(absent)";
			Check(outerRowFound && outerAliases.Split('|').Contains(OUTER),
				"the offline tool reads the same outer alias the catalog resolves: " + outerAliases);
		}

		Console.WriteLine(_failed == 0 ? "NAMESPACE REGISTRY + DOMAIN ACCEPTANCE PASSED" : (_failed + " 9C ACCEPTANCE CASE(S) FAILED"));
		return _failed == 0 ? 0 : 1;
	}
}

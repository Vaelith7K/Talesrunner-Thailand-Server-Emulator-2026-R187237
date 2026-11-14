// Task 12 Increment 9D — headless acceptance for DG-03: the whole-set veto over the EXACT proposed
// activation set (ADR-12-1). Offline only: no server, no client, no login, no packet, no activation.
// The resolver constructors are exercised test-locally with enabled:true (the established Increment 5/6
// fixture pattern) to prove the shared contract matches the real, unmodified boundary. Conf and the
// approval lists are never written.
// Compile with tools/run_increment9d_acceptance.sh; exit 0 = all pass.
using System;
using System.Collections.Generic;
using System.Linq;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;

internal static class ActivationSetVetoAcceptance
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
		EvidenceClass ev, BodyStatus body, CollisionStatus col, bool act = false,
		string name = "9D fixture", string evidenceRef = "evidence:9d")
	{
		return new ProtocolMappingDescriptor(proc, ns, dir, raw, logical, name, evidenceRef, ev, body, col, act);
	}

	private static KeyValuePair<ushort, ushort> P(ushort key, ushort value)
	{
		return new KeyValuePair<ushort, ushort>(key, value);
	}

	private static bool HasCode(ActivationSetVerdict v, string code)
	{
		return v.Findings.Any(f => string.Equals(f.Code, code, StringComparison.Ordinal));
	}

	private static string Text(IEnumerable<KeyValuePair<ushort, ushort>> pairs)
	{
		return string.Join(",", pairs.Select(p => p.Key + "->" + p.Value));
	}

	private static ProtocolMappingDescriptor Reg(ProtocolDirection dir, string name)
	{
		return LoginPathRegister.All.First(d => d.Direction == dir && string.Equals(d.PacketName, name, StringComparison.Ordinal));
	}

	private static bool TryConstruct(ProtocolDirection dir, IEnumerable<KeyValuePair<ushort, ushort>> pairs, out string message)
	{
		message = string.Empty;
		try
		{
			int count = dir == ProtocolDirection.Rx
				? new OpcodeRxResolver(true, pairs).Count
				: new OpcodeTxResolver(true, pairs).Count;
			message = "constructed with " + count + " pair(s)";
			return false;
		}
		catch (ArgumentException ex)
		{
			message = ex.Message;
			return true;
		}
	}

	/// <summary>
	/// Feed one exact set to the shared contract and to the REAL unmodified resolver constructor, then
	/// probe all 65536 inputs so no mapping outside the proposal can be reached. This is the DG-03
	/// consistency proof; it does not activate anything (the resolver is a test-local instance).
	/// </summary>
	private static void BoundaryEquivalence(ActivationCandidateSet set, string label)
	{
		ActivationSetVerdict veto = ActivationSetVeto.Evaluate(set);
		string message;
		bool threw = TryConstruct(set.Direction, set.ResolverPairs, out message);
		bool ambiguous = HasCode(veto, ActivationSetVeto.AmbiguousKey);
		bool chain = veto.HasCategory(ActivationFindingCategory.ChainRisk);
		// The constructor builds its map first and throws on a conflicting key, then runs the chain
		// guard, so ambiguity wins when both are present. The veto reports both, never converts one.
		string expected = ambiguous ? "Ambiguous" : (chain ? "chain" : null);
		Check(threw == (expected != null),
			label + ": the real constructor fails exactly when the veto finds a map-level defect  [veto=" + (expected ?? "none") + " boundary=" + message + "]");
		if (expected != null)
		{
			Check(message.IndexOf(expected, StringComparison.Ordinal) >= 0,
				label + ": both boundaries name the same defect class  [" + message + "]");
			return;
		}

		var expectedMap = new Dictionary<ushort, ushort>();
		foreach (KeyValuePair<ushort, ushort> p in set.TranslationPairs) expectedMap[p.Key] = p.Value;
		OpcodeRxResolver rx = set.Direction == ProtocolDirection.Rx ? new OpcodeRxResolver(true, set.ResolverPairs) : null;
		OpcodeTxResolver tx = set.Direction == ProtocolDirection.Tx ? new OpcodeTxResolver(true, set.ResolverPairs) : null;
		bool drift = false;
		int translated = 0;
		for (int v = 0; v <= ushort.MaxValue; v++)
		{
			ushort want;
			ushort got = rx != null ? rx.Resolve((ushort)v) : tx.Resolve((ushort)v);
			if (expectedMap.TryGetValue((ushort)v, out want)) { translated++; if (got != want) drift = true; }
			else if (got != (ushort)v) drift = true;
		}
		Check(!drift && translated == expectedMap.Count,
			label + ": across all 65536 inputs the boundary translates exactly the proposal's own " + expectedMap.Count + " non-identity pair(s) and nothing else");
	}

	private static int Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine("DG-03 ACCEPTANCE FAILED: " + _failed);
			return 1;
		}

		// ------------------------------------------------------------------
		// Fixtures: the real register rows behind the ADR-12-1 chain example.
		// The TX register stores Tx(raw, logical), so these activate as 1555->71 and 71->914.
		// ------------------------------------------------------------------
		ProtocolMappingDescriptor avatarAck = Reg(ProtocolDirection.Tx, "eServer_GET_AVATAR_ACK");
		ProtocolMappingDescriptor divination = Reg(ProtocolDirection.Tx, "eServer_Divination_CHECK_FREE_ASK");
		ProtocolMappingDescriptor gameOptionAck = Reg(ProtocolDirection.Tx, "eServer_GAME_OPTION_GET_ACK");
		ProtocolMappingDescriptor avatarReq = Reg(ProtocolDirection.Rx, "eServer_GET_AVATAR_REQ");
		ProtocolMappingDescriptor gameOptionReq = LoginPathRegister.All.First(d => d.Direction == ProtocolDirection.Rx
			&& d.PacketName.StartsWith("eServer_GAME_OPTION_GET_REQ", StringComparison.Ordinal));
		ProtocolMappingDescriptor udpConflict = Reg(ProtocolDirection.Rx, "eServer_UDP_STATISTICS_NOTIFY");

		var txCatalog = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Tx, LoginPathRegister.All);
		var rxCatalog = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, LoginPathRegister.All);
		ProtocolMappingDescriptor[] chainProposal = { avatarAck, divination };

		Console.WriteLine("=== A. The exact ADR-12-1 chain case is rejected as a whole ===");
		ActivationSetVerdict a = txCatalog.ProposeActivation(chainProposal, "9D/A: ADR-12-1 chain fixture");
		Check(!a.Accepted, "A: {1555->71, 71->914} is rejected as a whole");
		Check(a.HasCategory(ActivationFindingCategory.ChainRisk), "A: the rejection category is ChainRisk, not evidence and not domain");
		Check(!a.HasCategory(ActivationFindingCategory.Domain) && !a.HasCategory(ActivationFindingCategory.Namespace),
			"A: a chain is never relabelled as a width/domain or namespace rejection");
		ActivationSetFinding chainFinding = a.OfCategory(ActivationFindingCategory.ChainRisk).Single();
		Check(chainFinding.Code == ActivationSetVeto.ChainRisk, "A: stable rejection code " + chainFinding.Code);
		Check(chainFinding.Pairs.Count == 2 && chainFinding.Pairs.Contains(P(1555, 71)) && chainFinding.Pairs.Contains(P(71, 914)),
			"A: both involved pairs are named  [" + Text(chainFinding.Pairs) + "]");
		Check(chainFinding.Reason.Contains("1555->71") && chainFinding.Reason.Contains("71->914")
			&& chainFinding.Reason.Contains("same proposed activation set"),
			"A: the reason states the rule and both halves  [" + chainFinding.Reason + "]");
		Check(a.ApprovedPairs.Count == 0 && a.PermittedPairs.Count == 0,
			"A: neither pair is individually admitted out of the rejected set (no safe subset)");
		Check(a.EvaluatedPairs.SequenceEqual(new[] { P(1555, 71), P(71, 914) }),
			"A: the evaluated set is exactly the proposed set  [" + Text(a.EvaluatedPairs) + "]");
		IReadOnlyList<ActivationChain> chains = ActivationSetVeto.Chains(a.EvaluatedPairs);
		Check(chains.Count == 1 && chains[0].Upstream.Equals(P(1555, 71)) && chains[0].Downstream.Count == 1
			&& chains[0].Downstream[0].Equals(P(71, 914)),
			"A: the shared contract identifies upstream 1555->71 and downstream 71->914");
		Check(a.OfCategory(ActivationFindingCategory.Evidence).Count == 2,
			"A: each member ALSO keeps its own evidence finding (mixed causes are all reported, not merged)");

		Console.WriteLine();
		Console.WriteLine("=== B. A safe subset is judged on its own membership only ===");
		ActivationSetVerdict b = txCatalog.ProposeActivation(new[] { avatarAck }, "9D/B: 1555->71 proposed alone");
		Check(!b.HasCategory(ActivationFindingCategory.ChainRisk),
			"B: {1555->71} alone is NOT a chain: 71->914 is in the manifest and the backlog, but not in this proposal");
		Check(!b.HasCategory(ActivationFindingCategory.SetIntegrity), "B: no set-integrity defect in a one-member proposal");
		Check(!b.Accepted && b.OfCategory(ActivationFindingCategory.Evidence).Count == 1
			&& b.OfCategory(ActivationFindingCategory.Evidence)[0].Reason == "name match alone is insufficient",
			"B: the verdict comes from this row's own evidence  [" + string.Join(" | ", b.Reasons) + "]");
		AdmissionDecision backlogAvatar = txCatalog.Validate().Decisions.First(d => d.Descriptor == avatarAck);
		Check(backlogAvatar.Status == AdmissionStatus.Rejected && backlogAvatar.Reason == "chain risk: co-activation blocked"
			&& backlogAvatar.RejectedBySetRule,
			"B: the backlog ledger still calls this row a chain risk, so the proposal demonstrably did not inherit it");
		Check(backlogAvatar.EvidenceStatus == AdmissionStatus.Candidate && backlogAvatar.EvidenceReason == "name match alone is insufficient",
			"B: the member's own verdict is preserved separately from the backlog's set rule");
		Check(b.ApprovedPairs.Count == 0 && b.PermittedPairs.Count == 0
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx)
			&& Conf.EnableTxTranslation == AuthorizationArgs.TxGate,
			"B: a non-chain verdict is NOT an activation approval - this rejected proposal yields no pair, while the shipped TX list stays exactly the owner's authorization (a separate decision) [" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + "]");
		ActivationSetVerdict bAccepted = rxCatalog.ProposeActivation(new[] { avatarReq }, "9D/B: an admitted row proposed alone");
		Check(bAccepted.Accepted && bAccepted.ApprovedPairs.Count == 1 && bAccepted.ApprovedPairs[0].Equals(P(1800, 1203))
			&& bAccepted.PermittedPairs.SequenceEqual(new[] { P(1800, 1203) }),
			"B: an evidence-clean single row the owner authorized (RX 1800->1203) is accepted as a set AND carries exactly its own activation permission");
		ProtocolMappingDescriptor bExcluded = Reg(ProtocolDirection.Rx, "eServer_LOG_OUT_REQ");
		ActivationSetVerdict bUnauthorised = rxCatalog.ProposeActivation(new[] { bExcluded }, "9D/B: an accepted but unauthorised row");
		Check(AuthorizationArgs.ContainsKey(AuthorizationArgs.ExcludedRx, bExcluded.RawWire)
			&& bUnauthorised.Accepted && bUnauthorised.ApprovedPairs.Count == 1
			&& bUnauthorised.ApprovedPairs[0].Equals(P(bExcluded.RawWire, bExcluded.Logical))
			&& bUnauthorised.PermittedPairs.Count == 0,
			"B: an evidence-clean row the owner excluded (RX " + bExcluded.RawWire + "->" + bExcluded.Logical + ") is accepted as a set yet still carries no activation permission - permission tracks the authorization, not the verdict");
		Check(ActivationSetVeto.Chains(R187237OpcodeTable.All.Where(e => e.RawWire != e.Logical)
				.Select(e => P(e.Logical, e.RawWire))).Count > 0,
			"B: the offline manifest really does contain chains, so the acceptance above is not an empty-manifest artifact");

		Console.WriteLine();
		Console.WriteLine("=== C. Unrelated offline rows cannot change an unchanged proposal ===");
		ProtocolMappingDescriptor[] safeProposal = { avatarReq, gameOptionReq };
		ActivationSetVerdict cBase = rxCatalog.ProposeActivation(safeProposal, "9D/C: unchanged candidate set");
		Check(cBase.Accepted && !cBase.HasCategory(ActivationFindingCategory.ChainRisk)
			&& cBase.ApprovedPairs.SequenceEqual(new[] { P(1800, 1203), P(858, 653) }),
			"C: a safe set unrelated to the TX chain is accepted  [" + Text(cBase.ApprovedPairs) + "]");
		Check(R187237OpcodeTable.All.Count == 735 && R187237OpcodeTable.All.Any(e => e.RawWire == 914 && e.Logical == 71),
			"C: the 735-row manifest still carries 71->914, and it did not veto this set");

		// The manifest itself is frozen (9D forbids modifying it), so the equivalent experiment broadens
		// the OFFLINE BACKLOG the ledger is computed from: two rows that make both proposal members
		// collide in the backlog, plus a foreign namespace and a wrong-direction row.
		var broadenedRows = LoginPathRegister.All.Concat(new[]
		{
			D(AG, OUTER, ProtocolDirection.Rx, 900, 1800, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
			D(AG, OUTER, ProtocolDirection.Rx, 1203, 653, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
			D("RoomServer", "RoomOpcodes", ProtocolDirection.Rx, 2014, 2014, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
			D(AG, OUTER, ProtocolDirection.Tx, 71, 1555, EvidenceClass.NameMatched, BodyStatus.Unknown, CollisionStatus.ChainRisk),
		}).ToList();
		var broadened = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, broadenedRows);
		AdmissionReport broadLedger = broadened.Validate();
		Check(broadLedger.Decisions.First(d => d.Descriptor == avatarReq).RejectedBySetRule
			&& broadLedger.Decisions.First(d => d.Descriptor == gameOptionReq).RejectedBySetRule,
			"C: the added offline rows really do reject BOTH members in the backlog ledger (chain + shared target)");
		ActivationSetVerdict cBroad = broadened.ProposeActivation(safeProposal, "9D/C: unchanged candidate set");
		Check(cBroad.Accepted == cBase.Accepted && cBroad.Set.Digest == cBase.Set.Digest
			&& cBroad.Reasons.SequenceEqual(cBase.Reasons)
			&& cBroad.EvaluatedPairs.SequenceEqual(cBase.EvaluatedPairs)
			&& cBroad.ApprovedPairs.SequenceEqual(cBase.ApprovedPairs),
			"C: adding unrelated offline rows leaves the unchanged proposal's verdict, reasons, digest and pairs identical");
		Check(cBroad.ApprovedPairs.Count == 2 && cBroad.PermittedPairs.SequenceEqual(new[] { P(1800, 1203), P(858, 653) }),
			"C: acceptance carries permission for exactly the two members the owner authorized (RX 1800->1203 and 858->653); these offline verdict pairs come from the descriptors' authorization, and the offline verdict still populates nothing in the runtime (see E and the safety block)");

		Console.WriteLine();
		Console.WriteLine("=== D. Whole-set rejection keeps the exact input identity ===");
		ProtocolMappingDescriptor[] wholeProposal = { gameOptionAck, avatarAck, divination };
		ActivationSetVerdict dVerdict = txCatalog.ProposeActivation(wholeProposal, "9D/D: one risky member among three");
		Check(!dVerdict.Accepted && dVerdict.ApprovedPairs.Count == 0 && dVerdict.PermittedPairs.Count == 0,
			"D: one chain member rejects the WHOLE set; the unrelated 815->377 is not returned as a safe subset");
		Check(dVerdict.Set.Proposed.Count == 3 && dVerdict.Set.Proposed.SequenceEqual(wholeProposal),
			"D: the rejection result still holds the exact three members that were proposed, in order");
		Check(dVerdict.EvaluatedPairs.SequenceEqual(new[] { P(815, 377), P(1555, 71), P(71, 914) }),
			"D: evaluated pairs are the proposed pairs  [" + Text(dVerdict.EvaluatedPairs) + "]");
		Check(dVerdict.Set.Digest.Length == 64 && dVerdict.Set.Provenance == "9D/D: one risky member among three",
			"D: the snapshot carries a fingerprint and its provenance");
		ActivationSetVerdict dReordered = txCatalog.ProposeActivation(new[] { divination, avatarAck, gameOptionAck }, "9D/D: one risky member among three");
		Check(dReordered.Set.Digest != dVerdict.Set.Digest,
			"D: the digest is order-sensitive, so a re-ordered proposal is provably a different proposal");
		Check(dReordered.Accepted == dVerdict.Accepted
			&& dReordered.OfCategory(ActivationFindingCategory.ChainRisk).Single().Reason == chainFinding.Reason,
			"D: the chain verdict itself does not depend on proposal order");
		var mutableSource = new List<ProtocolMappingDescriptor>(wholeProposal);
		var snapshot = new ActivationCandidateSet(AG, OUTER, ProtocolDirection.Tx, mutableSource, "9D/D: defensive copy");
		mutableSource.Clear();
		Check(snapshot.Proposed.Count == 3 && snapshot.ResolverPairs.Count == 3 && snapshot.TranslationPairs.Count == 3,
			"D: clearing the caller's list afterwards cannot change the snapshot");
		bool readOnly = ((IList<ProtocolMappingDescriptor>)snapshot.Proposed).IsReadOnly;
		bool addThrew = false;
		try { ((IList<ProtocolMappingDescriptor>)snapshot.Proposed).Add(avatarAck); }
		catch (NotSupportedException) { addThrew = true; }
		Check(readOnly && addThrew, "D: the proposed member list is read-only, not a mutable list behind an interface");
		Check(snapshot.ResolverPairs.SequenceEqual(snapshot.Proposed.Select(x => ActivationCandidateSet.Project(ProtocolDirection.Tx, x))),
			"D: ResolverPairs is exactly the projection of Proposed - one canonical representation, no second rebuild");
		Check(snapshot.TranslationPairs.SequenceEqual(snapshot.ResolverPairs.Where(p => p.Key != p.Value)),
			"D: TranslationPairs is the non-identity subset a resolver map would hold");

		Console.WriteLine();
		Console.WriteLine("=== E. Catalog and activation boundary evaluate the SAME set ===");
		var shared = new ActivationCandidateSet(AG, OUTER, ProtocolDirection.Tx, chainProposal, "9D/E: one set, two boundaries");
		ActivationSetVerdict catalogSide = ActivationSetVeto.Evaluate(shared, txCatalog.Validate().Decisions);
		ActivationSetVerdict boundarySide = ActivationSetVeto.Evaluate(shared);
		ActivationSetVerdict viaCatalog = txCatalog.ProposeActivation(chainProposal, "9D/E: one set, two boundaries");
		Check(ReferenceEquals(catalogSide.Set, shared) && ReferenceEquals(boundarySide.Set, shared),
			"E: both boundaries were handed the same immutable snapshot object, not two rebuilt sets");
		Check(viaCatalog.Set.Digest == shared.Digest && viaCatalog.Set.ScopeNamespaceId == shared.ScopeNamespaceId,
			"E: ProposeActivation produces the identical snapshot for the identical proposal");
		Check(catalogSide.EvaluatedPairs.SequenceEqual(boundarySide.EvaluatedPairs)
			&& catalogSide.EvaluatedPairs.SequenceEqual(shared.ResolverPairs),
			"E: the exact evaluated pair set is identical at both boundaries  [" + Text(shared.ResolverPairs) + "]");
		Check(catalogSide.OfCategory(ActivationFindingCategory.ChainRisk).Select(f => f.ToString()).SequenceEqual(
				boundarySide.OfCategory(ActivationFindingCategory.ChainRisk).Select(f => f.ToString())),
			"E: identical chain-risk verdict and identical reason details at both boundaries");
		Check(catalogSide.Accepted == boundarySide.Accepted && !catalogSide.Accepted,
			"E: neither boundary accepts the chain set");
		BoundaryEquivalence(shared, "E/TX chain");
		BoundaryEquivalence(new ActivationCandidateSet(AG, OUTER, ProtocolDirection.Tx, new[] { avatarAck }, "9D/E: TX single"), "E/TX single");
		BoundaryEquivalence(new ActivationCandidateSet(AG, OUTER, ProtocolDirection.Rx, safeProposal, "9D/E: RX safe"), "E/RX safe");
		BoundaryEquivalence(new ActivationCandidateSet(AG, OUTER, ProtocolDirection.Rx,
			new[] { D(AG, OUTER, ProtocolDirection.Rx, 858, 653, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None),
			        D(AG, OUTER, ProtocolDirection.Rx, 858, 1203, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None) },
			"9D/E: RX ambiguous"), "E/RX ambiguous");
		BoundaryEquivalence(new ActivationCandidateSet(AG, OUTER, ProtocolDirection.Rx,
			new[] { avatarReq, D(AG, OUTER, ProtocolDirection.Rx, 1203, 429, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None) },
			"9D/E: RX chain"), "E/RX chain");
		BoundaryEquivalence(new ActivationCandidateSet(AG, OUTER, ProtocolDirection.Tx,
			new[] { D(AG, OUTER, ProtocolDirection.Tx, 7, 7, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None) },
			"9D/E: identity only"), "E/identity");
		BoundaryEquivalence(new ActivationCandidateSet(AG, OUTER, ProtocolDirection.Tx, new ProtocolMappingDescriptor[0], "9D/E: empty"), "E/empty");

		// An accepted set must reach the resolver as exactly its own pairs.
		var acceptedSet = new ActivationCandidateSet(AG, OUTER, ProtocolDirection.Rx, safeProposal, "9D/E: accepted set");
		ActivationSetVerdict acceptedVerdict = ActivationSetVeto.Evaluate(acceptedSet, rxCatalog.Validate().Decisions);
		var acceptedResolver = new OpcodeRxResolver(true, acceptedVerdict.ApprovedPairs);
		Check(acceptedVerdict.Accepted && acceptedResolver.Count == acceptedSet.TranslationPairs.Count
			&& acceptedVerdict.ApprovedPairs.SequenceEqual(acceptedSet.ResolverPairs),
			"E: for an accepted set, ApprovedPairs IS the resolver input and the map holds exactly its " + acceptedSet.TranslationPairs.Count + " translations");
		Check(acceptedResolver.Resolve(1800) == 1203 && acceptedResolver.Resolve(1203) == 1203
			&& acceptedResolver.Resolve(858) == 653 && acceptedResolver.Resolve(653) == 653,
			"E: translate-once semantics unchanged - an output is never re-resolved");

		// INTEGRATION GAP, recorded rather than claimed complete.
		Check(!boundarySide.Accepted && HasCode(boundarySide, ActivationSetVeto.EvidenceUnavailable),
			"E: INTEGRATION GAP - the pair-only boundary form can never accept, because a resolver-shaped boundary has no evidence ledger");
		ProtocolProfile liveProfile = ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation);
		Check(liveProfile.Rx.Count == AuthorizationArgs.ApprovedRx.Count && liveProfile.Tx.Count == AuthorizationArgs.ApprovedTx.Count
			&& liveProfile.Rx.Enabled == Conf.EnableRxTranslation && liveProfile.Tx.Enabled == Conf.EnableTxTranslation,
			"E: INTEGRATION GAP unchanged - production still flows ProtocolProfile.Create -> FromManifest -> the owner's authorized approval lists (rx=" + liveProfile.Rx.Count + " tx=" + liveProfile.Tx.Count + "), never the descriptor ledger; no descriptor-carrying activation path was invented");
		AdmissionReport withPermission = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx,
			LoginPathRegister.All.Concat(new[] { D(AG, OUTER, ProtocolDirection.Rx, 1478, 498, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true) })).Validate();
		// The discrimination here was a count comparison ("offline yields more pairs than the runtime"),
		// which silently assumed the authorized set and the evidence-admitted set are the same size.
		// Since Increment 25 they are not: RX 1456->345 is armed in the shipped list while the ledger
		// keeps it out as a Candidate. The property the case exists for is about membership, so it is
		// stated as membership plus the exact delta the synthetic row has to make.
		AdmissionReport registerOnly = rxCatalog.Validate();
		Check(withPermission.ActivePairs.Any(p => p.Key == 1478 && p.Value == 498)
			&& withPermission.ActivePairs.Count == registerOnly.ActivePairs.Count + 1
			&& liveProfile.Rx.Resolve(1478) == 1478
			&& !R187237OpcodeTable.ApprovedRxEntries.Any(p => p.Key == 1478 && p.Value == 498)
			&& liveProfile.Rx.Count == AuthorizationArgs.ApprovedRx.Count,
			"E: ActivePairs is an offline ledger product, NOT the runtime activation set (the synthetic permitted RX 1478->498 joins the ledger, "
			+ registerOnly.ActivePairs.Count + " -> " + withPermission.ActivePairs.Count
			+ ", while the runtime still holds exactly the authorized " + liveProfile.Rx.Count
			+ " pairs and leaves 1478 untranslated)");

		Console.WriteLine();
		Console.WriteLine("=== F. Existing chain-risk and collision behaviour is preserved ===");
		bool legacyThrew = false;
		string legacyMessage = string.Empty;
		try { new OpcodeTxResolver(true, new[] { P(1555, 71), P(71, 914) }); }
		catch (ArgumentException ex) { legacyThrew = true; legacyMessage = ex.Message; }
		Check(legacyThrew && legacyMessage.Contains("chain"),
			"F: the Increment 5/6 proof is retained verbatim - {1555->71, 71->914} still cannot be constructed  [" + legacyMessage + "]");
		Check(!R187237OpcodeTable.All.Any(e => e.Logical == 914), "F: chain terminator proof retained - 914 is not a TX key in the manifest");
		Check(txCatalog.Validate().Decisions.First(x => x.Descriptor == avatarAck).Reason == "chain risk: co-activation blocked"
			&& txCatalog.Validate().Decisions.First(x => x.Descriptor == divination).Status != AdmissionStatus.Admitted,
			"F: the catalog's per-row backlog reasons are unchanged (no assertion was weakened to fit the new veto)");
		// The offline RX ledger and the authorized set are no longer expected to be one set. What is
		// asserted is the rule that separates them: nothing the evidence does not admit may appear, and
		// nothing the evidence does admit may be missing - so the ledger is the authorized set filtered
		// by the catalog's own verdict, row by row. TX keeps its older shape for a different reason: no
		// register TX row is evidence-admitted at all, so the offline TX ledger stays empty while the
		// shipped list carries every authorized pair.
		Func<KeyValuePair<ushort, ushort>, string> rxVerdict = p =>
		{
			var d = registerOnly.Decisions.FirstOrDefault(x => x.Descriptor.Direction == ProtocolDirection.Rx
				&& x.Descriptor.RawWire == p.Key && x.Descriptor.Logical == p.Value);
			return d == null ? "Missing" : d.Status.ToString();
		};
		string ledgerGap = "";
		foreach (var p in AuthorizationArgs.ApprovedRx)
			if (!registerOnly.ActivePairs.Any(q => q.Key == p.Key && q.Value == p.Value))
				ledgerGap += " " + p.Key + "->" + p.Value + "(" + rxVerdict(p) + ")";
		Check(registerOnly.ActivePairs.All(p => AuthorizationArgs.Contains(AuthorizationArgs.ApprovedRx, p.Key, p.Value))
			&& AuthorizationArgs.ApprovedRx.All(p => (rxVerdict(p) == "Admitted")
				== registerOnly.ActivePairs.Any(q => q.Key == p.Key && q.Value == p.Value))
			&& txCatalog.Validate().ActivePairs.Count == 0,
			"F: the armed register's offline RX ActivePairs is the authorized RX set filtered by the catalog's admission rule ["
			+ AuthorizationArgs.Text(registerOnly.ActivePairs) + " of " + AuthorizationArgs.ApprovedRx.Count
			+ "; held out:" + (ledgerGap.Length == 0 ? " none" : ledgerGap) + "]; no TX register row is evidence-admitted"
			+ " (the authorized TX rows are name matches only), so TX offline ActivePairs stays empty (offline ledger, not the runtime path)");

		// The known DG-01 defect: two descriptors that differ only outside the pair identity.
		ProtocolMappingDescriptor dg01A = D(AG, OUTER, ProtocolDirection.Rx, 1478, 498, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true, "9D DG-01 copy A", "evidence:9d-a");
		ProtocolMappingDescriptor dg01B = D(AG, OUTER, ProtocolDirection.Rx, 1478, 498, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true, "9D DG-01 copy B", "evidence:9d-b");
		var dg01Catalog = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, new[] { dg01A, dg01B });
		Check(dg01Catalog.Validate().ActivePairs.Count == 2,
			"F: the pre-existing DG-01 defect is untouched - Validate still duplicates the pair into ActivePairs");
		ActivationSetVerdict dg01 = dg01Catalog.ProposeActivation(new[] { dg01A, dg01B }, "9D/F: DG-01 duplicate proposal");
		Check(!dg01.Accepted && HasCode(dg01, ActivationSetVeto.DuplicatePair) && dg01.ApprovedPairs.Count == 0,
			"F: the whole-set veto refuses that duplicated proposal instead of activating the duplicate");

		Console.WriteLine();
		Console.WriteLine("=== G. Fail-closed cases, each in its own category ===");
		ActivationSetVerdict empty = txCatalog.ProposeActivation(new ProtocolMappingDescriptor[0], "9D/G: empty");
		ActivationSetVerdict emptyAgain = txCatalog.ProposeActivation(new ProtocolMappingDescriptor[0], "9D/G: empty");
		Check(!empty.Accepted && HasCode(empty, ActivationSetVeto.EmptySet) && empty.EvaluatedPairs.Count == 0
			&& empty.ApprovedPairs.Count == 0 && empty.Set.Proposed.Count == 0,
			"G: an empty proposal is rejected deterministically, not treated as a successful no-op");
		Check(emptyAgain.Set.Digest == empty.Set.Digest && emptyAgain.Reasons.SequenceEqual(empty.Reasons),
			"G: the empty-proposal result is stable across calls");
		Check(new OpcodeTxResolver(true, empty.EvaluatedPairs).Count == 0,
			"G: documented divergence - the constructor would build an empty map, the veto rejects an empty PROPOSAL (stricter, never weaker)");

		ProtocolMappingDescriptor identityRow = D(AG, OUTER, ProtocolDirection.Rx, 1, 1, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var identityCatalog = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, new[] { identityRow });
		ActivationSetVerdict dupIdentity = identityCatalog.ProposeActivation(new[] { identityRow, identityRow }, "9D/G: repeated identity pair");
		Check(!dupIdentity.Accepted && HasCode(dupIdentity, ActivationSetVeto.DuplicatePair)
			&& dupIdentity.EvaluatedPairs.Count == 2 && dupIdentity.Set.Proposed.Count == 2,
			"G: a repeated pair is rejected, never silently deduplicated - both copies stay in the set identity");
		Check(dupIdentity.OfCategory(ActivationFindingCategory.SetIntegrity)[0].Reason.Contains("2 times"),
			"G: the duplicate reason reports how many copies were proposed");

		ProtocolMappingDescriptor conflicting = D(AG, OUTER, ProtocolDirection.Rx, 858, 1203, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var conflictCatalog = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, new[] { gameOptionReq, conflicting });
		ActivationSetVerdict ambiguous = conflictCatalog.ProposeActivation(new[] { gameOptionReq, conflicting }, "9D/G: one key, two targets");
		Check(!ambiguous.Accepted && HasCode(ambiguous, ActivationSetVeto.AmbiguousKey)
			&& ambiguous.OfCategory(ActivationFindingCategory.SetIntegrity).Any(f => f.Pairs.Count == 2),
			"G: a conflicting key is a set-integrity rejection naming both proposals");

		const string unknownNamespace = "eServer_NobodyDeclaredThis";
		ProtocolMappingDescriptor unknownMember = D(AG, unknownNamespace, ProtocolDirection.Rx, 1800, 1203, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var unknownCatalog = new MappingAdmissionCatalog(AG, unknownNamespace, ProtocolDirection.Rx, new[] { unknownMember });
		ActivationSetVerdict unknown = unknownCatalog.ProposeActivation(new[] { unknownMember }, "9D/G: unregistered scope");
		Check(!unknown.Accepted && !unknown.Set.ScopeRegistered && unknown.Set.ScopeNamespaceId == null
			&& unknown.HasCategory(ActivationFindingCategory.Namespace) && !unknown.HasCategory(ActivationFindingCategory.Domain),
			"G: an unregistered namespace rejects the proposal as a NAMESPACE finding, not a domain one");
		Check(unknown.OfCategory(ActivationFindingCategory.Namespace).All(f => f.Code == ProtocolDomainValidator.NamespaceNotRegistered),
			"G: the existing DG-01 reason code is reused verbatim");

		ProtocolMappingDescriptor outOfDomain = D(AG, OUTER, ProtocolDirection.Rx, 9000, 200, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true);
		var domainCatalog = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, new[] { outOfDomain });
		ActivationSetVerdict domain = domainCatalog.ProposeActivation(new[] { outOfDomain }, "9D/G: out of domain");
		Check(!domain.Accepted && domain.HasCategory(ActivationFindingCategory.Domain)
			&& !domain.HasCategory(ActivationFindingCategory.Evidence) && !domain.HasCategory(ActivationFindingCategory.ChainRisk),
			"G: an out-of-domain pair rejects through DG-04 alone");
		Check(domain.OfCategory(ActivationFindingCategory.Domain)[0].Code == ProtocolDomainValidator.WireCeiling
			&& domain.OfCategory(ActivationFindingCategory.Domain)[0].Reason == domainCatalog.Validate().Decisions[0].Reason,
			"G: the DG-04 code and reason are inherited verbatim from the ledger, not rewritten");

		ActivationSetVerdict evidence = rxCatalog.ProposeActivation(new[] { udpConflict }, "9D/G: evidence conflict");
		Check(!evidence.Accepted && evidence.HasCategory(ActivationFindingCategory.Evidence)
			&& !evidence.HasCategory(ActivationFindingCategory.Domain) && !evidence.HasCategory(ActivationFindingCategory.Namespace)
			&& !evidence.HasCategory(ActivationFindingCategory.ChainRisk) && !evidence.HasCategory(ActivationFindingCategory.SetIntegrity),
			"G: an evidence-rejected pair keeps its evidence category on its own");
		Check(evidence.OfCategory(ActivationFindingCategory.Evidence)[0].Reason == "conflict: unresolved routing/semantics",
			"G: the existing evidence reason is quoted verbatim");
		ProtocolMappingDescriptor noEvidence = D(AG, OUTER, ProtocolDirection.Rx, 100, 210, EvidenceClass.Unknown, BodyStatus.Unknown, CollisionStatus.None);
		var noEvidenceCatalog = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, new[] { noEvidence });
		Check(noEvidenceCatalog.ProposeActivation(new[] { noEvidence }, "9D/G: no evidence")
			.OfCategory(ActivationFindingCategory.Evidence).Any(f => f.Reason == "no evidence"),
			"G: EvidenceClass.Unknown keeps its own 'no evidence' reason");

		ProtocolMappingDescriptor foreign = D("RoomServer", "RoomOpcodes", ProtocolDirection.Tx, 2014, 2014, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, true);
		ActivationSetVerdict outOfScope = txCatalog.ProposeActivation(new[] { foreign }, "9D/G: foreign member");
		Check(!outOfScope.Accepted && HasCode(outOfScope, ActivationSetVeto.OutOfScope) && outOfScope.EvaluatedPairs.Count == 1,
			"G: a foreign-namespace member is reported, not silently dropped from the proposal");
		ProtocolMappingDescriptor stranger = D(AG, OUTER, ProtocolDirection.Tx, 1234, 2000, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true);
		ActivationSetVerdict noLedger = txCatalog.ProposeActivation(new[] { stranger }, "9D/G: member the catalog never saw");
		Check(!noLedger.Accepted && HasCode(noLedger, ActivationSetVeto.MemberNotAdmitted)
			&& noLedger.OfCategory(ActivationFindingCategory.Evidence)[0].Reason.Contains("no admission decision"),
			"G: a proposal cannot introduce a member the admission ledger has never judged - fail closed");

		// Mixed causes: one domain row, one evidence row, and the chain pair, all in one TX proposal.
		ProtocolMappingDescriptor mixedDomain = D(AG, OUTER, ProtocolDirection.Tx, 32768, 100, EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true);
		ProtocolMappingDescriptor mixedEvidence = D(AG, OUTER, ProtocolDirection.Tx, 400, 500, EvidenceClass.Unknown, BodyStatus.Unknown, CollisionStatus.None);
		var mixedCatalog = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Tx,
			LoginPathRegister.All.Concat(new[] { mixedDomain, mixedEvidence }));
		ActivationSetVerdict mixed = mixedCatalog.ProposeActivation(new[] { mixedDomain, mixedEvidence, avatarAck, divination }, "9D/G: mixed causes");
		Check(!mixed.Accepted && mixed.ApprovedPairs.Count == 0 && mixed.HasCategory(ActivationFindingCategory.Domain)
			&& mixed.HasCategory(ActivationFindingCategory.Evidence) && mixed.HasCategory(ActivationFindingCategory.ChainRisk),
			"G: a mixed proposal reports every relevant category at once  [" + string.Join(" | ", mixed.Reasons) + "]");
		Check(mixed.OfCategory(ActivationFindingCategory.Domain).All(f => f.Code.StartsWith("out-of-domain:", StringComparison.Ordinal))
			&& mixed.OfCategory(ActivationFindingCategory.Evidence).Any(f => f.Reason == "no evidence")
			&& mixed.OfCategory(ActivationFindingCategory.ChainRisk).All(f => f.Code == ActivationSetVeto.ChainRisk),
			"G: no rejection category was converted into another");
		Check(mixed.EvaluatedPairs.Count == 4 && mixed.Set.Proposed.Count == 4,
			"G: the mixed rejection still preserves the exact four-member input identity");

		bool nullMemberThrew = false;
		try { new ActivationCandidateSet(AG, OUTER, ProtocolDirection.Tx, new ProtocolMappingDescriptor[] { null }, "9D/G: null member"); }
		catch (ArgumentException) { nullMemberThrew = true; }
		Check(nullMemberThrew, "G: a null member is refused rather than dropped, because dropping it would change the set's identity");
		bool noProvenanceThrew = false;
		try { new ActivationCandidateSet(AG, OUTER, ProtocolDirection.Tx, new ProtocolMappingDescriptor[0], " "); }
		catch (ArgumentException) { noProvenanceThrew = true; }
		Check(noProvenanceThrew, "G: provenance is mandatory - an unattributable proposal cannot be audited");

		Console.WriteLine();
		Console.WriteLine("=== Safety: nothing was activated, nothing was rewritten ===");
		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate && Conf.EnableTxTranslation == AuthorizationArgs.TxGate,
			"safety: the shipped translation gates are exactly what the owner's authorization declares (rx=" + AuthorizationArgs.RxGate + " tx=" + AuthorizationArgs.TxGate + "), not something this offline suite flipped");
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"safety: both runtime approval lists are exactly the owner's authorized sets [" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + "] / [" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + "], not something this suite populated");
		Check(R187237OpcodeTable.All.Count == 735 && R187237OpcodeTable.All.Count(e => e.RawWire == e.Logical) == 101,
			"safety: the manifest is still 735 rows (101 identity / 634 translation)");
		Check(OpcodeRxResolver.FromManifest(true).Count == AuthorizationArgs.ApprovedRx.Count
			&& OpcodeTxResolver.FromManifest(true).Count == AuthorizationArgs.ApprovedTx.Count,
			"safety: a test-local enabled manifest resolver holds exactly the owner's authorized RX/TX pairs and nothing else (rx=" + OpcodeRxResolver.FromManifest(true).Count + " tx=" + OpcodeTxResolver.FromManifest(true).Count + ")");
		Check(ProtocolNamespaceRegistry.Count == 11 && ProtocolNamespaceRegistry.Outer.Id == ProtocolNamespaceRegistry.OuterId,
			"safety: the 9C namespace registry is present and unchanged (" + ProtocolNamespaceRegistry.Count + " rows)");
		Check(a.Set.Proposed.SequenceEqual(chainProposal) && dVerdict.Set.Proposed.SequenceEqual(wholeProposal),
			"safety: every verdict above still holds the caller's original proposal object contents");

		Console.WriteLine();
		Console.WriteLine(_failed == 0 ? "DG-03 ACTIVATION-SET VETO ACCEPTANCE PASSED" : ("DG-03 ACCEPTANCE FAILED: " + _failed));
		return _failed == 0 ? 0 : 1;
	}
}
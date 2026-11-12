using System;
using System.Collections.Generic;
using System.Linq;
using AgentServer.Structuring.Opcode;

internal static class CanonicalIdentityDraftBindingAcceptance
{
	private const string Provenance = "9e-offline-identity-binding-probe";
	private const string OldDigest = "a46b22d01eaee604f4ccb607b04041ac583119df575caf589816061962860e48";
	private static int _passed;
	private static int _failed;

	private static void Check(bool value, string label)
	{
		Console.WriteLine((value ? "PASS " : "FAIL ") + label);
		if (value) _passed++; else _failed++;
	}

	private static ProtocolMappingDescriptor Member(string name = "fixture|segment", string evidenceRef = "evidence:reviewed",
		string process = "AgentServer", string ns = "OuterGameProtocol", ProtocolDirection direction = ProtocolDirection.Rx,
		ushort raw = 1800, ushort logical = 1203, EvidenceClass evidence = EvidenceClass.CaptureConfirmed,
		BodyStatus body = BodyStatus.BodyVerified, CollisionStatus collision = CollisionStatus.None, bool permission = true)
	{
		return new ProtocolMappingDescriptor(process, ns, direction, raw, logical, name, evidenceRef, evidence, body, collision, permission);
	}

	private static ActivationCandidateSet Set(IEnumerable<ProtocolMappingDescriptor> members, string provenance = Provenance)
	{
		var all = members.ToArray();
		var first = all[0];
		return new ActivationCandidateSet(first.Process, first.Namespace, first.Direction, all, provenance);
	}

	private static IReadOnlyList<AdmissionDecision> Ledger(ActivationCandidateSet set)
	{
		return new MappingAdmissionCatalog(set.Process, set.Namespace, set.Direction, set.Proposed).Validate().Decisions;
	}

	private static OperatorActivationAuthorization Authorize(ActivationCandidateSet set)
	{
		return OperatorActivationAuthorization.ForCandidateSet(set, "synthetic offline reviewer", "test-only:canonical-identity");
	}

	private static bool Code(ActivationFactoryResult result, ActivationFindingCategory category, string code)
	{
		return result.Findings.Any(f => f.Category == category && f.Code == code);
	}

	private static bool NoResolver(ActivationFactoryResult result)
	{
		return !result.ResolverConstructed && result.Rx == null && result.Tx == null;
	}

	private static void Counterexample()
	{
		var a = Member();
		var b = Member("fixture", "segment|evidence:reviewed");
		var original = Set(new[] { a });
		var changed = Set(new[] { b });
		var ledger = Ledger(original);
		var auth = Authorize(original);
		var positive = ActivationFactory.Activate(original, ledger, auth);
		var negative = ActivationFactory.Activate(changed, ledger, auth);
		Check(positive.ResolverConstructed && positive.Rx != null && positive.Rx.Resolve(1800) == 1203,
			"A/B: reviewed synthetic A remains a valid offline positive control");
		Check(ActivationCandidateSet.MemberIdentity(a) != ActivationCandidateSet.MemberIdentity(b) && original.Digest != changed.Digest,
			"A/B: both canonical identity and digest distinguish the original counterexample");
		Check(ledger.Count == 1 && ledger[0].Descriptor.PacketName == a.PacketName && ledger[0].Descriptor.EvidenceRef == a.EvidenceRef,
			"A/B: real catalog ledger contains only the original descriptor");
		Check(!auth.Matches(changed), "A/B: A authorization cannot authorize B");
		Check(!negative.Verdict.Accepted && Code(negative, ActivationFindingCategory.Evidence, ActivationSetVeto.MemberNotAdmitted),
			"A/B: absent exact B has stable Evidence rejection");
		Check(Code(negative, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.FingerprintMismatch),
			"A/B: changed B has stable Authorization fingerprint rejection");
		Check(NoResolver(negative) && negative.Verdict.ApprovedPairs.Count == 0 && negative.Verdict.PermittedPairs.Count == 0,
			"A/B: no resolver or safe subset escapes the rejected proposal");
		Check(ReferenceEquals(negative.Set, changed) && ReferenceEquals(negative.Verdict.Set, changed)
			&& negative.Set.Proposed.Count == 1 && ReferenceEquals(negative.Set.Proposed[0], b)
			&& negative.Set.Proposed[0].PacketName == "fixture" && negative.Set.Proposed[0].EvidenceRef == "segment|evidence:reviewed",
			"A/B: the complete original B descriptor is retained, not replaced by A");
		Check(negative.Findings.Any(f => f.Code == ActivationSetVeto.MemberNotAdmitted
			&& f.Reason.EndsWith("member=" + ActivationCandidateSet.MemberIdentity(b), StringComparison.Ordinal)
			&& f.Pairs.SequenceEqual(changed.ResolverPairs)),
			"A/B: the Evidence finding retains all B fields in its lossless canonical identity and exact pair");
		Check(negative.Findings.Count == 2 && !negative.HasCategory(ActivationFindingCategory.Permission),
			"A/B: rejection has exactly the Evidence and Authorization reasons, not a permission failure");

		var currentAuth = Authorize(changed);
		var missing = ActivationFactory.Activate(changed, ledger, currentAuth);
		Check(NoResolver(missing) && missing.Findings.Count == 1
			&& Code(missing, ActivationFindingCategory.Evidence, ActivationSetVeto.MemberNotAdmitted),
			"A/B: authorization for B does not lend B the missing A-ledger admission");
		var stale = ActivationFactory.Activate(changed, Ledger(changed), auth);
		Check(NoResolver(stale) && stale.Verdict.Accepted && stale.Findings.Count == 1
			&& Code(stale, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.FingerprintMismatch),
			"A/B: B own valid ledger does not lend B the original A authorization");

		foreach (var set in new[] { original, changed })
		{
			var old = new OperatorActivationAuthorization("synthetic offline reviewer", "test-only:old-format",
				set.Process, set.Namespace, set.ScopeNamespaceId, set.Direction, set.Provenance, OldDigest, set.Proposed.Count);
			var result = ActivationFactory.Activate(set, Ledger(set), old);
			Check(set.Digest != OldDigest && NoResolver(result) && result.Verdict.Accepted && result.Findings.Count == 1
				&& Code(result, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.FingerprintMismatch),
				"old format: original ambiguous digest cannot authorize " + set.Proposed[0].PacketName);
		}
	}

	private static void ChangedFields()
	{
		var original = Set(new[] { Member() });
		var auth = Authorize(original);
		var mutations = new Dictionary<string, ProtocolMappingDescriptor>
		{
			{ "Process", Member(process: "RoomServer") },
			{ "Namespace", Member(ns: "Opcodes") },
			{ "Direction", Member(direction: ProtocolDirection.Tx) },
			{ "RawWire", Member(raw: 1801) },
			{ "Logical", Member(logical: 1204) },
			{ "PacketName", Member(name: "fixture") },
			{ "EvidenceRef", Member(evidenceRef: "evidence:other") },
			{ "Evidence", Member(evidence: EvidenceClass.SourceVerified) },
			{ "Body", Member(body: BodyStatus.Partial) },
			{ "Collision", Member(collision: CollisionStatus.WireCrossing) },
			{ "Permission", Member(permission: false) },
			{ "CR/LF", Member(name: "fixture\r\nsegment", evidenceRef: "evidence:\nreviewed\r") },
			{ "Unicode", Member(name: "ทดสอบ\u00e9\U0001f680", evidenceRef: "หลักฐาน|\r\n") },
			{ "Empty packet name", Member(name: "") },
		};
		foreach (var item in mutations)
		{
			var changed = Set(new[] { item.Value });
			var result = ActivationFactory.Activate(changed, Ledger(changed), auth);
			Check(changed.Digest != original.Digest && !auth.Matches(changed) && NoResolver(result)
				&& Code(result, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.FingerprintMismatch),
				"binding field: " + item.Key + " change cannot reuse original authorization");
		}
		var provenance = Set(original.Proposed, Provenance + "\r\nmember[0]=other|value");
		var provenanceResult = ActivationFactory.Activate(provenance, Ledger(provenance), auth);
		Check(NoResolver(provenanceResult) && provenance.Digest != original.Digest
			&& Code(provenanceResult, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.ProvenanceMismatch)
			&& Code(provenanceResult, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.FingerprintMismatch),
			"binding field: provenance boundaries are part of the fingerprint and explicit binding");

		var wrongScope = new OperatorActivationAuthorization(auth.OperatorId, auth.AuthorizationRef, auth.Process, auth.Namespace,
			"different.scope.id", auth.Direction, auth.Provenance, auth.CandidateSetDigest, auth.MemberCount);
		var wrongScopeResult = ActivationFactory.Activate(original, Ledger(original), wrongScope);
		Check(NoResolver(wrongScopeResult) && wrongScopeResult.Findings.Count == 1
			&& Code(wrongScopeResult, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.ScopeIdentityMismatch),
			"binding field: changed scope ID is rejected independently of the digest");

		var pair = Set(new[] { Member(), Member("second", raw: 858, logical: 653) });
		var reversed = Set(pair.Proposed.Reverse());
		var reversedResult = ActivationFactory.Activate(reversed, Ledger(reversed), Authorize(pair));
		Check(NoResolver(reversedResult) && reversedResult.Verdict.Accepted && pair.Digest != reversed.Digest
			&& Code(reversedResult, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.FingerprintMismatch)
			&& reversedResult.Set.Proposed.SequenceEqual(reversed.Proposed),
			"binding field: reordered members retain their order and invalidate authorization");

		var duplicate = Set(new[] { Member(), Member() });
		var duplicateResult = ActivationFactory.Activate(duplicate, Ledger(original), auth);
		Check(NoResolver(duplicateResult) && duplicate.Proposed.Count == 2 && duplicateResult.Verdict.EvaluatedPairs.Count == 2
			&& duplicate.Digest != original.Digest && Code(duplicateResult, ActivationFindingCategory.SetIntegrity, ActivationSetVeto.DuplicatePair)
			&& Code(duplicateResult, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.FingerprintMismatch),
			"binding field: duplicates are preserved and rejected, never collapsed into an authorized singleton");

		var twin = Set(new[] { Member() });
		var twinResult = ActivationFactory.Activate(twin, Ledger(original), auth);
		Check(!ReferenceEquals(original, twin) && original.Digest == twin.Digest && twinResult.ResolverConstructed,
			"binding compatibility: exact equal-value reconstruction remains authorized");
	}

	private static string PermittedRegisterRows()
	{
		var rows = LoginPathRegister.All.Where(d => d != null && d.ActivationPermission)
			.Select(d => d.Direction + ":" + d.RawWire + ":" + d.Logical).ToList();
		rows.Sort(StringComparer.Ordinal);
		return string.Join(" ", rows.ToArray());
	}

	private static int Main(string[] args)
	{
		// Increment 24: the shipped tree is armed with the owner's authorized set, so the binding probe
		// judges the draft work against THAT boundary — the gates and lists are exactly the authorized
		// ones and the draft binding added nothing. It cannot judge it against dormancy any more, and it
		// cannot judge it without the authorization reaching it, so absent flags fail the run closed.
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, "authorization flags absent: " + AuthorizationArgs.AbsentReason());
			Console.WriteLine("CANONICAL DRAFT BINDING: " + _passed + " PASS / " + _failed + " FAIL");
			return 1;
		}
		Check(true, "authorization flags read: rx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx)
			+ " / tx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx));
		Counterexample();
		ChangedFields();
		var openRx = OpcodeRxResolver.FromManifest(true);
		var openTx = OpcodeTxResolver.FromManifest(true);
		var closedRx = OpcodeRxResolver.FromManifest(false);
		var closedTx = OpcodeTxResolver.FromManifest(false);
		Check(AgentServer.Conf.EnableRxTranslation == AuthorizationArgs.RxGate
			&& AgentServer.Conf.EnableTxTranslation == AuthorizationArgs.TxGate
			&& AuthorizationArgs.RxGate && AuthorizationArgs.TxGate
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx)
			&& R187237OpcodeTable.All.Count == 735
			&& LoginPathRegister.All.Count == 28 && PermittedRegisterRows() == AuthorizationArgs.PermittedText()
			&& openRx.Count == AuthorizationArgs.ApprovedRx.Count && openTx.Count == AuthorizationArgs.ApprovedTx.Count
			&& AuthorizationArgs.ApprovedRx.All(p => closedRx.Resolve(p.Key) == p.Key)
			&& AuthorizationArgs.ApprovedTx.All(p => closedTx.Resolve(p.Key) == p.Key),
			"activation boundary: shipped gates/lists/manifest/register/resolvers are the authorized set and nothing the draft binding touched changed it [rx="
				+ AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + " tx="
				+ AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + " permitted=" + PermittedRegisterRows() + "]");
		Console.WriteLine("CANONICAL DRAFT BINDING: " + _passed + " PASS / " + _failed + " FAIL");
		return _failed == 0 ? 0 : 1;
	}
}

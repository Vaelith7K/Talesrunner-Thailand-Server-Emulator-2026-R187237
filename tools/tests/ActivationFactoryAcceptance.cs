// Task 12 Increment 9E — headless acceptance for the DORMANT gated activation factory.
// Offline only: no server, no client, no login, no packet, no database, no production activation.
// The factory is exercised with isolated test-only fixtures; Conf, the approval lists, the manifest,
// ProtocolProfile, ClientConnection and both resolvers are only READ, never written.
// Compile with tools/run_increment9e_acceptance.sh; exit 0 = all pass.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;

internal static class ActivationFactoryAcceptance
{
	private static int _failed;
	private static string _repoRoot;

	private const string AG = "AgentServer";
	private const string OUTER = "OuterGameProtocol";
	private const string OperatorId = "9E offline test operator";
	private const string AuthRef = "ticket:9e-offline-test";
	private const string Prov = "provenance:9e-offline-test";

	private static void Check(bool cond, string label)
	{
		Console.WriteLine((cond ? "PASS " : "FAIL ") + label);
		if (!cond) _failed++;
	}

	// A synthetic, clearly-labelled fixture. No register row's evidence or permission is ever changed.
	private static ProtocolMappingDescriptor Fx(ProtocolDirection dir, ushort raw, ushort logical, bool permitted,
		EvidenceClass ev = EvidenceClass.CaptureConfirmed, BodyStatus body = BodyStatus.BodyVerified,
		CollisionStatus col = CollisionStatus.None, string name = "9E test-only fixture",
		string evidenceRef = "evidence:9e-test-fixture", string ns = OUTER, string proc = AG)
	{
		return new ProtocolMappingDescriptor(proc, ns, dir, raw, logical, name, evidenceRef, ev, body, col, permitted);
	}

	private static KeyValuePair<ushort, ushort> P(ushort key, ushort value)
	{
		return new KeyValuePair<ushort, ushort>(key, value);
	}

	private static string Text(IEnumerable<KeyValuePair<ushort, ushort>> pairs)
	{
		return string.Join(",", pairs.Select(p => p.Key + "->" + p.Value));
	}

	private static ProtocolMappingDescriptor Reg(ProtocolDirection dir, string name)
	{
		return LoginPathRegister.All.First(d => d.Direction == dir && string.Equals(d.PacketName, name, StringComparison.Ordinal));
	}

	private static bool HasCode(IEnumerable<ActivationSetFinding> findings, string code)
	{
		return findings.Any(f => string.Equals(f.Code, code, StringComparison.Ordinal));
	}

	private static object[] Fields(ProtocolMappingDescriptor d)
	{
		return new object[] { d.Process, d.Namespace, d.Direction, d.RawWire, d.Logical, d.PacketName,
			d.EvidenceRef, d.Evidence, d.Body, d.Collision, d.ActivationPermission };
	}

	private static KeyValuePair<ushort, ushort> ExpectedPair(ProtocolDirection dir, ProtocolMappingDescriptor d)
	{
		return dir == ProtocolDirection.Rx ? P(d.RawWire, d.Logical) : P(d.Logical, d.RawWire);
	}

	private static object[] SetFields(ActivationCandidateSet set)
	{
		return new object[] { set.Process, set.Namespace, set.Direction, set.ScopeNamespaceId,
			set.ScopeRegistered, set.Provenance, set.Digest };
	}

	private static bool SameFinding(ActivationSetFinding a, ActivationSetFinding b)
	{
		return a.Category == b.Category && a.Code == b.Code && a.Reason == b.Reason
			&& a.Pairs.SequenceEqual(b.Pairs);
	}

	private static object[][] FindingFields(IEnumerable<ActivationSetFinding> findings)
	{
		return findings.Select(f => new object[] { f.Category, f.Code, f.Reason, Text(f.Pairs) }).ToArray();
	}

	private static bool IsReadOnly<T>(IReadOnlyList<T> values)
	{
		var collection = values as ICollection<T>;
		if (collection == null) return true;
		if (!collection.IsReadOnly) return false;
		var list = values as IList<T>;
		if (list != null && list.Count > 0)
		{
			try { list[0] = list[0]; return false; }
			catch (NotSupportedException) { }
		}
		try { collection.Add(default(T)); return false; }
		catch (NotSupportedException) { }
		try { collection.Clear(); return false; }
		catch (NotSupportedException) { }
		return true;
	}

	private static bool Only(ActivationFactoryResult r, ActivationFindingCategory category, string code)
	{
		return !r.ResolverConstructed && r.Rx == null && r.Tx == null && r.Findings.Count == 1
			&& r.Findings[0].Category == category && r.Findings[0].Code == code;
	}

	private static ActivationFactoryResult Attempt(ActivationCandidateSet set,
		IEnumerable<AdmissionDecision> ledger, OperatorActivationAuthorization auth)
	{
		// Reuse actual decisions, including an empty ledger; never manufacture admission for a proposal.
		AdmissionDecision[] decisions = (ledger ?? Enumerable.Empty<AdmissionDecision>()).ToArray();
		object[] scope = SetFields(set);
		ProtocolMappingDescriptor[] members = set.Proposed.ToArray();
		object[][] fields = members.Select(Fields).ToArray();
		KeyValuePair<ushort, ushort>[] pairs = members.Select(d => ExpectedPair(set.Direction, d)).ToArray();
		KeyValuePair<ushort, ushort>[] translations = pairs.Where(p => p.Key != p.Value).ToArray();
		ActivationFactoryResult first = ActivationFactory.Activate(set, decisions, auth);
		object[][] firstFindings = FindingFields(first.Findings);
		object[][] firstVetoFindings = FindingFields(first.Verdict.Findings);
		ActivationFactoryResult second = ActivationFactory.Activate(set, decisions, auth);
		Check(first.ResolverConstructed == second.ResolverConstructed && first.Verdict.Accepted == second.Verdict.Accepted
			&& first.PrimaryCode == second.PrimaryCode && first.Reasons.SequenceEqual(second.Reasons)
			&& firstFindings.Length == second.Findings.Count
			&& firstFindings.Select((f, i) => f.SequenceEqual(FindingFields(second.Findings)[i])).All(x => x)
			&& firstVetoFindings.Length == second.Verdict.Findings.Count
			&& firstVetoFindings.Select((f, i) => f.SequenceEqual(FindingFields(second.Verdict.Findings)[i])).All(x => x)
			&& first.Verdict.ApprovedPairs.SequenceEqual(second.Verdict.ApprovedPairs)
			&& first.Verdict.PermittedPairs.SequenceEqual(second.Verdict.PermittedPairs),
			"Attempt: repeated real factory calls retain deterministic ordered categories, codes, reasons and pairs");
		foreach (ActivationFactoryResult r in new[] { first, second })
		{
			Check(ReferenceEquals(r.Set, set) && ReferenceEquals(r.Verdict.Set, set)
				&& scope.SequenceEqual(SetFields(set)) && set.Proposed.SequenceEqual(members)
				&& fields.Select((f, i) => f.SequenceEqual(Fields(set.Proposed[i]))).All(x => x)
				&& set.ResolverPairs.SequenceEqual(pairs) && set.TranslationPairs.SequenceEqual(translations)
				&& r.Verdict.EvaluatedPairs.SequenceEqual(pairs),
				"Attempt: immutable exact Set/Verdict.Set, all descriptor fields and evaluated pair order survive");
			Check(r.Findings.Count >= r.Verdict.Findings.Count
				&& r.Verdict.Findings.Select((f, i) => SameFinding(f, r.Findings[i])).All(x => x)
				&& r.Findings.Concat(r.Verdict.Findings).All(f => !string.IsNullOrWhiteSpace(f.Code)
					&& !string.IsNullOrWhiteSpace(f.Reason)),
				"Attempt: every veto finding is an exact prefix and every finding has a code and reason");
			Check((r.ResolverConstructed && r.Findings.Count == 0 && r.Verdict.Accepted
					&& (set.Direction == ProtocolDirection.Rx
						? r.Rx != null && r.Tx == null && r.Rx.Enabled && r.Rx.Count == translations.Length
						: r.Tx != null && r.Rx == null && r.Tx.Enabled && r.Tx.Count == translations.Length)
					&& translations.All(p => (r.Rx != null ? r.Rx.Resolve(p.Key) : r.Tx.Resolve(p.Key)) == p.Value))
				|| (!r.ResolverConstructed && r.Rx == null && r.Tx == null && r.Findings.Count > 0),
				"Attempt: rejection exposes neither resolver and success exposes only the requested direction");
			Check(r.Verdict.Accepted
				? r.Verdict.ApprovedPairs.SequenceEqual(pairs) && r.Verdict.PermittedPairs.SequenceEqual(
					members.Where(d => d.ActivationPermission).Select(d => ExpectedPair(set.Direction, d)))
				: r.Verdict.ApprovedPairs.Count == 0 && r.Verdict.PermittedPairs.Count == 0,
				"Attempt: only a veto rejection empties both pair lists; later gates preserve the accepted verdict");
			Check(IsReadOnly(set.Proposed) && IsReadOnly(set.ResolverPairs) && IsReadOnly(set.TranslationPairs)
				&& IsReadOnly(r.Findings) && IsReadOnly(r.Reasons) && IsReadOnly(r.Verdict.Findings)
				&& IsReadOnly(r.Verdict.Reasons) && IsReadOnly(r.Verdict.EvaluatedPairs)
				&& IsReadOnly(r.Verdict.ApprovedPairs) && IsReadOnly(r.Verdict.PermittedPairs)
				&& r.Findings.Concat(r.Verdict.Findings).All(f => IsReadOnly(f.Pairs)),
				"Attempt: snapshot, result, verdict and finding collections reject edits");
		}
		return first;
	}

	private static ActivationCandidateSet Snapshot(ProtocolDirection dir, IEnumerable<ProtocolMappingDescriptor> members,
		string provenance = Prov, string ns = OUTER, string proc = AG)
	{
		return new ActivationCandidateSet(proc, ns, dir, members, provenance);
	}

	private static IReadOnlyList<AdmissionDecision> Ledger(ProtocolDirection dir, IEnumerable<ProtocolMappingDescriptor> members,
		string ns = OUTER, string proc = AG)
	{
		return new MappingAdmissionCatalog(proc, ns, dir, members).Validate().Decisions;
	}

	private static OperatorActivationAuthorization AuthFor(ActivationCandidateSet set)
	{
		return OperatorActivationAuthorization.ForCandidateSet(set, OperatorId, AuthRef);
	}

	// Copy every bound field except the one under test, so each negative case isolates a single code.
	private static OperatorActivationAuthorization Rebind(OperatorActivationAuthorization a,
		string process = null, string ns = null, string scopeId = null, ProtocolDirection? dir = null,
		string provenance = null, string digest = null, int? count = null)
	{
		return new OperatorActivationAuthorization(a.OperatorId, a.AuthorizationRef, process ?? a.Process,
			ns ?? a.Namespace, scopeId ?? a.ScopeNamespaceId, dir ?? a.Direction, provenance ?? a.Provenance,
			digest ?? a.CandidateSetDigest, count ?? a.MemberCount);
	}

	private static string Repo(string relative)
	{
		return Path.Combine(_repoRoot, relative.Replace('/', Path.DirectorySeparatorChar));
	}

	private static void Sweep(string label, ActivationFactoryResult result, ActivationCandidateSet set)
	{
		if (result.Rx == null && result.Tx == null)
		{
			Check(false, label + ": no resolver was constructed, so the 65536-input sweep cannot run");
			return;
		}
		var expected = new Dictionary<ushort, ushort>();
		foreach (KeyValuePair<ushort, ushort> p in set.TranslationPairs) expected[p.Key] = p.Value;
		Func<ushort, ushort> resolve = result.Rx != null ? (Func<ushort, ushort>)result.Rx.Resolve : result.Tx.Resolve;
		OpcodeRxResolver disabledRx = set.Direction == ProtocolDirection.Rx ? new OpcodeRxResolver(false, set.ResolverPairs) : null;
		OpcodeTxResolver disabledTx = set.Direction == ProtocolDirection.Tx ? new OpcodeTxResolver(false, set.ResolverPairs) : null;
		Func<ushort, ushort> disabled = disabledRx != null ? (Func<ushort, ushort>)disabledRx.Resolve : disabledTx.Resolve;
		int translated = 0;
		bool drift = false;
		bool secondDrift = false;
		bool disabledDrift = false;
		for (int v = 0; v <= ushort.MaxValue; v++)
		{
			ushort got = resolve((ushort)v);
			if (resolve(got) != got) secondDrift = true;
			if (disabled((ushort)v) != (ushort)v) disabledDrift = true;
			ushort want;
			if (expected.TryGetValue((ushort)v, out want))
			{
				if (got != want) drift = true;
				else translated++;
			}
			else if (got != (ushort)v) drift = true;
		}
		Check(!drift && translated == expected.Count,
			label + ": across all 65536 inputs the constructed resolver translates exactly the proposal's own "
			+ expected.Count + " non-identity pair(s) and nothing else");
		Check(!secondDrift, label + ": second resolution is unchanged for EVERY one of the 65536 inputs");
		Check(!disabledDrift && (disabledRx != null ? !disabledRx.Enabled && disabledRx.Count == expected.Count
			: !disabledTx.Enabled && disabledTx.Count == expected.Count),
			label + ": disabled real resolver retains its map but passes through all 65536 inputs");
	}

	private static void LiteralSweep(string label, ActivationFactoryResult r, ProtocolDirection dir,
		KeyValuePair<ushort, ushort>[] expected)
	{
		Check(r.Set.Direction == dir && r.Set.ResolverPairs.SequenceEqual(expected)
			&& r.Set.TranslationPairs.SequenceEqual(expected) && r.Verdict.Accepted
			&& r.Verdict.EvaluatedPairs.SequenceEqual(expected) && r.Verdict.ApprovedPairs.SequenceEqual(expected)
			&& r.Verdict.PermittedPairs.SequenceEqual(expected)
			&& r.ResolverConstructed && (dir == ProtocolDirection.Rx
				? r.Rx != null && r.Tx == null && r.Rx.Enabled && r.Rx.Count == expected.Length
				: r.Tx != null && r.Rx == null && r.Tx.Enabled && r.Tx.Count == expected.Length),
			label + ": independent literal pairs match every complete projection and the enabled direction/map count");
		if (dir == ProtocolDirection.Rx ? r.Rx == null : r.Tx == null)
		{
			Check(false, label + ": missing resolver fails the independent literal sweep");
			return;
		}
		Func<ushort, ushort> resolve = dir == ProtocolDirection.Rx ? (Func<ushort, ushort>)r.Rx.Resolve : r.Tx.Resolve;
		Dictionary<ushort, ushort> map = expected.ToDictionary(p => p.Key, p => p.Value);
		bool exact = true;
		for (int v = 0; v <= ushort.MaxValue; v++)
		{
			ushort want;
			if (!map.TryGetValue((ushort)v, out want)) want = (ushort)v;
			if (resolve((ushort)v) != want) exact = false;
		}
		Check(exact, label + ": all 65536 inputs match the literal oracle independent of the candidate set");
	}

	// ----------------------------------------------------------------------
	// A. Veto enforcement
	// ----------------------------------------------------------------------
	private static void SectionA()
	{
		// The ADR-12-1 chain, with otherwise-admitted evidence and full permission, so the ONLY thing
		// that can reject it is the whole-set veto.
		ProtocolMappingDescriptor up = Fx(ProtocolDirection.Tx, 71, 1555, true, name: "9E chain upstream");
		ProtocolMappingDescriptor down = Fx(ProtocolDirection.Tx, 914, 71, true, name: "9E chain downstream");
		ActivationCandidateSet set = Snapshot(ProtocolDirection.Tx, new[] { up, down });
		IReadOnlyList<AdmissionDecision> ledger = Ledger(ProtocolDirection.Tx, set.Proposed);
		ActivationFactoryResult r = Attempt(set, ledger, AuthFor(set));

		Check(!r.Verdict.Accepted && r.Verdict.HasCategory(ActivationFindingCategory.ChainRisk),
			"A: {1555->71, 71->914} is rejected as ONE whole set by the mandatory veto");
		Check(!r.ResolverConstructed && r.Rx == null && r.Tx == null,
			"A: no resolver is constructed on rejection, and neither resolver field is reachable");
		Check(r.Verdict.ApprovedPairs.Count == 0 && r.Verdict.PermittedPairs.Count == 0,
			"A: no safe subset is returned - the individually admitted downstream pair is not handed back");
		Check(r.OfCategory(ActivationFindingCategory.ChainRisk).Count == 1
			&& r.Verdict.OfCategory(ActivationFindingCategory.ChainRisk).Count == 1
			&& r.OfCategory(ActivationFindingCategory.ChainRisk)[0].ToString() == r.Verdict.OfCategory(ActivationFindingCategory.ChainRisk)[0].ToString(),
			"A: the veto's chain finding is preserved verbatim in the factory result");
		ActivationSetFinding chainFinding = r.OfCategory(ActivationFindingCategory.ChainRisk).FirstOrDefault();
		Check(chainFinding != null && chainFinding.Pairs.Count == 2 && Text(chainFinding.Pairs) == "1555->71,71->914",
			"A: both involved pairs are named, not just the upstream half");
		Check(ReferenceEquals(r.Set, set) && Text(r.Verdict.EvaluatedPairs) == "1555->71,71->914",
			"A: the exact input set identity is preserved in the rejection result");
		Check(!r.HasCategory(ActivationFindingCategory.Permission) && !r.HasCategory(ActivationFindingCategory.Authorization),
			"A: permission and authorization were both satisfied, so the rejection is provably the veto's");
		Check(r.Verdict.OfCategory(ActivationFindingCategory.Evidence).Count == 0,
			"A: both members are evidence-admitted fixtures, so no evidence finding masks the chain");

		// The real register rows carry the same chain plus their own real evidence findings.
		ProtocolMappingDescriptor regUp = Reg(ProtocolDirection.Tx, "eServer_GET_AVATAR_ACK");
		ProtocolMappingDescriptor regDown = Reg(ProtocolDirection.Tx, "eServer_Divination_CHECK_FREE_ASK");
		ActivationCandidateSet regSet = Snapshot(ProtocolDirection.Tx, new[] { regUp, regDown });
		ActivationFactoryResult reg = Attempt(regSet,
			new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Tx, LoginPathRegister.All).Validate().Decisions, AuthFor(regSet));
		Check(!reg.ResolverConstructed && reg.HasCategory(ActivationFindingCategory.ChainRisk)
			&& reg.OfCategory(ActivationFindingCategory.Evidence).Count == 2,
			"A: chain findings AND both member evidence findings are preserved together, never merged");
		Check(reg.OfCategory(ActivationFindingCategory.Evidence).Select(f => f.Reason).OrderBy(x => x).SequenceEqual(
				new[] { "body not verified", "name match alone is insufficient" }.OrderBy(x => x)),
			"A: the member reasons are the register's own, quoted verbatim");

		string message;
		bool threw = TryConstructTx(set.ResolverPairs, out message);
		Check(threw && message.IndexOf("chain", StringComparison.Ordinal) >= 0,
			"A: the unmodified OpcodeTxResolver constructor still throws for the same pairs");
	}

	private static bool TryConstructTx(IEnumerable<KeyValuePair<ushort, ushort>> pairs, out string message)
	{
		message = string.Empty;
		try
		{
			new OpcodeTxResolver(true, pairs);
			return false;
		}
		catch (ArgumentException ex)
		{
			message = ex.Message;
			return true;
		}
	}

	// ----------------------------------------------------------------------
	// B. Evidence enforcement (9E fail-closed ledger-membership policy)
	// ----------------------------------------------------------------------
	private static void SectionB()
	{
		// A real catalog descriptor, judged by the real catalog over the real register.
		ProtocolMappingDescriptor real = Reg(ProtocolDirection.Rx, "eServer_GET_AVATAR_REQ");
		ActivationCandidateSet realSet = Snapshot(ProtocolDirection.Rx, new[] { real });
		IReadOnlyList<AdmissionDecision> registerLedger =
			new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, LoginPathRegister.All).Validate().Decisions;
		ActivationSetVerdict realVerdict = ActivationSetVeto.Evaluate(realSet, registerLedger);
		Check(realVerdict.Accepted && realVerdict.OfCategory(ActivationFindingCategory.Evidence).Count == 0,
			"B: an exact catalog descriptor (register RX 1800->1203) is accepted for evidence evaluation");
		Check(registerLedger.First(d => ReferenceEquals(d.Descriptor, real)).EvidenceStatus == AdmissionStatus.Admitted,
			"B: the ledger really does admit that descriptor on its own evidence");

		// Ledger-less member: registered namespace, in-domain numbers, matching packet name - still rejected.
		ProtocolMappingDescriptor absent = Fx(ProtocolDirection.Rx, 1800, 1203, true, name: real.PacketName);
		ActivationCandidateSet absentSet = Snapshot(ProtocolDirection.Rx, new[] { absent });
		ActivationFactoryResult noLedger = Attempt(absentSet, registerLedger, AuthFor(absentSet));
		Check(!noLedger.ResolverConstructed && noLedger.OfCategory(ActivationFindingCategory.Evidence).Count == 1
			&& HasCode(noLedger.Findings, ActivationSetVeto.MemberNotAdmitted),
			"B: a member with no exact ledger decision is rejected as Evidence, not admitted on its numbers");
		Check(ProtocolNamespaceRegistry.IsRegistered(absent.Namespace)
			&& ProtocolDomainValidator.InDomain(ProtocolNamespaceRegistry.Outer, ProtocolDirection.Rx, absent.RawWire, absent.Logical),
			"B: that member IS registered and in-domain, so neither is a substitute for evidence admission");
		Check(noLedger.Set.Proposed.Count == 1 && Text(noLedger.Verdict.EvaluatedPairs) == "1800->1203"
			&& registerLedger.Count == LoginPathRegister.All.Count,
			"B: the exact member is preserved in the evaluated result and the ledger still holds exactly the register's 28 rows - no descriptor was created");

		// Same number AND same packet name, different evidence reference: still a different member.
		ProtocolMappingDescriptor renamed = Fx(ProtocolDirection.Rx, 1800, 1203, true,
			name: real.PacketName, evidenceRef: "evidence:9e-different-reference");
		ActivationCandidateSet renamedSet = Snapshot(ProtocolDirection.Rx, new[] { renamed });
		ActivationFactoryResult inferred = Attempt(renamedSet,
			Ledger(ProtocolDirection.Rx, new[] { Fx(ProtocolDirection.Rx, 1800, 1203, true, name: real.PacketName) }), AuthFor(renamedSet));
		Check(!inferred.ResolverConstructed && HasCode(inferred.Findings, ActivationSetVeto.MemberNotAdmitted),
			"B: evidence is never inferred from a matching opcode number or packet name");

		// An alias of the same registered namespace is the same scope but NOT the same ledger member.
		ProtocolMappingDescriptor alias = Fx(ProtocolDirection.Rx, 1800, 1203, true, ns: "Opcodes");
		ActivationCandidateSet aliasSet = Snapshot(ProtocolDirection.Rx, new[] { alias });
		ActivationFactoryResult aliasResult = Attempt(aliasSet,
			Ledger(ProtocolDirection.Rx, new[] { Fx(ProtocolDirection.Rx, 1800, 1203, true) }), AuthFor(aliasSet));
		Check(ProtocolNamespaceRegistry.SameScope("Opcodes", OUTER) && aliasSet.IsInScope(alias)
			&& !aliasResult.ResolverConstructed && HasCode(aliasResult.Findings, ActivationSetVeto.MemberNotAdmitted),
			"B: scope identity alone does not admit a member spelled with a different namespace alias");

		// Evidence classes, one at a time, each keeping its own reason.
		string[] reasons = { "no evidence", "conflict: unresolved routing/semantics", "name match alone is insufficient", "body not verified" };
		ProtocolMappingDescriptor[] weak =
		{
			Fx(ProtocolDirection.Rx, 1800, 1203, true, ev: EvidenceClass.Unknown),
			Fx(ProtocolDirection.Rx, 1800, 1203, true, ev: EvidenceClass.Conflict),
			Fx(ProtocolDirection.Rx, 1800, 1203, true, ev: EvidenceClass.NameMatched),
			Fx(ProtocolDirection.Rx, 1800, 1203, true, body: BodyStatus.Partial),
		};
		for (int i = 0; i < weak.Length; i++)
		{
			ActivationCandidateSet s = Snapshot(ProtocolDirection.Rx, new[] { weak[i] });
			ActivationFactoryResult w = Attempt(s, Ledger(ProtocolDirection.Rx, s.Proposed), AuthFor(s));
			Check(!w.ResolverConstructed && w.OfCategory(ActivationFindingCategory.Evidence).Count == 1
				&& w.OfCategory(ActivationFindingCategory.Evidence)[0].Reason == reasons[i]
				&& !w.HasCategory(ActivationFindingCategory.Domain) && !w.HasCategory(ActivationFindingCategory.ChainRisk),
				"B: " + weak[i].Evidence + "/" + weak[i].Body + " is rejected with its own evidence reason \"" + reasons[i] + "\"");
		}

		// Domain stays Domain.
		ActivationCandidateSet domainSet = Snapshot(ProtocolDirection.Rx, new[] { Fx(ProtocolDirection.Rx, 9000, 200, true) });
		ActivationFactoryResult domain = Attempt(domainSet, Ledger(ProtocolDirection.Rx, domainSet.Proposed), AuthFor(domainSet));
		Check(!domain.ResolverConstructed && domain.HasCategory(ActivationFindingCategory.Domain)
			&& !domain.HasCategory(ActivationFindingCategory.Evidence)
			&& domain.OfCategory(ActivationFindingCategory.Domain)[0].Code.StartsWith("out-of-domain:", StringComparison.Ordinal),
			"B: a domain failure remains a Domain finding with the DG-04 code, not an Evidence finding");

		// Namespace stays Namespace.
		ProtocolMappingDescriptor unknownNs = Fx(ProtocolDirection.Rx, 1800, 1203, true, ns: "NoSuchNamespace9E");
		ActivationCandidateSet unknownSet = Snapshot(ProtocolDirection.Rx, new[] { unknownNs }, ns: "NoSuchNamespace9E");
		ActivationFactoryResult unknown = Attempt(unknownSet,
			Ledger(ProtocolDirection.Rx, unknownSet.Proposed, ns: "NoSuchNamespace9E"), AuthFor(unknownSet));
		Check(!unknown.ResolverConstructed && unknown.HasCategory(ActivationFindingCategory.Namespace)
			&& !unknown.HasCategory(ActivationFindingCategory.Domain) && !unknown.HasCategory(ActivationFindingCategory.Evidence)
			&& unknown.OfCategory(ActivationFindingCategory.Namespace).All(f => f.Code == ProtocolDomainValidator.NamespaceNotRegistered),
			"B: an unregistered scope remains a Namespace finding and is never rewritten as evidence or domain");

		// A foreign member is a scope-integrity finding, not an evidence one.
		ProtocolMappingDescriptor foreign = Fx(ProtocolDirection.Rx, 2014, 2014, true, ns: "RoomOpcodes", proc: "RoomServer");
		ActivationCandidateSet foreignSet = Snapshot(ProtocolDirection.Rx, new[] { Fx(ProtocolDirection.Rx, 1800, 1203, true), foreign });
		ActivationFactoryResult foreignResult = Attempt(foreignSet,
			Ledger(ProtocolDirection.Rx, foreignSet.Proposed), AuthFor(foreignSet));
		Check(!foreignResult.ResolverConstructed && HasCode(foreignResult.Findings, ActivationSetVeto.OutOfScope)
			&& foreignResult.OfCategory(ActivationFindingCategory.SetIntegrity).Count == 1,
			"B: a RoomServer member in an Agent proposal is out-of-scope, and the rest of the set is not activated");

		// Null and empty ledgers are the same fail-closed case.
		ActivationCandidateSet okSet = Snapshot(ProtocolDirection.Rx, new[] { Fx(ProtocolDirection.Rx, 1800, 1203, true) });
		ActivationFactoryResult nullLedger = Attempt(okSet, null, AuthFor(okSet));
		ActivationFactoryResult emptyLedger = Attempt(okSet, new AdmissionDecision[0], AuthFor(okSet));
		Check(!nullLedger.ResolverConstructed && !emptyLedger.ResolverConstructed
			&& nullLedger.Reasons.SequenceEqual(emptyLedger.Reasons)
			&& HasCode(nullLedger.Findings, ActivationSetVeto.MemberNotAdmitted),
			"B: a null or empty ledger fails closed identically - no member has an admission decision");
	}

	// ----------------------------------------------------------------------
	// C. Activation permission
	// ----------------------------------------------------------------------
	private static void SectionC()
	{
		// Increment 24 lifted exactly six register rows out of the all-unpermitted state. To keep the
		// "veto-accepted yet unpermitted" demonstration truthful for an armed tree, this case uses a real
		// RX row that is evidence-admitted but that the owner EXCLUDED by name (LOG_OUT_REQ 780->1764):
		// IsOwnerApproved is false for it, so the permission gate still rejects it.
		ProtocolMappingDescriptor real = Reg(ProtocolDirection.Rx, "eServer_LOG_OUT_REQ");
		Check(AuthorizationArgs.ContainsKey(AuthorizationArgs.ExcludedRx, real.RawWire),
			"C: the row this permission case uses is one the owner excluded by name (RX " + real.RawWire + "->" + real.Logical + ")");
		ActivationCandidateSet set = Snapshot(ProtocolDirection.Rx, new[] { real });
		ActivationFactoryResult r = Attempt(set,
			new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, LoginPathRegister.All).Validate().Decisions, AuthFor(set));
		Check(r.Verdict.Accepted && !r.ResolverConstructed && r.HasCategory(ActivationFindingCategory.Permission)
			&& HasCode(r.Findings, ActivationFactory.PermissionRequired),
			"C: a veto-ACCEPTED real register row the owner excluded (RX 780->1764) is still rejected because its ActivationPermission is false - permission tracks the authorization, not the veto");
		Check(!r.HasCategory(ActivationFindingCategory.Evidence) && !r.HasCategory(ActivationFindingCategory.Authorization)
			&& r.OfCategory(ActivationFindingCategory.Permission).Count == 1,
			"C: permission is its own category - evidence and authorization both passed and are not blamed");
		Check(r.Verdict.ApprovedPairs.Count == 1 && r.Verdict.PermittedPairs.Count == 0 && r.Rx == null,
			"C: an accepted verdict yields approved pairs but NO resolver and NO permitted pair");

		ActivationCandidateSet mixed = Snapshot(ProtocolDirection.Rx, new[]
		{
			Fx(ProtocolDirection.Rx, 1800, 1203, true, name: "9E permitted"),
			Fx(ProtocolDirection.Rx, 858, 653, false, name: "9E unpermitted"),
		});
		ActivationFactoryResult m = Attempt(mixed, Ledger(ProtocolDirection.Rx, mixed.Proposed), AuthFor(mixed));
		Check(m.Verdict.Accepted && !m.ResolverConstructed && m.OfCategory(ActivationFindingCategory.Permission).Count == 1
			&& Text(m.OfCategory(ActivationFindingCategory.Permission)[0].Pairs) == "858->653",
			"C: a mixed-permission set is rejected as a whole and only the unpermitted member is named");
		Check(m.Rx == null && m.Tx == null && m.Verdict.ApprovedPairs.Count == 2,
			"C: the permitted member does not inherit its permission to the other, and no partial resolver is returned");

		// The armed claim replaces "all 28 unpermitted": permission is carried by EXACTLY the
		// owner-authorized rows (read from the flags, never copied) and by no other row. The population
		// itself is the 28 the register held when this suite was written plus the rows the authority
		// names as authorized additions - each of which is, by that same authority, a row the owner
		// permitted. A descriptor armed without being authorized therefore fails on both halves at once.
		List<string> granted = LoginPathRegister.All.Where(d => d.ActivationPermission)
			.Select(d => d.Direction + ":" + d.RawWire + ":" + d.Logical).OrderBy(x => x, StringComparer.Ordinal).ToList();
		List<string> authorized = AuthorizationArgs.Permitted.OrderBy(x => x, StringComparer.Ordinal).ToList();
		Check(LoginPathRegister.All.Count == 28 + AuthorizationArgs.AdditionsRx.Count + AuthorizationArgs.AdditionsTx.Count
			&& granted.Count == AuthorizationArgs.Permitted.Count
			&& string.Join(" ", granted.ToArray()) == string.Join(" ", authorized.ToArray()),
			"C: exactly the " + AuthorizationArgs.Permitted.Count + " owner-authorized register rows carry ActivationPermission [" + string.Join(" ", granted.ToArray())
			+ "] and the other " + (LoginPathRegister.All.Count - granted.Count) + " do not - none was flipped to make a test pass");
	}

	// ----------------------------------------------------------------------
	// D. Operator authorization
	// ----------------------------------------------------------------------
	private static void SectionD()
	{
		ProtocolMappingDescriptor member = Fx(ProtocolDirection.Rx, 1800, 1203, true);
		ActivationCandidateSet set = Snapshot(ProtocolDirection.Rx, new[] { member });
		IReadOnlyList<AdmissionDecision> ledger = Ledger(ProtocolDirection.Rx, set.Proposed);
		OperatorActivationAuthorization auth = AuthFor(set);

		ActivationFactoryResult missing = Attempt(set, ledger, null);
		Check(missing.Verdict.Accepted && !missing.ResolverConstructed
			&& HasCode(missing.Findings, ActivationFactory.AuthorizationRequired)
			&& missing.OfCategory(ActivationFindingCategory.Authorization).Count == 1
			&& missing.OfCategory(ActivationFindingCategory.Authorization)[0].Reason.Length > 0
			&& Only(missing, ActivationFindingCategory.Authorization, ActivationFactory.AuthorizationRequired),
			"D: a missing authorization is rejected with a stated reason, even though the veto accepted and every member is permitted");

		ActivationFactoryResult wrongProcess = Attempt(set, ledger, Rebind(auth, process: "RoomServer"));
		Check(!wrongProcess.ResolverConstructed && HasCode(wrongProcess.Findings, OperatorActivationAuthorization.ProcessMismatch)
			&& wrongProcess.OfCategory(ActivationFindingCategory.Authorization).Count == 1 && wrongProcess.Verdict.Accepted
			&& Only(wrongProcess, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.ProcessMismatch),
			"D: wrong process is rejected, and only the process binding is reported");

		string rmId = ProtocolNamespaceRegistry.ResolveOrThrow("RMProtocol").Id;
		ActivationFactoryResult wrongScope = Attempt(set, ledger, Rebind(auth, ns: "RMProtocol", scopeId: rmId));
		Check(!wrongScope.ResolverConstructed && HasCode(wrongScope.Findings, OperatorActivationAuthorization.NamespaceMismatch)
			&& HasCode(wrongScope.Findings, OperatorActivationAuthorization.ScopeIdentityMismatch)
			&& !HasCode(wrongScope.Findings, OperatorActivationAuthorization.FingerprintMismatch)
			&& wrongScope.Findings.Count == 2 && wrongScope.OfCategory(ActivationFindingCategory.Authorization).Count == 2,
			"D: wrong scope is rejected on the scope binding alone, independently of the fingerprint");

		OperatorActivationAuthorization aliasAuth = Rebind(auth, ns: "Opcodes");
		ActivationFactoryResult wrongNamespace = Attempt(set, ledger, aliasAuth);
		Check(aliasAuth.ScopeNamespaceId == auth.ScopeNamespaceId && aliasAuth.CandidateSetDigest == auth.CandidateSetDigest
			&& ProtocolNamespaceRegistry.SameScope(aliasAuth.Namespace, set.Namespace) && wrongNamespace.Verdict.Accepted
			&& Only(wrongNamespace, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.NamespaceMismatch),
			"D: namespace spelling alone rejects an alias authorization with the same registry identity and digest");

		OperatorActivationAuthorization scopeAuth = Rebind(auth, scopeId: rmId);
		ActivationFactoryResult wrongScopeId = Attempt(set, ledger, scopeAuth);
		Check(scopeAuth.Namespace == auth.Namespace && scopeAuth.CandidateSetDigest == auth.CandidateSetDigest
			&& wrongScopeId.Verdict.Accepted
			&& Only(wrongScopeId, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.ScopeIdentityMismatch),
			"D: registry scope identity alone rejects while namespace spelling and digest remain unchanged");

		ActivationFactoryResult wrongDirection = Attempt(set, ledger, Rebind(auth, dir: ProtocolDirection.Tx));
		Check(!wrongDirection.ResolverConstructed && HasCode(wrongDirection.Findings, OperatorActivationAuthorization.DirectionMismatch)
			&& wrongDirection.OfCategory(ActivationFindingCategory.Authorization).Count == 1 && wrongDirection.Verdict.Accepted
			&& Only(wrongDirection, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.DirectionMismatch),
			"D: a TX authorization cannot activate an RX proposal");

		ActivationCandidateSet txSet = Snapshot(ProtocolDirection.Tx, new[] { Fx(ProtocolDirection.Tx, 377, 815, true) });
		ActivationFactoryResult reverseDirection = Attempt(txSet, Ledger(ProtocolDirection.Tx, txSet.Proposed),
			Rebind(AuthFor(txSet), dir: ProtocolDirection.Rx));
		Check(reverseDirection.Verdict.Accepted
			&& Only(reverseDirection, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.DirectionMismatch),
			"D: an RX authorization cannot activate a TX proposal; direction is the only mismatch");

		ActivationFactoryResult wrongProvenance = Attempt(set, ledger, Rebind(auth, provenance: "provenance:somebody-else"));
		Check(!wrongProvenance.ResolverConstructed && HasCode(wrongProvenance.Findings, OperatorActivationAuthorization.ProvenanceMismatch)
			&& wrongProvenance.OfCategory(ActivationFindingCategory.Authorization).Count == 1 && wrongProvenance.Verdict.Accepted
			&& Only(wrongProvenance, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.ProvenanceMismatch),
			"D: wrong provenance is rejected even with an identical fingerprint field");

		ActivationFactoryResult wrongDigest = Attempt(set, ledger, Rebind(auth, digest: new string('0', 64)));
		Check(!wrongDigest.ResolverConstructed && HasCode(wrongDigest.Findings, OperatorActivationAuthorization.FingerprintMismatch)
			&& wrongDigest.OfCategory(ActivationFindingCategory.Authorization).Count == 1 && wrongDigest.Verdict.Accepted
			&& Only(wrongDigest, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.FingerprintMismatch),
			"D: a wrong fingerprint is rejected on the fingerprint binding alone");

		ActivationFactoryResult wrongCount = Attempt(set, ledger, Rebind(auth, count: 5));
		Check(!wrongCount.ResolverConstructed && HasCode(wrongCount.Findings, OperatorActivationAuthorization.MemberCountMismatch)
			&& wrongCount.Verdict.Accepted
			&& Only(wrongCount, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.MemberCountMismatch),
			"D: a member-count mismatch is rejected");

		// Stale: authorized for one member, the proposal later grew.
		ActivationCandidateSet grown = Snapshot(ProtocolDirection.Rx, new[] { member, Fx(ProtocolDirection.Rx, 858, 653, true) });
		ActivationFactoryResult stale = Attempt(grown, Ledger(ProtocolDirection.Rx, grown.Proposed), auth);
		Check(!stale.ResolverConstructed && HasCode(stale.Findings, OperatorActivationAuthorization.FingerprintMismatch)
			&& HasCode(stale.Findings, OperatorActivationAuthorization.MemberCountMismatch),
			"D: an authorization for an earlier snapshot is rejected after the proposal changes");

		// Reuse for a different set with the SAME scope, direction, provenance and member count.
		ActivationCandidateSet other = Snapshot(ProtocolDirection.Rx, new[] { Fx(ProtocolDirection.Rx, 858, 653, true) });
		ActivationFactoryResult reused = Attempt(other, Ledger(ProtocolDirection.Rx, other.Proposed), auth);
		Check(!reused.ResolverConstructed && reused.OfCategory(ActivationFindingCategory.Authorization).Count == 1
			&& HasCode(reused.Findings, OperatorActivationAuthorization.FingerprintMismatch),
			"D: an authorization cannot be reused for a different candidate set - only the fingerprint differs");

		ActivationCandidateSet reordered = Snapshot(ProtocolDirection.Rx, new[] { Fx(ProtocolDirection.Rx, 858, 653, true), member });
		ActivationCandidateSet original = Snapshot(ProtocolDirection.Rx, new[] { member, Fx(ProtocolDirection.Rx, 858, 653, true) });
		ActivationFactoryResult order = Attempt(reordered, Ledger(ProtocolDirection.Rx, reordered.Proposed), AuthFor(original));
		Check(!order.ResolverConstructed && HasCode(order.Findings, OperatorActivationAuthorization.FingerprintMismatch)
			&& order.OfCategory(ActivationFindingCategory.Authorization).Count == 1,
			"D: reordering the proposal invalidates the authorization (order is part of the fingerprint)");

		ActivationCandidateSet altered = Snapshot(ProtocolDirection.Rx, new[] { Fx(ProtocolDirection.Rx, 1800, 1203, true, evidenceRef: "evidence:9e-altered") });
		ActivationFactoryResult alteredResult = Attempt(altered, ledger, auth);
		Check(!alteredResult.ResolverConstructed && HasCode(alteredResult.Findings, OperatorActivationAuthorization.FingerprintMismatch)
			&& HasCode(alteredResult.Findings, ActivationSetVeto.MemberNotAdmitted)
			&& alteredResult.HasCategory(ActivationFindingCategory.Authorization) && alteredResult.HasCategory(ActivationFindingCategory.Evidence),
			"D: an altered member is reported as BOTH an authorization and an evidence failure, categories kept apart");

		// Value binding, not reference binding.
		ActivationCandidateSet twin = Snapshot(ProtocolDirection.Rx, new[] { Fx(ProtocolDirection.Rx, 1800, 1203, true) });
		Check(!ReferenceEquals(set, twin) && set.Digest == twin.Digest,
			"D: two independently built identical proposals share one fingerprint");
		ActivationFactoryResult byValue = Attempt(set, ledger, AuthFor(twin));
		Check(byValue.ResolverConstructed && byValue.Rx != null,
			"D: authorization binds by value, so an independently created authorization for an identical snapshot is accepted");

		// The factory cannot generate, expose or bypass authorization.
		MethodInfo[] methods = typeof(ActivationFactory).GetMethods(BindingFlags.Public | BindingFlags.Static | BindingFlags.Instance | BindingFlags.DeclaredOnly);
		Check(methods.Length == 1 && methods[0].Name == "Activate" && methods[0].GetParameters().Length == 3,
			"D: the factory exposes exactly one public method, Activate(set, ledger, authorization) - no side door");
		Check(methods.All(m => m.ReturnType != typeof(OperatorActivationAuthorization))
			&& methods[0].GetParameters().All(p => p.ParameterType != typeof(bool)),
			"D: no factory method returns an authorization and no parameter is an ambiguous boolean");
		Check(typeof(ActivationFactory).GetConstructors().Length == 0,
			"D: the factory is static and cannot be instantiated into a bypass");

		PropertyInfo[] props = typeof(OperatorActivationAuthorization).GetProperties();
		Check(props.Length == 9 && props.All(p => p.GetSetMethod() == null),
			"D: all nine authorization properties are read-only");
		Check(props.All(p => p.PropertyType == typeof(string) || p.PropertyType == typeof(int) || p.PropertyType.IsEnum),
			"D: authorization identity is scalar (fingerprint + scope), never a mutable collection");

		Check(Throws(() => Rebind(auth, digest: "abc")) && Throws(() => Rebind(auth, digest: new string('A', 64)))
			&& Throws(() => Rebind(auth, digest: new string('0', 63))),
			"D: a malformed fingerprint is refused at construction (length, case and hex are all checked)");
		Check(Throws(() => new OperatorActivationAuthorization(" ", AuthRef, AG, OUTER, ProtocolNamespaceRegistry.OuterId, ProtocolDirection.Rx, Prov, set.Digest, 1))
			&& Throws(() => new OperatorActivationAuthorization(OperatorId, " ", AG, OUTER, ProtocolNamespaceRegistry.OuterId, ProtocolDirection.Rx, Prov, set.Digest, 1))
			&& Throws(() => new OperatorActivationAuthorization(OperatorId, AuthRef, AG, OUTER, ProtocolNamespaceRegistry.OuterId, ProtocolDirection.Rx, Prov, set.Digest, 0)),
			"D: an authorization must name an operator, an auditable reference and a non-empty proposal");
	}

	private static bool Throws(Action action)
	{
		try
		{
			action();
			return false;
		}
		catch (ArgumentException)
		{
			return true;
		}
	}

	// ----------------------------------------------------------------------
	// E. Exact resolver construction
	// ----------------------------------------------------------------------
	private static void SectionE()
	{
		ActivationCandidateSet rxSet = Snapshot(ProtocolDirection.Rx, new[]
		{
			Fx(ProtocolDirection.Rx, 1800, 1203, true, name: "9E RX fixture A"),
			Fx(ProtocolDirection.Rx, 858, 653, true, name: "9E RX fixture B", col: CollisionStatus.WireCrossing),
		});
		ActivationFactoryResult rx = Attempt(rxSet, Ledger(ProtocolDirection.Rx, rxSet.Proposed), AuthFor(rxSet));
		Check(rx.ResolverConstructed && rx.Rx != null && rx.Tx == null && rx.Findings.Count == 0 && rx.PrimaryCode == string.Empty,
			"E: a fully valid RX proposal constructs an RX resolver only, with no findings");
		Check(rx.Rx != null && rx.Rx.Enabled && rx.Rx.Count == rxSet.TranslationPairs.Count
			&& rx.Verdict.ApprovedPairs.SequenceEqual(rxSet.ResolverPairs),
			"E: the resolver was built from exactly Verdict.ApprovedPairs, which is the proposal's own pair list");
		Sweep("E/RX", rx, rxSet);
		KeyValuePair<ushort, ushort>[] expectedRx = { P(1800, 1203), P(858, 653) };
		LiteralSweep("E/RX literal", rx, ProtocolDirection.Rx, expectedRx);
		Check(rx.Rx != null && rx.Rx.Resolve(1761) == 1761 && rx.Rx.Resolve(71) == 71 && rx.Rx.Resolve(914) == 914,
			"E: no unrelated manifest mapping is included (1761, 71 and 914 all pass through unchanged)");
		Check(rx.Rx != null && rxSet.TranslationPairs.All(p => rx.Rx.Resolve(rx.Rx.Resolve(p.Key)) == rx.Rx.Resolve(p.Key)),
			"E: translate-once semantics unchanged - an output is never re-resolved");

		ActivationCandidateSet txSet = Snapshot(ProtocolDirection.Tx, new[]
		{
			Fx(ProtocolDirection.Tx, 377, 815, true, name: "9E TX fixture A"),
			Fx(ProtocolDirection.Tx, 914, 71, true, name: "9E TX fixture B"),
		});
		ActivationFactoryResult tx = Attempt(txSet, Ledger(ProtocolDirection.Tx, txSet.Proposed), AuthFor(txSet));
		Check(tx.ResolverConstructed && tx.Tx != null && tx.Rx == null && tx.Findings.Count == 0,
			"E: a fully valid TX proposal constructs a TX resolver only");
		Check(tx.Tx != null && tx.Tx.Count == txSet.TranslationPairs.Count && Text(txSet.TranslationPairs) == "815->377,71->914",
			"E: the TX projection is logical->wire, taken from the canonical 9D projection");
		Sweep("E/TX", tx, txSet);
		KeyValuePair<ushort, ushort>[] expectedTx = { P(815, 377), P(71, 914) };
		LiteralSweep("E/TX literal", tx, ProtocolDirection.Tx, expectedTx);
		Check(tx.Tx != null && txSet.TranslationPairs.All(p => tx.Tx.Resolve(tx.Tx.Resolve(p.Key)) == tx.Tx.Resolve(p.Key)),
			"E: TX translate-once semantics unchanged");

		// Identity pairs stay represented in the proposal and never become translations. The catalog
		// classifies an identity row as Candidate ("identity: no translation needed"), so a proposal
		// containing one is not evidence-admitted and the factory constructs nothing for it.
		ProtocolMappingDescriptor identity = Fx(ProtocolDirection.Rx, 1203, 1203, true, name: "9E identity fixture");
		ActivationCandidateSet idSet = Snapshot(ProtocolDirection.Rx, new[] { identity, Fx(ProtocolDirection.Rx, 1800, 1203, true) });
		ActivationFactoryResult idResult = Attempt(idSet, Ledger(ProtocolDirection.Rx, idSet.Proposed), AuthFor(idSet));
		Check(idSet.Proposed.Count == 2 && idSet.ResolverPairs.Count == 2 && idSet.TranslationPairs.Count == 1
			&& idSet.ResolverPairs.Contains(P(1203, 1203)) && !idSet.TranslationPairs.Contains(P(1203, 1203)),
			"E: the identity pair stays in Proposed and ResolverPairs and is absent from TranslationPairs");
		Check(!idResult.ResolverConstructed && idResult.Rx == null
			&& idResult.Verdict.EvaluatedPairs.Count == 2 && idResult.HasCategory(ActivationFindingCategory.Evidence),
			"E: an identity member is not silently dropped to make the set pass - the whole proposal is rejected");
		OpcodeRxResolver identityProbe = new OpcodeRxResolver(true, idSet.ResolverPairs);
		Check(identityProbe.Count == 1 && identityProbe.Resolve(1203) == 1203 && identityProbe.Resolve(1800) == 1203,
			"E: fed the proposal's own pairs, the unmodified constructor holds 1 translation and never translates the identity pair");

		// A repeated pair is never silently collapsed.
		ProtocolMappingDescriptor once = Fx(ProtocolDirection.Rx, 1800, 1203, true);
		ActivationCandidateSet dupSet = Snapshot(ProtocolDirection.Rx, new[] { once, once });
		ActivationFactoryResult dup = Attempt(dupSet, Ledger(ProtocolDirection.Rx, new[] { once }), AuthFor(dupSet));
		Check(!dup.ResolverConstructed && dup.Rx == null && HasCode(dup.Findings, ActivationSetVeto.DuplicatePair)
			&& dup.Set.Proposed.Count == 2 && dup.Verdict.EvaluatedPairs.Count == 2
			&& dup.OfCategory(ActivationFindingCategory.SetIntegrity)[0].Reason.Contains("2 times"),
			"E: a duplicated proposal keeps both copies and is rejected instead of being deduplicated");

		ConstructorInfo[] ctors = typeof(ActivationFactoryResult).GetConstructors(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance);
		Check(ctors.Length > 0 && ctors.All(c => !c.IsPublic),
			"E: the outcome constructor is internal, so no public API can fabricate an activated result");
		Check(typeof(ActivationFactoryResult).GetProperties().All(p => p.GetSetMethod() == null),
			"E: every outcome property is read-only, so a caller cannot attach a resolver to a rejected result");
	}

	private static bool SingleSuccess(ActivationFactoryResult r, KeyValuePair<ushort, ushort> pair)
	{
		var expected = new[] { pair };
		return r.ResolverConstructed && r.Findings.Count == 0 && r.Verdict.Accepted
			&& r.Set.ResolverPairs.SequenceEqual(expected) && r.Set.TranslationPairs.SequenceEqual(expected)
			&& r.Verdict.EvaluatedPairs.SequenceEqual(expected) && r.Verdict.ApprovedPairs.SequenceEqual(expected)
			&& r.Verdict.PermittedPairs.SequenceEqual(expected)
			&& (r.Set.Direction == ProtocolDirection.Rx
				? r.Rx != null && r.Tx == null && r.Rx.Enabled && r.Rx.Count == 1 && r.Rx.Resolve(pair.Key) == pair.Value
				: r.Tx != null && r.Rx == null && r.Tx.Enabled && r.Tx.Count == 1 && r.Tx.Resolve(pair.Key) == pair.Value);
	}

	// ----------------------------------------------------------------------
	// G. Exact identity binding and immutable proposals
	// ----------------------------------------------------------------------
	private static void SectionG()
	{
		BoundaryMatrix("G/pipe", "segment", true);
		BoundaryMatrix("G/pipe+newline", "segment\r\nmember[0]=other", false);
		DescriptorMutations();
		CandidateBindings();
		SnapshotIsolation(ProtocolDirection.Rx);
		SnapshotIsolation(ProtocolDirection.Tx);
	}

	private static void BoundaryMatrix(string label, string segment, bool checkOldDigest)
	{
		const string provenance = "9e-offline-identity-binding-probe";
		ProtocolMappingDescriptor a = Fx(ProtocolDirection.Rx, 1800, 1203, true,
			name: "fixture|" + segment, evidenceRef: "evidence:reviewed");
		ProtocolMappingDescriptor b = Fx(ProtocolDirection.Rx, 1800, 1203, true,
			name: "fixture", evidenceRef: segment + "|evidence:reviewed");
		ActivationCandidateSet setA = Snapshot(ProtocolDirection.Rx, new[] { a }, provenance);
		ActivationCandidateSet setB = Snapshot(ProtocolDirection.Rx, new[] { b }, provenance);
		IReadOnlyList<AdmissionDecision> ledgerA = Ledger(ProtocolDirection.Rx, new[] { a });
		IReadOnlyList<AdmissionDecision> ledgerB = Ledger(ProtocolDirection.Rx, new[] { b });
		OperatorActivationAuthorization authA = AuthFor(setA);
		OperatorActivationAuthorization authB = AuthFor(setB);
		var pair = P(1800, 1203);
		Check(ledgerA.Count == 1 && ledgerB.Count == 1
			&& ledgerA[0].EvidenceStatus == AdmissionStatus.Admitted && ledgerB[0].EvidenceStatus == AdmissionStatus.Admitted
			&& setA.Digest != setB.Digest && ActivationCandidateSet.MemberIdentity(a) != ActivationCandidateSet.MemberIdentity(b),
			label + ": both real ledgers admit their own member, but boundary-shifted identities and digests differ");
		Check(SingleSuccess(Attempt(setA, ledgerA, authA), pair), label + ": original A succeeds with its own ledger and authorization");

		ProtocolMappingDescriptor copy = new ProtocolMappingDescriptor(a.Process, a.Namespace, a.Direction,
			a.RawWire, a.Logical, a.PacketName, a.EvidenceRef, a.Evidence, a.Body, a.Collision, a.ActivationPermission);
		ActivationCandidateSet copiedSet = Snapshot(ProtocolDirection.Rx, new[] { copy }, provenance);
		Check(!ReferenceEquals(a, copy) && !ReferenceEquals(setA, copiedSet) && Fields(copy).SequenceEqual(Fields(a))
			&& copiedSet.Digest == setA.Digest && SingleSuccess(Attempt(copiedSet, ledgerA, authA), pair),
			label + ": reconstructed exact eleven-field copy succeeds with ORIGINAL ledger and ORIGINAL authorization");
		Check(SingleSuccess(Attempt(setB, ledgerB, authB), pair), label + ": B succeeds only with its own matching inputs");

		ActivationFactoryResult crossed = Attempt(setB, ledgerA, authA);
		object[] expectedB = { AG, OUTER, ProtocolDirection.Rx, (ushort)1800, (ushort)1203, "fixture",
			segment + "|evidence:reviewed", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, true };
		string identityB = ActivationCandidateSet.MemberIdentity(b);
		Check(!crossed.ResolverConstructed && crossed.Rx == null && crossed.Tx == null && !crossed.Verdict.Accepted
			&& crossed.Findings.Count == 2 && crossed.Findings[0].Category == ActivationFindingCategory.Evidence
			&& crossed.Findings[0].Code == ActivationSetVeto.MemberNotAdmitted
			&& crossed.Findings[0].Reason.Contains("member=" + identityB)
			&& crossed.Findings[0].Pairs.SequenceEqual(new[] { pair })
			&& crossed.Findings[1].Category == ActivationFindingCategory.Authorization
			&& crossed.Findings[1].Code == OperatorActivationAuthorization.FingerprintMismatch
			&& crossed.Findings[1].Pairs.SequenceEqual(new[] { pair })
			&& crossed.Verdict.ApprovedPairs.Count == 0 && crossed.Verdict.PermittedPairs.Count == 0,
			label + ": B with A ledger/auth has exactly Evidence/member-not-admitted then Authorization/fingerprint-mismatch, full B identity, no salvage");
		Check(ReferenceEquals(crossed.Set, setB) && crossed.Set.Proposed.Count == 1
			&& ReferenceEquals(crossed.Set.Proposed[0], b) && Fields(crossed.Set.Proposed[0]).SequenceEqual(expectedB)
			&& crossed.Set.ResolverPairs.SequenceEqual(new[] { pair }) && crossed.Set.TranslationPairs.SequenceEqual(new[] { pair })
			&& crossed.Verdict.EvaluatedPairs.SequenceEqual(new[] { pair }),
			label + ": rejection retains the exact B object, all eleven literal fields and its complete pair projection");

		ActivationFactoryResult evidenceOnly = Attempt(setB, ledgerA, authB);
		Check(!evidenceOnly.Verdict.Accepted && Only(evidenceOnly, ActivationFindingCategory.Evidence, ActivationSetVeto.MemberNotAdmitted)
			&& evidenceOnly.Findings[0].Reason.Contains("member=" + identityB),
			label + ": B-newauth/A-ledger isolates Evidence only, including full B identity");
		ActivationFactoryResult authorizationOnly = Attempt(setB, ledgerB, authA);
		Check(authorizationOnly.Verdict.Accepted
			&& Only(authorizationOnly, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.FingerprintMismatch)
			&& authorizationOnly.Verdict.ApprovedPairs.SequenceEqual(new[] { pair })
			&& authorizationOnly.Verdict.PermittedPairs.SequenceEqual(new[] { pair }),
			label + ": B-ownledger/A-auth isolates Authorization only without emptying accepted pairs");

		if (checkOldDigest)
		{
			const string oldDigest = "a46b22d01eaee604f4ccb607b04041ac583119df575caf589816061962860e48";
			ActivationFactoryResult oldA = Attempt(setA, ledgerA, Rebind(authA, digest: oldDigest));
			ActivationFactoryResult oldB = Attempt(setB, ledgerB, Rebind(authB, digest: oldDigest));
			Check(oldA.Verdict.Accepted && Only(oldA, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.FingerprintMismatch),
				label + ": A with its valid ledger rejects the known old shared digest solely as FingerprintMismatch");
			Check(oldB.Verdict.Accepted && Only(oldB, ActivationFindingCategory.Authorization, OperatorActivationAuthorization.FingerprintMismatch),
				label + ": B with its valid ledger rejects the known old shared digest solely as FingerprintMismatch");
		}
	}

	private static void DescriptorMutations()
	{
		ProtocolMappingDescriptor original = Fx(ProtocolDirection.Rx, 1800, 1203, true);
		ActivationCandidateSet originalSet = Snapshot(ProtocolDirection.Rx, new[] { original });
		IReadOnlyList<AdmissionDecision> originalLedger = Ledger(ProtocolDirection.Rx, new[] { original });
		ProtocolMappingDescriptor[] changed =
		{
			Fx(ProtocolDirection.Rx, 1800, 1203, true, proc: "RoomServer"),
			Fx(ProtocolDirection.Rx, 1800, 1203, true, ns: "Opcodes"),
			Fx(ProtocolDirection.Tx, 1800, 1203, true),
			Fx(ProtocolDirection.Rx, 1801, 1203, true),
			Fx(ProtocolDirection.Rx, 1800, 1204, true),
			Fx(ProtocolDirection.Rx, 1800, 1203, true, name: "9E changed packet name"),
			Fx(ProtocolDirection.Rx, 1800, 1203, true, evidenceRef: "evidence:9e-changed-reference"),
			Fx(ProtocolDirection.Rx, 1800, 1203, true, ev: EvidenceClass.Unknown),
			Fx(ProtocolDirection.Rx, 1800, 1203, true, body: BodyStatus.Partial),
			Fx(ProtocolDirection.Rx, 1800, 1203, true, col: CollisionStatus.WireCrossing),
			Fx(ProtocolDirection.Rx, 1800, 1203, false),
		};
		string[] names = { "process", "namespace spelling", "direction", "raw", "logical", "packet name",
			"evidence reference", "evidence", "body", "collision", "permission" };
		object[] replacements = { "RoomServer", "Opcodes", ProtocolDirection.Tx, (ushort)1801, (ushort)1204,
			"9E changed packet name", "evidence:9e-changed-reference", EvidenceClass.Unknown, BodyStatus.Partial,
			CollisionStatus.WireCrossing, false };
		Check(SingleSuccess(Attempt(originalSet, originalLedger, AuthFor(originalSet)), P(1800, 1203)),
			"G/fields: unchanged original is positively admitted and constructed before the eleven mutations");
		for (int i = 0; i < changed.Length; i++)
		{
			ProtocolMappingDescriptor member = changed[i];
			object[] expected = Fields(original);
			expected[i] = replacements[i];
			Check(Fields(member).SequenceEqual(expected)
				&& Fields(original).Zip(Fields(member), (a, b) => !Equals(a, b)).Count(x => x) == 1,
				"G/fields: " + names[i] + " changes exactly one of the eleven descriptor fields");
			ActivationCandidateSet set = Snapshot(member.Direction, new[] { member }, ns: member.Namespace, proc: member.Process);
			OperatorActivationAuthorization auth = AuthFor(set);
			ActivationFactoryResult r = Attempt(set, originalLedger, auth);
			var pair = ExpectedPair(member.Direction, member);
			Check(set.IsInScope(member) && auth.Matches(set) && !r.Verdict.Accepted
				&& r.Findings.Count == (member.ActivationPermission ? 1 : 2)
				&& r.Findings[0].Category == ActivationFindingCategory.Evidence
				&& r.Findings[0].Code == ActivationSetVeto.MemberNotAdmitted
				&& r.Findings[0].Reason.Contains("member=" + ActivationCandidateSet.MemberIdentity(member))
				&& r.Findings[0].Pairs.SequenceEqual(new[] { pair })
				&& (member.ActivationPermission || (r.Findings[1].Category == ActivationFindingCategory.Permission
					&& r.Findings[1].Code == ActivationFactory.PermissionRequired
					&& r.Findings[1].Pairs.SequenceEqual(new[] { pair })))
				&& !r.ResolverConstructed && r.Rx == null && r.Tx == null
				&& r.Verdict.ApprovedPairs.Count == 0 && r.Verdict.PermittedPairs.Count == 0,
				"G/fields: " + names[i] + " requires Evidence/member-not-admitted, plus Permission only when false, without scope/auth masking");
			Check(r.Set.Proposed.Count == 1 && ReferenceEquals(r.Set.Proposed[0], member)
				&& Fields(r.Set.Proposed[0]).SequenceEqual(expected) && r.Set.ResolverPairs.SequenceEqual(new[] { pair })
				&& r.Set.TranslationPairs.SequenceEqual(new[] { pair }) && r.Verdict.EvaluatedPairs.SequenceEqual(new[] { pair })
				&& set.Digest != originalSet.Digest,
				"G/fields: " + names[i] + " retains all eleven independent expected fields and complete directional projection");
		}

		foreach (int index in new[] { 0, 2 })
		{
			ProtocolMappingDescriptor member = changed[index];
			IReadOnlyList<AdmissionDecision> changedLedger = Ledger(member.Direction, new[] { member }, ns: member.Namespace, proc: member.Process);
			ActivationFactoryResult reverse = Attempt(originalSet, changedLedger, AuthFor(originalSet));
			Check(changedLedger.Count == 1 && changedLedger[0].EvidenceStatus == AdmissionStatus.Admitted
				&& originalSet.IsInScope(original) && !reverse.Verdict.Accepted
				&& Only(reverse, ActivationFindingCategory.Evidence, ActivationSetVeto.MemberNotAdmitted)
				&& reverse.Findings[0].Reason.Contains("member=" + ActivationCandidateSet.MemberIdentity(original)),
				"G/fields reverse: ledger-only " + names[index] + " mutation isolates Evidence against the original in-scope proposal");
		}
	}

	private static void CandidateBindings()
	{
		ProtocolMappingDescriptor member = Fx(ProtocolDirection.Rx, 1800, 1203, true);
		ActivationCandidateSet original = Snapshot(ProtocolDirection.Rx, new[] { member });
		IReadOnlyList<AdmissionDecision> ledger = Ledger(ProtocolDirection.Rx, new[] { member });
		ActivationCandidateSet[] changed =
		{
			Snapshot(ProtocolDirection.Rx, new[] { member }, ns: "Opcodes"),
			Snapshot(ProtocolDirection.Rx, new[] { member }, provenance: "provenance:9e-changed-candidate-only"),
		};
		string[] codes = { OperatorActivationAuthorization.NamespaceMismatch, OperatorActivationAuthorization.ProvenanceMismatch };
		for (int i = 0; i < changed.Length; i++)
		{
			ActivationCandidateSet set = changed[i];
			Check(set.Process == original.Process && set.Direction == original.Direction && set.ScopeNamespaceId == original.ScopeNamespaceId
				&& set.IsInScope(member) && ReferenceEquals(set.Proposed[0], member) && set.Digest != original.Digest
				&& (i == 0 ? set.Namespace == "Opcodes" && set.Provenance == original.Provenance
					: set.Namespace == original.Namespace && set.Provenance != original.Provenance)
				&& SingleSuccess(Attempt(set, ledger, AuthFor(set)), P(1800, 1203)),
				"G/candidate: legal candidate-only alias/provenance change retains the original member and ledger with a fresh authorization");
			ActivationFactoryResult stale = Attempt(set, ledger, AuthFor(original));
			Check(stale.Verdict.Accepted && !stale.ResolverConstructed && stale.Rx == null && stale.Tx == null
				&& stale.Findings.Count == 2 && stale.Findings.All(f => f.Category == ActivationFindingCategory.Authorization)
				&& stale.Findings[0].Code == codes[i] && stale.Findings[1].Code == OperatorActivationAuthorization.FingerprintMismatch,
				"G/candidate: unchanged members cannot reuse authorization across candidate-only " + codes[i]);
		}
	}

	private static void SnapshotIsolation(ProtocolDirection dir)
	{
		ProtocolMappingDescriptor first = dir == ProtocolDirection.Rx ? Fx(dir, 1800, 1203, true) : Fx(dir, 377, 815, true);
		ProtocolMappingDescriptor second = dir == ProtocolDirection.Rx ? Fx(dir, 858, 653, true) : Fx(dir, 914, 71, true);
		ProtocolMappingDescriptor identity = Fx(dir, 1203, 1203, true, name: "9E immutable identity");
		ProtocolMappingDescriptor[] expectedMembers = { first, second, first, identity };
		object[][] expectedFields = expectedMembers.Select(Fields).ToArray();
		var source = new List<ProtocolMappingDescriptor>(expectedMembers);
		ActivationCandidateSet set = Snapshot(dir, source);
		IReadOnlyList<AdmissionDecision> ledger = Ledger(dir, source);
		OperatorActivationAuthorization auth = AuthFor(set);
		string digest = set.Digest;
		KeyValuePair<ushort, ushort>[] expectedPairs = dir == ProtocolDirection.Rx
			? new[] { P(1800, 1203), P(858, 653), P(1800, 1203), P(1203, 1203) }
			: new[] { P(815, 377), P(71, 914), P(815, 377), P(1203, 1203) };
		Action[] edits = { () => source[0] = second, () => source.Add(first), () => source.Clear() };
		string[] editNames = { "replace", "add", "clear" };
		for (int i = 0; i < edits.Length; i++)
		{
			edits[i]();
			Check(set.Proposed.SequenceEqual(expectedMembers)
				&& expectedFields.Select((f, index) => f.SequenceEqual(Fields(set.Proposed[index]))).All(x => x)
				&& set.ResolverPairs.SequenceEqual(expectedPairs) && set.TranslationPairs.SequenceEqual(expectedPairs.Take(3))
				&& set.Digest == digest && set.Digest == Snapshot(dir, expectedMembers).Digest
				&& auth.CandidateSetDigest == digest && auth.Matches(set),
				"G/immutable " + dir + ": source " + editNames[i] + " preserves complete order, duplicate, identity, fields, digest and projections");
		}
		Check(IsReadOnly(set.Proposed) && IsReadOnly(set.ResolverPairs) && IsReadOnly(set.TranslationPairs)
			&& typeof(ActivationCandidateSet).GetProperties().All(p => p.GetSetMethod() == null)
			&& typeof(ProtocolMappingDescriptor).GetProperties().All(p => p.GetSetMethod() == null),
			"G/immutable " + dir + ": snapshot collections reject edits and descriptor/snapshot properties are read-only");
		ActivationFactoryResult r = Attempt(set, ledger, auth);
		Check(!r.Verdict.Accepted && !r.ResolverConstructed && r.Rx == null && r.Tx == null
			&& r.Findings.Count == 2 && r.Findings[0].Category == ActivationFindingCategory.SetIntegrity
			&& r.Findings[0].Code == ActivationSetVeto.DuplicatePair && r.Findings[0].Reason.Contains("2 times")
			&& r.Findings[0].Pairs.SequenceEqual(new[] { expectedPairs[0] })
			&& r.Findings[1].Category == ActivationFindingCategory.Evidence && r.Findings[1].Code == ActivationSetVeto.MemberNotAdmitted
			&& r.Findings[1].Reason == "identity: no translation needed" && r.Findings[1].Pairs.SequenceEqual(new[] { P(1203, 1203) })
			&& r.Verdict.EvaluatedPairs.SequenceEqual(expectedPairs)
			&& r.Verdict.ApprovedPairs.Count == 0 && r.Verdict.PermittedPairs.Count == 0,
			"G/immutable " + dir + ": real original ledger/auth reject the whole preserved snapshot with duplicate plus identity Evidence, no salvage");
	}

	private static void ConstructionRejection()
	{
		ActivationCandidateSet set = Snapshot(ProtocolDirection.Rx, new[] { Fx(ProtocolDirection.Rx, 1800, 1203, true) });
		ActivationFactoryResult r = Attempt(set, Ledger(ProtocolDirection.Rx, set.Proposed), AuthFor(set));
		var expected = new[] { P(1800, 1203) };
		Check(r.Verdict.Accepted && r.Verdict.Findings.Count == 0
			&& Only(r, ActivationFindingCategory.Construction, ActivationFactory.MapMismatch)
			&& r.Findings[0].Pairs.SequenceEqual(expected) && r.Set.ResolverPairs.SequenceEqual(expected)
			&& r.Set.TranslationPairs.SequenceEqual(expected) && r.Verdict.EvaluatedPairs.SequenceEqual(expected)
			&& r.Verdict.ApprovedPairs.SequenceEqual(expected) && r.Verdict.PermittedPairs.SequenceEqual(expected),
			"construction-rejection: deliberate extra_mapping mutant yields exactly Construction/MapMismatch, accepted verdict, retained pair and no resolver");
	}

	// ----------------------------------------------------------------------
	// F. Armed production state (the owner's Increment 24 authorization; the factory still has no live call site)
	// ----------------------------------------------------------------------
	private static void SectionF()
	{
		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate && Conf.EnableTxTranslation == AuthorizationArgs.TxGate,
			"F: both production translation gates are armed, exactly as the owner's authorization declares (rx=" + AuthorizationArgs.RxGate + " tx=" + AuthorizationArgs.TxGate + ")");
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"F: both runtime approval lists are exactly the owner's authorized sets [" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + "] / [" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + "]");
		Check(OpcodeRxResolver.FromManifest(true).Count == AuthorizationArgs.ApprovedRx.Count
			&& AuthorizationArgs.ApprovedRx.All(p => OpcodeRxResolver.FromManifest(true).Resolve(p.Key) == p.Value)
			&& OpcodeTxResolver.FromManifest(true).Count == AuthorizationArgs.ApprovedTx.Count
			&& AuthorizationArgs.ApprovedTx.All(p => OpcodeTxResolver.FromManifest(true).Resolve(p.Key) == p.Value),
			"F: FromManifest(true) is armed - each direction holds exactly the authorized pairs and translates every authorized one [" + AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx) + " / " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx) + "]");
		Check(R187237OpcodeTable.All.Count == 735,
			"F: the manifest is still 735 rows");

		ProtocolProfile live = ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation);
		ProtocolProfile forced = ProtocolProfile.Create(Conf.ClientProfileId, true, true);
		Check(live.Rx.Count == AuthorizationArgs.ApprovedRx.Count && live.Tx.Count == AuthorizationArgs.ApprovedTx.Count
			&& forced.Rx.Count == AuthorizationArgs.ApprovedRx.Count && forced.Tx.Count == AuthorizationArgs.ApprovedTx.Count
			&& ProtocolProfile.Disabled.Rx.Count == 0 && ProtocolProfile.Disabled.Tx.Count == 0,
			"F: ProtocolProfile.Create yields the owner's authorized RX/TX pairs when its gate flags are on (live and forced agree), while the Disabled profile still yields empty passthrough resolvers");

		string profile = File.ReadAllText(Repo("AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs"));
		Check(profile.Contains("OpcodeRxResolver.FromManifest(rxTranslationEnabled)")
			&& profile.Contains("OpcodeTxResolver.FromManifest(txTranslationEnabled)")
			&& !profile.Contains("ActivationFactory"),
			"F: ProtocolProfile.Create is unchanged - it still calls FromManifest and never mentions the factory");
		string connection = File.ReadAllText(Repo("AgentServer/AgentServer.Network.Connection/ClientConnection.cs"));
		// The claim this check exists to keep is that the live connection path is not driven by the offline
		// activation factory. The broad-enablement work added a fourth argument to the same
		// ProtocolProfile.Create call — the configuration-selected mapping table — so the exact 3-argument
		// text is no longer the right needle. Pinning the call as it now stands, factory-free, keeps the
		// original guarantee and still trips on any future edit of the live path.
		Check(connection.Contains("ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation, Conf.EnableBroadSystemMappings)")
			&& !connection.Contains("ActivationFactory"),
			"F: the live ClientConnection path still builds its profile through ProtocolProfile.Create from the two gate flags plus the mapping-table switch, and never mentions the factory");
		Check(ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation, false).Rx.Count
			== AuthorizationArgs.ApprovedRx.Count
			&& ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation, false).Tx.Count
			== AuthorizationArgs.ApprovedTx.Count,
			"F: with the mapping-table switch off — the state the owner authorized — the per-connection profile still holds exactly the authorized pairs, so the fourth argument cannot widen the activation record");
		string conf = File.ReadAllText(Repo("AgentServer/AgentServer/Conf.cs"));
		Check(conf.Contains("public static bool EnableRxTranslation = true;") && conf.Contains("public static bool EnableTxTranslation = true;"),
			"F: Conf still declares both gates true in source (Conf.cs:212/223), matching the owner's armed authorization");

		Check(ProductionReferences("ActivationFactory") == 0 && ProductionReferences("OperatorActivationAuthorization") == 0,
			"F: no production .cs file outside the two new declaring files references the factory or its authorization type");
		string[] livePath =
		{
			"AgentServer/AgentServer/Conf.cs",
			"AgentServer/AgentServer/Form1.cs",
			"AgentServer/AgentServer.Network.Connection/ClientConnection.cs",
			"AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs",
			"AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs",
			"AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs",
			"AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs",
		};
		string[] offlineApi = { "ActivationFactory", "OperatorActivationAuthorization", "ActivationCandidateSet", "ActivationSetVeto", "ProposeActivation" };
		int liveMentions = livePath.Sum(file => offlineApi.Count(id => File.ReadAllText(Repo(file)).Contains(id)));
		Check(liveMentions == 0,
			"F: none of the seven live-path files mentions the factory, the authorization, the snapshot, the veto or ProposeActivation");

		Check((int)ActivationFindingCategory.Namespace == 0 && (int)ActivationFindingCategory.Domain == 1
			&& (int)ActivationFindingCategory.Evidence == 2 && (int)ActivationFindingCategory.SetIntegrity == 3
			&& (int)ActivationFindingCategory.ChainRisk == 4 && (int)ActivationFindingCategory.Permission == 5
			&& (int)ActivationFindingCategory.Authorization == 6 && (int)ActivationFindingCategory.Construction == 7,
			"F: the three 9E categories were appended; the five 9D category ordinals are unchanged");
		ActivationCandidateSet chain = Snapshot(ProtocolDirection.Tx, new[] { Fx(ProtocolDirection.Tx, 71, 1555, true), Fx(ProtocolDirection.Tx, 914, 71, true) });
		Check(ActivationSetVeto.Evaluate(chain, Ledger(ProtocolDirection.Tx, chain.Proposed)).Findings.All(f => (int)f.Category <= 4),
			"F: the 9D veto still emits only its own five categories - it never produces a 9E gate finding");

		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate && Conf.EnableTxTranslation == AuthorizationArgs.TxGate
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"F: after every factory attempt above, the gates and approval lists still equal the owner's armed authorization - this offline suite activated nothing beyond it");
	}

	// Every production project, excluding the two files that declare the new API. tools/ is test code.
	private static int ProductionReferences(string identifier)
	{
		string[] roots = { "AgentServer", "CommunityAgentServer", "LoadBalanceServer", "LocalCommons", "RelayServer", "RoomServer", "TRServerSetup" };
		int hits = 0;
		foreach (string root in roots)
		{
			string dir = Path.Combine(_repoRoot, root);
			if (!Directory.Exists(dir)) continue;
			foreach (string file in Directory.EnumerateFiles(dir, "*.cs", SearchOption.AllDirectories))
			{
				string name = Path.GetFileName(file);
				if (name == "ActivationFactory.cs" || name == "OperatorActivationAuthorization.cs") continue;
				if (File.ReadAllText(file).IndexOf(identifier, StringComparison.Ordinal) >= 0) hits++;
			}
		}
		return hits;
	}

	private static void Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		bool constructionRejection = (args ?? new string[0]).Any(a => string.Equals(a, "construction-rejection", StringComparison.Ordinal));
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine("9E GATED ACTIVATION FACTORY ACCEPTANCE FAILED: " + _failed);
			Environment.Exit(1);
			return;
		}
		_repoRoot = Directory.GetCurrentDirectory();
		if (constructionRejection)
		{
			ConstructionRejection();
		}
		else
		{
			SectionA();
			SectionB();
			SectionC();
			SectionD();
			SectionE();
			SectionG();
		}
		SectionF();
		Console.WriteLine();
		Console.WriteLine(_failed == 0
			? "9E GATED ACTIVATION FACTORY ACCEPTANCE PASSED"
			: "9E GATED ACTIVATION FACTORY ACCEPTANCE FAILED: " + _failed);
		Environment.Exit(_failed == 0 ? 0 : 1);
	}
}
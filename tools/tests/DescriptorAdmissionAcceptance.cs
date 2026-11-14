// Task 12-A.4 (Increment 4) — headless acceptance cases for the descriptor-based
// admission catalog + the login-path register. Offline only: no live login, no activation.
// Compile with tools/run_descriptor_acceptance.sh; exit 0 = all pass.
// Task 13 Increment 24: the register is no longer dormant, so the register-side cases judge it
// against the owner's authorization, which arrives as flags from tools/approved_activation_set.js.
using System;
using System.Collections.Generic;
using System.Linq;
using AgentServer.Structuring.Opcode;

internal static class DescriptorAdmissionAcceptance
{
	private static int _failed;

	// 9C: scope fixtures use registered namespace strings, because an unregistered string is now a
	// named admission error rather than an implicit scope (DG-01 / ProtocolNamespaceRegistry).
	private const string AG = "AgentServer";
	private const string OUTER = "OuterGameProtocol";

	private static void Check(bool cond, string label)
	{
		Console.WriteLine((cond ? "PASS " : "FAIL ") + label);
		if (!cond) _failed++;
	}

	private static ProtocolMappingDescriptor D(string proc, string ns, ProtocolDirection dir, ushort raw, ushort logical, EvidenceClass ev, BodyStatus body, CollisionStatus col, bool act = false)
	{
		return new ProtocolMappingDescriptor(proc, ns, dir, raw, logical, "test", "evidence:line", ev, body, col, act);
	}

	private static AdmissionDecision Decision(AdmissionReport r, ushort raw, ushort logical, ProtocolDirection dir)
	{
		return r.Decisions.First(d => d.Descriptor.RawWire == raw && d.Descriptor.Logical == logical && d.Descriptor.Direction == dir);
	}

	/// <summary>
	/// The register row an authorization names, in the register's own (direction, raw, logical) order,
	/// or null when the campaign never registered that mapping. Null is reported as itself: "no row"
	/// and "a row that is not permitted" are different pieces of evidence and must not print alike.
	/// </summary>
	private static ProtocolMappingDescriptor RegisterRow(ProtocolDirection dir, ushort raw, ushort logical)
	{
		return LoginPathRegister.All.FirstOrDefault(d => d.Direction == dir && d.RawWire == raw && d.Logical == logical);
	}

	/// <summary>
	/// The catalog's verdict for a pair the authorization names, or "Missing" when the register never
	/// carried that descriptor. "Missing" is a verdict of its own because a pair armed in the shipped
	/// table with no register row is a widening this suite must be able to see; Decision() would throw
	/// and the run would report a crash instead of a finding.
	/// </summary>
	private static string StatusOf(AdmissionReport r, ProtocolDirection dir, ushort raw, ushort logical)
	{
		if (RegisterRow(dir, raw, logical) == null) return "Missing";
		return Decision(r, raw, logical, dir).Status.ToString();
	}

	/// <summary>
	/// Sort the live permission rows into the same shape AuthorizationArgs.PermittedText() prints, so
	/// the granted set and the authorized set can be compared as text. Local on purpose: the shared
	/// parser's set helpers are KeyValuePair-shaped, and AuthorizationArgs is not edited by a probe.
	/// </summary>
	private static string SortedPermittedRows()
	{
		var items = new List<string>();
		foreach (ProtocolMappingDescriptor d in LoginPathRegister.All)
		{
			if (d.ActivationPermission) items.Add(d.Direction + ":" + d.RawWire + ":" + d.Logical);
		}
		items.Sort(StringComparer.Ordinal);
		return string.Join(" ", items.ToArray());
	}

	private static int Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine("1 DESCRIPTOR ACCEPTANCE CASE(S) FAILED");
			return 1;
		}
		Check(true, "authorization flags read: rx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx)
			+ " / tx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx)
			+ " / permitted " + AuthorizationArgs.PermittedText());
		// Read from Conf.cs by tools/approved_activation_set.js, so this is a claim about the shipped
		// tree and not about the flags alone. It also keeps the armed checks below from passing
		// vacuously on a dormant input: with the gates closed, "0 active pairs" was the whole story.
		Check(AuthorizationArgs.RxGate && AuthorizationArgs.TxGate,
			"the shipped Conf translation-gate defaults are on/on (rx=" + AuthorizationArgs.RxGate + " tx=" + AuthorizationArgs.TxGate + "), so this suite is describing an armed tree");

		// 1. Descriptor validation: required fields enforced.
		bool threwProc = false, threwNs = false, threwEv = false;
		try { _ = new ProtocolMappingDescriptor("", "NS", ProtocolDirection.Rx, 1, 2, "n", "e", EvidenceClass.NameMatched, BodyStatus.Unknown, CollisionStatus.None); } catch (ArgumentException) { threwProc = true; }
		try { _ = new ProtocolMappingDescriptor("P", "", ProtocolDirection.Rx, 1, 2, "n", "e", EvidenceClass.NameMatched, BodyStatus.Unknown, CollisionStatus.None); } catch (ArgumentException) { threwNs = true; }
		try { _ = new ProtocolMappingDescriptor("P", "NS", ProtocolDirection.Rx, 1, 2, "n", "", EvidenceClass.NameMatched, BodyStatus.Unknown, CollisionStatus.None); } catch (ArgumentException) { threwEv = true; }
		Check(threwProc && threwNs && threwEv, "descriptor rejects empty process/namespace/evidence reference");

		// 2. Name match alone is NEVER admitted.
		// (9C: the scope strings here were "P"/"NS", an invented namespace. DG-01 makes an unregistered
		//  scope a named error that admits nothing, so the fixtures now use a registered scope. Every
		//  assertion below is unchanged: these cases test the evidence bar, not namespace identity.)
		var nameOnly = new List<ProtocolMappingDescriptor> { D(AG, OUTER, ProtocolDirection.Rx, 100, 200, EvidenceClass.NameMatched, BodyStatus.BodyVerified, CollisionStatus.None) };
		var nameOnlyReport = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, nameOnly).Validate();
		Check(Decision(nameOnlyReport, 100, 200, ProtocolDirection.Rx).Status == AdmissionStatus.Candidate, "name-match-only stays Candidate (not admitted)");
		Check(nameOnlyReport.ActivePairs.Count == 0, "name-match-only yields no active pairs");

		// 3. SourceVerified + BodyVerified + CollisionNone is admitted, but only activates with permission.
		var admitted = new List<ProtocolMappingDescriptor> { D(AG, OUTER, ProtocolDirection.Rx, 100, 200, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None) };
		var admReport = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, admitted).Validate();
		Check(Decision(admReport, 100, 200, ProtocolDirection.Rx).Status == AdmissionStatus.Admitted, "evidence+body+collision gates => Admitted");
		Check(admReport.ActivePairs.Count == 0, "Admitted but ActivationPermission=false => no active pairs (descriptor permission withheld, not the runtime gate)");
		var admittedAct = new List<ProtocolMappingDescriptor> { D(AG, OUTER, ProtocolDirection.Rx, 100, 200, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None, act: true) };
		Check(new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, admittedAct).Validate().ActivePairs.Count == 1, "Admitted + ActivationPermission=true => active pair produced");

		// 4. Namespace + process + direction isolation.
		var mixed = new List<ProtocolMappingDescriptor>
		{
			D("AgentServer", "OuterGameProtocol", ProtocolDirection.Rx, 100, 200, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
			D("RoomServer", "eRoom", ProtocolDirection.Rx, 300, 400, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
			D("AgentServer", "Community", ProtocolDirection.Rx, 500, 600, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
			D("AgentServer", "OuterGameProtocol", ProtocolDirection.Tx, 700, 800, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
		};
		var isoReport = new MappingAdmissionCatalog("AgentServer", "OuterGameProtocol", ProtocolDirection.Rx, mixed).Validate();
		Check(isoReport.ScopeExcludedCount == 3, "3 out-of-scope descriptors excluded (cross-namespace/process/direction leak prevented)");
		Check(Decision(isoReport, 300, 400, ProtocolDirection.Rx).Status == AdmissionStatus.Rejected, "RoomServer mapping rejected (isolation)");
		Check(Decision(isoReport, 500, 600, ProtocolDirection.Rx).Status == AdmissionStatus.Rejected, "Community namespace mapping rejected (isolation)");
		Check(isoReport.ActivePairs.All(p => p.Key != 700), "TX descriptor not admitted into RX catalog (direction isolation)");

		// 5. Duplicate raw -> different logical (ambiguous key) rejected.
		var dup = new List<ProtocolMappingDescriptor>
		{
			D(AG, OUTER, ProtocolDirection.Rx, 100, 200, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
			D(AG, OUTER, ProtocolDirection.Rx, 100, 250, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
		};
		var dupReport = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, dup).Validate();
		Check(dupReport.Collisions.Any(c => c.Contains("ambiguous key 100")), "duplicate raw -> multiple logical detected");
		Check(dupReport.Decisions.All(d => d.Status == AdmissionStatus.Rejected), "both ambiguous-key descriptors rejected");

		// 6. Logical collision: two raw -> same logical (ambiguous target) rejected.
		var logcol = new List<ProtocolMappingDescriptor>
		{
			D(AG, OUTER, ProtocolDirection.Rx, 111, 200, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
			D(AG, OUTER, ProtocolDirection.Rx, 222, 200, EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
		};
		var logcolReport = new MappingAdmissionCatalog(AG, OUTER, ProtocolDirection.Rx, logcol).Validate();
		Check(logcolReport.Collisions.Any(c => c.Contains("shared target 200")), "two raw -> one logical detected as shared target");
		Check(logcolReport.AdmittedCount == 0, "logical collision => nothing admitted");

		// 7. TX collision handling: GET_AVATAR_ACK (1555->71) vs Divination (71->914) chain risk.
		var txDescriptors = LoginPathRegister.All.Where(d => d.Direction == ProtocolDirection.Tx).ToList();
		var txReport = new MappingAdmissionCatalog(LoginPathRegister.Process, LoginPathRegister.OuterNamespace, ProtocolDirection.Tx, txDescriptors).Validate();
		Check(txReport.Collisions.Any(c => c.Contains("chain risk 1555->71")), "TX wire-71 collision surfaced as chain risk (1555->71)");
		Check(Decision(txReport, 71, 1555, ProtocolDirection.Tx).Status == AdmissionStatus.Rejected, "GET_AVATAR_ACK TX rejected pending collision resolution");
		// Increment 24: the TX gate is open and the two authorized TX rows now carry activation
		// permission, so "no active pairs" is no longer evidence of a closed gate. The stronger claim
		// is that permission alone still buys nothing: neither authorized TX descriptor is Admitted.
		Check(txReport.ActivePairs.Count == 0,
			"TX register yields 0 active pairs with the gate open, because permission is only one admission condition [" + AuthorizationArgs.Text(txReport.ActivePairs) + "]");
		foreach (var p in AuthorizationArgs.ApprovedTx)
		{
			ProtocolMappingDescriptor txRow = RegisterRow(ProtocolDirection.Tx, p.Value, p.Key);
			Check(txRow != null && txRow.ActivationPermission,
				"authorized TX " + p.Key + "->" + p.Value + " has register descriptor Tx(" + p.Value + ", " + p.Key + ") and it does carry the owner's permission");
			Check(txRow != null
				&& Decision(txReport, p.Value, p.Key, ProtocolDirection.Tx).Status != AdmissionStatus.Admitted
				&& !AuthorizationArgs.Contains(txReport.ActivePairs, p.Key, p.Value),
				"authorized TX " + p.Key + "->" + p.Value + " is permitted but not Admitted, so it is not in the TX runtime pair list");
		}

		// 8. Full login-path register admission outcomes.
		var rxDescriptors = LoginPathRegister.All.Where(d => d.Direction == ProtocolDirection.Rx).ToList();
		var rxReport = new MappingAdmissionCatalog(LoginPathRegister.Process, LoginPathRegister.OuterNamespace, ProtocolDirection.Rx, rxDescriptors).Validate();
		Check(Decision(rxReport, 1800, 1203, ProtocolDirection.Rx).Status == AdmissionStatus.Admitted, "GET_AVATAR_REQ admitted (capture+body+clean)");
		Check(Decision(rxReport, 858, 653, ProtocolDirection.Rx).Status == AdmissionStatus.Admitted, "GAME_OPTION_GET_REQ admitted (functional route, body verified)");
		Check(Decision(rxReport, 1761, 1129, ProtocolDirection.Rx).Status == AdmissionStatus.Admitted, "LIVE_MSG admitted");
		Check(Decision(rxReport, 217, 716, ProtocolDirection.Rx).Status == AdmissionStatus.Admitted, "GET_SERVER_TIME_REQ admitted");
		Check(Decision(rxReport, 780, 1764, ProtocolDirection.Rx).Status == AdmissionStatus.Admitted, "LOG_OUT_REQ admitted");
		Check(Decision(rxReport, 1004, 429, ProtocolDirection.Rx).Status == AdmissionStatus.Candidate, "GAME_OPTION_SET_REQ candidate (body UNKNOWN)");
		Check(Decision(rxReport, 2306, 2306, ProtocolDirection.Rx).Status == AdmissionStatus.Rejected, "UDP_STATISTICS rejected (CONFLICT: no case 2306)");
		// Increment 9B moved the four login ACKs (wires 2/9/16/18) into TX scope and left wire 14 in Rx,
		// so RX lost four rows and TX gained four. These two lines are the admission census of the armed
		// register; sections 7 and 9 say what each direction contributes to the runtime pair list.
		// Increment 25 makes the census a derived quantity rather than a copied one: the numbers below
		// the plus sign are what the register measured the last time this suite was green, and each
		// authorized-addition row is counted in whichever bucket the catalog's own evidence rules put it.
		// A typed total would have turned a legitimately added, evidence-cited descriptor into a failure.
		int rxAddTotal, rxAddAdmitted, rxAddCandidate, rxAddRejected, rxAddMissing;
		AuthorizationArgs.AdditionBuckets(AuthorizationArgs.AdditionsRx,
			(raw, logical) => StatusOf(rxReport, ProtocolDirection.Rx, raw, logical),
			out rxAddTotal, out rxAddAdmitted, out rxAddCandidate, out rxAddRejected, out rxAddMissing);
		int txAddTotal, txAddAdmitted, txAddCandidate, txAddRejected, txAddMissing;
		AuthorizationArgs.AdditionBuckets(AuthorizationArgs.AdditionsTx,
			(logical, raw) => StatusOf(txReport, ProtocolDirection.Tx, raw, logical),
			out txAddTotal, out txAddAdmitted, out txAddCandidate, out txAddRejected, out txAddMissing);
		Check(rxAddMissing == 0 && rxReport.Decisions.Count == 21 + rxAddTotal
			&& rxReport.AdmittedCount == 5 + rxAddAdmitted && rxReport.CandidateCount == 15 + rxAddCandidate
			&& rxReport.RejectedCount == 1 + rxAddRejected,
			"RX register totals: 21 / 5 admitted / 15 candidate / 1 rejected as measured before this "
			+ "increment's additions, plus " + rxAddTotal + " authorized-addition row(s) landing "
			+ rxAddAdmitted + "/ admitted, " + rxAddCandidate + "/ candidate, " + rxAddRejected
			+ "/ rejected, " + rxAddMissing + "/ missing [live: " + rxReport.Decisions.Count + " / "
			+ rxReport.AdmittedCount + " / " + rxReport.CandidateCount + " / " + rxReport.RejectedCount + "]");
		Check(txAddMissing == 0 && txReport.Decisions.Count == 7 + txAddTotal
			&& txReport.AdmittedCount == 0 + txAddAdmitted && txReport.CandidateCount == 6 + txAddCandidate
			&& txReport.RejectedCount == 1 + txAddRejected,
			"TX register totals: 7 / 0 admitted / 6 candidate / 1 rejected as measured before this "
			+ "increment's additions, plus " + txAddTotal + " authorized-addition row(s) landing "
			+ txAddAdmitted + "/ admitted, " + txAddCandidate + "/ candidate, " + txAddRejected
			+ "/ rejected, " + txAddMissing + "/ missing [live: " + txReport.Decisions.Count + " / "
			+ txReport.AdmittedCount + " / " + txReport.CandidateCount + " / " + txReport.RejectedCount + "]");

		// 9. The armed boundary, stated as three relations instead of one equality, because Increment 25
		// is the first increment in which they are not the same set: descriptor activation permission is
		// granted to exactly the authorized rows; the catalog's runtime-usable RX pairs are the
		// authorized rows its evidence rules admit — RX 1456->345 is permitted and live on the resolver,
		// but its body is graded Partial, so the offline ledger declines to call it Admitted; and the
		// shipped approval list, which is what a running server reads, holds the authorized set in full.
		// Asserting the second relation as an equality would have been the same error as inflating the
		// body status to obtain a green row.
		Check(SortedPermittedRows() == AuthorizationArgs.PermittedText()
			&& LoginPathRegister.All.Count(d => d.ActivationPermission) == AuthorizationArgs.Permitted.Count,
			"descriptor activation permission is granted to exactly the authorized rows and to no other row [live: " + SortedPermittedRows() + "]");
		int unauthorizedActive = 0;
		foreach (var p in rxReport.ActivePairs)
			if (!AuthorizationArgs.Contains(AuthorizationArgs.ApprovedRx, p.Key, p.Value)) unauthorizedActive++;
		Check(unauthorizedActive == 0,
			"no RX pair outside the authorized set reaches the offline runtime pair list [" + AuthorizationArgs.Text(rxReport.ActivePairs) + "]");
		int rxNotAdmitted = 0;
		foreach (var p in AuthorizationArgs.ApprovedRx)
		{
			string status = StatusOf(rxReport, ProtocolDirection.Rx, p.Key, p.Value);
			bool isAdmitted = status == "Admitted";
			if (!isAdmitted) rxNotAdmitted++;
			Check(isAdmitted == AuthorizationArgs.Contains(rxReport.ActivePairs, p.Key, p.Value),
				"authorized RX " + p.Key + "->" + p.Value + " has catalog status " + status
				+ (isAdmitted ? ", so being permitted it does reach the offline runtime pair list"
					: ", so being permitted is not enough to reach it")
				+ " - permission is one admission condition, never the whole test");
		}
		foreach (var ex in AuthorizationArgs.ExcludedRx)
		{
			ProtocolMappingDescriptor exRow = RegisterRow(ProtocolDirection.Rx, ex.Key, ex.Value);
			Check(!AuthorizationArgs.ContainsKey(rxReport.ActivePairs, ex.Key),
				"section 4 exclusion RX " + ex.Key + (ex.Value == 0 ? "" : "->" + ex.Value) + " is not in the runtime pair list ("
				+ (exRow == null ? "the register never carried such a descriptor"
					: "descriptor present: permission=" + exRow.ActivationPermission + ", status=" + Decision(rxReport, ex.Key, ex.Value, ProtocolDirection.Rx).Status) + ")");
		}
		// The catalog is not the runtime, and the two instruments now answer different questions. What
		// they must still agree about is containment: nothing the offline ledger admits may be absent
		// from the list the server reads, and the rows the list carries beyond the ledger have to be
		// exactly the authorized rows the ledger refuses to admit — counted the same way twice, so a
		// divergence that came from anywhere else is a failure.
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx),
			"the shipped RX approval list, which is what the runtime reads, is exactly the authorized set [" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + "]");
		int offlineOnly = 0;
		foreach (var p in rxReport.ActivePairs)
			if (!AuthorizationArgs.Contains(R187237OpcodeTable.ApprovedRxEntries, p.Key, p.Value)) offlineOnly++;
		string runtimeOnly = "";
		int runtimeOnlyCount = 0;
		foreach (var p in R187237OpcodeTable.ApprovedRxEntries)
		{
			if (AuthorizationArgs.Contains(rxReport.ActivePairs, p.Key, p.Value)) continue;
			runtimeOnlyCount++;
			runtimeOnly += " " + p.Key + "->" + p.Value + "(" + StatusOf(rxReport, ProtocolDirection.Rx, p.Key, p.Value) + ")";
		}
		Check(offlineOnly == 0 && runtimeOnlyCount == rxNotAdmitted,
			"the offline ledger lags the shipped RX runtime list by exactly the authorized rows it does not"
			+ " admit - " + runtimeOnlyCount + " row(s) [" + runtimeOnly.Trim() + "] against " + rxNotAdmitted
			+ " non-Admitted authorized row(s), and 0 row(s) the ledger admits that the runtime lacks");
		Check(OpcodeRxResolver.FromManifest(false).Resolve(1800) == 1800, "RX resolver built with the gate closed (the shipped Conf gate is on) => passthrough unaffected");
		Check(OpcodeTxResolver.FromManifest(false).Resolve(1555) == 1555, "TX resolver built with the gate closed (the shipped Conf gate is on) => passthrough unaffected");
		// The contrast has to be printed, not implied: the TX catalog yielding nothing is NOT the same
		// statement as the runtime TX resolver. The runtime takes its pairs from the shipped approval
		// lists, so with the gate open the two authorized TX pairs are live even though no TX descriptor
		// was ever Admitted, and the two excluded TX pairs are what the catalog's chain risk predicted.
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"the shipped TX approval list, which is what the runtime reads, is exactly the authorized set [" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + "]");
		var txRuntime = OpcodeTxResolver.FromManifest(true);
		foreach (var p in AuthorizationArgs.ApprovedTx)
		{
			Check(txRuntime.Resolve(p.Key) == p.Value && !AuthorizationArgs.Contains(txReport.ActivePairs, p.Key, p.Value),
				"authorized TX " + p.Key + "->" + p.Value + " IS live on the egress path while the TX catalog still reports it as not active");
		}
		foreach (var ex in AuthorizationArgs.ExcludedTx)
		{
			Check(txRuntime.Resolve(ex.Key) == ex.Key,
				"section 1/4 exclusion TX " + ex.Key + "->" + ex.Value + " is not live; logical " + ex.Key + " still leaves as " + ex.Key
				+ (ex.Key == 71 ? ", the very wire 71 the live 1555->71 now uses => the wire-71 collision above is live, not hypothetical" : ""));
		}

		// 10. Resolver regression (unchanged behavior from Increment 1/2).
		var rxOn = new OpcodeRxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1800, 1203) });
		Check(rxOn.Resolve(1800) == 1203 && rxOn.Resolve(1203) == 1203, "regression: RX translate-once intact");
		var txOn = new OpcodeTxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1555, 71) });
		Check(txOn.Resolve(1555) == 71 && txOn.Resolve(71) == 71, "regression: TX translate-once intact");

		Console.WriteLine(_failed == 0 ? "ALL DESCRIPTOR ACCEPTANCE CASES PASSED" : (_failed + " DESCRIPTOR ACCEPTANCE CASE(S) FAILED"));
		return _failed == 0 ? 0 : 1;
	}
}
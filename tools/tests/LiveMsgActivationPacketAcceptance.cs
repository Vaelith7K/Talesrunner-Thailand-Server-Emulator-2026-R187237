// Task 13 Increment 10 — dormancy-preserving acceptance for the proposed LIVE_MSG RX activation
// (R187237 client wire 1761 -> the server's logical eServer_LIVE_MSG, 1129).
//
// Offline only. No client, no server, no socket, no login, no packet placed on a wire, no database,
// no real capture, no gate opened. The suite compiles the REAL shipped resolver, candidate set,
// whole-set veto, admission catalog, activation factory, register, manifest, profile and Conf, and
// drives them with inputs built inside this file. Every translating resolver it produces is a local
// object discarded when the assertion returns; it is not reachable from ClientConnection, is not
// stored on a profile and cannot outlive the call.
//
// This suite deliberately never writes a production file. It reads shipped sources as TEXT and
// asserts against what they literally say, so "the gate is still closed" is a measured fact rather
// than an assumption restated from a report. If someone populates an approval list, opens a gate,
// drops LIVE_MSG from the pre-login allowlist or wires the factory into the connection path, a
// check here turns red.
//
// Cases 01-15 are the fifteen behaviours required by TASK 13 PART 2.2; the labels name their case
// numbers so the decision packet can cite them one-for-one.
//
// Compile and run with tools/run_increment10_acceptance.sh; exit 0 means all checks passed.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;

internal static class LiveMsgActivationPacketAcceptance
{
	private static int _failed;
	private static int _checks;
	private static string _repoRoot;

	private const string ConnSource = "AgentServer/AgentServer.Network.Connection/ClientConnection.cs";
	private const string ManifestSource = "AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs";
	private const string FactorySource = "AgentServer/AgentServer.Structuring.Opcode/ActivationFactory.cs";

	private const string AG = "AgentServer";
	private const string OUTER = "OuterGameProtocol";
	private const string OperatorId = "Increment 10 offline test operator";
	private const string AuthRef = "ticket:task13-increment10-offline";
	private const string Prov = "provenance:task13-increment10-offline";

	// The one mapping Increment 10 is about. 1761 is what the R187237 client actually puts on the
	// wire for its keepalive; 1129 is this server's own enum value for eServer_LIVE_MSG.
	private const ushort Wire = 1761;

	private static readonly ushort Logical = (ushort)Opcodes.eServer_LIVE_MSG;

	// ---------------------------------------------------------------- harness

	private static void Check(bool cond, string label)
	{
		_checks++;
		Console.WriteLine((cond ? "PASS " : "FAIL ") + label);
		if (!cond) _failed++;
	}

	private static KeyValuePair<ushort, ushort> P(ushort key, ushort value)
	{
		return new KeyValuePair<ushort, ushort>(key, value);
	}

	private static string Text(IEnumerable<KeyValuePair<ushort, ushort>> pairs)
	{
		return string.Join(",", pairs.Select(p => p.Key + "->" + p.Value));
	}

	/// <summary>A real descriptor copied out of the shipped register, not a paraphrase of it.</summary>
	private static ProtocolMappingDescriptor Reg(ProtocolDirection dir, string name)
	{
		return LoginPathRegister.All.First(d => d.Direction == dir && d.PacketName == name);
	}

	/// <summary>A test-only descriptor, unmistakably labelled, used where the register cannot express the shape under test.</summary>
	private static ProtocolMappingDescriptor Fx(ProtocolDirection dir, ushort raw, ushort logical, bool permitted,
		EvidenceClass ev = EvidenceClass.CaptureConfirmed, BodyStatus body = BodyStatus.BodyVerified,
		CollisionStatus col = CollisionStatus.None, string name = "Increment 10 test-only fixture",
		string evidenceRef = "evidence:task13-increment10-fixture")
	{
		return new ProtocolMappingDescriptor(AG, OUTER, dir, raw, logical, name, evidenceRef, ev, body, col, permitted);
	}

	private static ActivationCandidateSet Set(ProtocolDirection dir, IEnumerable<ProtocolMappingDescriptor> members,
		string provenance = Prov)
	{
		return new ActivationCandidateSet(AG, OUTER, dir, members, provenance);
	}

	private static IReadOnlyList<AdmissionDecision> Ledger(ProtocolDirection dir, IEnumerable<ProtocolMappingDescriptor> members)
	{
		return new MappingAdmissionCatalog(AG, OUTER, dir, members).Validate().Decisions;
	}

	private static OperatorActivationAuthorization AuthFor(ActivationCandidateSet set)
	{
		return OperatorActivationAuthorization.ForCandidateSet(set, OperatorId, AuthRef);
	}

	private static bool HasCode(IEnumerable<ActivationSetFinding> findings, string code)
	{
		return findings.Any(f => f.Code == code);
	}

	private static bool OnlyCategory(ActivationSetVerdict v, ActivationFindingCategory category, string code)
	{
		return !v.Accepted && v.ApprovedPairs.Count == 0 && v.Findings.Count == 1
			&& v.Findings[0].Category == category && v.Findings[0].Code == code;
	}

	private static string Source(string relative)
	{
		return File.ReadAllText(Path.Combine(_repoRoot, relative.Replace('/', Path.DirectorySeparatorChar)));
	}

	// ------------------------------------------------- the shipped pre-login filter, as data

	/// <summary>
	/// The allowlist the shipped pre-login guard compares against, read out of ClientConnection.cs at
	/// run time and resolved through the real Opcodes enum. This is the production expression itself:
	/// removing an entry, renaming it or moving the guard onto the raw basis changes what is returned
	/// and makes the checks below fail, instead of this file asserting a remembered copy of it.
	/// </summary>
	private static readonly Regex Allowed = new Regex(@"\(ushort\)Opcodes\.([A-Za-z_][A-Za-z0-9_]*)");

	private static string[] ConnLines()
	{
		return Source(ConnSource).Replace("\r\n", "\n").Split('\n');
	}

	/// <summary>Zero-based index of the first line whose trimmed text starts with <paramref name="prefix"/>, or -1.</summary>
	private static int LineWith(string[] lines, string prefix, int from = 0)
	{
		for (int i = from; i < lines.Length; i++)
		{
			if (lines[i].TrimStart().StartsWith(prefix, StringComparison.Ordinal)) return i;
		}
		return -1;
	}

	private static string GuardLine()
	{
		string[] lines = ConnLines();
		int at = LineWith(lines, "if (!CurrentAccount.isLogin && num !=");
		return at < 0 ? string.Empty : lines[at].Trim();
	}

	private static HashSet<ushort> PreLoginAllowlist()
	{
		var values = new HashSet<ushort>();
		foreach (Match m in Allowed.Matches(GuardLine()))
		{
			// Opcodes has no explicit underlying type, so a parsed value boxes as Int32 — unbox that, not ushort.
			object parsed;
			try { parsed = Enum.Parse(typeof(Opcodes), m.Groups[1].Value); }
			catch (ArgumentException) { continue; }
			values.Add(Convert.ToUInt16(parsed));
		}
		return values;
	}

	// ------------------------------------------------------------------------------- cases

	/// <summary>Cases 03-07: the shipped manifest, both approval lists, both gates.</summary>
	private static void SectionA()
	{
		Console.WriteLine("--- A: what is shipped today (cases 03, 04, 05, 06, 07) ---");

		int total = R187237OpcodeTable.All.Count;
		int identity = R187237OpcodeTable.All.Count(e => e.Identity);
		Check(total == 735 && identity == 101 && total - identity == 634,
			string.Format("case 03 the name-keyed manifest is still 735 rows = 101 identity + 634 reshuffled (actual {0} = {1} + {2})",
				total, identity, total - identity));
		Check(R187237OpcodeTable.All.Count(e => e.RawWire == Wire) == 1
			&& R187237OpcodeTable.All.First(e => e.RawWire == Wire).Logical == Logical
			&& R187237OpcodeTable.All.First(e => e.RawWire == Wire).Name == "eServer_LIVE_MSG",
			"case 03 the manifest's only row on wire 1761 is eServer_LIVE_MSG 1761->1129 and is a reshuffle, not an identity");
		// The manifest is a reference, not a runtime input; saying so in a check keeps the distinction from rotting.
		Check(R187237OpcodeTable.All.Any(e => e.RawWire == Logical) && R187237OpcodeTable.All.Any(e => e.Logical == Wire) == false,
			"case 03 logical 1129 is itself some other packet's client wire, which is why manifest membership is not evidence of a safe mapping");
		Check(R187237OpcodeTable.All.Count(e => e.RawWire == Logical) == 1
			&& R187237OpcodeTable.All.First(e => e.RawWire == Logical).Name == "eServer_CHALLENGE_MAP_END_REQ",
			"case 03 client wire 1129 belongs to eServer_CHALLENGE_MAP_END_REQ, so an RX map keyed on 1761 cannot be read as a TX claim about 1129");

		Check(R187237OpcodeTable.ApprovedRxEntries.Count == 0, "case 04 the shipped runtime RX approval list ApprovedRxEntries is empty");
		Check(R187237OpcodeTable.ApprovedTxEntries.Count == 0, "case 05 the shipped runtime TX approval list ApprovedTxEntries is empty");
		Check(!R187237OpcodeTable.ApprovedRxEntries.Any(p => p.Key == Wire || p.Value == Logical),
			"case 04 no shipped RX approval mentions 1761 or 1129");
		Check(!R187237OpcodeTable.ApprovedTxEntries.Any(p => p.Key == Wire || p.Value == Logical),
			"case 05 no shipped TX approval mentions 1761 or 1129");

		Check(Conf.EnableRxTranslation == false, "case 06 the compiled default of Conf.EnableRxTranslation is false");
		Check(Conf.EnableTxTranslation == false, "case 07 the compiled default of Conf.EnableTxTranslation is false");
		Check(Conf.ClientProfileId == "R187237", "case 06/07 the selected profile is still R187237, so the gates are being read for the right client");

		// The deployed ini is untracked build output, so its absence is not a failure — but a true in it is.
		string ini = Path.Combine(_repoRoot, "bin" + Path.DirectorySeparatorChar + "settings.ini");
		if (!File.Exists(ini))
		{
			Check(true, "case 06/07 no bin/settings.ini is present in this checkout, so the compiled Conf defaults stand");
		}
		else
		{
			List<string> open = File.ReadAllLines(ini)
				.Select(l => l.Trim())
				.Where(l => l.Length > 0 && !l.StartsWith("#") && !l.StartsWith(";") && l.Contains("="))
				.Where(l =>
				{
					string k = l.Substring(0, l.IndexOf('=')).Trim();
					string v = l.Substring(l.IndexOf('=') + 1).Trim();
					return (k.Equals("EnableRxTranslation", StringComparison.OrdinalIgnoreCase)
						|| k.Equals("EnableTxTranslation", StringComparison.OrdinalIgnoreCase))
						&& v.Equals("true", StringComparison.OrdinalIgnoreCase);
				})
				.Select(l => l.Trim())
				.ToList();
			Check(open.Count == 0,
				"case 06/07 the deployed bin/settings.ini opens no translation gate" + (open.Count == 0 ? string.Empty : " (found: " + string.Join(", ", open) + ")"));
		}

		// Every register row is inert data by construction; one live permission would make the whole
		// offline evidence story a runtime one.
		Check(LoginPathRegister.All.Count == 28
			&& LoginPathRegister.All.Count(d => d.Direction == ProtocolDirection.Rx) == 21
			&& LoginPathRegister.All.Count(d => d.Direction == ProtocolDirection.Tx) == 7,
			"case 03 the evidence register still holds 28 rows (21 RX / 7 TX), i.e. nothing was quietly added to widen this increment");
		Check(LoginPathRegister.All.All(d => !d.ActivationPermission),
			"case 03 every register descriptor still has ActivationPermission=false");
		ProtocolMappingDescriptor live = Reg(ProtocolDirection.Rx, "eServer_LIVE_MSG");
		Check(live.RawWire == Wire && live.Logical == Logical
			&& live.Evidence == EvidenceClass.CaptureConfirmed && live.Body == BodyStatus.BodyVerified
			&& live.Collision == CollisionStatus.WireCrossing && !live.ActivationPermission,
			"case 03 the register's LIVE_MSG row is still CaptureConfirmed / BodyVerified / WireCrossing / unpermitted, exactly as inherited");
	}

	/// <summary>Cases 01, 02, 15: a temporary one-member resolver, and what production does instead.</summary>
	private static void SectionB()
	{
		Console.WriteLine("--- B: the proposed mapping inside a throwaway resolver (cases 01, 02, 15) ---");

		bool applied;

		// case 01 — the only place this mapping exists as an active resolver is this local variable.
		OpcodeRxResolver temp = new OpcodeRxResolver(true, new[] { P(Wire, Logical) });
		ushort resolved = temp.Resolve(Wire, out applied);
		Check(resolved == Logical && applied,
			string.Format("case 01 a temporary enabled RX resolver holding only (1761,1129) resolves 1761 to {0} and reports mapping_applied=true", Logical));
		Check(temp.Enabled && temp.Count == 1,
			"case 01 that temporary resolver is enabled and holds exactly one translation (test-local object, no production call site)");
		Check(R187237OpcodeTable.ApprovedRxEntries.Count == 0,
			"case 01 building it left the shipped approval list untouched at 0 entries");

		// case 02 — everything else still resolves to itself, including the numbers the reshuffle touches.
		ushort[] probe = { 1, 8, 10, 15, 17, 19, 217, 585, 685, 716, 780, 914, 1004, 1129, 1188, 1555, 1760, 1762, 2039, 2306, 4095 };
		Check(probe.All(v => temp.Resolve(v, out applied) == v && !applied),
			string.Format("case 02 the same resolver leaves all {0} other probed raw values untouched and reports mapping_applied=false for each", probe.Length));
		Check(temp.Resolve(Logical, out applied) == Logical && !applied,
			"case 02 resolve-once holds: feeding the OUTPUT 1129 back in does not chain, because 1129 is not a key in this map");

		// The chain and ambiguity guarantees are structural, not incidental — the constructor enforces them.
		bool threw = false;
		try { new OpcodeRxResolver(true, new[] { P(Wire, Logical), P(Logical, 585) }); }
		catch (ArgumentException) { threw = true; }
		Check(threw, "case 02 the resolver constructor still refuses 1761->1129 co-activated with 1129->585 (chain guard)");
		threw = false;
		try { new OpcodeRxResolver(true, new[] { P(Wire, Logical), P(Wire, 585) }); }
		catch (ArgumentException) { threw = true; }
		Check(threw, "case 02 the resolver constructor still refuses one raw wire with two different targets (DG-01 ambiguity)");

		// case 15 — what a connection actually runs today: gate closed, raw values pass straight through.
		OpcodeRxResolver off = new OpcodeRxResolver(false, new[] { P(Wire, Logical) });
		Check(off.Resolve(Wire, out applied) == Wire && !applied,
			"case 15 the same pair behind Enabled=false still returns raw 1761 and says mapping_applied=false");
		OpcodeRxResolver shipped = OpcodeRxResolver.FromManifest(false);
		Check(!shipped.Enabled && shipped.Count == 0 && shipped.Resolve(Wire, out applied) == Wire && !applied,
			"case 15 FromManifest(false) — the shipped RX construction — passes 1761 through with mapping_applied=false");
		ProtocolProfile profile = ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation);
		Check(profile.ProfileId == "R187237" && !profile.Rx.Enabled && !profile.Tx.Enabled
			&& profile.Rx.Resolve(Wire, out applied) == Wire && !applied
			&& profile.Tx.Resolve(Logical, out applied) == Logical && !applied,
			"case 15 the per-connection ProtocolProfile a real client gets today is pure passthrough in both directions");
	}

	/// <summary>Case 10: nothing here implies, requires or alters a TX mapping.</summary>
	private static void SectionC()
	{
		Console.WriteLine("--- C: the proposal is RX-only (case 10) ---");

		bool applied;
		OpcodeTxResolver tx = OpcodeTxResolver.FromManifest(Conf.EnableTxTranslation);
		Check(tx.Count == 0 && !tx.Enabled && tx.Resolve(Logical, out applied) == Logical && !applied,
			"case 10 the shipped TX resolver holds nothing and returns the server's own 1129 untouched");
		Check(LoginPathRegister.All.Count(d => d.Direction == ProtocolDirection.Tx && (d.RawWire == Wire || d.Logical == Logical)) == 0,
			"case 10 no register TX descriptor is about wire 1761 or logical 1129, so this proposal has no TX half to leak into");

		// The strongest form: an RX proposal that clears every gate still produces no TX resolver.
		ProtocolMappingDescriptor ok = Fx(ProtocolDirection.Rx, Wire, Logical, true, name: "Increment 10 RX-only control fixture");
		ActivationCandidateSet rxSet = Set(ProtocolDirection.Rx, new[] { ok });
		ActivationFactoryResult r = ActivationFactory.Activate(rxSet, Ledger(ProtocolDirection.Rx, new[] { ok }), AuthFor(rxSet));
		Check(r.ResolverConstructed && r.Rx != null && r.Tx == null
			&& r.Rx.Resolve(Wire, out applied) == Logical && applied,
			"case 10 a fully-gated RX activation yields an RX resolver and no TX resolver at all");
		Check(r.Verdict.Set.Direction == ProtocolDirection.Rx && r.Tx == null
			&& R187237OpcodeTable.ApprovedTxEntries.Count == 0 && Conf.EnableTxTranslation == false,
			"case 10 the shipped TX approval list and TX gate are unchanged by that construction");
	}

	/// <summary>Cases 11, 12, 13, 14: evidence, whole-set veto, chain, and the name-match bar.</summary>
	private static void SectionD()
	{
		Console.WriteLine("--- D: the gates Increment 10 would have to pass (cases 11, 12, 13, 14) ---");

		ProtocolMappingDescriptor live = Reg(ProtocolDirection.Rx, "eServer_LIVE_MSG");
		ProtocolMappingDescriptor gameSet = Reg(ProtocolDirection.Rx, "eServer_GAME_OPTION_SET_REQ");

		// The register row on its own IS admitted by the evidence ledger. That is the point: admission is
		// not permission, and permission is not authorization.
		AdmissionDecision liveDecision = Ledger(ProtocolDirection.Rx, new[] { live }).Single();
		Check(liveDecision.Status == AdmissionStatus.Admitted && liveDecision.EvidenceStatus == AdmissionStatus.Admitted,
			"case 11 the shipped LIVE_MSG descriptor is admitted by the catalog on its own evidence, body and collision facts");

		// case 11a — admitted but unpermitted and unauthorized: exactly the state Increment 10 is in now.
		ActivationCandidateSet gatedSet = Set(ProtocolDirection.Rx, new[] { live });
		ActivationFactoryResult gated = ActivationFactory.Activate(gatedSet, Ledger(ProtocolDirection.Rx, new[] { live }), null);
		Check(!gated.ResolverConstructed && gated.Rx == null && gated.Tx == null,
			"case 11 the real factory returns no resolver for the LIVE_MSG proposal (rejection cannot be partially applied)");
		Check(gated.HasCategory(ActivationFindingCategory.Permission)
			&& HasCode(gated.Findings, ActivationFactory.PermissionRequired),
			"case 11 the factory reports the missing per-member ActivationPermission on LIVE_MSG");
		Check(gated.HasCategory(ActivationFindingCategory.Authorization)
			&& HasCode(gated.Findings, ActivationFactory.AuthorizationRequired),
			"case 11 the factory reports the missing operator authorization bound to this exact snapshot");
		Check(!gated.HasCategory(ActivationFindingCategory.Evidence) && !gated.HasCategory(ActivationFindingCategory.Domain),
			"case 11 nothing else is wrong with LIVE_MSG: evidence and domain pass, so permission and authorization are the only gaps");
		Check(gated.Verdict.Accepted && gated.Verdict.ApprovedPairs.SequenceEqual(gatedSet.ResolverPairs),
			"case 11 the whole-set veto accepts this single-member proposal — acceptance alone activates nothing");

		// case 11b — an authorization that is not bound to THIS snapshot is a mismatch, not a formality.
		ActivationFactoryResult wrongAuth = ActivationFactory.Activate(gatedSet, Ledger(ProtocolDirection.Rx, new[] { live }),
			new OperatorActivationAuthorization(OperatorId, AuthRef, AG, OUTER, gatedSet.ScopeNamespaceId,
				ProtocolDirection.Rx, gatedSet.Provenance, new string('a', 64), gatedSet.Proposed.Count));
		Check(!wrongAuth.ResolverConstructed
			&& HasCode(wrongAuth.Findings, OperatorActivationAuthorization.FingerprintMismatch),
			"case 11 an authorization carrying a different candidate-set fingerprint is rejected, not rounded to a match");

		// case 11c — incomplete evidence: the sibling row whose body is still UNKNOWN.
		ActivationCandidateSet bodySet = Set(ProtocolDirection.Rx, new[] { gameSet });
		ActivationSetVerdict bodyVerdict = ActivationSetVeto.Evaluate(bodySet, Ledger(ProtocolDirection.Rx, new[] { gameSet }));
		Check(!bodyVerdict.Accepted && bodyVerdict.HasCategory(ActivationFindingCategory.Evidence)
			&& HasCode(bodyVerdict.Findings, ActivationSetVeto.MemberNotAdmitted)
			&& bodyVerdict.ApprovedPairs.Count == 0,
			"case 11 RX 1004->429 stays unadmitted on BodyStatus.Unknown and the veto refuses to approve it");

		// case 11d — an empty ledger is not a lenient ledger.
		ActivationSetVerdict noLedger = ActivationSetVeto.Evaluate(gatedSet);
		Check(!noLedger.Accepted && HasCode(noLedger.Findings, ActivationSetVeto.EvidenceUnavailable)
			&& noLedger.ApprovedPairs.Count == 0,
			"case 11 the pair-only veto form fails closed: no ledger means no evidence, not default acceptance");

		// case 12 — DG-03: one bad member condemns the whole proposal; there is no safe-subset fallback.
		ProtocolMappingDescriptor clean = Fx(ProtocolDirection.Rx, Wire, Logical, true, name: "Increment 10 DG-03 control fixture");
		ProtocolMappingDescriptor[] pair = { clean, gameSet };
		ActivationCandidateSet whole = Set(ProtocolDirection.Rx, pair);
		ActivationSetVerdict dg03 = ActivationSetVeto.Evaluate(whole, Ledger(ProtocolDirection.Rx, pair));
		Check(!dg03.Accepted && dg03.ApprovedPairs.Count == 0 && dg03.PermittedPairs.Count == 0,
			"case 12 a two-member set with one admitted and one unadmitted member approves zero pairs, not one");
		Check(dg03.EvaluatedPairs.SequenceEqual(whole.ResolverPairs)
			&& dg03.EvaluatedPairs.Count == 2 && dg03.EvaluatedPairs.Any(p => p.Key == Wire),
			"case 12 the rejected set still reports what was evaluated, so the operator sees the LIVE_MSG pair they did not get");
		Check(dg03.Findings.Count(f => f.Category == ActivationFindingCategory.Evidence) == 1
			&& dg03.Findings.All(f => f.Category != ActivationFindingCategory.Evidence || f.Pairs.Any(p => p.Key == 1004)),
			"case 12 the evidence finding names only the offending member; the good member is not silently repaired or dropped");
		ActivationFactoryResult dg03Factory = ActivationFactory.Activate(whole, Ledger(ProtocolDirection.Rx, pair), AuthFor(whole));
		Check(!dg03Factory.ResolverConstructed && dg03Factory.Rx == null && dg03Factory.Tx == null,
			"case 12 the factory hands back no resolver for a set whose veto rejected part of it");

		// case 13 — the chain the register already documents, using the shipped TX descriptors.
		ProtocolMappingDescriptor avatarAck = Reg(ProtocolDirection.Tx, "eServer_GET_AVATAR_ACK");
		ProtocolMappingDescriptor divination = Reg(ProtocolDirection.Tx, "eServer_Divination_CHECK_FREE_ASK");
		Check(avatarAck.RawWire == 71 && avatarAck.Logical == 1555 && divination.RawWire == 914 && divination.Logical == 71,
			"case 13 the shipped TX rows are GET_AVATAR_ACK (71,1555) and Divination_CHECK_FREE_ASK (914,71), which project to 1555->71 and 71->914");
		ActivationCandidateSet txChain = Set(ProtocolDirection.Tx, new[] { avatarAck, divination });
		ActivationSetVerdict txVerdict = ActivationSetVeto.Evaluate(txChain, Ledger(ProtocolDirection.Tx, new[] { avatarAck, divination }));
		Check(!txVerdict.Accepted && txVerdict.HasCategory(ActivationFindingCategory.ChainRisk)
			&& HasCode(txVerdict.Findings, ActivationSetVeto.ChainRisk) && txVerdict.ApprovedPairs.Count == 0,
			"case 13 the two-member TX set carrying the 914/71 conflict is rejected by DG-03 and approves nothing");
		Check(txVerdict.Findings.Any(f => f.Category == ActivationFindingCategory.ChainRisk
			&& f.Pairs.Count == 2 && f.Pairs.Any(p => p.Key == 1555 && p.Value == 71) && f.Pairs.Any(p => p.Key == 71 && p.Value == 914)),
			"case 13 the chain finding names both halves, because both would have been co-activated");
		Check(ActivationSetVeto.Chains(txChain.ResolverPairs).Count == 1,
			"case 13 Chains() reports exactly one chain over that proposal — the rule is the resolver constructors' own predicate");

		// The same rule must fire on a set whose evidence is spotless, so it cannot be argued away as
		// "those rows were weak anyway".
		ProtocolMappingDescriptor[] idealChain =
		{
			Fx(ProtocolDirection.Rx, 100, 200, true, name: "Increment 10 chain fixture upstream", evidenceRef: "evidence:task13-increment10-chain-up"),
			Fx(ProtocolDirection.Rx, 200, 300, true, name: "Increment 10 chain fixture downstream", evidenceRef: "evidence:task13-increment10-chain-down"),
		};
		ActivationCandidateSet ideal = Set(ProtocolDirection.Rx, idealChain);
		ActivationSetVerdict idealVerdict = ActivationSetVeto.Evaluate(ideal, Ledger(ProtocolDirection.Rx, idealChain));
		Check(OnlyCategory(idealVerdict, ActivationFindingCategory.ChainRisk, ActivationSetVeto.ChainRisk),
			"case 13 a fully admitted, fully permitted, authorized-shaped chain is rejected for the chain alone and nothing else");
		Check(!ActivationFactory.Activate(ideal, Ledger(ProtocolDirection.Rx, idealChain), AuthFor(ideal)).ResolverConstructed,
			"case 13 the factory will not construct a resolver for that chain either");

		// case 14 — the evidence bar is the evidence class, not the number or the name.
		Check(Logical == 1129 && Wire == 1761, "case 14 the numbers under test are the client wire 1761 and this server's own eServer_LIVE_MSG value");
		ProtocolMappingDescriptor relabelled = new ProtocolMappingDescriptor(live.Process, live.Namespace, live.Direction,
			live.RawWire, live.Logical, live.PacketName, live.EvidenceRef, EvidenceClass.NameMatched,
			live.Body, live.Collision, live.ActivationPermission);
		AdmissionDecision downgraded = Ledger(ProtocolDirection.Rx, new[] { relabelled }).Single();
		Check(downgraded.Status == AdmissionStatus.Candidate && downgraded.EvidenceStatus == AdmissionStatus.Candidate
			&& downgraded.Reason == "name match alone is insufficient",
			"case 14 the identical LIVE_MSG row re-labelled NameMatched is a Candidate, never Admitted");
		ActivationSetVerdict downgradedVerdict = ActivationSetVeto.Evaluate(
			Set(ProtocolDirection.Rx, new[] { relabelled }), Ledger(ProtocolDirection.Rx, new[] { relabelled }));
		Check(!downgradedVerdict.Accepted && downgradedVerdict.HasCategory(ActivationFindingCategory.Evidence)
			&& downgradedVerdict.ApprovedPairs.Count == 0,
			"case 14 the veto rejects that set on evidence, so the same numbers with weaker evidence cannot be approved");
		// A name match carrying a permission flag is still not evidence — permission never back-fills class.
		ProtocolMappingDescriptor permittedNameOnly = new ProtocolMappingDescriptor(live.Process, live.Namespace, live.Direction,
			live.RawWire, live.Logical, live.PacketName, live.EvidenceRef, EvidenceClass.NameMatched,
			live.Body, live.Collision, true);
		Check(Ledger(ProtocolDirection.Rx, new[] { permittedNameOnly }).Single().Status != AdmissionStatus.Admitted,
			"case 14 granting ActivationPermission to a NameMatched row does not promote its evidence class");
		ProtocolMappingDescriptor[] nameOnly = LoginPathRegister.All
			.Where(d => d.Evidence == EvidenceClass.NameMatched && d.Direction == ProtocolDirection.Rx)
			.ToArray();
		Check(LoginPathRegister.All.Count(d => d.Evidence == EvidenceClass.NameMatched) == 10 && nameOnly.Length == 8
			&& Ledger(ProtocolDirection.Rx, nameOnly).Count == 8
			&& Ledger(ProtocolDirection.Rx, nameOnly).All(x => x.Status != AdmissionStatus.Admitted),
			"case 14 the register holds 10 NameMatched rows (8 of them RX) and not one of them reaches the admission bar (NAME_MATCHED is never promoted)");
	}

	/// <summary>Cases 08, 09 and the TASK 13 PART 2.5 rejected alternative, against the shipped guard.</summary>
	private static void SectionE()
	{
		Console.WriteLine("--- E: pre-login admission, read from the shipped guard (cases 08, 09 + the filter-only alternative) ---");

		string guard = GuardLine();
		Check(guard.Length > 0, "case 08 the shipped pre-login guard was located in " + ConnSource);
		bool applied;
		HashSet<ushort> allow = PreLoginAllowlist();
		Check(allow.Count == 11,
			string.Format("case 08 the guard enumerates 11 opcodes on the RESOLVED basis (parsed {0}: {1})", allow.Count, string.Join(",", allow.OrderBy(v => v))));

		// The guard must stay on the resolved basis; that ordering is the whole design.
		string source = Source(ConnSource);
		int capture = source.IndexOf("ushort wire = num;", StringComparison.Ordinal);
		int resolve = source.IndexOf("num = Profile.Rx.Resolve(wire, out rxMappingApplied);", StringComparison.Ordinal);
		int guardAt = source.IndexOf(guard, StringComparison.Ordinal);
		Check(capture > 0 && resolve > capture && guardAt > resolve,
			"case 08 the shipped order is capture-wire, then resolve-once, then the pre-login guard, so the guard sees a translated value");
		// Every exclusion clause has to be on the resolved value. Counting the clauses against the names
		// they cite (rather than a remembered constant) keeps the check honest if the list is edited.
		int clauses = Regex.Matches(guard, @"\bnum\s*!=\s*\(ushort\)Opcodes\.").Count;
		int named = Allowed.Matches(guard).Count;
		Check(clauses == named && clauses == 11 && Regex.Matches(guard, @"\bwire\s*!=").Count == 0,
			string.Format("case 08 the guard is {0} clauses, every one of them on the resolved value and none on the raw wire", clauses));

		// case 08 — with the proposed mapping active, the keepalive reaches the dispatcher.
		OpcodeRxResolver temp = new OpcodeRxResolver(true, new[] { P(Wire, Logical) });
		ushort wouldBe = temp.Resolve(Wire, out applied);
		Check(wouldBe == Logical && applied && allow.Contains(Logical),
			string.Format("case 08 under the proposed one-member mapping, raw 1761 resolves to {0} and the shipped guard admits it pre-login", Logical));
		Check((ushort)Opcodes.eServer_LIVE_MSG == 1129,
			"case 08 the admitted value is the enum the LIVE_MSG dispatch case is written against");
		// Two sequential switches sit on the same value; only the second is the dispatcher. Indentation
		// tells the dispatcher's own default: from the nested defaults deeper inside its case bodies.
		string dispatch = source.Substring(source.LastIndexOf("switch ((Opcodes)num)", StringComparison.Ordinal));
		int liveAt = dispatch.IndexOf("\n\t\t\t\tcase Opcodes.eServer_LIVE_MSG:", StringComparison.Ordinal);
		int defaultAt = dispatch.IndexOf("\n\t\t\t\tdefault:", StringComparison.Ordinal);
		Check(liveAt > 0 && defaultAt > liveAt,
			"case 08 an admitted 1129 has its own case label in the dispatcher and reaches it before the default branch");
		if (liveAt <= 0)
		{
			Console.WriteLine("SKIP case 08 LIVE_MSG case body (the label itself is gone; the check above already reports it)");
			return;
		}
		string liveCase = dispatch.Substring(liveAt);
		liveCase = liveCase.Substring(0, liveCase.IndexOf("break;", StringComparison.Ordinal) + 6);
		Check(liveCase.Contains("LastPingTime") && liveCase.Contains("Utility.CurrentTimeMilliseconds()") && !liveCase.Contains("Read"),
			"case 08 that case body refreshes LastPingTime from the clock and reads no payload, which is all a keepalive needs");

		// case 09 — the identity login family must survive the same temporary map untouched.
		ushort[] identityPreLogin = { 1, 8, 10, 15, 17 };
		Check(identityPreLogin.All(v => R187237OpcodeTable.All.Any(e => e.RawWire == v && e.Logical == v && e.Identity)),
			"case 09 each pre-login login-family value is an identity row in the manifest, so translation cannot move it");
		Check(identityPreLogin.All(v => allow.Contains(v) && temp.Resolve(v, out applied) == v && !applied),
			"case 09 all five are still in the shipped guard and still resolve to themselves through the proposed resolver");
		ushort[] stillWhitelisted = { 1, 8, 10, 15, 17, 19, 685, 716, 1129, 1188, 2039 };
		Check(stillWhitelisted.All(allow.Contains),
			"case 09 every opcode the guard named before this increment is still named by it — the allowlist did not narrow");

		// PART 2.5 — why "just add 1761 to the pre-login filter" is not a fix, stated as a regression.
		Check(!allow.Contains(Wire),
			"case 15 / 2.5 raw 1761 is NOT in the shipped guard, which is why today's R187237 keepalive is dropped before dispatch");
		Check(Enum.IsDefined(typeof(Opcodes), (int)Wire) == false,
			string.Format("case 15 / 2.5 {0} is not a value of this server's Opcodes enum at all, so admitting it pre-login feeds the dispatcher a number with no case", Wire));
		OpcodeRxResolver shipped = OpcodeRxResolver.FromManifest(false);
		Check(!allow.Contains(shipped.Resolve(Wire, out applied)),
			"case 15 with the shipped gate closed the resolved value stays 1761 and the guard rejects it — the current defect, pinned so a silent change is visible");

		string defaultBranch = defaultAt > 0 ? dispatch.Substring(defaultAt) : dispatch;
		int logOutAt = defaultBranch.IndexOf("case Opcodes.eServer_LOG_OUT_REQ:", StringComparison.Ordinal);
		defaultBranch = logOutAt > 0 ? defaultBranch.Substring(0, logOutAt) : defaultBranch;
		Check(defaultBranch.Contains("PackedAckMap.TrySendEmptyAck(this, num")
			&& defaultBranch.Contains("LobbyUnhandledHandle.TryHandle(this, num")
			&& defaultBranch.Contains("if (!CurrentAccount.isLogin)") && defaultBranch.Contains("DDOS_Filter(IP, 2)"),
			"case 15 / 2.5 an admitted-but-unknown number lands in default:, where both catch-all shims now see the resolved opcode (basis fixed in Increment 11) and the dispatcher still charges the IP a DDOS strike pre-login");

		// The guard's whole body is a log line and a return: a drop, not a delay, and not a ban either.
		string[] lines = ConnLines();
		int guardAt2 = LineWith(lines, "if (!CurrentAccount.isLogin && num !=");
		string block = guardAt2 < 0 ? string.Empty : string.Join("\n", lines.Skip(guardAt2).Take(5));
		Check(block.Contains("Log.Warning(\"Pre-login opcode {0} bytes {1} ip:{2}\", num, data.Length, IP);")
			&& block.Contains("return;")
			&& !block.Contains("DDOS_Filter") && !block.Contains("Disconnect") && !block.Contains("SendAsync"),
			"case 15 / 2.5 the guard's only action on a rejected pre-login frame is a warning naming the resolved value and a return");
		Check(!block.Contains("ProtocolDump"),
			"case 15 / 2.5 the rejection happens after the capture call, so the dropped keepalive is already recorded with mapping_applied=false");
	}

	/// <summary>Case 11/15 dormancy: the production tree still contains no path from a socket to these gates.</summary>
	private static void SectionF()
	{
		Console.WriteLine("--- F: dormancy of the shipped tree (no production call site, no opened gate) ---");

		List<string> callers = new List<string>();
		foreach (string file in Directory.GetFiles(Path.Combine(_repoRoot, "AgentServer"), "*.cs", SearchOption.AllDirectories))
		{
			if (Path.GetFileName(file) == "ActivationFactory.cs") continue;
			string text = File.ReadAllText(file);
			if (text.Contains("ActivationFactory.Activate") || text.Contains("ActivationFactoryResult"))
			{
				callers.Add(file.Substring(_repoRoot.Length + 1).Replace('\\', '/'));
			}
		}
		Check(callers.Count == 0,
			"dormancy: no shipped AgentServer source outside ActivationFactory.cs itself references the factory"
				+ (callers.Count == 0 ? string.Empty : " (found: " + string.Join(", ", callers) + ")"));

		string conn = Source(ConnSource);
		Check(!conn.Contains("ActivationFactory") && !conn.Contains("ActivationCandidateSet") && !conn.Contains("MappingAdmissionCatalog"),
			"dormancy: ClientConnection.cs still builds no candidate set, runs no catalog and calls no factory");
		Check(conn.Contains("Profile.Rx.Resolve(wire, out rxMappingApplied)")
			&& Regex.Matches(conn, @"\bProfile\.Rx\.Resolve").Count == 1 && Regex.Matches(conn, @"\bProfile\.Tx\.Resolve").Count == 1,
			"dormancy: the connection still resolves RX exactly once at the boundary, with no added fallback route");

		string manifest = Source(ManifestSource);
		string rxLine = manifest.Split('\n').First(l => l.Contains("ApprovedRxEntries ="));
		string txLine = manifest.Split('\n').First(l => l.Contains("ApprovedTxEntries ="));
		Check(rxLine.Contains("new List<KeyValuePair<ushort, ushort>>().AsReadOnly()")
			&& txLine.Contains("new List<KeyValuePair<ushort, ushort>>().AsReadOnly()"),
			"dormancy: both shipped approval lists are still literal empty constructions in " + ManifestSource);
		string factory = Source(FactorySource);
		Check(factory.Contains("Rx = resolverConstructed ? rx : null") && factory.Contains("Tx = resolverConstructed ? tx : null"),
			"dormancy: ActivationFactoryResult still nulls both resolvers on rejection");

		// The gates Increment 10 would need, stated as the four separate facts that are all still false.
		Check(R187237OpcodeTable.ApprovedRxEntries.Count == 0 && Conf.EnableRxTranslation == false
			&& LoginPathRegister.All.All(d => !d.ActivationPermission)
			&& !conn.Contains("ActivationFactory"),
			"dormancy: no approval entry, no open gate, no permission flag and no call site — all four are still missing, so nothing about LIVE_MSG is active");
	}

	// ------------------------------------------------------------------------------- main

	private static void Main(string[] args)
	{
		Console.WriteLine("Task 13 Increment 10 — LIVE_MSG (R187237 wire 1761 -> logical 1129) activation acceptance");
		Console.WriteLine("offline: no client, no server, no socket, no packet on a wire, no gate opened, no file written");
		Console.WriteLine();
		if (args != null && args.Length > 0 && args[0] == "--selfcheck-baseline")
		{
			Console.WriteLine("baseline probe: shipped RX approval count=" + R187237OpcodeTable.ApprovedRxEntries.Count
				+ " enableRx=" + Conf.EnableRxTranslation + " manifest=" + R187237OpcodeTable.All.Count);
			Environment.Exit(0);
			return;
		}
		_repoRoot = Directory.GetCurrentDirectory();
		if (!File.Exists(Path.Combine(_repoRoot, ConnSource)))
		{
			Console.WriteLine("FATAL: run this from the repository root; " + ConnSource + " is not where it should be");
			Environment.Exit(2);
			return;
		}
		SectionA();
		SectionB();
		SectionC();
		SectionD();
		SectionE();
		SectionF();
		Console.WriteLine();
		Console.WriteLine(_failed == 0
			? string.Format("INCREMENT 10 LIVE_MSG ACTIVATION ACCEPTANCE PASSED ({0} checks)", _checks)
			: string.Format("INCREMENT 10 LIVE_MSG ACTIVATION ACCEPTANCE FAILED: {0} of {1} checks", _failed, _checks));
		Console.WriteLine("NOTE: synthetic verification only. It proves the gates behave as specified and that nothing shipped is");
		Console.WriteLine("      active; it does not prove R187237 client compatibility, which needs an authorized live client test.");
		Environment.Exit(_failed == 0 ? 0 : 1);
	}
}

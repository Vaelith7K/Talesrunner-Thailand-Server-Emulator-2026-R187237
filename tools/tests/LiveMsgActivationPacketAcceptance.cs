// Task 13 Increment 10 — armed-tree acceptance for the LIVE_MSG RX mapping (R187237 client wire 1761
// -> the server's logical eServer_LIVE_MSG, 1129).
//
// Increment 10 proposed that mapping while the shipped tree was dormant and its suite therefore proved
// dormancy. Task 13 Increment 24's OWNER AUTHORIZATION lifted that state and approved this pair
// alongside three other RX pairs and two TX pairs, so what has to be pinned now is not "nothing is
// active" but "exactly the authorized set is active and nothing else is". Every dormancy assertion
// below is therefore replaced by a set comparison against the authorization — handed in as flags by
// tools/approved_activation_set.js --flags and never copied into this file — which is a narrower and
// stronger claim, not a weaker one. Absent or malformed flags fail the run closed.
//
// Offline only. No client, no server, no socket, no login, no packet placed on a wire, no database,
// no real capture. This suite opens no gate, adds no approval entry, grants no permission and writes
// no file; the armed state it measures is the shipped tree's, not one it produced.
// The suite compiles the REAL shipped resolver, candidate set, whole-set veto, admission catalog,
// activation factory, register, manifest, profile and Conf, and drives them with inputs built inside
// this file. Every translating resolver it produces is a local object discarded when the assertion
// returns; it is not reachable from ClientConnection, is not stored on a profile and cannot outlive
// the call.
//
// This suite deliberately never writes a production file. It reads shipped sources as TEXT and asserts
// against what they literally say, so "the armed set is exactly this" is a measured fact rather than an
// assumption restated from a report. If someone widens or narrows an approval list, opens a gate the
// owner did not authorize, permits a descriptor outside the authorized set, drops LIVE_MSG from the
// pre-login allowlist or wires the factory into the connection path, a check here turns red.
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

	/// <summary>
	/// The register rows that carry activation permission, in the flags' own direction:raw:logical shape.
	/// Compared against AuthorizationArgs.PermittedText(), so "exactly the rows the owner named and no
	/// other" is measured from the shipped register rather than remembered here.
	/// </summary>
	private static string PermittedRegisterText()
	{
		List<string> items = LoginPathRegister.All.Where(d => d.ActivationPermission)
			.Select(d => d.Direction + ":" + d.RawWire + ":" + d.Logical).ToList();
		items.Sort(StringComparer.Ordinal);
		return items.Count == 0 ? "(none)" : string.Join(" ", items.ToArray());
	}

	/// <summary>The KeyValuePair literals written on one source line, as sorted "raw->logical" text.</summary>
	private static string PairLiteralText(string line)
	{
		List<string> items = Regex.Matches(line, @"new\s+KeyValuePair<\s*ushort\s*,\s*ushort\s*>\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)")
			.Cast<Match>().Select(m => m.Groups[1].Value + "->" + m.Groups[2].Value).ToList();
		items.Sort(StringComparer.Ordinal);
		return items.Count == 0 ? "(empty)" : string.Join(" ", items.ToArray());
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
		Check(total == 735 && identity == 102 && total - identity == 633,
			string.Format("case 03 the name-keyed manifest is still 735 rows = 102 identity + 633 reshuffled (actual {0} = {1} + {2})",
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

		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx),
			"case 04 the shipped runtime RX approval list ApprovedRxEntries is exactly the authorized set ["
				+ AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + "]");
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"case 05 the shipped runtime TX approval list ApprovedTxEntries is exactly the authorized set ["
				+ AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + "]");
		// Increment 10 could only ask that NOTHING mention 1761/1129. The owner approved this pair, so the
		// claim is now the one that always mattered: this pair IS on the list, and no excluded pair is.
		Check(AuthorizationArgs.Contains(R187237OpcodeTable.ApprovedRxEntries, Wire, Logical),
			"case 04 the shipped RX approval list carries the LIVE_MSG pair 1761->1129 that Increment 10 proposed");
		Check(!AuthorizationArgs.ExcludedRx.Any(ex => AuthorizationArgs.ContainsKey(R187237OpcodeTable.ApprovedRxEntries, ex.Key)),
			"case 04 no section 4 RX exclusion raw (" + string.Join(", ", AuthorizationArgs.ExcludedRx.Select(ex => ex.Key.ToString()).ToArray())
				+ ") is a key on the shipped RX approval list at all");
		Check(!AuthorizationArgs.ExcludedTx.Any(ex => AuthorizationArgs.ContainsKey(R187237OpcodeTable.ApprovedTxEntries, ex.Key)),
			"case 05 no section 4 TX exclusion logical (" + AuthorizationArgs.Text(AuthorizationArgs.ExcludedTx)
				+ ") is a key on the shipped TX approval list at all");
		Check(!R187237OpcodeTable.ApprovedTxEntries.Any(p => p.Key == Wire || p.Value == Logical),
			"case 05 no shipped TX approval mentions 1761 or 1129 — LIVE_MSG still has no TX half");

		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate,
			"case 06 the compiled default of Conf.EnableRxTranslation is the authorized " + AuthorizationArgs.RxGate);
		Check(Conf.EnableTxTranslation == AuthorizationArgs.TxGate,
			"case 07 the compiled default of Conf.EnableTxTranslation is the authorized " + AuthorizationArgs.TxGate);
		Check(Conf.ClientProfileId == "R187237", "case 06/07 the selected profile is still R187237, so the gates are being read for the right client");

		// Form1.cs:646-649 re-reads both gates out of the deployed ini on every start and a missing key
		// forces false, so this file — not the compiled default — decides what a running server does.
		// Its absence stays legal (untracked build output); a gate key that contradicts the authorization
		// is not. Only the two gate keys are ever opened, and only their names and bools are ever printed.
		string ini = Path.Combine(_repoRoot, "bin" + Path.DirectorySeparatorChar + "settings.ini");
		if (!File.Exists(ini))
		{
			Check(true, "case 06/07 no bin/settings.ini is present in this checkout, so the compiled defaults — which are the authorized ones — stand");
		}
		else
		{
			bool rxSeen = false, txSeen = false, rxVal = false, txVal = false;
			foreach (string l in File.ReadAllLines(ini).Select(x => x.Trim())
				.Where(x => x.Length > 0 && !x.StartsWith("#") && !x.StartsWith(";") && x.Contains("=")))
			{
				string k = l.Substring(0, l.IndexOf('=')).Trim();
				string v = l.Substring(l.IndexOf('=') + 1).Trim();
				if (k.Equals("EnableRxTranslation", StringComparison.OrdinalIgnoreCase)) { rxSeen = true; bool.TryParse(v, out rxVal); }
				else if (k.Equals("EnableTxTranslation", StringComparison.OrdinalIgnoreCase)) { txSeen = true; bool.TryParse(v, out txVal); }
			}
			Check(rxSeen && txSeen && rxVal == AuthorizationArgs.RxGate && txVal == AuthorizationArgs.TxGate,
				"case 06/07 the deployed bin/settings.ini carries both gate keys and opens exactly the authorized gates (rx:"
					+ (rxSeen ? rxVal.ToString() : "key absent") + ", tx:" + (txSeen ? txVal.ToString() : "key absent")
					+ "; the authorization says rx:" + AuthorizationArgs.RxGate + ", tx:" + AuthorizationArgs.TxGate + ")");
		}

		// Every register row is inert data by construction; permission is now per-row and comes from the
		// owner's predicate, so the honest claim is the membership of the permitted set, not its emptiness.
		// The population is the register as Increment 10 found it plus exactly the pairs each later
		// authorization named, carried by --additions-rx / --additions-tx; a descriptor added for anything
		// else has to make this row red.
		Check(LoginPathRegister.All.Count == 28 + AuthorizationArgs.AdditionsRx.Count + AuthorizationArgs.AdditionsTx.Count
			&& LoginPathRegister.All.Count(d => d.Direction == ProtocolDirection.Rx) == 21 + AuthorizationArgs.AdditionsRx.Count
			&& LoginPathRegister.All.Count(d => d.Direction == ProtocolDirection.Tx) == 7 + AuthorizationArgs.AdditionsTx.Count,
			string.Format("case 03 the evidence register holds its Increment-10 population plus exactly the authorized additions ({0} rows = {1} RX / {2} TX, additions {3} / {4})",
				LoginPathRegister.All.Count, LoginPathRegister.All.Count(d => d.Direction == ProtocolDirection.Rx),
				LoginPathRegister.All.Count(d => d.Direction == ProtocolDirection.Tx),
				AuthorizationArgs.Text(AuthorizationArgs.AdditionsRx), AuthorizationArgs.Text(AuthorizationArgs.AdditionsTx)));
		Check(PermittedRegisterText() == AuthorizationArgs.PermittedText(),
			string.Format("case 03 the register's permission set is exactly the authorized {0} [{1}]",
				AuthorizationArgs.Permitted.Count, PermittedRegisterText()));
		Check(LoginPathRegister.All.Count(d => d.ActivationPermission) == AuthorizationArgs.Permitted.Count
			&& LoginPathRegister.All.Count(d => !d.ActivationPermission) == LoginPathRegister.All.Count - AuthorizationArgs.Permitted.Count,
			string.Format("case 03 {0} of the register's {1} descriptors carry permission and the other {2} still do not",
				AuthorizationArgs.Permitted.Count, LoginPathRegister.All.Count, LoginPathRegister.All.Count - AuthorizationArgs.Permitted.Count));
		List<ProtocolMappingDescriptor> excludedRows = LoginPathRegister.All
			.Where(d => d.Direction == ProtocolDirection.Rx
				&& AuthorizationArgs.ExcludedRx.Any(ex => ex.Key == d.RawWire && (ex.Value == 0 || ex.Value == d.Logical)))
			.ToList();
		Check(excludedRows.Count > 0 && excludedRows.All(d => !d.ActivationPermission),
			"case 03 every register row naming a section 4 RX exclusion (" + excludedRows.Count
				+ " of them: " + string.Join(", ", excludedRows.Select(d => d.RawWire + "->" + d.Logical).ToArray())
				+ ") still carries no activation permission");
		ProtocolMappingDescriptor live = Reg(ProtocolDirection.Rx, "eServer_LIVE_MSG");
		Check(live.RawWire == Wire && live.Logical == Logical
			&& live.Evidence == EvidenceClass.CaptureConfirmed && live.Body == BodyStatus.BodyVerified
			&& live.Collision == CollisionStatus.WireCrossing
			&& live.ActivationPermission == AuthorizationArgs.Contains(AuthorizationArgs.ApprovedRx, Wire, Logical),
			"case 03 the register's LIVE_MSG row is still CaptureConfirmed / BodyVerified / WireCrossing, and its permission flag equals the authorization [" + live.ActivationPermission + "]");
	}

	/// <summary>Cases 01, 02, 15: a temporary one-member resolver, and what production does instead.</summary>
	private static void SectionB()
	{
		Console.WriteLine("--- B: the mapping inside a throwaway resolver, and the armed shipped construction (cases 01, 02, 15) ---");

		bool applied;

		// Snapshot the shipped lists first, so "this suite changed nothing" is a measured before/after
		// rather than a remembered count.
		string shippedRxBefore = AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries);
		string shippedTxBefore = AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries);

		// case 01 — the only place a ONE-member resolver exists is this local variable; the shipped list
		// is the four-member authorized one, and building this must not touch it.
		OpcodeRxResolver temp = new OpcodeRxResolver(true, new[] { P(Wire, Logical) });
		ushort resolved = temp.Resolve(Wire, out applied);
		Check(resolved == Logical && applied,
			string.Format("case 01 a temporary enabled RX resolver holding only (1761,1129) resolves 1761 to {0} and reports mapping_applied=true", Logical));
		Check(temp.Enabled && temp.Count == 1,
			"case 01 that temporary resolver is enabled and holds exactly one translation (test-local object, no production call site)");
		Check(AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) == shippedRxBefore
			&& AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) == shippedTxBefore
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"case 01 building it left both shipped approval lists byte-for-byte untouched (rx [" + shippedRxBefore
				+ "] / tx [" + shippedTxBefore + "]), and they are still exactly the authorized sets");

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

		// case 15 — what a connection actually runs. Since Increment 24 the shipped construction is armed,
		// so the honest claim comes in two halves: the gate is what keeps the authorized lists inert, and
		// with the gate as shipped the authorized pairs move and nothing else does.
		OpcodeRxResolver off = new OpcodeRxResolver(false, new[] { P(Wire, Logical) });
		Check(off.Resolve(Wire, out applied) == Wire && !applied,
			"case 15 the same pair behind Enabled=false still returns raw 1761 and says mapping_applied=false");
		OpcodeRxResolver gateClosed = OpcodeRxResolver.FromManifest(false);
		Check(!gateClosed.Enabled && gateClosed.Count == AuthorizationArgs.ApprovedRx.Count
			&& gateClosed.Resolve(Wire, out applied) == Wire && !applied,
			"case 15 FromManifest(false) over the shipped lists passes 1761 through with mapping_applied=false even though it now holds "
				+ gateClosed.Count + " pairs — the gate alone keeps an armed list inert");
		OpcodeRxResolver shipped = OpcodeRxResolver.FromManifest(Conf.EnableRxTranslation);
		Check(shipped.Enabled && shipped.Count == AuthorizationArgs.ApprovedRx.Count
			&& shipped.Resolve(Wire, out applied) == Logical && applied,
			"case 15 FromManifest(Conf.EnableRxTranslation) — the shipped RX construction — resolves 1761 to " + Logical
				+ " with mapping_applied=true over exactly " + shipped.Count + " authorized pairs");
		Check(AuthorizationArgs.ExcludedRx.All(ex => shipped.Resolve(ex.Key, out applied) == ex.Key && !applied),
			"case 15 and the same shipped construction leaves every section 4 exclusion raw ("
				+ string.Join(", ", AuthorizationArgs.ExcludedRx.Select(ex => ex.Key.ToString()).ToArray()) + ") the number it arrived with");
		ProtocolProfile profile = ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation);
		Check(profile.ProfileId == "R187237" && profile.Rx.Enabled && profile.Tx.Enabled
			&& profile.Rx.Count == AuthorizationArgs.ApprovedRx.Count && profile.Tx.Count == AuthorizationArgs.ApprovedTx.Count
			&& profile.Rx.Resolve(Wire, out applied) == Logical && applied
			&& AuthorizationArgs.ApprovedTx.All(p => profile.Tx.Resolve(p.Key, out applied) == p.Value && applied),
			"case 15 the per-connection ProtocolProfile a real client gets today is the authorized one: both gates open, "
				+ profile.Rx.Count + " RX and " + profile.Tx.Count + " TX pairs, 1761->" + Logical + " inbound and every approved TX pair outbound");
		Check(AuthorizationArgs.ExcludedRx.All(ex => profile.Rx.Resolve(ex.Key, out applied) == ex.Key && !applied)
			&& AuthorizationArgs.ExcludedTx.All(ex => profile.Tx.Resolve(ex.Key, out applied) == ex.Key && !applied),
			"case 15 that same profile translates nothing the owner excluded, in either direction");
	}

	/// <summary>Case 10: nothing here implies, requires or alters a TX mapping.</summary>
	private static void SectionC()
	{
		Console.WriteLine("--- C: the mapping is RX-only (case 10) ---");

		bool applied;
		string shippedTxBefore = AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries);
		bool txGateBefore = Conf.EnableTxTranslation;
		OpcodeTxResolver tx = OpcodeTxResolver.FromManifest(Conf.EnableTxTranslation);
		Check(tx.Enabled && tx.Count == AuthorizationArgs.ApprovedTx.Count
			&& tx.Resolve(Logical, out applied) == Logical && !applied
			&& !AuthorizationArgs.ApprovedTx.Any(p => p.Key == Logical || p.Value == Wire),
			"case 10 the shipped TX resolver holds exactly the authorized " + tx.Count + " pairs and still returns the server's own 1129 untouched");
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
			&& AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) == shippedTxBefore
			&& Conf.EnableTxTranslation == txGateBefore
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"case 10 the shipped TX approval list [" + shippedTxBefore + "] and TX gate (" + txGateBefore
				+ ") are unchanged by that construction, and still exactly the authorized set");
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

		// case 11a — admitted, and since Increment 24 permitted by the owner's predicate, but still not
		// authorized by an operator bound to this snapshot: the permission gap is gone, the authorization
		// gap was never the mapping's to close.
		ActivationCandidateSet gatedSet = Set(ProtocolDirection.Rx, new[] { live });
		ActivationFactoryResult gated = ActivationFactory.Activate(gatedSet, Ledger(ProtocolDirection.Rx, new[] { live }), null);
		Check(!gated.ResolverConstructed && gated.Rx == null && gated.Tx == null,
			"case 11 the real factory returns no resolver for the LIVE_MSG proposal (rejection cannot be partially applied)");
		Check(live.ActivationPermission == AuthorizationArgs.Contains(AuthorizationArgs.ApprovedRx, Wire, Logical)
			&& !gated.HasCategory(ActivationFindingCategory.Permission)
			&& !HasCode(gated.Findings, ActivationFactory.PermissionRequired),
			"case 11 the factory reports no permission gap on LIVE_MSG, because the owner's authorization is what its descriptor's permission flag now reads [" + live.ActivationPermission + "]");
		Check(gated.HasCategory(ActivationFindingCategory.Authorization)
			&& HasCode(gated.Findings, ActivationFactory.AuthorizationRequired),
			"case 11 the factory reports the missing operator authorization bound to this exact snapshot");
		Check(!gated.HasCategory(ActivationFindingCategory.Evidence) && !gated.HasCategory(ActivationFindingCategory.Domain),
			"case 11 nothing else is wrong with LIVE_MSG: evidence and domain pass, so an operator authorization is the only gap left");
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

		// case 08 — with the mapping active, the keepalive reaches the dispatcher. First the throwaway
		// one-member proof, then the claim Increment 24 made possible: the SHIPPED lists do it.
		OpcodeRxResolver temp = new OpcodeRxResolver(true, new[] { P(Wire, Logical) });
		ushort wouldBe = temp.Resolve(Wire, out applied);
		Check(wouldBe == Logical && applied && allow.Contains(Logical),
			string.Format("case 08 under a one-member mapping, raw 1761 resolves to {0} and the shipped guard admits it pre-login", Logical));
		OpcodeRxResolver armed = OpcodeRxResolver.FromManifest(Conf.EnableRxTranslation);
		ushort shippedBasis = armed.Resolve(Wire, out applied);
		Check(shippedBasis == Logical && applied && allow.Contains(shippedBasis),
			string.Format("case 08 on the shipped lists and the shipped gate, raw 1761 already resolves to {0} and the guard admits that value pre-login", Logical));
		Check(Enum.IsDefined(typeof(Opcodes), (int)shippedBasis) && !Enum.IsDefined(typeof(Opcodes), (int)Wire),
			"case 08 the value the guard sees is a member of this server's own enum while the raw wire is not, which is what makes the resolved basis the only one a dispatch case can be written against");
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
			"case 15 / 2.5 raw 1761 is NOT in the shipped guard, which is why the keepalive is admitted only through translation and never by its raw number");
		Check(Enum.IsDefined(typeof(Opcodes), (int)Wire) == false,
			string.Format("case 15 / 2.5 {0} is not a value of this server's Opcodes enum at all, so admitting it pre-login feeds the dispatcher a number with no case", Wire));
		OpcodeRxResolver gateClosed = OpcodeRxResolver.FromManifest(false);
		OpcodeRxResolver gateOpen = OpcodeRxResolver.FromManifest(true);
		Check(!allow.Contains(gateClosed.Resolve(Wire, out applied)) && allow.Contains(gateOpen.Resolve(Wire, out applied))
			&& Conf.EnableRxTranslation == AuthorizationArgs.RxGate,
			"case 15 the guard's verdict on 1761 turns on the gate alone: closed it stays 1761 and is rejected (the defect Increment 10 described), open — the authorized state — it becomes 1129 and is admitted");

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
			"case 15 / 2.5 the rejection happens after the capture call, so any frame the guard does drop is already recorded, with mapping_applied=false only for a raw nothing translated");
	}

	/// <summary>Case 11/15: what the shipped tree still does not do, and what the authorization armed.</summary>
	private static void SectionF()
	{
		Console.WriteLine("--- F: the gated path is still unwired; the shipped lists and gates are the authorized ones ---");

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
		string rxLiterals = PairLiteralText(rxLine);
		string txLiterals = PairLiteralText(txLine);
		Check(string.Equals(rxLiterals, AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx), StringComparison.Ordinal)
			&& string.Equals(txLiterals, AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx), StringComparison.Ordinal)
			&& !rxLine.Contains("new List<KeyValuePair<ushort, ushort>>().AsReadOnly()")
			&& !txLine.Contains("new List<KeyValuePair<ushort, ushort>>().AsReadOnly()"),
			"armed: both shipped approval lists are literal constructions of exactly the authorized pairs in " + ManifestSource
				+ " [rx: " + rxLiterals + "] [tx: " + txLiterals + "]");
		Check(!rxLiterals.Split(' ').Any(s => AuthorizationArgs.ExcludedRx.Any(ex => s == ex.Key + "->" + ex.Value || s == ex.Key + "->"))
			&& !txLiterals.Split(' ').Any(s => AuthorizationArgs.ExcludedTx.Any(ex => s == ex.Key + "->" + ex.Value)),
			"armed: no section 4 exclusion is written into either shipped approval list as a literal");
		string factory = Source(FactorySource);
		Check(factory.Contains("Rx = resolverConstructed ? rx : null") && factory.Contains("Tx = resolverConstructed ? tx : null"),
			"dormancy: ActivationFactoryResult still nulls both resolvers on rejection");

		// Increment 10 needed four separate things to be missing before LIVE_MSG could move. Three of them
		// are now present by the owner's decision; the fourth — a production call site for the gated
		// factory — is still absent, and that is what keeps activation a shipped-lists decision rather
		// than a per-connection proposal.
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx)
			&& Conf.EnableRxTranslation == AuthorizationArgs.RxGate && Conf.EnableTxTranslation == AuthorizationArgs.TxGate
			&& Reg(ProtocolDirection.Rx, "eServer_LIVE_MSG").ActivationPermission
				== AuthorizationArgs.Contains(AuthorizationArgs.ApprovedRx, Wire, Logical)
			&& !conn.Contains("ActivationFactory"),
			"armed / dormant: the approvals, both gates and the LIVE_MSG permission stand exactly as authorized, and the only"
				+ " thing still missing is a production call site — activation reaches the wire through Conf plus the shipped lists, never through ActivationFactory");
	}

	// ------------------------------------------------------------------------------- main

	private static void Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Console.WriteLine("Task 13 Increment 10 — LIVE_MSG (R187237 wire 1761 -> logical 1129) activation acceptance");
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine("1 ACCEPTANCE CASE(S) FAILED");
			Environment.Exit(1);
			return;
		}
		Console.WriteLine("Task 13 Increment 10 — LIVE_MSG (R187237 wire 1761 -> logical 1129) activation acceptance");
		Console.WriteLine("offline: no client, no server, no socket, no packet on a wire, no gate opened by this suite, no file written");
		Console.WriteLine("judged against the owner's authorization: rx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx)
			+ " / tx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx)
			+ " / gates rx:" + AuthorizationArgs.RxGate + " tx:" + AuthorizationArgs.TxGate
			+ " / permitted " + AuthorizationArgs.PermittedText());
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
		Console.WriteLine("NOTE: synthetic verification only. It proves the gates behave as specified and that the shipped tree is");
		Console.WriteLine("      armed with exactly the authorized set and nothing else; it does not prove R187237 client");
		Console.WriteLine("      compatibility, which needs an authorized live client test.");
		Environment.Exit(_failed == 0 ? 0 : 1);
	}
}

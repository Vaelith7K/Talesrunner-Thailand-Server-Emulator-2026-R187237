// Task 13 Increment 22 (built) / Increment 24 (authorized set) — candidate-set identity, resolver
// validation and source hashes for the consolidated owner activation decision (MASTER TASK section 7).
//
// WHY THIS EXISTS. Section 7 asks the decision packet to carry "exact candidate mappings and
// direction", "source hashes and digest" and "resolver validation". Three separate things, and the
// middle one had no home: ActivationCandidateSet.Digest is a real shipped type whose fingerprint is
// order-sensitive over every member field, but nothing outside its own acceptance suite had ever
// built a set for the Lobby proposal, so the packet could only have quoted a digest invented in
// prose. A digest typed into a report is not an identity — it has to come out of the code that
// computes it. This probe is that code path, run once per candidate population.
//
// THE SAME PROBE RUNS TWICE AGAINST TWO DIFFERENT TABLES. That is the point of the mode argument.
//   shipped — compiled against AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs as
//             it lives in the tree. Before Increment 24 that meant two empty approval lists; after it,
//             the authorized five RX and three TX pairs (Increment 24's four and two, plus the
//             character-creation pair authorized for Increment 25).
//   scratch — compiled against the scratch table that tools/scratch_activation_dryrun.js seeded with
//             scenario S9 (the authorized set) and then regenerated, i.e. the file the generator
//             itself produced. So the numbers below come from a carried-over activation, not from a
//             list hand-written here.
// Both runs read the same resolvers, the same register and the same ActivationCandidateSet. Every
// assertion is written against the AUTHORIZATION rather than against a remembered state, so the same
// source describes a dormant tree and an armed one and stays honest in both: a pair outside the
// authorized set fails in either mode, and a dormant tree is simply the empty case of that rule.
//
// WHAT THIS DOES NOT DO. It activates nothing: it opens no gate, writes no file and grants no
// permission, and no file in AgentServer references anything built here. The resolvers this probe
// translates through are locals inside single assertions. No client, no server, no socket, no packet,
// no login, no capture, no database, no Anti-Cheat, no credential.
//
// A pair reaching a resolver and resolving to a logical value proves the mapping is well-formed and
// boot-safe. It does not prove the client's Lobby works: the response bodies of 815 and 1555 are
// still unverified, and no check here claims otherwise.
//
// Compile and run with tools/run_increment24_scratch_dryrun.sh; exit 0 means all checks passed.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;

internal static class ScratchActivationProbe
{
	private static int _failed;
	private static int _checks;
	private static string _repoRoot;
	private static string _mode = "shipped";

	private const string RegisterSource = "AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs";
	private const string TableSource = "AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs";
	private const string CaptureSource = "reports/Task12/evidence/capture_records.tsv";
	private const string AuthorizationSource = "tools/approved_activation_set.js";

	// The files the decision applies to. Hashed so the owner can tell that a packet describes the
	// bytes actually in the tree rather than a paraphrase of them.
	private static readonly string[] HashTargets =
	{
		TableSource,
		RegisterSource,
		"AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs",
		"AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs",
		"AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs",
		"AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs",
		"AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs",
		"AgentServer/AgentServer/Conf.cs",
		"AgentServer/AgentServer.Network.Connection/ClientConnection.cs",
		"AgentServer/AgentServer.Packet/LobbyHandle.cs",
		"AgentServer/AgentServer.Packet/ItemHandle.cs",
		"AgentServer/AgentServer.Packet.Send/GameOptionGetAck.cs",
		"AgentServer/AgentServer.Packet.Send/GET_AVATAR_ACK.cs",
		"AgentServer/AgentServer.Packet.Send/GET_AVATAR_FAIL_ACK.cs",
	};

	// The client numbers observed in the committed capture, in ascending order. Read from the artifact
	// rather than remembered, so a new capture changes which numbers the B-section relationship covers.
	private static List<ushort> _observedRx = new List<ushort>();

	// The owner's Increment 24 decision, parsed out of tools/approved_activation_set.js -- the same
	// module every JS instrument reads. Copying the six pairs in here would give the campaign two
	// registries of the authorization, which is the defect Increment 21 named and repaired.
	private static readonly List<KeyValuePair<ushort, ushort>> _authRx = new List<KeyValuePair<ushort, ushort>>();
	private static readonly List<KeyValuePair<ushort, ushort>> _authTx = new List<KeyValuePair<ushort, ushort>>();
	private static readonly List<KeyValuePair<ushort, ushort>> _excludedRx = new List<KeyValuePair<ushort, ushort>>();
	private static readonly List<KeyValuePair<ushort, ushort>> _excludedTx = new List<KeyValuePair<ushort, ushort>>();
	private static bool _authGateRx, _authGateTx;
	private static int _excludedRxWithoutTarget;
	private static readonly List<string> _authorizationProblems = new List<string>();

	private static bool Has(List<KeyValuePair<ushort, ushort>> set, ushort key, ushort value)
	{
		return set.Any(p => p.Key == key && p.Value == value);
	}

	private static bool IsAuthorizedRx(ushort raw, ushort logical)
	{
		return Has(_authRx, raw, logical);
	}

	private static bool IsAuthorizedTx(ushort logical, ushort raw)
	{
		return Has(_authTx, logical, raw);
	}

	private static bool IsAuthorized(ProtocolMappingDescriptor d)
	{
		KeyValuePair<ushort, ushort> p = Pair(d);
		return d.Direction == ProtocolDirection.Rx ? IsAuthorizedRx(p.Key, p.Value) : IsAuthorizedTx(p.Key, p.Value);
	}

	private static string ListPairs(List<KeyValuePair<ushort, ushort>> set)
	{
		return string.Join(", ", set.Select(p => string.Format(CultureInfo.InvariantCulture, "{0}->{1}", p.Key, p.Value)));
	}

	/// <summary>
	/// The register rows the authorization names. A pair with no descriptor row is recorded as a
	/// problem rather than thrown: the digest sections still have to run so the packet shows which
	/// population is incomplete instead of stopping at the first gap.
	/// </summary>
	private static List<ProtocolMappingDescriptor> AuthorizedDescriptors(ProtocolDirection direction, List<KeyValuePair<ushort, ushort>> pairs, string label)
	{
		var rows = new List<ProtocolMappingDescriptor>();
		foreach (KeyValuePair<ushort, ushort> p in pairs)
		{
			ushort raw = direction == ProtocolDirection.Rx ? p.Key : p.Value;
			ushort logical = direction == ProtocolDirection.Rx ? p.Value : p.Key;
			ProtocolMappingDescriptor d = LoginPathRegister.All.FirstOrDefault(x => x.Direction == direction && x.RawWire == raw && x.Logical == logical);
			if (d == null) AddProblem(label + " " + p.Key + "->" + p.Value + " has no descriptor row in " + RegisterSource);
			else rows.Add(d);
		}
		return rows.OrderBy(d => d.RawWire).ToList();
	}

	private static void AddProblem(string message)
	{
		if (!_authorizationProblems.Contains(message)) _authorizationProblems.Add(message);
	}

	// Computed once: sections C and D both need the authorized descriptors, and a second pass would
	// either duplicate the problems or re-read the register under a different light.
	private static List<ProtocolMappingDescriptor> _authRxRows;
	private static List<ProtocolMappingDescriptor> _authTxRows;

	private static List<ProtocolMappingDescriptor> AuthorizedRxRows()
	{
		if (_authRxRows == null) _authRxRows = AuthorizedDescriptors(ProtocolDirection.Rx, _authRx, "authorized RX");
		return _authRxRows;
	}

	private static List<ProtocolMappingDescriptor> AuthorizedTxRows()
	{
		if (_authTxRows == null) _authTxRows = AuthorizedDescriptors(ProtocolDirection.Tx, _authTx, "authorized TX");
		return _authTxRows;
	}

	private static void Check(bool cond, string label)
	{
		_checks++;
		Console.WriteLine((cond ? "PASS " : "FAIL ") + label);
		if (!cond) _failed++;
	}

	private static void Measure(string label)
	{
		_checks++;
		Console.WriteLine("MEAS " + label);
	}

	private static string Sha256(string relativePath)
	{
		using (SHA256 sha = SHA256.Create())
		using (Stream s = File.OpenRead(Path.Combine(_repoRoot, relativePath.Replace('/', Path.DirectorySeparatorChar))))
		{
			return string.Concat(sha.ComputeHash(s).Select(b => b.ToString("x2", CultureInfo.InvariantCulture)));
		}
	}

	private static KeyValuePair<ushort, ushort> Pair(ProtocolMappingDescriptor d)
	{
		return ActivationCandidateSet.Project(d.Direction, d);
	}

	// ---------------------------------------------------------------- populations

	private static List<ProtocolMappingDescriptor> RxCandidates()
	{
		return LoginPathRegister.All
			.Where(d => d.Direction == ProtocolDirection.Rx && !d.IsIdentity && d.Evidence != EvidenceClass.Conflict)
			.OrderBy(d => d.RawWire)
			.ToList();
	}

	// The six RX wires the Increment 22 lobby-critical packet enumerated (reports/Task12/Task13/
	// Task13_Increment22_Lobby_Critical_Path_Activation_Decision.md): every non-identity, non-conflict RX
	// descriptor the register held when that packet was published. Named here rather than recomputed from
	// the register so that the label "-rx6" keeps meaning the six it was measured over, whatever the
	// register gains later. A wire in this list that leaves the register is a hard failure below, not a
	// silent shrink.
	private static readonly ushort[] INCREMENT22_RX_RAW = { 217, 858, 780, 1004, 1761, 1800 };

	private static List<ProtocolMappingDescriptor> Increment22RxCandidates()
	{
		List<ProtocolMappingDescriptor> found = RxCandidates().Where(d => INCREMENT22_RX_RAW.Contains(d.RawWire)).ToList();
		Check(found.Count == INCREMENT22_RX_RAW.Length,
			string.Format("    the six wires the Increment 22 packet enumerated are all still in the register ({0} of {1})", found.Count, INCREMENT22_RX_RAW.Length));
		return found;
	}

	private static List<ProtocolMappingDescriptor> TxCandidates()
	{
		// 815 and 1555 are the two TX candidates that packet put to the owner. Increment 25's
		// SELECT_START_CHARACTER_ACK (1071) is not one of them and must not join this population: it would
		// silently renumber the "-tx2" label the Increment 22 artifact quotes.
		return LoginPathRegister.All
			.Where(d => d.Direction == ProtocolDirection.Tx && (d.Logical == 815 || d.Logical == 1555))
			.OrderBy(d => d.Logical)
			.ToList();
	}

	private static ProtocolMappingDescriptor DivinationTx()
	{
		return LoginPathRegister.All.First(d => d.Direction == ProtocolDirection.Tx && d.PacketName.Contains("Divination"));
	}

	/// <summary>
	/// raw 111 -> logical 720 is the one member of the recommended set the register does not carry:
	/// the client sends 111 (SHOP_REQUEST_CHECK_CASH_REQ), the manifest has the row, and the shipped
	/// dispatcher runs Handle_GetFamilyInfo for it today. Written here, with its evidence cited, so
	/// the digest covers the proposal exactly as the packet describes it rather than a register-only
	/// subset. inert by construction: ActivationPermission is false.
	/// </summary>
	private static ProtocolMappingDescriptor CashCheckRx()
	{
		return new ProtocolMappingDescriptor(
			LoginPathRegister.Process,
			LoginPathRegister.OuterNamespace,
			ProtocolDirection.Rx,
			111,
			720,
			"eServer_SHOP_REQUEST_CHECK_CASH_REQ",
			"opcodes_seen.tsv:24 C->S len3; csv:107; AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:75 (raw 111 logical 720); AgentServer/AgentServer.Network.Connection/ClientConnection.cs:493 dispatcher switch (raw 111 is enum member 720's alias position: misdispatch hazard register row 111)",
			EvidenceClass.CaptureConfirmed,
			BodyStatus.Unknown,
			CollisionStatus.None,
			activationPermission: false);
	}

	private static ActivationCandidateSet Set(string provenance, ProtocolDirection direction, IEnumerable<ProtocolMappingDescriptor> members)
	{
		return new ActivationCandidateSet(LoginPathRegister.Process, LoginPathRegister.OuterNamespace, direction, members, provenance);
	}

	// ---------------------------------------------------------------- sections

	private static void SectionA()
	{
		Console.WriteLine("--- A: the table this probe was compiled against (the runtime's own view)");
		Measure(string.Format("A00 mode={0}", _mode));
		Measure(string.Format("A01 ApprovedRxEntries has {0} entries: {1}",
			R187237OpcodeTable.ApprovedRxEntries.Count,
			string.Join(", ", R187237OpcodeTable.ApprovedRxEntries.Select(p => string.Format(CultureInfo.InvariantCulture, "{0}->{1}", p.Key, p.Value)))));
		Measure(string.Format("A02 ApprovedTxEntries has {0} entries: {1}",
			R187237OpcodeTable.ApprovedTxEntries.Count,
			string.Join(", ", R187237OpcodeTable.ApprovedTxEntries.Select(p => string.Format(CultureInfo.InvariantCulture, "{0}->{1}", p.Key, p.Value)))));
		Check(R187237OpcodeTable.All.Count == 735,
			string.Format("A03 the manifest compiled in is still {0} name-matched rows, so seeding the approval lists did not disturb the evidence table", R187237OpcodeTable.All.Count));
		Check(Conf.ClientProfileId == "R187237", string.Format("A04 Conf.ClientProfileId is {0}", Conf.ClientProfileId));
		Measure(string.Format("A05 the authorization as parsed from {0}: RX {1} | TX {2} | excluded RX {3} (plus {4} exclusion that names a dispatch, not a pair) | excluded TX {5} | gates rx={6} tx={7}",
			AuthorizationSource, ListPairs(_authRx), ListPairs(_authTx), ListPairs(_excludedRx), _excludedRxWithoutTarget, ListPairs(_excludedTx), _authGateRx, _authGateTx));
		// A read that silently produced empty arrays would make every subset check below pass by
		// construction, so the parse itself is pinned to the owner's text and to the register.
		// The counts are the two authorizations summed: Increment 24's 4 RX + 2 TX, and the one
		// character-creation RX/TX pair Increment 25 adds; the refusals are unchanged at 4 RX + 2 TX.
		Check(_authorizationProblems.Count == 0 && _authRx.Count == 5 && _authTx.Count == 3 && _excludedRx.Count + _excludedRxWithoutTarget == 4 && _excludedTx.Count == 2,
			string.Format("A06 the authorization parsed whole: 5 RX, 3 TX, 4 RX exclusions, 2 TX exclusions ({0})", _authorizationProblems.Count == 0 ? "no parse problem" : string.Join(" | ", _authorizationProblems)));
		// A gate open over an empty list is the half-state this campaign must never ship: the operator
		// surface would read "translation on" while the resolver translates nothing. It is satisfied by
		// a dormant tree (gates closed) and by an activated one (lists non-empty), so it is an invariant
		// rather than a remembered state.
		Check(!(Conf.EnableRxTranslation && R187237OpcodeTable.ApprovedRxEntries.Count == 0)
			&& !(Conf.EnableTxTranslation && R187237OpcodeTable.ApprovedTxEntries.Count == 0),
			string.Format("A07 no gate is open over an empty approval list (rx gate={0} with {1} approved, tx gate={2} with {3} approved)",
				Conf.EnableRxTranslation, R187237OpcodeTable.ApprovedRxEntries.Count, Conf.EnableTxTranslation, R187237OpcodeTable.ApprovedTxEntries.Count));
		// Validation 2.7 read as a one-directional rule: an approval the owner did not grant fails here
		// whether or not the tree has been activated, and a dormant table satisfies it vacuously.
		Check(R187237OpcodeTable.ApprovedRxEntries.All(p => IsAuthorizedRx(p.Key, p.Value))
			&& R187237OpcodeTable.ApprovedTxEntries.All(p => IsAuthorizedTx(p.Key, p.Value)),
			string.Format("A08 every pair the compiled table approves is in the authorized set -- nothing is approved that {0} does not name", AuthorizationSource));
		bool matchesAuthorization = SamePairs(R187237OpcodeTable.ApprovedRxEntries, _authRx) && SamePairs(R187237OpcodeTable.ApprovedTxEntries, _authTx);
		bool dormant = R187237OpcodeTable.ApprovedRxEntries.Count == 0 && R187237OpcodeTable.ApprovedTxEntries.Count == 0;
		if (_mode == "shipped")
		{
			Check(matchesAuthorization || dormant,
				string.Format("A09 shipped tree: the compiled table is the authorized set (match={0}) or is still empty (dormant={1}); a third set means someone widened or narrowed the authorization without an owner message", matchesAuthorization, dormant));
		}
		else
		{
			Check(matchesAuthorization,
				string.Format("A09 scratch tree: the generator's own regenerated output for the authorized seed carries exactly {0} RX and {1} TX pairs, so the documented toolchain reproduces the authorization rather than merely tolerating it", _authRx.Count, _authTx.Count));
		}
	}

	/// <summary>Set equality in either order: an approval list is a set, and so is the authorization.</summary>
	private static bool SamePairs(IEnumerable<KeyValuePair<ushort, ushort>> actual, List<KeyValuePair<ushort, ushort>> authorized)
	{
		List<KeyValuePair<ushort, ushort>> a = actual.ToList();
		return a.Count == authorized.Count && a.All(p => authorized.Any(q => q.Key == p.Key && q.Value == p.Value));
	}

	private static void SectionB()
	{
		Console.WriteLine("--- B: the real resolvers over whatever the compiled table approves");
		OpcodeRxResolver rx = OpcodeRxResolver.FromManifest(Conf.EnableRxTranslation);
		OpcodeTxResolver tx = OpcodeTxResolver.FromManifest(Conf.EnableTxTranslation);
		int rxMoved = _observedRx.Count(w => rx.Resolve(w) != w);
		int txMoved = _observedRx.Count(w => tx.Resolve(w) != w);
		// Written as a relationship rather than as "everything passes through": that statement becomes
		// false the moment the owner activates, and a check that has to be deleted at activation is a
		// check that was never about safety. What must hold in every state is that a number the server
		// actually sees is moved ONLY onto a value the authorization approves.
		Check(_observedRx.All(w => rx.Resolve(w) == w || IsAuthorizedRx(w, rx.Resolve(w))),
			string.Format("B01 each of the {0} observed client numbers arrives at the dispatcher either unchanged or at a logical value the owner approved ({1} translated in this build, gate rx={2})", _observedRx.Count, rxMoved, Conf.EnableRxTranslation));
		Check(_observedRx.All(w => tx.Resolve(w) == w || IsAuthorizedTx(w, tx.Resolve(w))),
			string.Format("B02 the same holds on the egress side, so this probe runs the same resolver the shipped server uses ({0} of the same numbers moved on the way out)", txMoved));
		OpcodeRxResolver armedRx = null;
		OpcodeTxResolver armedTx = null;
		string rxThrew = null;
		string txThrew = null;
		try
		{
			armedRx = new OpcodeRxResolver(true, R187237OpcodeTable.ApprovedRxEntries);
		}
		catch (ArgumentException ex)
		{
			rxThrew = ex.Message;
		}
		try
		{
			armedTx = new OpcodeTxResolver(true, R187237OpcodeTable.ApprovedTxEntries);
		}
		catch (ArgumentException ex)
		{
			txThrew = ex.Message;
		}
		Check(armedRx != null && armedTx != null,
			string.Format("B03 constructing the shipped resolvers over the compiled approval lists does not throw (rx={0} tx={1}) -- the set would boot",
				rxThrew ?? "ok", txThrew ?? "ok"));
		if (armedRx == null || armedTx == null) return;
		Check(armedRx.Count == R187237OpcodeTable.ApprovedRxEntries.Count && armedTx.Count == R187237OpcodeTable.ApprovedTxEntries.Count,
			string.Format("B04 the resolvers hold {0} RX and {1} TX translate entries; identity pairs stay out of the map", armedRx.Count, armedTx.Count));
		foreach (KeyValuePair<ushort, ushort> p in R187237OpcodeTable.ApprovedRxEntries)
		{
			Check(armedRx.Resolve(p.Key) == p.Value,
				string.Format("B05 rx {0} -> {1} ({2})", p.Key, p.Value, NameOf(p.Value)));
		}
		foreach (KeyValuePair<ushort, ushort> p in R187237OpcodeTable.ApprovedTxEntries)
		{
			Check(armedTx.Resolve(p.Key) == p.Value,
				string.Format("B06 tx {0} -> {1}", p.Key, p.Value));
		}
		bool applied;
		ushort resolved858 = armedRx.Resolve(858, out applied);
		bool tableCarries858 = R187237OpcodeTable.ApprovedRxEntries.Any(p => p.Key == 858);
		if (tableCarries858)
		{
			Check(resolved858 == 653 && applied,
				"B07 the compiled table carries the 858 approval, so wire 858 reaches logical 653 and the resolver itself reports mapping_applied=true -- what a capture must show for the decision to be observable");
		}
		else
		{
			Check(resolved858 == 858 && !applied,
				"B07 the compiled table carries no 858 approval, so wire 858 stays 858 and the resolver itself reports mapping_applied=false -- the cross-name pair is not active until the owner's activation is in this file");
		}
		// Validation 2.7 on the resolver's own output: the mappings the owner named as unapproved must
		// not move, in either state, and must not be in the table that would move them.
		Check(!R187237OpcodeTable.ApprovedRxEntries.Any(p => p.Key == 1004) && armedRx.Resolve(1004) == 1004,
			string.Format("B08 the section-4 exclusion RX 1004->429 is absent from the compiled table and the gate-open resolver leaves 1004 untranslated ({0})", NameOf(429)));
		Check(!R187237OpcodeTable.ApprovedRxEntries.Any(p => p.Key == 780) && armedRx.Resolve(780) == 780,
			string.Format("B09 the section-4 exclusion RX 780->1764 is absent and 780 passes through even with the gate open, so the client's own LOG_OUT_REQ keeps its legacy meaning ({0})", NameOf(1764)));
		Check(!R187237OpcodeTable.ApprovedRxEntries.Any(p => p.Key == 111) && armedRx.Resolve(111) == 111,
			"B10 the section-4 exclusion RX 111->720 is absent and 111 passes through: the lobby-burst replay's cash-query row stays on its current handler");
		Check(!R187237OpcodeTable.ApprovedTxEntries.Any(p => p.Key == 71) && armedTx.Resolve(71) == 71,
			"B11 the section-1/4 Divination TX 71->914 is absent from the compiled table and the gate-open TX resolver leaves logical 71 alone");
	}

	private static string NameOf(ushort value)
	{
		string[] names = Enum.GetNames(typeof(Opcodes)).Where(n => (int)Enum.Parse(typeof(Opcodes), n, true) == value).ToArray();
		return names.Length == 0 ? "no Opcodes member" : names[0];
	}

	private static void SectionC()
	{
		Console.WriteLine("--- C: the chain and ambiguity guards, measured on the authorized set and on the register's candidates");
		List<ProtocolMappingDescriptor> rx = RxCandidates();
		List<ProtocolMappingDescriptor> tx = TxCandidates();
		// C01 is an inherited Increment 22 check, so it is measured on the six wires that packet put to the
		// owner rather than on RxCandidates() as a whole: the register has since gained Rx 1456->345, and a
		// check that names six but counts seven would be reporting a different proposal than the one the
		// artifact it feeds quotes. C10 below is the check that watches the whole candidate population.
		List<ProtocolMappingDescriptor> rx22 = Increment22RxCandidates();
		bool rxOk = true;
		try
		{
			new OpcodeRxResolver(true, rx22.Select(Pair));
		}
		catch (ArgumentException)
		{
			rxOk = false;
		}
		Check(rxOk && rx22.Count == INCREMENT22_RX_RAW.Length, string.Format("C01 the {0} RX candidates the Increment 22 packet enumerated still pass the real chain guard (the register now carries {1} RX candidates in total)", rx22.Count, rx.Count));
		bool txOk = true;
		try
		{
			new OpcodeTxResolver(true, tx.Select(Pair));
		}
		catch (ArgumentException)
		{
			txOk = false;
		}
		Check(txOk && tx.Count == 2, string.Format("C02 the register's {0}-member TX candidate set passes the real chain guard (inherited from Increment 22)", tx.Count));
		// Validation 2.5, measured rather than argued: the constructors the running server uses are
		// handed the authorized pairs themselves, so "the TX chain guard accepts the exact two-entry TX
		// set" is a construction that either throws or does not.
		OpcodeRxResolver authRx = null;
		OpcodeTxResolver authTx = null;
		string authRxThrew = null;
		string authTxThrew = null;
		try
		{
			authRx = new OpcodeRxResolver(true, _authRx);
		}
		catch (ArgumentException ex)
		{
			authRxThrew = ex.Message;
		}
		try
		{
			authTx = new OpcodeTxResolver(true, _authTx);
		}
		catch (ArgumentException ex)
		{
			authTxThrew = ex.Message;
		}
		Check(authRx != null && authRx.Count == _authRx.Count(p => p.Key != p.Value),
			string.Format("C03 the {0} authorized RX pairs build a {1}-entry RX map without throwing, so the set boots: {2}",
				_authRx.Count, authRx == null ? 0 : authRx.Count, authRxThrew ?? "no throw"));
		Check(authTx != null && authTx.Count == _authTx.Count(p => p.Key != p.Value),
			string.Format("C04 the {0} authorized TX pairs build a {1}-entry TX map without throwing -- validation 2.5 measured on the shipped guard: {2}",
				_authTx.Count, authTx == null ? 0 : authTx.Count, authTxThrew ?? "no throw"));
		// Validation 2.6 has two halves: the excluded row must be out, and the collision that keeps it
		// out must be real. Both are read off the authorized pairs, so neither depends on a remembered set.
		bool rxChainFree = !_authRx.Any(p => p.Key != p.Value && _authRx.Any(q => q.Key == p.Value));
		bool txChainFree = !_authTx.Any(p => p.Key != p.Value && _authTx.Any(q => q.Key == p.Value));
		Check(rxChainFree && txChainFree,
			string.Format("C05 no authorized pair's output is another authorized pair's input in the same direction (rx={0} tx={1}), so nothing can be translated twice", rxChainFree, txChainFree));
		KeyValuePair<ushort, ushort> divination = Pair(DivinationTx());
		bool collides = _authTx.Any(p => p.Value == divination.Key);
		Check(collides,
			string.Format("C06 the Divination TX row {0}->{1} cannot ride with the authorized set because {0} is already the OUTPUT of {2}, not because this report says so",
				divination.Key, divination.Value, ListPairs(_authTx.Where(p => p.Value == divination.Key).ToList())));
		bool threw = false;
		string message = string.Empty;
		try
		{
			new OpcodeTxResolver(true, _authTx.Concat(new[] { divination }));
		}
		catch (ArgumentException ex)
		{
			threw = true;
			message = ex.Message;
		}
		Check(threw && message.Contains("chain"),
			string.Format("C07 adding {0}->{1} to the AUTHORIZED TX set throws the real guard, so section 1's exclusion is enforced by the code: {2}",
				divination.Key, divination.Value, message));
		bool dupThrew = false;
		string dupMessage = string.Empty;
		try
		{
			new OpcodeRxResolver(true, _authRx.Concat(new[] { new KeyValuePair<ushort, ushort>(858, 716) }));
		}
		catch (ArgumentException ex)
		{
			dupThrew = true;
			dupMessage = ex.Message;
		}
		Check(dupThrew, "C08 approving a second target for raw 858 throws Ambiguous rather than picking one: " + dupMessage);
		// Validation 2.2: the candidate set has to be buildable from the register, pair by pair, in the
		// register's own orientation. A pair with no descriptor row means the authorization names a
		// mapping this campaign never registered, and its digest would be computed over nothing.
		List<ProtocolMappingDescriptor> authRxRows = AuthorizedRxRows();
		List<ProtocolMappingDescriptor> authTxRows = AuthorizedTxRows();
		Check(_authorizationProblems.Count == 0 && authRxRows.Count == _authRx.Count && authTxRows.Count == _authTx.Count,
			string.Format("C09 every authorized pair has its own descriptor row in {1}: {0} RX + {2} TX built{3}",
				authRxRows.Count, RegisterSource, authTxRows.Count, _authorizationProblems.Count == 0 ? "" : " -- " + string.Join(" | ", _authorizationProblems)));
		// Validation 2.7 as a set identity, in the direction that can actually fail. The register's RX
		// candidates that are not authorized must all be pairs the module names as excluded (a widening
		// shows up here), and every named exclusion the register does carry as a candidate must be
		// unapproved (a silent re-approval shows up here). 111 -> 720 is deliberately NOT in the second
		// half: the register has no row for it at all, which is the next check's job to keep honest.
		List<ProtocolMappingDescriptor> rxUnapproved = rx.Where(d => !IsAuthorized(d)).ToList();
		List<KeyValuePair<ushort, ushort>> excludedCandidates = _excludedRx.Where(ex => rx.Any(d => d.RawWire == ex.Key && d.Logical == ex.Value)).ToList();
		Check(rxUnapproved.All(d => Has(_excludedRx, d.RawWire, d.Logical))
			&& excludedCandidates.All(ex => rxUnapproved.Any(d => d.RawWire == ex.Key && d.Logical == ex.Value))
			&& rxUnapproved.Count == excludedCandidates.Count,
			string.Format("C10 the register's {0} RX candidates are the authorized {1} plus exactly the {2} named exclusions it also carries ({3}) -- no third mapping",
				rx.Count, _authRx.Count, excludedCandidates.Count,
				string.Join(", ", rxUnapproved.Select(d => d.RawWire + "->" + d.Logical))));
		List<KeyValuePair<ushort, ushort>> excludedNotCandidate = _excludedRx.Where(ex => !rx.Any(d => d.RawWire == ex.Key && d.Logical == ex.Value)).ToList();
		Check(excludedNotCandidate.Count == 1 && excludedNotCandidate[0].Key == 111 && excludedNotCandidate[0].Value == 720,
			string.Format("C11 the one section-4 RX exclusion the register carries no candidate for is {0}, which is the pair the lobby-burst replay proposes and this increment refuses; a register row appearing for it would widen the candidate set without an authorization",
				ListPairs(excludedNotCandidate)));
	}

	private static void SectionD()
	{
		Console.WriteLine("--- D: canonical digests (ActivationCandidateSet over the authorized set and the inherited proposals)");
		string authRx = null;
		string authTx = null;
		string rx6 = null;
		string txCandidate = null;
		foreach (ActivationCandidateSet s in Populations())
		{
			Measure(string.Format("D01 {0}", s.Provenance));
			Measure(string.Format("    scope={0}/{1} id={2} registered={3} direction={4} members={5} translate={6}",
				s.Process, s.Namespace, s.ScopeNamespaceId ?? "(unregistered)", s.ScopeRegistered, s.Direction, s.Proposed.Count, s.TranslationPairs.Count));
			Measure(string.Format("    pairs={0}", string.Join(", ", s.ResolverPairs.Select(p => string.Format(CultureInfo.InvariantCulture, "{0}->{1}", p.Key, p.Value)))));
			// permitted=k/n belongs on the digest line because MemberIdentity carries ActivationPermission:
			// the same label printed with k=0 and with k=n are two different sets, and a report that quotes
			// one as the other would be quoting a digest that identifies a state the tree is not in.
			int permitted = s.Proposed.Count(d => d.ActivationPermission);
			Measure(string.Format("    permitted={0}/{1}", permitted, s.Proposed.Count));
			Measure(string.Format("    DIGEST={0}", s.Digest));
			// Validation 2.7 at the descriptor layer: permission is the thing this authorization grants, so
			// the rule is "permitted implies named by the owner", never "nothing is permitted". The second
			// half would have to be deleted at activation; the first half is what keeps a seventh descriptor
			// from riding along.
			Check(s.Proposed.Count > 0 && s.Proposed.All(d => !d.ActivationPermission || IsAuthorized(d)),
				string.Format("    {0}: every member is either unpermitted or a mapping the owner named (permitted {1} of {2})", s.Provenance, permitted, s.Proposed.Count));
			Check(s.Digest.Length == 64 && s.Digest.All(Uri.IsHexDigit), string.Format("    {0}: the digest is a SHA-256 hex fingerprint over scope + provenance + every member field", s.Provenance));
			if (s.Provenance == "Task13-owner-approved-rx-set") authRx = s.Digest;
			if (s.Provenance == "Task13-owner-approved-tx-set") authTx = s.Digest;
			if (s.Provenance == "Task13-Increment22-owner-decision-lobby-critical-rx6") rx6 = s.Digest;
			if (s.Provenance == "Task13-Increment22-owner-decision-lobby-critical-tx2") txCandidate = s.Digest;
		}
		// Order sensitivity is the property that makes a digest an identity rather than a set hash.
		List<ProtocolMappingDescriptor> rx = RxCandidates();
		string forward = Set("Task13-Increment22-digest-order-control-rx", ProtocolDirection.Rx, rx).Digest;
		string reversed = Set("Task13-Increment22-digest-order-control-rx", ProtocolDirection.Rx, rx.AsEnumerable().Reverse()).Digest;
		string sameAgain = Set("Task13-Increment22-digest-order-control-rx", ProtocolDirection.Rx, rx).Digest;
		Measure(string.Format("D02 same proposal twice -> {0}", forward == sameAgain ? "identical digest" : "DIFFERENT digest"));
		Measure(string.Format("D03 reversed member order -> {0}", forward == reversed ? "identical digest" : "a different digest"));
		Check(forward == sameAgain, "D04 the digest is a function of the proposal alone (repeatable across constructions)");
		Check(forward != reversed, "D05 the digest is order-sensitive, so it identifies the exact proposal the owner approved rather than any set with the same members");
		// Section 2.3's "do not reuse the old digests" is only a rule if something can catch breaking it.
		// The authorized set is the candidate six minus named exclusions plus the pairs later authorizations
		// added, so its fingerprint MUST differ from the six-member one the owner was originally shown;
		// equality would mean the subset was never actually built, and the packet would be quoting the old
		// identity for the new set.
		Check(authRx != null && authTx != null && authRx != rx6 && authTx != txCandidate,
			string.Format("D06 the authorized RX/TX digests above are freshly computed identities, not the Increment 22 six/two proposal's: authorized-rx != rx6 ({0}) and authorized-tx != tx2 candidate ({1})",
				authRx != rx6, authTx != txCandidate));
	}

	private static IEnumerable<ActivationCandidateSet> Populations()
	{
		List<ProtocolMappingDescriptor> rx = RxCandidates();
		// The owner's authorized set, as one population per direction. The labels carry no count and no
		// increment number on purpose: this set grows only when the owner authorizes another mapping, and a
		// label like "…-rx4" would make the next authorized addition a lie rather than a change. The identity
		// of the set is its digest, which does move when membership moves — that is the property validation
		// 2.3 asks for. Computed by the shipped ActivationCandidateSet over register descriptors, and written
		// as a literal nowhere in this repository.
		yield return Set("Task13-owner-approved-rx-set", ProtocolDirection.Rx, AuthorizedRxRows());
		yield return Set("Task13-owner-approved-tx-set", ProtocolDirection.Tx, AuthorizedTxRows());
		// What the authorization refuses, kept as its own population so the packet can show a refusal has
		// an identity too (and so an exclusion that later appears in an approval list is a set change, not
		// a prose change).
		yield return Set("Task13-Increment24-owner-excluded-rx2-unapproved", ProtocolDirection.Rx, rx.Where(d => !IsAuthorized(d)).ToList());
		yield return Set("Task13-Increment22-owner-decision-excluded-divination-tx1", ProtocolDirection.Tx, new[] { DivinationTx() });
		// Inherited from Increment 22, pinned to the six wires that packet enumerated rather than to whatever
		// RxCandidates() returns today: the register has gained a row since (Rx 1456->345, authorized in
		// Increment 25), and a label that names six must keep fingerprinting those six, or the old-versus-new
		// comparison the packet promises becomes a comparison of two different sizes.
		yield return Set("Task13-Increment22-owner-decision-lobby-critical-rx6", ProtocolDirection.Rx, Increment22RxCandidates());
		yield return Set("Task13-Increment22-owner-decision-lobby-critical-tx2", ProtocolDirection.Tx, TxCandidates());
		yield return Set("Task13-Increment22-owner-decision-lobby-critical-rx7-with-111", ProtocolDirection.Rx, Increment22RxCandidates().Concat(new[] { CashCheckRx() }).OrderBy(d => d.RawWire));
	}

	private static void SectionE()
	{
		Console.WriteLine("--- E: source hashes the decision applies to");
		if (_mode != "shipped")
		{
			// The hashes describe the tree, not the scratch copy compiled in this run, so publishing
			// them twice would let a stale scratch run look like a current tree.
			Measure("E00 skipped in scratch mode: the shipped run publishes the tree's hashes once");
			return;
		}
		foreach (string rel in HashTargets)
		{
			if (!File.Exists(Path.Combine(_repoRoot, rel.Replace('/', Path.DirectorySeparatorChar))))
			{
				Check(false, "E01 " + rel + " is missing, so its hash cannot be published");
				continue;
			}
			Measure(string.Format("E01 sha256 {0}  {1}", Sha256(rel), rel));
		}
	}

	private static void SectionF()
	{
		Console.WriteLine("--- F: the boundary -- which mappings can reach a connection at all");
		List<ProtocolMappingDescriptor> permitted = LoginPathRegister.All.Where(d => d.ActivationPermission).ToList();
		// The rule that replaces Increment 22's "nothing is permitted": permission may exist only where the
		// owner's section 3 put it. This is false for a seventh descriptor and true for zero of them, so it
		// reads the same way before activation and after.
		Check(permitted.All(IsAuthorized),
			string.Format("F01 {0} of {1} register descriptors carry activationPermission=true and every one of them is a mapping the owner named{2}",
				permitted.Count, LoginPathRegister.All.Count, permitted.Count == 0 ? " (none yet: the grant is still pending)" : " (" + string.Join(", ", permitted.Select(d => d.Direction + " " + d.RawWire + "->" + d.Logical)) + ")"));
		List<string> production = Directory.GetFiles(Path.Combine(_repoRoot, "AgentServer"), "*.cs", SearchOption.AllDirectories)
			.Where(f => !f.Contains(Path.DirectorySeparatorChar + "obj" + Path.DirectorySeparatorChar)
				&& !f.Contains(Path.DirectorySeparatorChar + "bin" + Path.DirectorySeparatorChar))
			.Where(f => !f.Contains(Path.DirectorySeparatorChar + "AgentServer.Structuring.Opcode" + Path.DirectorySeparatorChar))
			.Select(f => f.Substring(_repoRoot.Length + 1)).ToList();
		List<string> translators = production.Where(f => System.Text.RegularExpressions.Regex.IsMatch(File.ReadAllText(f), @"new Opcode(Rx|Tx)Resolver\s*\(")).ToList();
		Check(translators.Count == 0,
			string.Format("F02 no file outside the opcode infrastructure constructs a resolver ({0} found), so the scratch table cannot be reached from a socket", translators.Count));
		string shipped = File.ReadAllText(Path.Combine(_repoRoot, TableSource.Replace('/', Path.DirectorySeparatorChar)));
		string rxDisk;
		string txDisk;
		List<KeyValuePair<ushort, ushort>> diskRx = ReadOnDiskList(shipped, "ApprovedRxEntries", out rxDisk);
		List<KeyValuePair<ushort, ushort>> diskTx = ReadOnDiskList(shipped, "ApprovedTxEntries", out txDisk);
		Measure(string.Format("F03 the SHIPPED table on disk approves RX {0} | TX {1}", ListPairs(diskRx), ListPairs(diskTx)));
		Measure(string.Format("F03b its declaration text, verbatim, is what the generator would carry over: rx [{0}] tx [{1}]", rxDisk, txDisk));
		// This probe compiles a scratch copy in scratch mode; validation 2.7 has to be answered about the
		// file the running server would actually load, so the lists are re-read from disk here rather than
		// taken from the type compiled in.
		Check(diskRx.All(p => IsAuthorizedRx(p.Key, p.Value)) && diskTx.All(p => IsAuthorizedTx(p.Key, p.Value)),
			string.Format("F04 nothing on disk is approved outside the authorized set (rx={0} tx={1})", diskRx.Count, diskTx.Count));
		Check(!_excludedRx.Any(ex => diskRx.Any(p => p.Key == ex.Key && p.Value == ex.Value))
			&& !_excludedTx.Any(ex => diskTx.Any(p => p.Key == ex.Key && p.Value == ex.Value)),
			"F05 no mapping the owner excluded by name is present in the on-disk approval lists");
		if (_mode == "shipped")
		{
			Check(SamePairs(diskRx, R187237OpcodeTable.ApprovedRxEntries.ToList()) && SamePairs(diskTx, R187237OpcodeTable.ApprovedTxEntries.ToList()),
				"F06 shipped mode: the table compiled into this probe is the table on disk, so the numbers above describe the file a server would load");
		}
		else
		{
			Measure("F06 scratch mode: the compiled table is the scratch copy, so F03/F04/F05 are the shipped tree's answer and D/E are the scratch copy's");
		}
	}

	// ---------------------------------------------------------------- the authorization and the shipped bytes

	/// <summary>
	/// Parse one `const NAME = [ ... ];` member array of the authorization module. A literal whose
	/// value is `null` (the 363 exclusion, which names a dispatch rather than a pair) is counted but
	/// kept out of the pair lists, and the literal count is reconciled against what parsed, so a
	/// module this probe cannot read produces a named problem instead of an empty set that would make
	/// every "nothing unapproved is included" check pass by saying nothing.
	/// </summary>
	private static List<KeyValuePair<ushort, ushort>> ParsePairArray(string source, string marker, string label, out int nullTargets)
	{
		nullTargets = 0;
		var pairs = new List<KeyValuePair<ushort, ushort>>();
		int at = source.IndexOf(marker, StringComparison.Ordinal);
		if (at < 0)
		{
			_authorizationProblems.Add(label + ": no \"" + marker + "\" array in " + AuthorizationSource);
			return pairs;
		}
		int valueAt = at + marker.Length;
		int end = source.IndexOf("\n];", valueAt, StringComparison.Ordinal);
		if (end < 0)
		{
			_authorizationProblems.Add(label + ": the " + marker + " array in " + AuthorizationSource + " is never closed");
			return pairs;
		}
		string body = source.Substring(valueAt, end - valueAt);
		int literals = Regex.Matches(body, @"\{\s*key:").Count;
		foreach (Match m in Regex.Matches(body, @"\{\s*key:\s*(\d+)\s*,\s*value:\s*(\d+|null)\s*,"))
		{
			if (m.Groups[2].Value == "null") { nullTargets++; continue; }
			pairs.Add(new KeyValuePair<ushort, ushort>(ushort.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture), ushort.Parse(m.Groups[2].Value, CultureInfo.InvariantCulture)));
		}
		if (pairs.Count + nullTargets != literals)
		{
			_authorizationProblems.Add(label + ": " + literals + " member literals in " + AuthorizationSource + " but only " + (pairs.Count + nullTargets) + " parsed to a numeric key/value");
		}
		return pairs;
	}

	private static void LoadAuthorization()
	{
		string source = File.ReadAllText(Path.Combine(_repoRoot, AuthorizationSource.Replace('/', Path.DirectorySeparatorChar)));
		int nulls;
		_authRx.AddRange(ParsePairArray(source, "const APPROVED_RX = [", "APPROVED_RX", out nulls));
		_authTx.AddRange(ParsePairArray(source, "const APPROVED_TX = [", "APPROVED_TX", out nulls));
		_excludedRx.AddRange(ParsePairArray(source, "const EXCLUDED_RX = [", "EXCLUDED_RX", out nulls));
		int excludedRxNulls = nulls;
		_excludedTx.AddRange(ParsePairArray(source, "const EXCLUDED_TX = [", "EXCLUDED_TX", out nulls));
		_excludedRxWithoutTarget = excludedRxNulls;
		Match gates = Regex.Match(source, @"const GATES = \{\s*rx:\s*(true|false)\s*,\s*tx:\s*(true|false)\s*\};");
		if (!gates.Success) _authorizationProblems.Add("GATES: no \"const GATES = { rx: .., tx: .. };\" declaration in " + AuthorizationSource);
		else
		{
			_authGateRx = gates.Groups[1].Value == "true";
			_authGateTx = gates.Groups[2].Value == "true";
		}
	}

	// The shipped file on disk, not the copy compiled into this run: a scratch probe must not be able
	// to report the tree as activated. Same line rule as the generator and the JS reader -- an
	// initializer never contains a ";", so the first line ending in one is the declaration's terminator.
	private static List<KeyValuePair<ushort, ushort>> ReadOnDiskList(string source, string listName, out string initializer)
	{
		const string Declaration = "public static readonly IReadOnlyList<KeyValuePair<ushort, ushort>>";
		initializer = string.Empty;
		string marker = Declaration + " " + listName + " = ";
		int at = source.IndexOf(marker, StringComparison.Ordinal);
		if (at < 0) throw new InvalidDataException("no \"" + marker + "\" declaration in " + TableSource);
		int valueAt = at + marker.Length;
		int semiAt = -1;
		for (int cursor = valueAt; cursor < source.Length;)
		{
			int nl = source.IndexOf('\n', cursor);
			string lineText = nl < 0 ? source.Substring(cursor) : source.Substring(cursor, nl - cursor);
			string trimmed = lineText.TrimEnd();
			if (trimmed.EndsWith(";", StringComparison.Ordinal)) { semiAt = cursor + trimmed.Length - 1; break; }
			if (nl < 0) break;
			cursor = nl + 1;
		}
		if (semiAt < 0) throw new InvalidDataException(listName + " is never terminated in " + TableSource);
		initializer = source.Substring(valueAt, semiAt - valueAt);
		var pairs = new List<KeyValuePair<ushort, ushort>>();
		foreach (Match m in Regex.Matches(initializer, @"new\s+KeyValuePair<\s*ushort\s*,\s*ushort\s*>\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)"))
		{
			pairs.Add(new KeyValuePair<ushort, ushort>(ushort.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture), ushort.Parse(m.Groups[2].Value, CultureInfo.InvariantCulture)));
		}
		int literals = Regex.Matches(initializer, @"new\s+KeyValuePair<\s*ushort\s*,\s*ushort\s*>\s*\(").Count;
		if (pairs.Count != literals) throw new InvalidDataException(literals + " literals in the on-disk " + listName + " but only " + pairs.Count + " parsed");
		return pairs;
	}

	private static void LoadObserved()
	{
		string[] lines = File.ReadAllText(Path.Combine(_repoRoot, CaptureSource.Replace('/', Path.DirectorySeparatorChar)))
			.Replace("\r\n", "\n").Split('\n');
		string[] header = lines[0].Split('\t');
		int dir = Array.IndexOf(header, "direction");
		int wire = Array.IndexOf(header, "wire_raw");
		if (dir < 0 || wire < 0) throw new InvalidDataException(CaptureSource + " has no direction/wire_raw column");
		foreach (string line in lines.Skip(1))
		{
			if (line.Length == 0 || line.StartsWith("#")) continue;
			string[] c = line.Split('\t');
			if (c.Length <= wire || c[dir] != "C->S") continue;
			ushort value;
			if (ushort.TryParse(c[wire], NumberStyles.Integer, CultureInfo.InvariantCulture, out value) && !_observedRx.Contains(value))
			{
				_observedRx.Add(value);
			}
		}
		_observedRx.Sort();
	}

	private static int Main(string[] args)
	{
		_repoRoot = Directory.GetCurrentDirectory();
		if (args.Length > 0) _mode = args[0];
		if (!File.Exists(Path.Combine(_repoRoot, TableSource)) || !File.Exists(Path.Combine(_repoRoot, CaptureSource))
			|| !File.Exists(Path.Combine(_repoRoot, AuthorizationSource)))
		{
			Console.WriteLine("Run this probe from the repository root.");
			return 2;
		}
		Console.WriteLine("=== scratch activation probe (" + _mode + ") ===");
		try
		{
			LoadObserved();
			LoadAuthorization();
			SectionA();
			SectionB();
			SectionC();
			SectionD();
			SectionE();
			SectionF();
		}
		catch (Exception ex)
		{
			Console.WriteLine("FAIL -- the probe threw before finishing: " + ex.GetType().Name + ": " + ex.Message);
			_failed++;
			_checks++;
		}
		Console.WriteLine();
		// The banner names the campaign, not an increment: this probe outlived the authorization that
		// introduced it, and a transcript reading "INCREMENT 24" inside a later packet would say that
		// packet was generated from a stale instrument.
		Console.WriteLine(_failed == 0
			? string.Format("TASK 13 ACTIVATION PROBE ({0}) PASSED ({1} checks)", _mode, _checks)
			: string.Format("TASK 13 ACTIVATION PROBE ({0}) FAILED: {1} of {2} checks", _mode, _failed, _checks));
		Console.WriteLine("NOTE: digests identify the exact proposal; resolver construction proves the proposal is boot-safe in the");
		Console.WriteLine("      shipped code. Neither is client evidence, and neither needed a server, a client or a socket.");
		Environment.Exit(_failed == 0 ? 0 : 1);
		return 0;
	}
}

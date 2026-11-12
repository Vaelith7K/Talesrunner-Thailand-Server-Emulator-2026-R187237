// Task 13 Increment 22 — candidate-set identity, resolver validation and source hashes for the
// consolidated owner activation decision (MASTER TASK section 7).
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
//             it lives in the tree: both approval lists empty, so the runtime view is "nothing is
//             translated today".
//   scratch — compiled against the scratch table that tools/scratch_activation_dryrun.js seeded with
//             the six RX and two TX candidate pairs and then regenerated, i.e. the file the generator
//             itself produced. So the numbers below come from a carried-over activation, not from a
//             list hand-written here.
// Both runs read the same resolvers, the same register and the same ActivationCandidateSet. If the
// scratch run translates and the shipped run does not, the difference is the two initializer lines in
// the table and nothing else — which is exactly what an activation decision amounts to.
//
// WHAT THIS DOES NOT DO. It activates nothing: the shipped tree keeps Conf.EnableRxTranslation and
// EnableTxTranslation false, both approval lists empty and every descriptor's ActivationPermission
// false, and no file in AgentServer references anything built here. The resolvers this probe
// translates through are locals inside single assertions. No client, no server, no socket, no packet,
// no login, no capture, no database, no Anti-Cheat, no credential.
//
// A pair reaching a resolver and resolving to a logical value proves the mapping is well-formed and
// boot-safe. It does not prove the client's Lobby works: the response bodies of 815 and 1555 are
// still unverified, and no check here claims otherwise.
//
// Compile and run with tools/run_increment22_scratch_dryrun.sh; exit 0 means all checks passed.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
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
	// rather than remembered, so a new capture changes what the shipped-mode dormancy check covers.
	private static List<ushort> _observedRx = new List<ushort>();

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

	private static List<ProtocolMappingDescriptor> TxCandidates()
	{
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
		Check(!Conf.EnableRxTranslation && !Conf.EnableTxTranslation,
			string.Format("A05 both gates are still false as shipped (rx={0} tx={1}) -- this probe cannot translate anything in a running server",
				Conf.EnableRxTranslation, Conf.EnableTxTranslation));
		if (_mode == "shipped")
		{
			Check(R187237OpcodeTable.ApprovedRxEntries.Count == 0 && R187237OpcodeTable.ApprovedTxEntries.Count == 0,
				"A06 shipped tree: nothing is approved, which is the state every other report in Task 12/13 describes");
		}
		else
		{
			Check(R187237OpcodeTable.ApprovedRxEntries.Count == 6 && R187237OpcodeTable.ApprovedTxEntries.Count == 2,
				string.Format("A06 scratch tree: the generator carried {0} RX and {1} TX pairs, so a seeded activation survives the documented toolchain",
					R187237OpcodeTable.ApprovedRxEntries.Count, R187237OpcodeTable.ApprovedTxEntries.Count));
		}
	}

	private static void SectionB()
	{
		Console.WriteLine("--- B: the real resolvers over whatever the compiled table approves");
		OpcodeRxResolver rx = OpcodeRxResolver.FromManifest(Conf.EnableRxTranslation);
		OpcodeTxResolver tx = OpcodeTxResolver.FromManifest(Conf.EnableTxTranslation);
		Check(_observedRx.All(w => rx.Resolve(w) == w),
			string.Format("B01 with EnableRxTranslation=false every one of the {0} observed client numbers still arrives at the dispatcher unchanged", _observedRx.Count));
		Check(_observedRx.All(w => tx.Resolve(w) == w),
			"B02 the same holds on the egress side, so this probe runs identically to the shipped server today");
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
		if (_mode == "shipped")
		{
			Check(resolved858 == 858 && !applied,
				"B07 shipped tree: wire 858 is not translated and the resolver itself reports mapping_applied=false");
		}
		else
		{
			Check(resolved858 == 653 && applied,
				"B07 scratch tree: wire 858 reaches logical 653 and the resolver reports mapping_applied=true, which is what a capture must show for the decision to be observable");
		}
	}

	private static string NameOf(ushort value)
	{
		string[] names = Enum.GetNames(typeof(Opcodes)).Where(n => (int)Enum.Parse(typeof(Opcodes), n, true) == value).ToArray();
		return names.Length == 0 ? "no Opcodes member" : names[0];
	}

	private static void SectionC()
	{
		Console.WriteLine("--- C: the chain and ambiguity guards, measured on the proposal's own members");
		List<ProtocolMappingDescriptor> rx = RxCandidates();
		List<ProtocolMappingDescriptor> tx = TxCandidates();
		bool rxOk = true;
		try
		{
			new OpcodeRxResolver(true, rx.Select(Pair));
		}
		catch (ArgumentException)
		{
			rxOk = false;
		}
		Check(rxOk && rx.Count == 6, string.Format("C01 the {0}-member RX proposal passes the real chain guard", rx.Count));
		bool txOk = true;
		try
		{
			new OpcodeTxResolver(true, tx.Select(Pair));
		}
		catch (ArgumentException)
		{
			txOk = false;
		}
		Check(txOk && tx.Count == 2, string.Format("C02 the {0}-member TX proposal passes the real chain guard", tx.Count));
		bool threw = false;
		string message = string.Empty;
		try
		{
			new OpcodeTxResolver(true, tx.Select(Pair).Concat(new[] { Pair(DivinationTx()) }));
		}
		catch (ArgumentException ex)
		{
			threw = true;
			message = ex.Message;
		}
		Check(threw && message.Contains("chain"),
			string.Format("C03 adding the Divination TX row {0}->{1} to the same proposal throws the real TX guard, so MASTER TASK section 1's exclusion is enforced by the code and not by this report: {2}",
				DivinationTx().Logical, DivinationTx().RawWire, message));
		bool dupThrew = false;
		string dupMessage = string.Empty;
		try
		{
			new OpcodeRxResolver(true, rx.Select(Pair).Concat(new[] { new KeyValuePair<ushort, ushort>(858, 716) }));
		}
		catch (ArgumentException ex)
		{
			dupThrew = true;
			dupMessage = ex.Message;
		}
		Check(dupThrew, "C04 approving a second target for raw 858 throws Ambiguous rather than picking one: " + dupMessage);
	}

	private static void SectionD()
	{
		Console.WriteLine("--- D: canonical digests (ActivationCandidateSet over the proposal's own descriptors)");
		foreach (ActivationCandidateSet s in Populations())
		{
			Measure(string.Format("D01 {0}", s.Provenance));
			Measure(string.Format("    scope={0}/{1} id={2} registered={3} direction={4} members={5} translate={6}",
				s.Process, s.Namespace, s.ScopeNamespaceId ?? "(unregistered)", s.ScopeRegistered, s.Direction, s.Proposed.Count, s.TranslationPairs.Count));
			Measure(string.Format("    pairs={0}", string.Join(", ", s.ResolverPairs.Select(p => string.Format(CultureInfo.InvariantCulture, "{0}->{1}", p.Key, p.Value)))));
			Measure(string.Format("    DIGEST={0}", s.Digest));
			Check(s.Proposed.All(d => !d.ActivationPermission) && s.Proposed.Count > 0,
				string.Format("    {0}: every member is a proposal description with activationPermission=false", s.Provenance));
			Check(s.Digest.Length == 64 && s.Digest.All(Uri.IsHexDigit), string.Format("    {0}: the digest is a SHA-256 hex fingerprint over scope + provenance + every member field", s.Provenance));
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
	}

	private static IEnumerable<ActivationCandidateSet> Populations()
	{
		List<ProtocolMappingDescriptor> rx = RxCandidates();
		yield return Set("Task13-Increment22-owner-decision-lobby-critical-rx6", ProtocolDirection.Rx, rx);
		yield return Set("Task13-Increment22-owner-decision-lobby-critical-tx2", ProtocolDirection.Tx, TxCandidates());
		yield return Set("Task13-Increment22-owner-decision-lobby-critical-rx7-with-111", ProtocolDirection.Rx, rx.Concat(new[] { CashCheckRx() }).OrderBy(d => d.RawWire));
		yield return Set("Task13-Increment22-owner-decision-excluded-divination-tx1", ProtocolDirection.Tx, new[] { DivinationTx() });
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
		Console.WriteLine("--- F: dormancy -- nothing here can reach a connection");
		Check(LoginPathRegister.All.All(d => !d.ActivationPermission),
			string.Format("F01 all {0} register descriptors carry activationPermission=false", LoginPathRegister.All.Count));
		List<string> production = Directory.GetFiles(Path.Combine(_repoRoot, "AgentServer"), "*.cs", SearchOption.AllDirectories)
			.Where(f => !f.Contains(Path.DirectorySeparatorChar + "obj" + Path.DirectorySeparatorChar)
				&& !f.Contains(Path.DirectorySeparatorChar + "bin" + Path.DirectorySeparatorChar))
			.Where(f => !f.Contains(Path.DirectorySeparatorChar + "AgentServer.Structuring.Opcode" + Path.DirectorySeparatorChar))
			.Select(f => f.Substring(_repoRoot.Length + 1)).ToList();
		List<string> translators = production.Where(f => System.Text.RegularExpressions.Regex.IsMatch(File.ReadAllText(f), @"new Opcode(Rx|Tx)Resolver\s*\(")).ToList();
		Check(translators.Count == 0,
			string.Format("F02 no file outside the opcode infrastructure constructs a resolver ({0} found), so the scratch table cannot be reached from a socket", translators.Count));
		string shipped = File.ReadAllText(Path.Combine(_repoRoot, TableSource.Replace('/', Path.DirectorySeparatorChar)));
		Check(shipped.Contains("new List<KeyValuePair<ushort, ushort>>().AsReadOnly()"),
			"F03 the SHIPPED table on disk still has its empty initializer lists -- this probe compiled a scratch copy, it did not edit the tree");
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
		if (!File.Exists(Path.Combine(_repoRoot, TableSource)) || !File.Exists(Path.Combine(_repoRoot, CaptureSource)))
		{
			Console.WriteLine("Run this probe from the repository root.");
			return 2;
		}
		Console.WriteLine("=== scratch activation probe (" + _mode + ") ===");
		try
		{
			LoadObserved();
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
		Console.WriteLine(_failed == 0
			? string.Format("INCREMENT 22 ACTIVATION PROBE ({0}) PASSED ({1} checks)", _mode, _checks)
			: string.Format("INCREMENT 22 ACTIVATION PROBE ({0}) FAILED: {1} of {2} checks", _mode, _failed, _checks));
		Console.WriteLine("NOTE: digests identify the exact proposal; resolver construction proves the proposal is boot-safe in the");
		Console.WriteLine("      shipped code. Neither is client evidence, and both were produced with the gates closed.");
		Environment.Exit(_failed == 0 ? 0 : 1);
		return 0;
	}
}

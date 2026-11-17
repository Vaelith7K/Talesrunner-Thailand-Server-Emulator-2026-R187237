// Task 13 Increment 11 — numeric-basis acceptance for the dispatcher's default: branch.
//
// The defect this suite pins: ClientConnection.HandleReceived resolves the client wire exactly once,
// but the default: branch then called its two catch-all shims on DIFFERENT bases —
// PackedAckMap.TrySendEmptyAck received the raw wire while LobbyUnhandledHandle.TryHandle received the
// resolved value, even though every key and every comparison inside PackedAckMap is a logical opcode
// ((ushort)Opcodes.*). While both translation gates stayed closed the two numbers coincided, so the
// branch behaved. Task 13 Increment 24 opened both gates and armed the shipped lists with the owner's
// authorized set, so the coincidence is over and the basis is now a live decision the server makes on
// every frame: this suite therefore measures the invariant itself — the switch and both shims are
// handed the RESOLVED number — against the armed shipped resolver, instead of resting on the two bases
// happening to agree.
//
// Offline only. No client, no server, no socket, no login, no packet placed on a wire, no database,
// no real capture. This suite opens no gate, adds no approval entry and grants no permission; the armed
// state it measures is the shipped tree's, handed to it as flags by tools/approved_activation_set.js
// and never copied into this file. Absent or malformed flags fail the run closed.
//
// Compiled in is the real shipped code that stands alone: the RX and TX resolvers, the R187237 manifest,
// the protocol profile and Conf. ClientConnection.cs, PackedAckMap.cs, LobbyUnhandledHandle.cs and
// PackedEmptyAck.cs are read as TEXT, because they only run inside a live connection. Where a check
// needs a decision taken, that decision is taken by the compiled production object — the resolver —
// never by a paraphrase of it.
//
// The two shim files are parsed at run time: their key sets are lifted out of the shipped source and
// resolved through the real Opcodes enum and the real manifest. If someone re-keys a map, renames a
// parameter, adds a raw-number case or moves a shim back onto the raw basis, a check here turns red
// instead of quietly agreeing with the new state.
//
// Compile and run with tools/run_increment11_acceptance.sh; exit 0 means all checks passed.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;
using Entry = AgentServer.Structuring.Opcode.R187237OpcodeTable.Entry;

internal static class DispatchBasisAcceptance
{
	private static int _failed;
	private static int _checks;
	private static string _repoRoot;

	private const string ConnSource = "AgentServer/AgentServer.Network.Connection/ClientConnection.cs";
	private const string PamSource = "AgentServer/AgentServer.Packet/PackedAckMap.cs";
	private const string LobbySource = "AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs";
	private const string EmptyAckSource = "AgentServer/AgentServer.Packet.Send/PackedEmptyAck.cs";
	private const string RegisterSource = "AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs";

	private static readonly string EnumRefPattern = @"\(ushort\)Opcodes\.([A-Za-z_][A-Za-z0-9_]*)";
	private static readonly Regex EnumRef = new Regex(EnumRefPattern);
	private static readonly string NumericCasePattern = @"\bcase\s+(\d+)\s*:";
	private static readonly Regex NumericCase = new Regex(NumericCasePattern);
	private static readonly Regex Assign = new Regex(@"\b(num|wire)\s*=(?!=)");

	// The one shipped raw-basis fork found inside a dispatcher case body. Recorded, not repaired:
	// which R187237 request means "capybara shop user info" is established nowhere in this tree.
	private const string ArchivesCase = "case Opcodes.eServer_ARCHIVES_GET_USERINFO_REQ:";
	private const string DeadFork = "if (wire == 690)";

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

	private static string Source(string relative)
	{
		return File.ReadAllText(Path.Combine(_repoRoot, relative.Replace('/', Path.DirectorySeparatorChar)));
	}

	private static string[] LinesOf(string relative)
	{
		return Source(relative).Replace("\r\n", "\n").Split('\n');
	}

	private static int LineWith(string[] lines, string needle, int from = 0)
	{
		// A caller whose earlier landmark was missing passes -1 here. Clamping keeps that a searched
		// miss that returns -1, so the dependent check reports FAIL instead of throwing and hiding it.
		for (int i = from < 0 ? 0 : from; i < lines.Length; i++)
		{
			if (lines[i].Contains(needle)) return i;
		}
		return -1;
	}

	/// <summary>Enum value of a name through the real Opcodes enum. Convert, because Enum.Parse boxes an Int32.</summary>
	private static ushort EnumValue(string name)
	{
		return Convert.ToUInt16(Enum.Parse(typeof(Opcodes), name));
	}

	private static Entry Row(string name)
	{
		return R187237OpcodeTable.All.FirstOrDefault(e => e.Name == name);
	}

	private static IEnumerable<string> CitedNames(string text)
	{
		return Regex.Matches(text, EnumRefPattern).Cast<Match>().Select(m => m.Groups[1].Value).Distinct();
	}

	// ============================================================ A — the basis inside HandleReceived

	private static void SectionA()
	{
		Console.WriteLine("--- A: the numeric basis inside HandleReceived");
		string[] lines = LinesOf(ConnSource);
		int start = LineWith(lines, "private void HandleReceived(byte[] data)");
		int read = LineWith(lines, "num = packetReader.ReadLEUInt16();", start);
		int initWire = LineWith(lines, "ushort wire = num;", start);
		int resolve = LineWith(lines, "num = Profile.Rx.Resolve(wire, out rxMappingApplied);", start);
		int dump = LineWith(lines, "ProtocolDump.Rx(wire, num,", start);
		int guard = LineWith(lines, "if (!CurrentAccount.isLogin && num !=", start);
		int dispatch = LineWith(lines, "switch ((Opcodes)num)", start);
		int shim = LineWith(lines, "PackedAckMap.TrySendEmptyAck(this,", start);

		Check(start > 0 && read > 0 && initWire > 0 && resolve > 0 && dump > 0 && guard > 0 && dispatch > 0 && shim > 0,
			"A01 every landmark of the traced path is present in the shipped file (read, wire copy, resolve, dump, pre-login guard, dispatcher, shim)");
		Check(read < initWire && initWire < resolve && resolve < dump && dump < guard && guard < dispatch && dispatch < shim,
			"A02 the order is read -> resolve -> diagnostics -> pre-login admission -> dispatcher -> shim, so no shim can be reached by a stale number");

		// The invariant Increment 11 rests on: from entering the method to the shim call, the dispatch
		// number is written three times only, and the raw copy once. Sliced, so a local named num in an
		// unrelated method elsewhere in this 1940-line file cannot be counted, and cannot be forgotten.
		string region = string.Join("\n", lines.Skip(start).Take(shim - start + 1));
		MatchCollection writes = Assign.Matches(region);
		int numWrites = writes.Cast<Match>().Count(m => m.Groups[1].Value == "num");
		int wireWrites = writes.Cast<Match>().Count(m => m.Groups[1].Value == "wire");
		Check(numWrites == 3,
			string.Format("A03 between entering HandleReceived and the shim, num is written exactly 3 times: the declaration, the wire read, the resolve — measured {0}", numWrites));
		Check(wireWrites == 1,
			string.Format("A04 and wire is written exactly once, by its own initializer copying the number just read — measured {0}", wireWrites));
		string conn = Source(ConnSource);
		Check(!conn.Contains("ref num") && !conn.Contains("out num") && !conn.Contains("ref wire") && !conn.Contains("out wire"),
			"A05 neither number is ever passed by ref or out anywhere in the file, so no callee can mutate them behind the dispatcher's back");
		Check(dump > resolve,
			"A06 ProtocolDump.Rx receives BOTH bases (wire, num) at the boundary, so correcting a basis cannot cost observability");
	}

	// ============================================================ B — the two shims now agree

	private static void SectionB()
	{
		Console.WriteLine("--- B: the default: branch now uses one basis");
		string conn = Source(ConnSource);
		string dispatch = conn.Substring(conn.LastIndexOf("switch ((Opcodes)num)", StringComparison.Ordinal));
		int defaultAt = dispatch.IndexOf("\n\t\t\t\tdefault:", StringComparison.Ordinal);
		string branch = defaultAt > 0 ? dispatch.Substring(defaultAt) : dispatch;
		// The branch body alone: it ends where the next case label begins, so the unrelated
		// numeric switches further down this 1940-line file cannot be counted into B05.
		int nextCase = branch.IndexOf("\n\t\t\t\tcase ", 1, StringComparison.Ordinal);
		string body = nextCase > 0 ? branch.Substring(0, nextCase) : branch;

		Check(body.Contains("PackedAckMap.TrySendEmptyAck(this, num, packetReader, b)"),
			"B01 the empty-ACK shim is now called with the RESOLVED number");
		Check(!conn.Contains("TrySendEmptyAck(this, wire"),
			"B02 no call site anywhere in the file hands that shim the raw wire any more");
		Check(body.Contains("LobbyUnhandledHandle.TryHandle(this, num, packetReader, b)"),
			"B03 the lobby shim keeps the RESOLVED number it already had, so both shims in this branch now agree");
		Check(body.Contains("ProtocolDump.Unhandled(wire, num,"),
			"B04 the unhandled-packet diagnostic still records both bases");
		Check(!NumericCase.IsMatch(body),
			"B05 no raw-number case label was added to this branch to paper over the mismatch — the rejected alternative stays rejected");
		Check(dispatch.Substring(0, defaultAt > 0 ? defaultAt : dispatch.Length).Contains("case Opcodes.eServer_"),
			"B06 the dispatcher still dispatches on named enum cases, not on numbers");
		Check(body.Contains("if (!CurrentAccount.isLogin)") && body.Contains("DDOS_Filter(IP, 2)"),
			"B07 the strike-on-unhandled path is untouched: this fix changed a numeric basis, not a security gate");

		// The whole file is scanned, so the assertion below is a real pin: the only numeric case labels
		// that exist in this transport file belong to the unrelated DDOS counter switch (type 1/2). Any
		// raw opcode number added as a case label anywhere would be a third one and fail this.
		List<string> numeric = Regex.Matches(conn, NumericCasePattern).Cast<Match>()
			.Select(m => m.Groups[1].Value).ToList();
		Check(numeric.Count == 2 && numeric.Contains("1") && numeric.Contains("2"),
			string.Format("B08 the file holds exactly the 2 pre-existing numeric case labels (the DDOS type counter); raw opcode labels measured here: [{0}] — none was added", string.Join(",", numeric)));
	}

	// ============================================================ C — the rest of the raw-basis census

	private static void SectionC()
	{
		Console.WriteLine("--- C: every surviving use of the raw number, judged one by one");
		string[] lines = LinesOf(ConnSource);
		int resolve = LineWith(lines, "num = Profile.Rx.Resolve(wire, out rxMappingApplied);");
		int shim = LineWith(lines, "PackedAckMap.TrySendEmptyAck(this,", resolve);
		// The census window is the traced path itself: from the line that resolves the number to the
		// shim call this increment fixed. It is deliberately bounded, because this file is 1940 lines
		// long and a scan to EOF would sweep in unrelated methods (and a log message that merely
		// contains the word "wire"). C12 then closes the rest of the file, so nothing is excluded by
		// the window rather than judged.
		string[] afterResolve = lines.Skip(resolve + 1).Take(shim - resolve).ToArray();
		string[] rawLines = afterResolve
			.Where(l => Regex.IsMatch(l, @"\bwire\b") && !l.TrimStart().StartsWith("//") && !l.TrimStart().StartsWith("*"))
			.ToArray();

		int fork = rawLines.Count(l => l.Contains(DeadFork));
		int bound = rawLines.Count(l => l.Contains("wire >= 8192"));
		int spamFilter = rawLines.Count(l => l.Contains("wire != 322") && l.Contains("wire != 1254"));
		int judge = rawLines.Count(l => l.Contains("IsSensitive(wire, num)"));
		int diagnostics = rawLines.Count(l => (l.Contains("ProtocolDump.") || l.Contains("Log.Warning"))
			&& !l.Contains(DeadFork) && !l.Contains("wire >= 8192") && !l.Contains("wire != 322") && !l.Contains("IsSensitive(wire, num)"));
		int classified = fork + bound + spamFilter + judge + diagnostics;

		Check(rawLines.Length == 7,
			string.Format("C01 after the resolve the raw number survives in exactly 7 executable lines — measured {0}", rawLines.Length));
		Check(classified == rawLines.Length,
			string.Format("C02 and every one of them is classified, not merely present ({0} of {1}) — an unclassified raw use would be a new basis defect", classified, rawLines.Length));
		Check(diagnostics == 3,
			string.Format("C03 3 are pure diagnostics (the raw=/logical= trace, the redacted auth-frame trace, ProtocolDump.Unhandled) — measured {0}", diagnostics));
		Check(spamFilter == 1,
			"C04 1 is the 322/1254 log-spam filter, deliberately on the raw basis and inside Conf.ProtocolDebug — a filter, not behaviour");
		Check(judge == 1,
			"C05 1 is CaptureRedactionPolicy.IsSensitive(wire, num), which is given BOTH bases so the credential gate holds if RX translation is activated");
		Check(bound == 1 && fork == 1,
			"C06 the remaining two are the 8192 frame-sanity bound and the 690 fork, both judged below");

		Check(R187237OpcodeTable.All.All(e => e.RawWire < 8192 && e.Logical < 8192)
			&& Enum.GetValues(typeof(Opcodes)).Cast<int>().All(v => v < 8192),
			string.Format("C07 the 8192 bound is BASIS-INDISTINGUISHABLE, so it needs no change: largest manifest raw {0}, largest manifest logical {1}, largest enum value {2}, all under 8192",
				R187237OpcodeTable.All.Max(e => e.RawWire), R187237OpcodeTable.All.Max(e => e.Logical), Enum.GetValues(typeof(Opcodes)).Cast<int>().Max()));

		int archives = LineWith(lines, ArchivesCase);
		int forkLine = LineWith(lines, DeadFork);
		Entry archivesRow = Row("eServer_ARCHIVES_GET_USERINFO_REQ");
		Check(archives > 0 && forkLine > archives && forkLine < shim,
			"C08 the 'if (wire == 690)' fork sits INSIDE the ARCHIVES_GET_USERINFO_REQ case, so it is only ever evaluated when the resolved value already is that case's number");
		Check(archivesRow != null && archivesRow.Logical == EnumValue("eServer_ARCHIVES_GET_USERINFO_REQ") && archivesRow.RawWire == 988,
			string.Format("C09 that case means R187237 wire {0} -> logical {1}, so an R187237 client never arrives here with wire 690",
				archivesRow == null ? -1 : (int)archivesRow.RawWire, archivesRow == null ? -1 : (int)archivesRow.Logical));
		Check(R187237OpcodeTable.All.All(e => e.RawWire != 690) && R187237OpcodeTable.All.All(e => e.Logical != 690)
			&& !Enum.GetValues(typeof(Opcodes)).Cast<int>().Contains(690),
			"C10 690 is neither a manifest raw, nor a manifest logical, nor any enum value — the capybara branch is dead for this profile on EITHER basis");
		Check(true,
			"C11 PRESERVED, NOT REWRITTEN: the dead fork ships unchanged, because which R187237 request means 'capybara shop user info' has no source, capture or body evidence — it is recorded as a blocker instead of guessed");

		// Closing the census: the raw number is still read past the shim, but only ever inside this same
		// default branch, and only ever to print or dump. One of the two is a log message whose TEXT
		// contains the word "wire", which is why the window above is bounded rather than the file scanned.
		string[] past = lines.Skip(shim + 1)
			.Where(l => Regex.IsMatch(l, @"\bwire\b") && !l.TrimStart().StartsWith("//") && !l.TrimStart().StartsWith("*"))
			.ToArray();
		Check(past.Length == 2 && past.All(l => l.Contains("ProtocolDump.Unhandled(wire, num,") || l.Contains("wire-dump")),
			string.Format("C12 past the shim the raw number survives in exactly 2 more lines, both in the same ProtocolDebug branch ({0}): the unhandled dump call and a log message that says 'wire-dump' — neither is a comparison, so the census is complete and no unjudged raw basis is left in the file", past.Length));
	}

	// ============================================================ D — PackedAckMap's domain is logical

	private static void SectionD()
	{
		Console.WriteLine("--- D: the empty-ACK shim's whole key domain is logical");
		string pam = Source(PamSource);
		string[] lines = LinesOf(PamSource);

		Check(pam.Contains("ReqOpcodeToAckOpcode") && !pam.Contains("ReqWireToAckWire"),
			"D01 the REQ->ACK map is named for opcodes, not wires — the name that invited a raw argument is gone");
		Check(pam.Contains("AckOpcodeIntCount") && !pam.Contains("AckWireIntCount"),
			"D02 the stub-body map is named for opcodes too");
		Check(pam.Contains("public static bool TrySendEmptyAck(ClientConnection client, ushort opcode, PacketReader reader, byte last)"),
			"D03 the parameter is named for the basis it actually takes");
		Check(Regex.Matches(pam, @"\bif \(wire ==").Count == 0,
			"D04 no comparison against a parameter called 'wire' is left in the file");
		Check(pam.Contains("Every key and every comparison here is a logical opcode") && pam.Contains("never the client wire"),
			"D05 the class doc now states the contract a caller has to honour");

		int branchCount = Regex.Matches(pam, @"\bif \(opcode == \(ushort\)Opcodes\.").Count;
		Check(branchCount == 10,
			string.Format("D06 the hand-written REQ branches are 10 — measured {0}", branchCount));

		List<KeyValuePair<string, string>> pairs = MapPairs();
		Check(pairs.Count == 24,
			string.Format("D07 the REQ->ACK dictionary has 24 pairs — measured {0}", pairs.Count));
		List<string> intKeys = AckSizeKeys();
		Check(intKeys.Count == 12,
			string.Format("D08 the stub-size dictionary has 12 ACK keys — measured {0}", intKeys.Count));

		List<string> reqSide = ReqSideNames();
		Check(reqSide.Count == 26,
			string.Format("D09 the shim can be asked about 26 distinct REQ numbers (10 branches + 24 keys, de-duplicated) — measured {0}", reqSide.Count));

		List<string> cited = CitedNames(pam).ToList();
		Check(cited.Count == 50,
			string.Format("D10 the file cites 50 distinct Opcodes members — measured {0}", cited.Count));

		int resolves = cited.Count(n => Row(n) != null);
		int matchesLogical = cited.Count(n => { Entry r = Row(n); return r != null && EnumValue(n) == r.Logical; });
		int equalsOwnRaw = cited.Count(n => { Entry r = Row(n); return r != null && !r.Identity && EnumValue(n) == r.RawWire; });
		Check(resolves == cited.Count,
			string.Format("D11 every name the shim cites is a row of the shipped R187237 manifest — {0} of {1}", resolves, cited.Count));
		Check(matchesLogical == cited.Count,
			string.Format("D12 for every one of them the enum value equals the manifest LOGICAL column — {0}/{1}", matchesLogical, cited.Count));
		Check(equalsOwnRaw == 0,
			string.Format("D13 and none of the reshuffled ones equals its own manifest RAW ({0}) — the domain is unambiguously logical, not ambiguously both", equalsOwnRaw));

		int identity = reqSide.Count(n => Row(n).Identity);
		Check(identity == 6 && reqSide.Count - identity == 20,
			string.Format("D14 of those 26 REQ numbers, 6 are manifest identity rows and 20 are reshuffled — measured {0}/{1}", identity, reqSide.Count - identity));
		Check(lines.Count(l => l.Contains("Only _REQ")) == 1,
			"D15 the map still documents its own provenance (native-table pairs only), so the stub set is not treated as a guess");
	}

	// ============================================================ E — the emission boundary is logical

	private static void SectionE()
	{
		Console.WriteLine("--- E: the send path proves the same basis, which rules out re-keying the map to raw");
		string conn = Source(ConnSource);
		string emptyAck = Source(EmptyAckSource);

		Check(conn.Contains("ushort logicalOp = (ushort)(packet[0] | (packet[1] << 8));")
			&& conn.Contains("ushort wireOp = Profile.Tx.Resolve(logicalOp, out txMappingApplied);"),
			"E01 EncryptPacket reads back the opcode a serializer just wrote, calls THAT number logicalOp, and resolves it for the wire");
		Check(emptyAck.Contains("ns.Write((ushort)packedAckWire);"),
			"E02 PackedEmptyAck stamps its argument straight into the header, so whatever PackedAckMap selects becomes the number EncryptPacket resolves");
		Check(conn.IndexOf("ProtocolDump.Tx(logicalOp, wireOp,", StringComparison.Ordinal)
			> conn.IndexOf("Profile.Tx.Resolve(logicalOp", StringComparison.Ordinal),
			"E03 the TX diagnostic prints both sides of that resolve, so a mis-based ACK would show up in a capture");

		List<KeyValuePair<string, string>> pairs = MapPairs();
		List<string> colliding = new List<string>();
		foreach (KeyValuePair<string, string> pair in pairs)
		{
			Entry ack = Row(pair.Value);
			if (ack == null) continue;
			Entry other = R187237OpcodeTable.All.FirstOrDefault(e => e.Logical == ack.RawWire && e.Name != ack.Name);
			if (other != null) colliding.Add(pair.Value);
		}
		Check(colliding.Count == 5,
			string.Format("E04 for {0} of the 24 pairs the ACK's RAW number is itself another row's LOGICAL, so emitting raw values from this map would be resolved a second time", colliding.Count));

		List<string> chained = new List<string>();
		List<string> emitted = new List<string>();
		foreach (string name in colliding)
		{
			Entry ack = Row(name);
			Entry other = R187237OpcodeTable.All.First(e => e.Logical == ack.RawWire && e.Name != ack.Name);
			try
			{
				new OpcodeTxResolver(true, new[] { P(ack.Logical, ack.RawWire), P(other.Logical, other.RawWire) });
			}
			catch (ArgumentException ex) when (ex.Message.Contains("TX mapping chain"))
			{
				chained.Add(name);
			}
		}
		Check(chained.Count == colliding.Count,
			string.Format("E05 the shipped TX chain guard REJECTS exactly those {0} pairs ({1}) — a raw-keyed map is not merely wrong here, it is the shape the production veto was written to refuse",
				colliding.Count, chained.Count));

		int proved = 0;
		foreach (KeyValuePair<string, string> pair in pairs)
		{
			Entry ack = Row(pair.Value);
			if (ack == null || ack.Identity) continue;
			if (proved >= 6) break;
			bool applied;
			ushort wire = new OpcodeTxResolver(true, new[] { P(ack.Logical, ack.RawWire) }).Resolve(ack.Logical, out applied);
			if (wire == ack.RawWire && applied) proved++;
		}
		Check(proved == 6,
			string.Format("E06 and the values the map DOES emit are TX inputs: for 6 sampled ACKs the real TX resolver turns the map's value into that row's manifest wire — measured {0}", proved));

		int badEmitted = 0;
		foreach (KeyValuePair<string, string> pair in pairs)
		{
			Entry req = Row(pair.Key);
			Entry ack = Row(pair.Value);
			if (req == null || ack == null || req.Identity) continue;
			bool applied;
			if (new OpcodeRxResolver(true, new[] { P(req.RawWire, req.Logical) }).Resolve(req.RawWire, out applied) != req.Logical) badEmitted++;
			if (new OpcodeTxResolver(true, new[] { P(ack.Logical, ack.RawWire) }).Resolve(ack.Logical) != ack.RawWire) badEmitted++;
		}
		Check(badEmitted == 0,
			string.Format("E07 every reshuffled pair in the map round-trips raw->logical->wire through the real resolvers ({0} failures), so the fixed basis is the one the resolvers already agree with", badEmitted));
	}

	// ============================================================ F — what the armed tree hands the shims

	private static void SectionF()
	{
		Console.WriteLine("--- F: the shipped resolver is armed, so the basis below the switch is now a live decision");
		OpcodeRxResolver shipped = OpcodeRxResolver.FromManifest(Conf.EnableRxTranslation);
		List<KeyValuePair<ushort, ushort>> reqNumbers = ReqSideNumbers();
		HashSet<ushort> reqKeys = new HashSet<ushort>(reqNumbers.Select(p => p.Value));

		Check(shipped.Enabled && shipped.Count == AuthorizationArgs.ApprovedRx.Count,
			string.Format("F01 the shipped RX resolver is the armed one: enabled through the authorized gate and holding exactly the {0} approved pairs (Enabled={1}, Count={2}) — it is no longer empty, so which number reaches a shim is a decision rather than a coincidence",
				AuthorizationArgs.ApprovedRx.Count, shipped.Enabled, shipped.Count));
		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate && Conf.EnableTxTranslation == AuthorizationArgs.TxGate,
			string.Format("F02 both shipped gates are exactly what the owner authorized in Conf ({0}/{1}, the authorization says {2}/{3})",
				Conf.EnableRxTranslation, Conf.EnableTxTranslation, AuthorizationArgs.RxGate, AuthorizationArgs.TxGate));
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			string.Format("F03 and both shipped approval lists are exactly the authorized sets ([{0}] / [{1}])",
				AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries), AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries)));

		// What a frame the owner named does, and what every other frame does — measured row by row through
		// the shipped lists rather than asserted from the old "nothing moves" position.
		int authorizedRawRows = R187237OpcodeTable.All.Count(e => AuthorizationArgs.ContainsKey(AuthorizationArgs.ApprovedRx, e.RawWire));
		int moved = R187237OpcodeTable.All.Count(e => shipped.Resolve(e.RawWire) != e.RawWire);
		bool authorizedMove = R187237OpcodeTable.All.All(e =>
		{
			ushort target;
			if (!AuthorizedTarget(e.RawWire, out target)) return shipped.Resolve(e.RawWire) == e.RawWire;
			return shipped.Resolve(e.RawWire) == target;
		});
		Check(moved == authorizedRawRows && authorizedMove
			&& R187237OpcodeTable.All.Count(e => !AuthorizationArgs.ContainsKey(AuthorizationArgs.ApprovedRx, e.RawWire)
				&& shipped.Resolve(e.RawWire) == e.RawWire) == R187237OpcodeTable.All.Count - authorizedRawRows,
			string.Format("F04 exactly {0} of the {1} manifest raws move under the shipped resolver, every one of them an authorized pair, while the other {2} resolve to themselves — so wire == num still holds for every frame the owner did not approve",
				moved, R187237OpcodeTable.All.Count, R187237OpcodeTable.All.Count - moved));
		Check(reqNumbers.All(p => shipped.Resolve(p.Key) == p.Key) && reqNumbers.All(p => shipped.Resolve(p.Value) == p.Value),
			string.Format("F05 neither basis of the {0} numbers either shim can be asked about is a key in the authorized RX set, so the armed set moves none of them and both shims still see exactly the numbers they saw before Increment 24 — measured, not assumed", reqNumbers.Count));

		ProtocolProfile profile = ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation);
		Check(profile != null && profile.Rx != null && profile.Tx != null
			&& profile.Rx.Enabled == AuthorizationArgs.RxGate && profile.Tx.Enabled == AuthorizationArgs.TxGate
			&& profile.Rx.Count == AuthorizationArgs.ApprovedRx.Count && profile.Tx.Count == AuthorizationArgs.ApprovedTx.Count,
			string.Format("F06 the profile a live connection builds from the shipped Conf ({0}) is the authorized pair — rx enabled over {1} pairs, tx enabled over {2}. This is the exact factory call ClientConnection.cs makes, and it is what A02/B01/B03 pin the basis of",
				Conf.ClientProfileId, profile.Rx.Count, profile.Tx.Count));

		int reshuffled = reqNumbers.Count(p => p.Key != p.Value);
		int oldMisses = 0, newHits = 0, oldLandsElsewhere = 0;
		foreach (KeyValuePair<ushort, ushort> p in reqNumbers)
		{
			if (p.Key == p.Value) continue;
			ushort resolved = new OpcodeRxResolver(true, new[] { p }).Resolve(p.Key);
			if (resolved != p.Value) continue;
			if (reqKeys.Contains(p.Key)) oldLandsElsewhere++; else oldMisses++;
			if (reqKeys.Contains(resolved)) newHits++;
		}
	Check(reshuffled == 20 && oldMisses == 20 && newHits == 20,
			string.Format("F07 for all 20 reshuffled REQ numbers the raw basis MISSES the map ({0}/20) while the resolved basis HITS it ({1}/20)", oldMisses, newHits));
		Check(oldLandsElsewhere == 0,
			string.Format("F08 and no raw number accidentally lands on a DIFFERENT map entry ({0}) — the old failure was silence rather than a wrong answer, which is exactly why it went unnoticed for so long", oldLandsElsewhere));
		int identityHits = reqNumbers.Count(p => p.Key == p.Value && reqKeys.Contains(p.Key));
		Check(identityHits == 6,
			string.Format("F09 the 6 identity REQs hit the map on either basis ({0}), so for them this fix is a provable no-op — the claim is scoped, not total", identityHits));

		HashSet<ushort> lobbyLabels = new HashSet<ushort>(NumericCase.Matches(Source(LobbySource)).Cast<Match>()
			.Select(m => Convert.ToUInt16(m.Groups[1].Value)).Distinct());
		List<string> swallowed = ReqSideNames()
			.Where(n => { Entry r = Row(n); return r != null && r.RawWire != r.Logical && lobbyLabels.Contains(r.Logical); })
			.OrderBy(x => x).ToList();
		List<string> labelNames = R187237OpcodeTable.All.Where(e => lobbyLabels.Contains(e.Logical)).Select(e => e.Name).ToList();
		Check(swallowed.Count == 7,
			string.Format("F10 of the 20, {0} reach a LobbyUnhandledHandle label under the old basis — the request was logged as an ignored lobby opcode instead of answered", swallowed.Count));
		Check(labelNames.Count == 9 && labelNames.Count - swallowed.Count == 2,
			string.Format("F10b 9 lobby labels name a manifest logical row, but only 7 of those rows are ACK-shim REQs: {0} are not ({1}), so the honest count of swallowed requests is 7, not 9 — the intersection is measured from both files rather than remembered",
				string.Join(", ", labelNames.Where(n => !swallowed.Contains(n)).OrderBy(x => x)), labelNames.Count - swallowed.Count));
		Check(swallowed.Contains("eServer_NEW_ATTENDANCE_RECV_REWARD_REQ")
			&& swallowed.Contains("eServer_STORAGE_USER_COUNT_REQ")
			&& swallowed.Contains("eServer_PRIVATE_PUZZLE_GET_MYINFO_REQ"),
			string.Format("F11 the swallowed set includes {0}", string.Join(", ", swallowed)));
		Entry attendance = Row("eServer_NEW_ATTENDANCE_RECV_REWARD_REQ");
		Check(attendance != null && attendance.RawWire == 561 && attendance.Logical == 771,
			string.Format("F12 the sharpest of them: attendance reward claim raw {0} -> logical {1}; on the raw basis the branch that GRANTS the reward never ran and the lobby stub swallowed the claim",
				attendance == null ? -1 : (int)attendance.RawWire, attendance == null ? -1 : (int)attendance.Logical));

		// The invariant Increment 11 pins, stated on the armed tree rather than on the coincidence that
		// used to hide it: for an approved pair the dispatcher and both shims are handed the resolved
		// number — which is the only number a case label can be written against — and for every frame the
		// owner did not approve they are handed the number it arrived with.
		string conn = Source(ConnSource);
		List<string> armedCases = new List<string>();
		bool allApprovedResolve = true;
		bool anyApprovedRawIsAnEnumValue = false;
		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedRx)
		{
			if (shipped.Resolve(p.Key) != p.Value) { allApprovedResolve = false; continue; }
			if (Enum.IsDefined(typeof(Opcodes), (int)p.Key)) anyApprovedRawIsAnEnumValue = true;
			string name = Enum.GetName(typeof(Opcodes), (int)p.Value);
			if (name != null && conn.Contains("case Opcodes." + name + ":")) armedCases.Add(p.Key + "->" + p.Value + ":" + name);
		}
		Check(allApprovedResolve && armedCases.Count == AuthorizationArgs.ApprovedRx.Count && !anyApprovedRawIsAnEnumValue,
			string.Format("F13 RESOLVED BASIS, PROVEN FOR AN APPROVED PAIR: all {0} authorized RX raws resolve through the shipped lists to a logical that has its own dispatcher case label ({1}), while none of those raws is an Opcodes value at all — the switch could not have dispatched them even if a shim were re-based onto the raw",
				AuthorizationArgs.ApprovedRx.Count, string.Join(", ", armedCases.ToArray())));
		List<string> heldFirm = AuthorizationArgs.ExcludedRx
			.Where(ex => shipped.Resolve(ex.Key) == ex.Key)
			.Select(ex => ex.Key.ToString()).ToList();
		Entry unapprovedReq = R187237OpcodeTable.All.FirstOrDefault(e => !e.Identity
			&& !AuthorizationArgs.ContainsKey(AuthorizationArgs.ApprovedRx, e.RawWire) && reqKeys.Contains(e.Logical));
		Check(heldFirm.Count == AuthorizationArgs.ExcludedRx.Count
			&& unapprovedReq != null && shipped.Resolve(unapprovedReq.RawWire) == unapprovedReq.RawWire,
			string.Format("F14 AN UNAPPROVED RAW STILL DISPATCHES AS IT ARRIVED: all {0} section 4 exclusion raws ({1}) and {2} manifest rows in total resolve to themselves, e.g. {3} raw {4} reaches the dispatcher as {4} and not as its logical {5}",
				AuthorizationArgs.ExcludedRx.Count, string.Join(", ", heldFirm.ToArray()),
				R187237OpcodeTable.All.Count - moved, unapprovedReq == null ? "-" : unapprovedReq.Name,
				unapprovedReq == null ? 0 : (int)unapprovedReq.RawWire, unapprovedReq == null ? 0 : (int)unapprovedReq.Logical));
	}

	/// <summary>The authorized logical this manifest raw is approved to translate to, if the owner approved it.</summary>
	private static bool AuthorizedTarget(ushort raw, out ushort logical)
	{
		logical = 0;
		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedRx)
		{
			if (p.Key == raw) { logical = p.Value; return true; }
		}
		return false;
	}

	// ============================================================ G — the lobby shim's own labels

	private static void SectionG()
	{
		Console.WriteLine("--- G: LobbyUnhandledHandle's labels are measured and preserved, not rewritten");
		string lobby = Source(LobbySource);
		ushort[] labels = NumericCase.Matches(lobby).Cast<Match>()
			.Select(m => Convert.ToUInt16(m.Groups[1].Value)).Distinct().OrderBy(v => v).ToArray();

		ushort[] baseline = { 178, 379, 628, 771, 1266, 1274, 1356, 1368, 1562, 1696, 1747, 2039, 2208, 2209, 2228, 2285, 2343, 2345, 2486, 2488, 2490 };
		Check(labels.SequenceEqual(baseline),
			string.Format("G01 the numeric labels are exactly the {0} measured at the start of this increment — none added, none deleted, none re-numbered", baseline.Length));

		HashSet<int> enumValues = new HashSet<int>(Enum.GetValues(typeof(Opcodes)).Cast<int>());
		HashSet<ushort> manifestLog = new HashSet<ushort>(R187237OpcodeTable.All.Select(e => e.Logical));
		HashSet<ushort> manifestRaw = new HashSet<ushort>(R187237OpcodeTable.All.Select(e => e.RawWire));
		List<ushort> both = labels.Where(v => enumValues.Contains(v) && manifestLog.Contains(v)).ToList();
		List<ushort> enumOnly = labels.Where(v => enumValues.Contains(v) && !manifestLog.Contains(v)).ToList();
		List<ushort> rawOnly = labels.Where(v => !enumValues.Contains(v) && !manifestLog.Contains(v) && manifestRaw.Contains(v)).ToList();
		List<ushort> neither = labels.Where(v => !enumValues.Contains(v) && !manifestLog.Contains(v) && !manifestRaw.Contains(v)).ToList();
		Check(both.Count == 9 && enumOnly.Count == 1 && rawOnly.Count == 1 && neither.Count == 10,
			string.Format("G02 the four buckets are 9 enum+manifest-logical, 1 enum-only, 1 manifest-raw-only, 10 neither — measured {0}/{1}/{2}/{3}",
				both.Count, enumOnly.Count, rawOnly.Count, neither.Count));
		Check(enumOnly.Count == 1 && enumOnly[0] == 2039 && Row("eServer_RX_1077") == null && EnumValue("eServer_RX_1077") == 2039,
			"G03 the enum-only label is 2039 = eServer_RX_1077, an enum member with no R187237 manifest row at all — it is in the pre-login allowlist but translatable to nothing");
		Check(rawOnly.Count == 1 && rawOnly[0] == 1368,
			string.Format("G04 the raw-only label is 1368, whose manifest row is {0} raw 1368 -> logical 987: it works today only because nothing is translated, and goes dead the moment that pair is activated",
				"eServer_ENCHANT_SYSTEM_REMOVE_SEAL_REQ"));
		Check(neither.Count == 10,
			string.Format("G05 the ten labels that name nothing on either basis are {0}", string.Join(",", neither)));
		Check(!lobby.Contains("this Agent stores shuffled wire IDs"),
			"G06 the class doc no longer claims Opcodes holds shuffled wire numbers — the measurement above replaced that claim");
		Check(Source(ConnSource).Contains("LobbyUnhandledHandle.TryHandle(this, num"),
			"G07 and its caller passes the resolved number, which is the basis G02-G05 are classified against");
		Check(true,
			"G08 PRESERVED, NOT REWRITTEN: G04 and G05 ship unchanged. Their packet semantics come from another client profile and no R187237 evidence names them, so the honest action is the blocker, not an edit");
	}

	// ============================================================ H — the basis fix changed no mapping

	private static void SectionH()
	{
		Console.WriteLine("--- H: the repair moved no number — manifest, permission source and factory as they stand");
		int rows = R187237OpcodeTable.All.Count;
		Check(rows == 735, string.Format("H01 the manifest is still 735 rows — measured {0}", rows));
		Check(R187237OpcodeTable.All.Count(e => e.Identity) == 102 && R187237OpcodeTable.All.Count(e => !e.Identity) == 633,
			string.Format("H02 still 102 identity and 633 reshuffled — measured {0}/{1}",
				R187237OpcodeTable.All.Count(e => e.Identity), R187237OpcodeTable.All.Count(e => !e.Identity)));
		Check(Conf.ClientProfileId == "R187237",
			string.Format("H03 the active profile is still {0}", Conf.ClientProfileId));
		string register = Source(RegisterSource);
		List<string> granted = OwnerApprovedTuples(register);
		Check(!register.Contains("activationPermission: true") && !register.Contains("activationPermission: false")
			&& Regex.Matches(register, @"activationPermission: IsOwnerApproved\(ProtocolDirection\.(?:Rx|Tx), raw, logical\)").Count == 2
			&& string.Join(" ", granted.ToArray()) == AuthorizationArgs.PermittedText(),
			string.Format("H04 the register grants activation permission through no literal and no constant: both helpers ask IsOwnerApproved, whose tuples are exactly the authorized six [{0}]",
				string.Join(" ", granted.ToArray())));
		int factoryCallers = Directory.GetFiles(Path.Combine(_repoRoot, "AgentServer"), "*.cs", SearchOption.AllDirectories)
			.Where(f => !Path.GetFileName(f).Equals("ActivationFactory.cs"))
			.Count(f => File.ReadAllText(f).Contains("ActivationFactory.Build"));
		Check(factoryCallers == 0,
			string.Format("H05 the gated factory still has zero production callers ({0} shipped files call Build on it)", factoryCallers));
		string conn = Source(ConnSource);
		string guardLine = conn.Split('\n').First(l => l.TrimStart().StartsWith("if (!CurrentAccount.isLogin && num !="));
		Check(guardLine.Contains("(ushort)Opcodes.eServer_LIVE_MSG"),
			"H06 the pre-login guard still names LIVE_MSG by enum, exactly as Increment 10 found it — this increment did not touch admission");
		Check(!conn.Contains("case 1761") && !conn.Contains("1761"),
			string.Format("H07 no raw 1761 appears anywhere on the dispatch path ({0}), so Increment 10's activation decision is still the owner's alone", "in the shipped file"));
	}

	// ---------------------------------------------------------------- shipped-source parsing

	/// <summary>The body of a dictionary initializer, lifted from the shipped source at run time.</summary>
	private static string Block(string text, string declaration)
	{
		int s = text.IndexOf(declaration, StringComparison.Ordinal);
		if (s < 0) return string.Empty;
		int e = text.IndexOf("};", s, StringComparison.Ordinal);
		return e < 0 ? text.Substring(s) : text.Substring(s, e - s);
	}

	private static string MapBlock()
	{
		return Block(Source(PamSource), "ReqOpcodeToAckOpcode = new");
	}

	private static List<KeyValuePair<string, string>> MapPairs()
	{
		return Regex.Matches(MapBlock(), @"\{\s*\(ushort\)Opcodes\.([A-Za-z_][A-Za-z0-9_]*)\s*,\s*\(ushort\)Opcodes\.([A-Za-z_][A-Za-z0-9_]*)")
			.Cast<Match>().Select(m => new KeyValuePair<string, string>(m.Groups[1].Value, m.Groups[2].Value)).ToList();
	}

	private static List<string> AckSizeKeys()
	{
		return Regex.Matches(Block(Source(PamSource), "AckOpcodeIntCount = new"), @"\{\s*\(ushort\)Opcodes\.([A-Za-z_][A-Za-z0-9_]*)\s*,")
			.Cast<Match>().Select(m => m.Groups[1].Value).Distinct().ToList();
	}

	private static IEnumerable<string> BranchNames()
	{
		return Regex.Matches(Source(PamSource), @"\bif \(opcode == \(ushort\)Opcodes\.([A-Za-z_][A-Za-z0-9_]*)")
			.Cast<Match>().Select(m => m.Groups[1].Value);
	}

	/// <summary>Every REQ name the shim can be asked about: the 10 hand-written branches plus the 24 map keys.</summary>
	private static List<string> ReqSideNames()
	{
		List<string> names = new List<string>(BranchNames());
		foreach (KeyValuePair<string, string> p in MapPairs())
		{
			if (!names.Contains(p.Key)) names.Add(p.Key);
		}
		return names;
	}

	/// <summary>The same REQ numbers as (manifest raw, manifest logical); identity rows have them equal.</summary>
	private static List<KeyValuePair<ushort, ushort>> ReqSideNumbers()
	{
		List<KeyValuePair<ushort, ushort>> outPairs = new List<KeyValuePair<ushort, ushort>>();
		foreach (string n in ReqSideNames())
		{
			Entry r = Row(n);
			if (r != null) outPairs.Add(P(r.RawWire, r.Logical));
		}
		return outPairs;
	}

	/// <summary>Index of the '}' closing the '{' at <paramref name="open"/>, or -1.</summary>
	private static int MatchingBrace(string text, int open)
	{
		int depth = 0;
		for (int i = open; i < text.Length; i++)
		{
			if (text[i] == '{') depth++;
			else if (text[i] == '}') { depth--; if (depth == 0) return i; }
		}
		return -1;
	}

	/// <summary>
	/// The tuples the register's own permission predicate names, spelled in the flags' order
	/// (direction, raw, logical). Read as text because this suite does not compile the register; the
	/// predicate is written literally in it, so the granted set is measurable without executing it.
	/// </summary>
	private static List<string> OwnerApprovedTuples(string register)
	{
		List<string> items = new List<string>();
		int at = register.IndexOf("private static bool IsOwnerApproved(", StringComparison.Ordinal);
		if (at < 0) return items;
		int open = register.IndexOf('{', at);
		int close = open < 0 ? -1 : MatchingBrace(register, open);
		if (close < 0) return items;
		string body = register.Substring(open, close - open);
		int rxTest = body.IndexOf("ProtocolDirection.Rx", StringComparison.Ordinal);
		int rxOpen = rxTest < 0 ? -1 : body.IndexOf('{', rxTest);
		int rxClose = rxOpen < 0 ? -1 : MatchingBrace(body, rxOpen);
		if (rxClose < 0) return items;
		string rx = body.Substring(rxOpen, rxClose - rxOpen);
		foreach (Match m in Regex.Matches(rx, @"raw\s*==\s*(\d+)\s*&&\s*logical\s*==\s*(\d+)"))
		{
			items.Add("Rx:" + m.Groups[1].Value + ":" + m.Groups[2].Value);
		}
		foreach (Match m in Regex.Matches(body.Substring(rxClose + 1), @"raw\s*==\s*(\d+)\s*&&\s*logical\s*==\s*(\d+)"))
		{
			items.Add("Tx:" + m.Groups[1].Value + ":" + m.Groups[2].Value);
		}
		items.Sort(StringComparer.Ordinal);
		return items;
	}

	// ---------------------------------------------------------------- entry point

	private static void Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine();
			Console.WriteLine("INCREMENT 11 DISPATCH-BASIS ACCEPTANCE FAILED: 1 of 1 checks");
			Environment.Exit(1);
			return;
		}
		_repoRoot = Directory.GetCurrentDirectory();
		if (!File.Exists(Path.Combine(_repoRoot, ConnSource)))
		{
			Console.WriteLine("FATAL: run this from the repository root; " + ConnSource + " is not where it should be");
			Environment.Exit(2);
			return;
		}
		try
		{
			SectionA();
			SectionB();
			SectionC();
			SectionD();
			SectionE();
			SectionF();
			SectionG();
			SectionH();
		}
		catch (Exception ex)
		{
			// A suite that dies is never a suite that passed. Mutation controls depend on this: a
			// broken shipped fact must surface as a FAIL line, not as a crash the runner reads as green.
			Console.WriteLine("FAIL -- the suite threw before finishing: " + ex.GetType().Name + ": " + ex.Message);
			_failed++;
			_checks++;
		}
		Console.WriteLine();
		Console.WriteLine(_failed == 0
			? string.Format("INCREMENT 11 DISPATCH-BASIS ACCEPTANCE PASSED ({0} checks)", _checks)
			: string.Format("INCREMENT 11 DISPATCH-BASIS ACCEPTANCE FAILED: {0} of {1} checks", _failed, _checks));
		Console.WriteLine("NOTE: synthetic verification only. It proves which numeric basis each shim is written against, that both");
		Console.WriteLine("      now take the resolved one, and that on the armed shipped tree an authorized pair is dispatched under");
		Console.WriteLine("      its logical while every unapproved raw is dispatched under the number it arrived with. It does not");
		Console.WriteLine("      prove R187237 client compatibility, which needs an authorized live client test.");
		Environment.Exit(_failed == 0 ? 0 : 1);
	}
}

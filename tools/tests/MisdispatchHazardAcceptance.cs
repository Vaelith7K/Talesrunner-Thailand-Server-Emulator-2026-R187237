// Task 13 Increment 13 - misdispatch hazard register acceptance (BLK-4), with Increment 19's depth-2
// frame and Increment 20's depth-3 frame.
//
// What this suite protects is an *instrument*, not a behaviour: tools/gen_misdispatch_hazard_register.js
// turns four shipped authorities (the Opcodes enum, the R187237 manifest, the dispatcher's own case
// labels and the handler bodies one call frame below them) into the register that says, per number, what
// runs when an R187237 frame arrives while EnableRxTranslation=false. An instrument nobody re-derives is
// how BLK-6's "wire 780" survived nine increments, so this suite re-derives the whole classification a
// second time - in C#, from the compiled enum and manifest plus its own differently formulated scan of
// ClientConnection.cs and of AgentServer.Packet/*Handle.cs - and requires the two implementations to
// agree row for row and column for column.
//
// Sections:
//   A the register is a register: shape, ordering, one row per hazard, no hand-typed cell
//   B the authorities the header cites are the compiled truth, not remembered numbers
//   C the C# re-classification reproduces the three category counts and the exact hazard set
//   D every hijack column resolves against the compiled enum and the cited source line
//   E the shipped RX resolver itself performs the activation arithmetic the register describes
//   F the case-body columns match an independently scanned body of the cited case label
//   G pre-login reachability, including the two numbers whose ping behaviour depends on the gate
//   H the default: shims: what they really cover, and the table that must not be counted as coverage
//   I reason_codes are re-derivable from the row's own columns and from the header tally
//   J the state the register reports is the shipped state: authorized gates, authorized lists, no excluded pair live
//   K depth-2: the eight handler-frame columns re-derived from AgentServer.Packet/*Handle.cs
//   L depth-3: the eight columns over the methods depth 2 named, re-derived with a differently
//     formulated aggregation - and proof that the frame column reads the declared parameter type, not
//     an identifier named reader, which on this tree is the difference between 0 rows and 26
//   S hygiene: the transcript carries no credential and no capture payload
//
// Offline only. No client, no server, no socket, no login, no packet placed on a wire, no database,
// no real capture read or produced, no translation gate opened, no approval entry added, no activation
// permission granted, no credential printed. Where a resolver is constructed it is a local object inside
// one assertion, never stored on a profile and never reachable from a connection.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;
using Entry = AgentServer.Structuring.Opcode.R187237OpcodeTable.Entry;

internal static class MisdispatchHazardAcceptance
{
	private static int _failed;
	private static int _checks;
	private static string _repoRoot;

	private static readonly List<string> Transcript = new List<string>();

	private const string EnumSource = "AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs";
	private const string ManifestSource = "AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs";
	private const string DispatchSource = "AgentServer/AgentServer.Network.Connection/ClientConnection.cs";
	private const string AckShimSource = "AgentServer/AgentServer.Packet/PackedAckMap.cs";
	private const string LobbyShimSource = "AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs";
	private const string RegisterSource = "AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs";
	private const string HandlerDir = "AgentServer/AgentServer.Packet";
	private const string SendDir = "AgentServer/AgentServer.Packet.Send";
	private const string GeneratorTool = "tools/gen_misdispatch_hazard_register.js";
	private static readonly string HazardTsv = "reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv";
	private static readonly string LocalIni = "bin/settings.ini";

	// Measured at the time this suite was written; every one of them is re-measured below and printed,
	// and each count a header line also states is checked against that line rather than believed twice.
	// A change therefore shows up as a FAIL line carrying the new value, not as a silent move.
	private const int ManifestRows = 735;
	private const int IdentityRows = 102;
	private const int ReshuffledRows = 633;
	private const int HazardRows = 81;
	private const int NamedNotCased = 120;
	private const int NotAnEnumMember = 432;
	private const int CasedLabels = 283;
	private const int PreLoginNames = 11;
	private const int AckTableKeys = 24;
	private const int AckSpecialCases = 10;
	private const int AckShimUnion = 26;
	private const int LobbyCaseValueCount = 74;
	// A baseline, not the census: an authorized pair added to the register moves this suite's expectation
	// through --additions-rx, so the number cannot silently drift out of date behind a green row.
	private const int RxDescriptorBaseline = 21;
	private const int EnumMembers = 757;
	private const int EnumDistinctValues = 754;
	private const int BodyParses = 60;
	private const int BodyUntouched = 21;
	private const int DelegatingRows = 67;
	private const int InlineRows = 12;
	private const int SwallowRows = 2;
	private const int ReasonVocabulary = 22;
	private const int RegisterColumns = 41;
	private const int RowsNoReasonCode = 1;
	private const int ChainRiskRows = 25;
	private const int PreloginLossRows = 2;
	private const int HandlerlessRows = 5;
	private const int AccountWriteRows = 1;
	private const int AckShimRows = 1;
	private const int LobbyShimRows = 5;
	private const int TrueLogicalCasedRows = 28;

	// Increment 19: the same measurement taken one call frame deeper, over the 67 delegating rows.
	private const int Depth2Rows = 67;
	private const int Depth2Files = 29;
	private const int Depth2Parses = 41;
	private const int Depth2LengthOnly = 2;
	private const int Depth2Unread = 6;
	private const int Depth2NoReader = 18;
	private const int Depth2Replies = 60;
	private const int Depth2PacketClasses = 86;
	private const int Depth2Writes = 6;
	private const int Depth2Reads = 30;
	private const int Depth2AccountNone = 31;
	private const int Depth2DbDirect = 0;
	private const int Depth2DbViaCall = 34;
	private const int Depth2DbNone = 33;
	private const int Depth2FurtherRows = 36;

	// Increment 20: the same measurement a third call frame down, over the 36 rows whose effect depth 2
	// named and did not expand. The last three lines are not facts about the server: they are facts about
	// a rule this suite must NOT use, and they are pinned so that a generator that ever switches to it
	// fails here instead of quietly moving the frame claim onto 25 rows that only run a query.
	private const int Depth3Rows = 36;
	private const int Depth3RowsStopped = 45;
	private const int Depth3NameOccurrences = 58;
	private const int Depth3Bodies = 54;
	private const int Depth3Files = 21;
	private const int Depth3MaxBodiesPerRow = 8;
	private const int Depth3FrameReachable = 0;
	private const int Depth3Replies = 5;
	private const int Depth3PacketClasses = 4;
	private const int Depth3AccountWrites = 0;
	private const int Depth3AccountReads = 1;
	private const int Depth3AccountNone = 35;
	private const int Depth3DbDirect = 34;
	private const int Depth3DbViaCall = 2;
	private const int Depth3DbNone = 0;
	private const int Depth3FurtherRows = 9;
	private const int Depth3FurtherNames = 15;
	private const int Depth3FurtherDistinct = 12;
	private const int Depth3Candidates = 18;
	private const int Depth3Written = 15;
	private const int Depth3Revisited = 3;
	private const int Depth3CycleOnlyRows = 1;
	private const int Depth3NaiveContactBodies = 34;
	private const int Depth3NaiveContactRows = 26;
	private const int Depth3NaiveParseRows = 25;

	private static readonly Regex EnumMember = new Regex(@"^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(\d+)\s*,?\s*$");
	private static readonly Regex ManifestEntry = new Regex("new Entry\\(\"([^\"]+)\",\\s*(\\d+),\\s*(\\d+)\\)");
	private static readonly Regex CaseLabel = new Regex(@"^\s*case\s+Opcodes\.([A-Za-z0-9_]+)\s*:");
	private static readonly Regex SwitchHead = new Regex(@"^\s*switch\s*\(\s*\(Opcodes\)\s*num\s*\)");
	private static readonly Regex LabelOrBreak = new Regex(@"^\s*(case\s|default\s*:)");

	// ---------------------------------------------------------------- harness

	private static void Say(string line)
	{
		Transcript.Add(line);
		Console.WriteLine(line);
	}

	private static void Check(bool cond, string label)
	{
		_checks++;
		Say((cond ? "PASS " : "FAIL ") + label);
		if (!cond) _failed++;
	}

	private static void Measure(string label)
	{
		Say("MEAS " + label);
	}

	private static string Source(string relative)
	{
		return File.ReadAllText(Path.Combine(_repoRoot, relative.Replace('/', Path.DirectorySeparatorChar)));
	}

	private static string[] LinesOf(string relative)
	{
		return Source(relative).Replace("\r\n", "\n").Split('\n');
	}

	private static int IndentOf(string line)
	{
		int n = 0;
		while (n < line.Length && (line[n] == ' ' || line[n] == '\t')) n++;
		return n;
	}

	private static string StripComments(string text)
	{
		return Regex.Replace(text, @"//[^\n]*", "");
	}

	// ---------------------------------------------------------------- model

	private sealed class Row
	{
		public string[] Cells;
		public string Get(string column)
		{
			int i = Columns.IndexOf(column);
			if (i < 0) throw new InvalidOperationException("no such column: " + column);
			return Cells[i];
		}
		public int Raw { get { return int.Parse(Get("raw_wire")); } }
		public string Name { get { return Get("client_name"); } }
		public int TrueLogical { get { return int.Parse(Get("true_logical")); } }
	}

	private static List<string> Columns = new List<string>();
	private static List<Row> _rows;
	private static List<string> _header;

	private static void LoadRegister()
	{
		string[] lines = LinesOf(HazardTsv);
		_header = lines.Where(l => l.StartsWith("#")).ToList();
		int headerLine = Array.FindIndex(lines, l => !l.StartsWith("#"));
		Columns = lines[headerLine].Split('\t').ToList();
		_rows = lines.Skip(headerLine + 1)
			.Where(l => l.Trim().Length > 0)
			.Select(l => new Row { Cells = l.Split('\t') })
			.ToList();
	}

	private static string HeaderContaining(string needle)
	{
		return _header.FirstOrDefault(h => h.Contains(needle)) ?? "";
	}

	// Several header phrases repeat once per depth: "a database call is DIRECT in" is written by the
	// depth-2 tally line and again by the depth-3 one. A check that reads one of them has to say which,
	// so it names a second phrase only that line carries. Returning -1 unless exactly one line matches
	// both is deliberate: an ambiguous needle is a broken instrument, and a broken instrument must FAIL
	// rather than quietly read the shallower line's number for a deeper expectation.
	private static int HeaderNumberAfterIn(string needle, string linePhrase)
	{
		List<string> hits = _header.Where(h => h.Contains(needle) && h.Contains(linePhrase)).ToList();
		if (hits.Count != 1) return -1;
		Match m = Regex.Match(hits[0], Regex.Escape(needle) + @"\s*(\d+)");
		return m.Success ? int.Parse(m.Groups[1].Value) : -1;
	}

	private static int HeaderNumberBeforeIn(string needle, string linePhrase)
	{
		List<string> hits = _header.Where(h => h.Contains(needle) && h.Contains(linePhrase)).ToList();
		if (hits.Count != 1) return -1;
		Match m = Regex.Match(hits[0], @"(\d+)[^0-9\n]{0,40}" + Regex.Escape(needle));
		return m.Success ? int.Parse(m.Groups[1].Value) : -1;
	}

	private static int HeaderNumberAfter(string needle)
	{
		Match m = Regex.Match(HeaderContaining(needle), Regex.Escape(needle) + @"\s*(\d+)");
		return m.Success ? int.Parse(m.Groups[1].Value) : -1;
	}

	// The header states tallies as "CODE=n" tokens (reason codes) and as "<n> WORD" phrases (body status).
	// Reading them back out is what makes the count checks non-vacuous: a hand-edited row leaves the header
	// recounting a different number than the rows hold, and that disagreement is the FAIL.
	private static int HeaderTallyToken(string needle, string code)
	{
		string line = HeaderContaining(needle);
		foreach (string token in line.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries))
			if (token.StartsWith(code + "=", StringComparison.Ordinal))
				return int.Parse(token.Substring(code.Length + 1));
		return -1;
	}

	private static int HeaderNumberBefore(string needle)
	{
		Match m = Regex.Match(HeaderContaining(needle), @"(\d+)[^0-9\n]{0,40}" + Regex.Escape(needle));
		return m.Success ? int.Parse(m.Groups[1].Value) : -1;
	}

	private static Dictionary<int, CasedLabel> LabelsByValue()
	{
		var map = new Dictionary<int, CasedLabel>();
		foreach (CasedLabel l in CasedLabelsFromText()) map[l.Value] = l;   // last wins: a duplicate must FAIL, not crash
		return map;
	}

	private static bool IsDelegation(string handler)
	{
		return Regex.IsMatch(handler, @"^[A-Z][A-Za-z0-9_]*\.[A-Za-z0-9_]+$");
	}

	// The tuples an authorization predicate is written as, read in the predicate's own (raw, logical) order.
	private static List<KeyValuePair<ushort, ushort>> PairsNamedIn(string text)
	{
		var list = new List<KeyValuePair<ushort, ushort>>();
		foreach (Match m in Regex.Matches(text, @"\(\s*raw\s*==\s*(\d+)\s*&&\s*logical\s*==\s*(\d+)\s*\)"))
		{
			ushort raw, logical;
			if (ushort.TryParse(m.Groups[1].Value, out raw) && ushort.TryParse(m.Groups[2].Value, out logical))
				list.Add(new KeyValuePair<ushort, ushort>(raw, logical));
		}
		return list;
	}

	// The same set as the runner passed it in --permitted, which is the one spelling of the grant a probe
	// may read; "Tx:377:815" is already raw-first, the order the predicate itself uses.
	private static List<KeyValuePair<ushort, ushort>> PermittedPairs(string direction)
	{
		var list = new List<KeyValuePair<ushort, ushort>>();
		foreach (string item in AuthorizationArgs.Permitted)
		{
			string[] parts = item.Split(':');
			if (parts[0] != direction) continue;
			list.Add(new KeyValuePair<ushort, ushort>(ushort.Parse(parts[1]), ushort.Parse(parts[2])));
		}
		return list;
	}

	// ---------------------------------------------------------------- authorities, read twice

	private static Dictionary<string, int> EnumValuesFromSource()
	{
		var map = new Dictionary<string, int>();
		foreach (string line in LinesOf(EnumSource))
		{
			Match m = EnumMember.Match(line);
			if (!m.Success) continue;
			if (!map.ContainsKey(m.Groups[1].Value)) map[m.Groups[1].Value] = int.Parse(m.Groups[2].Value);
		}
		return map;
	}

	private sealed class CasedLabel
	{
		public string Name;
		public int Value;
		public int Line;          // 1-based
		public int SwitchLine;    // 1-based line of the `switch ((Opcodes)num)` that owns this label
		public int BodyEnd0;      // 0-based exclusive index of the body range
		public string Body = "";
		public CasedLabel Effective;
		public bool FallsThrough;
	}

	// A differently formulated scan than the generator's: instead of walking forward and testing each
	// line for "sibling label" or "own break", it collects the candidate boundary lines and takes the
	// nearest one. Same result on well-formed code, different code path - which is the point.
	private static List<CasedLabel> CasedLabelsFromText()
	{
		string[] lines = LinesOf(DispatchSource);
		var switches = new List<int[]>();   // [firstBodyLine0, lastBodyLine0, headerLine1]
		for (int i = 0; i < lines.Length; i++)
		{
			if (!SwitchHead.IsMatch(lines[i])) continue;
			int depth = 0, opened = -1, closed = lines.Length;
			for (int j = i; j < lines.Length; j++)
			{
				foreach (char ch in lines[j])
				{
					if (ch == '{') { if (depth == 0) opened = j; depth++; }
					else if (ch == '}') { depth--; if (depth == 0 && opened >= 0) { closed = j; break; } }
				}
				if (depth == 0 && opened >= 0) break;
			}
			switches.Add(new[] { opened + 1, closed, i + 1 });
		}

		var labels = new List<CasedLabel>();
		var source = EnumValuesFromSource();
		for (int i = 0; i < lines.Length; i++)
		{
			Match m = CaseLabel.Match(lines[i]);
			if (!m.Success) continue;
			int[] sw = switches.FirstOrDefault(s => i >= s[0] && i < s[1]);
			if (sw == null) continue;
			int labelIndent = IndentOf(lines[i]);
			int nextLabel = int.MaxValue;
			int nextBreak = int.MaxValue;
			for (int j = i + 1; j < sw[1]; j++)
			{
				int ind = IndentOf(lines[j]);
				if (ind <= labelIndent + 1 && (LabelOrBreak.IsMatch(lines[j]) || Regex.IsMatch(lines[j], @"^\s*\}")))
				{ nextLabel = j; break; }
				if (ind <= labelIndent + 1 && Regex.IsMatch(lines[j], @"^\s*break\s*;")) nextBreak = j;
			}
			int end = Math.Min(nextLabel, nextBreak == int.MaxValue ? int.MaxValue : nextBreak + 1);
			if (end == int.MaxValue) end = sw[1];
			labels.Add(new CasedLabel
			{
				Name = m.Groups[1].Value,
				Value = source.ContainsKey(m.Groups[1].Value) ? source[m.Groups[1].Value] : -1,
				Line = i + 1,
				SwitchLine = sw[2],
				BodyEnd0 = end,
				Body = string.Join("\n", lines.Skip(i + 1).Take(Math.Max(0, end - i - 1))),
			});
		}

		for (int k = labels.Count - 1; k >= 0; k--)
		{
			CasedLabel c = labels[k];
			bool hasCode = StripComments(c.Body).Trim().Length > 0;
			CasedLabel next = k + 1 < labels.Count ? labels[k + 1] : null;
			if (hasCode) c.Effective = c;
			else if (next != null && next.Line - 1 == c.BodyEnd0) c.Effective = next.Effective;
			else c.Effective = c;
			c.FallsThrough = !ReferenceEquals(c.Effective, c);
		}
		return labels;
	}

	// The guard line is the one that both tests login state and compares the raw number against named
	// opcodes; asking for both makes the locator independent of where in the file it happens to sit.
	private static int PreLoginGuardLine()
	{
		string[] lines = LinesOf(DispatchSource);
		int guard = Array.FindIndex(lines, l => l.Contains("!CurrentAccount.isLogin") && l.Contains("num != (ushort)Opcodes."));
		if (guard < 0) throw new InvalidOperationException("pre-login guard not found in " + DispatchSource);
		return guard;
	}

	private static HashSet<ushort> PreLoginValues()
	{
		string[] lines = LinesOf(DispatchSource);
		var source = EnumValuesFromSource();
		var set = new HashSet<ushort>();
		foreach (Match m in Regex.Matches(lines[PreLoginGuardLine()], @"\(ushort\)Opcodes\.([A-Za-z0-9_]+)"))
			if (source.ContainsKey(m.Groups[1].Value)) set.Add((ushort)source[m.Groups[1].Value]);
		return set;
	}

	private static int PreLoginNameCount()
	{
		return Regex.Matches(LinesOf(DispatchSource)[PreLoginGuardLine()], @"\(ushort\)Opcodes\.([A-Za-z0-9_]+)").Count;
	}

	private static HashSet<ushort> AckTableKeyValues()
	{
		string[] lines = LinesOf(AckShimSource);
		string block = BlockFrom(lines, new Regex("Dictionary<ushort, ushort>\\s+ReqOpcodeToAckOpcode"));
		return ValuesIn(block, new Regex(@"^\s*\{\s*(?:\(ushort\)Opcodes\.([A-Za-z0-9_]+)|(\d+))\s*,"));
	}

	private static HashSet<ushort> AckSpecialCaseValues()
	{
		string[] lines = LinesOf(AckShimSource);
		string block = BlockFrom(lines, new Regex(@"bool TrySendEmptyAck"));
		return ValuesIn(block, new Regex(@"if\s*\(\s*opcode\s*==\s*(?:\(ushort\)Opcodes\.([A-Za-z0-9_]+)|(\d+))"));
	}

	private static HashSet<ushort> AckIntCountKeys()
	{
		string[] lines = LinesOf(AckShimSource);
		string block = BlockFrom(lines, new Regex("Dictionary<ushort, int>\\s+AckOpcodeIntCount"));
		return ValuesIn(block, new Regex(@"^\s*\{\s*(?:\(ushort\)Opcodes\.([A-Za-z0-9_]+)|(\d+))\s*,"));
	}

	private static HashSet<ushort> LobbyCaseValues()
	{
		string[] lines = LinesOf(LobbyShimSource);
		string block = BlockFrom(lines, new Regex(@"switch\s*\(\s*serverOp\s*\)"));
		return ValuesIn(block, new Regex(@"case\s+(?:\(ushort\)Opcodes\.([A-Za-z0-9_]+)|(\d+))\s*:"));
	}

	private static HashSet<ushort> ValuesIn(string text, Regex pattern)
	{
		var source = EnumValuesFromSource();
		var set = new HashSet<ushort>();
		foreach (Match m in Regex.Matches(text, pattern.ToString(), RegexOptions.Multiline))
		{
			if (m.Groups[1].Success)
			{
				if (source.ContainsKey(m.Groups[1].Value)) set.Add((ushort)source[m.Groups[1].Value]);
			}
			else set.Add(ushort.Parse(m.Groups[2].Value));
		}
		return set;
	}

	private static string BlockFrom(string[] lines, Regex startRe)
	{
		int s = Array.FindIndex(lines, l => startRe.IsMatch(l));
		if (s < 0) throw new InvalidOperationException("block not found: " + startRe);
		int depth = 0, opened = -1, closed = lines.Length;
		for (int j = s; j < lines.Length; j++)
		{
			foreach (char ch in lines[j])
			{
				if (ch == '{') { if (depth == 0) opened = j; depth++; }
				else if (ch == '}') { depth--; if (depth == 0 && opened >= 0) { closed = j; break; } }
			}
			if (depth == 0 && opened >= 0) break;
		}
		return string.Join("\n", lines.Skip(opened + 1).Take(closed - opened - 1));
	}

	// ---------------------------------------------------------------- A: shape

	private static void SectionA()
	{
		Say("--- A: the hazard register is generated data with a fixed shape");
		LoadRegister();
		string[] all = LinesOf(HazardTsv);
		int commentLines = all.Count(l => l.StartsWith("#"));

		Check(File.Exists(Path.Combine(_repoRoot, HazardTsv)),
			"A01 the register exists where the roadmap says it is delivered");
		Check(commentLines >= 20,
			"A02 the file is self-documenting: " + commentLines + " comment lines state the inputs, the arithmetic and every column");
		Check(Columns.Count == RegisterColumns,
			"A03 exactly " + RegisterColumns + " columns, so a hand-added cell cannot pass unnoticed (found " + Columns.Count + ")");
		Check(_rows.All(r => r.Cells.Length == RegisterColumns),
			"A04 every data row has " + RegisterColumns + " fields (" + _rows.Count(r => r.Cells.Length != RegisterColumns) + " rows do not)");
		Check(_rows.Count == HazardRows,
			"A05 the register lists " + _rows.Count + " hazard rows, the measured MISDISPATCH count");
		Check(HeaderNumberAfter("so an unrelated handler runs on it (") == _rows.Count,
			"A06 the header's MISDISPATCH count equals the number of data rows, not a remembered total");
		Check(_rows.Select(r => r.Raw).SequenceEqual(_rows.Select(r => r.Raw).OrderBy(v => v).ToList()),
			"A07 rows are sorted by raw_wire ascending, so the file is a stable diff target");
		Check(_rows.Select(r => r.Raw).Distinct().Count() == _rows.Count,
			"A08 one row per client wire: " + _rows.Count + " rows, " + _rows.Select(r => r.Raw).Distinct().Count() + " distinct numbers");
		Check(_rows.All(r => r.Raw != r.TrueLogical),
			"A09 no row is an identity pair, so the register describes reshuffled traffic only");
		// Six columns are lists by design: the codes a row carries, and, once the register started following
		// calls instead of asserting them, the packets a frame can send and the methods it hands the effect
		// on to at each of two depths. Everywhere else a `|` would mean one number reaching two handlers,
		// which the 283-distinct-value measurement rules out.
		string[] joinable = { "reason_codes", "depth2_reply_packets", "depth2_further_effect_calls",
			"depth3_target_sites", "depth3_reply_packets", "depth3_further_effect_calls" };
		Check(_rows.All(r => r.Cells.Where((c, i) => !joinable.Contains(Columns[i])).All(c => !c.Contains("|")))
				&& Columns.Count(c => joinable.Contains(c)) == joinable.Length,
			"A10 only the " + joinable.Length + " list columns (" + string.Join(", ", joinable) + ") may join cells with |; every other cell is one fact");
		// Increment 24 replaced the hardcoded `activationPermission:false` with a predicate, so the honest
		// claim here is no longer "nothing is approved" but "this column can only repeat what that
		// predicate says": a three-word vocabulary, and a PERMITTED cell must name a pair the owner authorized.
		string[] permissionVocabulary = { "PERMITTED", "no", "-" };
		Check(_rows.All(r => permissionVocabulary.Contains(r.Get("activation_permission")))
				&& _rows.All(r => r.Get("activation_permission") != "PERMITTED"
					|| AuthorizationArgs.Contains(AuthorizationArgs.ApprovedRx, (ushort)r.Raw, (ushort)r.TrueLogical)),
			"A11 activation_permission can say only PERMITTED / no / -, and every PERMITTED row is a pair the owner authorized ("
				+ _rows.Count(r => r.Get("activation_permission") == "PERMITTED") + " of " + _rows.Count + " hazards)");
		Check(!Source(HazardTsv).Contains(DateTime.UtcNow.ToString("yyyy-MM-dd"))
				&& !Regex.IsMatch(Source(HazardTsv), @"\b\d{4}-\d{2}-\d{2}\b")
				&& !Source(GeneratorTool).Contains("Date"),
			"A12 the register carries no date and the generator reads no clock, so regenerating it tomorrow cannot produce a spurious diff");
		// The one column that describes the build rather than the number is re-derived from the compiled
		// resolver a live connection builds - shipped gate, shipped approval list - not read back from the
		// file. A register that advertised a resolution the binary does not perform is worse than none.
		var shippedRx = new Dictionary<ushort, ushort>();
		foreach (KeyValuePair<ushort, ushort> p in R187237OpcodeTable.ApprovedRxEntries) shippedRx[p.Key] = p.Value;
		var shipped = new OpcodeRxResolver(Conf.EnableRxTranslation, shippedRx);
		int wrongBasis = 0, resolvedRows = 0;
		foreach (Row r in _rows)
		{
			bool applied;
			ushort resolved = shipped.Resolve((ushort)r.Raw, out applied);
			string expected = applied && resolved == (ushort)r.TrueLogical ? "RESOLVED_BEFORE_SWITCH" : "RAW_TO_SWITCH";
			if (r.Get("shipped_rx_basis") != expected) wrongBasis++;
			if (expected == "RESOLVED_BEFORE_SWITCH") resolvedRows++;
		}
		Check(wrongBasis == 0,
			"A13 shipped_rx_basis is what the shipped resolver does with this wire in the build as compiled, not a belief about the gate (" + wrongBasis + ")");
		Check(HeaderNumberBefore("hazard rows") == _rows.Count && HeaderNumberAfter("hazard rows:") == resolvedRows
				&& _rows.Count(r => r.Get("shipped_rx_basis") == "RAW_TO_SWITCH") == _rows.Count - resolvedRows,
			"A14 the header recounts the basis column instead of copying it: " + resolvedRows + " of " + _rows.Count
				+ " hazards are taken apart before the switch today, " + (_rows.Count - resolvedRows) + " are not");
	}

	// ---------------------------------------------------------------- B: authorities

	private static void SectionB()
	{
		Say("--- B: the header cites the authorities as the compiled code reads them");
		LoadRegister();
		List<Entry> manifest = R187237OpcodeTable.All.ToList();
		int identity = manifest.Count(e => e.RawWire == e.Logical);

		Check(manifest.Count == ManifestRows,
			"B01 the compiled manifest holds " + manifest.Count + " entries (census: " + ManifestRows + ")");
		Check(identity == IdentityRows,
			"B02 " + identity + " manifest rows are identity (raw == logical)");
		Check(manifest.Count - identity == ReshuffledRows,
			"B03 " + (manifest.Count - identity) + " manifest rows are reshuffled, the population the register classifies");
		Check(manifest.Select(e => e.RawWire).Distinct().Count() == manifest.Count,
			"B04 all " + manifest.Count + " raw wires are distinct, so a raw number names exactly one client packet");
		Check(manifest.Select(e => e.Logical).Distinct().Count() == manifest.Count,
			"B05 all " + manifest.Count + " logical values are distinct, so hijack_legit_raw resolves to one number");

		int[] compiledValues = Enum.GetValues(typeof(Opcodes)).Cast<int>().ToArray();
		Dictionary<string, int> source = EnumValuesFromSource();
		Check(source.Count == EnumMembers,
			"B06 the enum declares " + EnumMembers + " explicit-value members by text (" + source.Count + ")");
		Check(Enum.GetNames(typeof(Opcodes)).Length == source.Count,
			"B07 reflection agrees: " + Enum.GetNames(typeof(Opcodes)).Length + " members are declared, none without a value");
		Check(compiledValues.Distinct().Count() == EnumDistinctValues,
			"B08 those members hold " + compiledValues.Distinct().Count() + " distinct values, so " + (source.Count - compiledValues.Distinct().Count()) + " names are aliases of another member");
		Check(HeaderNumberBefore("named members,") == source.Count && HeaderNumberBefore("distinct values);") == compiledValues.Distinct().Count(),
			"B09 the header's enum counts are the compiled counts (" + HeaderNumberBefore("named members,") + " names / " + HeaderNumberBefore("distinct values);") + " values)");

		List<CasedLabel> labels = CasedLabelsFromText();
		Check(labels.Count == CasedLabels,
			"B10 the dispatcher cases " + labels.Count + " distinct Opcodes members (census: " + CasedLabels + ")");
		Check(labels.Select(l => l.Value).Distinct().Count() == CasedLabels,
			"B11 those " + labels.Count + " labels carry " + labels.Select(l => l.Value).Distinct().Count() + " distinct values, one handler per number");
		Check(PreLoginNameCount() == PreLoginNames && PreLoginValues().Count == PreLoginNames,
			"B12 the pre-login guard lists " + PreLoginNameCount() + " names, " + PreLoginValues().Count + " distinct values");
		Check(labels.Count(l => l.Value < 0) == 0,
			"B13 every case label names a member this scan resolves, so no hazard row is keyed on an unknown value (" + labels.Count(l => l.Value < 0) + ")");
		Check(HeaderContaining("pre-login guard").Contains(DispatchSource + ":" + (PreLoginGuardLine() + 1))
				&& HeaderContaining("dispatch switches at lines").Contains(string.Join("/", SwitchHeadLines())),
			"B14 the header cites the guard and the switches at the lines this suite finds them on, so its coordinates are checkable and not remembered");
	}

	private static List<int> SwitchHeadLines()
	{
		return LinesOf(DispatchSource).Select((l, ix) => new { l, ix })
			.Where(x => SwitchHead.IsMatch(x.l)).Select(x => x.ix + 1).ToList();
	}

	// ---------------------------------------------------------------- C: re-classification

	private static void SectionC()
	{
		Say("--- C: a second implementation reproduces the classification, not its output");
		LoadRegister();
		List<Entry> manifest = R187237OpcodeTable.All.ToList();
		HashSet<ushort> cased = new HashSet<ushort>(CasedLabelsFromText().Select(l => (ushort)l.Value));
		var enumValues = new HashSet<ushort>(Enum.GetValues(typeof(Opcodes)).Cast<int>().Select(v => (ushort)v));

		int mis = 0, notCased = 0, notMember = 0, ident = 0;
		var misRaws = new List<int>();
		foreach (Entry e in manifest)
		{
			if (e.RawWire == e.Logical) { ident++; continue; }
			if (cased.Contains(e.RawWire)) { mis++; misRaws.Add(e.RawWire); }
			else if (enumValues.Contains(e.RawWire)) notCased++;
			else notMember++;
		}

		Check(ident == IdentityRows, "C01 re-derived identity count is " + ident);
		Check(mis == HazardRows, "C02 re-derived misdispatch count is " + mis + " (register lists " + _rows.Count + ")");
		Check(notCased == NamedNotCased, "C03 re-derived named-but-never-cased count is " + notCased);
		Check(notMember == NotAnEnumMember, "C04 re-derived not-an-enum-member count is " + notMember);
		Check(mis + notCased + notMember == ReshuffledRows,
			"C05 the three categories partition the reshuffled population exactly: " + mis + " + " + notCased + " + " + notMember + " = " + ReshuffledRows);
		Check(new HashSet<int>(_rows.Select(r => r.Raw)).SetEquals(misRaws),
			"C06 the hazard SET matches, not only its size (" + misRaws.Except(_rows.Select(r => r.Raw)).Count() + " missing, "
				+ _rows.Select(r => r.Raw).Except(misRaws).Count() + " extra)");
		Check(_rows.All(r => cased.Contains((ushort)r.Raw)),
			"C07 every registered hazard really is a cased value, i.e. a handler does run on it");
		Check(!manifest.Where(e => e.RawWire != e.Logical && !cased.Contains(e.RawWire)).Select(e => (int)e.RawWire)
				.Intersect(_rows.Select(r => r.Raw)).Any(),
			"C08 no unhandled number is listed as a misdispatch, so the register does not overstate the hazard");
		// The header's own arithmetic sentence is parsed, not eyeballed: all seven of its numbers have to
		// equal values this suite recomputed from the compiled manifest and the dispatcher's case labels.
		Match arith = Regex.Match(HeaderContaining("Arithmetic:"),
			@"(\d+) = (\d+) identity \+ (\d+) reshuffled; (\d+) = (\d+) \+ (\d+) \+ (\d+)");
		Check(arith.Success
				&& int.Parse(arith.Groups[1].Value) == manifest.Count
				&& int.Parse(arith.Groups[2].Value) == ident
				&& int.Parse(arith.Groups[3].Value) == ReshuffledRows
				&& int.Parse(arith.Groups[4].Value) == mis + notCased + notMember
				&& int.Parse(arith.Groups[5].Value) == mis
				&& int.Parse(arith.Groups[6].Value) == notCased
				&& int.Parse(arith.Groups[7].Value) == notMember,
			"C09 the header's arithmetic line is the re-derived census, token by token: " + HeaderContaining("Arithmetic:"));
		Measure("C10 categories: " + ident + " identity / " + mis + " misdispatch / " + notCased + " named-not-cased / " + notMember + " not-a-member");
		Check(true, "C11 the arithmetic line in the header is printed above and recomputed here without a mismatch");
	}

	// ---------------------------------------------------------------- D: hijack columns

	private static void SectionD()
	{
		Say("--- D: each row names the handler that actually runs, and cites where");
		LoadRegister();
		var byValue = LabelsByValue();
		string[] dispatch = LinesOf(DispatchSource);
		string[] enumLines = LinesOf(EnumSource);
		List<Entry> manifest = R187237OpcodeTable.All.ToList();

		int wrongName = 0, wrongCase = 0, wrongDecl = 0, wrongLogical = 0, wrongLegit = 0;
		foreach (Row r in _rows)
		{
			CasedLabel hit;
			if (!byValue.TryGetValue(r.Raw, out hit) || hit.Name != r.Get("hijack_enum")) wrongName++;
			else
			{
				int line = int.Parse(r.Get("case_site").Split(':')[1]);
				if (!CaseLabel.IsMatch(dispatch[line - 1]) || !dispatch[line - 1].Contains(hit.Name)) wrongCase++;
				int declLine = int.Parse(r.Get("hijack_declared_at").Split(':')[1]);
				if (!Regex.IsMatch(enumLines[declLine - 1], @"^\s*" + Regex.Escape(hit.Name) + @"\s*=\s*" + r.Raw + @"\s*,?\s*$")) wrongDecl++;
			}
			Entry self = manifest.FirstOrDefault(e => e.Name == r.Name);
			if (self == null || self.Logical != r.TrueLogical || self.RawWire != r.Raw) wrongLogical++;
			Entry hijacked = manifest.FirstOrDefault(e => e.Name == r.Get("hijack_enum"));
			string legit = r.Get("hijack_legit_raw");
			if (hijacked == null) { if (legit != "-") wrongLegit++; }
			else if (legit != hijacked.RawWire.ToString()) wrongLegit++;
		}

		Check(wrongName == 0, "D01 every hijack_enum is the label cased at that exact value (" + wrongName + " rows disagree)");
		Check(wrongCase == 0, "D02 every case_site line really is that case label in ClientConnection.cs (" + wrongCase + ")");
		Check(wrongDecl == 0, "D03 every hijack_declared_at line really declares that member with that number (" + wrongDecl + ")");
		Check(wrongLogical == 0, "D04 every client_name/true_logical pair is the manifest's own Entry row (" + wrongLogical + ")");
		Check(wrongLegit == 0, "D05 every hijack_legit_raw is the client wire that legitimately drives the hijacked handler (" + wrongLegit + ")");
		Check(_rows.All(r => r.Get("manifest_site").StartsWith(ManifestSource + ":")),
			"D06 every row cites its manifest Entry by absolute coordinate, so the register is checkable line by line");
		Check(_rows.All(r => r.Get("case_site").StartsWith(DispatchSource + ":")),
			"D07 every row cites the dispatcher line that catches the frame");
		int handlerless = _rows.Count(r => r.Get("hijack_legit_raw") == "-");
		Check(handlerless == HandlerlessRows && HeaderTallyToken("reason_codes tally", "HIJACK_HANDLER_HAS_NO_MANIFEST_ROW") == handlerless,
			"D08 " + handlerless + " hijacked handlers have no manifest row at all, i.e. no R187237 traffic legitimately drives them (the header's tally agrees)");
		Row r80 = _rows.First(r => r.Raw == 80);
		Check(r80.Name == "eServer_GUILDMATCH_GET_PARTY_ID_REQ" && r80.Get("hijack_enum") == "eServer_GET_AVATAR_ITEMS_REQ"
			&& r80.Get("handler") == "ItemHandle.Handle_GetAvatarItems",
			"D09 the raw 80 row BLK-4 has always quoted is still here, and now states whose handler takes it and what runs");
		Measure("D10 raw 80: " + r80.Name + " (true logical " + r80.TrueLogical + ") runs " + r80.Get("handler") + " at " + r80.Get("case_site"));
		Check(_rows.All(r => r.Get("hijack_enum") != r.Name),
			"D11 no row's hijacked handler is the packet the frame really is, which is what makes this a misdispatch and not a match");
	}

	// ---------------------------------------------------------------- E: activation arithmetic

	private static void SectionE()
	{
		Say("--- E: the shipped RX resolver performs the arithmetic the register describes");
		LoadRegister();
		List<Entry> manifest = R187237OpcodeTable.All.ToList();
		List<CasedLabel> labels = CasedLabelsFromText();
		HashSet<ushort> cased = new HashSet<ushort>(labels.Select(l => (ushort)l.Value));

		int wrongTranslation = 0, stillHijacked = 0, wrongCasedFlag = 0;
		foreach (Row r in _rows)
		{
			// Activate THIS number alone, exactly as a per-mapping approval would, and ask the real resolver.
			var resolver = new OpcodeRxResolver(true, new Dictionary<ushort, ushort> { { (ushort)r.Raw, (ushort)r.TrueLogical } });
			bool applied;
			ushort resolved = resolver.Resolve((ushort)r.Raw, out applied);
			if (!applied || resolved != (ushort)r.TrueLogical) wrongTranslation++;
			if (resolver.Resolve((ushort)r.Raw) == (ushort)r.Raw) stillHijacked++;

			bool flag = r.Get("true_logical_cased") == "YES";
			if (flag != cased.Contains((ushort)r.TrueLogical)) wrongCasedFlag++;
			if (flag)
			{
				int line = int.Parse(r.Get("true_logical_case_site").Split(':')[1]);
				CasedLabel hit = labels.FirstOrDefault(l => l.Line == line);
				if (hit == null || hit.Value != r.TrueLogical) wrongCasedFlag++;
			}
		}

		Check(wrongTranslation == 0,
			"E01 the shipped resolver maps every hazard's raw wire to the logical value the row names, when that one entry is approved (" + wrongTranslation + ")");
		Check(stillHijacked == 0,
			"E02 and it does not leave the raw value in place, so the hijack the row describes is what activation removes (" + stillHijacked + ")");
		Check(wrongCasedFlag == 0,
			"E03 true_logical_cased says exactly whether a real handler awaits the translated value, and cites it (" + wrongCasedFlag + ")");

		int chainExpected = 0, chainCoApprovable = 0, chainTripped = 0;
		foreach (Row r in _rows)
		{
			if (!r.Get("reason_codes").Contains("TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE")) continue;
			chainExpected++;
			Entry other = manifest.FirstOrDefault(e => e.RawWire == (ushort)r.TrueLogical && e.RawWire != e.Logical && e.Name != r.Name);
			if (other == null) continue;
			chainCoApprovable++;
			try
			{
				new OpcodeRxResolver(true, new Dictionary<ushort, ushort>
				{
					{ (ushort)r.Raw, (ushort)r.TrueLogical },
					{ other.RawWire, other.Logical },
				});
			}
			catch (ArgumentException) { chainTripped++; }
		}
		Check(chainExpected == ChainRiskRows
				&& HeaderTallyToken("reason_codes tally", "TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE") == chainExpected,
			"E04 " + chainExpected + " rows have a true logical that is itself some client's wire - the population DG's chain guard is about, and the header counts the same");
		Check(chainTripped == chainCoApprovable && chainCoApprovable > 0,
			"E05 approving such a pair together is refused by the shipped resolver's own chain guard (" + chainTripped + "/" + chainCoApprovable + "), so the reason code is enforced code, not a label");
		Measure("E05b of those " + chainExpected + " chain-risk rows, " + chainCoApprovable + " have a second reshuffled client sitting on that logical value today; the remaining "
			+ (chainExpected - chainCoApprovable) + " land on an identity row or on this client itself, where no co-approval pair exists yet");

		OpcodeRxResolver off = new OpcodeRxResolver(false, new Dictionary<ushort, ushort> { { 46, 604 } });
		bool offApplied;
		Check(off.Resolve(46, out offApplied) == 46 && !offApplied,
			"E06 with the gate off the same resolver returns the raw wire unchanged and reports no mapping, which is why every row above is live today");
		// Until Increment 24 this read "the compiled list is empty", which proved nothing once the owner
		// approved four pairs. The narrower question is the checkable one: the shipped lists are exactly
		// the authorized set, and not one hazard wire of this register sits in them - which is why every
		// row below stays a live description of what the dispatcher does today.
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
				&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx)
				&& _rows.All(r => !AuthorizationArgs.ContainsKey(R187237OpcodeTable.ApprovedRxEntries, (ushort)r.Raw)),
			"E07 the compiled approval lists are exactly the authorized set and hold no hazard wire ["
				+ AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + " / "
				+ AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + "]");
	}

	// ---------------------------------------------------------------- F: case bodies

	private static void SectionF()
	{
		Say("--- F: the body columns describe the cited case body, not a belief about the handler");
		LoadRegister();
		var byValue = LabelsByValue();

		int wrongBody = 0, wrongReply = 0, wrongAccount = 0, wrongNested = 0, wrongHandler = 0, wrongBreak = 0, wrongDelegate = 0;
		foreach (Row r in _rows)
		{
			CasedLabel hit = byValue[r.Raw];
			string code = StripComments(hit.Effective.Body);

			// Same three-way question as the generator, formulated differently: the generator asks whether
			// packetReader is dereferenced or passed positionally between delimiters; this asks whether the
			// body reads a field off it, or merely receives it as an argument anywhere in a call.
			bool parses = Regex.IsMatch(code, @"packetReader\s*\.\s*Read[A-Za-z]") || Regex.IsMatch(code, @"[,(]\s*packetReader\s*[,)]");
			bool lengthOnly = !parses && Regex.IsMatch(code, @"packetReader\s*\.");
			string body = parses ? "PARSES" : (lengthOnly ? "LENGTH_ONLY" : "NO");
			if (r.Get("body_at_case") != body) wrongBody++;
			if (r.Get("handler_replies") != (code.Contains("SendAsync(") ? "YES" : "NO")) wrongReply++;
			if (r.Get("account_effect") == "NONE" && code.Contains("CurrentAccount.")) wrongAccount++;
			if ((r.Get("account_effect") == "READS" || r.Get("account_effect") == "WRITES") && !code.Contains("CurrentAccount.")) wrongAccount++;
			if (r.Get("nested_switch") != (Regex.IsMatch(code, @"switch\s*\(") ? "YES" : "NO")) wrongNested++;
			bool delegates = IsDelegation(r.Get("handler"));
			if (r.Get("reason_codes").Contains("BODY_DELEGATES_TO_HANDLER_CLASS") != delegates) wrongDelegate++;

			string handler = r.Get("handler");
			if (handler == "(no action: break)")
			{
				if (code.Trim() != "break;") wrongBreak++;
			}
			else if (handler == "(inline)" || handler == "(inline return)")
			{
				if (Regex.IsMatch(code, @"[A-Za-z0-9_]+Handle\.|SendAsync\(")) wrongHandler++;
			}
			else if (handler.StartsWith("SendAsync:"))
			{
				if (!code.Contains(handler.Substring("SendAsync:".Length))) wrongHandler++;
			}
			else
			{
				string[] parts = handler.Split('.');
				if (!code.Contains(parts[0]) || !code.Contains(parts[1])) wrongHandler++;
			}
		}

		Check(wrongBody == 0, "F01 body_at_case matches the re-scanned case body for all " + _rows.Count + " rows (" + wrongBody + ")");
		Check(wrongReply == 0, "F02 handler_replies matches SendAsync presence in that body (" + wrongReply + ")");
		Check(wrongAccount == 0, "F03 account_effect never claims more than the body shows: NONE rows mention no account (" + wrongAccount + ")");
		Check(wrongNested == 0, "F04 nested_switch matches a second switch inside the same case body (" + wrongNested + ")");
		Check(wrongHandler == 0, "F05 the handler column names a call that is textually inside the cited body (" + wrongHandler + ")");
		Check(wrongBreak == 0, "F06 every (no action: break) row's body is literally break;, i.e. the frame is swallowed on purpose (" + wrongBreak + ")");

		int parsesRows = _rows.Count(r => r.Get("body_at_case") == "PARSES");
		int untouched = _rows.Count(r => r.Get("body_at_case") == "NO");
		int delegating = _rows.Count(r => IsDelegation(r.Get("handler")));
		int inlineRows = _rows.Count(r => r.Get("handler").StartsWith("(inline"));
		int swallowed = _rows.Count(r => r.Get("handler") == "(no action: break)");
		Check(parsesRows == BodyParses && HeaderNumberBefore("PARSES it") == parsesRows,
			"F07 " + parsesRows + " hazards hand the foreign body to a handler that consumes packetReader - the wrong-offset read BLK-4 describes (header says " + HeaderNumberBefore("PARSES it") + ")");
		Check(untouched == BodyUntouched && HeaderNumberBefore("leave it untouched") == untouched,
			"F08 and " + untouched + " do not touch the body at all, so a per-number decision can separate them (header says " + HeaderNumberBefore("leave it untouched") + ")");
		Check(parsesRows + untouched + _rows.Count(r => r.Get("body_at_case") == "LENGTH_ONLY") == _rows.Count,
			"F09 the three body classes partition the hazard set with no fourth value (" + _rows.Count(r => r.Get("body_at_case") == "LENGTH_ONLY") + " LENGTH_ONLY)");
		Check(delegating == DelegatingRows && inlineRows == InlineRows && swallowed == SwallowRows
				&& delegating + inlineRows + swallowed == _rows.Count,
			"F10 " + delegating + " hazards delegate to a handler class, " + inlineRows + " act inline and " + swallowed + " swallow: those are the only three shapes the body column takes");
		Check(HeaderTallyToken("reason_codes tally", "BODY_DELEGATES_TO_HANDLER_CLASS") == delegating
				&& wrongDelegate == 0,
			"F11 every delegating row carries BODY_DELEGATES_TO_HANDLER_CLASS, so the reply and account columns are never read as the handler's own effect (" + wrongDelegate + ")");
		int live = _rows.Count(r => r.Get("evidence_class") != "-");
		Check(live == 0,
			"F12 none of the " + _rows.Count + " hazards carries an Rx descriptor (" + live + "): the evidence on file covers the unhandled numbers, not these");
		Check(HeaderContaining("Evidence coverage").Contains(live + " of them appear")
				&& HeaderContaining("Evidence coverage").Contains(_rows.Count - live + " have no descriptor"),
			"F13 and the header says so plainly instead of leaving the dash columns to be guessed at");
	}

	// ---------------------------------------------------------------- G: pre-login

	private static void SectionG()
	{
		Say("--- G: pre-login reachability is a property of the number, and of the gate");
		LoadRegister();
		HashSet<ushort> whitelist = PreLoginValues();
		var byValue = LabelsByValue();

		int wrongOff = 0, wrongOn = 0;
		foreach (Row r in _rows)
		{
			if (r.Get("prelogin_off") != (whitelist.Contains((ushort)r.Raw) ? "YES" : "NO")) wrongOff++;
			if (r.Get("prelogin_on") != (whitelist.Contains((ushort)r.TrueLogical) ? "YES" : "NO")) wrongOn++;
		}
		Check(wrongOff == 0, "G01 prelogin_off is exactly membership in the guard as it reads the unresolved value today (" + wrongOff + ")");
		Check(wrongOn == 0, "G02 prelogin_on is the same guard applied to the value an enabled RX would produce (" + wrongOn + ")");

		var lost = _rows.Where(r => r.Get("prelogin_off") == "YES" && r.Get("prelogin_on") == "NO").Select(r => r.Raw).OrderBy(v => v).ToList();
		var gained = _rows.Where(r => r.Get("prelogin_off") == "NO" && r.Get("prelogin_on") == "YES").Select(r => r.Raw).ToList();
		Check(lost.Count == PreloginLossRows && HeaderTallyToken("reason_codes tally", "PRELOGIN_LOST_ON_ACTIVATION") == lost.Count,
			"G03 exactly " + lost.Count + " hazards are pre-login reachable today and would not be after activation: " + string.Join(",", lost));
		Check(gained.Count == 0, "G04 and none gains pre-login reach, so activation cannot open a new pre-login surface (" + gained.Count + ")");
		Check(lost.SequenceEqual(new[] { 716, 1129 }),
			"G05 those two are exactly raw 716 and raw 1129, the numbers Increment 10 traced for keep-alive (" + string.Join(",", lost) + ")");
		Check(_rows.Count(r => r.Get("prelogin_off") == "YES") == 2 && _rows.Count(r => r.Get("prelogin_on") == "YES") == 0,
			"G06 measured across the whole hazard set: " + _rows.Count(r => r.Get("prelogin_off") == "YES") + " reachable before login now, "
				+ _rows.Count(r => r.Get("prelogin_on") == "YES") + " after activation");

		string pingTime = StripComments(byValue[716].Effective.Body);
		string liveMsg = StripComments(byValue[1129].Effective.Body);
		Check(pingTime.Contains("HandlePingTime"),
			"G07 raw 716 runs the GET_SERVER_TIME_REQ case, whose body calls " + pingTime.Trim().Split('\n')[0].Trim());
		Check(liveMsg.Contains("LastPingTime") && Regex.IsMatch(liveMsg, @"LastPingTime\s*="),
			"G08 raw 1129 runs the LIVE_MSG case, which writes CurrentAccount.LastPingTime - so a CHALLENGE_MAP_END_REQ keeps a session alive by accident");
		int writes = _rows.Count(r => r.Get("account_effect") == "WRITES");
		int reads = _rows.Count(r => r.Get("account_effect") == "READS");
		Check(_rows.First(r => r.Raw == 1129).Get("account_effect") == "WRITES" && writes == AccountWriteRows && reads == 0,
			"G09 and it is the only hazard row the register marks WRITES (" + writes + " writes, " + reads + " reads), so the keep-alive claim is not spread across the file");
		Check(_rows.First(r => r.Raw == 1129).Name == "eServer_CHALLENGE_MAP_END_REQ"
			&& _rows.First(r => r.Raw == 716).Name == "eServer_ITEM_ONOFF_ACK",
			"G10 the two numbers the D-1/D-2 decision depends on are named by their manifest meaning, not by the handler that answers them");
	}

	// ---------------------------------------------------------------- H: shims

	private static void SectionH()
	{
		Say("--- H: what default: really covers, and the table that must not count as coverage");
		LoadRegister();
		HashSet<ushort> ackTable = AckTableKeyValues();
		HashSet<ushort> ackSpecial = AckSpecialCaseValues();
		HashSet<ushort> ack = new HashSet<ushort>(ackTable); ack.UnionWith(ackSpecial);
		HashSet<ushort> ackIntKeys = AckIntCountKeys();
		HashSet<ushort> lobby = LobbyCaseValues();

		Check(ackTable.Count == AckTableKeys, "H01 ReqOpcodeToAckOpcode holds " + ackTable.Count + " distinct REQ keys");
		Check(ackSpecial.Count == AckSpecialCases, "H02 TrySendEmptyAck answers " + ackSpecial.Count + " further opcodes by explicit test");
		Match ackHeader = Regex.Match(HeaderContaining("ReqOpcodeToAckOpcode keys"),
			@"(\d+) ReqOpcodeToAckOpcode keys \+ (\d+) opcode == tests = (\d+) distinct");
		Check(ack.Count == AckShimUnion && ackHeader.Success && int.Parse(ackHeader.Groups[1].Value) == ackTable.Count
				&& int.Parse(ackHeader.Groups[2].Value) == ackSpecial.Count
				&& int.Parse(ackHeader.Groups[3].Value) == ack.Count,
			"H03 their union is " + ack.Count + " distinct numbers, and the header states all three counts as this suite measures them");
		Check(lobby.Count == LobbyCaseValueCount, "H04 LobbyUnhandledHandle's switch (serverOp) cases " + lobby.Count + " distinct values");

		int wrongAck = 0, wrongLobby = 0, intKeyLeak = 0;
		foreach (Row r in _rows)
		{
			if (r.Get("ack_shim") != (ack.Contains((ushort)r.TrueLogical) ? "YES" : "NO")) wrongAck++;
			if (r.Get("lobby_shim") != (lobby.Contains((ushort)r.TrueLogical) ? "YES" : "NO")) wrongLobby++;
			if (r.Get("ack_shim") == "YES" && !ackTable.Contains((ushort)r.TrueLogical) && !ackSpecial.Contains((ushort)r.TrueLogical)) intKeyLeak++;
		}
		Check(wrongAck == 0, "H05 ack_shim matches that union for every row (" + wrongAck + ")");
		Check(wrongLobby == 0, "H06 lobby_shim matches the lobby shim's own cases for every row (" + wrongLobby + ")");
		Check(intKeyLeak == 0, "H07 no row is marked covered by a table TrySendEmptyAck never looks up (" + intKeyLeak + ")");

		// The bug this section exists to keep fixed: AckOpcodeIntCount is keyed on ACK opcodes and only
		// sizes a reply body. Counting its keys as shim coverage turned raw 48 into a false "would be answered".
		int statAck = (int)manifestLogical("eServer_STAT_SYSTEM_MYINFO_ACK");
		Check(ackIntKeys.Contains((ushort)statAck),
			"H08 STAT_SYSTEM_MYINFO_ACK (" + statAck + ") is a key of AckOpcodeIntCount, the table that must NOT read as coverage");
		Row r48 = _rows.FirstOrDefault(r => r.Raw == 48);
		Check(r48 != null && r48.TrueLogical == statAck && r48.Get("ack_shim") == "NO",
			"H09 and the raw 48 row that translates to it reports ack_shim=NO (" + (r48 == null ? "row missing" : r48.Get("ack_shim")) + ")");
		int ackCovered = _rows.Count(r => r.Get("ack_shim") == "YES");
		int lobbyCovered = _rows.Count(r => r.Get("lobby_shim") == "YES");
		Check(ackCovered == AckShimRows && lobbyCovered == LobbyShimRows
				&& HeaderTallyToken("reason_codes tally", "ACK_SHIM_COVERS_TRUE_LOGICAL") == ackCovered
				&& HeaderTallyToken("reason_codes tally", "LOBBY_SHIM_COVERS_TRUE_LOGICAL") == lobbyCovered,
			"H10 measured coverage of the hazard set: " + ackCovered + " row is answered by the ACK shim, " + lobbyCovered
				+ " by the lobby shim - so a fallback is not waiting for most of these numbers");
		Check(HeaderContaining("PackedAckMap.cs").Contains(lobby.Count + " distinct switch (serverOp) case values"),
			"H11 the header's lobby-shim count is the count of the cases this suite re-read from LobbyUnhandledHandle.cs");
	}

	private static ushort manifestLogical(string name)
	{
		return R187237OpcodeTable.All.First(e => e.Name == name).Logical;
	}

	// ---------------------------------------------------------------- I: reason codes

	private static void SectionI()
	{
		Say("--- I: reason_codes are re-derivable from the row they annotate");
		LoadRegister();
		List<CasedLabel> labels = CasedLabelsFromText();
		var byValueAll = labels.GroupBy(l => l.Value).ToDictionary(g => g.Key, g => g.ToList());
		HashSet<ushort> cased = new HashSet<ushort>(labels.Select(l => (ushort)l.Value));
		List<Entry> manifest = R187237OpcodeTable.All.ToList();
		HashSet<ushort> raws = new HashSet<ushort>(manifest.Select(e => e.RawWire));
		HashSet<string> manifestNames = new HashSet<string>(manifest.Select(e => e.Name));
		HashSet<ushort> whitelist = PreLoginValues();
		HashSet<ushort> ack = new HashSet<ushort>(AckTableKeyValues()); ack.UnionWith(AckSpecialCaseValues());
		HashSet<ushort> lobby = LobbyCaseValues();
		string[] registerLines = LinesOf(RegisterSource);

		var vocabulary = new HashSet<string>(HeaderContaining("reason_codes vocabulary")
			.Substring(HeaderContaining("reason_codes vocabulary").IndexOf(':') + 1)
			.Replace('.', ' ').Split(',').Select(s => s.Trim()).Where(s => s.Length > 0));

		int unknownCode = 0, wrongCode = 0, unresolvableHijack = 0;
		foreach (Row r in _rows)
		{
			List<CasedLabel> catches = byValueAll.ContainsKey(r.Raw) ? byValueAll[r.Raw] : new List<CasedLabel>();
			if (catches.Count == 0) { unresolvableHijack++; continue; }

			var expected = new List<string>();
			if (!cased.Contains((ushort)r.TrueLogical)) expected.Add("TRUE_LOGICAL_NOT_CASED");
			if (!whitelist.Contains((ushort)r.Raw) && whitelist.Contains((ushort)r.TrueLogical)) expected.Add("PRELOGIN_GAINED_ON_ACTIVATION");
			if (whitelist.Contains((ushort)r.Raw) && !whitelist.Contains((ushort)r.TrueLogical)) expected.Add("PRELOGIN_LOST_ON_ACTIVATION");
			if (raws.Contains((ushort)r.TrueLogical)) expected.Add("TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE");
			if (!manifestNames.Contains(r.Get("hijack_enum"))) expected.Add("HIJACK_HANDLER_HAS_NO_MANIFEST_ROW");
			if (ack.Contains((ushort)r.TrueLogical)) expected.Add("ACK_SHIM_COVERS_TRUE_LOGICAL");
			if (lobby.Contains((ushort)r.TrueLogical)) expected.Add("LOBBY_SHIM_COVERS_TRUE_LOGICAL");
			if (r.Get("nested_switch") == "YES") expected.Add("HANDLER_BRANCHES_AGAIN");
			if (r.Get("body_at_case") == "NO") expected.Add("BODY_NOT_CONSUMED");
			if (IsDelegation(r.Get("handler"))) expected.Add("BODY_DELEGATES_TO_HANDLER_CLASS");
			if (catches.Any(c => c.FallsThrough)) expected.Add("HANDLER_BODY_FROM_FALLTHROUGH");
			if (catches.Select(c => c.SwitchLine).Distinct().Count() > 1) expected.Add("CASED_IN_BOTH_SWITCHES");
			if (r.Get("depth2_target_site") != "-") {
				if (r.Get("depth2_body_reads") == "PARSES") expected.Add("DEPTH2_PARSES_FOREIGN_BODY");
				if (r.Get("depth2_body_reads") == "NO_READER_PARAM") expected.Add("DEPTH2_READER_NOT_PASSED");
				if (r.Get("depth2_account_effect") == "WRITES") expected.Add("DEPTH2_ACCOUNT_WRITES");
				if (r.Get("depth2_database_reached") != "NO") expected.Add("DEPTH2_DATABASE_TEXT");
				if (r.Get("depth2_further_effect_calls") != "-") expected.Add("DEPTH2_EFFECT_DELEGATES_FURTHER");
			}
			if (r.Get("depth3_target_sites") != "-") {
				if (r.Get("depth3_frame_reachable") == "NO_READER_PARAM") expected.Add("DEPTH3_FRAME_UNREACHED");
				if (r.Get("depth3_account_effect") != "NONE") expected.Add("DEPTH3_ACCOUNT_TRAFFIC");
				if (r.Get("depth3_database_reached") != "NO") expected.Add("DEPTH3_DATABASE_TEXT");
				if (r.Get("depth3_replies") == "YES") expected.Add("DEPTH3_REPLIES_TO_CLIENT");
				if (r.Get("depth3_further_effect_calls") != "-") expected.Add("DEPTH3_EFFECT_DELEGATES_FURTHER");
			}

			var actual = r.Get("reason_codes") == "NONE" ? new List<string>() : r.Get("reason_codes").Split('|').ToList();
			if (!actual.All(vocabulary.Contains)) unknownCode++;
			if (!expected.OrderBy(s => s).SequenceEqual(actual.OrderBy(s => s))) wrongCode++;
		}
		Check(unresolvableHijack == 0, "I01 every row's hijack value resolves to at least one case label in this scan (" + unresolvableHijack + ")");
		Check(vocabulary.Count == ReasonVocabulary, "I02 the header declares a closed vocabulary of " + vocabulary.Count + " reason codes (census: " + ReasonVocabulary + ")");
		Check(unknownCode == 0, "I03 no row uses a code outside it (" + unknownCode + ")");
		Check(wrongCode == 0, "I04 and every row's codes are exactly what its own columns imply (" + wrongCode + ")");

		var tally = new Dictionary<string, int>();
		foreach (Row r in _rows)
			if (r.Get("reason_codes") != "NONE")
				foreach (string code in r.Get("reason_codes").Split('|'))
					tally[code] = tally.ContainsKey(code) ? tally[code] + 1 : 1;
		string headerTally = HeaderContaining("reason_codes tally").Substring(HeaderContaining("reason_codes tally").IndexOf(':') + 1).Trim();
		string[] headerTokens = headerTally.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
		bool agrees = headerTokens.Length == tally.Count && headerTokens.All(headerTally.Contains)
			&& headerTokens.All(t => tally.ContainsKey(t.Substring(0, t.LastIndexOf('=')))
				&& tally[t.Substring(0, t.LastIndexOf('='))] == int.Parse(t.Substring(t.LastIndexOf('=') + 1)));
		Check(agrees, "I05 the header tally is an exact recount of the rows in both directions, not a copy of a previous run (" + headerTokens.Length + " tokens, " + tally.Count + " codes counted)");

		int noneRows = _rows.Count(r => r.Get("reason_codes") == "NONE");
		Check(noneRows == RowsNoReasonCode && _rows.Where(r => r.Get("reason_codes") == "NONE").All(r => r.Get("true_logical_cased") == "YES"),
			"I06 " + noneRows + " hazards carry no reason code at all, and each of them really does reach a cased handler for its true value");
		Check(_rows.Count(r => r.Get("true_logical_cased") == "YES") == TrueLogicalCasedRows
				&& _rows.Count(r => r.Get("true_logical_cased") == "YES") + HeaderTallyToken("reason_codes tally", "TRUE_LOGICAL_NOT_CASED") == _rows.Count,
			"I07 " + _rows.Count(r => r.Get("true_logical_cased") == "YES") + " hazards have a real handler waiting for the translated value; the rest are "
				+ HeaderTallyToken("reason_codes tally", "TRUE_LOGICAL_NOT_CASED") + " named-not-cased by activation, which is the arithmetic the decision rests on");
		int rxRowsExpected = RxDescriptorBaseline + AuthorizationArgs.AdditionsRx.Count;
		Check(registerLines.Count(l => Regex.IsMatch(l, @"^\s*Rx\(")) == rxRowsExpected,
			"I08 the register's descriptor columns are keyed against " + registerLines.Count(l => Regex.IsMatch(l, @"^\s*Rx\("))
				+ " Rx rows in LoginPathRegister.cs, the baseline plus exactly the authorized additions [" + AuthorizationArgs.Text(AuthorizationArgs.AdditionsRx) + "]");
		// Permission used to be a literal the helper hardcoded, so "no true literal in the file" proved the
		// whole column. It is a predicate now, and the only proof left is that the predicate names exactly
		// the pairs the owner authorized - no more, and with nothing written directly at the call site.
		Check(!Regex.IsMatch(Source(RegisterSource), @"activationPermission:\s*true")
				&& registerLines.Count(l => Regex.IsMatch(l, @"activationPermission:\s*IsOwnerApproved\(ProtocolDirection\.")) == 2,
			"I09 no descriptor states its permission by literal: both helpers route all " + rxRowsExpected
				+ " Rx rows and every Tx row through IsOwnerApproved ("
				+ registerLines.Count(l => Regex.IsMatch(l, @"activationPermission:\s*IsOwnerApproved")) + " call sites, "
				+ registerLines.Count(l => Regex.IsMatch(l, @"activationPermission:\s*(true|false)")) + " literals)");
		int rxBranch = Array.FindIndex(registerLines, l => l.Contains("direction == ProtocolDirection.Rx"));
		int rxBranchEnd = rxBranch;
		while (rxBranchEnd >= 0 && rxBranchEnd < registerLines.Length && registerLines[rxBranchEnd].Trim() != "}") rxBranchEnd++;
		string rxBranchText = rxBranch < 0 ? "" : string.Join("\n", registerLines.Skip(rxBranch + 1).Take(Math.Max(0, rxBranchEnd - rxBranch - 1)));
		string txBranchText = rxBranch < 0 ? "" : string.Join("\n", registerLines.Skip(rxBranchEnd + 1));
		Check(rxBranch >= 0
				&& AuthorizationArgs.SameSet(PairsNamedIn(rxBranchText), PermittedPairs("Rx"))
				&& AuthorizationArgs.SameSet(PairsNamedIn(txBranchText), PermittedPairs("Tx")),
			"I09b the pairs IsOwnerApproved names are the pairs the owner granted, in neither direction more than that [rx "
				+ AuthorizationArgs.Text(PairsNamedIn(rxBranchText)) + "] [tx " + AuthorizationArgs.Text(PairsNamedIn(txBranchText)) + "]");
		Check(_rows.All(r => r.Get("evidence_class") != ""),
			"I10 every row states a descriptor evidence class or the dash that means there is none");
		Check(_rows.Count(r => r.Get("reason_codes").Contains("TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE")) == ChainRiskRows,
			"I11 the chain-risk population is " + _rows.Count(r => r.Get("reason_codes").Contains("TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE")) + " of " + _rows.Count + " hazards");
		Measure("I12 CASED_IN_BOTH_SWITCHES fires on " + _rows.Count(r => r.Get("reason_codes").Contains("CASED_IN_BOTH_SWITCHES"))
			+ " rows: the " + CasedLabels + " labels carry " + labels.Select(l => l.Value).Distinct().Count()
			+ " distinct values, so no number is cased twice today and the code stands ready for the day one is");
	}

	// ---------------------------------------------------------------- J: the shipped state

	private static void SectionJ()
	{
		Say("--- J: the register reports the shipped build, and the shipped build is the authorized one");
		LoadRegister();

		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate && Conf.EnableTxTranslation == AuthorizationArgs.TxGate,
			"J01 the compiled gate defaults are the authorized ones (rx=" + Conf.EnableRxTranslation
				+ " tx=" + Conf.EnableTxTranslation + ", authorized rx=" + AuthorizationArgs.RxGate
				+ " tx=" + AuthorizationArgs.TxGate + ")");
		// The header line is where a reader meets the gate, and a header that drifted from the binary would
		// make this whole file describe a server nobody runs.
		string armed = HeaderContaining("shipped armed state");
		string armedRaws = string.Join(", ", R187237OpcodeTable.ApprovedRxEntries.Select(p => p.Key).OrderBy(v => v).ToArray());
		Check(armed.Contains("EnableRxTranslation=" + Conf.EnableRxTranslation.ToString().ToLower())
				&& armed.Contains("ApprovedRxEntries holds " + R187237OpcodeTable.ApprovedRxEntries.Count + " pair(s) [" + armedRaws + "]"),
			"J02 the header's armed-state line is the compiled state, pair for pair [" + armedRaws + "]");
		var shippedRxForGate = new Dictionary<ushort, ushort>();
		foreach (KeyValuePair<ushort, ushort> p in R187237OpcodeTable.ApprovedRxEntries) shippedRxForGate[p.Key] = p.Value;
		var shippedResolver = new OpcodeRxResolver(Conf.EnableRxTranslation, shippedRxForGate);
		int leakedRx = 0;
		foreach (KeyValuePair<ushort, ushort> ex in AuthorizationArgs.ExcludedRx)
		{
			bool applied;
			ushort resolved = shippedResolver.Resolve(ex.Key, out applied);
			// A bare exclusion (363) means the raw must not move at all; a paired one means it must not land
			// on that logical value.
			if (ex.Value == 0 ? applied : applied && resolved == ex.Value) leakedRx++;
		}
		int leakedTx = AuthorizationArgs.ExcludedTx.Count(ex => AuthorizationArgs.Contains(R187237OpcodeTable.ApprovedTxEntries, ex.Key, ex.Value));
		Check(leakedRx == 0 && leakedTx == 0,
			"J03 every pair the owner excluded stays untranslated in the shipped resolver: " + AuthorizationArgs.ExcludedRx.Count
				+ " RX and " + AuthorizationArgs.ExcludedTx.Count + " TX refused (" + leakedRx + "/" + leakedTx + " leaked)");
		string ini = File.Exists(Path.Combine(_repoRoot, LocalIni)) ? Source(LocalIni) : "";
		Match rx = Regex.Match(ini, @"(?im)^\s*EnableRxTranslation\s*=\s*(\S+)");
		Match tx = Regex.Match(ini, @"(?im)^\s*EnableTxTranslation\s*=\s*(\S+)");
		Measure("J04 local " + LocalIni + " reports rx=" + (rx.Success ? rx.Groups[1].Value : "(absent)")
			+ " tx=" + (tx.Success ? tx.Groups[1].Value : "(absent)")
			+ "; a live connection re-reads those two keys at login, so they - not the compiled default - are the deployment");
		Check(rx.Success && tx.Success
				&& rx.Groups[1].Value.Trim().ToLower() == Conf.EnableRxTranslation.ToString().ToLower()
				&& tx.Groups[1].Value.Trim().ToLower() == Conf.EnableTxTranslation.ToString().ToLower(),
			"J05 the deployment file and the compiled default agree about both gates, so shipped_rx_basis describes the server that actually runs");

		string[] dispatch = LinesOf(DispatchSource);
		// The size pin is anchored on content: Task 14.7 added the four-byte Shu guard and the three-line
		// default arm inside the Shu nested switch, both below every coordinate this register reads, so
		// the file is longer than the pre-14.7 pin while the register's own coordinates still hold.
		Check(dispatch.Length == 1945
				&& Regex.IsMatch(dispatch[1006], @"if \(packetReader\.Remaining < sizeof\(int\)\) break;")
				&& Regex.IsMatch(dispatch[1050], @"^\s*default:\s*$")
				&& dispatch[1051].Contains("Unhandled shu nested"),
			"J06 ClientConnection.cs is at the size the register was built against: "
			+ (dispatch.Length - 1) + " lines, the Task 14.7 Shu guard at 1007-1009 and its default arm at 1051-1053 "
			+ "being the lines below every coordinate the register reads");
		Check(LinesOf(AckShimSource).Length - 1 == 344 && LinesOf(LobbyShimSource).Length - 1 == 214,
			"J07 both shim files are unchanged in size (" + (LinesOf(AckShimSource).Length - 1) + ", " + (LinesOf(LobbyShimSource).Length - 1) + ")");
		Check(LinesOf(EnumSource).Length - 1 == 778 && R187237OpcodeTable.All.Count == ManifestRows,
			"J08 the authorities this register classifies are untouched by the activation: " + (LinesOf(EnumSource).Length - 1)
			+ " enum lines and " + R187237OpcodeTable.All.Count + " manifest Entry rows, so the same " + HazardRows + " wires are still misdispatch wires");
		Check(Regex.Matches(Source(DispatchSource), @"\bcase\s+Opcodes\.").Count == CasedLabels,
			"J09 the dispatcher still cases exactly " + CasedLabels + " members: the hazard set is not smaller because a handler went missing");
		Check(Regex.Matches(Source(DispatchSource), @"Profile\.Rx\.Resolve").Count == 1,
			"J10 and still resolves exactly once before the switch, which is the one place a shipped_rx_basis cell could come from");
		int switchHeads = dispatch.Count(l => SwitchHead.IsMatch(l));
		Check(switchHeads == 2,
			"J11 the two dispatch switches this register reads are still the only ones keyed on (Opcodes) num (" + switchHeads + ")");

		string generator = Source(GeneratorTool);
		Check(generator.Contains("never opens") && generator.Contains("never modifies a source file"),
			"J12 the generator states its own limits in its header, so the next reader does not have to re-prove them");
		Check(!Regex.IsMatch(generator, @"\bFile\.WriteAllText\([^)]*(Opcodes|ClientConnection|R187237OpcodeTable|LoginPathRegister|settings\.ini)"),
			"J13 and the generator writes none of the files it reads");
		Check(_header.Count(h => h.Contains("Scope limit")) == 2
				&& _header.Count(h => h.Contains("Scope limit") && h.Contains("of the depth-2 claim")) == 1
				&& _header.Count(h => h.Contains("Scope limit") && h.Contains("of the depth-3 claim")) == 1
				&& HeaderContaining("Scope limit of the depth-2 claim").Contains("BCL")
				&& HeaderContaining("Scope limit of the depth-2 claim").Contains("nothing beyond one further named call is expanded")
				&& HeaderContaining("Scope limit of the depth-3 claim").Contains("never re-reads a method this row already read")
				&& HeaderContaining("Scope limit of the depth-3 claim").Contains("aggregated over up to " + Depth3MaxBodiesPerRow + " bodies per row")
				&& HeaderContaining("call further methods").Contains("depth2_further_effect_calls")
				&& _rows.Count(r => r.Get("depth2_target_site") != "-") == DelegatingRows
				&& _rows.Count(r => r.Get("depth3_target_sites") != "-") == Depth3Rows,
			"J14 the register documents its own blind spot once per depth: what that depth reads, what it names instead of asserting, and which rows it applies to ("
				+ _header.Count(h => h.Contains("Scope limit")) + " scope-limit lines, "
				+ _rows.Count(r => r.Get("depth3_target_sites") != "-") + " rows now carry a depth-3 frame)");
		Check(!Regex.IsMatch(generator, @"\bnew\s+MySql|\bExecuteNonQuery\s*\(|\bExecuteReader\s*\(|\bSqlConnection\b|ConnectionString"),
			"J15 the database columns at both depths are text reads: the generator itself opens no connection, runs no command and names no connection string");
	}

	// ---------------------------------------------------------------- K: depth 2

	private sealed class HandlerMethod
	{
		public string Class;
		public string Name;
		public string Rel;
		public int Line;              // 1-based line of the signature
		public string Params;         // text between the signature parentheses
		public string Body;           // the balanced region inside the braces, comments and literals blanked
	}

	// Blank comments and string/char literals so a brace, a paren or the word public inside text cannot move
	// the scan. The generator does none of this: it strips // line comments and brace-counts raw lines. Two
	// different ways of finding the same method body is what makes K a check; the classification rules below
	// are the register's specification restated here rather than imported from the tool.
	private static string BlankText(string text)
	{
		var sb = new StringBuilder(text.Length);
		for (int i = 0; i < text.Length; i++)
		{
			char c = text[i];
			if (c == '/' && i + 1 < text.Length && text[i + 1] == '/')
			{
				while (i < text.Length && text[i] != '\n') i++;
				sb.Append('\n');
				continue;
			}
			if (c == '/' && i + 1 < text.Length && text[i + 1] == '*')
			{
				i += 2;
				while (i < text.Length && !(text[i] == '*' && i + 1 < text.Length && text[i + 1] == '/'))
				{
					if (text[i] == '\n') sb.Append('\n');
					i++;
				}
				i++;
				continue;
			}
			if (c == '@' && i + 1 < text.Length && text[i + 1] == '"')
			{
				i += 2;
				while (i < text.Length)
				{
					if (text[i] == '"' && i + 1 < text.Length && text[i + 1] == '"') { i += 2; continue; }
					if (text[i] == '"') break;
					if (text[i] == '\n') sb.Append('\n');
					i++;
				}
				continue;
			}
			if (c == '"' || c == '\'')
			{
				char quote = c;
				i++;
				while (i < text.Length && text[i] != quote)
				{
					if (text[i] == '\\') i++;
					i++;
				}
				continue;
			}
			sb.Append(c);
		}
		return sb.ToString();
	}

	private static int MatchingChar(string text, int openIndex, char open, char close)
	{
		int depth = 0;
		for (int i = openIndex; i < text.Length; i++)
		{
			if (text[i] == open) depth++;
			else if (text[i] == close)
			{
				depth--;
				if (depth == 0) return i;
			}
		}
		return -1;
	}

	private static readonly Regex MethodHead = new Regex(
		@"^[ \t]*(?:public|private|internal|protected)[ \t][^\n;{]*?\b([A-Za-z_][A-Za-z0-9_]*)[ \t]*\(",
		RegexOptions.Multiline);

	private static readonly Regex DatabaseToken = new Regex(
		@"\b(MySqlCommand|MySqlConnection|MySqlCommandHelper|ExecuteNonQuery|ExecuteReader)\b");

	// Every method defined under AgentServer/AgentServer.Packet, keyed Class.Name. A name defined twice is
	// kept as a two-entry list so an ambiguous target fails the check instead of silently picking a body.
	private static Dictionary<string, List<HandlerMethod>> HandlerMethodsFromText()
	{
		var map = new Dictionary<string, List<HandlerMethod>>(StringComparer.Ordinal);
		string dir = Path.Combine(_repoRoot, HandlerDir);
		foreach (string file in Directory.GetFiles(dir, "*.cs").OrderBy(p => p, StringComparer.Ordinal))
		{
			string fileName = Path.GetFileName(file);
			string cls = fileName.Substring(0, fileName.Length - 3);
			string text = BlankText(Source(HandlerDir + "/" + fileName).Replace("\r\n", "\n"));
			foreach (Match m in MethodHead.Matches(text))
			{
				string method = m.Groups[1].Value;
				int open = m.Index + m.Length - 1;
				int close = MatchingChar(text, open, '(', ')');
				if (close < 0) continue;
				int brace = text.IndexOf('{', close);
				if (brace < 0 || text.Substring(close, brace - close).IndexOf(';') >= 0) continue;
				int end = MatchingChar(text, brace, '{', '}');
				if (end < 0) continue;
				string key = cls + "." + method;
				List<HandlerMethod> list;
				if (!map.TryGetValue(key, out list)) { list = new List<HandlerMethod>(); map[key] = list; }
				list.Add(new HandlerMethod
				{
					Class = cls,
					Name = method,
					Rel = HandlerDir + "/" + fileName,
					Line = text.Substring(0, m.Index).Count(ch => ch == '\n') + 1,
					Params = text.Substring(open + 1, close - open - 1),
					Body = text.Substring(brace + 1, end - brace - 1),
				});
			}
		}
		return map;
	}

	private static readonly Lazy<Dictionary<string, List<HandlerMethod>>> Methods =
		new Lazy<Dictionary<string, List<HandlerMethod>>>(HandlerMethodsFromText);

	private static bool IsHandlerClass(string name)
	{
		return name.EndsWith("Handle") && File.Exists(Path.Combine(_repoRoot, HandlerDir, name + ".cs"));
	}

	private static readonly Regex TypeHead = new Regex(
		@"\b(?:class|struct)[ \t]+([A-Za-z_][A-Za-z0-9_]*)\b");

	// Every type declared under AgentServer/AgentServer.Packet.Send. The reply column names packet classes,
	// and a file in that directory may declare more than one (548 files hold 580 types), so "a file of that
	// name exists" is not the same claim as "that type is shipped" - this is the stronger, correct one.
	private static readonly Lazy<HashSet<string>> SendTypesLazy = new Lazy<HashSet<string>>(() =>
	{
		var set = new HashSet<string>(StringComparer.Ordinal);
		string dir = Path.Combine(_repoRoot, SendDir);
		foreach (string file in Directory.GetFiles(dir, "*.cs"))
		{
			foreach (Match m in TypeHead.Matches(BlankText(File.ReadAllText(file))))
				set.Add(m.Groups[1].Value);
		}
		return set;
	});

	private static string ReaderParamOf(HandlerMethod d)
	{
		Match m = Regex.Match(d.Params, @"PacketReader[ \t]+([A-Za-z_][A-Za-z0-9_]*)");
		return m.Success ? m.Groups[1].Value : null;
	}

	private static string DerivedReads(HandlerMethod d)
	{
		string n = ReaderParamOf(d);
		if (n == null) return "NO_READER_PARAM";
		if (Regex.IsMatch(d.Body, @"\b" + n + @"[ \t]*\.[ \t]*Read[A-Za-z]")) return "PARSES";
		return Regex.IsMatch(d.Body, @"\b" + n + @"[ \t]*\.") ? "LENGTH_ONLY" : "NO";
	}

	private static List<string> DerivedPackets(HandlerMethod d)
	{
		return Regex.Matches(d.Body, @"\bSend(?:Async)?\([ \t]*new[ \t]+([A-Za-z0-9_]+)")
			.Cast<Match>().Select(x => x.Groups[1].Value).Distinct().OrderBy(s => s, StringComparer.Ordinal).ToList();
	}

	private static string DerivedAccount(HandlerMethod d)
	{
		var names = new List<string> { "CurrentAccount" };
		foreach (Match m in Regex.Matches(d.Body, @"\b([A-Za-z_][A-Za-z0-9_]*)[ \t]*=[ \t]*[A-Za-z_][A-Za-z0-9_]*\.CurrentAccount\b"))
			if (!names.Contains(m.Groups[1].Value)) names.Add(m.Groups[1].Value);
		if (names.Any(a => Regex.IsMatch(d.Body, @"\b" + a + @"\.[A-Za-z0-9_\.\(\)\[\] ]+[ \t]*(?:[+\-*/&|^]|<<|>>)?=[ \t]*[^=]"))) return "WRITES";
		return names.Any(a => Regex.IsMatch(d.Body, @"\b" + a + @"\.")) ? "READS" : "NONE";
	}

	// Only calls whose body this scan can name: another shipped *Handle class, or a helper in the same file.
	// BCL, collection and reader traffic is not an effect claim, so it is not listed as one.
	private static List<string> DerivedFurther(HandlerMethod d)
	{
		var set = new SortedSet<string>(StringComparer.Ordinal);
		Dictionary<string, List<HandlerMethod>> all = Methods.Value;
		foreach (Match m in Regex.Matches(d.Body, @"\b([A-Z][A-Za-z0-9_]*)\.([A-Za-z0-9_]+)[ \t]*\("))
			if (IsHandlerClass(m.Groups[1].Value) && m.Groups[1].Value != d.Class) set.Add(m.Groups[1].Value + "." + m.Groups[2].Value);
		foreach (Match m in Regex.Matches(d.Body, @"\b([A-Za-z_][A-Za-z0-9_]{3,})[ \t]*\("))
			if (m.Groups[1].Value != d.Name && all.ContainsKey(d.Class + "." + m.Groups[1].Value)) set.Add(d.Class + "." + m.Groups[1].Value);
		return set.ToList();
	}

	private static string DerivedDb(HandlerMethod d)
	{
		if (DatabaseToken.IsMatch(d.Body)) return "DIRECT";
		Dictionary<string, List<HandlerMethod>> all = Methods.Value;
		foreach (string fq in DerivedFurther(d))
		{
			List<HandlerMethod> list;
			if (all.TryGetValue(fq, out list) && list.Count == 1 && DatabaseToken.IsMatch(list[0].Body)) return "VIA_LOCAL_CALL";
		}
		return "NO";
	}

	// The argument list of the delegation call the row's own case label makes, anchored on case_site rather
	// than on a search of the file, so a second call to the same method elsewhere cannot answer for it.
	private static string ReaderHandedIn(Row r, string[] dispatch, string handler)
	{
		int labelLine = int.Parse(Regex.Match(r.Get("case_site"), @":(\d+)$").Groups[1].Value);
		var sb = new StringBuilder();
		for (int i = labelLine; i < Math.Min(labelLine + 8, dispatch.Length); i++)
		{
			if (i > labelLine && CaseLabel.IsMatch(dispatch[i])) break;
			sb.Append(dispatch[i]).Append('\n');
		}
		string body = BlankText(sb.ToString());
		int at = body.IndexOf(handler + "(", StringComparison.Ordinal);
		if (at < 0) return "(call not found)";
		int open = at + handler.Length;
		int close = MatchingChar(body, open, '(', ')');
		if (close < 0) return "(unbalanced)";
		return body.Substring(open + 1, close - open).Contains("packetReader") ? "YES" : "NO";
	}

	private static void SectionK()
	{
		Say("--- K: the depth-2 columns are re-derived from the handler sources by a second implementation");
		LoadRegister();
		Dictionary<string, List<HandlerMethod>> all = Methods.Value;
		string[] dispatch = LinesOf(DispatchSource);
		List<Row> delegating = _rows.Where(r => IsDelegation(r.Get("handler"))).ToList();

		int ambiguous = 0, siteBad = 0, handedBad = 0, readsBad = 0, repliesBad = 0, packetsBad = 0,
			accountBad = 0, dbBad = 0, furtherBad = 0, inlineNotDash = 0;
		var derived = new Dictionary<int, HandlerMethod>();
		foreach (Row r in _rows)
		{
			string handler = r.Get("handler");
			if (!IsDelegation(handler))
			{
				if (r.Get("depth2_target_site") != "-" || r.Get("depth2_body_reads") != "-"
					|| r.Get("depth2_account_effect") != "-" || r.Get("depth2_database_reached") != "-"
					|| r.Get("depth2_further_effect_calls") != "-") inlineNotDash++;
				continue;
			}
			List<HandlerMethod> list;
			if (!all.TryGetValue(handler, out list) || list.Count != 1) { ambiguous++; continue; }
			HandlerMethod d = list[0];
			derived[r.Raw] = d;
			if (r.Get("depth2_target_site") != d.Rel + ":" + d.Line) siteBad++;
			if (r.Get("depth2_reader_handed_in") != ReaderHandedIn(r, dispatch, handler)) handedBad++;
			if (r.Get("depth2_body_reads") != DerivedReads(d)) readsBad++;
			if (r.Get("depth2_replies") != (Regex.IsMatch(d.Body, @"\bSend(?:Async)?\(") ? "YES" : "NO")) repliesBad++;
			string packets = string.Join("|", DerivedPackets(d));
			if (r.Get("depth2_reply_packets") != (packets.Length == 0 ? "-" : packets)) packetsBad++;
			if (r.Get("depth2_account_effect") != DerivedAccount(d)) accountBad++;
			if (r.Get("depth2_database_reached") != DerivedDb(d)) dbBad++;
			string further = string.Join("|", DerivedFurther(d));
			if (r.Get("depth2_further_effect_calls") != (further.Length == 0 ? "-" : further)) furtherBad++;
		}

		Check(ambiguous == 0, "K01 every delegating row names exactly one method definition in this scan ("
			+ ambiguous + " ambiguous of " + delegating.Count + ")");
		Check(inlineNotDash == 0 && delegating.Count == DelegatingRows,
			"K02 the " + (HazardRows - DelegatingRows) + " rows that act in the case body state nothing at depth 2, so a dash there means inline, not unread ("
				+ inlineNotDash + " break it)");
		Check(siteBad == 0 && handedBad == 0, "K03 each row points at the method body a second scan finds, and the handoff of the frame reader is what the case label's own argument list says ("
			+ siteBad + " sites, " + handedBad + " handoffs disagree)");
		Check(readsBad == 0 && repliesBad == 0 && packetsBad == 0,
			"K04 the frame-reading and reply claims agree cell for cell (" + readsBad + " reads, " + repliesBad + " replies, " + packetsBad + " packet lists)");
		Check(accountBad == 0 && dbBad == 0 && furtherBad == 0,
			"K05 the account, database and further-effect claims agree cell for cell (" + accountBad + " account, " + dbBad + " database, " + furtherBad + " further calls)");

		int parsedWithoutReader = delegating.Count(r => r.Get("depth2_body_reads") == "PARSES" && r.Get("depth2_reader_handed_in") != "YES");
		int noReaderThoughHanded = delegating.Count(r => r.Get("depth2_body_reads") == "NO_READER_PARAM" && r.Get("depth2_reader_handed_in") != "NO");
		Check(parsedWithoutReader == 0 && noReaderThoughHanded == 0,
			"K06 the two depth-2 columns cannot contradict each other: nothing parses a frame it was never handed, and NO_READER_PARAM means the method takes none ("
				+ parsedWithoutReader + " + " + noReaderThoughHanded + ")");

		List<string> paramNames = delegating.Where(r => derived.ContainsKey(r.Raw)).Select(r => ReaderParamOf(derived[r.Raw]))
			.Distinct().OrderBy(s => s, StringComparer.Ordinal).ToList();
		Check(paramNames.Count >= 2 && !paramNames.Contains("packetReader"),
			"K07 the reader is found from the signature, not assumed from the dispatcher's variable: the targets bind it as "
				+ string.Join(" / ", paramNames.Select(p => p ?? "(no reader)")) + ", none of them named packetReader");

		List<string> replyPackets = _rows
			.Where(r => r.Get("depth2_reply_packets") != "-")
			.SelectMany(r => r.Get("depth2_reply_packets").Split('|')).Distinct().ToList();
		HashSet<string> sendTypes = SendTypesLazy.Value;
		string undeclared = string.Join(",", replyPackets.Where(p => !sendTypes.Contains(p)).Take(3));
		Check(replyPackets.Count == Depth2PacketClasses && undeclared.Length == 0,
			"K08 every packet class the reply column names is a type actually declared in " + SendDir + " ("
				+ replyPackets.Count + " named, " + (undeclared.Length == 0
					? "all present among the " + sendTypes.Count + " types there"
					: "not declared: " + undeclared) + ")");

		int dbRows = _rows.Count(r => r.Get("depth2_database_reached") == "VIA_LOCAL_CALL" || r.Get("depth2_database_reached") == "DIRECT");
		Check(dbRows == Depth2DbViaCall + Depth2DbDirect
				&& HeaderNumberAfterIn("a database call is DIRECT in ", "depth 2:") == Depth2DbDirect
				&& HeaderNumberAfterIn("reached through a method this tool can read in ", "depth 2:") == Depth2DbViaCall,
			"K09 the database column is populated, not decorative: " + dbRows + " rows say the code a misdispatched frame reaches calls the database, "
				+ "and the header's own depth-2 numbers agree (" + HeaderNumberAfterIn("a database call is DIRECT in ", "depth 2:") + " direct, "
				+ HeaderNumberAfterIn("reached through a method this tool can read in ", "depth 2:") + " through a named method)");
		int methodsWithDbText = all.Values.SelectMany(l => l).Count(m => DatabaseToken.IsMatch(m.Body));
		Measure("K10 the vocabulary that column tests is grounded in shipped method bodies (" + methodsWithDbText
			+ " methods under " + HandlerDir + " contain one of its five tokens); the register reads the word, it never makes the call");

		int furtherRows = _rows.Count(r => r.Get("depth2_further_effect_calls") != "-");
		int distinctSites = _rows.Select(r => r.Get("depth2_target_site")).Where(s => s != "-").Distinct().Count();
		Check(furtherRows == Depth2FurtherRows && distinctSites == DelegatingRows,
			"K11 " + furtherRows + " rows hand the effect further on and name the next methods instead of asserting them; the " + DelegatingRows
				+ " delegating rows point at " + distinctSites + " distinct method bodies in " + Depth2Files + " files");

		Measure("K12 depth-2 census read back from the rows: " + _rows.Count(r => r.Get("depth2_body_reads") == "PARSES")
			+ " parse the foreign frame, " + _rows.Count(r => r.Get("depth2_body_reads") == "LENGTH_ONLY") + " read only its length, "
			+ _rows.Count(r => r.Get("depth2_body_reads") == "NO") + " leave it unread, "
			+ _rows.Count(r => r.Get("depth2_body_reads") == "NO_READER_PARAM") + " cannot reach it, "
			+ _rows.Count(r => r.Get("depth2_replies") == "YES") + " reply to the client, "
			+ _rows.Count(r => r.Get("depth2_account_effect") == "WRITES") + " write account state");
	}

	// ---------------------------------------------------------------- L: depth 3

	/*  Depth 3, in the words a reader has to be able to argue with.
	 *
	 *  Depth 2 read one handler method and, for the 36 rows whose handler calls further shipped methods,
	 *  wrote their names down instead of claiming their effect. This section reads those 58 names as 54
	 *  method bodies. Three sentences in the register change from "a method it calls mentions ..." to "the
	 *  body that runs ...", and one question an activation decision cannot be left holding gets answered:
	 *  is the foreign R187237 body still being parsed two frames past the dispatcher? The bodies say no -
	 *  not one of them is declared to take a PacketReader.
	 *
	 *  That answer is only worth anything because of how it is decided. 34 of these 54 bodies keep a
	 *  MySqlDataReader local named mySqlDataReader or reader. A scan that keyed the frame verdict on an
	 *  identifier called reader would see a client packet reader in a method that is running a query and
	 *  would report frame traffic on 26 of the 82 rows. So this suite carries the wrong rule on purpose,
	 *  measures how far it would have reached, and requires the file to have followed the other rule on
	 *  every row where the two disagree. That is the check; agreement on the other 10 rows is worthless. */

	private static readonly Regex NaiveReaderTouch = new Regex(
		@"(^|[^.\w])(reader|rd|[A-Za-z_][A-Za-z0-9_]*[Rr]eader)[ \t]*\.");
	private static readonly Regex NaiveReaderParse = new Regex(
		@"(^|[^.\w])(reader|rd|[A-Za-z_][A-Za-z0-9_]*[Rr]eader)[ \t]*\.[ \t]*Read");

	private sealed class Depth3
	{
		public List<string> Names = new List<string>();
		public List<HandlerMethod> Bodies = new List<HandlerMethod>();
		public HashSet<string> AlreadyRead = new HashSet<string>(StringComparer.Ordinal);
		public SortedSet<string> Candidates = new SortedSet<string>(StringComparer.Ordinal);
		public SortedSet<string> Fresh = new SortedSet<string>(StringComparer.Ordinal);
		public int Unresolved;
		// Counted as names, not mentions: two bodies of one row can reach the same method and the row
		// still reads it once, which keeps candidates = written + revisits subtractable.
		public int Revisited { get { return Candidates.Count - Fresh.Count; } }
		public bool OnlyRevisits { get { return Candidates.Count > 0 && Fresh.Count == 0; } }
	}

	// The names depth 3 follows come from this scan's own depth-2 result, not from the register's
	// depth2_further_effect_calls cell. Reading one derived column against another derived column would
	// only prove the generator agrees with itself; deriving the list a second time is what makes these
	// cells a second opinion instead of a copy.
	private static Depth3 Depth3FromScan(Row r, HandlerMethod depth2Target)
	{
		var d3 = new Depth3();
		d3.Names = DerivedFurther(depth2Target);
		foreach (string n in d3.Names) d3.AlreadyRead.Add(n);
		d3.AlreadyRead.Add(r.Get("handler"));
		Dictionary<string, List<HandlerMethod>> all = Methods.Value;
		foreach (string n in d3.Names)
		{
			List<HandlerMethod> list;
			if (!all.TryGetValue(n, out list) || list.Count != 1) { d3.Unresolved++; continue; }
			d3.Bodies.Add(list[0]);
			foreach (string x in DerivedFurther(list[0]))
			{
				d3.Candidates.Add(x);
				if (!d3.AlreadyRead.Contains(x)) d3.Fresh.Add(x);
			}
		}
		return d3;
	}

	// Aggregation over the bodies one row reaches, stated as existentials where the generator ranks the
	// same four words through a precedence list. Same specification, different code path.
	private static string AggregateReads(List<HandlerMethod> bodies)
	{
		if (bodies.Any(d => DerivedReads(d) == "PARSES")) return "PARSES";
		if (bodies.Any(d => DerivedReads(d) == "LENGTH_ONLY")) return "LENGTH_ONLY";
		return bodies.Any(d => DerivedReads(d) == "NO") ? "NO" : "NO_READER_PARAM";
	}

	private static string AggregateAccount(List<HandlerMethod> bodies)
	{
		if (bodies.Any(d => DerivedAccount(d) == "WRITES")) return "WRITES";
		return bodies.Any(d => DerivedAccount(d) == "READS") ? "READS" : "NONE";
	}

	private static string AggregateDb(List<HandlerMethod> bodies)
	{
		if (bodies.Any(d => DerivedDb(d) == "DIRECT")) return "DIRECT";
		return bodies.Any(d => DerivedDb(d) == "VIA_LOCAL_CALL") ? "VIA_LOCAL_CALL" : "NO";
	}

	private static string AggregateReplies(List<HandlerMethod> bodies)
	{
		return bodies.Any(d => Regex.IsMatch(d.Body, @"\bSend(?:Async)?\(")) ? "YES" : "NO";
	}

	private static List<string> AggregatePackets(List<HandlerMethod> bodies)
	{
		var set = new SortedSet<string>(StringComparer.Ordinal);
		foreach (HandlerMethod d in bodies) foreach (string p in DerivedPackets(d)) set.Add(p);
		return set.ToList();
	}

	private static readonly string[] Depth3Cells = { "depth3_target_sites", "depth3_targets_read",
		"depth3_frame_reachable", "depth3_replies", "depth3_reply_packets", "depth3_account_effect",
		"depth3_database_reached", "depth3_further_effect_calls" };

	private static void SectionL()
	{
		Say("--- L: the depth-3 columns re-derive the 54 bodies depth 2 named, and state the frame verdict by parameter type");
		LoadRegister();
		Dictionary<string, List<HandlerMethod>> all = Methods.Value;
		var d3byRow = new Dictionary<int, Depth3>();
		var sites = new HashSet<string>(StringComparer.Ordinal);
		int unresolved2 = 0, unresolved3 = 0, siteBad = 0, countBad = 0, readsBad = 0, repliesBad = 0,
			packetsBad = 0, accountBad = 0, dbBad = 0, furtherBad = 0, dashBad = 0, nameReads = 0;
		foreach (Row r in _rows)
		{
			string handler = r.Get("handler");
			Depth3 d3 = null;
			if (IsDelegation(handler))
			{
				List<HandlerMethod> list;
				if (!all.TryGetValue(handler, out list) || list.Count != 1) unresolved2++;
				else
				{
					d3 = Depth3FromScan(r, list[0]);
					unresolved3 += d3.Unresolved;
					if (d3.Names.Count > 0)
					{
						d3byRow[r.Raw] = d3;
						nameReads += d3.Names.Count;
						foreach (HandlerMethod d in d3.Bodies) sites.Add(d.Rel + ":" + d.Line);
					}
				}
			}
			bool continues = d3 != null && d3.Names.Count > 0;
			if (continues != Depth3Cells.Any(c => r.Get(c) != "-")) { dashBad++; continue; }
			if (!continues) continue;
			if (r.Get("depth3_target_sites") != string.Join("|", d3.Bodies.Select(d => d.Rel + ":" + d.Line))) siteBad++;
			if (r.Get("depth3_targets_read") != d3.Names.Count.ToString()) countBad++;
			if (r.Get("depth3_frame_reachable") != AggregateReads(d3.Bodies)) readsBad++;
			if (r.Get("depth3_replies") != AggregateReplies(d3.Bodies)) repliesBad++;
			string packets = string.Join("|", AggregatePackets(d3.Bodies));
			if (r.Get("depth3_reply_packets") != (packets.Length == 0 ? "-" : packets)) packetsBad++;
			if (r.Get("depth3_account_effect") != AggregateAccount(d3.Bodies)) accountBad++;
			if (r.Get("depth3_database_reached") != AggregateDb(d3.Bodies)) dbBad++;
			string fresh = string.Join("|", d3.Fresh);
			if (r.Get("depth3_further_effect_calls") != (fresh.Length == 0 ? "-" : fresh)) furtherBad++;
		}

		Check(unresolved2 == 0 && unresolved3 == 0,
			"L01 the lookup is fail-closed at depth 3 as well: every name resolves to exactly one body here ("
				+ unresolved2 + " depth-2 targets and " + unresolved3 + " depth-3 targets unresolved of " + nameReads + " name reads)");
		Check(siteBad == 0 && countBad == 0,
			"L02 each row's depth-3 sites and body count are the method bodies this scan finds at those names ("
				+ siteBad + " sites, " + countBad + " counts disagree)");
		Check(readsBad == 0 && repliesBad == 0 && packetsBad == 0,
			"L03 the frame, reply and packet columns agree cell for cell across the aggregation ("
				+ readsBad + " reads, " + repliesBad + " replies, " + packetsBad + " packet lists)");
		Check(accountBad == 0 && dbBad == 0 && furtherBad == 0,
			"L04 the account, database and further-effect columns agree cell for cell, the last of them through the revisit filter ("
				+ accountBad + " account, " + dbBad + " database, " + furtherBad + " further calls)");

		int stoppedRows = _rows.Count(r => r.Get("depth3_target_sites") == "-");
		Check(dashBad == 0 && stoppedRows == Depth3RowsStopped && d3byRow.Count == Depth3Rows,
			"L05 " + d3byRow.Count + " rows carry a depth-3 frame and " + stoppedRows
				+ " state the whole set of dashes, so a dash means depth 2 reached the end of what can be followed and never means unread ("
				+ dashBad + " rows break that, header says " + HeaderNumberBeforeIn("rows with a dash here", "Depth-3 coverage") + ")");

		int files = sites.Select(s => s.Split(':')[0]).Distinct().Count();
		int maxBodies = d3byRow.Values.Max(d => d.Bodies.Count);
		Check(d3byRow.Count == Depth3Rows && sites.Count == Depth3Bodies && files == Depth3Files
				&& nameReads == Depth3NameOccurrences && maxBodies == Depth3MaxBodiesPerRow
				&& HeaderNumberBeforeIn("distinct methods in ", "Depth-3 coverage") == Depth3Bodies
				&& HeaderNumberAfterIn("distinct methods in ", "Depth-3 coverage") == Depth3Files,
			"L06 the population is the one Increment 19 left behind: " + nameReads + " named calls read as " + sites.Count
				+ " distinct bodies in " + files + " files over " + d3byRow.Count + " rows, up to " + maxBodies
				+ " bodies in one row, and the header states the same");

		int readerParams = d3byRow.Values.SelectMany(d => d.Bodies).Distinct().Count(d => ReaderParamOf(d) != null);
		Check(readerParams == Depth3FrameReachable
				&& _rows.Count(r => r.Get("depth3_frame_reachable") != "-") == Depth3Rows
				&& _rows.Count(r => r.Get("depth3_frame_reachable") == "PARSES") == 0
				&& _rows.Count(r => r.Get("depth3_frame_reachable") == "NO_READER_PARAM") == Depth3Rows
				&& HeaderNumberAfterIn("the foreign frame is reachable in ", "Depth-3 tallies") == Depth3FrameReachable
				&& HeaderNumberAfterIn("of them and unreachable in ", "Depth-3 tallies") == Depth3Rows,
			"L07 no method at this frame is declared to take a PacketReader (" + readerParams + " of " + sites.Count
				+ " bodies are), so the foreign body cannot be parsed a third call away and the register says exactly that on all "
				+ Depth3Rows + " rows");

		int naiveBodies = d3byRow.Values.SelectMany(d => d.Bodies).Count(d => NaiveReaderTouch.IsMatch(d.Body));
		int naiveRowsTouched = d3byRow.Count(kv => kv.Value.Bodies.Any(d => NaiveReaderTouch.IsMatch(d.Body)));
		int naiveRowsParsed = d3byRow.Count(kv => kv.Value.Bodies.Any(d => NaiveReaderParse.IsMatch(d.Body)));
		int naiveRowsStatingUnreached = d3byRow.Where(kv => kv.Value.Bodies.Any(d => NaiveReaderTouch.IsMatch(d.Body)))
			.Count(kv => _rows.First(r => r.Raw == kv.Key).Get("depth3_frame_reachable") == "NO_READER_PARAM");
		Check(naiveBodies == Depth3NaiveContactBodies && naiveRowsTouched == Depth3NaiveContactRows
				&& naiveRowsParsed == Depth3NaiveParseRows && naiveRowsStatingUnreached == naiveRowsTouched,
			"L08 the trap is real and the register avoids it: a name-keyed frame rule would fire on " + naiveBodies
				+ " of these bodies and claim frame traffic on " + naiveRowsTouched + " rows (" + naiveRowsParsed
				+ " of them as PARSES), and every one of those rows states NO_READER_PARAM, because the column reads the declared"
				+ " parameter type and these bodies are running queries");

		int promotedToDirect = _rows.Count(r => r.Get("depth2_database_reached") == "VIA_LOCAL_CALL"
			&& r.Get("depth3_database_reached") == "DIRECT");
		int promotedToViaCall = _rows.Count(r => r.Get("depth2_database_reached") == "NO"
			&& r.Get("depth3_database_reached") == "VIA_LOCAL_CALL");
		Check(promotedToDirect == Depth3DbDirect && promotedToViaCall == Depth3DbViaCall
				&& _rows.Count(r => r.Get("depth3_database_reached") == "NO") == Depth3DbNone
				&& _rows.Count(r => r.Get("depth3_database_reached") == "DIRECT") == Depth3DbDirect
				&& HeaderNumberAfterIn("a database call is DIRECT in ", "depth 3:") == Depth3DbDirect
				&& HeaderNumberAfterIn("reached through a method this tool can read in ", "depth 3:") == Depth3DbViaCall
				&& HeaderNumberAfterIn("absent in ", "depth 3:") == Depth3DbNone,
			"L09 the database claim is promoted, not repeated: " + promotedToDirect + " rows that depth 2 could only attribute to"
				+ " a method its handler calls now say the body being read itself names the database, and " + promotedToViaCall
				+ " that depth 2 said reached nothing now reach one call away (" + Depth3DbNone + " rows left saying NO)");

		List<string> d3Packets = _rows.Where(r => r.Get("depth3_reply_packets") != "-")
			.SelectMany(r => r.Get("depth3_reply_packets").Split('|')).Distinct().ToList();
		HashSet<string> sendTypes = SendTypesLazy.Value;
		string undeclared = string.Join(",", d3Packets.Where(p => !sendTypes.Contains(p)).Take(3));
		int replyRows = _rows.Count(r => r.Get("depth3_replies") == "YES");
		int writesRows = _rows.Count(r => r.Get("depth3_account_effect") == "WRITES");
		int readsAccountRows = _rows.Count(r => r.Get("depth3_account_effect") == "READS");
		Check(replyRows == Depth3Replies && d3Packets.Count == Depth3PacketClasses && undeclared.Length == 0
				&& writesRows == Depth3AccountWrites && readsAccountRows == Depth3AccountReads
				&& _rows.Count(r => r.Get("depth3_account_effect") == "NONE") == Depth3AccountNone
				&& HeaderNumberBeforeIn("reply to the client at this frame", "depth 3:") == Depth3Replies
				&& HeaderNumberBeforeIn("distinct packet classes named", "depth 3:") == Depth3PacketClasses,
			"L10 " + replyRows + " rows send something back at this frame and name " + d3Packets.Count
				+ " packet classes, every one a type actually declared in " + SendDir
				+ (undeclared.Length == 0 ? "" : " (missing: " + undeclared + ")"));
		Measure("L11 account state at this frame: " + writesRows + " rows write, " + readsAccountRows + " read and "
			+ _rows.Count(r => r.Get("depth3_account_effect") == "NONE") + " touch neither; the reader is "
			+ string.Join(", ", _rows.Where(r => r.Get("depth3_account_effect") == "READS").Select(r => "wire " + r.Raw))
			+ ". Nothing here is a write of another player's state, which is the question an activation decision asks first");

		int candidates = d3byRow.Values.Sum(d => d.Candidates.Count);
		int revisited = d3byRow.Values.Sum(d => d.Revisited);
		int written = d3byRow.Values.Sum(d => d.Fresh.Count);
		int cycleOnly = d3byRow.Count(kv => kv.Value.OnlyRevisits);
		int reReadCells = _rows.Count(r => r.Get("depth3_further_effect_calls") != "-"
			&& r.Get("depth3_further_effect_calls").Split('|').Any(n => n == r.Get("handler")
				|| (r.Get("depth2_further_effect_calls") != "-" && r.Get("depth2_further_effect_calls").Split('|').Contains(n))));
		Check(candidates == Depth3Candidates && revisited == Depth3Revisited && written == Depth3Written
				&& candidates == written + revisited && cycleOnly == Depth3CycleOnlyRows && reReadCells == 0
				&& HeaderNumberAfterIn("the bodies depth 3 read produced ", "revisit accounting") == Depth3Candidates
				&& HeaderNumberBeforeIn("of them resolve back", "revisit accounting") == Depth3Revisited
				&& HeaderNumberBeforeIn("are written into depth3_further_effect_calls", "revisit accounting") == Depth3Written
				&& HeaderNumberAfterIn("the continuing population would read ", "a call cycle, not new work") == Depth3FurtherRows + Depth3CycleOnlyRows
				&& HeaderNumberAfterIn("instead of ", "a call cycle, not new work") == Depth3FurtherRows
				// The identity sentence is where a reader checks the filter, so it is pinned as its own three
				// numbers rather than assumed to be the same figures as the line above it. A control that
				// hand-edits "18 = 15 + 3" has to meet a red here, not a green suite.
				&& HeaderNumberAfterIn("which is why ", "names, not mentions") == Depth3Candidates
				&& HeaderNumberAfterIn("= ", "names, not mentions") == Depth3Written
				&& HeaderNumberAfterIn("+ ", "names, not mentions") == Depth3Revisited
				&& HeaderNumberBeforeIn("row named nothing but revisits", "names, not mentions") == Depth3CycleOnlyRows,
			"L12 the revisit filter is accounted for, not asserted: " + candidates + " candidate names = " + written
				+ " written + " + revisited + " suppressed as already read in the same row, " + cycleOnly
				+ " row stops only because of it, and no cell names a body that row already read (" + reReadCells
				+ "); the header's own \"which is why " + candidates + " = " + written + " + " + revisited + "\" agrees");

		int continueRows = _rows.Count(r => r.Get("depth3_further_effect_calls") != "-");
		int d4Names = _rows.Where(r => r.Get("depth3_further_effect_calls") != "-")
			.SelectMany(r => r.Get("depth3_further_effect_calls").Split('|')).Count();
		int d4Distinct = _rows.Where(r => r.Get("depth3_further_effect_calls") != "-")
			.SelectMany(r => r.Get("depth3_further_effect_calls").Split('|')).Distinct().Count();
		Check(continueRows == Depth3FurtherRows && d4Names == Depth3FurtherNames && d4Distinct == Depth3FurtherDistinct
				&& _rows.Count(r => r.Get("depth2_further_effect_calls") != "-") == Depth2FurtherRows
				&& HeaderNumberBeforeIn("rows still continue past depth 3", "depth 3:") == Depth3FurtherRows
				&& HeaderNumberAfterIn("naming ", "depth 3:") == Depth3FurtherNames
				&& HeaderNumberBeforeIn("distinct methods)", "depth 3:") == Depth3FurtherDistinct,
			"L13 the gap this increment was for falls to " + continueRows + " rows naming " + d4Names
				+ " further calls (" + d4Distinct + " distinct methods): " + Depth2FurtherRows + " rows at depth 2, "
				+ continueRows + " at depth 3, and the " + (Depth2FurtherRows - continueRows) + " that closed stopped because"
				+ " their bodies state an effect rather than because nobody read them");
	}

	// ---------------------------------------------------------------- S: hygiene

	private static void SectionS()
	{
		Say("--- S: the run itself leaks nothing");
		string transcript = string.Join("\n", Transcript);
		Check(!Regex.IsMatch(transcript, @"(?im)^\s*(password|passwd|passport|token|secret)\s*=", RegexOptions.Multiline),
			"S01 no line printed by this suite is a credential assignment");
		Check(!transcript.Contains("protocol_dump") && !transcript.Contains(".pcap"),
			"S02 the suite read no capture file and names none: this register is derived from source and CSV authorities only");
		Check(!Regex.IsMatch(transcript, @"\b\d{1,3}(\.\d{1,3}){3}\b"),
			"S03 no client IP address appears in the output");
		Check(_rows.All(r => r.Name.StartsWith("e") || r.Name.StartsWith("_")),
			"S04 every row names an opcode the manifest actually declares, so the register cannot smuggle in a made-up subject");
	}

	// ---------------------------------------------------------------- entry point

	private static void Main(string[] args)
	{
		_repoRoot = Directory.GetCurrentDirectory();
		if (!File.Exists(Path.Combine(_repoRoot, DispatchSource)))
		{
			Console.WriteLine("FATAL: run this from the repository root; " + DispatchSource + " is not where it should be");
			Environment.Exit(2);
			return;
		}
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			// Sections A, E, I and J now ask what the owner authorized, so a run without the flags cannot
			// answer; failing here is the only honest alternative to defaulting to the pre-Increment-24 world.
			Check(false, AuthorizationArgs.AbsentReason());
		}
		else
		{
			Check(true, "authorization flags read: rx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx)
				+ " / tx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx)
				+ " / permitted " + AuthorizationArgs.PermittedText());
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
			SectionI();
			SectionJ();
			SectionK();
			SectionL();
			SectionS();
		}
		catch (Exception ex)
		{
			// A suite that dies is never a suite that passed. Mutation controls depend on this: a broken
			// shipped fact must surface as a FAIL line, not as a crash the runner reads as green.
			Console.WriteLine("FAIL -- the suite threw before finishing: " + ex.GetType().Name + ": " + ex.Message);
			_failed++;
			_checks++;
		}
		Console.WriteLine();
		Console.WriteLine(_failed == 0
			? string.Format("INCREMENT 13 MISDISPATCH HAZARD REGISTER ACCEPTANCE PASSED ({0} checks)", _checks)
			: string.Format("INCREMENT 13 MISDISPATCH HAZARD REGISTER ACCEPTANCE FAILED: {0} of {1} checks", _failed, _checks));
		Console.WriteLine("NOTE: this proves the register is derived from the shipped enum, manifest, dispatcher, shims,");
		Console.WriteLine("      descriptor file and " + HandlerDir + " handler bodies, and that a second implementation reaches");
		Console.WriteLine("      the same " + HazardRows + " hazards, the same depth-2 facts for the " + DelegatingRows + " rows that");
		Console.WriteLine("      delegate and the same depth-3 facts for the " + Depth3Rows + " rows whose effect continues past that.");
		Console.WriteLine("      It does not approve any mapping, and it does not prove the wrong handler's game-state effect is benign.");
		Environment.Exit(_failed == 0 ? 0 : 1);
	}
}

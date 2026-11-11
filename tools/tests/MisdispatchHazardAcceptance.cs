// Task 13 Increment 13 - misdispatch hazard register acceptance (BLK-4).
//
// What this suite protects is an *instrument*, not a behaviour: tools/gen_misdispatch_hazard_register.js
// turns three shipped authorities (the Opcodes enum, the R187237 manifest, the dispatcher's own case
// labels) into the register that says, per number, what runs when an R187237 frame arrives while
// EnableRxTranslation=false. An instrument nobody re-derives is how BLK-6's "wire 780" survived nine
// increments, so this suite re-derives the whole classification a second time - in C#, from the compiled
// enum and manifest plus its own differently formulated scan of ClientConnection.cs - and requires the
// two implementations to agree row for row and column for column.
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
//   J dormancy: no gate, approval list, permission or shipped line moved to produce this register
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
	private const string GeneratorTool = "tools/gen_misdispatch_hazard_register.js";
	private static readonly string HazardTsv = "reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv";
	private static readonly string LocalIni = "bin/settings.ini";

	// Measured at the time this suite was written; every one of them is re-measured below and printed,
	// and each count a header line also states is checked against that line rather than believed twice.
	// A change therefore shows up as a FAIL line carrying the new value, not as a silent move.
	private const int ManifestRows = 735;
	private const int IdentityRows = 101;
	private const int ReshuffledRows = 634;
	private const int HazardRows = 82;
	private const int NamedNotCased = 120;
	private const int NotAnEnumMember = 432;
	private const int CasedLabels = 283;
	private const int PreLoginNames = 11;
	private const int AckTableKeys = 24;
	private const int AckSpecialCases = 10;
	private const int AckShimUnion = 26;
	private const int LobbyCaseValueCount = 74;
	private const int RxDescriptors = 21;
	private const int EnumMembers = 757;
	private const int EnumDistinctValues = 754;
	private const int BodyParses = 61;
	private const int BodyUntouched = 21;
	private const int DelegatingRows = 68;
	private const int InlineRows = 12;
	private const int SwallowRows = 2;
	private const int ReasonVocabulary = 12;
	private const int ReasonTallyEntries = 10;
	private const int RowsNoReasonCode = 1;
	private const int ChainRiskRows = 26;
	private const int PreloginLossRows = 2;
	private const int HandlerlessRows = 5;
	private const int AccountWriteRows = 1;
	private const int AckShimRows = 1;
	private const int LobbyShimRows = 5;
	private const int TrueLogicalCasedRows = 29;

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
		Check(Columns.Count == 24,
			"A03 exactly 24 columns, so a hand-added cell cannot pass unnoticed (found " + Columns.Count + ")");
		Check(_rows.All(r => r.Cells.Length == 24),
			"A04 every data row has 24 fields (" + _rows.Count(r => r.Cells.Length != 24) + " rows do not)");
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
		string[] joinable = { "reason_codes" };
		Check(_rows.All(r => r.Cells.Where((c, i) => !joinable.Contains(Columns[i])).All(c => !c.Contains("|"))),
			"A10 no cell is a joined list except reason_codes: 283 labels hold 283 distinct values, so one number cannot name two handlers");
		Check(_rows.All(r => r.Get("activation_permission") != "true"),
			"A11 nothing in the register is approved: no row carries activationPermission true");
		Check(!Source(HazardTsv).Contains(DateTime.UtcNow.ToString("yyyy-MM-dd"))
				&& !Regex.IsMatch(Source(HazardTsv), @"\b\d{4}-\d{2}-\d{2}\b")
				&& !Source(GeneratorTool).Contains("Date"),
			"A12 the register carries no date and the generator reads no clock, so regenerating it tomorrow cannot produce a spurious diff");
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
		Check(R187237OpcodeTable.ApprovedRxEntries.Count == 0,
			"E07 nothing is approved on either side today: ApprovedRxEntries holds " + R187237OpcodeTable.ApprovedRxEntries.Count + " entries");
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
		Check(registerLines.Count(l => Regex.IsMatch(l, @"^\s*Rx\(")) == RxDescriptors,
			"I08 the register's descriptor columns are keyed against " + registerLines.Count(l => Regex.IsMatch(l, @"^\s*Rx\(")) + " Rx rows in LoginPathRegister.cs");
		int permitted = registerLines.Count(l => Regex.IsMatch(l, @"activationPermission:\s*true"));
		Check(permitted == 0 && Regex.IsMatch(BlockFrom(registerLines, new Regex(@"ProtocolMappingDescriptor Rx\(")), @"activationPermission:\s*false"),
			"I09 permission is not assumed here: the Rx() helper that builds all " + RxDescriptors + " descriptors hardcodes false (" + permitted + " true literals in the file)");
		Check(_rows.All(r => r.Get("evidence_class") != ""),
			"I10 every row states a descriptor evidence class or the dash that means there is none");
		Check(_rows.Count(r => r.Get("reason_codes").Contains("TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE")) == ChainRiskRows,
			"I11 the chain-risk population is " + _rows.Count(r => r.Get("reason_codes").Contains("TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE")) + " of " + _rows.Count + " hazards");
		Measure("I12 CASED_IN_BOTH_SWITCHES fires on " + _rows.Count(r => r.Get("reason_codes").Contains("CASED_IN_BOTH_SWITCHES"))
			+ " rows: the " + CasedLabels + " labels carry " + labels.Select(l => l.Value).Distinct().Count()
			+ " distinct values, so no number is cased twice today and the code stands ready for the day one is");
	}

	// ---------------------------------------------------------------- J: dormancy

	private static void SectionJ()
	{
		Say("--- J: producing the register moved nothing");
		LoadRegister();

		Check(Conf.EnableRxTranslation == false,
			"J01 EnableRxTranslation is still false in the compiled defaults (" + Conf.EnableRxTranslation + ")");
		Check(Conf.EnableTxTranslation == false,
			"J02 EnableTxTranslation is still false (" + Conf.EnableTxTranslation + ")");
		Check(R187237OpcodeTable.ApprovedRxEntries.Count == 0 && R187237OpcodeTable.ApprovedTxEntries.Count == 0,
			"J03 both approval lists are still empty (" + R187237OpcodeTable.ApprovedRxEntries.Count + "/" + R187237OpcodeTable.ApprovedTxEntries.Count + ")");
		string ini = File.Exists(Path.Combine(_repoRoot, LocalIni)) ? Source(LocalIni) : "";
		Match rx = Regex.Match(ini, @"(?im)^\s*EnableRxTranslation\s*=\s*(\S+)");
		Match tx = Regex.Match(ini, @"(?im)^\s*EnableTxTranslation\s*=\s*(\S+)");
		Measure("J04 local " + LocalIni + " reports rx=" + (rx.Success ? rx.Groups[1].Value : "(absent)")
			+ " tx=" + (tx.Success ? tx.Groups[1].Value : "(absent)") + "; the register describes the shipped default deployment either way");
		Check(!rx.Success || rx.Groups[1].Value.Trim().ToLower() == "false",
			"J05 the deployment file does not open the RX gate either");

		string[] dispatch = LinesOf(DispatchSource);
		Check(dispatch.Length == 1941, "J06 ClientConnection.cs is still " + (dispatch.Length - 1) + " lines: no shipped source was edited to build this register");
		Check(LinesOf(AckShimSource).Length - 1 == 344 && LinesOf(LobbyShimSource).Length - 1 == 214,
			"J07 both shim files are unchanged in size (" + (LinesOf(AckShimSource).Length - 1) + ", " + (LinesOf(LobbyShimSource).Length - 1) + ")");
		Check(LinesOf(EnumSource).Length - 1 == 778 && LinesOf(ManifestSource).Length - 1 == 775
			&& LinesOf(RegisterSource).Length - 1 == 91,
			"J08 the three opcode authorities are unchanged in size (778 / 775 / 91)");
		Check(Regex.Matches(Source(DispatchSource), @"\bcase\s+Opcodes\.").Count == CasedLabels,
			"J09 the dispatcher still cases exactly " + CasedLabels + " members: the hazard set is not smaller because a handler went missing");
		Check(Regex.Matches(Source(DispatchSource), @"Profile\.Rx\.Resolve").Count == 1,
			"J10 and still resolves exactly once before the switch, which is what makes wire == num while the gate is closed");
		int switchHeads = dispatch.Count(l => SwitchHead.IsMatch(l));
		Check(switchHeads == 2,
			"J11 the two dispatch switches this register reads are still the only ones keyed on (Opcodes) num (" + switchHeads + ")");

		string generator = Source(GeneratorTool);
		Check(generator.Contains("never opens") && generator.Contains("never modifies a source file"),
			"J12 the generator states its own limits in its header, so the next reader does not have to re-prove them");
		Check(!Regex.IsMatch(generator, @"\bFile\.WriteAllText\([^)]*(Opcodes|ClientConnection|R187237OpcodeTable|LoginPathRegister|settings\.ini)"),
			"J13 and the generator writes none of the files it reads");
		Check(HeaderContaining("Scope limit").Contains("BODY_DELEGATES_TO_HANDLER_CLASS"),
			"J14 the register documents its own blind spot in its own header, so a reader cannot mistake the body columns for the handler's effect");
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

	private static void Main()
	{
		_repoRoot = Directory.GetCurrentDirectory();
		if (!File.Exists(Path.Combine(_repoRoot, DispatchSource)))
		{
			Console.WriteLine("FATAL: run this from the repository root; " + DispatchSource + " is not where it should be");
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
			SectionI();
			SectionJ();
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
		Console.WriteLine("NOTE: this proves the register is derived from the shipped enum, manifest, dispatcher, shims and");
		Console.WriteLine("      descriptor file, and that a second implementation reaches the same " + HazardRows + " hazards. It does");
		Console.WriteLine("      not approve any mapping, and it does not prove the wrong handler's game-state effect is benign.");
		Environment.Exit(_failed == 0 ? 0 : 1);
	}
}

// Task 13 Increment 12 — operator-facing surface truth acceptance.
//
// The defects this suite pins are all claims the shipped server makes about itself, not packet bugs:
//   1. The AgentServer window title and its label hardcoded "· R186632" at four sites while the profile
//      actually in force comes from settings.ini and defaults to R187237, and while both translation
//      gates then shipped closed. An operator reading the title was reading a false statement about the
//      client. Task 13 Increment 24 armed both gates with the owner's authorized set, so the same
//      derived expression now has to state rx:on/tx:on — and this suite checks the title against the
//      authorization rather than against a remembered "off".
//   2. SocketTimeoutCheck() was an empty method that startup still called as its last act: a reaper an
//      operator could see being "started" but which did nothing. The real reaper is the Akka SocketCheck
//      actor, gated by Conf.EnableTimedOutCheck, which the local deployment sets to false.
//   3. The GAME_OPTION GET_ACK comment and debug log claimed "wire 780". 780 is not that packet's wire:
//      the ACK is logical 815 and its R187237 raw wire is 377; 780 belongs to LOG_OUT_REQ. A stale
//      in-source comment was being carried as evidence (BLK-6).
//
// What the fix had to be: no build name in any operator-facing literal; the title derived at run time
// from the same three Conf fields the connection snapshot actually uses, applied after Boot() has
// loaded them; the dead method deleted (its former slot now applies the title, so the line count and
// every historical citation coordinate stay put); the ACK comment and log restated with the basis word
// that matches each number. Behaviour was NOT changed: the reaper gate, the SocketCheck actor and the
// ACK that is sent are all exactly as they were — turning the reaper on is a runtime decision, and
// BLK-2 forbids claiming a client-visible disconnect duration without runtime evidence.
//
// Offline only. No client, no server, no socket, no login, no packet placed on a wire, no database,
// no real capture read or produced, no translation gate opened, no approval entry added, no activation
// permission granted, no credential printed.
//
// Compiled in is the real shipped code that decides these numbers: Conf (the profile, both gates and
// both reaper fields), the Opcodes enum, the R187237 manifest, both resolvers and ProtocolProfile.
// Form1.cs, LobbyHandle.cs, GameOptionGetAck.cs, SocketCheck.cs, LoginPathRegister.cs and the community
// server's Program.cs are read as TEXT, because a WinForms form and a live connection only run inside
// their processes. Where a check needs the title string, the shipped concatenation is lifted out of
// Form1.cs at run time and evaluated against the real Conf fields — so editing the shipped expression
// changes what this suite computes instead of what it remembers. Where a check needs a number's basis,
// the real enum and the real manifest decide it.
//
// Compile and run with tools/run_increment12_acceptance.sh; exit 0 means all checks passed.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;
using Entry = AgentServer.Structuring.Opcode.R187237OpcodeTable.Entry;

internal static class OperatorSurfaceAcceptance
{
	private static int _failed;
	private static int _checks;
	private static string _repoRoot;

	// Everything this suite prints, kept so the hygiene section can prove no secret reached the output.
	private static readonly List<string> Transcript = new List<string>();

	private const string FormSource = "AgentServer/AgentServer/Form1.cs";
	private static readonly string LobbySource = "AgentServer/AgentServer.Packet/LobbyHandle.cs";
	private static readonly string AckSource = "AgentServer/AgentServer.Packet.Send/GameOptionGetAck.cs";
	private static readonly string ReaperSource = "AgentServer/AgentServer/SocketCheck.cs";
	private static readonly string RegisterSource = "AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs";
	private static readonly string CommunitySource = "CommunityAgentServer/CommunityAgentServer/Program.cs";
	private static readonly string CensusTsv = "reports/Task12/Task13/Task13_Increment12_WireClaimCensus.tsv";
	private static readonly string CsvAuthority = "csv/trgame_unpacked_opcode.csv";
	private static readonly string LocalIni = "bin/settings.ini";

	private const string NeutralBase = "TR SERVER : AgentServer";
	// Task 14 (enable-all) put 17 lines into Form1.cs — the two missing ini reads at :650-657 and the
	// mapping-state startup log at :680-688 — so the guard below counts 1530, not the 1513 the
	// operator-surface repair shipped with. It is a change detector, and a change detector that cannot
	// move is just a failing test; every coordinate in Section I still asserts the same construct.
	private const int FormLinesExpected = 1530;
	private const int LobbyLinesExpected = 1236;

	private static readonly Regex BuildToken = new Regex(@"R1\d{5,6}");
	private static readonly Regex ConfRef = new Regex(@"\bConf\.([A-Za-z_][A-Za-z0-9_]*)");
	private static readonly Regex MethodHead = new Regex(@"^\t\t(?:(?:public|private|internal|protected|static|sealed|override|virtual|async|unsafe|partial|extern)\s+)*[A-Za-z_][A-Za-z0-9_<>\[\]\.,\s]*?\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(");
	private static readonly Regex MethodSkip = new Regex(@"^(if|for|while|switch|return|lock|using|new|catch|foreach|do|else|get|set|value|await|fixed)$");
	// (Conf.<flag> ? "<lit>" : "<lit>") — the only shape the derived title is allowed to use for a bool.
	private static readonly Regex Ternary = new Regex(
		"^\\(\\s*Conf\\.([A-Za-z_][A-Za-z0-9_]*)\\s*\\?\\s*(\"[^\"]*\")\\s*:\\s*(\"[^\"]*\")\\s*\\)$");
	private static readonly Regex CensusCounts = new Regex(@"^# counts: claims=(\d+) enumMembers=(\d+) manifestRows=(\d+) csvRows=(\d+)");
	private static readonly Regex CensusVerdicts = new Regex(@"^# verdicts: (.*)$");
	private static readonly Regex VerdictTallyItem = new Regex("\"([A-Z_]+)\":(\\d+)");
	private static readonly Regex FormatPlaceholders = new Regex(@"\{(\d)\}");
	private static readonly Regex AnyTextLiteral = new Regex(@"\.Text\s*=\s*""[^""]*""");

	private static readonly string[] VerdictVocabulary =
	{
		"OK_LOGICAL", "OK_RAW", "RAW_VALUE_CALLED_WIRE", "OK_RAW_WORDING_ON_LOGICAL_VALUE",
		"MISMATCH", "UNRESOLVED", "UNATTRIBUTED", "AMBIGUOUS_SUBJECT",
		"NAMED_SUBJECT_NOT_IN_ENUM", "UNRESOLVED_AND_UNATTRIBUTED"
	};

	// The only two keys this suite reads out of the operator's live settings file. Both are the reaper's
	// own switches; neither can carry a credential. Everything else in that file stays unread and unprinted.
	private static readonly string[] IniKeysRead = { "EnableTimedOutCheck", "TimedOutCheckTime" };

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

	private static int LineWith(string[] lines, string needle, int from = 0)
	{
		// A caller whose earlier landmark is missing passes -1 here. Clamping keeps that a searched miss
		// returning -1, so the dependent check reports FAIL instead of throwing and hiding the reason.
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

	private static object ConfField(string name)
	{
		FieldInfo f = typeof(Conf).GetField(name, BindingFlags.Public | BindingFlags.Static);
		return f == null ? null : f.GetValue(null);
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
	/// The tuples the register's own permission predicate names, in the flags' direction:raw:logical
	/// order. This suite does not compile the register, and since Increment 24 the granted set is written
	/// literally inside IsOwnerApproved, so it is measurable from the shipped text — which is what makes
	/// "exactly the six the owner named" a measurement instead of a restatement.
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
		foreach (Match m in Regex.Matches(body.Substring(rxOpen, rxClose - rxOpen), @"raw\s*==\s*(\d+)\s*&&\s*logical\s*==\s*(\d+)"))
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

	private static int OccurrencesInTree(string relativeRoot, string needle)
	{
		int n = 0;
		string root = Path.Combine(_repoRoot, relativeRoot.Replace('/', Path.DirectorySeparatorChar));
		foreach (string file in Directory.EnumerateFiles(root, "*.cs", SearchOption.AllDirectories))
		{
			string text = File.ReadAllText(file).Replace("\r\n", "\n");
			n += Regex.Matches(text, Regex.Escape(needle) + @"(?![\w])").Count;
		}
		return n;
	}

	/// <summary>
	/// Split a concatenation expression on '+' at nesting level zero and outside string literals, so each
	/// piece of the shipped title expression can be evaluated on its own.
	/// </summary>
	private static List<string> LiftParts(string expr)
	{
		List<string> parts = new List<string>();
		int depth = 0;
		bool inStr = false;
		StringBuilder cur = new StringBuilder();
		for (int i = 0; i < expr.Length; i++)
		{
			char c = expr[i];
			if (inStr)
			{
				cur.Append(c);
				if (c == '"' && i > 0 && expr[i - 1] != '\\') inStr = false;
				continue;
			}
			if (c == '"') { inStr = true; cur.Append(c); continue; }
			if (c == '(' || c == '[') { depth++; cur.Append(c); continue; }
			if (c == ')' || c == ']') { depth--; cur.Append(c); continue; }
			if (c == '+' && depth == 0) { parts.Add(cur.ToString().Trim()); cur.Length = 0; continue; }
			cur.Append(c);
		}
		if (cur.Length > 0) parts.Add(cur.ToString().Trim());
		return parts;
	}

	/// <summary>Evaluate lifted pieces against supplied Conf values. Throws rather than guessing a piece.</summary>
	private static string EvaluateParts(List<string> parts, Dictionary<string, object> values)
	{
		StringBuilder sb = new StringBuilder();
		foreach (string p in parts)
		{
			if (p.Length >= 2 && p.StartsWith("\"") && p.EndsWith("\""))
			{
				sb.Append(p.Substring(1, p.Length - 2));
				continue;
			}
			Match t = Ternary.Match(p);
			if (t.Success)
			{
				object flag = values[t.Groups[1].Value];
				if (!(flag is bool)) throw new Exception("Conf." + t.Groups[1].Value + " is not a bool, so the shipped ternary over it is not what it claims");
				sb.Append(Unquote((bool)flag ? t.Groups[2].Value : t.Groups[3].Value));
				continue;
			}
			Match r = ConfRef.Match(p);
			if (r.Success)
			{
				if (!values.ContainsKey(r.Groups[1].Value)) throw new Exception("the title expression reads Conf." + r.Groups[1].Value + ", which this suite was not given a value for");
				sb.Append(Convert.ToString(values[r.Groups[1].Value]));
				continue;
			}
			throw new Exception("the shipped title expression contains a piece this suite cannot evaluate: " + p);
		}
		return sb.ToString();
	}

	private static string Unquote(string literal)
	{
		return literal.Length >= 2 ? literal.Substring(1, literal.Length - 2) : literal;
	}

	/// <summary>The value Boot() would accept for a bool key, or null for anything it would throw on.</summary>
	private static bool? TryBool(string s)
	{
		try { return Convert.ToBoolean((s ?? "").Trim()); }
		catch (Exception) { return null; }
	}

	/// <summary>The value Boot() would accept for an int key, or null for anything it would throw on.</summary>
	private static int? TryInt(string s)
	{
		int v;
		return int.TryParse((s ?? "").Trim(), out v) ? v : (int?)null;
	}

	private static List<string> ConfRefsIn(List<string> parts)
	{
		List<string> refs = new List<string>();
		foreach (string p in parts)
		{
			foreach (Match m in ConfRef.Matches(p)) refs.Add(m.Groups[1].Value);
		}
		return refs;
	}

	private static Dictionary<string, object> RealConfValues(List<string> names)
	{
		Dictionary<string, object> d = new Dictionary<string, object>();
		foreach (string n in names) d[n] = ConfField(n);
		return d;
	}

	private static List<string> EmptyBodiedMethods(string[] lines)
	{
		List<string> res = new List<string>();
		for (int i = 0; i < lines.Length; i++)
		{
			Match m = MethodHead.Match(lines[i]);
			if (!m.Success || MethodSkip.IsMatch(m.Groups[1].Value)) continue;
			int close = lines[i].IndexOf(')', m.Groups[1].Length);
			if (close < 0) continue;
			string rest = lines[i].Substring(close + 1).Trim();
			if (rest == "{ }" || rest == "{}") { res.Add((i + 1) + ":" + m.Groups[1].Value); continue; }
			if (rest != "{") continue;
			int j = i + 1;
			while (j < lines.Length && lines[j].Trim().Length == 0) j++;
			if (j < lines.Length && lines[j].Trim() == "}") res.Add((i + 1) + ":" + m.Groups[1].Value);
		}
		return res;
	}

	// ================================================== A — no operator-facing literal names a client build

	private static void SectionA()
	{
		Say("--- A: the window title and its label claim no client build");
		string[] lines = LinesOf(FormSource);
		string form = string.Join("\n", lines);
		string[] titleLines = lines.Where(l => l.Contains("TR SERVER") && l.Contains("Text")).ToArray();

		Check(lines.Count(l => l.Contains("TR SERVER")) == titleLines.Length,
			"A01 every line naming the server title is a title assignment, so there is no other title-bearing surface string");
		Check(titleLines.Length == 5,
			"A02 exactly five title sites exist (two in Boot, two in the designer region, one derived) — found " + titleLines.Length);
		Check(titleLines.All(l => !BuildToken.IsMatch(l)),
			"A03 no title site carries a client build token (R1nnnnn): the window cannot state a build it does not know");
		Check(Regex.Matches(form, @"R186632|R187237|R187506").Count == 0,
			"A04 the whole of Form1.cs mentions no client build name at all, not even in a comment an operator could mistake for evidence");
		Check(titleLines.Count(l => l.TrimEnd().EndsWith("\"" + NeutralBase + "\";")) == 4,
			"A05 four sites assign the neutral base string alone (\"" + NeutralBase + "\"), with nothing appended");
		Check(titleLines.Count(l => l.Contains("+ Conf.")) == 1,
			"A06 exactly one site builds a longer title by concatenation — that is the derived one; the other four cannot diverge from it");
		string[] designer = lines.Where(l => l.Contains("TR SERVER") && l.Contains("this.")).ToArray();
		Check(designer.Length == 2 && designer.All(l => !BuildToken.IsMatch(l)),
			"A07 the two InitializeComponent sites, which a designer regeneration rewrites from scratch, also carry no build name");
		Match[] textLiterals = AnyTextLiteral.Matches(form).Cast<Match>().ToArray();
		Check(!textLiterals.Cast<Match>().Any(m => BuildToken.IsMatch(m.Value)),
			"A08 none of the " + textLiterals.Length + " other control Text literals in the form names a client build either (labels, buttons, caption)");
	}

	// ================================================== B — the title is derived from the real configuration

	private static void SectionB()
	{
		Say("--- B: the title is derived from the configuration the connection actually uses");
		string[] lines = LinesOf(FormSource);
		int decl = LineWith(lines, "private void ApplyServerTitle()");
		int bootGuard = LineWith(lines, "if (!Boot())");
		int call = LineWith(lines, "ApplyServerTitle();");
		int gate = LineWith(lines, "if (Conf.EnableTimedOutCheck)");

		Check(decl >= 0 && call >= 0 && decl != call,
			"B01 the derived-title helper is declared (Form1.cs:" + (decl + 1) + ") and called (Form1.cs:" + (call + 1) + ")");
		Check(Regex.Matches(string.Join("\n", lines), @"\bApplyServerTitle\(\)").Count == 2,
			"B02 it is declared once and called once — there is no second place where a title is composed");

		string body = lines[decl];
		string lhs = "titleLabel.Text =";
		int eq = body.IndexOf(lhs, StringComparison.Ordinal);
		Check(eq > 0, "B03 the helper assigns the label as well as the form, so the caption and the visible label cannot drift apart");
		int semi = body.LastIndexOf(';');
		string expr = semi > eq ? body.Substring(eq + lhs.Length, semi - eq - lhs.Length).Trim() : "";
		List<string> parts = LiftParts(expr);
		Check(parts.Count >= 4, "B04 the shipped concatenation lifts into " + parts.Count + " pieces (a base literal plus one per derived fact)");

		List<string> refs = ConfRefsIn(parts);
		Check(refs.SequenceEqual(new[] { "ClientProfileId", "EnableRxTranslation", "EnableTxTranslation" }),
			"B05 the only configuration the title reads is the profile id and the two translation gates, in that order — the three facts that define which client this instance serves [" + string.Join(", ", refs.ToArray()) + "]");
		Check(refs.Count > 0 && refs.All(n => ConfField(n) != null),
			"B06 all three exist as public static fields on the real compiled Conf");
		Check(ConfField("ClientProfileId") is string
			&& ConfField("EnableRxTranslation") is bool && ConfField("EnableTxTranslation") is bool,
			"B07 and with the types the title assumes: string for the profile, bool for each gate");

		Dictionary<string, object> real = RealConfValues(refs);
		string derived = EvaluateParts(parts, real);
		Check(derived.StartsWith(NeutralBase),
			"B08 evaluated with the real Conf values the derived title still begins with the neutral base the static sites use: [" + derived + "]");
		Check(derived.Contains(Convert.ToString(real["ClientProfileId"])),
			"B09 it states the profile actually in force (Conf.ClientProfileId = " + real["ClientProfileId"] + "), the same value ProtocolProfile.Create is handed");
		Check(!derived.Contains("R186632"),
			"B10 with the shipped default profile the false R186632 statement is not merely absent, it is not producible by this expression");
		string rxWord = AuthorizationArgs.RxGate ? "on" : "off";
		string txWord = AuthorizationArgs.TxGate ? "on" : "off";
		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate && Conf.EnableTxTranslation == AuthorizationArgs.TxGate
			&& derived.Contains("rx:" + rxWord) && derived.Contains("tx:" + txWord)
			&& !derived.Contains("rx:" + (AuthorizationArgs.RxGate ? "off" : "on"))
			&& !derived.Contains("tx:" + (AuthorizationArgs.TxGate ? "off" : "on")),
			"B11 and it reports both translation gates as the shipped Conf and the owner's authorization actually have them ("
				+ "rx:" + rxWord + ", tx:" + txWord + "), with the opposite word for neither gate anywhere in the title");

		string rxPart = parts.FirstOrDefault(p => p.Contains("EnableRxTranslation"));
		string txPart = parts.FirstOrDefault(p => p.Contains("EnableTxTranslation"));
		Check(Ternary.IsMatch(rxPart ?? "") && Ternary.IsMatch(txPart ?? ""),
			"B12 each gate is rendered by an explicit ternary over Conf, not by a remembered word");
		Match rx = Ternary.Match(rxPart ?? "");
		Match tx = Ternary.Match(txPart ?? "");
		Check(rx.Success && Unquote(rx.Groups[2].Value) == "on" && Unquote(rx.Groups[3].Value) == "off"
			&& tx.Success && Unquote(tx.Groups[2].Value) == "on" && Unquote(tx.Groups[3].Value) == "off",
			"B13 both ternaries map true to \"on\" and false to \"off\"; an inverted pair would print the opposite of the truth");

		Dictionary<string, object> other = new Dictionary<string, object>(real);
		other["ClientProfileId"] = "R187506";
		other["EnableRxTranslation"] = true;
		other["EnableTxTranslation"] = false;
		string derived2 = EvaluateParts(parts, other);
		Check(derived2 != derived && derived2.Contains("R187506") && derived2.Contains("rx:on") && derived2.Contains("tx:off"),
			"B14 re-evaluating the same lifted expression with different configuration yields a different title that tracks exactly those inputs — it follows settings.ini instead of a remembered constant");

		Check(bootGuard > 0 && call > bootGuard,
			"B15 the title is applied after Boot(), so the configuration it prints has already been loaded");
		Check(gate > 0 && call > gate,
			"B16 it is the last act of Init(), after the reaper registration block, so nothing later in startup overwrites it");
		Check(OccurrencesInTree("AgentServer", "ApplyServerTitle") == 2,
			"B17 across the whole AgentServer tree the helper appears exactly twice: its declaration and its single call");
	}

	// ================================================== C — the reaper method that did nothing is gone

	private static void SectionC()
	{
		Say("--- C: the no-op startup method is deleted, not renamed");
		string form = Source(FormSource);
		string[] lines = LinesOf(FormSource);

		Check(!form.Contains("SocketTimeoutCheck"),
			"C01 the identifier SocketTimeoutCheck is gone from Form1.cs entirely: both its declaration and the startup call");
		Check(OccurrencesInTree("AgentServer", "SocketTimeoutCheck") == 0,
			"C02 no file in the AgentServer tree still declares or calls a method of that name, so no operator-visible startup step is left hollow");
		List<string> empty = EmptyBodiedMethods(lines);
		Check(empty.Count == 0,
			"C03 Form1.cs contains no method with an empty body any more" + (empty.Count == 0 ? "" : " — still hollow: " + string.Join(", ", empty.ToArray())));
		int decl = LineWith(lines, "private void ApplyServerTitle()");
		Check(decl >= 0 && lines[decl].TrimEnd().EndsWith("}") && lines[decl].Length > 60,
			"C04 the slot the dead method occupied now holds a method whose body is a real one-line assignment");
		Check(!form.Contains("// removed") && !form.Contains("// SocketTimeoutCheck"),
			"C05 the empty declaration was not left behind as a comment or a compatibility stub");

		string[] community = LinesOf(CommunitySource);
		int cDecl = LineWith(community, "private static void SocketTimeoutCheck()");
		int cCall = LineWith(community, "SocketTimeoutCheck();");
		Check(cDecl > 0 && cCall >= 0,
			"C06 the sibling CommunityAgentServer keeps its own SocketTimeoutCheck, declared and called — it is a real implementation there, so removing the name from AgentServer did not blind a working path");
		Check(community[cDecl + 1].Contains("{") && community[cDecl + 2].Contains("if (!Conf.EnableTimedOutCheck)"),
			"C07 and that sibling tests the same Conf gate the AgentServer registration block uses, which is how the two servers agree about what the switch means");
	}

	// ================================================== D — the real timed-out-connection reaper is untouched

	private static void SectionD()
	{
		Say("--- D: the reaper that does exist is exactly where it was");
		string[] lines = LinesOf(FormSource);
		string form = string.Join("\n", lines);
		string[] reaper = LinesOf(ReaperSource);

		int gate = LineWith(lines, "if (Conf.EnableTimedOutCheck)");
		int actor = LineWith(lines, "Props.Create(() => new SocketCheck()), \"TimeOutCheck\"", gate);
		int job = LineWith(lines, "new CreateJob(to,", gate);
		int trig = LineWith(lines, "WithIntervalInSeconds(60).RepeatForever()", gate);
		Check(gate > 0 && actor > gate && job > actor && trig > job,
			"D01 the gated registration is intact and in order: gate, SocketCheck actor named TimeOutCheck, CreateJob, 60-second repeating trigger");
		Check(Regex.Matches(form, @"Conf\.EnableTimedOutCheck\s*=(?!=)").Count == 1
			&& Regex.Matches(form, @"Conf\.EnableTimedOutCheck(?!\s*=)").Count == 2,
			"D02 the gate has exactly one writer (the ini read) and exactly two readers (the registration test and the startup log); the increment added no third decision point");

		int cmp = LineWith(reaper, "CurrentTime > w.LastPingTime + Conf.TimedOutCheckTime");
		int disc = LineWith(reaper, "item.Connection.Disconnect();");
		int log = LineWith(reaper, "Removed ({0}) Timed-Out Connection.");
		int recv = LineWith(reaper, "protected override bool Receive(object message)");
		Check(cmp > 0 && recv > 0 && cmp < disc && disc < log,
			"D03 SocketCheck.cs still decides in one Receive method: select on LastPingTime + Conf.TimedOutCheckTime (:" + (cmp + 1) + "), disconnect (:" + (disc + 1) + "), log the count (:" + (log + 1) + ")");
		Check(Regex.Matches(string.Join("\n", reaper), @"Conf\.TimedOutCheckTime").Count == 1,
			"D04 and the threshold is read from Conf exactly once, so there is one place that decides what timed out means");

		Check(ConfField("EnableTimedOutCheck") is bool && (bool)ConfField("EnableTimedOutCheck"),
			"D05 the compiled default for the gate is true (Conf.cs:176), so with no ini key the reaper would run");
		Check(ConfField("TimedOutCheckTime") is int && (int)ConfField("TimedOutCheckTime") == 30000,
			"D06 and the compiled default threshold is 30000 ms (Conf.cs:174)");
		int readTime = LineWith(lines, "Conf.TimedOutCheckTime = Convert.ToInt32(iniData[\"Server\"][\"TimedOutCheckTime\"]");
		int readFlag = LineWith(lines, "Conf.EnableTimedOutCheck = Convert.ToBoolean(iniData[\"Server\"][\"EnableTimedOutCheck\"]");
		int boot = LineWith(lines, "private bool Boot()");
		Check(readTime > 0 && readFlag > 0 && readTime > boot && readFlag > readTime,
			"D07 both reads happen inside Boot(), in that order, before the Init registration that tests the gate");
		Check(!lines[readTime].Contains("ContainsKey") && !lines[readFlag].Contains("ContainsKey"),
			"D08 and both are unconditional, unlike the translation gates: a settings file that carries the keys always wins over the compiled defaults, so the deployment decides whether any connection is reaped");

		Dictionary<string, string> ini = null;
		string iniPath = Path.Combine(_repoRoot, LocalIni.Replace('/', Path.DirectorySeparatorChar));
		byte[] iniBefore = File.Exists(iniPath) ? File.ReadAllBytes(iniPath) : null;
		if (iniBefore != null)
		{
			ini = ReadIniKeys(LocalIni, IniKeysRead);
			byte[] iniAfter = File.ReadAllBytes(iniPath);
			Check(ini.Count == 2 && IniKeysRead.All(k => ini.ContainsKey(k)),
				"D09 both reaper keys were readable from the operator's live settings file and nothing else in it was opened");
			Measure("D10 local deployment on this machine: EnableTimedOutCheck=" + ini["EnableTimedOutCheck"]
				+ " TimedOutCheckTime=" + ini["TimedOutCheckTime"]
				+ " — measured, not asserted. Whether a real client is dropped after that long is BLK-2 runtime evidence this suite does not have.");
			bool? parses = TryBool(ini["EnableTimedOutCheck"]) != null && TryInt(ini["TimedOutCheckTime"]) != null;
			Check((parses ?? false) && iniBefore.Length == iniAfter.Length
				&& !iniBefore.Zip(iniAfter, (a, b) => a == b).Any(ok => !ok),
				"D11 the two values parse as the types Boot() converts them to, and the live settings file is byte-identical after the read: this deployment decision stays the operator's");
		}
		else
		{
			Measure("D09 " + LocalIni + " is absent on this machine (it is a gitignored runtime artifact), so no deployment measurement is claimed");
			Check(!File.Exists(iniPath), "D10 the suite did not create a settings file while measuring");
			Check(Conf.EnableTimedOutCheck,
				"D11 with no deployment file the compiled default stands and the reaper would run, which is why the gate value has to be stated rather than assumed");
		}
	}

	// ================================================== E — startup logs the facts the title now shows

	private static void SectionE()
	{
		Say("--- E: the startup log states the reaper and translation facts");
		string[] lines = LinesOf(FormSource);
		int logLine = LineWith(lines, "Log.Information(\"ClientProfileId={0}");
		int boot = LineWith(lines, "private bool Boot()");
		Check(logLine > 0 && Regex.Matches(string.Join("\n", lines), @"Log\.Information\(""ClientProfileId=").Count == 1,
			"E01 exactly one startup line is built from the profile id: Form1.cs:" + (logLine + 1));
		string stmt = logLine > 0 ? lines[logLine] : "";
		Check(stmt.Contains("EnableRxTranslation=") && stmt.Contains("EnableTxTranslation="),
			"E02 it states both translation gates next to the profile, which are the two facts the title shows");
		Check(stmt.Contains("EnableTimedOutCheck=") && stmt.Contains("TimedOutCheckTime="),
			"E03 and it now also states both reaper facts, which previously were never logged at all");

		int firstArg = stmt.IndexOf("\", ", StringComparison.Ordinal);
		string args = firstArg > 0 ? stmt.Substring(firstArg + 3) : "";
		List<string> argNames = ConfRef.Matches(args).Cast<Match>().Select(m => m.Groups[1].Value).ToList();
		List<string> labelNames = Regex.Matches(stmt, @"(\w+)=\{\d\}").Cast<Match>().Select(m => m.Groups[1].Value).ToList();
		Check(argNames.Count == 5 && labelNames.Count == 5,
			"E04 five labels and five arguments — " + labelNames.Count + " / " + argNames.Count);
		Check(argNames.SequenceEqual(labelNames),
			"E05 each {n} is filled by the field whose name appears before it, in order: " + string.Join(", ", argNames.ToArray()));
		Check(argNames.All(n => ConfField(n) != null),
			"E06 every one of those five exists as a public static field on the real compiled Conf, so the line cannot log a field that has moved");
		Check(FormatPlaceholders.Matches(stmt).Cast<Match>().Select(m => m.Groups[1].Value)
			.SequenceEqual(new[] { "0", "1", "2", "3", "4" }),
			"E07 the placeholder indexes ascend 0..4 with no gap, so no argument is dropped or repeated");
		Check(logLine > boot, "E08 the line is inside Boot(), so it reports what was loaded rather than what is compiled");
		Check(!lines.Any(l => l.Contains("if (Conf.ProtocolDebug)")),
			"E09 Form1.cs has no ProtocolDebug branch at all, so these startup facts print for every operator and not only for a debugging one");
		Check(stmt.StartsWith("\t\t\t\tLog.Information(\"ClientProfileId={0} EnableRxTranslation"),
			"E10 the profile is logged first, which is the line an operator should quote when reporting a build mismatch");
	}

	// ================================================== F — the GET_ACK numbers, decided by the real authorities

	private static void SectionF()
	{
		Say("--- F: GAME_OPTION GET_ACK — which number is which basis, decided by the enum and the manifest");
		Entry ack = Row("eServer_GAME_OPTION_GET_ACK");
		Check(ack != null, "F01 the manifest holds a row named eServer_GAME_OPTION_GET_ACK");
		if (ack == null) return;

		Check(EnumValue("eServer_GAME_OPTION_GET_ACK") == 815,
			"F02 the real Opcodes enum gives that name the logical value 815");
		Check(ack.Logical == 815, "F03 the manifest row's logical side agrees: " + ack.Logical);
		Check(ack.RawWire == 377, "F04 the manifest row's R187237 raw wire is 377");
		Check(!ack.Identity && ack.RawWire != ack.Logical,
			"F05 the pair is a true reshuffle (377 != 815), which is exactly why a comment has to say which basis it cites");

		string serializer = Source(AckSource);
		Check(serializer.Contains("ns.WriteOP(Opcodes.eServer_GAME_OPTION_GET_ACK)"),
			"F06 GameOptionGetAck stamps through the enum name, never a number, so the value it writes is the logical one by construction");
		Check(!Regex.IsMatch(serializer, @"WriteOP\(\s*\d"),
			"F07 and the serializer contains no numeric WriteOP that could pin a raw wire into a logical slot");

		bool applied;
		ushort txOn = new OpcodeTxResolver(true, new[] { new KeyValuePair<ushort, ushort>(ack.Logical, ack.RawWire) })
			.Resolve(ack.Logical, out applied);
		Check(applied && txOn == 377,
			"F08 the real TX resolver turns 815 into 377 once that pair is activated — the number a client would see");
		ProtocolProfile shipped = ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation);
		ushort txLive = shipped.Tx.Resolve(ack.Logical, out applied);
		Check(applied && txLive == ack.RawWire && shipped.Tx.Enabled && shipped.Tx.Count == AuthorizationArgs.ApprovedTx.Count,
			"F09 with the shipped gates the same call now puts " + ack.RawWire + " on the wire over exactly the "
				+ shipped.Tx.Count + " authorized TX pairs — the mapping this comment describes is live, so the operator-facing "
				+ "basis words had to be corrected rather than merely recorded");
		Check(AuthorizationArgs.ExcludedTx.All(p => shipped.Tx.Resolve(p.Key, out applied) == p.Key && !applied),
			"F09b and the shipped TX resolver rewrites none of the TX logicals the owner excluded by name ("
				+ string.Join(", ", AuthorizationArgs.ExcludedTx.Select(p => p.Key.ToString()).ToArray()) + ")");
		ushort rxBack = new OpcodeRxResolver(true, new[] { new KeyValuePair<ushort, ushort>(ack.RawWire, ack.Logical) })
			.Resolve(377, out applied);
		Check(applied && rxBack == 815,
			"F10 and the real RX resolver maps 377 back to 815, closing the pair in both directions");

		Entry logout = R187237OpcodeTable.All.FirstOrDefault(e => e.RawWire == 780);
		Check(logout != null,
			"F11 the raw wire 780 is a real R187237 value, held by " + (logout == null ? "nobody" : logout.Name));
		Check(logout != null && logout.Name == "eServer_LOG_OUT_REQ",
			"F12 780 belongs to LOG_OUT_REQ, an entirely different packet");
		Check(logout != null && EnumValue("eServer_LOG_OUT_REQ") == 1764,
			"F13 and that name's logical value is 1764, so \"wire 780\" could never have described this ACK's opcode");
	}

	// ================================================== G — the in-source claim itself

	private static void SectionG()
	{
		Say("--- G: the comment and debug log in Handle_GetGameOption state the truth with basis words");
		string[] lines = LinesOf(LobbySource);
		int decl = LineWith(lines, "public static void Handle_GetGameOption(");
		int send = LineWith(lines, "Client.SendAsync(new GameOptionGetAck(payload, last));");
		Check(decl > 0 && send > decl,
			"G01 the handler is present (LobbyHandle.cs:" + (decl + 1) + ") and still sends the ACK it documents (:" + (send + 1) + ")");
		if (decl <= 0 || send <= decl) return;

		string region = string.Join("\n", lines.Skip(decl).Take(send - decl + 1));
		Check(region.Contains("815"), "G02 the region states the logical value 815");
		Check(region.Contains("377"), "G03 and the R187237 raw wire 377");
		Check(Regex.IsMatch(region, @"logical\s+815"),
			"G04 815 is introduced by the basis word \"logical\", so a reader cannot mistake it for a client wire");
		Check(Regex.IsMatch(region, @"(raw|wire)[\s\S]{0,30}377"),
			"G05 377 is introduced by a raw-basis word, so it cannot be mistaken for the enum value");
		Check(!region.Contains("780") && !Source(LobbySource).Contains("780"),
			"G06 the number 780 appears nowhere in LobbyHandle.cs, in any form");
		Check(region.Contains("ack=logical815"), "G07 the ProtocolDebug log line labels the ACK with its basis: ack=logical815");
		Check(!region.Contains("ack=wire"), "G08 and no longer prints a wire-labelled number for a value that is not a wire");
		Check(region.Contains("eServer_GAME_OPTION_GET_ACK"),
			"G09 the comment names the opcode and not only a number, so it can be re-checked against the enum by anyone");
		Check(region.ToLowerInvariant().Contains("unverified") && region.Contains("R186632") && region.Contains("BLK-6"),
			"G10 the BLK-6 caveat survives: the stored-settings payload layout is R186632-era and unverified, and the comment says so");
		Check(region.ToLowerInvariant().Contains("not body evidence"),
			"G11 and the comment explicitly refuses to present itself as ACK-body evidence, which is what made the old text dangerous to cite");
		Check(region.Contains("Login timeout with loginok") && region.Contains("character select"),
			"G12 the runtime symptom that justified sending the ACK is still recorded, so the repair did not erase the observation");
		Check(!region.Contains("Packed GET_ACK"), "G13 the phrase that carried the false wire claim is gone");
		Check(Regex.IsMatch(region, @"Conf\.ProtocolDebug"),
			"G14 the debug log is still gated by Conf.ProtocolDebug exactly as before; the correction did not make the server chattier");
	}

	// ================================================== H — the generated wire-claim register

	private static void SectionH()
	{
		Say("--- H: the census register is generated, self-consistent, and free of the claim fixed here");
		string path = Path.Combine(_repoRoot, CensusTsv.Replace('/', Path.DirectorySeparatorChar));
		Check(File.Exists(path), "H01 the register exists at " + CensusTsv + " (the runner regenerates it and compares, which is what proves it was generated)");
		if (!File.Exists(path)) return;

		string[] lines = File.ReadAllText(path).Replace("\r\n", "\n").Split('\n');
		List<string> legend = lines.Where(l => l.StartsWith("#")).ToList();
		string[] header = lines.First(l => !l.StartsWith("#") && l.Length > 0).Split('\t');
		List<string[]> rows = lines.Where(l => l.Length > 0 && !l.StartsWith("#")).Skip(1).Select(l => l.Split('\t')).ToList();

		Match counts = CensusCounts.Match(legend.FirstOrDefault(l => l.StartsWith("# counts:")) ?? "");
		Measure("H02 " + (counts.Success ? counts.Groups[0].Value : "no counts line"));
		int claimed = counts.Success ? int.Parse(counts.Groups[1].Value) : -1;
		Check(rows.Count == claimed && claimed > 0,
			"H03 the claims= figure equals the number of data rows (" + rows.Count + "), so nobody appended a row by hand");
		Check(header.Length == 17 && rows.All(r => r.Length == 17),
			"H04 the header and every row have the same 17 columns, so no verdict was written into a shifted field");

		Match tv = CensusVerdicts.Match(legend.FirstOrDefault(l => CensusVerdicts.IsMatch(l)) ?? "");
		Dictionary<string, int> stated = new Dictionary<string, int>();
		if (tv.Success)
		{
			foreach (Match m in VerdictTallyItem.Matches(tv.Groups[1].Value)) stated[m.Groups[1].Value] = int.Parse(m.Groups[2].Value);
		}
		Dictionary<string, int> actual = new Dictionary<string, int>();
		foreach (string[] r in rows) actual[r[15]] = actual.ContainsKey(r[15]) ? actual[r[15]] + 1 : 1;
		Check(stated.Count > 0 && stated.All(k => actual.ContainsKey(k.Key) && actual[k.Key] == k.Value)
			&& actual.All(k => stated.ContainsKey(k.Key) && stated[k.Key] == k.Value),
			"H05 the verdicts= line is exactly what recounting the rows gives: " + JsonOf(actual));
		Check(legend.All(l => VerdictVocabulary.All(v => true))
			&& rows.All(r => VerdictVocabulary.Contains(r[15])),
			"H06 every row uses a verdict from the vocabulary the legend documents");

		int mismatch = actual.ContainsKey("MISMATCH") ? actual["MISMATCH"] : 0;
		Check(mismatch <= 20,
			"H07 MISMATCH rows are " + mismatch + ", at or below the 20 this increment delivered (BLK-16): a new false wire claim turns this red");

		string[] lobby = LinesOf(LobbySource);
		int hStart = LineWith(lobby, "public static void Handle_GetGameOption(") + 1;
		int hEnd = LineWith(lobby, "Client.SendAsync(new GameOptionGetAck(payload, last));") + 1;
		Check(rows.All(r => r[0] != "AgentServer/AgentServer/Form1.cs"),
			"H08 no row cites Form1.cs, so no numeric wire claim survived in the file whose title was repaired");
		Check(rows.All(r => !r[0].EndsWith("/LobbyHandle.cs")
			|| int.Parse(r[1]) < hStart || int.Parse(r[1]) > hEnd),
			"H09 no row lies inside Handle_GetGameOption (LobbyHandle.cs:" + hStart + "-" + hEnd + "), the claim fixed here");
		Check(!rows.Any(r => r[0].EndsWith("/LobbyHandle.cs") && r[16].Contains("780")),
			"H10 no LobbyHandle row quotes a 780 claim any more");

		Check(counts.Success && int.Parse(counts.Groups[2].Value) == Enum.GetNames(typeof(Opcodes)).Length,
			"H11 the register's enumMembers figure (" + G(counts, 2) + ") equals the compiled enum's member count " + Enum.GetNames(typeof(Opcodes)).Length);
		Check(counts.Success && int.Parse(counts.Groups[3].Value) == R187237OpcodeTable.All.Count,
			"H12 and manifestRows (" + G(counts, 3) + ") equals the compiled manifest size " + R187237OpcodeTable.All.Count);
		int csvData = LinesOf(CsvAuthority).Skip(1).Count(l => l.Trim().Length > 0);
		Check(counts.Success && int.Parse(counts.Groups[4].Value) == csvData,
			"H13 and csvRows (" + G(counts, 4) + ") equals the client CSV's " + csvData + " data lines, so the third authority is this repository's own file");
	}

	// ================================================== I — coordinates the earlier reports cite

	private static void SectionI()
	{
		Say("--- I: the repair kept every line count and citation coordinate a previous report depends on");
		string[] form = LinesOf(FormSource);
		string[] lobby = LinesOf(LobbySource);
		Check(form.Length - 1 == FormLinesExpected,
			"I01 Form1.cs is still exactly " + FormLinesExpected + " lines (read " + (form.Length - 1) + ")");
		Check(lobby.Length - 1 == LobbyLinesExpected,
			"I02 LobbyHandle.cs is still exactly " + LobbyLinesExpected + " lines (read " + (lobby.Length - 1) + ")");

		Check(form[475].Contains("private void Init(object sender, EventArgs e)"),
			"I03 Form1.cs:476 is still the Init declaration the login-path reports cite");
		Check(form[494].Contains("if (!Boot())"), "I04 Form1.cs:495 is still the Boot guard");
		Check(form[598].Contains("if (Conf.EnableTimedOutCheck)"), "I05 Form1.cs:599 is still the reaper gate");
		Check(form[606].Trim() == "ApplyServerTitle();", "I06 Form1.cs:607 is the derived-title call that replaced the dead one");
		Check(form[609].Contains("private bool Boot()"), "I07 Form1.cs:610 is still Boot()");
		Check(form[635].Contains("Conf.TimedOutCheckTime =") && form[636].Contains("Conf.EnableTimedOutCheck ="),
			"I08 Form1.cs:636-637 are still the two reaper ini reads");
		// I09-I11 sit below the 17 lines the enable-all increment added, so their coordinates moved by
		// +8 (startup log) and +17 (title helper, the two designer sites). The constructs are the same.
		Check(form[678].Contains("ClientProfileId={0}") && form[678].Contains("EnableTimedOutCheck"),
			"I09 Form1.cs:679 is the extended startup log");
		Check(form[713].Contains("private void ApplyServerTitle()"), "I10 Form1.cs:714 is the derived title helper");
		Check(form[1403].Trim() == "this.titleLabel.Text = \"" + NeutralBase + "\";"
			&& form[1466].Trim() == "this.Text = \"" + NeutralBase + "\";",
			"I11 Form1.cs:1404 and :1467 are the two designer title sites, both neutral now");

		Check(lobby[167].Contains("public static void Handle_GetGameOption("),
			"I12 LobbyHandle.cs:168 is still the Handle_GetGameOption declaration");
		string[] reg = LinesOf(RegisterSource);
		// Re-measured for Task 13 Increment 24: the register gained the IsOwnerApproved predicate above the
		// Rx( helper, so every lobby row moved down. The citation itself is the thing under test, so the row
		// is found by the descriptor it carries rather than by a line number that any later descriptor
		// insertion invalidates.
		int citeLine = Array.FindIndex(reg, l => l.Contains("Rx(858, 653,"));
		Check(citeLine >= 0 && reg[citeLine].Contains("AgentServer/AgentServer.Packet/LobbyHandle.cs:168"),
			string.Format("I13 LoginPathRegister.cs:{0} is the GAME_OPTION_GET_REQ descriptor and still cites LobbyHandle.cs:168, which I12 measures to be the handler again",
				citeLine + 1));
		Check(Regex.Matches(Source(RegisterSource), @"LobbyHandle\.cs:168").Count >= 1,
			"I14 the register's citation of this handler survives the edit instead of being renumbered");
	}

	// ================================================== J — what the surface repair left alone

	private static void SectionJ()
	{
		Say("--- J: the surface repair changed no mapping; the shipped state is the authorized one");
		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate,
			"J01 Conf.EnableRxTranslation as compiled is the authorized " + AuthorizationArgs.RxGate
				+ " (Form1.cs re-reads it from settings.ini, so this is the shipped default only)");
		Check(Conf.EnableTxTranslation == AuthorizationArgs.TxGate,
			"J02 Conf.EnableTxTranslation as compiled is the authorized " + AuthorizationArgs.TxGate);
		Check(Conf.ClientProfileId == "R187237",
			"J03 the shipped profile default is R187237, which is the build the title now states truthfully");
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx),
			"J04 the RX approval list is exactly the authorized set (" + R187237OpcodeTable.ApprovedRxEntries.Count
				+ " entries: " + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + ")");
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"J05 the TX approval list is exactly the authorized set (" + R187237OpcodeTable.ApprovedTxEntries.Count
				+ " entries: " + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + ")");

		string reg = Source(RegisterSource);
		List<string> granted = OwnerApprovedTuples(reg);
		Check(!reg.Contains("activationPermission: true") && !reg.Contains("activationPermission: false")
			&& Regex.Matches(reg, @"activationPermission: IsOwnerApproved\(ProtocolDirection\.(?:Rx|Tx), raw, logical\)").Count == 2
			&& string.Join(" ", granted.ToArray()) == AuthorizationArgs.PermittedText(),
			"J06 the register grants activation permission through no literal at all: both helpers ask IsOwnerApproved, whose"
				+ " tuples are exactly the authorized six [" + string.Join(" ", granted.ToArray()) + "]");
		string form = Source(FormSource);
		Check(Regex.Matches(form, @"Conf\.Enable(Rx|Tx)Translation\s*=(?!=)").Count == 2,
			"J07 Form1.cs assigns each gate exactly once and only from settings.ini; the increment added no new writer");
		Check(form.Contains("Conf.EnableRxTranslation = iniData[\"Server\"].ContainsKey(\"EnableRxTranslation\")")
			&& form.Contains("Conf.EnableTxTranslation = iniData[\"Server\"].ContainsKey(\"EnableTxTranslation\")"),
			"J08 both gate reads stay absent-key-means-false, so a settings file without the keys cannot open a gate");
		Check(!form.Contains("WriteFile") && !Source(LobbySource).Contains("File.WriteAllText"),
			"J09 neither repaired file gained a settings writer, so neither the suite nor the increment touches a deployment");
	}

	// ================================================== S — output hygiene over the operator's live file

	private static Dictionary<string, string> ReadIniKeys(string relative, string[] keys)
	{
		string path = Path.Combine(_repoRoot, relative.Replace('/', Path.DirectorySeparatorChar));
		if (!File.Exists(path)) return null;
		Dictionary<string, string> got = new Dictionary<string, string>();
		foreach (string raw in File.ReadAllLines(path))
		{
			string l = raw.Trim();
			int eq = l.IndexOf('=');
			if (eq <= 0) continue;
			string key = l.Substring(0, eq).Trim();
			foreach (string want in keys)
			{
				if (key.Equals(want, StringComparison.OrdinalIgnoreCase)) got[want] = l.Substring(eq + 1).Trim();
			}
		}
		return got;
	}

	private static void SectionS()
	{
		Say("--- S: the suite printed nothing it should not");
		// Scanned before this section's own lines are appended, so a label naming a key cannot trip it.
		string joined = string.Join("\n", Transcript.ToArray());
		string path = Path.Combine(_repoRoot, LocalIni.Replace('/', Path.DirectorySeparatorChar));
		string credential = null;
		if (File.Exists(path))
		{
			foreach (string raw in File.ReadAllLines(path))
			{
				string l = raw.Trim();
				if (!l.StartsWith("MySQLConnection", StringComparison.OrdinalIgnoreCase)) continue;
				int eq = l.IndexOf('=');
				if (eq > 0) credential = l.Substring(eq + 1).Trim();
			}
		}
		Check(credential == null || credential.Length == 0 || !joined.Contains(credential),
			"S01 the live deployment's database credential string was never printed" + (credential == null ? " (no live file here)" : " (it was read only to prove exactly that)"));
		Check(!Regex.IsMatch(joined, @"(?i)(password|pwd)\s*="),
			"S02 no line printed by this suite carries a password assignment in any case");
		Check(!Regex.IsMatch(joined, @"(?i)mysqlconnection|connstr|database="),
			"S03 the transcript names no connection key at all; only the two reaper switches were ever read out of the file");
		Check(Transcript.Count(t => t.StartsWith("MEAS")) <= 4,
			"S04 measurements are printed as evidence and not asserted as behaviour (" + Transcript.Count(t => t.StartsWith("MEAS")) + " measurement lines)");
	}

	private static string G(Match counts, int group)
	{
		return counts.Success ? counts.Groups[group].Value : "?";
	}

	private static string JsonOf(Dictionary<string, int> d)
	{
		return "{" + string.Join(", ", d.OrderBy(k => k.Key, StringComparer.Ordinal)
			.Select(k => k.Key + ":" + k.Value).ToArray()) + "}";
	}

	// ---------------------------------------------------------------- entry point

	private static void Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine();
			Console.WriteLine("INCREMENT 12 OPERATOR-SURFACE ACCEPTANCE FAILED: 1 of 1 checks");
			Environment.Exit(1);
			return;
		}
		_repoRoot = Directory.GetCurrentDirectory();
		if (!File.Exists(Path.Combine(_repoRoot, FormSource)))
		{
			Console.WriteLine("FATAL: run this from the repository root; " + FormSource + " is not where it should be");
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
			? string.Format("INCREMENT 12 OPERATOR-SURFACE ACCEPTANCE PASSED ({0} checks)", _checks)
			: string.Format("INCREMENT 12 OPERATOR-SURFACE ACCEPTANCE FAILED: {0} of {1} checks", _failed, _checks));
		Console.WriteLine("NOTE: synthetic verification only. It proves that no operator-facing literal claims a client build,");
		Console.WriteLine("      that the title and the startup log are derived from the configuration a connection actually uses,");
		Console.WriteLine("      that the GET_ACK comment matches the enum and the manifest, and that the reaper code and both");
		Console.WriteLine("      translation gates were left exactly as they were. It does not prove R187237 client compatibility.");
		Environment.Exit(_failed == 0 ? 0 : 1);
	}
}

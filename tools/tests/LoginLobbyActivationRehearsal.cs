// Task 13 Increment 21 — Login -> Lobby activation rehearsal against the shipped capture and the
// real gated resolvers.
//
// Why this suite exists. The playable-first brief names one milestone: the R187237 client connects,
// completes login and reaches the Lobby. The evidence already in the tree says exactly where that
// stopped while the gates were closed: reports/Task12/evidence/capture_records.tsv carries the
// client's own frames, and in every window captured by a server that recorded no mapping decision the
// client logs itself out ~10 s after sending GAME_OPTION_GET_REQ on wire 858.
// Everything before it — 15 LOGIN_AUTH_REQ, 17 ECC_SESSIONKEY_EXCHANGE_REQ, 1 LOGIN_REQ, 8
// NOTIFY_MY_UDP_REQ, 10 I_AM_COMPLETE_FULL_CONNECTION — is identity (raw == logical) and is answered
// today. The requests that are NOT identity are not enum members of this server at all, so
// switch ((Opcodes)num) cannot reach a handler for them while the gates stay closed.
//
// Since the authorized activation the artifact holds several eras of capture, and the suite decides
// which window belongs to which from the capture rather than from a date written here. mapping_applied
// is the server's own recorded decision and is never recomputed, so it has three meaningful readings:
// a window holding a true row moved a wire; a window holding only false rows is a boot whose gates were
// closed; a window holding no decision at all is the era before the column existed, and that is where
// the login stall was captured. Section A asserts the give-up shape over the era windows, asserts over
// the resolving ones that 858 is now answered, and reports the third population as a number so a future
// dormant boot shows up as data rather than as a check that has gone red for the wrong reason.
//
// Section A's authority question is the same one the shipped tree answers, widened to what the tree
// now contains: a resolved frame is legitimate when its pair is on the owner's activation list or in the
// broad test mapping table the deployed ini selects. Both come out of the code, never out of this file.
// A frame neither can produce is only accepted when the shipped table today declares that wire identity
// for the very name the frame recorded, which is the signature of a mapping this tree has already
// corrected away — counted and named, never waived by a rule that would also waive a real leak. A second
// shape needs the same treatment: a manifest pair the walk kept until a recorded demand took the number it
// collides with, which an older boot therefore still moved. It is accepted only while the frame's two
// numbers are that name's manifest row and a shipped demand owns the number today, and it is named in
// A02c3 as the disclosed cost of that demand.
//
// That is the boundary this suite draws, in Executable form rather than in prose:
//   * it reads the client's real request set out of the committed capture artifact instead of a list
//     remembered in a report, so a new capture changes the rehearsal input;
//   * it classifies each observed number against the shipped Opcodes enum and the shipped dispatcher
//     text (identity-cased / member-not-cased / not-a-member);
//   * it builds the boot-safe critical-path RX and TX sets out of LoginPathRegister's own
//     descriptors — every pair it hands a resolver is a row someone cited, never a pair invented here;
//   * it proves, by constructing the real OpcodeRxResolver / OpcodeTxResolver, that the critical-path
//     set does NOT trip either chain guard, and that adding the Divination TX row to the same proposal
//     DOES — which is the constraint the operator's activation decision has to respect;
//   * and it re-proves the authorization boundary rather than a remembered state: the shipped lists hold
//     exactly the pairs the owner approved, both gates are the authorized way round, the production
//     profile moves only numbers it is authorized to move, and every other observed wire still reaches
//     the switch unchanged. The expected sets arrive as flags from tools/approved_activation_set.js, so
//     this file states no activation number of its own.
//
// Offline only. No client, no server, no socket, no login attempt, no packet placed on a wire, no
// database, no new capture, no gate opened, no approval entry added, no activation permission
// granted. The two resolvers this suite translates through are locals inside single assertions —
// they are never stored on a profile and nothing in AgentServer references them.
//
// A resolved logical value reaching a `case` label proves a handler is dispatched. It does NOT prove
// the response body is what R187237 parses: that evidence is still owed (section F measures which
// rows are owed it), and no check here claims otherwise.
//
// Compile and run with tools/run_increment21_acceptance.sh; exit 0 means all checks passed.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;

internal static class LoginLobbyActivationRehearsal
{
	private static int _failed;
	private static int _checks;
	private static string _repoRoot;

	private const string CaptureSource = "reports/Task12/evidence/capture_records.tsv";
	private const string ConnSource = "AgentServer/AgentServer.Network.Connection/ClientConnection.cs";
	private const string TableSource = "AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs";
	private static readonly Regex CaseLabel = new Regex(@"\bcase\s+Opcodes\.([A-Za-z_][A-Za-z0-9_]*)\s*:");

	// One client frame lifted out of the committed capture artifact.
	private sealed class Frame
	{
		public int Row;          // position in capture_records.tsv, which is the artifact's own chronology
		public int SourceLine;   // line inside the file the frame was read out of
		public string SourceFile = string.Empty;
		public string Group = string.Empty;   // source file minus its .pre-current-schema suffix
		public string Window = string.Empty;  // raw source file + date + connection: one boot, one gate state
		public bool Resolved;                 // this frame's window contains a row the server recorded as mapping_applied=true
		public bool Era;                      // this frame's window recorded no mapping decision on any row
		public string Direction = string.Empty;
		public string Time = string.Empty;
		public string MappingApplied = string.Empty;
		public string RawName = string.Empty;
		public string LogicalName = string.Empty;
		public int Logical;                   // -1 when the artifact does not name one
		public ushort Wire;
	}

	private static List<Frame> _frames = new List<Frame>();
	private static List<Frame> _dump = new List<Frame>();
	private static List<Frame> _dumpClosed = new List<Frame>();
	private static List<Frame> _dumpResolved = new List<Frame>();
	private static List<ushort> _observedRx = new List<ushort>();
	private static List<ushort> _closedRx = new List<ushort>();
	private static List<ushort> _resolvedOnlyRx = new List<ushort>();
	private static List<ushort> _recordedButIdleRx = new List<ushort>();

	// ---------------------------------------------------------------- harness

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

	private static KeyValuePair<ushort, ushort> P(ProtocolMappingDescriptor d, ProtocolDirection direction)
	{
		// The resolvers take (input, output): RX is raw -> logical, TX is logical -> raw.
		return direction == ProtocolDirection.Rx
			? new KeyValuePair<ushort, ushort>(d.RawWire, d.Logical)
			: new KeyValuePair<ushort, ushort>(d.Logical, d.RawWire);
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
		for (int i = from < 0 ? 0 : from; i < lines.Length; i++)
		{
			if (lines[i].Contains(needle)) return i;
		}
		return -1;
	}

	private static bool IsEnumMember(ushort value)
	{
		return NamesOf(value).Count > 0;
	}

	/// <summary>
	/// Every enum name declared with this value. Opcodes has aliases, so a single "the" name would
	/// make the dispatcher-label lookup depend on which alias happens to be declared first.
	/// </summary>
	private static List<string> NamesOf(ushort value)
	{
		List<string> names;
		return _namesByValue.TryGetValue(value, out names) ? names : new List<string>();
	}

	private static Dictionary<ushort, List<string>> _namesByValue = BuildNameMap();

	private static Dictionary<ushort, List<string>> BuildNameMap()
	{
		var map = new Dictionary<ushort, List<string>>();
		foreach (string name in Enum.GetNames(typeof(Opcodes)))
		{
			int value = (int)Enum.Parse(typeof(Opcodes), name, true);
			if (value < 0 || value > 65535)
			{
				continue;
			}
			List<string> names;
			if (!map.TryGetValue((ushort)value, out names))
			{
				names = new List<string>();
				map[(ushort)value] = names;
			}
			names.Add(name);
		}
		return map;
	}

	// ============================================================ A — the capture is the authority

	private static void LoadCapture()
	{
		string[] lines = LinesOf(CaptureSource);
		Dictionary<string, int> col = new Dictionary<string, int>();
		string[] header = lines[0].Split('\t');
		for (int i = 0; i < header.Length; i++) col[header[i]] = i;
		int row = 0;
		foreach (string raw in lines.Skip(1))
		{
			row++;
			if (raw.Length == 0 || raw.StartsWith("#")) continue;
			string[] c = raw.Split('\t');
			if (c.Length <= col["wire_raw"]) continue;
			ushort wire;
			if (!ushort.TryParse(c[col["wire_raw"]], NumberStyles.Integer, CultureInfo.InvariantCulture, out wire)) continue;
			Frame f = new Frame
			{
				Row = row,
				SourceLine = ParseInt(c[col["source_line"]]),
				SourceFile = c[col["source_file"]],
				Direction = c[col["direction"]],
				Time = c[col["time"]],
				MappingApplied = c[col["mapping_applied"]],
				RawName = Cell(c, col, "raw_name"),
				LogicalName = Cell(c, col, "logical_name"),
				Logical = ParseInt(c[col["logical"]]),
				Wire = wire,
			};
			// The intake tool keeps an older-schema copy of a source beside the current one under a
			// .pre-current-schema suffix. Both are the same logical stream, so the per-frame dump order keeps
			// using the folded name — but they are NOT the same capture era, and era is exactly what the gate
			// predicate below needs, so the window key keeps the raw file name.
			f.Group = f.SourceFile.Replace(".pre-current-schema", string.Empty);
			string session = Cell(c, col, "session_id");
			if (session.Length == 0) session = Cell(c, col, "connection_id");
			if (session.Length == 0) session = "no-connection-id";
			f.Window = string.Format("{0}|{1}|{2}", f.SourceFile, c[col["date"]], session);
			_frames.Add(f);
		}
		// One window is one boot of one log file, and one boot ran under one gate state. The artifact says
		// which state in its own column: mapping_applied is written by the server that produced the row and is
		// never recomputed from the current opcode table (tools/capture_intake.js:1154), so a window holding a
		// true row is a window whose server moved at least one wire.
		//
		// The column has a third value, and it is not a gate state. Rows whose mapping_applied is `unknown`
		// come from a capture era in which the server wrote no such column at all, so the intake records that
		// it does not know rather than inventing a false. A window of only such rows therefore cannot be read
		// as "the server resolved nothing"; it is the era that predates the resolver writing its decision, and
		// that is the population the login stall was observed in. The three sets below keep those apart instead
		// of collapsing them into one negation.
		HashSet<string> resolving = new HashSet<string>(_frames.Where(x => x.MappingApplied == "true").Select(x => x.Window));
		HashSet<string> recording = new HashSet<string>(_frames
			.Where(x => x.MappingApplied == "true" || x.MappingApplied == "false").Select(x => x.Window));
		HashSet<string> allWindows = new HashSet<string>(_frames.Select(x => x.Window));
		HashSet<string> era = new HashSet<string>(allWindows.Where(w => !recording.Contains(w)));
		foreach (Frame x in _frames)
		{
			x.Resolved = resolving.Contains(x.Window);
			x.Era = era.Contains(x.Window);
		}
		_observedRx = DistinctRx(_frames);
		_closedRx = DistinctRx(_frames.Where(x => x.Era));
		_recordedButIdleRx = DistinctRx(_frames.Where(x => !x.Resolved && !x.Era));
		_resolvedOnlyRx = DistinctRx(_frames.Where(x => x.Resolved)).Where(w => !_closedRx.Contains(w)).ToList();
		// The artifact holds several source groups, each chronological inside itself but concatenated after
		// one another, so a timeline claim has to stay inside one window. protocol_dump is the per-frame
		// group: it has the request and the answer rows in the order the socket saw them.
		_dump = _frames.Where(x => x.Group.EndsWith("protocol_dump.tsv", StringComparison.Ordinal))
			.OrderBy(x => x.Row).ToList();
		_dumpClosed = _dump.Where(x => x.Era).ToList();
		_dumpResolved = _dump.Where(x => x.Resolved).ToList();
	}

	private static List<ushort> DistinctRx(IEnumerable<Frame> frames)
	{
		return frames.Where(f => f.Direction == "C->S").Select(f => f.Wire).Distinct().OrderBy(w => w).ToList();
	}

	private static int ParseInt(string text)
	{
		int value;
		return int.TryParse(text, NumberStyles.Integer, CultureInfo.InvariantCulture, out value) ? value : -1;
	}

	/// <summary>A column the artifact may not carry at all, read as the empty string.</summary>
	private static string Cell(string[] cells, Dictionary<string, int> col, string name)
	{
		int i;
		if (!col.TryGetValue(name, out i) || cells.Length <= i) return string.Empty;
		return cells[i];
	}

	private static void SectionA()
	{
		Console.WriteLine("--- A: the rehearsal follows the committed capture, not a remembered list");
		Check(_frames.Count > 0, string.Format("A01 {0} parsed to {1} frames", CaptureSource, _frames.Count));
		Check(_closedRx.Count == 15,
			string.Format("A02 the windows that recorded no mapping decision show {0} distinct C->S wire numbers (expected the 15 the login windows show): {1}",
				_closedRx.Count, string.Join(",", _closedRx.Select(w => w.ToString(CultureInfo.InvariantCulture)))));
		// The give-up sequence was observed under closed gates, and a window whose rows all say `unknown` is
		// the era that predates the server recording a decision at all. Whether a *later* window also sat with
		// the gates closed is a different question, and the artifact answers it here: a window that recorded
		// decisions but never moved a wire is a gate-closed boot captured under the current schema. Reporting
		// it rather than asserting it keeps a dormant boot a fact the suite can absorb instead of a red check.
		Measure(string.Format("A02a {0} window(s) recorded no decision (the pre-decision era), {1} recorded at least one mapping, and {2} C->S number(s) sit in windows that recorded decisions but moved none — a gate-closed boot captured since the column exists would appear there",
			_frames.Where(f => f.Era).Select(f => f.Window).Distinct().Count(),
			_frames.Where(f => f.Resolved).Select(f => f.Window).Distinct().Count(),
			_recordedButIdleRx.Count));
		Measure(string.Format("A02b the windows that record mappings add {0} further C->S numbers, which a new capture is allowed to do: {1}",
			_resolvedOnlyRx.Count, string.Join(",", _resolvedOnlyRx.Select(w => string.Format("{0}({1})", w, NameOfMember(w))))));
		// The safety direction, and the only one this artifact can carry: every frame the capture itself records
		// as resolved is a pair that server was authorized to apply. Two authority sets exist in the shipped
		// tree and both are re-derived on every run — the owner's activation list, which arrives as flags from
		// tools/approved_activation_set.js, and the broad test mapping table, which is a projection of the
		// manifest and goes on the wire only while the deployed ini selects it. The reverse question — does the
		// capture show every approved pair moving — is A02d, and a capture taken before an authorization cannot
		// answer it.
		bool broadSelected = BroadTableSelected();
		HashSet<string> broadRx = new HashSet<string>(BroadTestMappingSet.RxEntries.Select(e => e.Key + "->" + e.Value));
		HashSet<string> broadTx = new HashSet<string>(BroadTestMappingSet.TxEntries.Select(e => e.Key + "->" + e.Value));
		List<string> movedUnapproved = new List<string>();
		List<string> supersededRows = new List<string>();
		List<string> displacedRows = new List<string>();
		int onApproval = 0;
		int onBroad = 0;
		foreach (Frame f in _frames.Where(x => x.MappingApplied == "true" && x.Logical >= 0))
		{
			bool rx = f.Direction == "C->S";
			ushort input = rx ? f.Wire : (ushort)f.Logical;
			ushort output = rx ? (ushort)f.Logical : f.Wire;
			if (AuthorizationArgs.Contains(rx ? AuthorizationArgs.ApprovedRx : AuthorizationArgs.ApprovedTx, input, output))
			{
				onApproval++;
				continue;
			}
			if (broadSelected && (rx ? broadRx : broadTx).Contains(input + "->" + output))
			{
				onBroad++;
				continue;
			}
			// No live authority produces this pair, so the only reading left is that the server which wrote the
			// row had a different shipped table under it. That is testable rather than assumed: the name the
			// artifact recorded for the target has to resolve today to the wire the client actually sent, and
			// the manifest row for that name has to be identity today. Then the number the frame moved to is a
			// value the tree has already corrected away, and the frame is the footprint of that correction —
			// named in A02c2, never waived by a rule that would also waive a real leak.
			int namedValue = ValueOfName(f.LogicalName);
			if (namedValue >= 0 && namedValue == f.Wire
				&& R187237OpcodeTable.All.Any(e => e.Name == f.LogicalName && e.Identity && e.RawWire == f.Wire))
			{
				string row = f.Direction + " " + f.Wire + "->" + f.Logical + " (" + f.LogicalName + ")";
				if (!supersededRows.Contains(row)) supersededRows.Add(row);
				continue;
			}
			// A second historical shape exists, and Task 14.8's BUG-1 trace is the reason it is written down: the
			// walk kept a manifest pair, and a later recorded demand took the number that pair collides with, so
			// the shipped table no longer keeps it while an older boot still moved it. The waiver is as narrow as
			// A02c2's and is measured rather than asserted: the frame's two numbers must be the manifest row of
			// the very name the register recorded, the number the frame moved to must be a key one of the shipped
			// demands owns today, and the row is named in A02c3 instead of being counted as approved. A pair that
			// is nobody's manifest row, or whose number no demand owns, still falls through to movedUnapproved.
			ushort colliding = output;
			IReadOnlyList<KeyValuePair<ushort, ushort>> demands = rx
				? BroadTestMappingSet.DemandedRxPairs : BroadTestMappingSet.DemandedTxPairs;
			bool displacedByDemand = R187237OpcodeTable.All.Any(e => e.Name == f.LogicalName
				&& e.RawWire == (rx ? input : output) && (ushort)e.Logical == (rx ? output : input))
				&& demands.Any(d => d.Key == colliding && (rx ? broadRx : broadTx).Contains(d.Key + "->" + d.Value));
			if (broadSelected && displacedByDemand)
			{
				string row = f.Direction + " " + f.Wire + "->" + f.Logical + " (" + f.LogicalName + ", number "
					+ colliding + " now owned by demand " + colliding + "->"
					+ demands.First(d => d.Key == colliding).Value + ")";
				if (!displacedRows.Contains(row)) displacedRows.Add(row);
				continue;
			}
			movedUnapproved.Add(f.Window + ": " + f.Direction + " " + f.Wire + "->" + f.Logical);
		}
		Check(movedUnapproved.Count == 0,
			string.Format("A02c all {0} frames the capture records as mapping_applied=true are pairs a shipped authority produces (activation list, plus the broad table which bin/settings.ini has EnableBroadSystemMappings={1}) or one of the two named historical classes A02c2/A02c3 reports; no wire in the artifact moved on any other authority: {2}",
				_frames.Count(f => f.MappingApplied == "true"), broadSelected ? "true" : "false",
				movedUnapproved.Count == 0 ? "none unapproved" : string.Join(" | ", movedUnapproved.Distinct().Take(12).ToArray())));
		Measure(string.Format("A02c1 of those frames {0} are on the owner's activation list and {1} on the ini-selected broad table",
			onApproval, onBroad));
		Measure(string.Format("A02c2 {0} distinct frame shape(s) show a number moved to a value the shipped table has since corrected to identity — the capture is the recorded footprint of that correction: {1}",
			supersededRows.Count, supersededRows.Count == 0 ? "(none)" : string.Join(" | ", supersededRows.Take(8).ToArray())));
		Measure(string.Format("A02c3 {0} distinct frame shape(s) are a manifest pair a later shipped demand took the number of, so the current table no longer reproduces what an older boot moved — this is the disclosed cost of that demand, named rather than waived: {1}",
			displacedRows.Count, displacedRows.Count == 0 ? "(none)" : string.Join(" | ", displacedRows.Take(8).ToArray())));
		List<string> authorizedNeverMoved = AuthorizationArgs.ApprovedRx
			.Where(p => _observedRx.Contains(p.Key) && !_frames.Any(f => f.Direction == "C->S" && f.MappingApplied == "true" && f.Wire == p.Key))
			.Select(p => "rx " + p.Key + "->" + p.Value).ToList();
		Measure(string.Format("A02d authorized RX numbers present in the capture that no captured frame shows moving: {0} — the capture predates that authorization rather than refuting it",
			authorizedNeverMoved.Count == 0 ? "(none)" : string.Join(" ", authorizedNeverMoved.ToArray())));
		Check(_observedRx.All(w => w < 8192),
			"A03 every observed client number is below the dispatcher's `wire >= 8192` reject ceiling, so no frame is lost to it");
		foreach (ushort w in new ushort[] { 15, 17, 1, 8, 10 })
		{
			Check(_observedRx.Contains(w), string.Format("A04 wire {0} ({1}) is in the captured sequence — login itself is exercised",
				w, NameOfMember(w)));
		}
		Frame stall = _dumpClosed.FirstOrDefault(f => f.Direction == "C->S" && f.Wire == 858);
		Check(stall != null, "A05 the frame-level capture contains the client's GAME_OPTION_GET_REQ on wire 858 in a window that recorded no mapping decision");
		if (stall == null) return;
		List<Frame> dumpClient = _dumpClosed.Where(f => f.Direction == "C->S" && f.Window == stall.Window).ToList();
		Frame next = dumpClient.FirstOrDefault(f => f.Row > stall.Row);
		double gap = SecondsBetween(stall.Time, next == null ? null : next.Time);
		int answered = _dumpClosed.Count(f => f.Window == stall.Window && f.Direction == "S->C" && f.Row > stall.Row && (next == null || f.Row < next.Row));
		Measure(string.Format("A06 after wire 858 the client sent nothing for {0:0.000} s and the Server sent {1} frame(s) in that window; the next client frame is wire {2}",
			gap, answered, next == null ? 0 : next.Wire));
		Check(gap >= 9.0, string.Format("A07 the wait the client pays for the missing answer is {0:0.000} s (>= 9 s), which is the 11 s logout timer running out", gap));
		Check(answered == 0, "A07b the Server sends literally nothing between the request and the client's next attempt, so this is no answer with a bad body — it is no answer");
		List<ushort> after = dumpClient.Where(f => f.Row > stall.Row).Select(f => f.Wire).Take(4).ToList();
		Check(after.Count == 4 && after[0] == 1761 && after[1] == 1004 && after[2] == 2306 && after[3] == 780,
			string.Format("A08 the client then sends LIVE_MSG(1761), GAME_OPTION_SET_REQ(1004), UDP_STATISTICS_NOTIFY(2306) and its own LOG_OUT_REQ(780) — it logs itself out: {0}",
				string.Join(",", after.Select(w => w.ToString(CultureInfo.InvariantCulture)))));
		// One bad session is an anecdote, and the fix for that is not a remembered floor but a denominator the
		// artifact supplies: every login the pre-decision era captured has to show the shape, because in that
		// era the client reached GAME_OPTION_GET_REQ on every one of them. Counting the logins from the same
		// windows makes the claim "all of them", which a new capture can only weaken by producing a login that
		// did not stall — and that would be a finding, not a pass.
		List<string> outliers = new List<string>();
		int occurrences = 0;
		int eraLogins = 0;
		double minGap = double.MaxValue;
		ushort loginReq = (ushort)Opcodes.eServer_LOGIN_REQ;
		foreach (IGrouping<string, Frame> group in _frames.Where(f => f.Era).GroupBy(f => f.Window))
		{
			List<Frame> client = group.Where(f => f.Direction == "C->S").OrderBy(f => f.Row).ToList();
			eraLogins += client.Count(x => x.Wire == loginReq);
			foreach (Frame f in client.Where(x => x.Wire == 858))
			{
				occurrences++;
				Frame n = client.FirstOrDefault(x => x.Row > f.Row);
				if (n == null) { outliers.Add(group.Key + ": 858 with no following client frame"); continue; }
				double g = SecondsBetween(f.Time, n.Time);
				int sent = group.Count(x => x.Direction == "S->C" && x.Row > f.Row && x.Row < n.Row);
				if (sent != 0) outliers.Add(group.Key + ": " + sent + " server frame(s) after 858");
				if (n.Wire != 1761 && n.Wire != 1004) outliers.Add(group.Key + ": next client wire is " + n.Wire);
				if (g < 4.0) outliers.Add(group.Key + ": gap " + g.ToString("0.000", CultureInfo.InvariantCulture) + " s");
				if (g < minGap) minGap = g;
			}
		}
		Measure(string.Format("A09 {0} captured 858 requests across {1} windows that recorded no mapping decision; shortest silence afterwards {2:0.000} s",
			occurrences, _frames.Where(f => f.Era).Select(f => f.Window).Distinct().Count(), minGap == double.MaxValue ? 0 : minGap));
		Check(occurrences > 0 && occurrences == eraLogins && outliers.Count == 0,
			string.Format("A10 in every one of the {0} GAME_OPTION_GET_REQs captured by a server that recorded no decision — one per the {1} logins in those windows — the Server answered none and the client fell back to the same give-up sequence: {2}",
				occurrences, eraLogins, outliers.Count == 0 ? "no outliers" : string.Join(" | ", outliers.ToArray())));
		// The other half of the same instrument: in the windows that do record mappings, 858 is answered, and
		// the answer is the authorized TX pair for logical 815 rather than the silence A10 measures.
		ushort optionsAck = LoginPathRegister.All.First(d => d.Direction == ProtocolDirection.Tx && d.Logical == 815).RawWire;
		List<string> unanswered = new List<string>();
		int armedOccurrences = 0;
		double maxArmedGap = 0;
		foreach (IGrouping<string, Frame> group in _frames.Where(f => f.Resolved).GroupBy(f => f.Window))
		{
			List<Frame> client = group.Where(f => f.Direction == "C->S").OrderBy(f => f.Row).ToList();
			foreach (Frame f in client.Where(x => x.Wire == 858))
			{
				armedOccurrences++;
				Frame n = client.FirstOrDefault(x => x.Row > f.Row);
				List<Frame> sent = group.Where(x => x.Direction == "S->C" && x.Row > f.Row && (n == null || x.Row < n.Row)).ToList();
				if (!sent.Any(x => x.Wire == optionsAck))
				{
					unanswered.Add(group.Key + ": no wire " + optionsAck + " answer (server sent " + sent.Count + ")");
					continue;
				}
				if (n != null && n.Wire == 1004) unanswered.Add(group.Key + ": answered, then the give-up GAME_OPTION_SET_REQ follows");
				double g = SecondsBetween(f.Time, sent.First(x => x.Wire == optionsAck).Time);
				if (g > maxArmedGap) maxArmedGap = g;
			}
		}
		Measure(string.Format("A11 {0} captured 858 requests in {1} windows that record mappings; longest wait for the answer {2:0.000} s",
			armedOccurrences, _frames.Where(f => f.Resolved).Select(f => f.Window).Distinct().Count(), maxArmedGap));
		Check(armedOccurrences >= 3 && unanswered.Count == 0,
			string.Format("A12 every one of the {0} GAME_OPTION_GET_REQs captured under a resolving server is answered on wire {1}, the authorized TX pair for logical 815, and the client does not fall back to the give-up sequence: {2}",
				armedOccurrences, optionsAck, unanswered.Count == 0 ? "no outliers" : string.Join(" | ", unanswered.ToArray())));
	}

	/// <summary>
	/// Whether the deployed server was configured to resolve through the broad test mapping table. The
	/// switch is a configuration decision, not an authorization, and the shipped default is off, so a
	/// missing key reads as off and an A02c frame the broad table explains must be a frame the ini really
	/// did select that table for.
	/// </summary>
	private static bool BroadTableSelected()
	{
		string[] ini;
		try
		{
			ini = LinesOf("bin/settings.ini");
		}
		catch (IOException)
		{
			return false;
		}
		foreach (string raw in ini)
		{
			string line = raw.Trim();
			if (!line.StartsWith("EnableBroadSystemMappings", StringComparison.OrdinalIgnoreCase)) continue;
			int equals = line.IndexOf('=');
			if (equals < 0) return false;
			bool value;
			return bool.TryParse(line.Substring(equals + 1).Trim(), out value) && value;
		}
		return false;
	}

	private static double SecondsBetween(string from, string to)	{
		DateTime a, b;
		if (from == null || to == null) return -1;
		if (!DateTime.TryParseExact(from, "HH:mm:ss.fff", CultureInfo.InvariantCulture, DateTimeStyles.None, out a)) return -1;
		if (!DateTime.TryParseExact(to, "HH:mm:ss.fff", CultureInfo.InvariantCulture, DateTimeStyles.None, out b)) return -1;
		double seconds = (b - a).TotalSeconds;
		return seconds < 0 ? seconds + 86400 : seconds;
	}

	private static string NameOfMember(ushort value)
	{
		List<string> names = NamesOf(value);
		return names.Count == 0 ? "no Opcodes member" : names[0];
	}

	// The number a member name resolves to in the shipped enum, or -1 when the shipped enum has no such member.
	private static int ValueOfName(string name)
	{
		if (string.IsNullOrEmpty(name)) return -1;
		foreach (string n in Enum.GetNames(typeof(Opcodes)))
		{
			if (string.Equals(n, name, StringComparison.OrdinalIgnoreCase))
			{
				int value = (int)Enum.Parse(typeof(Opcodes), n, true);
				return value < 0 || value > 65535 ? -1 : value;
			}
		}
		return -1;
	}

	// ============================================================ B — what the shipped runtime does today

	private static void SectionB()
	{
		Console.WriteLine("--- B: each observed request against the shipped dispatcher with the gates as they are");
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			string.Format("B01 the shipped approval lists are exactly the authorized sets: rx [{0}] where authorized is [{1}]; tx [{2}] where authorized is [{3}]",
				AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries), AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx),
				AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries), AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx)));
		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate && Conf.EnableTxTranslation == AuthorizationArgs.TxGate,
			string.Format("B02 Conf.EnableRxTranslation={0} and Conf.EnableTxTranslation={1} as shipped, which is the authorized way round",
				Conf.EnableRxTranslation, Conf.EnableTxTranslation));
		OpcodeRxResolver shipped = OpcodeRxResolver.FromManifest(Conf.EnableRxTranslation);
		List<ushort> moved = _observedRx.Where(w => shipped.Resolve(w) != w).ToList();
		List<string> unapproved = moved
			.Where(w => !AuthorizationArgs.Contains(AuthorizationArgs.ApprovedRx, w, shipped.Resolve(w)))
			.Select(w => w + "->" + shipped.Resolve(w)).ToList();
		List<string> stillStuck = AuthorizationArgs.ApprovedRx
			.Where(p => _observedRx.Contains(p.Key) && !moved.Contains(p.Key))
			.Select(p => p.Key + "->" + p.Value).ToList();
		Check(unapproved.Count == 0 && stillStuck.Count == 0,
			string.Format("B03 the production profile moves {0} of the {1} observed client numbers and every move is an authorized pair (moved [{2}]); {3}; {4}",
				moved.Count, _observedRx.Count,
				string.Join(" ", moved.Select(w => w + "->" + shipped.Resolve(w)).ToArray()),
				unapproved.Count == 0 ? "nothing it moves is unapproved" : "UNAPPROVED MOVES " + string.Join(" ", unapproved.ToArray()),
				stillStuck.Count == 0 ? "every authorized number in the capture does move" : "AUTHORIZED BUT NOT MOVED " + string.Join(" ", stillStuck.ToArray())));
		string[] lines = LinesOf(ConnSource);
		HashSet<string> cased = new HashSet<string>(Regex.Matches(Source(ConnSource), CaseLabel.ToString())
			.Cast<Match>().Select(m => m.Groups[1].Value));
		Check(cased.Count == 283, string.Format("B04 the outer dispatcher carries {0} `case Opcodes.` labels as the certified census records", cased.Count));
		Func<ushort, bool> isCased = w => NamesOf(w).Any(n => cased.Contains(n));
		List<ushort> identityCased = _observedRx.Where(w => isCased(w) && !IsReshuffled(w)).ToList();
		List<ushort> reshuffledCased = _observedRx.Where(w => isCased(w) && IsReshuffled(w)).ToList();
		List<ushort> memberNotCased = _observedRx.Where(w => IsEnumMember(w) && !isCased(w)).ToList();
		List<ushort> notMember = _observedRx.Where(w => !IsEnumMember(w)).ToList();
		Measure(string.Format("B05 classification of the {0} observed numbers: {1} identity-cased (answered today), {2} reshuffled-and-cased (misdispatch), {3} member-not-cased, {4} not an enum member at all",
			_observedRx.Count, identityCased.Count, reshuffledCased.Count, memberNotCased.Count, notMember.Count));
		Measure("B06   identity-cased : " + Join(identityCased));
		Measure("B07   misdispatched  : " + Join(reshuffledCased));
		Measure("B08   not-cased      : " + Join(memberNotCased));
		Measure("B09   not a member   : " + Join(notMember));
		Check(identityCased.Contains((ushort)Opcodes.eServer_LOGIN_REQ) && identityCased.Contains((ushort)Opcodes.eServer_LOGIN_AUTH_REQ)
			&& identityCased.Contains((ushort)Opcodes.eServer_ECC_SESSIONKEY_EXCHANGE_REQ)
			&& identityCased.Contains((ushort)Opcodes.eServer_NOTIFY_MY_UDP_REQ)
			&& identityCased.Contains((ushort)Opcodes.eServer_I_AM_COMPLETE_FULL_CONNECTION),
			"B10 connection, authentication and login complete on identity numbers, so the milestone is not blocked by login itself");
		Check(!isCased(858) && !isCased(1800) && !isCased(1004),
			"B11 858 / 1800 / 1004 are not dispatcher labels at all, so only the resolve step can carry them to a handler — which is why 1004, the one pair the owner left out, still reaches nothing");
	}

	private static string Join(List<ushort> values)
	{
		return string.Join(", ", values.Select(w => string.Format(CultureInfo.InvariantCulture, "{0}({1})", w, NameOfMember(w))));
	}

	/// <summary>
	/// The descriptors holding activation permission, spelled the way the authorization module spells them
	/// ("Rx:217:716"), so one comparison covers direction, raw and logical at once.
	/// </summary>
	private static string PermittedText(IEnumerable<ProtocolMappingDescriptor> descriptors)
	{
		List<string> items = descriptors.Where(d => d.ActivationPermission)
			.Select(d => (d.Direction == ProtocolDirection.Rx ? "Rx:" : "Tx:") + d.RawWire + ":" + d.Logical).ToList();
		items.Sort(StringComparer.Ordinal);
		return items.Count == 0 ? "(none)" : string.Join(" ", items.ToArray());
	}

	/// <summary>The pairs declared on one approval-list line of the table source, read as text.</summary>
	private static List<KeyValuePair<ushort, ushort>> DeclaredPairs(string[] table, string listName)
	{
		List<KeyValuePair<ushort, ushort>> into = new List<KeyValuePair<ushort, ushort>>();
		int at = LineWith(table, listName + " = ");
		if (at < 0) return into;
		foreach (Match m in Regex.Matches(table[at], @"KeyValuePair<ushort,\s*ushort>\(\s*(\d+),\s*(\d+)\s*\)"))
		{
			into.Add(new KeyValuePair<ushort, ushort>(
				ushort.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture),
				ushort.Parse(m.Groups[2].Value, CultureInfo.InvariantCulture)));
		}
		return into;
	}

	/// <summary>
	/// Line of the outer dispatcher where any name of this logical value is used as a `case` label,
	/// or -1. Searching every alias keeps the result independent of which alias is declared first.
	/// </summary>
	private static int CaseLabelLine(string[] lines, ushort logical)
	{
		foreach (string name in NamesOf(logical))
		{
			int at = LineWith(lines, "case Opcodes." + name + ":");
			if (at >= 0)
			{
				return at;
			}
		}
		return -1;
	}

	/// <summary>True when the name-matched manifest says this wire belongs to a different logical value.</summary>
	private static bool IsReshuffled(ushort wire)
	{
		R187237OpcodeTable.Entry row = R187237OpcodeTable.All.FirstOrDefault(e => e.RawWire == wire);
		return row != null && row.Logical != wire;
	}

	// ============================================================ C — the register is the only governed route

	private static void SectionC()
	{
		Console.WriteLine("--- C: every pair the rehearsal uses is a cited row of LoginPathRegister");
		List<ProtocolMappingDescriptor> rx = LoginPathRegister.All.Where(d => d.Direction == ProtocolDirection.Rx).ToList();
		// A baseline plus the authorized additions, so a pair the owner grants moves this number through the
		// flags instead of turning a green row red: the census is derived, not remembered.
		Check(rx.Count == 21 + AuthorizationArgs.AdditionsRx.Count,
			string.Format("C01 the register declares {0} Rx descriptors, the 21 the login path needed plus the {1} row(s) the authorization adds [{2}]",
				rx.Count, AuthorizationArgs.AdditionsRx.Count, AuthorizationArgs.Text(AuthorizationArgs.AdditionsRx)));
		Check(PermittedText(LoginPathRegister.All) == AuthorizationArgs.PermittedText(),
			string.Format("C02 the descriptors asking for activation permission are exactly the authorized pairs: [{0}] vs authorized [{1}]",
				PermittedText(LoginPathRegister.All), AuthorizationArgs.PermittedText()));
		List<ushort> observedWithoutDescriptor = _observedRx.Where(w => !rx.Any(d => d.RawWire == w)).ToList();
		Measure(string.Format("C03 {0} of the {1} observed client numbers have no Rx descriptor at all: {2}",
			observedWithoutDescriptor.Count, _observedRx.Count, string.Join(",", observedWithoutDescriptor.Select(w => w.ToString(CultureInfo.InvariantCulture)))));
		// The three gaps below are measured over the windows that recorded no mapping decision — that capture
		// does not change when the tree does, so its gap set stays a pin. A number a later capture is the
		// first to show is a finding for C03 to print, not a regression: the register cannot be expected to
		// hold a row for a request nobody had yet observed.
		List<ushort> closedGaps = _closedRx.Where(w => !rx.Any(d => d.RawWire == w)).ToList();
		Check(closedGaps.Count == 3 && closedGaps.Contains((ushort)111)
			&& closedGaps.Contains((ushort)363) && closedGaps.Contains((ushort)1599),
			"C04 the three gaps in the windows captured before any activation are still 111 (manifest row 111->720 exists, nobody wrote a descriptor), 363 (no CSV row) and 1599 (eServer_AUCTION_SCHEDULE, a name this server enum does not define)");
		// The hole that would matter is an approved pair with no descriptor: it could never reach the
		// resolver, so the shipped activation would not be the authorized one.
		List<string> approvedWithoutDescriptor = AuthorizationArgs.ApprovedRx
			.Where(p => !rx.Any(d => d.RawWire == p.Key && d.Logical == p.Value))
			.Select(p => p.Key + "->" + p.Value).ToList();
		Check(approvedWithoutDescriptor.Count == 0,
			string.Format("C04b every authorized RX pair has a register row of its own ({0} of {0} present){1}",
				AuthorizationArgs.ApprovedRx.Count, approvedWithoutDescriptor.Count == 0 ? "" : "; missing " + string.Join(" ", approvedWithoutDescriptor.ToArray())));
		CriticalRx = rx.Where(d => _observedRx.Contains(d.RawWire) && !d.IsIdentity && d.Evidence != EvidenceClass.Conflict).ToList();
		Check(CriticalRx.Count == 6 + AuthorizationArgs.AdditionsRx.Count,
			string.Format("C05 the boot-safe critical-path RX set is {0} descriptors, one per blocking request (the 6 the give-up sequence showed plus the {1} authorized addition(s) the live capture observes)",
				CriticalRx.Count, AuthorizationArgs.AdditionsRx.Count));
		Check(CriticalRx.All(d => IsEnumMember(d.Logical)),
			"C06 every critical-path RX target is a real member of this server's Opcodes enum");
		ProtocolMappingDescriptor options = CriticalRx.FirstOrDefault(d => d.RawWire == 858);
		Check(options != null && options.Logical == (ushort)Opcodes.eServer_GetGameOption,
			"C07 the 858 descriptor targets logical 653, which is eServer_GetGameOption — a cross-name route the name-matched manifest cannot carry");
		Check(R187237OpcodeTable.All.All(e => !(e.RawWire == 858 || e.Logical == 653)),
			"C08 the manifest really has no row for 858 or 653, so the activation decision for the lobby blocker cannot be taken from All alone");
		string[] lines = LinesOf(ConnSource);
		int label = LineWith(lines, "case Opcodes.eServer_GetGameOption:");
		Check(label >= 0 && lines.Skip(label).Take(3).Any(l => l.Contains("LobbyHandle.Handle_GetGameOption")),
			string.Format("C09 logical 653 is dispatched at ClientConnection.cs:{0} into LobbyHandle.Handle_GetGameOption", label + 1));
	}

	private static List<ProtocolMappingDescriptor> CriticalRx = new List<ProtocolMappingDescriptor>();

	// ============================================================ D — the RX half actually reaches handlers

	private static void SectionD()
	{
		Console.WriteLine("--- D: rehearsing the operator's RX decision through the production resolver");
		List<KeyValuePair<ushort, ushort>> pairs = CriticalRx.Select(d => P(d, ProtocolDirection.Rx)).ToList();
		OpcodeRxResolver armed = null;
		string throwText = null;
		try
		{
			armed = new OpcodeRxResolver(true, pairs);
		}
		catch (Exception ex)
		{
			throwText = ex.GetType().Name + ": " + ex.Message;
		}
		Check(armed != null, "D01 constructing the real RX resolver over the critical-path set does not throw — the chain guard is clear, so the server would start: " + (throwText ?? "no exception"));
		if (armed == null) return;
		Check(armed.Count == CriticalRx.Count,
			string.Format("D02 the resolver translates {0} pairs — one per critical-path descriptor, and identity pairs stay out of the map", armed.Count));
		string[] lines = LinesOf(ConnSource);
		foreach (ProtocolMappingDescriptor d in CriticalRx)
		{
			ushort resolved = armed.Resolve(d.RawWire);
			int label = CaseLabelLine(lines, d.Logical);
			Check(resolved == d.Logical && label >= 0,
				string.Format("D03 wire {0} resolves to logical {1} ({2}) and that logical is a dispatcher case at ClientConnection.cs:{3}",
					d.RawWire, d.Logical, NameOfMember(d.Logical), label + 1));
		}
		Check(CriticalRx.All(d => !pairs.Any(p => p.Key == d.Logical)),
			"D04 no resolved logical is itself an approved raw, so a single resolve cannot be re-resolved into a third value");
		OpcodeRxResolver disarmed = new OpcodeRxResolver(false, pairs);
		Check(CriticalRx.All(d => disarmed.Resolve(d.RawWire) == d.RawWire),
			"D05 the same set under EnableRxTranslation=false translates nothing — the guard is the gate, not the list");
		bool applied;
		Check(disarmed.Resolve(858, out applied) == 858 && !applied,
			"D06 with the gate closed the resolver also reports mapping_applied=false, so a capture taken now can never be read as evidence of a mapping");
	}

	// ============================================================ E — the TX half, and the one co-activation that breaks it

	private static void SectionE()
	{
		Console.WriteLine("--- E: rehearsing the TX decision the client's wait actually needs");
		List<ProtocolMappingDescriptor> tx = LoginPathRegister.All.Where(d => d.Direction == ProtocolDirection.Tx && !d.IsIdentity).ToList();
		Check(tx.Count == 3 + AuthorizationArgs.AdditionsTx.Count,
			string.Format("E01 the register carries {0} non-identity Tx descriptors: the 3 the lobby blocker named plus the {1} authorized addition(s) [{2}] — {3}",
				tx.Count, AuthorizationArgs.AdditionsTx.Count, AuthorizationArgs.Text(AuthorizationArgs.AdditionsTx),
				string.Join(", ", tx.Select(d => string.Format("{0}->{1}", d.Logical, d.RawWire)))));
		// The replies the captured client is waiting for are the ACKs of the requests it sent itself.
		List<ProtocolMappingDescriptor> wanted = tx.Where(d => CriticalRx.Any(r => SameFamily(r.PacketName, d.PacketName))).ToList();
		Check(wanted.Count == 2 + AuthorizationArgs.AdditionsTx.Count
			&& wanted.Any(d => d.Logical == 815) && wanted.Any(d => d.Logical == 1555),
			string.Format("E02 {0} of them answer a request observed in the capture: {1}", wanted.Count,
				string.Join(", ", wanted.Select(d => string.Format("{0} ({1}->{2})", d.PacketName, d.Logical, d.RawWire)))));
		OpcodeTxResolver armed = null;
		try
		{
			armed = new OpcodeTxResolver(true, wanted.Select(d => P(d, ProtocolDirection.Tx)).ToList());
		}
		catch (Exception ex)
		{
			Console.WriteLine("FAIL E03 constructing the real TX resolver over the two needed replies threw: " + ex.Message);
			_checks++;
			_failed++;
			return;
		}
		Check(armed != null && wanted.All(d => armed.Resolve(d.Logical) == d.RawWire),
			string.Format("E03 each reply the client waits on leaves on its own wire through the real resolver: {0}",
				string.Join(", ", wanted.Select(d => string.Format("logical {0} -> wire {1}", d.Logical, d.RawWire)))));
		Check(armed.Resolve(2) == 2 && armed.Resolve(9) == 9 && armed.Resolve(16) == 16 && armed.Resolve(18) == 18,
			"E04 the login ACK family 2/9/16/18 needs no TX pair at all — identity, which is why login works today");
		List<KeyValuePair<ushort, ushort>> withDivination = wanted
			.Select(d => P(d, ProtocolDirection.Tx))
			.Concat(tx.Where(d => d.PacketName.Contains("Divination")).Select(d => P(d, ProtocolDirection.Tx)))
			.ToList();
		Check(withDivination.Count == wanted.Count + 1,
			string.Format("E05 the Divination row 71->914 is the one TX descriptor outside the {0} critical-path replies, and logical 71 is GET_AVATAR_ACK's target wire", wanted.Count));
		bool threw = false;
		string message = string.Empty;
		try
		{
			new OpcodeTxResolver(true, withDivination);
		}
		catch (ArgumentException ex)
		{
			threw = true;
			message = ex.Message;
		}
		Check(threw && message.Contains("chain"),
			"E06 approving all three TX rows together throws the chain guard at construction, so the server would not boot — the activation packet must carry the two critical-path replies WITHOUT Divination: " + message);
		OpcodeTxResolver disarmed = new OpcodeTxResolver(false, wanted.Select(d => P(d, ProtocolDirection.Tx)).ToList());
		Check(disarmed.Resolve(815) == 815 && disarmed.Resolve(1555) == 1555,
			"E07 with EnableTxTranslation=false the same two pairs emit nothing different, so rehearsal and runtime stay separate");
	}

	/// <summary>GAME_OPTION_GET_REQ and GAME_OPTION_GET_ACK are one family; GET_AVATAR_REQ and GET_AVATAR_ACK too.</summary>
	private static bool SameFamily(string requestName, string replyName)
	{
		string stem = requestName.Replace("_REQ", string.Empty).Replace("=>eServer_GetGameOption", string.Empty);
		if (requestName.Contains("GAME_OPTION_GET")) stem = "eServer_GAME_OPTION_GET";
		if (requestName.Contains("GET_AVATAR")) stem = "eServer_GET_AVATAR";
		return replyName.StartsWith(stem, StringComparison.Ordinal) && replyName.EndsWith("_ACK", StringComparison.Ordinal);
	}

	// ============================================================ F — the evidence still owed

	private static void SectionF()
	{
		Console.WriteLine("--- F: what the rehearsal cannot prove, measured rather than assumed");
		foreach (ProtocolMappingDescriptor d in CriticalRx.OrderBy(x => x.RawWire))
		{
			Measure(string.Format("F01 rx {0}->{1} {2}: evidence={3} body={4} collision={5}",
				d.RawWire, d.Logical, d.PacketName, d.Evidence, d.Body, d.Collision));
		}
		List<ProtocolMappingDescriptor> replies = LoginPathRegister.All
			.Where(d => d.Direction == ProtocolDirection.Tx && (d.Logical == 815 || d.Logical == 1555)).ToList();
		Check(replies.All(d => d.Body != BodyStatus.BodyVerified),
			"F02 neither reply the client is waiting on has a verified body, so activation alone cannot be reported as client compatibility");
		Measure("F03 the two reply bodies are the outstanding evidence: GAME_OPTION_GET_ACK is " +
			replies.First(d => d.Logical == 815).Body + " and GET_AVATAR_ACK is " + replies.First(d => d.Logical == 1555).Body);
	}

	// ============================================================ G — the shipped state after Increment 24

	private static void SectionG()
	{
		Console.WriteLine("--- G: the approval lists live in the shipped table, and hold the authorized pairs and no others");
		string[] table = LinesOf(TableSource);
		int rx = LineWith(table, "ApprovedRxEntries = ");
		int tx = LineWith(table, "ApprovedTxEntries = ");
		List<KeyValuePair<ushort, ushort>> declaredRx = DeclaredPairs(table, "ApprovedRxEntries");
		List<KeyValuePair<ushort, ushort>> declaredTx = DeclaredPairs(table, "ApprovedTxEntries");
		Check(rx >= 0 && AuthorizationArgs.SameSet(declaredRx, AuthorizationArgs.ApprovedRx),
			string.Format("G01 the durable home of the RX approval is {0}:{1}, declaring [{2}] where the authorization is [{3}]",
				TableSource, rx + 1, AuthorizationArgs.Text(declaredRx), AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx)));
		Check(tx >= 0 && AuthorizationArgs.SameSet(declaredTx, AuthorizationArgs.ApprovedTx),
			string.Format("G02 the durable home of the TX approval is {0}:{1}, declaring [{2}] where the authorization is [{3}]",
				TableSource, tx + 1, AuthorizationArgs.Text(declaredTx), AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx)));
		int entries = table.Count(l => l.Contains("new Entry("));
		int identity = table.Count(l => Regex.IsMatch(l, @"new Entry\(""[^""]+"", (\d+), \1\)"));
		Check(entries == 735 && identity == 102, string.Format("G03 the manifest the regenerate reproduces is still 735 rows / 102 identity (measured {0} / {1})", entries, identity));
		string agent = Path.Combine(_repoRoot, "AgentServer");
		List<string> production = Directory.GetFiles(agent, "*.cs", SearchOption.AllDirectories)
			.Where(f => !f.Contains(Path.DirectorySeparatorChar + "obj" + Path.DirectorySeparatorChar)
				&& !f.Contains(Path.DirectorySeparatorChar + "bin" + Path.DirectorySeparatorChar))
			.Where(f => !f.Contains(Path.DirectorySeparatorChar + "AgentServer.Structuring.Opcode" + Path.DirectorySeparatorChar))
			.Select(f => f.Substring(_repoRoot.Length + 1)).ToList();
		List<string> translators = production
			.Where(f => Regex.IsMatch(Source(f), @"new Opcode(Rx|Tx)Resolver\s*\("))
			.ToList();
		Check(translators.Count == 0,
			string.Format("G04 no file outside the opcode infrastructure constructs a resolver directly ({0} found), so the rehearsal sets cannot be reached from a connection", translators.Count));
		// An activation needs a signature the runtime cannot fake: an OperatorActivationAuthorization
		// bound by value to one exact candidate-set fingerprint. The only construction site of that
		// type in this tree is its own operator-side factory, which production never calls, so nobody
		// in the shipped server holds an authorization for anything.
		List<string> authorizers = production
			.Where(f => Regex.IsMatch(Source(f), @"new OperatorActivationAuthorization\s*\(|OperatorActivationAuthorization\.ForCandidateSet\s*\("))
			.ToList();
		Check(PermittedText(LoginPathRegister.All) == AuthorizationArgs.PermittedText() && authorizers.Count == 0,
			string.Format("G05 the descriptors holding activation permission are the authorized pairs [{0}] and {1} production file creates an operator activation authorization, so activation reaches the wire only through Conf plus the two shipped lists",
				PermittedText(LoginPathRegister.All), authorizers.Count));
	}

	// ---------------------------------------------------------------- main

	private static int Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		_repoRoot = Directory.GetCurrentDirectory();
		if (!File.Exists(Path.Combine(_repoRoot, ConnSource)))
		{
			Console.WriteLine("Run this suite from the repository root.");
			return 2;
		}
		if (!AuthorizationArgs.Present)
		{
			// Fail closed. Every "is this the authorized set" check below would otherwise compare the
			// shipped tree against empty lists, which is the pre-Increment-24 claim wearing new words.
			Console.WriteLine("FAIL " + AuthorizationArgs.AbsentReason());
			return 1;
		}
		try
		{
			LoadCapture();
			SectionA();
			SectionB();
			SectionC();
			SectionD();
			SectionE();
			SectionF();
			SectionG();
		}
		catch (Exception ex)
		{
			// A suite that dies is never a suite that passed.
			Console.WriteLine("FAIL -- the suite threw before finishing: " + ex.GetType().Name + ": " + ex.Message);
			_failed++;
			_checks++;
		}
		Console.WriteLine();
		Console.WriteLine(_failed == 0
			? string.Format("INCREMENT 21 LOGIN-TO-LOBBY ACTIVATION REHEARSAL PASSED ({0} checks)", _checks)
			: string.Format("INCREMENT 21 LOGIN-TO-LOBBY ACTIVATION REHEARSAL FAILED: {0} of {1} checks", _failed, _checks));
		Console.WriteLine("NOTE: this proves which client numbers the shipped dispatcher can and cannot reach, and that the critical-path");
		Console.WriteLine("      activation set is boot-safe in the real resolvers. It does not prove R187237 reaches the Lobby: the");
		Console.WriteLine("      authorized set is live, but the two reply bodies the client waits on are still unverified, which only a");
		Console.WriteLine("      live session can settle.");
		Environment.Exit(_failed == 0 ? 0 : 1);
		return 0;
	}
}

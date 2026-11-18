// Task 14.3/14.4 — lobby-side systems acceptance: item attributes, daily check-in, and the farm refusal.
//
// Task 14 §2 lists five owner-tested bugs. Two of the ones this suite judges were reported against systems
// the owner reached from the lobby (the wardrobe's per-item attributes and the daily check-in panel), and the
// third — the farm / public park — is here as a measured NO rather than as silence, because Task 14 §1 says
// not to force the client into a place or return a fake success, and the pair that would have done it is
// chain-illegal. The three share one root cause and one repair mechanism:
//
//   * Item attributes. bin/Logs/Agent/opcodes_seen.tsv holds C->S raw 1967, named
//     eServer_GET_USER_ITEM_ATTR_REQ by the R187237 CSV, with mapping_applied=no and pkt_len=4 in 18 of the
//     31 captured connections. 1967 is a defined enum value — eServer_ONEDAY_MISSION_GET_USER_MISSION_FINISH_COUNT_ACK
//     (Opcodes.cs:279) — which has no dispatch case, so the frame fell through to LobbyUnhandledHandle's
//     default: branch ("Lobby opcode 1967 ignored remain=2", 24 lines in Info/20261115_021520_Agent.log).
//     The request never reached MyRoomHandle.Handle_MyroomGetUserItemAttr.
//   * Daily check-in. The request already reached its handler (C->S raw 1615 -> logical 273, mapping_applied=yes,
//     22 connections) and the handler answered — but the answer's opcode is 197
//     (NewAttendanceGetUserInfoAck.cs:13), and 197 left on wire 197 untranslated in all 22 captured
//     connections, which is the number the client calls eServer_GET_SERVERSETTING_INFO_CHANGED_ACK. The panel
//     therefore re-asked: the Warning log of that boot carries 21,553 "RX raw=1615" lines.
//   * Farm. C->S raw 1192 (eServer_FARM_REQ by both the manifest and the CSV) passes through untranslated, and
//     identity 1192 is eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_REQ (Opcodes.cs:392) — so the farm request
//     is answered with a 24,966-byte combination-shop reply 4 ms later, 22 connections out of 31. Demanding
//     RX 1192->1122 would take the number from two pairs that are translating live today.
//
// Sections A-D judge the shipped decision-makers as compiled code, section E reads the traffic census
// (reports/Task14/evidence/Task14_3_4_lobby_systems_census.tsv) as data and cross-checks every walk_state
// column against the compiled table, and section F holds the safety invariants: the owner's authorization
// record, the gates, and the absence of any account identifier in the artifact.
//
// What this suite deliberately does NOT claim: that the daily check-in panel now shows a claim, that item
// attributes now render, or that the farm works. A1-E prove the frames are routed to their handlers; the
// handler bodies, the usernewattendanceclaim rows and the client's own rendering are owner-session evidence
// (Task 14 §3 Phase E) and no check here stands in for them. Reward values are not asserted because they are
// not invented — AttendanceHandle reads a group id from the owner's Logs/script/attendancerenewal schedule and
// the items behind it from essenrewardgroupdetail, so where that file is absent the claim refuses itself by
// design and this suite reports that as the missing configuration P4 names rather than filling it in.
//
// Offline only. No client, no server, no socket, no login, no packet placed on a wire, no capture written, no
// database opened, altered or queried, no gate flipped. Resolvers constructed here are local objects inside a
// single assertion; ApprovedRxEntries / ApprovedTxEntries stay the owner's five RX and three TX pairs.
//
// Compile and run with tools/run_task14_3_4_acceptance.sh; exit 0 means all checks passed.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;
using Entry = AgentServer.Structuring.Opcode.R187237OpcodeTable.Entry;

internal static class Task14LobbySystemsAcceptance
{
	private static int _failed;
	private static int _checks;
	private static string _repoRoot;

	private const string Census = "reports/Task14/evidence/Task14_3_4_lobby_systems_census.tsv";
	private const string CensusTool = "tools/gen_task14_3_4_census.js";
	private const string WalkTool = "tools/explain_broad_mapping_walk.js";
	private const string ConnSource = "AgentServer/AgentServer.Network.Connection/ClientConnection.cs";
	private const string LobbySource = "AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs";
	private const string MyRoomSource = "AgentServer/AgentServer.Packet/MyRoomHandle.cs";
	private const string HoldersSource = "AgentServer/AgentServer.Holders/LoginTrafficManager.cs";
	private const string AttendanceSource = "AgentServer/AgentServer.Packet/AttendanceHandle.cs";
	private const string AttendanceAckSource = "AgentServer/AgentServer.Packet.Send/NewAttendanceGetUserInfoAck.cs";
	private const string PackedSource = "AgentServer/AgentServer.Packet/PackedAckMap.cs";
	private const string ItemAttrAckSource = "AgentServer/AgentServer.Packet.Send/GET_USER_ITEM_ATTR_ACK.cs";
	private const string FarmSource = "AgentServer/AgentServer.Packet/FarmHandle.cs";
	private const string ComboSource = "AgentServer/AgentServer.Packet/CombinationShopHandle.cs";
	private const string BroadSource = "AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs";
	private const string Register = "bin/Logs/Agent/opcodes_seen.tsv";

	private const string ItemAttrReqName = "eServer_GET_USER_ITEM_ATTR_REQ";
	private const string ItemAttrAckName = "eServer_GET_USER_ITEM_ATTR_ACK";
	private const string OneDayAckName = "eServer_ONEDAY_MISSION_GET_USER_MISSION_FINISH_COUNT_ACK";
	private const string OneDayReqName = "eServer_ONEDAY_MISSION_GET_USER_MISSION_FINISH_COUNT_REQ";
	private const string AttendanceReqName = "eServer_NEW_ATTENDANCE_GET_USER_INFO_REQ";
	private const string AttendanceAckName = "eServer_NEW_ATTENDANCE_GET_USER_INFO_ACK";
	private const string ServerSettingAckName = "eServer_GET_SERVERSETTING_INFO_CHANGED_ACK";
	private const string FarmReqName = "eServer_FARM_REQ";
	private const string FarmAckName = "eServer_FARM_ACK";
	private const string CompetitionReqName = "eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_REQ";
	private const string ComboDetailReqName = "eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_REQ";
	private const string ComboDetailAckName = "eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_ACK";
	private const string ClaimReqName = "eServer_NEW_ATTENDANCE_RECV_REWARD_REQ";
	private const string ClaimAckName = "eServer_NEW_ATTENDANCE_RECV_REWARD_ACK";

	// The two accepted pairs and the refused pair, as numbers rather than as prose.
	private const ushort ItemAttrRxKey = 1967, ItemAttrRxValue = 1955;
	private const ushort AttendanceTxKey = 197, AttendanceTxValue = 1731;
	private const ushort FarmRxKey = 1192, FarmRxValue = 1122;
	private const ushort FarmTxKey = 1122, FarmTxValue = 1192;
	// The check-in's second pair, as the manifest and the enum spell it: the claim request arrives on 561 and
	// is dispatched as 771; the claim answer is emitted as logical 579 on wire 207.
	private const ushort ClaimReqRaw = 561, ClaimReqLogical = 771, ClaimAckRaw = 207, ClaimAckLogical = 579;

	private static void Check(bool cond, string label)
	{
		_checks++;
		Console.WriteLine((cond ? "PASS " : "FAIL ") + label);
		if (!cond) _failed++;
	}

	private static string Source(string relative)
	{
		return File.ReadAllText(Path.Combine(_repoRoot, relative.Replace('/', Path.DirectorySeparatorChar)));
	}

	private static int LineWith(string[] lines, string needle, int from = 0)
	{
		for (int i = from < 0 ? 0 : from; i < lines.Length; i++)
		{
			if (lines[i].Contains(needle)) return i;
		}
		return -1;
	}

	private static int SourceLine(string file, string needle)
	{
		return LineWith(file.Replace("\r\n", "\n").Split('\n'), needle);
	}

	// Same search, but the first argument is a repository-relative PATH. The two are deliberately different
	// names: passing a path where content was expected searches the path string itself and "finds" nothing,
	// which is the kind of silent-wrong a suite must not be able to do.
	private static int PathLine(string relativePath, string needle)
	{
		return SourceLine(Source(relativePath), needle);
	}

	// Same search restricted to the lines between two boundary lines. "This farm sub-command is handled" is a
	// claim about the eServer_FARM_REQ nested switch specifically; the same FarmProtocol spellings appear in
	// other switches too, so a file-wide find would answer a different question than the one being asked.
	private static int LineBetween(string content, string startNeedle, string endNeedle, string needle)
	{
		string[] lines = content.Replace("\r\n", "\n").Split('\n');
		int start = LineWith(lines, startNeedle);
		if (start < 0) return -1;
		int end = LineWith(lines, endNeedle, start + 1);
		if (end < 0) end = lines.Length;
		int hit = LineWith(lines, needle, start + 1);
		return hit >= 0 && hit < end ? hit : -1;
	}

	private static Entry Row(string name)
	{
		return R187237OpcodeTable.All.FirstOrDefault(e => e.Name == name);
	}

	private static int EnumValue(string name)
	{
		return Convert.ToInt32(Enum.Parse(typeof(Opcodes), name));
	}

	private static bool Has(IReadOnlyList<KeyValuePair<ushort, ushort>> set, ushort key, ushort value)
	{
		return set.Any(p => p.Key == key && p.Value == value);
	}

	private static bool HasKey(IReadOnlyList<KeyValuePair<ushort, ushort>> set, ushort key)
	{
		return set.Any(p => p.Key == key);
	}

	private static bool IsDemand(IReadOnlyList<KeyValuePair<ushort, ushort>> demands, ushort key, ushort value)
	{
		return demands.Any(p => p.Key == key && p.Value == value);
	}

	// ============================================= the census artifact, read as data

	private sealed class CensusRow
	{
		public string Subject;
		public string Kind;
		public string Direction;
		public int Wire;
		public string CsvName;
		public int Rows;
		public int RowsAtRaw;
		public int RowsAtLogical;
		public int Connections;
		public string Mapping;
		public string Lengths;
		public string WalkState;
	}

	private static List<CensusRow> _census;
	private static Dictionary<string, string> _meta;

	private static void ReadCensus()
	{
		_census = new List<CensusRow>();
		_meta = new Dictionary<string, string>();
		foreach (string line in Source(Census).Replace("\r\n", "\n").Split('\n'))
		{
			if (line.StartsWith("#", StringComparison.Ordinal))
			{
				string body = line.TrimStart('#', ' ');
				int colon = body.IndexOf(':');
				if (colon <= 0) continue;
				string key = body.Substring(0, colon).Trim();
				if (key == "input_sha256" || key == "input_rows" || key == "input_connections" || key == "input_span" || key == "Input")
				{
					_meta[key] = body.Substring(colon + 1).Trim();
				}
				continue;
			}
			string[] f = line.Split('\t');
			if (f.Length < 14 || f[0] == "subject") continue;
			_census.Add(new CensusRow
			{
				Subject = f[0], Kind = f[1], Direction = f[2], Wire = int.Parse(f[3]), CsvName = f[4],
				Rows = int.Parse(f[5]), RowsAtRaw = int.Parse(f[6]), RowsAtLogical = int.Parse(f[7]),
				Connections = int.Parse(f[8]), Mapping = f[9], Lengths = f[10], WalkState = f[11]
			});
		}
	}

	private static CensusRow At(string direction, int wire)
	{
		return _census.FirstOrDefault(c => c.Direction == direction && c.Wire == wire);
	}

	private static string Meta(string key)
	{
		string value;
		return _meta.TryGetValue(key, out value) ? value : "?";
	}

	private static string Traffic(CensusRow row)
	{
		if (row == null) return "NOT MEASURED BY THE CENSUS";
		return row.Rows + " rows / " + row.Connections + " conns, map=" + row.Mapping + ", len=" + row.Lengths;
	}

	private static int KindCount(Dictionary<string, int> kinds, string kind)
	{
		int n;
		return kinds.TryGetValue(kind, out n) ? n : 0;
	}

	// Tree-wide line count for one exact fragment, under AgentServer/. "The rival could never have fired" is a
	// claim about every call site, so it has to be measured over every file rather than over the one that comes
	// to mind.
	private static int CountTreeLines(string needle)
	{
		int n = 0;
		foreach (string file in Directory.EnumerateFiles(Path.Combine(_repoRoot, "AgentServer"), "*.cs", SearchOption.AllDirectories))
		{
			foreach (string line in File.ReadAllLines(file))
			{
				if (line.Contains(needle)) n++;
			}
		}
		return n;
	}

	// ============================================ A — the two accepted demands, as shipped pairs

	private static void SectionA()
	{
		Console.WriteLine("--- A: the item-attribute and daily-check-in demands are manifest pairs the table now holds");
		IReadOnlyList<KeyValuePair<ushort, ushort>> drx = BroadTestMappingSet.DemandedRxPairs;
		IReadOnlyList<KeyValuePair<ushort, ushort>> dtx = BroadTestMappingSet.DemandedTxPairs;

		Check(IsDemand(drx, ItemAttrRxKey, ItemAttrRxValue), "A01 RX " + ItemAttrRxKey + "->" + ItemAttrRxValue
			+ " (" + ItemAttrReqName + ") is in DemandedRxPairs");
		Check(IsDemand(dtx, AttendanceTxKey, AttendanceTxValue), "A02 TX " + AttendanceTxKey + "->" + AttendanceTxValue
			+ " (" + AttendanceAckName + ") is in DemandedTxPairs");
		Check(Has(BroadTestMappingSet.RxEntries, ItemAttrRxKey, ItemAttrRxValue), "A03 the walk kept RX " + ItemAttrRxKey
			+ "->" + ItemAttrRxValue + ", so a live connection resolves the item-attribute request");
		Check(Has(BroadTestMappingSet.TxEntries, AttendanceTxKey, AttendanceTxValue), "A04 the walk kept TX " + AttendanceTxKey
			+ "->" + AttendanceTxValue + ", so the check-in reply leaves on the client's wire");
		// The opposite direction of each demanded number is a DIFFERENT manifest row, and the demand left it
		// alone. These two were first written as !HasKey, which failed: 197 and 1967 are both keys in the
		// other direction. What is actually true, and what matters, is that the pair sitting there is not the
		// demand's own row and is not displaced by it (tools/explain_broad_mapping_walk.js replays the walk
		// with the demands removed and returns the same two pairs, and the runner re-checks that replay).
		Check(Has(BroadTestMappingSet.RxEntries, AttendanceTxKey, 2021)
			&& !IsDemand(drx, AttendanceTxKey, 2021), "A05 inbound, " + AttendanceTxKey + " is a key for "
			+ ServerSettingAckName + " (" + AttendanceTxKey + "->2021), a row this TX demand neither asked for nor displaced");
		Check(Has(BroadTestMappingSet.TxEntries, ItemAttrRxKey, 1793)
			&& !IsDemand(dtx, ItemAttrRxKey, 1793), "A06 outbound, " + ItemAttrRxKey + " is a key for "
			+ OneDayAckName + " (" + ItemAttrRxKey + "->1793), the same number on the other side of the wire and equally untouched");

		Entry attrReq = Row(ItemAttrReqName);
		Entry attrAck = Row(ItemAttrAckName);
		Entry attendReq = Row(AttendanceReqName);
		Entry attendAck = Row(AttendanceAckName);
		Check(attrReq != null && attrReq.RawWire == ItemAttrRxKey && attrReq.Logical == ItemAttrRxValue,
			"A07 manifest " + ItemAttrReqName + " is (" + ItemAttrRxKey + ", " + ItemAttrRxValue + ") — the demand is a projection, not an invention");
		Check(attendAck != null && attendAck.RawWire == AttendanceTxValue && attendAck.Logical == AttendanceTxKey,
			"A08 manifest " + AttendanceAckName + " is (" + AttendanceTxValue + ", " + AttendanceTxKey + ") — TX polarity is logical->raw");
		Check(attrAck != null && attrAck.Logical == EnumValue(ItemAttrAckName), "A09 " + ItemAttrAckName
			+ " manifest logical matches its enum (" + EnumValue(ItemAttrAckName) + "), so the reply side needs no demand");
		Check(attendReq != null && attendReq.Logical == EnumValue(AttendanceReqName), "A10 " + AttendanceReqName
			+ " manifest logical (" + attendReq.Logical + ") matches its enum " + EnumValue(AttendanceReqName) + ", the number the request already resolved to");

		// A demand is not an activation: the owner's record stays what it was, and these pairs are configuration.
		Check(!HasKey(R187237OpcodeTable.ApprovedRxEntries, ItemAttrRxKey) && !HasKey(R187237OpcodeTable.ApprovedTxEntries, AttendanceTxKey),
			"A11 neither demanded pair is in the owner's authorized record (ApprovedRxEntries / ApprovedTxEntries stay untouched)");
		Check(R187237OpcodeTable.ApprovedRxEntries.Count == 5 && R187237OpcodeTable.ApprovedTxEntries.Count == 3,
			"A12 the authorized record is still five RX and three TX pairs (got " + R187237OpcodeTable.ApprovedRxEntries.Count
			+ "/" + R187237OpcodeTable.ApprovedTxEntries.Count + ")");
		Check(drx.Count == 4 && dtx.Count == 11, "A13 four RX and eleven TX demands are seeded (got " + drx.Count + "/" + dtx.Count + ")");

		// The 14.8 demands are not net-zero on the TX side: three gained, three rivals displaced, one row the
		// displaced chain had vetoed re-admitted. 471 + 162 is what the walk measures; the reconciliation below
		// is what proves nothing was double-counted.
		Check(BroadTestMappingSet.RxEntries.Count == 470 && BroadTestMappingSet.TxEntries.Count == 471,
			"A14 the broad table holds 470 RX / 471 TX pairs (got " + BroadTestMappingSet.RxEntries.Count
			+ "/" + BroadTestMappingSet.TxEntries.Count + ")");
		Check(BroadTestMappingSet.ExcludedRxCount == 164 && BroadTestMappingSet.ExcludedTxCount == 162,
			"A15 and excludes 164 RX / 162 TX manifest rows (got " + BroadTestMappingSet.ExcludedRxCount
			+ "/" + BroadTestMappingSet.ExcludedTxCount + ")");
		Check(BroadTestMappingSet.RxEntries.Count + BroadTestMappingSet.ExcludedRxCount == 634
			&& BroadTestMappingSet.TxEntries.Count + BroadTestMappingSet.ExcludedTxCount == 633,
			"A16 kept+excluded reconciles with the walk's own accounting in each direction");
	}

	// ====================================== B — item attributes: request in, reply out

	private static void SectionB()
	{
		Console.WriteLine("--- B: the item-attribute exchange reaches its handler and its reply has a wire");
		string conn = Source(ConnSource);
		string myRoom = Source(MyRoomSource);
		string holders = Source(HoldersSource);
		string send = Source(ItemAttrAckSource);
		string lobby = Source(LobbySource);

		int dispatch = SourceLine(conn, "case Opcodes." + ItemAttrReqName + ":");
		Check(dispatch >= 0, "B01 " + ConnSource + ":" + (dispatch + 1) + " dispatches " + ItemAttrReqName);
		int handler = SourceLine(conn, "MyRoomHandle.Handle_MyroomGetUserItemAttr(this, packetReader, b);");
		Check(handler == dispatch + 1, "B02 the very next line calls MyRoomHandle.Handle_MyroomGetUserItemAttr (no gate around it)");
		Check(SourceLine(myRoom, "public static void Handle_MyroomGetUserItemAttr(") >= 0, "B03 " + MyRoomSource + " defines that handler");
		Check(SourceLine(myRoom, "LoginTrafficManager.getUserItemAttr(currentAccount, bStrengthenGetMyItemLoad);") >= 0,
			"B04 the handler reads one bool and hands the account to LoginTrafficManager.getUserItemAttr");
		Check(SourceLine(holders, "SendAsync(new GET_USER_ITEM_ATTR_ACK(") >= 0,
			"B05 " + HoldersSource + " sends GET_USER_ITEM_ATTR_ACK, so the reply is emitted from the holder the handler calls");
		Check(SourceLine(send, "ns.WriteOP(Opcodes." + ItemAttrAckName + ");") >= 0,
			"B06 " + ItemAttrAckSource + " stamps the reply with " + ItemAttrAckName + " = " + EnumValue(ItemAttrAckName)
			+ ", which is the TX key the broad table maps to wire " + Row(ItemAttrAckName).RawWire);

		// The harm the untranslated 1967 caused, proven from the two source facts that make it unavoidable.
		int reqCase = SourceLine(conn, "case Opcodes." + OneDayReqName + ":");
		Check(reqCase >= 0, "B07 " + OneDayReqName + " does have a dispatch case (" + (reqCase + 1) + ") — the system is live, this is about numbers");
		Check(SourceLine(conn, "case Opcodes." + OneDayAckName + ":") < 0,
			"B08 " + OneDayAckName + " (the enum that OWNS 1967, Opcodes.cs:279) has NO dispatch case, so an inbound 1967 could only fall through");
		Check(SourceLine(lobby, "default:") >= 0, "B09 " + LobbySource + " still has the catch-all that logs and swallows the fall-through");
		Check(PathLine(BroadSource, "C->S raw 1967, named " + ItemAttrReqName) >= 0
			&& PathLine(BroadSource, OneDayAckName) >= 0
			&& PathLine(BroadSource, "(raw 1793 -> logical 1967, R187237OpcodeTable.cs:602)") >= 0,
			"B10 " + BroadSource + "'s comment cites this request's number, its CSV name and the rival it displaced, so the demand in");

		Console.WriteLine("--- B(2): the per-connection resolver, constructed the way a live connection constructs it");
		ProtocolProfile broad = ProtocolProfile.Create(Conf.ClientProfileId, true, true, true);
		bool applied;
		ushort attr = broad.Rx.Resolve(ItemAttrRxKey, out applied);
		Check(attr == ItemAttrRxValue && applied, "B11 Rx.Resolve(" + ItemAttrRxKey + ") = " + attr + " mappingApplied=" + applied
			+ " — the item-attribute request now reaches case " + ItemAttrRxValue + " at " + ConnSource + ":1132");
		ushort identityBefore = broad.Rx.Resolve(ItemAttrRxKey, out applied);
		ushort attrReply = broad.Tx.Resolve((ushort)EnumValue(ItemAttrAckName), out applied);
		Check(attrReply == Row(ItemAttrAckName).RawWire && applied, "B12 Tx.Resolve(" + EnumValue(ItemAttrAckName) + ") = " + attrReply
			+ " — the reply leaves on the wire the client's CSV names " + ItemAttrAckName + ", with no demand needed for it");
		Check(identityBefore == attr, "B13 resolving twice gives the same answer, so the boundary translation is still applied exactly once");
		ProtocolProfile narrow = ProtocolProfile.Create(Conf.ClientProfileId, true, true, false);
		ushort offWire = narrow.Rx.Resolve(ItemAttrRxKey, out applied);
		Check(offWire == ItemAttrRxKey && !applied, "B14 with EnableBroadSystemMappings off the same number is still untranslated ("
			+ offWire + ", applied=" + applied + "): the repair is configuration-selected, and the shipped default behaviour is preserved");
	}

	// ====================================== C — daily check-in: handler, reply, and what is NOT invented

	private static void SectionC()
	{
		Console.WriteLine("--- C: the daily check-in reply is the frame that was leaving on the wrong wire");
		string conn = Source(ConnSource);
		string attendance = Source(AttendanceSource);
		string ack = Source(AttendanceAckSource);

		int dispatch = SourceLine(conn, "case Opcodes.eServer_NewAttendanceGetUserInfo:");
		Check(dispatch >= 0, "C01 " + ConnSource + ":" + (dispatch + 1) + " dispatches the attendance request by its own enum spelling");
		Check(EnumValue("eServer_NewAttendanceGetUserInfo") == EnumValue(AttendanceReqName),
			"C02 that spelling is an alias of " + AttendanceReqName + " (both " + EnumValue(AttendanceReqName) + "), so RX 1615->"
			+ EnumValue(AttendanceReqName) + " reaches it");
		Check(SourceLine(conn, "AttendanceHandle.Handle_NewAttendanceGetUserInfo(this, b);") == dispatch + 1,
			"C03 the next line calls AttendanceHandle.Handle_NewAttendanceGetUserInfo");
		int handler = SourceLine(attendance, "public static void Handle_NewAttendanceGetUserInfo(");
		Check(handler >= 0, "C04 " + AttendanceSource + ":" + (handler + 1) + " defines that handler");
		Check(SourceLine(attendance, "SELECT fdClaimDate, fdRewardType FROM usernewattendanceclaim") >= 0,
			"C05 the handler reads the owner's claim rows — the panel's contents come from the database, not from a constant invented here");
		int send = SourceLine(ack, "ns.WriteOP(Opcodes." + AttendanceAckName + ");");
		int writers = CountTreeLines("ns.WriteOP(Opcodes." + AttendanceAckName + ");");
		Check(send >= 0 && writers == 1, "C06 " + AttendanceAckSource + ":" + (send + 1) + " is the tree's only writer of " + AttendanceAckName
			+ " = " + EnumValue(AttendanceAckName) + " (" + writers + " site), so this demand moves every check-in reply and nothing else");
		Check(SourceLine(ack, "ns.Write(0); // result") >= 0 && SourceLine(ack, "ns.Write(claims.Count);") >= 0,
			"C07 the reply body is result + count + one record per claim, which is why a zero-claim answer is a fixed short frame");

		// Legacy DDL guard, recorded because Task 14 §4 makes any schema touch the owner's decision to know about.
		Check(SourceLine(attendance, "CREATE TABLE IF NOT EXISTS usernewattendanceclaim") >= 0,
			"C08 the shipped handler opens with CREATE TABLE IF NOT EXISTS usernewattendanceclaim — "
			+ "pre-existing legacy code (AttendanceHandle.cs is in the initial commit); this increment changed no SQL and created nothing");

		// The rival this demand took a number from must be provably unreachable, not merely unlikely.
		Entry rival = Row(ServerSettingAckName);
		Check(rival != null && rival.RawWire == AttendanceTxKey && rival.Logical == 2021,
			"C09 manifest " + ServerSettingAckName + " is (197, 2021) — it is the pair TX " + AttendanceTxKey + "->"
			+ AttendanceTxValue + " displaces");
		Check(!Has(BroadTestMappingSet.TxEntries, 2021, AttendanceTxKey),
			"C10 TX 2021->" + AttendanceTxKey + " is no longer in the table after the seeding");
		Check(PathLine("AgentServer/AgentServer.Packet.Send/ServerSettingChange.cs", "public sealed class ServerSettingChange") >= 0,
			"C11 " + ServerSettingAckName + "'s packet class exists, so the rival this demand displaced is real and its loss must be measured");
		int constructions = CountTreeLines("new ServerSettingChange(");
		int asActorMessage = CountTreeLines(".Tell(new ServerSettingChange(");
		Check(constructions == asActorMessage && constructions >= 4, "C12 all " + constructions + " constructions of ServerSettingChange under AgentServer/"
			+ " are ServerStatus.ServerActor.Tell messages (" + asActorMessage + ") and none is sent to a connection, so the rival this demand"
			+ " displaced could never have reached this client through TX 2021->197 even while the walk kept it");

		Console.WriteLine("--- C(2): the per-connection resolver puts the check-in reply on the client's wire");
		ProtocolProfile broad = ProtocolProfile.Create(Conf.ClientProfileId, true, true, true);
		bool applied;
		ushort answer = broad.Tx.Resolve((ushort)EnumValue(AttendanceAckName), out applied);
		Check(answer == AttendanceTxValue && applied, "C13 Tx.Resolve(" + EnumValue(AttendanceAckName) + ") = " + answer
			+ " mappingApplied=" + applied + " — the panel's reply now leaves on the wire its CSV names " + AttendanceAckName);
		ushort request = broad.Rx.Resolve(1615, out applied);
		Check(request == EnumValue(AttendanceReqName) && applied, "C14 Rx.Resolve(1615) = " + request + " (unchanged by this increment)"
			+ " — the request half already reached its handler, which is what makes the reply the whole defect");
		ushort serverSettingSide = broad.Tx.Resolve(2021, out applied);
		Check(serverSettingSide == 2021 && !applied, "C15 Tx.Resolve(2021) = " + serverSettingSide + " applied=" + applied
			+ " — the displaced rival now passes through untranslated, exactly the pre-increment behaviour of the number it lost");

		Console.WriteLine("--- C(3): the claim half of the check-in — reachable through the fallthrough, and stopped by data");

		// Recorded because a grep of the dispatcher alone says the opposite of the truth. The claim request has
		// no case in the lobby switch, so reading only ClientConnection.cs calls its handler dead code. It is
		// reached one level down, from the default: branch, on the resolved logical number.
		int packedTest = PathLine(PackedSource, "if (opcode == (ushort)Opcodes." + ClaimReqName + ")");
		int packedCall = PathLine(PackedSource, "AttendanceHandle.Handle_NewAttendanceReward(client, reader, last);");
		Check(packedTest >= 0 && packedCall == packedTest + 3,
			"C16 " + PackedSource + ":" + (packedTest + 1) + " tests the opcode against " + ClaimReqName + " and, three lines later "
				+ "at :" + (packedCall + 1) + ", calls AttendanceHandle.Handle_NewAttendanceReward — the claim IS dispatched, by "
				+ "PackedAckMap rather than by a switch case, which is why a search of the dispatcher alone would have called it unreachable");
		int handlerDef = SourceLine(attendance, "public static void Handle_NewAttendanceReward(");
		Check(handlerDef >= 0 && SourceLine(conn, "case Opcodes." + ClaimReqName + ":") < 0,
			"C17 " + AttendanceSource + ":" + (handlerDef + 1) + " defines that handler and the lobby switch has no case for "
				+ ClaimReqName + " at all, so the route above is the only one to it");
		int resolve = SourceLine(conn, "num = Profile.Rx.Resolve(wire, out rxMappingApplied);");
		int fallthrough = SourceLine(conn, "if (PackedAckMap.TrySendEmptyAck(this, num, packetReader, b))");
		Check(resolve >= 0 && fallthrough >= 0,
			"C18 " + ConnSource + ":" + (resolve + 1) + " re-bases num on the RESOLVED logical opcode and :" + (fallthrough + 1)
				+ " hands that number to PackedAckMap from the switch's default:, so RX " + ClaimReqRaw + "->" + ClaimReqLogical
				+ " is precisely the pair that makes the claim branch fire");
		Entry claimReq = Row(ClaimReqName), claimAck = Row(ClaimAckName);
		Check(claimReq != null && claimAck != null
			&& Has(BroadTestMappingSet.RxEntries, ClaimReqRaw, ClaimReqLogical)
			&& Has(BroadTestMappingSet.TxEntries, ClaimAckLogical, ClaimAckRaw)
			&& !IsDemand(BroadTestMappingSet.DemandedRxPairs, ClaimReqRaw, ClaimReqLogical)
			&& !IsDemand(BroadTestMappingSet.DemandedTxPairs, ClaimAckLogical, ClaimAckRaw),
			"C19 the claim round trip needs no demand written for it: RX " + ClaimReqRaw + "->" + ClaimReqLogical + " and TX "
				+ ClaimAckLogical + "->" + ClaimAckRaw + " are already kept by the walk, and neither is in the demand lists — the panel's "
				+ "reported failure is the reply judged in C13, not the claim mapping");

		// P4's reward side. The group id comes from one data file; this suite asserts the code's dependence on it,
		// never a value from it, because Task 14 §2 P4 forbids guessing the schedule and §4 forbids inventing tables.
		int schedulePath = SourceLine(attendance, "\"Logs\", \"script\",");
		int scheduleMissing = SourceLine(attendance, "Log.Error(\"NewAttendance schedule missing");
		int groupParse = SourceLine(attendance, "int.TryParse(fields[rewardType], out groupId)");
		Check(schedulePath >= 0 && scheduleMissing > schedulePath && groupParse > scheduleMissing,
			"C20 " + AttendanceSource + ":" + (schedulePath + 1) + " builds the schedule path under Logs/script/attendancerenewal, :"
				+ (scheduleMissing + 1) + " logs and refuses when that file is absent, and :" + (groupParse + 1) + " takes the reward "
				+ "group id from today's row in it — so no group id exists anywhere in this source as a constant");
		Check(SourceLine(attendance, "SELECT fdRewardType, fdRewardItem, fdRewardCount FROM essenrewardgroupdetail") >= 0
			&& SourceLine(attendance, "groupId <= 0) return false") >= 0,
			"C21 and the items themselves are read from essenrewardgroupdetail by that group id, with an unknown or zero group refusing "
				+ "the claim outright — the reward configuration is data the owner supplies, never a value this increment could write");

		// Duplicate-claim prevention and consistency, the two P4 expectations that the shipped code already meets.
		Check(SourceLine(attendance, "catch (MySqlException ex) when (ex.Number == 1062)") >= 0
			&& SourceLine(attendance, "PRIMARY KEY (fdUserNum, fdClaimDate, fdRewardType)") >= 0,
			"C22 a second claim on the same day collides with the PRIMARY KEY of usernewattendanceclaim (:"
				+ (SourceLine(attendance, "PRIMARY KEY (fdUserNum, fdClaimDate, fdRewardType)") + 1)
				+ ") and MySQL error 1062 returns false, which the handler turns into the failure ack — \"cannot claim twice for the same "
				+ "day\" is already implemented, and by the database's own uniqueness rather than by a client-side flag");
		int claimInsert = SourceLine(attendance, "INSERT INTO usernewattendanceclaim (fdUserNum, fdClaimDate, fdRewardType) VALUES (@user, @date, @type)");
		int itemGrant = SourceLine(attendance, "using MySqlCommand give = new MySqlCommand(\"usp_giveItemByDescNum\", connection, transaction);");
		int rollback = SourceLine(attendance, "transaction.Rollback();");
		Check(claimInsert >= 0 && itemGrant > claimInsert && rollback > itemGrant,
			"C23 the claim's row (:" + (claimInsert + 1) + ") and its item grants (:" + (itemGrant + 1) + ") run in one transaction that "
				+ "rolls back (:" + (rollback + 1) + ") when usp_giveItemByDescNum returns non-zero, so a partially applied claim cannot "
				+ "persist — the consistency P4 asks for needs no change here");

		// P4 asks specifically about the reset and about time zones. The measured answer is local-midnight, no conversion.
		Check(SourceLine(attendance, "DateTime today = DateTime.Today;") >= 0
			&& attendance.IndexOf("TimeZone", StringComparison.Ordinal) < 0
			&& attendance.IndexOf("UtcNow", StringComparison.Ordinal) < 0
			&& SourceLine(attendance, "new DateTime(DateTime.Today.Year, DateTime.Today.Month, 1).AddMonths(1)") >= 0,
			"C24 the daily reset is DateTime.Today and the month window is that month's first day to AddMonths(1), with no TimeZone or "
				+ "UtcNow token anywhere in " + AttendanceSource + " — the panel resets at the SERVER's local midnight; this increment "
				+ "changed no clock handling, because choosing a timezone for the owner would be a guess");

		// The deployment's own state, printed rather than asserted: the schedule file is the owner's data to supply,
		// and a suite that goes red when they finally supply it would be a trap rather than a test.
		bool schedulePresent = File.Exists(Path.Combine(_repoRoot, "bin", "Logs", "script", "attendancerenewal", "essennewattendancereward.txt"));
		bool scriptDirPresent = Directory.Exists(Path.Combine(_repoRoot, "bin", "Logs", "script"));
		Console.WriteLine("OBSERVATION C25 bin/Logs/script/attendancerenewal/essennewattendancereward.txt is "
			+ (schedulePresent ? "PRESENT" : "ABSENT") + " in this checkout and bin/Logs/script "
			+ (scriptDirPresent ? "exists" : "does not exist at all") + ", so Handle_NewAttendanceReward currently returns the failure "
			+ "ack before it reaches the database. Printed, not checked: it is missing configuration to report, not a code defect to fix.");
	}

	// ====================================== D — the farm refusal, and the invariant behind it

	private static void SectionD()
	{
		Console.WriteLine("--- D: farm is refused because the chain guard forbids the pair, not because it was skipped");
		Entry farm = Row(FarmReqName);
		Check(farm != null && farm.RawWire == FarmRxKey && farm.Logical == FarmRxValue,
			"D01 manifest " + FarmReqName + " is (" + FarmRxKey + ", " + FarmRxValue + ") — a real pair this suite could have demanded");
		Check(!IsDemand(BroadTestMappingSet.DemandedRxPairs, FarmRxKey, FarmRxValue)
			&& !IsDemand(BroadTestMappingSet.DemandedTxPairs, FarmTxKey, FarmTxValue),
			"D02 neither farm orientation is in the demand lists");
		Check(!Has(BroadTestMappingSet.RxEntries, FarmRxKey, FarmRxValue) && !Has(BroadTestMappingSet.TxEntries, FarmTxKey, FarmTxValue),
			"D03 and neither is in the broad table, so 1192 still arrives untranslated");

		Check(Has(BroadTestMappingSet.RxEntries, FarmRxValue, 455),
			"D04 RX 1122->455 (" + CompetitionReqName + ") IS kept — the rival that a farm demand would take the input from");
		Entry comboDetail = Row(ComboDetailReqName);
		Check(Has(BroadTestMappingSet.RxEntries, comboDetail.RawWire, FarmRxKey),
			"D05 RX " + comboDetail.RawWire + "->" + FarmRxKey + " (" + ComboDetailReqName + ") IS kept — the other rival, and the reason "
			+ "identity " + FarmRxKey + " is a busy number: " + comboDetail.RawWire + " already arrives translated INTO it");
		Check(Has(BroadTestMappingSet.TxEntries, 455, FarmRxValue) && Has(BroadTestMappingSet.TxEntries, FarmRxKey, 1614),
			"D06 both rivals have kept TX mirrors (455->1122, 1192->1614), so refusing the pair protects two round trips, not one");

		// The positive proof: the guard is code, and it fires on the set the farm demand would have produced.
		List<KeyValuePair<ushort, ushort>> wouldBe = BroadTestMappingSet.RxEntries.ToList();
		wouldBe.Add(new KeyValuePair<ushort, ushort>(FarmRxKey, FarmRxValue));
		string message = null;
		try
		{
			new OpcodeRxResolver(true, wouldBe);
		}
		catch (ArgumentException ex)
		{
			message = ex.Message;
		}
		Check(message != null && message.Contains("chain"),
			"D07 seeding RX " + FarmRxKey + "->" + FarmRxValue + " into the shipped table makes OpcodeRxResolver THROW (\""
			+ (message ?? "no exception") + "\") — a shipped resolver that throws stops every client from connecting");
		Check(new OpcodeRxResolver(true, BroadTestMappingSet.RxEntries).Count > 400,
			"D08 the shipped RX set constructs cleanly in the real resolver (" + new OpcodeRxResolver(true, BroadTestMappingSet.RxEntries).Count
			+ " translate entries), so D07 indicts the farm pair and not the table");
		Check(new OpcodeTxResolver(true, BroadTestMappingSet.TxEntries).Count > 400,
			"D09 and the shipped TX set does too (" + new OpcodeTxResolver(true, BroadTestMappingSet.TxEntries).Count + ")");

		// What the client is actually answered with today, from the same source that produced the frames.
		string conn = Source(ConnSource);
		int farmCase = SourceLine(conn, "case Opcodes." + FarmReqName + ":");
		Check(farmCase >= 0 && PathLine(FarmSource, "public static void Handle_EnterFarm(") >= 0,
			"D10 " + ConnSource + ":" + (farmCase + 1) + " dispatches logical " + FarmRxValue + " into a FarmProtocol switch and "
			+ FarmSource + " implements Handle_EnterFarm — the farm system is real code; only its inbound number is unreachable");
		int combo = SourceLine(conn, "case Opcodes." + ComboDetailReqName + ":");
		Check(combo >= 0 && combo != farmCase, "D11 and logical " + FarmRxKey + " (" + ComboDetailReqName + ") has its own case at line "
			+ (combo + 1) + " — the case an untranslated inbound 1192 lands in, two lines away from the one it wanted");
		int itemDetail = SourceLine(conn, "CombinationShopHandle.Handle_ItemDetailInfo(this, packetReader, b);");
		Check(itemDetail == combo + 1, "D12 the next line calls CombinationShopHandle.Handle_ItemDetailInfo");
		Check(PathLine(ComboSource, "Client.SendAsync(new COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_ACK(last));") >= 0,
			"D13 " + ComboSource + " answers that handler unconditionally with the " + ComboDetailAckName
			+ " packet — the 24,966-byte frame the census counts on wire " + Row(ComboDetailAckName).RawWire + ", four milliseconds later");

		Console.WriteLine("--- D(2): the shipped resolver's own verdict on the two numbers farm collides with");
		ProtocolProfile broad = ProtocolProfile.Create(Conf.ClientProfileId, true, true, true);
		bool applied;
		ushort raw1192 = broad.Rx.Resolve(FarmRxKey, out applied);
		Check(raw1192 == FarmRxKey && !applied, "D14 Rx.Resolve(" + FarmRxKey + ") = " + raw1192 + " applied=" + applied
			+ " — the farm request still arrives as identity " + FarmRxKey + ", which is " + ComboDetailReqName);
		ushort raw1614 = broad.Rx.Resolve(1614, out applied);
		Check(raw1614 == FarmRxKey && applied, "D15 Rx.Resolve(1614) = " + raw1614 + " applied=" + applied
			+ " — and the competition of the same number is that the combination-shop request is legitimately translated INTO it today");
		ushort raw1122 = broad.Rx.Resolve(FarmRxValue, out applied);
		Check(raw1122 == 455 && applied, "D16 Rx.Resolve(" + FarmRxValue + ") = " + raw1122 + " applied=" + applied
			+ " — the third claim on that number: " + CompetitionReqName + " uses it as its inbound key, which is why 1192 cannot take it");

		// Task 14 §2 P3 names two systems, "Farm / Public Park", and asks whether they share an entry flow.
		// They do: the park is not a second opcode, it is a sub-command word inside this same request. So the
		// refusal above is a refusal of both, and the honest scope note is that one of the park's own client
		// numbers (SearchFarm_REQ) has no case even behind the mapping.
		Console.WriteLine("--- D(3): Public Park rides the same inbound number, so the farm refusal is also the park refusal");
		int parkList = LineBetween(conn, "case Opcodes.eServer_FARM_REQ:", "case Opcodes.eServer_ALONERUN_START_GAME_REQ:",
			"case FarmProtocol.PublicFarmList_REQ:");
		int parkCreate = LineBetween(conn, "case Opcodes.eServer_FARM_REQ:", "case Opcodes.eServer_ALONERUN_START_GAME_REQ:",
			"case FarmProtocol.CreatePublicFarm_REQ:");
		Check(parkList >= 0 && parkCreate >= 0, "D17 " + ConnSource + ":" + (parkList + 1) + " and :" + (parkCreate + 1)
			+ " are inside the eServer_FARM_REQ switch, so the public park arrives on the same untranslated " + FarmRxKey
			+ " as the private farm — one blocked number, two blocked systems");
		int myFarmInfo = LineBetween(conn, "case Opcodes.eServer_FARM_REQ:", "case Opcodes.eServer_ALONERUN_START_GAME_REQ:",
			"case FarmProtocol.GetMyFarmInfo_REQ:");
		int myList = LineBetween(conn, "case Opcodes.eServer_FARM_REQ:", "case Opcodes.eServer_ALONERUN_START_GAME_REQ:",
			"case FarmProtocol.GetMyFarmItemList_REQ:");
		int itemAttr = LineBetween(conn, "case Opcodes.eServer_FARM_REQ:", "case Opcodes.eServer_ALONERUN_START_GAME_REQ:",
			"case FarmProtocol.FarmItemAttr_REQ:");
		Check(myFarmInfo >= 0 && myList >= 0 && itemAttr >= 0, "D18 the three sub-commands the retained bodies actually show the client "
			+ "sending on 1192 (0x16 GetMyFarmInfo, 0x26 GetMyFarmItemList, 0x2D FarmItemAttr — protocol_dump.tsv.2, three rows before rotation) "
			+ "are all cased at :" + (myFarmInfo + 1) + ", :" + (myList + 1) + ", :" + (itemAttr + 1)
			+ ", so nothing but the inbound number stands between this client and the farm handlers");
		Check(LineBetween(conn, "case Opcodes.eServer_FARM_REQ:", "case Opcodes.eServer_ALONERUN_START_GAME_REQ:",
			"case FarmProtocol.SearchFarm_REQ:") < 0,
			"D19 SearchFarm_REQ (0x43) has no case in that switch and falls to its default: log-and-drop, so a park-side gap that"
			+ " is NOT the mapping is recorded here rather than fixed by it");
		Check(EnumValue("eServer_WEDDING_SUIT_FOR_DIVORCE_ACK") == 1222
			&& !Enum.GetNames(typeof(Opcodes)).Any(n => n.IndexOf("PARK", StringComparison.OrdinalIgnoreCase) >= 0),
			"D20 the R187237 client calls 1222 eServer_PARK_ROOM_LIST_REQ; on the server 1222 is "
			+ "eServer_WEDDING_SUIT_FOR_DIVORCE_ACK and no enum member names a park at all — so \"no park opcode\" is not a mapping gap");
		Check(Row("eServer_PARK_ROOM_LIST_REQ") == null && Row("eServer_MAKE_PARK_ROOM_REQ") == null
			&& !R187237OpcodeTable.All.Any(e => e.RawWire == 1455 || e.Logical == 1455),
			"D21 neither park name is a manifest row and no row carries 1455 in either position: there is no pair here to demand,"
			+ " and Task 14 §1 forbids inventing one");
		Check(PathLine("csv/trgame_unpacked_opcode.csv", "1222,eServer_PARK_ROOM_LIST_REQ") >= 0
			&& PathLine("csv/trgame_unpacked_opcode.csv", "1455,eServer_MAKE_PARK_ROOM_REQ") >= 0,
			"D22 the client's own CSV is the source of both park numbers, so this is a difference between the two builds, not a typo");
	}

	// ====================================== E — the census as data, cross-checked against the table

	private static void SectionE()
	{
		Console.WriteLine("--- E: " + Census + " read as measurements, and its walk_state column read against the compiled table");
		Check(Meta("input_rows").Length > 0 && Meta("input_sha256").Length == 64,
			"E01 provenance header present: rows=" + Meta("input_rows") + " connections=" + Meta("input_connections")
			+ " sha256=" + Meta("input_sha256").Substring(0, Math.Min(12, Meta("input_sha256").Length)) + "…");
		Check(int.Parse(Meta("input_rows")) >= 4226, "E02 the census corpus is at least the 4,226 rows the live session left "
			+ "(got " + Meta("input_rows") + "); the register only grows, so a smaller number means a stale artifact");
		Check(int.Parse(Meta("input_connections")) >= 31, "E03 and at least the 31 connections of that session (got "
			+ Meta("input_connections") + ")");

		int subjects = _census.Count;
		Check(subjects == 42, "E04 " + subjects + " subjects measured (pinned at 42: 4 focus pairs x their key/value sides "
			+ "+ 8 rivals + 26 context wires, four of the last group being the client's own Public Park numbers and four the check-in claim pair)");

		// walk_state is the census's claim about the shipped table. Re-deriving it from the compiled table is
		// what stops the artifact from being a transcription of whatever the generator believed last time.
		int keptRows = 0, droppedRows = 0, freeRows = 0, disagree = 0;
		foreach (CensusRow row in _census)
		{
			bool rx = row.Direction == "C->S";
			IReadOnlyList<KeyValuePair<ushort, ushort>> set = rx ? BroadTestMappingSet.RxEntries : BroadTestMappingSet.TxEntries;
			KeyValuePair<ushort, ushort> hit = set.FirstOrDefault(p => p.Key == row.Wire);
			bool isKey = hit.Key == row.Wire;
			string label = row.Direction + " " + row.Wire + " walk_state=" + row.WalkState;
			if (row.WalkState.Contains("kept->"))
			{
				keptRows++;
				if (!isKey || row.WalkState != (rx ? "RX kept->" : "TX kept->") + hit.Value) disagree++;
			}
			else if (row.WalkState.Contains("dropped("))
			{
				droppedRows++;
				if (isKey) disagree++;
			}
			else if (row.WalkState.Contains("not-a-key"))
			{
				freeRows++;
				if (isKey) disagree++;
			}
			else
			{
				disagree++;
			}
			if (row.WalkState.StartsWith("RX ") != rx || (row.Direction != "C->S" && row.Direction != "S->C")) disagree++;
		}
		Check(disagree == 0, "E05 all " + _census.Count + " walk_state cells agree with the compiled table (" + keptRows
			+ " kept, " + droppedRows + " chain-dropped, " + freeRows + " not-a-key)");
		Check(keptRows >= 6 && droppedRows >= 6 && freeRows >= 8, "E06 the census covers all three walk states, so a blank cell cannot"
			+ " pass as agreement (kept=" + keptRows + " dropped=" + droppedRows + " free=" + freeRows + ")");

		var kinds = _census.GroupBy(c => c.Kind).ToDictionary(g => g.Key, g => g.Count());
		Check(KindCount(kinds, "demand-side") == 4 && KindCount(kinds, "rival-side") == 2
			&& KindCount(kinds, "refused-candidate-side") == 4 && KindCount(kinds, "refused-rival-side") == 6
			&& KindCount(kinds, "context") == 26,
			"E07 the census measures the refusal with the same rows as the acceptances: " + KindCount(kinds, "demand-side") + " demand-side, "
			+ KindCount(kinds, "rival-side") + " rival-side, " + KindCount(kinds, "refused-candidate-side") + " refused-candidate-side, "
			+ KindCount(kinds, "refused-rival-side") + " refused-rival-side, " + KindCount(kinds, "context") + " context");

		CensusRow attr = At("C->S", ItemAttrRxKey);
		// Re-measured 2026-11-17 against the register the Task 14.7 intake produced (6,617 rows / 44 connections).
		// The census now carries BOTH sides of this demand: the earlier captures left 1967 untranslated (18 rows
		// still resolving to 1967, which is the defect), and a later capture has 11 rows where the shipped table
		// translated 1967 into 1955. map=no|yes is that split, not noise — pinning map=no would mean pinning the
		// older corpus and throwing away the only observation that the repair fired on real traffic.
		Check(attr != null && attr.Kind == "demand-side" && attr.Mapping == "no|yes" && attr.RowsAtRaw == 29
			&& attr.RowsAtLogical == 18 && attr.Lengths == "4" && attr.CsvName == ItemAttrReqName,
			"E08 the item-attribute request: " + Traffic(attr) + ", named " + (attr == null ? "?" : attr.CsvName)
			+ " — 29 register rows all arrive on 1967, 18 of them still untranslated (the defect the demand repairs)"
			+ " and 29-18=11 translated by the shipped table");
		Check(At("C->S", ItemAttrRxValue) != null && At("C->S", ItemAttrRxValue).RowsAtRaw == 0
			&& At("C->S", ItemAttrRxValue).Rows == attr.RowsAtRaw - attr.RowsAtLogical,
			"E09 nothing arrives on C->S " + ItemAttrRxValue + " (" + (At("C->S", ItemAttrRxValue) == null ? "?" : At("C->S", ItemAttrRxValue).CsvName)
			+ ") as its own raw number, and every row measured there is one of the frames 1967 just lost: "
			+ Traffic(At("C->S", ItemAttrRxValue)) + " — so taking that number as this pair's output moves no"
			+ " pre-existing inbound traffic and accounts for the translated frames exactly");
		Check(At("C->S", 1793) != null && At("C->S", 1793).Rows == 0,
			"E10 the displaced rival's key side (C->S 1793, " + OneDayAckName + ") has never been seen: " + Traffic(At("C->S", 1793)));

		CensusRow attend = At("S->C", AttendanceTxKey);
		// Same re-measurement as E08: 22 register rows still show the check-in reply leaving on 197 untranslated
		// (the corpus from before the demand shipped) while 34 rows intend logical 197 in total — the extra 12 are
		// the frames the shipped table moved to 1731. Length 10 is the body in both states, which is what makes
		// this pair a routing fact rather than a protocol change.
		Check(attend != null && attend.Kind == "demand-side" && attend.Mapping == "no|yes" && attend.RowsAtRaw == 22
			&& attend.RowsAtLogical == 34 && attend.Lengths == "10" && attend.CsvName == ServerSettingAckName,
			"E11 the check-in reply still leaves on wire 197 in " + (attend == null ? "?" : attend.RowsAtRaw) + " of the "
				+ (attend == null ? "?" : attend.RowsAtLogical) + " rows that intend it as " + (attend == null ? "?" : attend.CsvName)
				+ ": " + Traffic(attend) + " — a 10-byte frame either way, which is result + count with an empty claim list");
		Check(attend != null && At("S->C", AttendanceTxValue) != null && At("S->C", AttendanceTxValue).RowsAtLogical == 0
			&& At("S->C", AttendanceTxValue).Rows == attend.RowsAtLogical - attend.RowsAtRaw,
			"E12 wire " + AttendanceTxValue + " is not a number any frame intends natively (rows_at_logical=0), so this"
				+ " demand moves a reply rather than colliding with one — and the rows it does carry are exactly the "
				+ (attend.RowsAtLogical - attend.RowsAtRaw) + " that left 197: " + Traffic(At("S->C", AttendanceTxValue)));
		CensusRow settingLost = At("S->C", 2021);
		CensusRow settingKeptSide = At("C->S", AttendanceTxKey);
		CensusRow settingInbound = At("C->S", 2021);
		Check(settingLost != null && settingLost.Rows == 0 && settingKeptSide != null && settingKeptSide.Rows == 0
			&& settingInbound != null && settingInbound.Rows == 0,
			"E13 the displaced rival's manifest row is empty on every one of its numbers in this corpus: " + Traffic(settingLost)
			+ " on the TX side it lost, " + Traffic(settingKeptSide) + " on the RX side that stays kept (" + AttendanceTxKey
			+ "->2021, A05) and " + Traffic(settingInbound) + " inbound — the displacement moved no observed frame");
		CensusRow attendReq = At("C->S", 1615);
		CensusRow attendLogical = At("C->S", EnumValue(AttendanceReqName));
		// 22 connections when this section was first pinned; the Task 14.7 intake read the later live dumps and the
		// register now measures 34 on this wire. Re-derived, not widened to an inequality: every count in E14-E19 is
		// read back out of the census rows the suite is handed, so a corpus that grows again fails here until it is
		// measured.
		Check(attendReq != null && attendReq.Mapping == "yes" && attendReq.Connections == 34 && attendReq.RowsAtRaw == 34
			&& attendLogical != null && attendLogical.Rows == 34 && attendLogical.RowsAtRaw == 0,
			"E14 the request side was already routed before this increment: " + Traffic(attendReq) + " on raw 1615, and the "
			+ attendLogical.Rows + " rows measured at its logical " + EnumValue(AttendanceReqName) + " are those same frames "
			+ "already resolved (none arrives on " + EnumValue(AttendanceReqName) + " natively) — which is why the fix is on the reply");

		CensusRow farm = At("C->S", FarmRxKey);
		CensusRow farmRivalA = At("C->S", 1614);
		Check(farm != null && farm.Kind == "refused-candidate-side" && farm.RowsAtRaw == 34
			&& farm.RowsAtLogical == 68 && farm.Mapping == "no|yes" && farmRivalA != null
			&& farm.RowsAtLogical - farm.RowsAtRaw == farmRivalA.Rows,
			"E15 farm: " + Traffic(farm) + " — " + farm.RowsAtRaw + " raw-1192 frames pass through untranslated while "
			+ farmRivalA.Rows + " raw-1614 frames are translated INTO 1192, two meanings on one number ("
			+ (farm == null ? "?" : farm.CsvName) + ")");
		CensusRow farmRivalB = At("C->S", FarmRxValue);
		Check(farmRivalA != null && farmRivalA.Kind == "refused-rival-side" && farmRivalA.Mapping == "yes" && farmRivalA.Connections == 34,
			"E16 rival A " + ComboDetailReqName + " is translating in " + (farmRivalA == null ? "?" : farmRivalA.Connections)
			+ " connections today: " + Traffic(farmRivalA));
		Check(farmRivalB != null && farmRivalB.Mapping == "yes" && farmRivalB.Connections == 34,
			"E17 rival B " + CompetitionReqName + " is translating in " + (farmRivalB == null ? "?" : farmRivalB.Connections)
			+ " connections today: " + Traffic(farmRivalB));
		CensusRow misdispatch = At("S->C", 595);
		Check(misdispatch != null && misdispatch.Mapping == "yes" && misdispatch.Lengths == "24966" && misdispatch.Connections == 34,
			"E18 and the answer those frames drew was " + ComboDetailAckName + " on wire 595: " + Traffic(misdispatch));
		Check(At("S->C", 1211) != null && At("S->C", 1211).Mapping == "yes" && At("S->C", 1211).Connections == 34,
			"E19 the farm REPLY half already works (S->C 1211, " + FarmAckName + "): " + Traffic(At("S->C", 1211))
			+ " — the refusal is about the request half only");
		CensusRow parkIn = At("C->S", 1222);
		CensusRow parkMake = At("C->S", 1455);
		Check(parkIn != null && parkIn.Rows == 0 && parkMake != null && parkMake.Rows == 0
			&& At("S->C", 1455) != null && At("S->C", 1455).Rows == 0,
			"E20 the park's own client numbers never appear in the corpus: " + Traffic(parkIn) + " inbound on the number the CSV"
			+ " calls " + (parkIn == null ? "?" : parkIn.CsvName) + ", " + Traffic(parkMake) + " and " + Traffic(At("S->C", 1455)) + " on "
			+ "eServer_MAKE_PARK_ROOM_REQ — the park was reached through the farm packet or not at all, which is what D17 measures");
		CensusRow claimReq = At("C->S", ClaimReqRaw);
		CensusRow claimReqLogical = At("C->S", ClaimReqLogical);
		CensusRow claimAck = At("S->C", ClaimAckLogical);
		CensusRow claimAckWire = At("S->C", ClaimAckRaw);
		// This section was written when the corpus had never seen a claim: E21 reported four empty numbers, which
		// is what C19's "no demand needed" looked like in traffic. The Task 14.7 intake read the later live dumps
		// and two round trips are now in the register — request raw 561 resolved to logical 771, reply intended as
		// logical 579 and emitted on raw 207. Both pairs are native (walk_state kept, no demand row claims them),
		// so the observation supports C19 rather than replacing it: the claim path routed correctly with no help.
		Check(claimReq != null && claimReq.Rows == 2 && claimReq.RowsAtRaw == 2 && claimReq.Mapping == "yes"
			&& claimReqLogical != null && claimReqLogical.Rows == 2 && claimReqLogical.RowsAtRaw == 0
			&& claimAck != null && claimAck.Rows == 2 && claimAck.RowsAtLogical == 2
			&& claimAckWire != null && claimAckWire.Rows == 2 && claimAckWire.RowsAtLogical == 0 && claimAckWire.Mapping == "yes",
			"E21 the claim round trip now appears twice, and on pairs this increment did not add: "
			+ Traffic(claimReq) + " on the request wire, " + Traffic(claimReqLogical) + " on the logical it resolves to, "
			+ Traffic(claimAck) + " on the reply's key side and " + Traffic(claimAckWire) + " on the wire it answered on ("
			+ (claimAckWire == null ? "?" : claimAckWire.CsvName) + ") — two connections got that far, which is C19's \"no demand"
			+ " needed\" measured in traffic; two observations are not a rendered panel");
	}

	// ====================================== F — what this increment did NOT do

	private static void SectionF()
	{
		Console.WriteLine("--- F: the safety invariants around a routing change");
		// The gate is the owner's configuration. Read one key out of the ini text and print nothing else:
		// bin/settings.ini line 11 is a database password and must never reach a log, an artifact or a label.
		string iniPath = Path.Combine(_repoRoot, "bin" + Path.DirectorySeparatorChar + "settings.ini");
		string gate = null;
		if (File.Exists(iniPath))
		{
			foreach (string line in File.ReadAllLines(iniPath))
			{
				string t = line.Trim();
				if (t.StartsWith("EnableBroadSystemMappings", StringComparison.OrdinalIgnoreCase)) gate = t.Split('=')[1].Trim();
			}
		}
		Check(gate == "true", "F01 the deployed bin/settings.ini selects the broad table (EnableBroadSystemMappings="
			+ (gate ?? "ABSENT") + "); these demands only matter while it does");
		Check(PathLine("AgentServer/AgentServer/Conf.cs", "public static bool EnableBroadSystemMappings = false;") >= 0,
			"F02 and the compiled default is off, so a checkout without that key keeps exactly the pre-increment behaviour");

		ProtocolProfile narrow = ProtocolProfile.Create(Conf.ClientProfileId, true, true, false);
		Check(narrow.Rx.Count == R187237OpcodeTable.ApprovedRxEntries.Count(p => p.Key != p.Value),
			"F03 with the flag off the resolver holds only the owner's authorized RX pairs (" + narrow.Rx.Count
			+ "), so a demand is never an activation and never reaches the shipped default path");
		Check(!ReferenceEquals(BroadTestMappingSet.RxEntries, R187237OpcodeTable.ApprovedRxEntries),
			"F04 the broad table is a separate set object from the authorized record");

		Check(_census.All(c => c.Subject.IndexOf("user:", StringComparison.OrdinalIgnoreCase) < 0),
			"F05 no subject in the census carries a \"user:\" marker across " + _census.Count + " subjects");
		Check(_census.All(c => c.CsvName.StartsWith("eServer", StringComparison.Ordinal) || c.CsvName.StartsWith("eRoom", StringComparison.Ordinal)
			|| c.CsvName == "?"),
			"F06 every csv_name_at_wire is an opcode name or \"?\", never free text that could carry an identifier");

		int demandRows = Source(BroadSource).Replace("\r\n", "\n").Split('\n')
			.Count(l => !l.TrimStart().StartsWith("//", StringComparison.Ordinal)
				&& System.Text.RegularExpressions.Regex.IsMatch(l, @"new KeyValuePair<ushort, ushort>\(\s*\d+\s*,\s*\d+\s*\)"));
		// Re-pinned at the Task 14 live-findings delivery: the shipped table carries a 7th TX demand
		// (logical 1408 -> wire 716, eServer_ITEM_ONOFF_ACK, reports/Task14/Task14_Live_Findings_Stabilization.md
		// §5). Task 14.8 then shipped three item answers on their client numbers (cube 676 -> 1685, costume
		// bookmark 221 -> 737, experience 140 -> 1332), the trade-window request (C->S 1648 -> logical 351,
		// eServer_EXCHANGE_SYSTEM_EXCHANGE_REQ) and, at its BUG-1 trace, the warehouse list answer
		// (logical 993 -> wire 2040). The point of the count is "and no more", so it moves
		// only when a demand is actually shipped.
		Check(demandRows == 15, "F07 " + BroadSource + " declares fifteen literal demand rows (4 RX + 11 TX) and no more (" + demandRows + ")");

		if (File.Exists(Path.Combine(_repoRoot, Register)))
		{
			Check(new StreamReader(Path.Combine(_repoRoot, Register)).BaseStream.Length > 0,
				"F08 the retained register " + Register + " is present and non-empty; this suite reads its census, never the register itself");
		}
		else
		{
			Check(true, "F08 the retained register is not in this checkout; the census artifact is judged as shipped");
		}
	}

	private static void Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine();
			Console.WriteLine("TASK 14.3/14.4 LOBBY SYSTEMS ACCEPTANCE FAILED: 1 of 1 checks");
			Environment.Exit(1);
			return;
		}
		_repoRoot = Directory.GetCurrentDirectory();
		if (!File.Exists(Path.Combine(_repoRoot, BroadSource)))
		{
			Console.WriteLine("FATAL: run this from the repository root; " + BroadSource + " is not where it should be");
			Environment.Exit(2);
			return;
		}
		if (!File.Exists(Path.Combine(_repoRoot, Census)))
		{
			Console.WriteLine("FATAL: " + Census + " is missing; sections D-E have nothing to measure.");
			Console.WriteLine("       regenerate with: node " + CensusTool + " bin/Logs/Agent/opcodes_seen.tsv " + Census);
			Environment.Exit(2);
			return;
		}
		try
		{
			ReadCensus();
			SectionA();
			SectionB();
			SectionC();
			SectionD();
			SectionE();
			SectionF();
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
			? string.Format("TASK 14.3/14.4 LOBBY SYSTEMS ACCEPTANCE PASSED ({0} checks)", _checks)
			: string.Format("TASK 14.3/14.4 LOBBY SYSTEMS ACCEPTANCE FAILED: {0} of {1} checks", _failed, _checks));
	Console.WriteLine("NOTE: synthetic verification only. It proves the item-attribute request and the check-in reply are now routed, that the");
		Console.WriteLine("      displaced rivals had no traffic on the side that lets them fire, that the farm pair is refused by the resolver's own");
		Console.WriteLine("      chain invariant rather than by choice, and what each claim measures in the retained corpus. It does NOT prove the");
		Console.WriteLine("      check-in panel renders, that attributes display, or that the farm loads — those need the owner's live session.");
		Environment.Exit(_failed == 0 ? 0 : 1);
	}
}

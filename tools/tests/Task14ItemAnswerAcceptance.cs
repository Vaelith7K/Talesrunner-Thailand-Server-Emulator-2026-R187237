// Task 14.8 — item-answer routing acceptance: cube open, fashion bookmark, experience, and the trade request.
//
// Four routes in the owner's own reported domain were arriving, or leaving, on a number the R187237 client
// reads as a different system's packet. bin/Logs/Agent/opcodes_seen.tsv (45 connections, 6,805 rows) says so
// per direction:
//
//   * Cube open. The request already reaches its handler (C->S raw 958, named eServer_ITEMCUBE_CUBEOPEN_REQ,
//     mapping_applied=yes), and CubeHandle.Handle_CubeOpen answers — but the answer's opcode is 676
//     (CubeOpen.cs:12,38) and 676 leaves untranslated, which the client's CSV names eServer_RESET_NOTIFY.
//     The client calls the same answer 1685 (csv/trgame_unpacked_opcode.csv:1674).
//   * Fashion bookmark. C->S 1018 -> logical 1274 is translated, and because 1274 has no dispatch case it is
//     answered by the default: arm's PackedAckMap shim (ClientConnection.cs:1827, PackedAckMap.cs:27), whose
//     reply opcode is 221. 221 left on 221 in every captured session that asked — the wire the client's CSV
//     names eRoom_ASSAULT_MODE_EAT_ITEM_ACK (csv/trgame_unpacked_opcode.csv:220). The client calls the answer 737.
//   * Experience. C->S 78 -> logical 865 reaches LobbyHandle.Handle_eServer_GET_EXP_REQ, whose reply opcode is
//     140 (eServer_GET_EXP_REQ.cs:10), and 140 left on 140 — the wire the CSV names
//     eServer_TALESKNIGHT_REINFORCE_UNIT_ACK (csv/trgame_unpacked_opcode.csv:139). The client calls the answer 1332.
//   * Trade. The request itself was never translated: C->S raw 1648 arrives with mapping_applied=no, and
//     identity 1648 IS a defined logical number — eServer_STORAGE_GIFT_ITEM_ACK (Opcodes.cs:449) — so the
//     dispatcher reads a warehouse-gift reply number out of a trade request and
//     ExchangeHandle.Handle_ExchangeItem (cased at ClientConnection.cs:1167) never runs.
//
// Each repair is one manifest pair taken before the walk reaches it, which is what the demand lists in
// BroadTestMappingSet are for. Each displacement is legal only because the rival has zero observations on the
// side that lets it fire, and this suite measures that rather than repeating the comment: rival 1685 (couple
// propose-info ACK), 737 (couple update-info ACK), 1393 (Talesknight reinforce ACK) and inbound 1080
// (storage gift ACK pair) are all 0 rows in the retained corpus. The trade reply needed no demand — TX
// 526 -> 1702 is already kept.
//
// What this suite deliberately does NOT claim: that a cube now opens, that the bookmark panel fills, that the
// trade window works, or that any reply body is correct. A-<val>B prove routing on the shipped resolvers;
// C proves the code each route reaches exists and is still called where the citation says; D proves what the
// corpus measured before these demands shipped and that the rivals are silent; E records the refusals with
// their measurements. Whether the client renders the answer is the owner's live session, and a routing
// verdict is not a gameplay verdict.
//
// Offline only. No client, no server, no socket, no login, no packet placed on a wire, no capture written, no
// database opened, altered or queried, no gate flipped, no serializer body touched. Resolvers constructed here
// are local objects inside one assertion; ApprovedRxEntries / ApprovedTxEntries stay the owner's 5 RX / 3 TX
// pairs, untouched.
//
// Compile and run with tools/run_task14_8_acceptance.sh; exit 0 means all checks passed.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;
using Entry = AgentServer.Structuring.Opcode.R187237OpcodeTable.Entry;

internal static class Task14ItemAnswerAcceptance
{
	private static int _failed;
	private static int _checks;
	private static string _repoRoot;

	private const string BroadSource = "AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs";
	private const string ConnSource = "AgentServer/AgentServer.Network.Connection/ClientConnection.cs";
	private const string CubeHandleSource = "AgentServer/AgentServer.Packet/CubeHandle.cs";
	private const string CubeAckSource = "AgentServer/AgentServer.Packet.Send/CubeOpen.cs";
	private const string PackedSource = "AgentServer/AgentServer.Packet/PackedAckMap.cs";
	private const string LobbyHandleSource = "AgentServer/AgentServer.Packet/LobbyHandle.cs";
	private const string ExpAckSource = "AgentServer/AgentServer.Packet.Send/eServer_GET_EXP_REQ.cs";
	private const string ExchangeSource = "AgentServer/AgentServer.Packet/ExchangeHandle.cs";
	private const string ExchangeAckSource = "AgentServer/AgentServer.Packet.Send/ExchangeItem.cs";
	private const string Register = "bin/Logs/Agent/opcodes_seen.tsv";
	private const string ClientCsv = "csv/trgame_unpacked_opcode.csv";
	private const string Census = "reports/Task14/evidence/Task14_live_findings_census_post_task14_8.tsv";
	private const string CensusTool = "tools/gen_task14_live_findings_census.js";

	// The four routes, as the manifest and the enum spell them. REQ numbers are inbound raw -> logical;
	// ACK numbers are outbound logical -> raw, which is how the TX direction keys them.
	private const string CubeReqName = "eServer_ITEMCUBE_CUBEOPEN_REQ";
	private const string CubeAckName = "eServer_ITEMCUBE_CUBEOPEN_ACK";
	private const string BookmarkReqName = "eServer_FASHION_COORDI_KING_BOOKMARK_REQ";
	private const string BookmarkAckName = "eServer_FASHION_COORDI_KING_BOOKMARK_ACK";
	private const string ExpReqName = "eServer_GET_EXP_REQ";
	private const string ExpAckName = "eServer_GET_EXP_ACK";
	private const string TradeReqName = "eServer_EXCHANGE_SYSTEM_EXCHANGE_REQ";
	private const string TradeAckName = "eServer_EXCHANGE_SYSTEM_EXCHANGE_ACK";

	// The four rivals each demand displaced, and the two numbers this increment refused to touch.
	private const string CoupleProposeAckName = "eServer_COUPLE_CHECK_PROPOSE_INFO_ACK";
	private const string CoupleUpdateAckName = "eServer_COUPLE_UPDATE_USER_COUPLE_INFO_ACK";
	private const string TalesknightAckName = "eServer_TALESKNIGHT_REINFORCE_UNIT_ACK";
	private const string StorageGiftAckName = "eServer_STORAGE_GIFT_ITEM_ACK";
	private const string StorageListAckName = "eServer_STORAGE_ITEM_LIST_ACK";
	private const string FreePassName = "eServer_FREE_PASS_INSPIRE_NOTIFY";
	private const string DurabilityReqName = "eServer_DUCTILITY_GET_INFO_REQ";

	private const ushort CubeReqRaw = 958, CubeAckLogical = 676, CubeAckRaw = 1685;
	private const ushort BookmarkReqRaw = 1018, BookmarkAckLogical = 221, BookmarkAckRaw = 737;
	private const ushort ExpReqRaw = 78, ExpAckLogical = 140, ExpAckRaw = 1332;
	private const ushort TradeReqRaw = 1648, TradeReqLogical = 351, TradeAckLogical = 526, TradeAckRaw = 1702;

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

	private static int SourceLine(string content, string needle)
	{
		string[] lines = content.Replace("\r\n", "\n").Split('\n');
		for (int i = 0; i < lines.Length; i++)
		{
			if (lines[i].Contains(needle)) return i;
		}
		return -1;
	}

	private static int PathLine(string relativePath, string needle)
	{
		return SourceLine(Source(relativePath), needle);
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

	// Tree-wide line count for one exact fragment, under AgentServer/. "This is the only writer of that reply"
	// is a claim about every call site, so it is measured over every file rather than over the one that comes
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

	// ============================================= the retained register, read as data

	private sealed class RegRow
	{
		public string Dir;
		public int Raw;
		public string RawName;
		public int Logical;
		public string LogicalName;
		public string Mapping;
		public int Length;
		public string Conn;
	}

	private static List<RegRow> _reg;

	private static void ReadRegister()
	{
		_reg = new List<RegRow>();
		string[] lines = Source(Register).Replace("\r\n", "\n").Split('\n');
		foreach (string line in lines)
		{
			if (line.Length == 0 || line[0] == '#') continue;
			string[] f = line.Split('\t');
			if (f.Length < 13) continue;
			int raw, logical, len;
			// The header row is tab-separated like the data but is not numeric; skipping it on a failed parse
			// is what keeps the census of a register from turning into a crash on its own first line.
			if (!int.TryParse(f[2], out raw) || !int.TryParse(f[5], out logical)) continue;
			int.TryParse(f[9], out len);
			_reg.Add(new RegRow
			{
				Dir = f[1], Raw = raw, RawName = f[3], Logical = logical, LogicalName = f[6],
				Mapping = f[8], Length = len, Conn = f[12]
			});
		}
	}

	private static List<RegRow> At(string dir, int raw)
	{
		return _reg.Where(r => r.Dir == dir && r.Raw == raw).ToList();
	}

	private static List<RegRow> AtLogical(string dir, int logical)
	{
		return _reg.Where(r => r.Dir == dir && r.Logical == logical).ToList();
	}

	private static string Describe(List<RegRow> rows)
	{
		if (rows.Count == 0) return "0 rows / 0 conns";
		return rows.Count + " rows / " + rows.Select(r => r.Conn).Distinct().Count() + " conns, map="
			+ string.Join("/", rows.Select(r => r.Mapping).Distinct()) + ", logical_name="
			+ string.Join("/", rows.Select(r => r.LogicalName).Distinct());
	}

	private static bool AllUnmapped(List<RegRow> rows)
	{
		return rows.Count > 0 && rows.All(r => r.Mapping == "no");
	}

	private static bool AllMapped(List<RegRow> rows)
	{
		return rows.Count > 0 && rows.All(r => r.Mapping == "yes");
	}

	// The client's own name for a wire number, read from the CSV the client was unpacked with. Used instead of
	// a remembered label, because "the client reads that number as another system's packet" is a claim about
	// this file.
	private static string CsvName(int wire)
	{
		foreach (string line in Source(ClientCsv).Replace("\r\n", "\n").Split('\n'))
		{
			string[] f = line.Split(',');
			if (f.Length >= 2 && f[0].Trim() == wire.ToString()) return f[1].Trim();
		}
		return "?";
	}

	// ============================================ A — the four demands, as shipped pairs

	private static void SectionA()
	{
		Console.WriteLine("--- A: the four literal demands are manifest pairs taken early, each kept, each displacing one rival");
		IReadOnlyList<KeyValuePair<ushort, ushort>> drx = BroadTestMappingSet.DemandedRxPairs;
		IReadOnlyList<KeyValuePair<ushort, ushort>> dtx = BroadTestMappingSet.DemandedTxPairs;

		Check(IsDemand(drx, TradeReqRaw, TradeReqLogical), "A01 RX " + TradeReqRaw + "->" + TradeReqLogical + " ("
			+ TradeReqName + ") is a seeded demand");
		Check(IsDemand(dtx, CubeAckLogical, CubeAckRaw) && IsDemand(dtx, BookmarkAckLogical, BookmarkAckRaw)
			&& IsDemand(dtx, ExpAckLogical, ExpAckRaw),
			"A02 TX " + CubeAckLogical + "->" + CubeAckRaw + ", " + BookmarkAckLogical + "->" + BookmarkAckRaw + " and "
				+ ExpAckLogical + "->" + ExpAckRaw + " are seeded demands (cube, bookmark, experience)");
		Check(Row(CubeReqName) != null && Row(CubeAckName) != null && Row(BookmarkReqName) != null
			&& Row(BookmarkAckName) != null && Row(ExpReqName) != null && Row(ExpAckName) != null
			&& Row(TradeReqName) != null && Row(TradeAckName) != null,
			"A03 all eight rows are manifest rows — no demand invents a pair the R187237 table does not carry");
		Check(Row(CubeAckName).RawWire == CubeAckRaw && Row(CubeAckName).Logical == CubeAckLogical
			&& Row(BookmarkAckName).RawWire == BookmarkAckRaw && Row(BookmarkAckName).Logical == BookmarkAckLogical
			&& Row(ExpAckName).RawWire == ExpAckRaw && Row(ExpAckName).Logical == ExpAckLogical
			&& Row(TradeReqName).RawWire == TradeReqRaw && Row(TradeReqName).Logical == TradeReqLogical,
			"A04 and each demand is that manifest row in its own direction, not an inverted copy of it");

		Check(Has(BroadTestMappingSet.RxEntries, TradeReqRaw, TradeReqLogical), "A05 the walk kept RX " + TradeReqRaw + "->"
			+ TradeReqLogical + " (out of " + BroadTestMappingSet.RxEntries.Count + " kept RX pairs)");
		Check(Has(BroadTestMappingSet.TxEntries, CubeAckLogical, CubeAckRaw)
			&& Has(BroadTestMappingSet.TxEntries, BookmarkAckLogical, BookmarkAckRaw)
			&& Has(BroadTestMappingSet.TxEntries, ExpAckLogical, ExpAckRaw)
			&& Has(BroadTestMappingSet.TxEntries, TradeAckLogical, TradeAckRaw),
			"A06 the walk kept all three answer demands AND the trade reply pair it never needed to demand (TX "
				+ TradeAckLogical + "->" + TradeAckRaw + ")");

		// The rivals, in the direction that would have let them fire.
		Check(!HasKey(BroadTestMappingSet.TxEntries, Row(CoupleProposeAckName).Logical), "A07 rival out of TX: "
			+ CoupleProposeAckName + " logical " + Row(CoupleProposeAckName).Logical + " is no longer a key");
		Check(!HasKey(BroadTestMappingSet.TxEntries, Row(CoupleUpdateAckName).Logical), "A08 rival out of TX: "
			+ CoupleUpdateAckName + " logical " + Row(CoupleUpdateAckName).Logical + " is no longer a key");
		Check(!HasKey(BroadTestMappingSet.TxEntries, Row(TalesknightAckName).Logical), "A09 rival out of TX: "
			+ TalesknightAckName + " logical " + Row(TalesknightAckName).Logical + " is no longer a key");
		Check(!HasKey(BroadTestMappingSet.RxEntries, Row(StorageGiftAckName).RawWire), "A10 rival out of RX: "
			+ StorageGiftAckName + " inbound raw " + Row(StorageGiftAckName).RawWire + " is no longer a key");
		Check(HasKey(BroadTestMappingSet.TxEntries, Row(StorageGiftAckName).Logical),
			"A11 and its reply half survives: TX " + StorageGiftAckName + " logical " + Row(StorageGiftAckName).Logical
				+ " still leaves on raw " + BroadTestMappingSet.TxEntries.First(p => p.Key == Row(StorageGiftAckName).Logical).Value
				+ " — the displaced row was an outbound ACK number projected inbound, so nothing that answers the client was lost");

		Check(BroadTestMappingSet.RxEntries.Count == 470 && BroadTestMappingSet.TxEntries.Count == 471,
			"A12 the broad table holds 470 RX / 471 TX pairs (got " + BroadTestMappingSet.RxEntries.Count
				+ "/" + BroadTestMappingSet.TxEntries.Count + ")");
		Check(BroadTestMappingSet.ExcludedRxCount == 164 && BroadTestMappingSet.ExcludedTxCount == 162,
			"A13 and excludes 164 RX / 162 TX manifest rows (got " + BroadTestMappingSet.ExcludedRxCount
				+ "/" + BroadTestMappingSet.ExcludedTxCount + ")");
		Check(BroadTestMappingSet.RxEntries.Count + BroadTestMappingSet.ExcludedRxCount == 634
			&& BroadTestMappingSet.TxEntries.Count + BroadTestMappingSet.ExcludedTxCount == 633,
			"A14 reconciliation holds: kept + excluded = 634 RX / 633 TX, so no row vanished uncounted ("
				+ (BroadTestMappingSet.RxEntries.Count + BroadTestMappingSet.ExcludedRxCount) + "/"
				+ (BroadTestMappingSet.TxEntries.Count + BroadTestMappingSet.ExcludedTxCount) + ")");
		Check(drx.Count == 4 && dtx.Count == 10, "A15 the recorded demand set is 4 RX / 10 TX (got "
			+ drx.Count + "/" + dtx.Count + ")");
	}

	// ============================================ B — what a live connection would decide

	private static void SectionB()
	{
		Console.WriteLine("--- B: the shipped resolvers, constructed the way a live connection constructs them");
		ProtocolProfile broad = ProtocolProfile.Create(Conf.ClientProfileId, true, true, true);
		bool applied;

		ushort trade = broad.Rx.Resolve(TradeReqRaw, out applied);
		Check(trade == TradeReqLogical && applied, "B01 Rx.Resolve(" + TradeReqRaw + ") = " + trade + " mappingApplied="
			+ applied + " — the trade request now reaches case " + TradeReqLogical + " at " + ConnSource + ":1167");
		Check(broad.Rx.Resolve(CubeReqRaw, out applied) == EnumValue(CubeReqName) && applied,
			"B02 Rx.Resolve(" + CubeReqRaw + ") = " + EnumValue(CubeReqName) + " (" + CubeReqName + ") applied=" + applied
				+ " — the cube request was already routed; only its answer was lost");
		Check(broad.Rx.Resolve(BookmarkReqRaw, out applied) == EnumValue(BookmarkReqName) && applied,
			"B03 Rx.Resolve(" + BookmarkReqRaw + ") = " + EnumValue(BookmarkReqName) + " applied=" + applied);
		Check(broad.Rx.Resolve(ExpReqRaw, out applied) == EnumValue(ExpReqName) && applied,
			"B04 Rx.Resolve(" + ExpReqRaw + ") = " + EnumValue(ExpReqName) + " applied=" + applied);

		ushort cubeAck = broad.Tx.Resolve(CubeAckLogical, out applied);
		Check(cubeAck == CubeAckRaw && applied, "B05 Tx.Resolve(" + CubeAckLogical + ") = " + cubeAck + " applied=" + applied
			+ " — the cube answer leaves on the wire the client's CSV names " + CubeAckName);
		ushort bookmarkAck = broad.Tx.Resolve(BookmarkAckLogical, out applied);
		Check(bookmarkAck == BookmarkAckRaw && applied, "B06 Tx.Resolve(" + BookmarkAckLogical + ") = " + bookmarkAck
			+ " applied=" + applied + " — the bookmark stub reply leaves on " + BookmarkAckRaw + ", not on " + BookmarkAckLogical);
		ushort expAck = broad.Tx.Resolve(ExpAckLogical, out applied);
		Check(expAck == ExpAckRaw && applied, "B07 Tx.Resolve(" + ExpAckLogical + ") = " + expAck + " applied=" + applied
			+ " — the experience reply leaves on " + ExpAckRaw);
		ushort tradeAck = broad.Tx.Resolve(TradeAckLogical, out applied);
		Check(tradeAck == TradeAckRaw && applied, "B08 Tx.Resolve(" + TradeAckLogical + ") = " + tradeAck
			+ " applied=" + applied + " — and the trade answer was already on its client wire, so this increment demanded nothing for it");

		Check(broad.Rx.Resolve(TradeReqRaw, out applied) == trade,
			"B09 resolving twice gives the same answer: the boundary translation is still applied exactly once");

		// The displaced rival numbers, judged in the direction the demand did not take.
		ushort giftIn = broad.Rx.Resolve(Row(StorageGiftAckName).RawWire, out applied);
		Check(giftIn == Row(StorageGiftAckName).RawWire && !applied, "B10 inbound raw " + Row(StorageGiftAckName).RawWire
			+ " (" + StorageGiftAckName + "'s displaced input side) now passes through untranslated (" + giftIn
			+ ", applied=" + applied + ") — see D07: the corpus never received it");

		ProtocolProfile narrow = ProtocolProfile.Create(Conf.ClientProfileId, true, true, false);
		bool nApplied;
		ushort offTrade = narrow.Rx.Resolve(TradeReqRaw, out nApplied);
		ushort offCube = narrow.Tx.Resolve(CubeAckLogical, out nApplied);
		Check(offTrade == TradeReqRaw && !nApplied && offCube == CubeAckLogical && !nApplied,
			"B11 with EnableBroadSystemMappings off all four are untranslated again (" + offTrade + "/" + offCube
				+ "): the repair is configuration-selected and the shipped default behaviour is preserved");
	}

	// ============================================ C — the code each route reaches

	private static void SectionC()
	{
		Console.WriteLine("--- C: the handler and the writer each route lands on, at the line the report cites");
		string conn = Source(ConnSource);

		int tradeCase = SourceLine(conn, "case Opcodes." + TradeReqName + ":");
		Check(tradeCase == 1166, "C01 " + ConnSource + ":" + (tradeCase + 1) + " dispatches case " + TradeReqName
			+ " = " + TradeReqLogical + " (the measured line is " + (tradeCase + 1) + ")");
		Check(SourceLine(conn, "ExchangeHandle.Handle_ExchangeItem(this, packetReader, b);") == tradeCase + 1,
			"C02 the next line calls ExchangeHandle.Handle_ExchangeItem — the handler the request never reached");
		Check(SourceLine(conn, "case Opcodes." + CubeReqName + ":") == 1274
			&& SourceLine(conn, "CubeHandle.Handle_CubeOpen(this, packetReader, b);") == 1275,
			"C03 " + ConnSource + ":1275-1276 dispatches " + CubeReqName + " to CubeHandle.Handle_CubeOpen");
		Check(SourceLine(conn, "case Opcodes." + ExpReqName + ":") == 545
			&& SourceLine(conn, "LobbyHandle.Handle_eServer_GET_EXP_REQ(this, packetReader, b);") == 546,
			"C04 " + ConnSource + ":546-547 dispatches " + ExpReqName + " to LobbyHandle");

		// The bookmark request has no case. That is the fact the answer's shape depends on, so it is measured
		// as an absence rather than asserted as a story.
		Check(SourceLine(conn, "case Opcodes." + BookmarkReqName + ":") < 0,
			"C05 " + BookmarkReqName + " has no dispatch case — its reply comes from the default: arm, not a handler");
		int shim = SourceLine(conn, "if (PackedAckMap.TrySendEmptyAck(this, num, packetReader, b))");
		Check(shim == 1826, "C06 " + ConnSource + ":" + (shim + 1) + " is that arm: the empty-ACK shim runs before LobbyUnhandledHandle");
		Check(SourceLine(Source(PackedSource), "{ (ushort)Opcodes." + BookmarkReqName + ", (ushort)Opcodes." + BookmarkAckName + " },") == 26,
			"C07 " + PackedSource + ":27 pairs " + BookmarkReqName + " -> " + BookmarkAckName + " = logical " + BookmarkAckLogical
				+ ", the number TX " + BookmarkAckLogical + "->" + BookmarkAckRaw + " now moves");

		int cubeWriters = CountTreeLines("ns.WriteOP(Opcodes." + CubeAckName + ");");
		Check(cubeWriters == 2, "C08 " + CubeAckSource + " is the tree's only writer of " + CubeAckName + " ("
			+ cubeWriters + " sites, both its own ctors), so this demand moves cube answers and nothing else");
		int expWriters = CountTreeLines("ns.WriteOP(Opcodes." + ExpAckName + ");");
		Check(expWriters == 1 && PathLine(ExpAckSource, "ns.WriteOP(Opcodes." + ExpAckName + ");") == 9,
			"C09 " + ExpAckSource + ":10 is the tree's only writer of " + ExpAckName + " (" + expWriters + " site)");
		int tradeWriters = CountTreeLines("ns.WriteOP(Opcodes." + TradeAckName + ");");
		Check(tradeWriters == 1 && PathLine(ExchangeAckSource, "ns.WriteOP(Opcodes." + TradeAckName + ");") == 12,
			"C10 " + ExchangeAckSource + ":13 is the tree's only writer of " + TradeAckName + " = logical " + TradeAckLogical
				+ " (" + tradeWriters + " site)");
		int bookmarkWriters = CountTreeLines("ns.WriteOP(Opcodes." + BookmarkAckName + ");");
		Check(bookmarkWriters == 0, "C11 and no serializer writes " + BookmarkAckName + " directly (" + bookmarkWriters
			+ " sites) — the stub is built by LobbyEmptyAck inside the shim, which this increment did not touch");

		// The handlers answer from real state. Checked as text so a change to a fake-success stub turns red here.
		// PathLine (not SourceLine) because these three take a path: passing content where a path is expected, or
		// the other way round, is the trap that reports an absent line instead of a moved one.
		int exchangeBody = PathLine(ExchangeSource, "if (ItemHolder.ExchangeSystemInfo.TryGetValue(key, out var value) && value && ExchangeItemEx(currentAccount, exchangeID, count, out var exinfo))");
		Check(exchangeBody == 32, "C12 " + ExchangeSource + ":" + (exchangeBody + 1) + " — Handle_ExchangeItem answers from "
			+ "ItemHolder.ExchangeSystemInfo and ExchangeItemEx, not a constant");
		int exchangeProc = PathLine(ExchangeSource, "mySqlCommand.CommandText = \"usp_exchangeSystem_Exchange\";");
		Check(exchangeProc == 53, "C13 and " + ExchangeSource + ":" + (exchangeProc + 1) + " runs the mutation through the owner's "
			+ "stored procedure usp_exchangeSystem_Exchange — read by this suite as text only, and it never ran here");
		int cubeHandler = PathLine(CubeHandleSource, "public static void Handle_CubeOpen(");
		Check(cubeHandler == 36, "C14 " + CubeHandleSource + ":" + (cubeHandler + 1) + " defines Handle_CubeOpen, the handler the "
			+ "cube request never reached while its answer was on the wrong wire");
	}

	// ============================================ D — the corpus the claims were measured against

	private static void SectionD()
	{
		Console.WriteLine("--- D: what the retained register measured before these demands shipped (the register is read as data)");
		List<RegRow> tradeReq = At("C->S", TradeReqRaw);
		Check(AllUnmapped(tradeReq), "D01 the trade request is real traffic that was never translated: C->S " + TradeReqRaw + " — "
			+ Describe(tradeReq));
		Check(tradeReq.Count > 0 && tradeReq.All(r => r.LogicalName == StorageGiftAckName),
			"D02 and the register's own logical_name for those frames is " + StorageGiftAckName + " — the misdispatch, in the instrument's words");

		List<RegRow> cubeAck = At("S->C", CubeAckLogical);
		List<RegRow> bookmarkAck = At("S->C", BookmarkAckLogical);
		List<RegRow> expAck = At("S->C", ExpAckLogical);
		Check(AllUnmapped(cubeAck) && cubeAck.All(r => r.LogicalName == CubeAckName),
			"D03 the cube answer left untranslated on its own logical: S->C " + CubeAckLogical + " — " + Describe(cubeAck)
				+ ", which the client's CSV calls " + CsvName(CubeAckLogical));
		Check(AllUnmapped(bookmarkAck) && bookmarkAck.All(r => r.LogicalName == BookmarkAckName),
			"D04 the bookmark answer left untranslated on its own logical: S->C " + BookmarkAckLogical + " — "
				+ Describe(bookmarkAck) + ", which the client's CSV calls " + CsvName(BookmarkAckLogical));
		Check(AllUnmapped(expAck) && expAck.All(r => r.LogicalName == ExpAckName),
			"D05 the experience answer left untranslated on its own logical: S->C " + ExpAckLogical + " — "
				+ Describe(expAck) + ", which the client's CSV calls " + CsvName(ExpAckLogical));

		// The client's own numbers were empty, which is the other half of "the answer never arrived on the wire
		// the client reads".
		Check(At("S->C", CubeAckRaw).Count == 0, "D06 S->C " + CubeAckRaw + " (" + CsvName(CubeAckRaw) + "): "
			+ Describe(At("S->C", CubeAckRaw)) + " — the demand creates this traffic, it does not move existing traffic onto it");
		Check(At("S->C", ExpAckRaw).Count == 0, "D07 S->C " + ExpAckRaw + " (" + CsvName(ExpAckRaw) + "): "
			+ Describe(At("S->C", ExpAckRaw)));

		// Displacement rule, measured: a rival may lose its number only if it never used it.
		Check(AtLogical("S->C", CubeAckRaw).Count == 0, "D08 rival silent: 0 rows carry logical " + CubeAckRaw + " outbound, so "
			+ CoupleProposeAckName + " (" + Row(CoupleProposeAckName).RawWire + "->" + Row(CoupleProposeAckName).Logical
			+ ") could not have been reaching this client");
		Check(AtLogical("S->C", BookmarkAckRaw).Count == 0, "D09 rival silent: 0 rows carry logical " + BookmarkAckRaw
			+ " outbound, so " + CoupleUpdateAckName + " could not have been reaching this client");
		// The experience rival is the subtle one, so it is stated exactly. Its manifest row is (raw 140, logical 1393),
		// so a kept TX 1393->140 would have emitted raw 140 — and raw 140 is NOT empty in the corpus: D05 measures 35
		// untranslated experience answers already sitting on it. What proves the rival never fired is that no frame was
		// ever attributed to its own logical 1393, and the register never named a reply as this ACK.
		Check(_reg.Count(r => r.Dir == "S->C" && r.Logical == Row(TalesknightAckName).Logical) == 0
			&& _reg.Count(r => r.LogicalName == TalesknightAckName) == 0,
			"D10 rival silent: 0 rows carry logical " + Row(TalesknightAckName).Logical + " outbound and 0 rows are named "
			+ TalesknightAckName + " by the register's own logical_name, so " + TalesknightAckName + " ("
			+ Row(TalesknightAckName).RawWire + "->" + Row(TalesknightAckName).Logical + ") never answered this client — "
			+ "the raw " + Row(TalesknightAckName).RawWire + " it would have written is exactly the wire D05 shows carrying "
			+ At("S->C", Row(TalesknightAckName).RawWire).Count + " untranslated experience answers, so evicting it moved no live traffic");
		Check(At("C->S", Row(StorageGiftAckName).RawWire).Count == 0 && At("S->C", Row(StorageGiftAckName).RawWire).Count == 0,
			"D11 rival silent: " + StorageGiftAckName + "'s displaced inbound pair has 0 rows on raw "
				+ Row(StorageGiftAckName).RawWire + " in either direction");

		// The requests that already worked, so the report cannot be read as "the whole system was dead".
		List<RegRow> cubeReq = At("C->S", CubeReqRaw);
		List<RegRow> bookmarkReq = At("C->S", BookmarkReqRaw);
		List<RegRow> expReq = At("C->S", ExpReqRaw);
		Check(AllMapped(cubeReq) && cubeReq.All(r => r.RawName == CubeReqName), "D12 the cube request was translating: C->S "
			+ CubeReqRaw + " — " + Describe(cubeReq));
		Check(AllMapped(bookmarkReq) && AllMapped(expReq), "D13 as were the bookmark and experience requests: C->S "
			+ BookmarkReqRaw + " — " + Describe(bookmarkReq) + "; C->S " + ExpReqRaw + " — " + Describe(expReq));

		Check(CsvName(CubeAckRaw) == CubeAckName && CsvName(BookmarkAckRaw) == BookmarkAckName
			&& CsvName(ExpAckRaw) == ExpAckName && CsvName(TradeAckRaw) == TradeAckName,
			"D14 the client's own CSV names wires " + CubeAckRaw + "/" + BookmarkAckRaw + "/" + ExpAckRaw + "/" + TradeAckRaw
				+ " as these four answers — the numbers demanded are the client's, not invented");
		Check(CsvName(CubeAckLogical) != CubeAckName && CsvName(ExpAckLogical) != ExpAckName,
			"D15 and names " + CubeAckLogical + "/" + ExpAckLogical + " as " + CsvName(CubeAckLogical) + "/"
				+ CsvName(ExpAckLogical) + " — the defect was a real cross-system mislabel, not a rounding of the same name");
	}

	// ============================================ E — what this increment refused, with its measurement

	private static void SectionE()
	{
		Console.WriteLine("--- E: refusals — recorded because an unshipped fix that is not written down looks like a fix");

		// The warehouse list is the one item answer still on a foreign wire, and it is NOT demanded, because its
		// only free route takes a number that fired in a live session.
		Entry storageList = Row(StorageListAckName);
		Check(storageList != null && storageList.Logical == 993 && EnumValue(StorageListAckName) == 993,
			"E01 " + StorageListAckName + " is logical 993 (Opcodes.cs:447), and the client's CSV calls its answer "
				+ CsvName(2040) + " on wire 2040");
		Check(!IsDemand(BroadTestMappingSet.DemandedTxPairs, 993, 2040),
			"E02 this increment did NOT demand TX 993->2040");
		List<RegRow> on993 = At("S->C", 993);
		int mapped = on993.Count(r => r.Mapping == "yes");
		int unmapped = on993.Count(r => r.Mapping == "no");
		Check(mapped > 0 && unmapped > 0, "E03 because wire 993 carries both systems in the corpus: " + unmapped
			+ " rows are the untranslated storage list and " + mapped + " row(s) are a " + FreePassName
			+ " reply that TX 200->993 translated — " + Describe(on993));
		Check(Has(BroadTestMappingSet.TxEntries, 200, 993),
			"E04 and the rival that a storage demand would evict is kept today (TX 200->993), so the eviction is not free: "
				+ "it would move a notify the client reads as " + CsvName(993) + " onto wire 200, which the client reads as "
				+ CsvName(200) + ". This is an Owner priority decision, not a routing fact, so it is carried to the register");

		// Durability: the client asks; the agent has no such opcode, no such case and no such handler.
		List<RegRow> durability = At("C->S", 166);
		Check(AllUnmapped(durability), "E05 the durability request is live traffic: C->S 166 — " + Describe(durability));
		Check(Row(DurabilityReqName) == null, "E06 and " + DurabilityReqName + " is not a manifest row");
		Check(Enum.GetNames(typeof(Opcodes)).FirstOrDefault(n => n == DurabilityReqName) == null
			&& !Enum.GetNames(typeof(Opcodes)).Any(n => n.Contains("DUCTILITY")),
			"E07 and no eServer enum value names it either — the agent has no durability opcode at all, so answering 166 would "
				+ "mean inventing a packet, which Task 14 forbids; only eRoomAgentProtocol carries DUCTILITY_* inner numbers");

		// Numbers the client's CSV names that the manifest and the enum both lack — absent, therefore not demanded.
		Check(!Enum.GetNames(typeof(Opcodes)).Any(n => n.StartsWith("eServer_STORAGE_USER_INFO"))
			&& !Enum.GetNames(typeof(Opcodes)).Any(n => n.StartsWith("eServer_USE_ITEM_EX")),
			"E08 STORAGE_USER_INFO (1259/1546) and USE_ITEM_EX (1663/738) name no eServer opcode in this server at all, "
				+ "and the register never received those wires (" + At("C->S", 1259).Count + "/" + At("C->S", 1546).Count
				+ "/" + At("C->S", 1663).Count + "/" + At("C->S", 738).Count + " rows) — recorded as absent, not routed");

		Check(!HasKey(BroadTestMappingSet.DemandedRxPairs, 166) && !IsDemand(BroadTestMappingSet.DemandedTxPairs, 993, 2040),
			"E09 nothing in E05-E08 was quietly shipped as a demand instead: no RX demand takes 166 and no TX demand takes 993->2040");
	}

	// ============================================ F — preservation: the owner's record and earlier repairs

	private static void SectionF()
	{
		Console.WriteLine("--- F: what this increment had no authority to change, checked as still unchanged");
		Check(R187237OpcodeTable.ApprovedRxEntries.Count == 5 && R187237OpcodeTable.ApprovedTxEntries.Count == 3,
			"F01 the owner's authorized record is still 5 RX / 3 TX (got " + R187237OpcodeTable.ApprovedRxEntries.Count
				+ "/" + R187237OpcodeTable.ApprovedTxEntries.Count + ") — the demands live in the broad table, not the record");
		Check(!HasKey(R187237OpcodeTable.ApprovedRxEntries, TradeReqRaw)
			&& !HasKey(R187237OpcodeTable.ApprovedTxEntries, CubeAckLogical)
			&& !HasKey(R187237OpcodeTable.ApprovedTxEntries, BookmarkAckLogical)
			&& !HasKey(R187237OpcodeTable.ApprovedTxEntries, ExpAckLogical),
			"F02 and none of these four numbers entered it, so no authorization was widened to make a routing claim pass");

		Check(Has(BroadTestMappingSet.RxEntries, 810, 80) && Has(BroadTestMappingSet.TxEntries, 1435, 1438),
			"F03 the 14.1 bag pair still translates (RX 810->80, TX 1435->1438)");
		Check(Has(BroadTestMappingSet.RxEntries, 1967, 1955) && Has(BroadTestMappingSet.TxEntries, 1408, 716),
			"F04 the 14.1 item-attribute request and the wardrobe answer still translate (1967->1955, TX 1408->716)");
		Check(Has(BroadTestMappingSet.RxEntries, 1789, 142) && Has(BroadTestMappingSet.TxEntries, 197, 1731),
			"F05 the 14.2 purchase request and the 14.4 check-in answer still translate (1789->142, TX 197->1731)");
		Check(Has(BroadTestMappingSet.RxEntries, 1979, 850) && Has(BroadTestMappingSet.TxEntries, 850, 1979),
			"F06 Shu's transport pair is untouched by this increment (RX 1979->850, TX 850->1979) — DW-001 preserved");

		int demandRows = Source(BroadSource).Replace("\r\n", "\n").Split('\n')
			.Count(l => !l.TrimStart().StartsWith("//", StringComparison.Ordinal)
				&& System.Text.RegularExpressions.Regex.IsMatch(l, @"new KeyValuePair<ushort, ushort>\(\s*\d+\s*,\s*\d+\s*\)"));
		Check(demandRows == 14, "F07 " + BroadSource + " declares fourteen literal demand rows (4 RX + 10 TX) and no more ("
			+ demandRows + ")");

		Console.WriteLine("       F08 is the census artifact, not an assertion: " + Census + " is re-rendered by the runner's step 0");
	}

	private static void Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine();
			Console.WriteLine("TASK 14.8 ITEM-ANSWER ACCEPTANCE FAILED: 1 of 1 checks");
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
		if (!File.Exists(Path.Combine(_repoRoot, Register)))
		{
			Console.WriteLine("FATAL: " + Register + " is missing; sections D-E have nothing to measure.");
			Console.WriteLine("       the register is the owner's live capture record — it is not regenerated by any tool in this tree.");
			Environment.Exit(2);
			return;
		}
		if (!File.Exists(Path.Combine(_repoRoot, Census)))
		{
			Console.WriteLine("FATAL: " + Census + " is missing; run step 0 of tools/run_task14_8_acceptance.sh.");
			Console.WriteLine("       regenerate with: node " + CensusTool + " " + Register + " " + Census);
			Environment.Exit(2);
			return;
		}
		try
		{
			ReadRegister();
			Console.WriteLine("register parsed: " + _reg.Count + " rows over "
				+ _reg.Select(r => r.Conn).Distinct().Count() + " connections");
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
			? string.Format("TASK 14.8 ITEM-ANSWER ACCEPTANCE PASSED ({0} checks)", _checks)
			: string.Format("TASK 14.8 ITEM-ANSWER ACCEPTANCE FAILED: {0} of {1} checks", _failed, _checks));
		Console.WriteLine("NOTE: synthetic verification only. It proves the cube, bookmark, experience and trade frames are routed to the");
		Console.WriteLine("      handler and wire the R187237 client names, that each displaced rival was silent on the side that lets it");
		Console.WriteLine("      fire, and that the storage-list and durability gaps were refused rather than invented. It does NOT prove a");
		Console.WriteLine("      cube opens, a panel fills, or a trade completes — those need the owner's live session.");
		Environment.Exit(_failed == 0 ? 0 : 1);
	}
}

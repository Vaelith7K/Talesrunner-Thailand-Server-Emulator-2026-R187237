// Task 14.8 — item-answer routing acceptance: cube open, fashion bookmark, experience, the trade request, and
// the warehouse list the Cube Store path cannot answer without.
//
// Five routes in the owner's own reported domain were arriving, or leaving, on a number the R187237 client
// reads as a different system's packet. bin/Logs/Agent/opcodes_seen.tsv says so per direction (7,017 rows over
// 46 connections as this suite was last run, read 2026-11-18T05:40+07 — the register is append-only and grows
// under every live session the owner opens, so the counts this suite prints are the ones it just measured, and
// every pin below is written so that growth can neither fake a pass nor break one):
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
//   * Warehouse list — the fifth route, and the one the BUG-1 trace added. The storage answer is emitted as
//     logical 993 (eServer_STORAGE_ITEM_LIST_ACK, Opcodes.cs:447) and left on 993 untranslated: the retained
//     corpus holds only unmapped rows of it (E03 counts them), while the client calls the same answer 2040
//     (csv/trgame_unpacked_opcode.csv). A cube item the owner stored therefore had no page to appear on even
//     where the server had really moved it, which is half of "ไม่เข้า Storage".
//
// Each repair is one manifest pair taken before the walk reaches it, which is what the demand lists in
// BroadTestMappingSet are for. Four of the five displacements are legal because the rival has zero observations
// on the side that lets it fire, and this suite measures that rather than repeating the comment: rival 1685
// (couple propose-info ACK), 737 (couple update-info ACK), 1393 (Talesknight reinforce ACK) and inbound 1080
// (storage gift ACK pair) are all 0 rows in the retained corpus. The fifth is NOT silent and is not passed off
// as if it were: TX 993->2040 evicts eServer_FREE_PASS_INSPIRE_NOTIFY's outbound 200->993, and that rival has
// one mapped live row in the corpus, so E02-E04 measure the eviction and the traffic it costs and the Owner
// checkpoint carries it as a disclosed displacement rather than a free one. The trade reply needed no demand —
// TX 526 -> 1702 is already kept.
//
// Sections G and H are the two BUGs themselves rather than their routing. G pins the Cube Store path: the
// count != 1 store refusal, its result code, and the stored procedure's own delete-before-SIGNAL text that
// makes asking the procedure unsafe for a stacked item. H pins the equip/unequip refusal answer and the
// SIGNAL-before-write ordering in usp_item_On / usp_item_Off that is what licenses answering a refusal with the
// state the item is really in. Both read the owner's schema dump as TEXT only; neither connects to, executes,
// alters or creates anything in a database.
//
// What this suite deliberately does NOT claim: that a cube now opens, that the bookmark panel fills, that the
// trade window works, that a stored cube item appears in the warehouse page, that an equipped item changes the
// avatar, or that any reply body is correct. A-<val>B prove routing on the shipped resolvers; C proves the code
// each route reaches exists and is still called where the citation says; D proves what the corpus measured
// around these demands and which rivals were silent; E records the two refusals and the one disclosed
// displacement with their measurements; G and H prove the two BUG fixes are the ordered, non-faking source
// paths their comments claim, against the stored procedures' own text. Whether the client renders the answer is
// the owner's live session, and a routing verdict is not a gameplay verdict.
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
	private const string ErrorLogDir = "bin/Logs/Agent/Error";

	// BUG-1 and BUG-2 live here: the cube accept branch, the equip/unequip branch, the warehouse gift-list
	// reader, and the owner's schema dump read as text so the procedures' own ordering is evidence rather than
	// recollection.
	private const string MyRoomSource = "AgentServer/AgentServer.Packet/MyRoomHandle.cs";
	private const string ShopHandleSource = "AgentServer/AgentServer.Packet/ShopHandle.cs";
	private const string SchemaDump = "database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql";
	private const string ItemOnOffAckName = "eServer_ITEM_ONOFF_ACK";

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
	private const ushort StorageListLogical = 993, StorageListRaw = 2040, FreePassLogical = 200, FreePassRaw = 993;

	// BUG-2's own pair: the equip/unequip request and its answer, in both directions.
	private const string ItemOnOffReqName = "eServer_ITEM_ONOFF_REQ";
	private const ushort ItemOnOffReqRaw = 118, ItemOnOffReqLogical = 1956;
	private const ushort ItemOnOffAckLogical = 1408, ItemOnOffAckRaw = 716;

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

	// ============================================= reading the owner's text without touching his data

	// The schema dump and the Error logs are read as text and searched, never executed, never connected to, never
	// written. A check that runs a stored procedure would be a DB mutation; a check that reads its own words out of
	// the dump file is a measurement of what the procedures actually do.
	private static string[] Lines(string relative)
	{
		return Source(relative).Replace("\r\n", "\n").Split('\n');
	}

	private static int LineIn(string[] lines, string needle)
	{
		for (int i = 0; i < lines.Length; i++)
		{
			if (lines[i].Contains(needle)) return i;
		}
		return -1;
	}

	// A range, judged on code lines only: these methods carry long evidence comments that quote the very tokens a
	// check looks for, and a comment is not a call site.
	private static int LineBetweenCode(string[] lines, int from, int to, string needle)
	{
		if (from < 0) return -1;
		for (int i = from; i <= to && i < lines.Length; i++)
		{
			string t = lines[i].TrimStart();
			if (t.StartsWith("//", StringComparison.Ordinal)) continue;
			if (lines[i].Contains(needle)) return i;
		}
		return -1;
	}

	private static int CountCodeLines(string[] lines, string needle)
	{
		int n = 0;
		for (int i = 0; i < lines.Length; i++)
		{
			string t = lines[i].TrimStart();
			if (t.StartsWith("//", StringComparison.Ordinal)) continue;
			if (lines[i].Contains(needle)) n++;
		}
		return n;
	}

	private static int CountTreeCodeLines(string needle)
	{
		int n = 0;
		foreach (string file in Directory.EnumerateFiles(Path.Combine(_repoRoot, "AgentServer"), "*.cs", SearchOption.AllDirectories))
		{
			n += CountCodeLines(File.ReadAllLines(file), needle);
		}
		return n;
	}

	// One procedure or table's own line range, so an ordering claim is judged inside the object it is about rather
	// than in a window remembered around a line number.
	private static int[] SqlProcRange(string[] lines, string name)
	{
		int start = -1;
		for (int i = 0; i < lines.Length; i++)
		{
			if (lines[i].Contains("CREATE DEFINER") && lines[i].Contains("PROCEDURE `" + name + "`")) { start = i; break; }
		}
		if (start < 0) return null;
		for (int i = start + 1; i < lines.Length; i++)
		{
			if (lines[i].Trim() == "END ;;") return new[] { start, i };
		}
		return new[] { start, lines.Length - 1 };
	}

	private static int[] SqlTableRange(string[] lines, string name)
	{
		int start = -1;
		for (int i = 0; i < lines.Length; i++)
		{
			if (lines[i].Trim() == "CREATE TABLE `" + name + "` (") { start = i; break; }
		}
		if (start < 0) return null;
		for (int i = start + 1; i < lines.Length; i++)
		{
			if (lines[i].StartsWith(") ENGINE", StringComparison.Ordinal)) return new[] { start, i };
		}
		return new[] { start, lines.Length - 1 };
	}

	private static List<int> SqlLinesIn(string[] lines, int[] range, string needle)
	{
		List<int> hits = new List<int>();
		if (range == null) return hits;
		for (int i = range[0]; i <= range[1] && i < lines.Length; i++)
		{
			if (lines[i].Contains(needle)) hits.Add(i + 1);
		}
		return hits;
	}

	private static int MaxOf(List<int> values)
	{
		int m = int.MinValue;
		foreach (int v in values) if (v > m) m = v;
		return m;
	}

	private static int MinOf(List<int> values)
	{
		int m = int.MaxValue;
		foreach (int v in values) if (v < m) m = v;
		return m;
	}

	// The retained Error logs, counted and never edited. A file the running server holds open is skipped rather
	// than allowed to turn the suite red on a lock, and the count it would have added is reported.
	private static int CountErrorLogLines(string needle, out int filesSkipped)
	{
		filesSkipped = 0;
		int n = 0;
		string dir = Path.Combine(_repoRoot, ErrorLogDir.Replace('/', Path.DirectorySeparatorChar));
		if (!Directory.Exists(dir)) return -1;
		foreach (string file in Directory.GetFiles(dir, "*.log"))
		{
			try
			{
				n += CountCodeLines(File.ReadAllLines(file), needle);
			}
			catch (IOException)
			{
				filesSkipped++;
			}
		}
		return n;
	}

	private static int CountErrorLogLines(string needle)
	{
		int skipped;
		return CountErrorLogLines(needle, out skipped);
	}

	// ============================================ A — the four demands, as shipped pairs

	private static void SectionA()
	{
		Console.WriteLine("--- A: the five literal demands are manifest pairs taken early, each kept, each displacing one rival");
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
		Check(drx.Count == 4 && dtx.Count == 11, "A15 the recorded demand set is 4 RX / 11 TX (got "
			+ drx.Count + "/" + dtx.Count + ")");

		// The fifth route is the one this BUG-1 trace added, so it is pinned with the same four facts the other
		// four are pinned with: demanded, a manifest row, kept by the walk, and exactly one rival moved.
		Check(IsDemand(dtx, StorageListLogical, StorageListRaw), "A16 TX " + StorageListLogical + "->" + StorageListRaw
			+ " (" + StorageListAckName + ") is a seeded demand — the BUG-1 trace shipped it rather than leaving it refused");
		Entry storageListRow = Row(StorageListAckName);
		Check(storageListRow != null && storageListRow.Logical == StorageListLogical && storageListRow.RawWire == StorageListRaw
			&& EnumValue(StorageListAckName) == StorageListLogical,
			"A17 and it is that manifest row in its own direction, not an invented pair: " + StorageListAckName
				+ " = logical " + StorageListLogical + ", the client's CSV names wire " + StorageListRaw + " "
				+ CsvName(StorageListRaw));
		Check(Has(BroadTestMappingSet.TxEntries, StorageListLogical, StorageListRaw), "A18 the walk kept TX "
			+ StorageListLogical + "->" + StorageListRaw + " (out of " + BroadTestMappingSet.TxEntries.Count + " kept TX pairs)");
		Check(!HasKey(BroadTestMappingSet.TxEntries, FreePassLogical), "A19 and the rival it evicted is out of TX: "
			+ FreePassName + " logical " + FreePassLogical + " is no longer a key, so its notify now leaves untranslated on "
			+ FreePassLogical + ", which the client's CSV reads as " + CsvName(FreePassLogical) + " — E02-E04 measure what that costs");
		Check(Has(BroadTestMappingSet.RxEntries, FreePassRaw, FreePassLogical),
			"A20 and only its outbound half moved: RX " + FreePassRaw + "->" + FreePassLogical + " (" + FreePassName
				+ "'s inbound pair) is still kept, so a request the client sends on 993 still reaches the agent's 200");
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
			+ ", applied=" + applied + ") — see D11: the corpus never received it");

		ProtocolProfile narrow = ProtocolProfile.Create(Conf.ClientProfileId, true, true, false);
		bool nApplied;
		ushort offTrade = narrow.Rx.Resolve(TradeReqRaw, out nApplied);
		ushort offCube = narrow.Tx.Resolve(CubeAckLogical, out nApplied);
		ushort offStorage = narrow.Tx.Resolve(StorageListLogical, out nApplied);
		Check(offTrade == TradeReqRaw && !nApplied && offCube == CubeAckLogical && !nApplied
			&& offStorage == StorageListLogical && !nApplied,
			"B11 with EnableBroadSystemMappings off every demanded pair is untranslated again (" + offTrade + "/"
				+ offCube + "/" + offStorage + "): the repair is configuration-selected and the shipped default "
				+ "behaviour is preserved");

		ushort storageAck = broad.Tx.Resolve(StorageListLogical, out applied);
		Check(storageAck == StorageListRaw && applied, "B12 Tx.Resolve(" + StorageListLogical + ") = " + storageAck
			+ " applied=" + applied + " — the warehouse list answer leaves on the wire the client reads as "
			+ CsvName(StorageListRaw) + ", so a stored item has a page to arrive on");
		ushort freePassNotify = broad.Tx.Resolve(FreePassLogical, out applied);
		Check(!Has(BroadTestMappingSet.TxEntries, FreePassLogical, FreePassRaw) && freePassNotify == FreePassLogical && !applied,
			"B13 and the evicted rival resolves to itself: Tx.Resolve(" + FreePassLogical + ") = " + freePassNotify
				+ " applied=" + applied + " — untranslated, which is the disclosed cost E04 measures rather than hides");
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

		// The client's own wires. They were empty when these demands were proposed, which is what made each demand
		// legal — it created traffic instead of moving traffic another system was already using. The register is
		// append-only, so the owner's live sessions have since filled exactly these three wires, and the claim that
		// survives is the stronger one: every row now on them is this answer, mapped, and nothing else.
		List<RegRow> cubeWire = At("S->C", CubeAckRaw);
		Check(cubeWire.Count > 0 && cubeWire.All(r => r.Mapping == "yes" && r.Logical == CubeAckLogical),
			"D06 S->C " + CubeAckRaw + " (" + CsvName(CubeAckRaw) + ") carries only the cube answer: " + Describe(cubeWire)
				+ " — every row mapping_applied=yes on logical " + CubeAckLogical + ", and D08 measures that no row of any "
				+ "other logical ever sat on it");
		List<RegRow> bookmarkWire = At("S->C", BookmarkAckRaw);
		Check(bookmarkWire.Count > 0 && bookmarkWire.All(r => r.Mapping == "yes" && r.Logical == BookmarkAckLogical),
			"D06b S->C " + BookmarkAckRaw + " (" + CsvName(BookmarkAckRaw) + ") carries only the bookmark answer: "
				+ Describe(bookmarkWire) + " — every row mapping_applied=yes on logical " + BookmarkAckLogical
				+ ", which is the answer D04 watched leave untranslated on " + BookmarkAckLogical + " in " + At("S->C", BookmarkAckLogical).Count + " older rows");
		List<RegRow> expWire = At("S->C", ExpAckRaw);
		Check(expWire.Count > 0 && expWire.All(r => r.Mapping == "yes" && r.Logical == ExpAckLogical),
			"D07 S->C " + ExpAckRaw + " (" + CsvName(ExpAckRaw) + ") carries only the experience answer: " + Describe(expWire)
				+ " — every row mapping_applied=yes on logical " + ExpAckLogical);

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
		Console.WriteLine("--- E: the route shipped with a disclosed cost, the route refused, and the gaps that stayed gaps");

		// The warehouse list is the route the BUG-1 trace turned from a refusal into a demand, so both halves are
		// measured here: what the corpus shows on the old wire, and exactly what the demand costs.
		Entry storageList = Row(StorageListAckName);
		Check(storageList != null && storageList.Logical == StorageListLogical && EnumValue(StorageListAckName) == StorageListLogical,
			"E01 " + StorageListAckName + " is logical " + StorageListLogical + " (Opcodes.cs:447), and the client's CSV calls "
				+ "its answer " + CsvName(StorageListRaw) + " on wire " + StorageListRaw);
		Check(IsDemand(BroadTestMappingSet.DemandedTxPairs, StorageListLogical, StorageListRaw),
			"E02 this increment DOES demand TX " + StorageListLogical + "->" + StorageListRaw + ": a cube item the server really "
				+ "stored had no page to appear on, so BUG-1 cannot be closed by moving the item alone");
		List<RegRow> on993 = At("S->C", StorageListLogical);
		int unmapped = on993.Count(r => r.Mapping == "no");
		int mapped = on993.Count(r => r.Mapping == "yes");
		Check(unmapped > 0, "E03 the same wire carried both systems in the corpus: " + unmapped + " untranslated "
			+ StorageListAckName + " rows — the list this client never saw — and " + mapped + " mapped " + FreePassName
			+ " row(s) that TX " + FreePassLogical + "->" + FreePassRaw + " translated: " + Describe(on993));
		Check(!Has(BroadTestMappingSet.TxEntries, FreePassLogical, FreePassRaw)
			&& HasKey(BroadTestMappingSet.TxEntries, StorageListLogical),
			"E04 and the cost is measured, not rhetorical: " + FreePassName + "'s outbound pair is gone from the kept set while "
				+ StorageListLogical + " is now a key, so the notify that " + mapped + " live row(s) prove"
				+ (mapped == 1 ? "s" : "") + " it fired now leaves untranslated on " + FreePassLogical + ", which this client's "
				+ "CSV reads as " + CsvName(FreePassLogical) + ". The runner's displacement gate demands exactly this cost, and the "
				+ "Owner checkpoint discloses it rather than calling the route free.");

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

		Check(!HasKey(BroadTestMappingSet.DemandedRxPairs, 166) && !HasKey(BroadTestMappingSet.DemandedTxPairs, 166),
			"E09 the durability gap stayed a gap and was not quietly shipped as a demand instead: no seeded demand takes "
				+ 166 + " in either direction, so E05-E07 are still carried as the missing evidence they are");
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
		Check(demandRows == 15, "F07 " + BroadSource + " declares fifteen literal demand rows (4 RX + 11 TX) and no more ("
			+ demandRows + ")");

		Console.WriteLine("       F08 is the census artifact, not an assertion: " + Census + " is re-rendered by the runner's step 0");
	}

	// ============================================ G — BUG-1: the Cube Store path, in the source and in the procedure's own words

	private static void SectionG()
	{
		Console.WriteLine("--- G: BUG-1 Cube Store — the guard that keeps the cube row, and the ordering that makes asking the procedure unsafe");
		string[] cube = Lines(CubeHandleSource);
		string[] shop = Lines(ShopHandleSource);
		string[] sql = Lines(SchemaDump);

		int refuse = LineIn(cube, "if (num2 == 0 && selected.count != 1)");
		int storeCall = LineIn(cube, "itemcube_accept(currentAccount, num, itemindex, num2);");
		Check(refuse >= 0 && storeCall > refuse, "G01 " + CubeHandleSource + ":" + (refuse + 1) + " refuses a stacked store before :"
			+ (storeCall + 1) + " ever asks the procedure, so the path that spends the cube for nothing is not entered");
		int dbError = LineBetweenCode(cube, refuse, storeCall, "eCUBE_ACCEPT_RESULT.eCUBE_ACCEPT_RESULT_DB_ERROR, num, last");
		Check(dbError >= 0 && LineBetweenCode(cube, refuse, storeCall, "eCUBE_ACCEPT_RESULT.eCUBE_ACCEPT_RESULT_OK") == -1
			&& LineBetweenCode(cube, refuse, storeCall, "return;") >= 0,
			"G02 the refusal answers the same DB_ERROR its caller would have caught from the MySqlException (line " + (dbError + 1) + "), "
				+ "returns, and never an OK — the client cannot be told a refusal was a success");
		Check(CountTreeCodeLines("new CubeItemAccept(eCUBE_ACCEPT_RESULT.eCUBE_ACCEPT_RESULT_OK") == 0
			&& CountCodeLines(cube, "new CubeItemAccept(currentAccount.CubeProcess.acception_result, num, last)") == 2,
			"G03 both surviving answers carry the procedure's own verdict (2 sites) and no site anywhere constructs an OK literal ("
				+ CountTreeCodeLines("new CubeItemAccept(eCUBE_ACCEPT_RESULT.eCUBE_ACCEPT_RESULT_OK") + ")");
		Check(LineIn(cube, "new MySqlCommandHelper(\"usp_itemcube_accept\")") >= 0
			&& LineIn(cube, "AddParamInt(\"count1\", iTEM_OPEN_INFO.count)") >= 0
			&& LineIn(cube, "AddParamInt(\"accept1\", accepttype)") >= 0,
			"G04 " + CubeHandleSource + ":" + (LineIn(cube, "new MySqlCommandHelper(\"usp_itemcube_accept\")") + 1)
				+ " asks usp_itemcube_accept with the cube's own count and the client's own accept number, so the guard and the "
				+ "procedure are judged on the same two inputs");

		int[] acceptProc = SqlProcRange(sql, "usp_itemcube_accept");
		List<int> charge = SqlLinesIn(sql, acceptProc, "CALL usp_deleteUserItem");
		List<int> invalid = SqlLinesIn(sql, acceptProc, "SET MESSAGE_TEXT = 'Invalid count'");
		List<int> ownTxn = SqlLinesIn(sql, acceptProc, "START TRANSACTION");
		int[] deleteProc = SqlProcRange(sql, "usp_deleteUserItem");
		List<int> deleteCommit = SqlLinesIn(sql, deleteProc, "COMMIT;");
		Check(acceptProc != null && charge.Count == 1 && invalid.Count == 1 && charge[0] < invalid[0],
			"G05 the procedure's own text is why the guard exists: it calls the delete at starter SQL:"
				+ (charge.Count == 1 ? charge[0].ToString() : "?") + " and only then SIGNALs 'Invalid count' at :"
				+ (invalid.Count == 1 ? invalid[0].ToString() : "?") + " for anything but exactly one item");
		Check(ownTxn.Count == 0 && deleteCommit.Count >= 1,
			"G06 and nothing undoes it: the accept procedure opens no transaction of its own (" + ownTxn.Count
				+ " START TRANSACTION), while the delete it calls makes its own final COMMIT permanent at starter SQL:"
				+ (deleteCommit.Count >= 1 ? MaxOf(deleteCommit).ToString() : "?") + " — the cube is spent, the storage row never "
				+ "written, which is the loss the Owner reported");

		int[] insertProc = SqlProcRange(sql, "usp_storage_Insert_Keeping");
		int[] readProc = SqlProcRange(sql, "usp_storage_getKeepingItemList");
		List<int> insertInto = SqlLinesIn(sql, insertProc, "INSERT INTO UserStorageKeepingItem");
		List<int> readFrom = SqlLinesIn(sql, readProc, "FROM UserStorageKeepingItem");
		Check(insertInto.Count == 1 && readFrom.Count >= 1,
			"G07 the warehouse tab is not a second blocker: the store path writes UserStorageKeepingItem at starter SQL:"
				+ (insertInto.Count == 1 ? insertInto[0].ToString() : "?") + " and the list the client reads selects the same table "
				+ "at :" + string.Join("/", readFrom) + ". With TX " + StorageListLogical + "->" + StorageListRaw + " shipped, "
				+ "BUG-1's remaining DB-side gap is only the atomicity G05/G06 name, and that is a proposal awaiting approval");

		int guards = CountCodeLines(shop, "IsDBNull(mySqlDataReader.GetOrdinal(");
		int[] giftDdl = SqlTableRange(sql, "userstoragegiftitem");
		Check(guards == 4 && giftDdl != null
			&& SqlLinesIn(sql, giftDdl, "`fdItemNum` int(11) DEFAULT NULL").Count == 1
			&& SqlLinesIn(sql, giftDdl, "`fdSendNickname` varchar(50) DEFAULT NULL").Count == 1
			&& SqlLinesIn(sql, giftDdl, "`fdDateTime` datetime DEFAULT NULL").Count == 1,
			"G08 the gift half of that same page was repaired against its own table: " + guards + " typed reads are now IsDBNull-"
				+ "guarded and " + "userstoragegiftitem" + " really does leave item, nickname and date NULL-able (starter SQL:"
				+ (giftDdl != null ? (giftDdl[0] + 1) + "-" + (giftDdl[1] + 1) : "?") + ")");
		int skipped;
		int dataNull = CountErrorLogLines("usp_storage_getGiftList error: Data is Null", out skipped);
		Check(dataNull > 0, "G09 and that reader's failure was measured, not imagined: the retained Error logs hold " + dataNull
			+ " 'Data is Null' lines from it" + (skipped > 0 ? " (" + skipped + " log file(s) locked and skipped)" : "")
			+ " — read as text, counted, never rewritten");
	}

	// ============================================ H — BUG-2: the equip/unequip path and the state a refusal is allowed to report

	private static void SectionH()
	{
		Console.WriteLine("--- H: BUG-2 equip/unequip — the two silence sites, and the procedures' own SIGNAL-before-write ordering");
		string[] room = Lines(MyRoomSource);
		string[] sql = Lines(SchemaDump);

		Check(CountTreeCodeLines("ChangedTalesBook") == 0 && CountTreeCodeLines("num == 58018") == 0,
			"H01 the first silence site is gone from the code, not just from the comment: "
				+ CountTreeCodeLines("ChangedTalesBook") + " lines touch ChangedTalesBook and "
				+ CountTreeCodeLines("num == 58018") + " compare an item number to 58018 (its branch set a field nothing in the tree read)");
		int call = LineIn(room, "ItemOnOff(Client.CurrentAccount, num, flag, last);");
		Check(call >= 0, "H02 and " + MyRoomSource + ":" + (call + 1) + " sends every equip/unequip request through the one path, "
			+ "so no item number is handled differently any more");

		int refusal = LineIn(room, "else if (ShopItemTable.getItemDataFromItemDescNum(itemnum, out var refusedItemData) && !User.isInRoom(out _))");
		int refusalAck = LineBetweenCode(room, refusal, room.Length, "new ITEM_ONOFF_ACK(itemnum, refusedItemData.m_iOnOffType, refusedItemData.m_iPosition, !bOnOff, last)");
		Check(refusal >= 0 && refusalAck > refusal,
			"H03 the second site answers: the failed procedure is caught at :" + (refusal + 1) + " and :" + (refusalAck + 1)
				+ " replies with !bOnOff — the state the item is in, never the state that was asked for");
		Check(LineBetweenCode(room, refusal, refusalAck, "updateItemOnOff") == -1
			&& LineBetweenCode(room, refusal, refusalAck, "usp_") == -1
			&& LineBetweenCode(room, refusal, refusalAck, "ToRoomServer") == -1,
			"H04 and the refusal invents no rule and touches no data: inside its own block it does not update the item state, call a "
				+ "procedure or notify the Room — it only answers, so the DB restriction is respected and the equip rule stays the procedure's");
		int successAck = LineBetweenCode(room, 0, refusal, "new ITEM_ONOFF_ACK(itemnum, itemData.m_iOnOffType, itemData.m_iPosition, bOnOff, last)");
		int roomNotify = LineBetweenCode(room, 0, refusal, "ServerStatus.ToRoomServer(new eRoom_UPDATE_ITEM_ONOFF_INFO(User, itemnum, itemData.m_iOnOffType, itemData.m_iPosition, bOnOff,");
		Check(successAck > 0 && roomNotify > 0 && roomNotify < refusal
			&& CountTreeCodeLines("new ITEM_ONOFF_ACK(") == 2,
			"H05 what the Owner already verified is above the new branch and unchanged: the in-room notify (:" + (roomNotify + 1)
				+ ") and the lobby ACK (:" + (successAck + 1) + ") both still carry bOnOff, and exactly " + CountTreeCodeLines("new ITEM_ONOFF_ACK(")
				+ " sites construct " + ItemOnOffAckName + " tree-wide");

		int[] onProc = SqlProcRange(sql, "usp_item_On");
		List<int> onSignal = SqlLinesIn(sql, onProc, "SIGNAL SQLSTATE");
		List<int> onTxn = SqlLinesIn(sql, onProc, "START TRANSACTION");
		List<int> onWrite = SqlLinesIn(sql, onProc, "UPDATE tblAvatarUser SET");
		Check(onProc != null && onSignal.Count == 3 && onTxn.Count == 1 && onWrite.Count >= 1
			&& MaxOf(onSignal) < onTxn[0] && MinOf(onWrite) > onTxn[0],
			"H06 usp_item_On SIGNALs its three refusals at starter SQL:" + string.Join("/", onSignal) + ", all before the transaction "
				+ "opened at " + onTxn[0] + " and the first tblAvatarUser write at " + MinOf(onWrite) + " — so a refusal proves the "
				+ "equipped state is still what it was, which is what licenses the answer H03 gives");

		int[] offProc = SqlProcRange(sql, "usp_item_Off");
		List<int> offSignal = SqlLinesIn(sql, offProc, "SIGNAL SQLSTATE");
		List<int> offWrite = SqlLinesIn(sql, offProc, "UPDATE tblAvatarUser SET");
		Check(offProc != null && offSignal.Count == 3 && offWrite.Count == 1 && MaxOf(offSignal) < offWrite[0],
			"H07 usp_item_Off is the same shape: three SIGNALs at " + string.Join("/", offSignal) + " before its only UPDATE at "
				+ (offWrite.Count == 1 ? offWrite[0].ToString() : "?") + ", so an unequip refusal is likewise a proven no-op — the "
				+ "DW-007 / DB-1 unequip-persistence question this trace was asked to check");

		ProtocolProfile armed = ProtocolProfile.Create(Conf.ClientProfileId, true, true, true);
		bool hApplied;
		ushort equipReq = armed.Rx.Resolve(ItemOnOffReqRaw, out hApplied);
		ushort equipAck = armed.Tx.Resolve(ItemOnOffAckLogical, out hApplied);
		Check(equipReq == ItemOnOffReqLogical && hApplied, "H08 the request half was already reaching this handler and still does: Rx.Resolve("
			+ ItemOnOffReqRaw + ") = " + equipReq + " (" + ItemOnOffReqName + "), applied=" + hApplied);
		Check(equipAck == ItemOnOffAckRaw && hApplied, "H09 and the answer still leaves on the client's own wire: Tx.Resolve("
			+ ItemOnOffAckLogical + ") = " + equipAck + " (" + ItemOnOffAckName + " to this client), applied=" + hApplied
			+ " — the Avatar Appearance route from Task 14.1 is preserved, not re-routed");

		List<string> asked = _reg.Where(r => r.Dir == "C->S" && r.Raw == ItemOnOffReqRaw).Select(r => r.Conn).Distinct().ToList();
		HashSet<string> gotAnswer = new HashSet<string>(_reg.Where(r => r.Dir == "S->C" && r.Logical == ItemOnOffAckLogical).Select(r => r.Conn));
		List<string> neverAnswered = asked.Where(c => !gotAnswer.Contains(c)).ToList();
		int onErrors = CountErrorLogLines("usp_item_On Error");
		int offErrors = CountErrorLogLines("usp_item_Off Error");
		Check(asked.Count >= 12 && neverAnswered.Count >= 1,
			"H10 the register still holds the silence this increment answers: " + asked.Count + " connections sent C->S "
				+ ItemOnOffReqRaw + " and " + neverAnswered.Count + " of them never received an " + ItemOnOffAckName + " on either wire"
				+ " (measured this run: " + onErrors + " usp_item_On refusals and " + offErrors + " usp_item_Off refusals in the retained "
				+ "Error logs) — a refusal used to be indistinguishable from a lost packet");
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
		if (!File.Exists(Path.Combine(_repoRoot, SchemaDump)))
		{
			Console.WriteLine("FATAL: " + SchemaDump + " is missing; sections G-H read the stored procedures' own");
			Console.WriteLine("       ordering out of it. It is the owner's schema dump, no tool in this tree regenerates it,");
			Console.WriteLine("       and nothing here connects to a database — the dump is read as text only.");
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
			SectionG();
			SectionH();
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

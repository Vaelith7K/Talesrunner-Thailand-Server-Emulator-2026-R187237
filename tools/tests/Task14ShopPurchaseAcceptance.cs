// Task 14.2 — shop / item-purchase recovery acceptance.
//
// What the owner reported (Task 14 §2 P2): "Players cannot purchase items from the shop." The captures
// say why, and they say it three ways at once.
//
//   1. The server's own frame reading. bin/Logs/Agent/Warning/20261113_155312_Agent.log holds six
//      "RX raw=1789 logical=1789 map=no bytes=71 ... logical_name=?[NOT_IN_AGENT_OPCODES_ENUM]" lines from
//      the 13 November session — the client asking to buy, on a number this server's enum does not even
//      define, so no dispatch case could match it.
//   2. The server's own account of what it then did. Info/20261113_155312_Agent.log holds six matching
//      "Lobby opcode 1789 ignored remain=69" lines at the same millisecond: LobbyUnhandledHandle's
//      default: branch swallowed the frame and returned true.
//   3. What came back. In the whole retained corpus, wire 157 — the number the R187237 client calls
//      eServer_SHOP_BUY_PRODUCTS_TOGETHER_ACK, written by both ShopBuyItem_ACK.cs:12 and
//      ShopBuyItemFail_New.cs:21 — carries 0 rows. Not one purchase answer, success or failure, ever left.
//
// So the request never reached ShopHandle.Handle_BuyItem and the client sat with no reply. That is a
// routing failure in the configuration-selected broad test table, which is what this increment repairs by
// demand-seeding the purchase pair plus the four shop replies whose traffic the same captures show leaving
// on wires the client reads as other systems (a category list the client calls a couple-info change, a
// cash check it calls a quiz answer). Section E judges those traffic claims against a tracked register
// rather than against memory.
//
// What this suite deliberately does NOT claim: that a purchase now succeeds. Handle_BuyItem's body, the
// shopKind switch (including case 4006, which fails unconditionally) and the currency/insert path are all
// judged here as TEXT and classified, not changed — Task 14 §2 P2 says the cause may involve database
// compatibility too, and a 69-byte body against a parser that consumes 8 + 56n is an open question the
// captures cannot currently answer because the hex rotated away (section F states that precisely). No
// assertion here is relaxed to obtain green, and nothing executes SQL.
//
// Offline only. No client, no server, no socket, no login, no packet placed on a wire, no capture written,
// no database opened, altered or queried, no gate flipped, and the shipped authorization record is not
// modified by anything this suite checks: ApprovedRxEntries / ApprovedTxEntries stay the owner's five RX
// and three TX pairs. Where a resolver is constructed it is a local object inside one assertion.
//
// Compile and run with tools/run_task14_2_acceptance.sh; exit 0 means all checks passed.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;
using Entry = AgentServer.Structuring.Opcode.R187237OpcodeTable.Entry;

internal static class Task14ShopPurchaseAcceptance
{
	private static int _failed;
	private static int _checks;
	private static string _repoRoot;

	private const string ConnSource = "AgentServer/AgentServer.Network.Connection/ClientConnection.cs";
	private const string ShopSource = "AgentServer/AgentServer.Packet/ShopHandle.cs";
	private const string LobbySource = "AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs";
	private const string PackedAckSource = "AgentServer/AgentServer.Packet/PackedAckMap.cs";
	private const string PackedSendSource = "AgentServer/AgentServer.Packet.Send/PackedEmptyAck.cs";
	private const string Census = "reports/Task14/evidence/Task14_2_shop_wire_census.tsv";
	private const string CensusPost = "reports/Task14/evidence/Task14_2_shop_wire_census_post_task14_8.tsv";
	private const string CensusTool = "tools/gen_task14_2_shop_census.js";
	private const string SchemaDump = "database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql";

	private const string BuyReqName = "eServer_SHOP_BUY_PRODUCTS_TOGETHER_REQ";
	private const string BuyAckName = "eServer_SHOP_BUY_PRODUCTS_TOGETHER_ACK";
	private const string CategoryReqName = "eServer_SHOP_CATEGORY_REQ";
	private const string CategoryAckName = "eServer_SHOP_CATEGORY_ACK";
	private const string CashReqName = "eServer_SHOP_REQUEST_CHECK_CASH_REQ";
	private const string CashAckName = "eServer_SHOP_REQUEST_CHECK_CASH_ACK";
	private const string WishReqName = "eServer_SHOP_USER_WISH_LIST_REQ";
	private const string WishAckName = "eServer_SHOP_USER_WISH_LIST_ACK";
	private const string ComboReqName = "eServer_COMBINATION_SHOP_GET_USE_INFO_REQ";
	private const string ComboAckName = "eServer_COMBINATION_SHOP_GET_USE_INFO_ACK";
	private const string CoupleCreateAckName = "eServer_COUPLE_CREATE_COUPLE_INFO_ACK";
	private const string CoupleModifyAckName = "eServer_COUPLE_MODIFY_COUPLE_INFO_ACK";
	private const string PurifyFailedAckName = "eServer_STRENGTHEN_PURIFY_ITEM_FAILED_ACK";
	private const string DragonAlchemistName = "eServer_DRAGON_ALCHEMIST_UNIT_BONUS_NOTIFY";
	private const string WebPageReqName = "eServer_CLIENT_WEB_PAGE_URL_REQ";
	private const string EntryShopScheduleReqName = "eServer_ENTRY_SYSTEM_SHOP_SCHEDULE_REQ";

	private static readonly string[] EmitSources = new[]
	{
		"AgentServer/AgentServer.Packet.Send/ShopBuyItem_ACK.cs",
		"AgentServer/AgentServer.Packet.Send/ShopBuyItemFail_New.cs",
		"AgentServer/AgentServer.Packet.Send/GetShopCategoryList.cs",
		"AgentServer/AgentServer.Packet.Send/LoginGetUserCash.cs",
		"AgentServer/AgentServer.Packet.Send/UnknownPacket3.cs",
		"AgentServer/AgentServer.Packet.Send/COMBINATION_SHOP_GET_USE_INFO_.cs",
	};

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

	private static string[] LinesOf(string relative)
	{
		return Source(relative).Replace("\r\n", "\n").Split('\n');
	}

	private static int LineWith(string[] lines, string needle, int from = 0)
	{
		// A caller whose earlier landmark was missing passes -1 here; clamping keeps that a searched miss
		// that returns -1, so the dependent check reports FAIL instead of throwing and hiding it.
		for (int i = from < 0 ? 0 : from; i < lines.Length; i++)
		{
			if (lines[i].Contains(needle)) return i;
		}
		return -1;
	}

	// Same answer over a lazy sequence, for inputs too large to materialise.
	private static int FirstLineWith(IEnumerable<string> lines, string needle)
	{
		int index = -1;
		foreach (string line in lines)
		{
			index++;
			if (line.Contains(needle)) return index;
		}
		return -1;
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

	// ============================================= the traffic register, read as the artifact it is

	private sealed class CensusRow
	{
		public string Subject;
		public string Kind;
		public string Direction;
		public int Wire;
		public string CsvName;
		public int Rows;
		public int Connections;
		public string Mapping;
		public string Lengths;
	}

	private static List<CensusRow> _census;
	private static Dictionary<string, string> _meta;
	private static List<CensusRow> _censusPost;
	private static Dictionary<string, string> _metaPost;

	private static void ReadCensus()
	{
		_census = ReadCensusFile(Census);
		_meta = ReadMetaFile(Census);
		_censusPost = ReadCensusFile(CensusPost);
		_metaPost = ReadMetaFile(CensusPost);
	}

	private static List<CensusRow> ReadCensusFile(string path)
	{
		List<CensusRow> rows = new List<CensusRow>();
		foreach (string line in LinesOf(path))
		{
			if (line.StartsWith("#", StringComparison.Ordinal)) continue;
			string[] f = line.Split('\t');
			if (f.Length < 11 || f[0] == "subject") continue;
			rows.Add(new CensusRow
			{
				Subject = f[0], Kind = f[1], Direction = f[2], Wire = int.Parse(f[3]), CsvName = f[4],
				Rows = int.Parse(f[5]), Connections = int.Parse(f[6]), Mapping = f[7], Lengths = f[8]
			});
		}
		return rows;
	}

	private static Dictionary<string, string> ReadMetaFile(string path)
	{
		Dictionary<string, string> meta = new Dictionary<string, string>();
		foreach (string line in LinesOf(path))
		{
			if (!line.StartsWith("#", StringComparison.Ordinal)) continue;
			// Only the machine-readable provenance keys are parsed; the prose comments are for readers.
			string body = line.TrimStart('#', ' ');
			int colon = body.IndexOf(':');
			if (colon <= 0) continue;
			string key = body.Substring(0, colon).Trim();
			if (RegexKey(key)) meta[key] = body.Substring(colon + 1).Trim();
		}
		return meta;
	}

	private static bool RegexKey(string key)
	{
		return key == "input_sha256" || key == "input_rows" || key == "input_connections" || key == "input_span"
			|| key == "Input";
	}

	private static CensusRow CensusAt(string direction, int wire)
	{
		return _census.FirstOrDefault(c => c.Direction == direction && c.Wire == wire);
	}

	private static CensusRow CensusSubject(string subject)
	{
		return _census.FirstOrDefault(c => c.Subject == subject);
	}

	private static string Traffic(CensusRow row)
	{
		if (row == null) return "NOT MEASURED BY THE REGISTER";
		return row.Rows + " register rows / " + row.Connections + " connections, map=" + row.Mapping + ", len=" + row.Lengths;
	}

	private static string Meta(string key)
		{
		string value;
		return _meta.TryGetValue(key, out value) ? value : "?";
	}

	private static CensusRow CensusAtPost(string direction, int wire)
	{
		return _censusPost.FirstOrDefault(c => c.Direction == direction && c.Wire == wire);
	}

	private static string MetaPost(string key)
	{
		string value;
		return _metaPost.TryGetValue(key, out value) ? value : "?";
	}

	// ============================================ A — the demanded pairs and what each one cost

	private static void SectionA()
	{
		Console.WriteLine("--- A: the purchase request and the four shop replies are in the broad table; the named rivals are not");
		IReadOnlyList<KeyValuePair<ushort, ushort>> rx = BroadTestMappingSet.RxEntries;
		IReadOnlyList<KeyValuePair<ushort, ushort>> tx = BroadTestMappingSet.TxEntries;
		IReadOnlyList<KeyValuePair<ushort, ushort>> drx = BroadTestMappingSet.DemandedRxPairs;
		IReadOnlyList<KeyValuePair<ushort, ushort>> dtx = BroadTestMappingSet.DemandedTxPairs;

		Check(Row(BuyReqName).RawWire == 1789 && Row(BuyReqName).Logical == 142,
			"A01 the manifest spells the purchase request raw " + Row(BuyReqName).RawWire + " -> logical " + Row(BuyReqName).Logical);
		Check(Has(rx, 1789, 142) && IsDemand(drx, 1789, 142),
			"A02 the broad RX table now translates 1789->142, and as a demanded pair rather than a walked one");
		Check(!Has(rx, Row(CoupleCreateAckName).RawWire, Row(CoupleCreateAckName).Logical),
			"A03 the pair it displaced is gone as a whole: " + CoupleCreateAckName + " " + Row(CoupleCreateAckName).RawWire + "->"
				+ Row(CoupleCreateAckName).Logical + " is not kept (" + Traffic(CensusAt("C->S", Row(CoupleCreateAckName).RawWire)) + ")");

		Check(Has(tx, 971, 1913) && IsDemand(dtx, 971, 1913),
			"A04 the category list now leaves on 1913, the wire the client's CSV names " + CategoryAckName);
		Check(Has(tx, 778, 1623) && IsDemand(dtx, 778, 1623),
			"A05 the cash check leaves on 1623 instead of being read as a quiz answer");
		Check(Has(tx, 171, 1937) && IsDemand(dtx, 171, 1937),
			"A06 the wish-list reply leaves on 1937 instead of being read as a room assist-item change");
		Check(Has(tx, 1335, 1727) && IsDemand(dtx, 1335, 1727),
			"A07 the combination-shop reply leaves on 1727 instead of being read as a web-page request");

		Check(!HasKey(tx, Row(CoupleModifyAckName).Logical),
			"A08 displaced rival out of TX: " + CoupleModifyAckName + " logical " + Row(CoupleModifyAckName).Logical + " is not a key");
		Check(!HasKey(tx, Row(PurifyFailedAckName).Logical),
			"A09 displaced rival out of TX: " + PurifyFailedAckName + " logical " + Row(PurifyFailedAckName).Logical + " is not a key");
		Check(!HasKey(tx, Row(DragonAlchemistName).Logical),
			"A10 displaced rival out of TX: " + DragonAlchemistName + " logical " + Row(DragonAlchemistName).Logical + " is not a key");
		Check(!HasKey(tx, Row(WebPageReqName).Logical),
			"A11 displaced rival out of TX: " + WebPageReqName + " logical " + Row(WebPageReqName).Logical + " is not a key — a request number is");
		Console.WriteLine("     never emitted by the server, so its TX pair was dead weight; the traffic check is E07 and the request keeps its RX pair.");

		Check(drx.Count == 4 && dtx.Count == 11,
			"A12 four RX and eleven TX demands: the 14.1 bag pair, this increment's five, the two pairs a later "
				+ "increment added from the owner's live session, the 14.1 wardrobe answer (logical 1408 -> wire 716), "
				+ "the item-attribute request (C->S 1967 -> 1955), the 14.8 demands (cube 676 -> 1685, "
				+ "bookmark 221 -> 737, exp 140 -> 1332, trade request 1648 -> 351) and 14.8 BUG-1's warehouse list "
				+ "(993 -> 2040) (got "
				+ drx.Count + "/" + dtx.Count + ")");
		Check(!drx.Any(p => Has(rx, p.Value, p.Key)) && !dtx.Any(p => Has(tx, p.Value, p.Key)),
			"A13 no demand was inverted — each keeps the direction the manifest gives it");

		Check(rx.Count == 470 && tx.Count == 471,
			"A14 populations: rx:" + rx.Count + " tx:" + tx.Count + " — the 14.8 TX demands gain three, displace three rivals and re-admit one chain-vetoed row");
		Check(BroadTestMappingSet.ExcludedRxCount == 164 && BroadTestMappingSet.ExcludedTxCount == 162,
			"A15 exclusions net-zero too: rx:" + BroadTestMappingSet.ExcludedRxCount + " tx:" + BroadTestMappingSet.ExcludedTxCount);

		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedRx)
		{
			Check(Has(rx, p.Key, p.Value), "A16 the owner's approved RX " + p.Key + "->" + p.Value + " is still in the broad table");
		}
		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedTx)
		{
			Check(Has(tx, p.Key, p.Value), "A17 the owner's approved TX " + p.Key + "->" + p.Value + " is still in the broad table");
		}
	}

	// ========================== B — the shipped resolvers: the purchase answers, the rivals pass through

	private static void SectionB()
	{
		Console.WriteLine("--- B: the real per-connection resolvers route the purchase and still construct");
		ProtocolProfile broad = ProtocolProfile.Create(Conf.ClientProfileId, true, true, true);
		Check(!ReferenceEquals(broad.Rx, OpcodeRxResolver.Disabled) && !ReferenceEquals(broad.Tx, OpcodeTxResolver.Disabled),
			"B01 a broad profile with both gates on is a translating profile");
		Console.WriteLine("     Constructing it is itself the chain guard's verdict on all 470 pairs per direction: a map whose output is");
		Console.WriteLine("     another kept pair's input throws here, at connection construction, which would stop every client connecting.");

		bool applied;
		ushort logical = broad.Rx.Resolve(1789, out applied);
		Check(logical == 142 && applied,
			"B02 Rx.Resolve(1789) = " + logical + " mappingApplied=" + applied + " — the purchase reaches case 142 at ClientConnection.cs:1112");
		ushort answer = broad.Tx.Resolve((ushort)EnumValue(BuyAckName), out applied);
		Check(answer == Row(BuyAckName).RawWire && applied,
			"B03 Tx.Resolve(" + EnumValue(BuyAckName) + ") = " + answer + " — the answer the handler emits leaves on "
				+ Row(BuyAckName).RawWire + ", the wire the client's CSV names " + BuyAckName);
		ushort category = broad.Tx.Resolve(971, out applied);
		Check(category == 1913 && applied, "B04 Tx.Resolve(971) = " + category + " mappingApplied=" + applied);
		ushort cash = broad.Tx.Resolve(778, out applied);
		Check(cash == 1623 && applied, "B05 Tx.Resolve(778) = " + cash + " mappingApplied=" + applied);
		ushort wish = broad.Tx.Resolve(171, out applied);
		Check(wish == 1937 && applied, "B06 Tx.Resolve(171) = " + wish + " mappingApplied=" + applied);
		ushort combo = broad.Tx.Resolve(1335, out applied);
		Check(combo == 1727 && applied, "B07 Tx.Resolve(1335) = " + combo + " mappingApplied=" + applied);

		ushort coupleCreate = broad.Rx.Resolve(Row(CoupleCreateAckName).RawWire, out applied);
		Check(coupleCreate == Row(CoupleCreateAckName).RawWire && !applied,
			"B08 the documented cost on RX: Resolve(" + Row(CoupleCreateAckName).RawWire + ") = " + coupleCreate + " mappingApplied=" + applied
				+ " — it passes through untranslated, and E03/E08 show the client never sends it");
		foreach (int rival in new[] { 1132, 1623, 1937, 1585 })
		{
			ushort r = broad.Tx.Resolve((ushort)rival, out applied);
			Check(r == rival && !applied,
				"B09 cost on the reply side: Tx.Resolve(" + rival + ") = " + r + " mappingApplied=" + applied + " — "
					+ Traffic(CensusAt("S->C", rival)));
		}

		ProtocolProfile dormant = ProtocolProfile.Create(Conf.ClientProfileId, false, false, true);
		bool d1, d2;
		Check(dormant.Rx.Resolve(1789, out d1) == 1789 && !d1 && dormant.Tx.Resolve(971, out d2) == 971 && !d2,
			"B10 gates off is still identity passthrough even with the broad flag on — nothing translates while the owner's gates are closed");

		ProtocolProfile authorizedOnly = ProtocolProfile.Create(Conf.ClientProfileId, true, true, false);
		bool a1, a2, a3;
		Check(authorizedOnly.Rx.Resolve(1789, out a1) == 1789 && !a1,
			"B11 with EnableBroadSystemMappings off, Rx.Resolve(1789) stays 1789 — the shop repair lives only in the ini-selected broad table");
		Check(authorizedOnly.Tx.Resolve(971, out a2) == 971 && !a2 && authorizedOnly.Tx.Resolve(1335, out a3) == 1335 && !a3,
			"B12 and none of the four demanded replies leaks into the owner's authorized-only mode either");
		Check(AuthorizationArgs.Present, "B13 the run carries the owner's authorization flags, so A16/A17 judged the real record");
	}

	// ================== C — how the frame was swallowed, and that no case could ever have matched it

	private static void SectionC()
	{
		Console.WriteLine("--- C: the dispatch facts behind the swallowed purchase request");
		bool enumHolds1789 = Enum.GetValues(typeof(Opcodes)).Cast<int>().Any(v => v == 1789);
		Check(!enumHolds1789,
			"C01 no member of the shipped Opcodes enum is 1789, so before this increment switch ((Opcodes)num) could not match it");
		Console.WriteLine("     That is what the capture's logical_name=?[NOT_IN_AGENT_OPCODES_ENUM] means, and why a mapping — not a new");
		Console.WriteLine("     dispatch case — was the fix: the case for this request already exists at ClientConnection.cs:1112.");

		string[] conn = LinesOf(ConnSource);
		int resolve = LineWith(conn, "num = Profile.Rx.Resolve(wire, out rxMappingApplied);");
		int sw = LineWith(conn, "switch ((Opcodes)num)");
		Check(resolve >= 0 && sw > resolve,
			"C02 the number the switch judges is the resolved one, not the wire (resolve@" + (resolve + 1) + " switch@" + (sw + 1) + ")");

		int buyCase = LineWith(conn, "case Opcodes." + BuyReqName + ":");
		int buyCall = LineWith(conn, "ShopHandle.Handle_BuyItem(this, packetReader, b);", buyCase);
		Check(buyCase >= 0 && buyCall == buyCase + 1 && EnumValue(BuyReqName) == 142,
			"C03 the case the mapping now reaches calls Handle_BuyItem one line below (ClientConnection.cs:" + (buyCall + 1) + ")");

		int preLogin = LineWith(conn, "if (!CurrentAccount.isLogin && num != (ushort)Opcodes.eServer_LOGIN_AUTH_REQ");
		Check(preLogin >= 0 && preLogin < sw,
			"C04 a pre-login gate sits before the switch (ClientConnection.cs:" + (preLogin + 1) + "), so a shop request sent before login is refused");
		Console.WriteLine("     on its own line — that is the check that tells a live test 'not logged in' apart from 'not routed'.");

		int dflt = LineWith(conn, "if (LobbyUnhandledHandle.TryHandle(this, num, packetReader, b))");
		Check(dflt > sw, "C05 the catch-all is tried inside default:, after PackedAckMap (ClientConnection.cs:" + (dflt + 1) + ")");

		string[] lobby = LinesOf(LobbySource);
		int ignore = LineWith(lobby, "Lobby opcode {0} ignored remain={1}");
		int retTrue = LineWith(lobby, "return true;", ignore);
		int consume = LineWith(lobby, "reader.Offset += reader.Remaining;", ignore);
		Check(ignore >= 0 && retTrue > ignore && consume > ignore && consume < retTrue,
			"C06 the swallow is LobbyUnhandledHandle's default: — it skips the whole body and returns true, so the frame is consumed as if");
		Console.WriteLine("     handled and nothing else ever sees it (LobbyUnhandledHandle.cs:" + (ignore + 1) + "). Logging it is Information level,");
		Console.WriteLine("     which is why the Warning-log search that looked like 'no handler complained' was the wrong instrument.");
		Check(lobby[ignore].Contains("client.CurrentAccount.UserID") && !lobby[ignore].Contains("RedactAccount"),
			"C07 recorded, not repaired here: that same line prints CurrentAccount.UserID raw");

		string[] ack = LinesOf(PackedAckSource);
		int entryCase = LineWith(ack, "if (opcode == (ushort)Opcodes." + EntryShopScheduleReqName + ")");
		int entrySend = LineWith(ack, "client.SendAsync(new Packed1481Ack(shopNum, last));", entryCase);
		int genericMap = LineWith(ack, "if (!ReqOpcodeToAckOpcode.TryGetValue(opcode, out ushort ack))");
		Check(entryCase >= 0 && entrySend > entryCase && entrySend < genericMap,
			"C08 the entry-system shop schedule request is answered by a branch of its own, ahead of the generic canned map "
				+ "(PackedAckMap.cs:" + (entryCase + 1) + " sends at " + (entrySend + 1) + ", generic lookup at " + (genericMap + 1) + ")");

		string[] packed = LinesOf(PackedSendSource);
		int stamp = LineWith(packed, "public Packed1481Ack(int shopOrPeriodNum, byte last)");
		int opWrite = LineWith(packed, "ns.WriteOP(Opcodes." + EntryShopScheduleReqName.Replace("_REQ", "_NOTIFY") + ");", stamp);
		int openFlag = LineWith(packed, "ns.Write((byte)1);", opWrite);
		int endStamp = LineWith(packed, "ns.Write(LocalCommons.Utilities.Utility.CurrentTimeMilliseconds() + 86400000L * 365L * 50L);", openFlag);
		Check(stamp >= 0 && opWrite > stamp && openFlag == opWrite + 2 && endStamp > openFlag,
			"C09 and that answer is synthetic by construction: the serializer writes a literal openFlag=1 and an end stamp 50 years out, "
				+ "and it discards last (PackedEmptyAck.cs:" + (stamp + 1) + ".." + (endStamp + 1) + ") — no shop schedule is computed");
		Console.WriteLine("     " + EntryShopScheduleReqName + " is nonetheless observed at C->S " + Row(EntryShopScheduleReqName).RawWire
			+ " (" + Traffic(CensusAt("C->S", Row(EntryShopScheduleReqName).RawWire))
			+ ") with logical_name=? — the RX pair is not kept, so the frame never reaches even this stub.");
		Check(!IsDemand(BroadTestMappingSet.DemandedRxPairs, Row(EntryShopScheduleReqName).RawWire, (ushort)EnumValue(EntryShopScheduleReqName)),
			"C10 so this increment recorded it and did NOT demand it: raw " + Row(EntryShopScheduleReqName).RawWire + " is not in DemandedRxPairs. "
				+ "Activating the pair would answer a schedule question with a fixed 'open, never closes' (Task 14 §1: no mock implementations)");
	}

	// =================== D — the replies demanded are answers to requests the shipped code actually serves

	private static void SectionD()
	{
		Console.WriteLine("--- D: each demanded reply is stamped by a shipped send class and answers a shipped case");
		var pairs = new[]
		{
			new { Ack = CategoryAckName, Req = CategoryReqName, Handler = "ShopHandle.Handle_GetShopCategoryList(this, b);", File = "AgentServer/AgentServer.Packet.Send/GetShopCategoryList.cs" },
			new { Ack = CashAckName, Req = CashReqName, Handler = "LoginHandle.Handle_GetUserCash(this, b);", File = "AgentServer/AgentServer.Packet.Send/LoginGetUserCash.cs" },
			new { Ack = WishAckName, Req = WishReqName, Handler = "UnknownHandle.Handle_FFCF01(this, b);", File = "AgentServer/AgentServer.Packet.Send/UnknownPacket3.cs" },
			new { Ack = ComboAckName, Req = ComboReqName, Handler = "CombinationShopHandle.Handle_GetUseInfo(this, packetReader, b);", File = "AgentServer/AgentServer.Packet.Send/COMBINATION_SHOP_GET_USE_INFO_.cs" },
		};
		string[] conn = LinesOf(ConnSource);
		for (int i = 0; i < pairs.Length; i++)
		{
			var p = pairs[i];
			string emit = Source(p.File);
			Check(emit.Contains("ns.WriteOP(Opcodes." + p.Ack + ")"),
				"D" + (i + 1) + " " + p.File + " stamps " + p.Ack + " (enum " + EnumValue(p.Ack) + ") — the demanded TX key is the number the code really writes");
			int reqCase = LineWith(conn, "case Opcodes." + p.Req + ":");
			int call = LineWith(conn, p.Handler, reqCase);
			Check(reqCase >= 0 && call > reqCase && call <= reqCase + 2,
				"D" + (i + 1) + "b its request " + p.Req + " is cased at ClientConnection.cs:" + (reqCase + 1) + " and calls that handler (line " + (call + 1) + ")");
			int reqRaw = Row(p.Req).RawWire;
			CensusRow asked = CensusAt("C->S", reqRaw);
			Check(asked != null && asked.Rows > 0,
				"D" + (i + 1) + "c and the owner's client does ask for it: C->S raw " + reqRaw + " carries " + Traffic(asked));
		}
		int emitting = EmitSources.Count(f => File.Exists(Path.Combine(_repoRoot, f.Replace('/', Path.DirectorySeparatorChar)))
			&& Source(f).Contains("ns.WriteOP(Opcodes."));
		Check(emitting == EmitSources.Length,
			"D5 all six shop send classes exist and stamp an opcode literal (" + emitting + "/" + EmitSources.Length + ")");

		int buyCase = LineWith(conn, "case Opcodes." + BuyReqName + ":");
		int giftCase = LineWith(conn, "case Opcodes.eServer_SHOP_GIFT_PRODUCTS_REQ:");
		int webCase = LineWith(conn, "case Opcodes." + WebPageReqName + ":");
		Check(buyCase >= 0 && giftCase > buyCase && webCase >= 0 && webCase < buyCase,
			"D6 the shop entry page request, the purchase request and the gift request are all cased (page@" + (webCase + 1)
				+ " buy@" + (buyCase + 1) + " gift@" + (giftCase + 1) + ") — the purchase was the only one of these not reachable");
	}

	// =============================== E — the traffic register behind every citation in the demand comments

	private static void SectionE()
	{
		Console.WriteLine("--- E: the register the demand citations rest on");
		Check(_census.Count >= 40 && Meta("input_sha256").Length == 64,
			"E01 the register is a generated artifact with provenance: " + _census.Count + " subjects, sha256 "
				+ Meta("input_sha256").Substring(0, 12) + "…, input rows=" + Meta("input_rows")
				+ " connections=" + Meta("input_connections"));

		CensusRow buy = CensusAt("C->S", 1789);
		Check(buy != null && buy.Rows == 3 && buy.Connections == 3 && buy.Mapping == "no" && buy.Lengths == "71",
			"E02 the purchase request was seen and untranslated: C->S 1789 has " + Traffic(buy));
		Console.WriteLine("     3 deduped rows across 3 of the " + Meta("input_connections") + " captured connections is the same traffic as the six");
		Console.WriteLine("     frames the boot log prints, because the register dedups per (dir, raw, logical, mapping_applied) per connection.");
		Check(buy != null && buy.CsvName == BuyReqName,
			"E03 the client CSV calls that wire " + BuyReqName + " (register: " + (buy == null ? "?" : buy.CsvName) + ")");

		CensusRow answerWire = CensusAt("S->C", 157);
		Check(answerWire != null && answerWire.Rows == 0,
			"E04 the strongest single number: wire 157 — " + BuyAckName + "'s own wire — carries " + Traffic(answerWire)
				+ "; the client got no answer at all, not even a failure");
		CensusRow answerLogical = CensusAt("S->C", EnumValue(BuyAckName));
		Check(answerLogical != null && answerLogical.Rows == 0,
			"E05 nor on the logical basis: S->C " + EnumValue(BuyAckName) + " carries " + Traffic(answerLogical)
				+ " — the handler never ran, so nothing was emitted either way");

		foreach (int wire in new[] { 971, 778, 171 })
		{
			CensusRow r = CensusAt("S->C", wire);
			Check(r != null && r.Rows > 0 && r.Mapping == "no",
				"E06 a shop reply that was leaving on a wire the client reads as another system: S->C " + wire + " ("
					+ (r == null ? "?" : r.CsvName) + ") carries " + Traffic(r));
		}
		CensusRow comboWire = CensusAt("S->C", 1335);
		Check(comboWire != null && comboWire.Rows == 3 && comboWire.Mapping == "no",
			"E07 the combination-shop reply likewise, in exactly the connections that asked: S->C 1335 carries " + Traffic(comboWire));
		CensusRow comboAsked = CensusAt("C->S", Row(ComboReqName).RawWire);
		Check(comboAsked != null && comboAsked.Rows == 3 && comboAsked.Mapping == "yes",
			"E08 and its request WAS translated: C->S " + Row(ComboReqName).RawWire + " carries " + Traffic(comboAsked)
				+ " — same 3 connections, which is what makes the reply the missing half");

		foreach (int wire in new[] { 1913, 1623, 1937, 1727, 1438, 1132, 1570, 754, 1585, 565, 656 })
		{
			CensusRow r = CensusAt("S->C", wire);
			Check(r != null && r.Rows == 0,
				"E09 nothing on a wire this repair moves a reply TO, nor on a displaced rival's own: S->C " + wire + " carries " + Traffic(r));
		}
		foreach (int wire in new[] { 142, 685, 80, 798 })
		{
			CensusRow r = CensusAt("C->S", wire);
			Check(r != null && r.Rows == 0,
				"E10 and the client never sends a displaced rival's request number either: C->S " + wire + " carries " + Traffic(r));
		}

		CensusRow coupleLogical = CensusSubject("rival " + CoupleCreateAckName + " output");
		Check(coupleLogical != null && coupleLogical.Rows == 21 && coupleLogical.CsvName == "?",
			"E11 one number the displaced rival did own IS busy, and it is not ours to route: " + coupleLogical.Subject
				+ " = " + Traffic(coupleLogical) + ", csv_name_at_wire=" + (coupleLogical == null ? "?" : coupleLogical.CsvName));
		Console.WriteLine("     C->S 428 is sent in 21 connections and the client CSV names no packet at 428; the manifest has no row with raw 428");
		Console.WriteLine("     (428 is that couple ACK's LOGICAL). It was untranslated before this increment and still is — recording it, not");
		Console.WriteLine("     inventing a mapping for it (Task 14 §1: do not invent missing protocol mappings).");

		int fields = _census.Sum(c => new[] { c.Subject, c.Kind, c.Direction, c.CsvName, c.Mapping, c.Lengths }.Count(f => f.Contains("user:")));
		Check(fields == 0,
			"E12 the register carries no account-identifier field: " + fields + " free-text fields contain \"user:\" (" + CensusTool + " reads no");
		Console.WriteLine("     account column; the only identity it writes is the capture instrument's own connection_id).");
	}

	// ================= F — the handler body, the shopKind switch and the open questions, classified

	private static void SectionF()
	{
		Console.WriteLine("--- F: what Handle_BuyItem will now actually do, and what is still unknown");
		string[] shop = LinesOf(ShopSource);
		int sig = LineWith(shop, "public static void Handle_BuyItem(ClientConnection Client, PacketReader reader, byte last)");
		int kind = LineWith(shop, "int num = reader.ReadLEInt32();", sig);
		int count = LineWith(shop, "int num2 = reader.ReadLEInt32();", kind);
		int loop = LineWith(shop, "for (int i = 0; i < num2; i++)", count);
		Check(sig >= 0 && kind == sig + 3 && count == sig + 4 && loop == sig + 7,
			"F01 the shipped parser reads shopKind, then an item count, then loops (sig@" + (sig + 1) + " kind@" + (kind + 1)
				+ " count@" + (count + 1) + " loop@" + (loop + 1) + ")");

		int itemEnd = LineWith(shop, "int num4 = reader.ReadLEInt32();", loop);
		int skip = LineWith(shop, "reader.Offset += 20;", loop);
		// The read calls inside one loop iteration, before the sell-item number is read: both the discarded
		// reads and the ones assigned to a local, which is why the filter is Contains and not StartsWith.
		string[] reads = shop.Skip(loop + 1).Take(itemEnd - loop - 1)
			.Where(l => l.Contains("reader.Read")).ToArray();
		int wide = reads.Count(l => l.Contains("ReadLEInt64"));
		int itemBytes = (reads.Length - wide) * 4 + wide * 8 + 20 + 4;
		Check(itemEnd == skip + 1 && reads.Length == 6 && wide == 2 && itemBytes == 56,
			"F02 each item consumes " + itemBytes + " bytes (" + reads.Length + " read calls of which " + wide + " are 64-bit, plus the 20-byte");
		Console.WriteLine("     skip at ShopHandle.cs:" + (skip + 1) + " and the sell-item number), so one item is 8 + " + itemBytes + " = 64 bytes on the wire.");

		Check(69 != 8 + 56 && 69 != 8 + 112,
			"F03 the captured frame is 71 bytes = 2 opcode + 69 body, and 69 is not 8 + 56n for n = 1 or 2 — the R187237 body is not this");
		Console.WriteLine("     parser's body. Classified UNKNOWN, deliberately: the client CSV row for wire 1789 carries no descriptor");
		Console.WriteLine("     (csv/trgame_unpacked_opcode.csv:1778, empty third field) and none of the five retained protocol_dump.tsv rotations");
		Console.WriteLine("     in bin/Logs/Agent covers the 16:14–19:55 purchase frames, so the bytes that would settle it are gone.");
		Console.WriteLine("     Choosing a layout now would be inventing a packet body (Task 14 §1). This is why the capture-preservation follow-up exists.");

		int allFail = LineWith(shop, "if (list.All((ShopBuyItemInfo a) => a.NotForSale))", itemEnd);
		int allFailSend = LineWith(shop, "Client.SendAsync(new ShopBuyItemFail_New(failedReason, list, last));", allFail);
		Check(allFail > itemEnd && allFailSend == allFail + 2,
			"F04 an item the catalog does not know is answered with a bare failure and nothing else (ShopHandle.cs:" + (allFail + 1)
				+ ") — the first thing the live test can now show");
		int nfLog = LineWith(shop, "Log.Warning(\"NotForSale OR ItemInfo Error ItemNum:{0} fdSellItemNum:{1}\"", loop);
		Check(nfLog > loop, "F05 and it names the rejected pair in the log (ShopHandle.cs:" + (nfLog + 1) + ") — the line to read first live");

		int c4006 = LineWith(shop, "case 4006:");
		int c4006Send = LineWith(shop, "Client.SendAsync(new ShopBuyItemFail_New(eShopFailed_REASON.eShopFailed_REASON_UNKNOWN, list, last));", c4006);
		Check(c4006 >= 0 && c4006Send == c4006 + 1,
			"F06 shopKind 4006 fails unconditionally, with no check of any kind (ShopHandle.cs:" + (c4006 + 1) + ")");
		Console.WriteLine("     Recorded as a separate shop defect, not changed: which client shop sends 4006 is a live-session question, and");
		Console.WriteLine("     Task 14 §2 P2 says the cause may also involve database compatibility, so fixing it blind could hide the answer.");
		int dfltKind = LineWith(shop, "Log.Warning(\"Unknown ShopType:{0}\", num);", c4006Send);
		Check(dfltKind > c4006Send,
			"F07 any other shopKind also fails, but says so (ShopHandle.cs:" + (dfltKind + 1) + ") — live, that line distinguishes 4006 from an");
		Console.WriteLine("     unimplemented kind, which is why both are named here instead of merged into one 'shop fails' finding.");
		int kind4000 = LineWith(shop, "case 4000:");
		int kind4001 = LineWith(shop, "case 4001:");
		Check(kind4000 >= 0 && kind4001 > kind4000,
			"F08 the kinds that ARE implemented are 4000/4001/4005/4012/4020 (first at ShopHandle.cs:" + (kind4000 + 1)
				+ ", farm 4001 at " + (kind4001 + 1) + ") — the live test must say which one the client sent");

		int sp = LineWith(shop, "mySqlCommand.CommandText = \"usp_shopBuyProductItemDescNum_New\";");
		Check(sp >= 0 && LineWith(shop, "mySqlCommand.Parameters.Add(\"usernum\", MySqlDbType.Int32)", sp) > sp
			&& LineWith(shop, "mySqlCommand.Parameters.Add(\"itemdescnum\", MySqlDbType.Int32)", sp) > sp
			&& LineWith(shop, "mySqlCommand.Parameters.Add(\"SellItemNum\", MySqlDbType.Int32)", sp) > sp
			&& LineWith(shop, "mySqlCommand.Parameters.Add(\"shopKind\", MySqlDbType.Int32)", sp) > sp,
			"F09 the purchase procedure is called with exactly usernum/itemdescnum/SellItemNum/shopKind (ShopHandle.cs:" + (sp + 1) + ")");

		string schemaPath = Path.Combine(_repoRoot, SchemaDump.Replace('/', Path.DirectorySeparatorChar));
		if (File.Exists(schemaPath))
		{
			// The shipped starter dump is ~110 MB, so the signature is found by streaming rather than by
			// ReadAllLines. The needle is the procedure name plus its four IN parameters in order, because
			// that is the half of the definition the C# call site has to agree with; the DEFINER prefix is
			// deployment metadata and is deliberately not part of the assertion.
			int create = FirstLineWith(File.ReadLines(schemaPath),
				"PROCEDURE `usp_shopBuyProductItemDescNum_New`(IN `usernum` INT, IN `itemdescnum` INT, IN `SellItemNum` INT, IN `shopKind` INT)");
			Check(create >= 0,
				"F10 the shipped starter schema defines that procedure with the same four IN parameters in the same order (line " + (create + 1)
					+ ") — the C#/SP signature agrees, so \"database compatibility\" is not the head blocker");
			Console.WriteLine("     Read only. " + SchemaDump + " is the owner's artifact and was not executed, modified or moved by this increment.");
		}
		else
		{
			Console.WriteLine("NOTE F10 SKIP: " + SchemaDump + " is not in this tree, so the signature was judged from the call site only.");
			Check(true, "F10 (skipped) schema not present; the call-site parameters above are the only signature evidence in this run");
		}

		int unmasked = LinesOf(LobbySource).Count(l => l.Contains("client.CurrentAccount.UserID") && !l.Contains("RedactAccount"));
		Check(unmasked >= 1,
			"F11 the catch-all's unmasked account line is counted, not smoothed: " + unmasked + " site(s) in LobbyUnhandledHandle.cs alone");
		Console.WriteLine("     Reported for the owner's decision. Routing those through the existing CaptureRedactionPolicy.RedactAccount is a");
		Console.WriteLine("     redaction change to a handler every shared system uses, and it does not belong inside a shop-routing increment.");
	}

	// ============ G — the same demands judged against the register as it stands after the owner's session

	private static void SectionG()
	{
		Console.WriteLine("--- G: the post-activation census — did the routed traffic actually appear?");
		int frozenRows = int.Parse(Meta("input_rows"));
		int liveRows = int.Parse(MetaPost("input_rows"));
		int liveConns = int.Parse(MetaPost("input_connections"));
		Check(liveRows > frozenRows && liveConns > int.Parse(Meta("input_connections"))
			&& MetaPost("input_sha256") != Meta("input_sha256"),
			"G01 the live census measures a strictly newer corpus than the frozen one: rows " + frozenRows + " -> "
				+ liveRows + ", connections " + Meta("input_connections") + " -> " + liveConns
				+ " (so section G is a second measurement, not a restatement of section E)");

		CensusRow buyLive = CensusAtPost("C->S", 1789);
		Check(buyLive != null && buyLive.Lengths == "71" && buyLive.Mapping == "no|yes",
			"G02 the purchase request is now seen MAPPED in the same corpus: C->S 1789 carries "
				+ Traffic(buyLive) + " — 'no' is the pre-activation capture section E describes, 'yes' is a frame the"
				+ " shipped table translated after the demand shipped");

		foreach (KeyValuePair<int, string> wire in new[] {
			new KeyValuePair<int, string>(1913, "5612"), new KeyValuePair<int, string>(1623, "14"),
			new KeyValuePair<int, string>(1937, "10") })
		{
			CensusRow reply = CensusAtPost("S->C", wire.Key);
			Check(reply != null && reply.Mapping == "yes" && reply.Lengths == wire.Value,
				"G03 a shop reply actually left on the client's own wire " + wire.Key + " with the expected length: "
					+ Traffic(reply));
		}

		CensusRow bagReply = CensusAtPost("S->C", 1438);
		// Section E measured a 1129-byte avatar/bag list leaving on the WRONG wire. The live corpus now shows that
		// same 1129-byte body on 1438, and one larger 1633-byte body from a later session: a bag list's length is
		// the item count, so a second distinct length on the same wire is more items, not a second protocol.
		// The pin is "the length section E measured is present on the demanded wire", not "1129 is the only length".
		Check(bagReply != null && bagReply.Mapping == "yes" && bagReply.Lengths.Split('|').Contains("1129"),
			"G04 the 14.1 bag reply left on 1438 live, and 1129 — the length section E measured on the wrong wire — is"
				+ " among the bodies it carried: " + Traffic(bagReply));

		CensusRow comboUseReply = CensusAtPost("S->C", 1727);
		// The session that justified this census never opened the combination-shop-use panel, so G reported the
		// demand unexercised. Later captures did open it three times: three frames on three connections, on 1727,
		// mapping_applied=yes, 10 bytes. That is the demand firing on the wire, and it is three observations —
		// they do not promote to Live Client Verified, and the check says so by pinning the rows it counted.
		Check(comboUseReply != null && comboUseReply.Rows == 3 && comboUseReply.Mapping == "yes"
			&& comboUseReply.Lengths == "10",
			"G05 the combination-shop-use reply has now been exercised three times, on the demanded wire: S->C 1727"
				+ " carries " + Traffic(comboUseReply));

		foreach (int rival in new[] { 1132, 1570, 754, 1585 })
		{
			CensusRow r = CensusAtPost("S->C", rival);
			Check(r != null && r.Rows == 0,
				"G06 the TX rival the demand displaced is still empty in the live corpus: S->C " + rival + " " + Traffic(r));
		}
		foreach (int rival in new[] { 685, 798, 1793 })
		{
			CensusRow r = CensusAtPost("C->S", rival);
			Check(r != null && r.Rows == 0,
				"G07 the RX rival the demand displaced is still empty in the live corpus: C->S " + rival + " " + Traffic(r));
		}

		CensusRow number428 = CensusAtPost("C->S", 428);
		Check(number428 != null && number428.Rows >= 21 && number428.Mapping == "no",
			"G08 blocker 428-1 is unchanged by any of this: 428 is still sent untranslated and unnamed, " + Traffic(number428));

		int fieldsPost = _censusPost.Sum(c => new[] { c.Subject, c.Kind, c.Direction, c.CsvName, c.Mapping, c.Lengths }
			.Count(f => f.Contains("user:")));
		Check(fieldsPost == 0,
			"G09 the live census carries no account identifier: " + fieldsPost + " field(s) contain the catch-all's"
				+ " \"user:\" marker across " + _censusPost.Count + " subjects");
	}

	private static void Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine();
			Console.WriteLine("TASK 14.2 SHOP PURCHASE ACCEPTANCE FAILED: 1 of 1 checks");
			Environment.Exit(1);
			return;
		}
		_repoRoot = Directory.GetCurrentDirectory();
		if (!File.Exists(Path.Combine(_repoRoot, ShopSource)))
		{
			Console.WriteLine("FATAL: run this from the repository root; " + ShopSource + " is not where it should be");
			Environment.Exit(2);
			return;
		}
		if (!File.Exists(Path.Combine(_repoRoot, Census)))
		{
			Console.WriteLine("FATAL: " + Census + " is missing; regenerate it with");
			Console.WriteLine("       node " + CensusTool + " [path/to/opcodes_seen.tsv] [out]");
			Environment.Exit(2);
			return;
		}
		if (!File.Exists(Path.Combine(_repoRoot, CensusPost)))
		{
			// Section G is the only part of this suite that measures the routed traffic, so a missing live
			// census must stop the run rather than let G pass on absent data.
			Console.WriteLine("FATAL: " + CensusPost + " is missing; section G has nothing to measure.");
			Console.WriteLine("       regenerate with: node " + CensusTool + " bin/Logs/Agent/opcodes_seen.tsv " + CensusPost);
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
			? string.Format("TASK 14.2 SHOP PURCHASE ACCEPTANCE PASSED ({0} checks)", _checks)
			: string.Format("TASK 14.2 SHOP PURCHASE ACCEPTANCE FAILED: {0} of {1} checks", _failed, _checks));
		Console.WriteLine("NOTE: synthetic verification only. It proves the purchase request and the four shop replies are now routed, that the");
		Console.WriteLine("      displaced rivals had no traffic on the side that lets them fire, that the chain guard still accepts");
		Console.WriteLine("      the table and that the owner's authorization record is untouched, and what Handle_BuyItem does once");
		Console.WriteLine("      reached. It does NOT prove a purchase");
		Console.WriteLine("      succeeds, that currency is deducted exactly once, or that the 69-byte body parses — those need the owner's live session.");
		Environment.Exit(_failed == 0 ? 0 : 1);
	}
}

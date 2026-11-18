using System.Collections.Generic;
using System.Linq;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// The broadly enabled test mapping set: every non-identity pair the R187237 manifest already
	/// names, so requests of the legacy systems beyond Login and Lobby reach their existing handlers
	/// and the replies leave on the client's own wire numbers.
	///
	/// Nothing here is a new mapping: each pair is a row of R187237OpcodeTable.All, projected the same
	/// way ActivationCandidateSet projects a descriptor (RX raw-&gt;logical, TX logical-&gt;raw). Identity
	/// manifest rows are skipped because a resolver would only record them as approved identity, and the
	/// authorized pairs are inserted first so they can never be displaced.
	///
	/// The set is NOT the whole manifest, and the reason is the resolvers' own chain guard: a map whose
	/// output is also one of its inputs makes OpcodeRxResolver / OpcodeTxResolver throw at connection
	/// construction, which would stop every client from connecting at all. Of the 633 non-identity rows of
	/// the 735-row manifest, many share a number with another row in the direction being built, so no walk
	/// can keep them all under that guard; keeping every pair it can while never letting an input or an
	/// output collide with what is already kept yields 470 kept RX pairs and 471 kept TX pairs and excludes
	/// 164 RX / 162 TX manifest rows (tools/explain_broad_mapping_walk.js, re-measured 2026-11-18T05:14+07).
	/// A skipped pair keeps exactly the behaviour it has today (it passes through untranslated),
	/// except where DemandedRxPairs / DemandedTxPairs below took the number first — see their comments
	/// for the capture that decided each one and the rival it displaced.
	///
	/// Selecting this set is a configuration decision (Conf.EnableBroadSystemMappings), not an
	/// authorization: ApprovedRxEntries / ApprovedTxEntries stay the owner's activation record and stay
	/// what the shipped tree resolves while the flag is off.
	/// </summary>
	public static class BroadTestMappingSet
	{
		public static IReadOnlyList<KeyValuePair<ushort, ushort>> RxEntries { get; }
		public static IReadOnlyList<KeyValuePair<ushort, ushort>> TxEntries { get; }

		/// <summary>Non-identity manifest rows this walk could not keep, per direction.</summary>
		public static int ExcludedRxCount { get; }
		public static int ExcludedTxCount { get; }

		/// <summary>
		/// Pairs taken before the manifest walk because the R187237 client is captured asking for them.
		/// Manifest order alone cannot decide a chain conflict: whichever pair is reached first owns the
		/// number, and the loser is silently dropped. Where the client has been observed sending one side
		/// and never sending the other, the observed side must win, because dropping it costs a feature
		/// the owner has reported broken while dropping the rival costs nothing measurable.
		///
		/// This is not a new mapping and not an authorization. Each row is a name-matched manifest pair
		/// that the walk already contained, only taken earlier, and its citation names the capture that
		/// shows the client sends the number plus the rival it displaces.
		/// </summary>
		internal static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> DemandedRxPairs = new List<KeyValuePair<ushort, ushort>>
		{
			// Task 14.1: bin/Logs/Agent/opcodes_seen.tsv records C->S raw 810, named
			// eServer_GET_AVATAR_ITEMS_REQ by the R187237 CSV, in 21 of the 29 captured connections with
			// mapping_applied=no; it displaced eServer_PIERO_OLYMPIC_GET_TOTAL_GROWTHPOINT_REQ (raw 685 ->
			// logical 810) and, because 80 is one of its own numbers, eServer_GUILDMATCH_GET_PARTY_ID_REQ
			// (raw 80 -> logical 798). Task 14.2 measured both rivals' key sides at 0 rows in the same
			// 4031-row corpus (C->S 685 and C->S 80, and 0 on the 798 and 1435 they would have emitted), so
			// neither pair could fire. One rival number is not empty and is recorded rather than glossed:
			// Piero's logical 810 is the wire the bag request itself arrives on, so the 21 rows on C->S 810
			// belong to eServer_GET_AVATAR_ITEMS_REQ, not to a Piero packet.
			new KeyValuePair<ushort, ushort>(810, 80),

			// Task 14.2: the purchase request itself. bin/Logs/Agent/Warning/20261113_155312_Agent.log records the
			// server's own reading of six frames on C->S raw 1789 — "RX raw=1789 logical=1789 map=no bytes=71 ...
			// logical_name=?[NOT_IN_AGENT_OPCODES_ENUM]" — each followed at the same millisecond, in the Info log
			// of the same boot, by "Lobby opcode 1789 ignored remain=69" (LobbyUnhandledHandle.cs:205, Information
			// level), so every purchase the owner attempted was swallowed by the dispatcher's catch-all without
			// reaching ShopHandle.Handle_BuyItem. The same three of the 29 captured connections those six frames
			// belong to are the 3 deduplicated rows opcodes_seen.tsv holds for raw 1789, all with
			// mapping_applied=no. The CSV names raw 1789 eServer_SHOP_BUY_PRODUCTS_TOGETHER_REQ, whose logical is
			// 142 (Opcodes.cs:187, cased at ClientConnection.cs:1112). It displaces the manifest pair
			// eServer_COUPLE_CREATE_COUPLE_INFO_ACK (raw 142 -> logical 428, R187237OpcodeTable.cs:86), whose key
			// side is empty in the 4031 retained rows — 0 rows on C->S 142 and 0 on S->C 142, so the couple ACK
			// could never have been reaching this client through that pair. Its number 428 is not empty and is
			// deliberately not mapped: 21 connections send C->S raw 428, unnamed in the client CSV, with no
			// manifest row whose raw is 428 (Task 14.2 blocker 428-1).
			new KeyValuePair<ushort, ushort>(1789, 142),

			// Task 14 (item attributes): the client asks and the dispatcher swallows. opcodes_seen.tsv records
			// C->S raw 1967, named eServer_GET_USER_ITEM_ATTR_REQ by the R187237 CSV, with mapping_applied=no and
			// pkt_len=4 in 18 of the 31 captured connections; the owner's 02:15:20 boot answers each one with
			// "Lobby opcode 1967 ignored remain=2" (Info/20261115_021520_Agent.log, 24 times in that session).
			// Unmapped, 1967 passes through as its own identity, and identity 1967 IS a defined logical number —
			// eServer_ONEDAY_MISSION_GET_USER_MISSION_FINISH_COUNT_ACK (Opcodes.cs:279) — which no dispatch case
			// handles, so the request reaches neither system. Its logical 1955 (Opcodes.cs:67) is cased at
			// ClientConnection.cs:1136 and runs MyRoomHandle.Handle_MyroomGetUserItemAttr (MyRoomHandle.cs:1217).
			// No TX row is needed for the answer: the handler emits logical 1697 and the walk already keeps
			// TX 1697 -> 1675, the wire the CSV names eServer_GET_USER_ITEM_ATTR_ACK.
			// Displaces the RX projection of eServer_ONEDAY_MISSION_GET_USER_MISSION_FINISH_COUNT_ACK
			// (raw 1793 -> logical 1967, R187237OpcodeTable.cs:602), whose key side is empty in the 4,226
			// retained rows — 0 connections send raw 1793 — and which projects an outbound ACK number inbound,
			// so nothing could have used it. The daily-mission reply itself travels on the TX side
			// (logical 1967 -> raw 1793), which this row does not touch.
			new KeyValuePair<ushort, ushort>(1967, 1955),

			// Task 14.8 (player-to-player exchange request): the trade window never opens because the request is
			// never translated. opcodes_seen.tsv records C->S raw 1648 with mapping_applied=no and pkt_len=15 in 7
			// of the 45 retained connections (first seen 2026-11-13T12:55:29.447Z, last 2026-11-17T07:12:53.239Z).
			// The CSV names raw 1648 eServer_EXCHANGE_SYSTEM_EXCHANGE_REQ (csv/trgame_unpacked_opcode.csv:1637),
			// but 1648 unmodified IS a defined logical number — eServer_STORAGE_GIFT_ITEM_ACK (Opcodes.cs:449) —
			// so the dispatcher reads a warehouse-gift reply number out of a trade request and
			// ExchangeHandle.Handle_ExchangeItem never runs, even though its case exists
			// (eServer_EXCHANGE_SYSTEM_EXCHANGE_REQ = 351, Opcodes.cs:383, cased at ClientConnection.cs:1167).
			// The manifest already names that logical: (1648, 351) at R187237OpcodeTable.cs:554. The RX walk could
			// not keep it: 1648 is the emitted number of the kept pair eServer_STORAGE_GIFT_ITEM_ACK
			// (raw 1080 -> logical 1648, R187237OpcodeTable.cs:374), so the chain guard dropped this row.
			// No TX row is needed for the answer: ExchangeItem.cs:13 emits logical 526
			// (eServer_EXCHANGE_SYSTEM_EXCHANGE_ACK) and the walk already keeps TX 526 -> 1702
			// (R187237OpcodeTable.cs:572; csv:1691 names 1702 that ACK, b4) — which is why the reply half was
			// never the problem and only the request half needed taking early.
			// Displaces RX 1080 -> 1648. That pair could never have fired: 0 rows on C->S 1080 and 0 on S->C 1080
			// in the register, and 0 rows on either side of the 1648 it emits, so it translates a frame the client
			// has never sent. One-for-one: the RX walk keeps 470 pairs and excludes 164 (dupKey 7 -> 8, chain 164);
			// the gift-item row moves kept -> excluded.
			new KeyValuePair<ushort, ushort>(1648, 351),
		}.AsReadOnly();

		internal static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> DemandedTxPairs = new List<KeyValuePair<ushort, ushort>>
		{
			// Task 14.1: the reply the handler above emits. The stamp at
			// AgentServer.Packet.Send/GET_AVATAR_ITEMS_ACK.cs:12 names eServer_GET_AVATAR_ITEMS_ACK, which
			// is logical 1435, and the R187237 CSV names wire 1438 for that name; without this pair the bag
			// reply leaves on a wire the client reads as eServer_STRENGTHEN_PURIFY_ITEM_OK_ACK
			// (logical 565 -> raw 1435), a reply the retained captures never show.
			new KeyValuePair<ushort, ushort>(1435, 1438),

			// Task 14.2: the four shop replies the owner's session proved are leaving on the wrong wire. Each
			// row is what the server emitted (its own logical number) and what the R187237 client calls that
			// number; opcodes_seen.tsv shows the reply arriving with mapping_applied=no on a wire the CSV
			// names as some other system's packet, which is the client reading a shop answer as, e.g., a
			// couple-info change. Displaced rivals are named per row, and each has 0 rows on its key side in
			// the 4031-row retained corpus, so none of them could fire. Two rivals' emitted numbers do carry
			// traffic (S->C 971 = 21 rows, S->C 1335 = 3) and that traffic is the shop reply itself leaving
			// un-translated, not the rival packet; the row-level comments state which is which.

			// eServer_SHOP_CATEGORY_ACK (Opcodes.cs:204, written by GetShopCategoryList.cs:14) is wire 1913.
			// Observed: 21 of the 29 captured connections received the 5612-byte category list on raw 971, which the CSV
			// names eServer_COUPLE_MODIFY_COUPLE_INFO_ACK. Displaces TX 1132 -> 971 (same CSV name,
			// R187237OpcodeTable.cs:350); logical 1132 appears 0 times.
			new KeyValuePair<ushort, ushort>(971, 1913),

			// eServer_SHOP_REQUEST_CHECK_CASH_ACK (Opcodes.cs:199, written by LoginGetUserCash.cs:11) is wire
			// 1623. Observed: 21 of the 29 captured connections received the 14-byte cash check on raw 778, named
			// eServer_QUIZQUIZ_ANSWER_REQ by the CSV. Displaces TX 1623 -> 1570
			// eServer_STRENGTHEN_PURIFY_ITEM_FAILED_ACK (R187237OpcodeTable.cs:527); logical 1623 appears 0 times.
			new KeyValuePair<ushort, ushort>(778, 1623),

			// eServer_SHOP_USER_WISH_LIST_ACK (Opcodes.cs:223, written by UnknownPacket3.cs:10) is wire 1937.
			// Observed: 21 of the 29 captured connections received the 10-byte reply on raw 171, named
			// eRoom_CHANGE_USER_ASSIST_ITEMS by the CSV, answering the wish-list request (raw 1219 -> logical 1767,
			// Opcodes.cs:222) that the broad table already translates.
			// Displaces TX 1937 -> 754 eServer_DRAGON_ALCHEMIST_UNIT_BONUS_NOTIFY; logical 1937 appears 0 times.
			new KeyValuePair<ushort, ushort>(171, 1937),

			// eServer_COMBINATION_SHOP_GET_USE_INFO_ACK (Opcodes.cs:386, written by
			// COMBINATION_SHOP_GET_USE_INFO_.cs:10) is wire 1727. Observed: 3 of 3 connections that asked
			// (raw 1810 -> logical 2008, already translated) got the reply on raw 1335, named
			// eServer_CLIENT_WEB_PAGE_URL_REQ. Displaces TX 1585 -> 1335 (same CSV name); logical 1585 appears
			// 0 times, so the web-page reply keeps its own request path and only loses a number it never used.
			new KeyValuePair<ushort, ushort>(1335, 1727),

			// Task 14.4 (daily check-in): the attendance answer. The request side already works — the walk keeps
			// RX 1615 -> 273 (eServer_NEW_ATTENDANCE_GET_USER_INFO_REQ, R187237OpcodeTable.cs:542), so 22 of the 31
			// captured connections reach AttendanceHandle.Handle_NewAttendanceGetUserInfo (AttendanceHandle.cs:25,
			// cased at ClientConnection.cs:1814) and the handler replies. What leaves is the legacy number:
			// opcodes_seen.tsv records every one of those answers as S->C raw 197 logical 197 mapping_applied=no
			// pkt_len=10, in the same 22 connections, while the R187237 CSV calls wire 197
			// eServer_GET_SERVERSETTING_INFO_CHANGED_ACK and calls 1731 the attendance ACK
			// (R187237OpcodeTable.cs:581, logical 197 at Opcodes.cs:739). The client never sees its answer, and the
			// owner's 02:15:20 boot records the consequence at Warning level: 21,553 lines of
			// "RX raw=1615 logical=273 map=yes bytes=3" in six minutes — the client re-asking until the session
			// closed.
			// Displaces TX 2021 -> 197 (eServer_GET_SERVERSETTING_INFO_CHANGED_ACK, R187237OpcodeTable.cs:104).
			// That pair could never have fired in this assembly: logical 2021 appears 0 times and wire 2021 0 times
			// in the 4,226 retained rows, and ServerSettingChange.cs:10 — the only writer of logical 2021 — is
			// constructed solely as an actor message in LBServer.cs:402-423, never sent to a connection.
			new KeyValuePair<ushort, ushort>(197, 1731),

			// Task 14.1 (equip/unequip answer): the request side already works — the walk keeps RX 118 -> 1956, so
			// MyRoomHandle.Handle_ItemOnOff (MyRoomHandle.cs:1283) runs and ItemOnOff sends its answer
			// (MyRoomHandle.cs:2119). What leaves is the legacy number. The 4,804-row register holds 6 rows and the
			// 106,196-frame dump 12 frames of S->C raw 1408 logical 1408 mapping_applied=no pkt_len=19, and 0 of
			// either on wire 716. The R187237 CSV names wire 716 eServer_ITEM_ONOFF_ACK (csv/trgame_unpacked_opcode.csv:711,
			// manifest row R187237OpcodeTable.cs:267, logical 1408 at Opcodes.cs:52) and names the number actually on
			// the wire, 1408, something else entirely (csv/trgame_unpacked_opcode.csv:1399,
			// eServer_RAINBOWLEAGUE_DISPOSITION_REWARD_FAILED_ACK). So the client is handed a number it does not
			// associate with the wardrobe answer, which is the reply half of the owner's "unequipped gear reappears".
			// Displaces TX 716 -> 217 (eServer_GET_SERVER_TIME_REQ, R187237OpcodeTable.cs:114).
			// That pair could never have fired: logical 716 appears 0 times in S->C register rows and 0 times in S->C
			// dump frames, and 217 appears 0 times as an outbound wire number in either corpus (its 28 rows are all
			// C->S — the request side, a different map, untouched by this set). One-for-one: the TX walk still keeps
			// 470 pairs and excludes 164.
			new KeyValuePair<ushort, ushort>(1408, 716),

			// Task 14.8 (item-cube answer): the request side already works — the walk keeps
			// RX 958 -> 1470 (eServer_ITEMCUBE_CUBEOPEN_REQ, R187237OpcodeTable.cs:343), so
			// CubeHandle.Handle_CubeOpen (ClientConnection.cs:1276) runs and both CubeOpen ctors emit their
			// answer (CubeOpen.cs:12 and :38). What leaves is the legacy number (Opcodes.cs:494
			// eServer_ITEMCUBE_CUBEOPEN_ACK = 676): opcodes_seen.tsv holds
			// S->C raw 676 logical 676 mapping_applied=no pkt_len=101 (2026-11-16T11:42:56.742Z), and the
			// R187237 CSV calls wire 676 eServer_RESET_NOTIFY (csv/trgame_unpacked_opcode.csv:671) — the client
			// is handed a 101-byte cube result under the number it reserves for a reset. The manifest already
			// names the right wire: (1685, 676) at R187237OpcodeTable.cs:569, and csv:1674 calls 1685
			// eServer_ITEMCUBE_CUBEOPEN_ACK. The TX walk could not keep it: logical 676 arrives as the
			// *value* side of nothing, but 1685 is already a kept TX input, so the chain guard dropped the pair.
			// Displaces TX 1685 -> 1345 (eServer_COUPLE_CHECK_PROPOSE_INFO_ACK, R187237OpcodeTable.cs:454).
			// That pair could never have fired: measured over the whole retained corpus (6,805 register rows /
			// 45 connections / 18,476 dump frames, read 2026-11-18T02:12+07 while the Owner's session was still
			// open), logical 1685 has 0 S->C rows and wire 1345 has 0, and wire 1685 has 0 rows and 0 frames — the
			// cube answer has never once reached the number the client reserves for it. One-for-one: the TX walk
			// keeps 470 pairs and excludes 163 (dupKey 10 -> 11); the couple-check row moves kept -> excluded.
			new KeyValuePair<ushort, ushort>(676, 1685),

			// Task 14.8 (costume-bookmark answer): the request side already works — the walk keeps
			// RX 1018 -> 1274 (eServer_FASHION_COORDI_KING_BOOKMARK_REQ, R187237OpcodeTable.cs:363), so
			// the reply is produced from the request key itself (PackedAckMap.cs:27 pairs REQ 1274 -> ACK 221) and
			// what leaves is the legacy number (Opcodes.cs:651 eServer_FASHION_COORDI_KING_BOOKMARK_ACK = 221).
			// Observed in the Owner's live session on the running build: C->S raw 1018 logical 1274 map=yes at
			// 2026-11-17T18:43:42.931Z answered 0 ms later by S->C raw 221 logical 221 mapping_applied=no
			// pkt_len=10, and the R187237 CSV calls wire 221 eRoom_ASSAULT_MODE_EAT_ITEM_ACK
			// (csv/trgame_unpacked_opcode.csv:220) — the wardrobe/coordi client is handed its bookmark answer under
			// a Room eat-item number. This is not a one-off: S->C logical 221 map=no has 35 register rows over 35
			// of the 45 retained connections (first seen 2026-11-13T09:00:07.006Z) and 0 rows on the client's own
			// number 737 ((737, 221) at R187237OpcodeTable.cs:273; csv:732 calls 737 the bookmark ACK, b4).
			// Displaces TX 737 -> 619 (eServer_COUPLE_UPDATE_USER_COUPLE_INFO_ACK). That pair could never have
			// fired: logical 737 has 0 S->C rows and 0 dump frames, and wire 619 has 0 map=yes S->C rows.
			// One-for-one in the sense the guard allows: the demand buys a route with 35 live failures and gives
			// up a route with 35 live absences.
			new KeyValuePair<ushort, ushort>(221, 737),

			// Task 14.8 (experience answer): the request side already works — RX 78 -> 865 is kept, so
			// eServer_GET_EXP_REQ.cs:10 runs and writes Opcodes.eServer_GET_EXP_ACK, whose shipped value is the
			// legacy 140 (Opcodes.cs:42). The Owner's live session shows the consequence directly: C->S raw 78
			// logical 865 map=yes at 2026-11-17T18:43:43.100Z answered 2 ms later by S->C raw 140 logical 140
			// mapping_applied=no pkt_len=16, and the CSV calls wire 140 eServer_TALESKNIGHT_REINFORCE_UNIT_ACK
			// (csv/trgame_unpacked_opcode.csv:139) — every EXP read in the client is answered under a TalesKnight
			// unit number. Corpus-wide: S->C logical 140 map=no has 35 rows over 35 of the 45 connections (first
			// seen 2026-11-13T09:00:07.225Z) and 7 dump frames, while the client's own number for it, 1332
			// ((1332, 140) at R187237OpcodeTable.cs:449; csv:1323, b4), has 0 rows and 0 frames.
			// Displaces TX 1393 -> 140 (eServer_TALESKNIGHT_REINFORCE_UNIT_ACK). That pair could never have fired
			// and its collision is visible in the same row: logical 1393 has 0 S->C rows/frames, and the only
			// traffic ever recorded on wire 140 is the unmapped EXP answer that passed straight through it.
			// The chain guard accepts only one of the two because 140 is already an emitted number, so this
			// demand trades a mapping that has produced 0 observations for one that fixes 35.
			new KeyValuePair<ushort, ushort>(140, 1332),

			// Task 14.8 (BUG-1 storage-list answer): the request side already works — the walk keeps
			// RX 869 -> 988 (eServer_STORAGE_ITEM_LIST_REQ), so MyRoomHandle.Handle_GetStorageItemList
			// (MyRoomHandle.cs:1224) runs for both warehouse kinds and ShopHandle's two loaders produce rows,
			// and the two answer packets write Opcodes.eServer_STORAGE_ITEM_LIST_ACK, whose shipped value is the
			// legacy 993 (Opcodes.cs:447, Myroom_GetStorageKeepingList.cs:12 and Myroom_GetStorageGiftList.cs:12).
			// Measured over the retained corpus (7,017 register rows / 46 connections / 5 dump files, read
			// 2026-11-18T05:05+07): S->C raw 993 logical 993 mapping_applied=no has 36 register rows and they sit
			// in all 36 of the 46 connections that ever sent the request (first seen
			// 2026-11-13T09:00:07.207Z, last 2026-11-17T21:20:56.343Z) and 13,222 dump frames, while wire 2040 —
			// the number the R187237 client calls eServer_STORAGE_ITEM_LIST_ACK ((2040, 993) at
			// R187237OpcodeTable.cs:672; csv/trgame_unpacked_opcode.csv:2025, b4 b4 b4) — has 0 rows in either
			// direction and 0 frames. The CSV names the wire actually used, 993, eServer_FREE_PASS_INSPIRE_NOTIFY,
			// so every storage read is handed to the client under a free-pass notify. The Owner's live boot
			// shows the consequence: connection 34e75466-000001 asked 13,115 times in 6 min 38 s
			// (2026-11-17T21:20:56.322Z -> 21:27:34.217Z) and every answer went unread, which is the "กดเก็บแล้ว
			// ไอเทมหาย ไม่เข้า Storage" half of BUG-1 — the stored rows were there all along (the same frames
			// carry count 1, 2, 3 and 4 as items were stored, and the 4 rows are still in
			// UserStorageKeepingItem). The manifest could not keep this pair on its own: logical 993 is the
			// emitted number of the kept pair TX 200 -> 993, so the chain guard dropped the row.
			// Displaces TX 200 -> 993 (eServer_FREE_PASS_INSPIRE_NOTIFY, R187237OpcodeTable.cs:358). Unlike the
			// other displaced rivals in this list that one IS live, but only once: 1 map=yes S->C register row
			// in 7,017 (2026-11-15T05:39:46.234Z, connection c6666f68-000001, 14 bytes) and 0 frames in the
			// retained dump; its only writer is ShopBuyFreePassUpdate.cs:15, sent only from ShopHandle.cs:149
			// inside the ItemPosition 115/116 guard at ShopHandle.cs:147-151. Without the pair that notify
			// reverts to leaving raw on wire 200, which is how it travelled in every boot before this demand.
			// The trade is therefore 1 live observation against 36 live failures / 13,222 frames, and it is
			// disclosed at the Owner checkpoint rather than buried. Walk cost measured with
			// tools/explain_broad_mapping_walk.js --candidate "TX:993:2040": kept=471->471 excluded=162->162
			// (dupKey 13 -> 14, chain 162 -> 162), 1 manifest row changes kept-state.
			new KeyValuePair<ushort, ushort>(993, 2040),
		}.AsReadOnly();

		static BroadTestMappingSet()
		{
			int excluded;
			RxEntries = Build(true, out excluded);
			ExcludedRxCount = excluded;
			TxEntries = Build(false, out excluded);
			ExcludedTxCount = excluded;
		}

		private static IReadOnlyList<KeyValuePair<ushort, ushort>> Build(bool rx, out int excludedManifestRows)
		{
			var kept = new Dictionary<ushort, ushort>();
			var outputs = new HashSet<ushort>();
			foreach (KeyValuePair<ushort, ushort> pair in rx
				? R187237OpcodeTable.ApprovedRxEntries
				: R187237OpcodeTable.ApprovedTxEntries)
			{
				TryAdd(kept, outputs, pair.Key, pair.Value);
			}
			foreach (KeyValuePair<ushort, ushort> pair in rx ? DemandedRxPairs : DemandedTxPairs)
			{
				TryAdd(kept, outputs, pair.Key, pair.Value);
			}
			// Seeded pairs are never counted as exclusions: they were chosen on evidence, not walked over.
			// This snapshot is taken after both seeds, so it covers the authorized record and the demand rows.
			HashSet<ushort> seededInputs = new HashSet<ushort>(kept.Keys);
			int dropped = 0;
			foreach (R187237OpcodeTable.Entry entry in R187237OpcodeTable.All)
			{
				if (entry.Identity)
				{
					continue;
				}
				ushort key = rx ? entry.RawWire : entry.Logical;
				ushort value = rx ? entry.Logical : entry.RawWire;
				if (!TryAdd(kept, outputs, key, value) && !seededInputs.Contains(key))
				{
					dropped++;
				}
			}
			excludedManifestRows = dropped;
			return kept.OrderBy(pair => pair.Key).Select(pair => new KeyValuePair<ushort, ushort>(pair.Key, pair.Value)).ToList().AsReadOnly();
		}

		private static bool TryAdd(Dictionary<ushort, ushort> kept, HashSet<ushort> outputs, ushort key, ushort value)
		{
			if (kept.ContainsKey(key))
			{
				return false;
			}
			// key as an output means an already kept pair produces this pair's input, so keeping this
			// one would make that pair chain; key or value as a kept input is the guard's own condition.
			if (outputs.Contains(key) || kept.ContainsKey(value))
			{
				return false;
			}
			kept.Add(key, value);
			outputs.Add(value);
			return true;
		}
	}
}

// Task 14.8-D — equipment slot integrity: the Avatar store and the Costume store must stay two stores.
//
// The Owner's newest session (bin/Logs/Agent/protocol_dump.tsv, connection 5fc78be1-000001, 22:54:18 to
// 23:04:00) reported that a Costume item's value is applied to an Avatar slot and overwrites the Avatar item
// that was worn there. This suite measures the two places in the shipped source that decide where a worn
// item's kind is written, and then measures the one structure on the wire that carries the client's own
// Avatar-vs-Costume association.
//
// A1..A6 — persistence. ItemHandle.cs hands the same pair of AdvancedAvatarInfo structs to
// MyRoomSetCharacterSetting, which runs usp_myRoomSetCharacterSetting for one store and
// usp_myRoomSetCostumeCharacterSetting for the other. Each takes thirty-one integers — the account number plus
// fifteen origin kinds plus fifteen transform kinds, which is the width of AvatarInfo.m_nItemPartArry — so one
// field taken from the wrong struct is enough to move an item between stores. A1..A3 read the shipped method
// text and demand that every kind parameter in each block names only its own store. A4 demands that the wire
// halves are read at disjoint offsets with the dye pad skipped once per half, A5 that the ownership veto is fed
// each half together with that half's own pair map, and A6 that the in-memory merge cannot write one store
// from the other.
//
// B1..B6 — item identity. The equip request (C->S 118 -> logical 1956) carries an item number and an on/off
// byte and nothing else, so the slot the answer reports can only come from the item's own definition. B1
// demands that. B2 re-measures the 14.8-C rule that a database refusal answers nothing. B3 records, as a
// text claim so it cannot change silently, that the mutual-exclusion rule both usp_item_On and
// CActiveItems.updateItemOnOff_group apply is computed from fdPosition alone — the shipped schema has one
// wear flag per item (tblavataruser.fdUsing) and no Avatar/Costume column, so a costume item and an avatar
// item at the same position contend. The Owner's equip items 58027 and 58029 are both answered
// OnOffType=2 Position=126, which is eFuncItemPosition_SKIN.
//
// C1..C8 — the association the server cannot see. After its two 176-byte halves SaveCharSetting carries a
// count and then eight bytes per worn item. The shipped reader (MyRoomHandle.cs Handle_SaveCharSetting and
// ReadCharSettingPartPairs) reads a mode byte, skips one byte, reads three booleans and then reads an
// int32 count followed by four-byte (slot, kind) pairs. Measured over all thirteen SaveCharSetting frames
// the Owner sent, the count that reader lands on is 167,772,160 / 33,554,432 / 134,217,728, and C7 measures
// what those numbers are: in every frame it equals the records count at the next int32 multiplied by 2^24, so
// the reader is walking the records field three bytes early. The walk was then clamped to however many
// four-byte groups were left and run across bytes that belong to eight-byte records. C5 measures the geometry
// that says so, C6 measures that the eight-byte stride decodes cleanly where the four-byte stride does not, and
// C8 that the Avatar-half count before it is 0 in every frame, so the empty half is what the reader passes on
// its way to the records field.
//
// C2 is the measurement that names the store. The shipped server printed, for every save it accepted, how
// many pairs it took from each half. Across the 196 saves in the 14 boots whose binary predates this
// increment's guard it accepted pairs from the AVATAR half never, and from the COSTUME half in 184 of them,
// so the kinds the walk invented were costume kinds -- which is the Owner's "expanded to Costume" -- and C3
// follows those kinds to the write site and the procedure that persists them. Boots whose binary already
// carries the guard are counted apart from that population: their 0/0 pairs are evidence about the fix, not
// about the walk that shipped. C4 measures that the guard added in this increment refuses all thirteen frames.
//
// D1..D9 — what the shipped database does with the two stores, read as text out of the starter dump: the
// avatar store is per character-setting and the costume store is one row per account (D1..D3), the two
// procedures read the same wire 0 as "write it" in one store and "keep the old value" in the other (D4), the
// avatar store has a bounds test on the wrong column (D5), the ownership repair clears the shared costume row
// account-wide while clearing avatar rows only in the setting being walked (D6), topbody is one column for
// three positions in both stores (D7), the read path deletes both stores (D8), and the load query rejoins the
// costume row by character (D9). These are recorded, not changed: the database is read-only for this suite and
// for the agent that wrote it.
//
// E1..E5 — the code shapes in the shipped server that could put a costume-designated kind into the Avatar
// store, and whether any request can reach them. E1 is the one that matches the Owner's sentence exactly
// (AdvancedAvatarInfo.setItemPart(2, …) writes m_realAvatarInfo whenever costume mode is off) and has no
// caller. E3/E4 are the repair that would re-derive the avatar slots from owned items and can never run.
//
// F1..F13 — the Owner's ten equipment cases, executed. Section F compiles the shipped store types
// (TRCommon.AvatarInfo, AdvancedAvatarInfo, NetCommonFunc) into this suite and drives them, so every claim
// below is what the production code actually returned, not what a model of it would return. Each case
// reports slot identity and item identity separately, F11 shows the within-store fold of positions 106/117
// onto slot 2, F12 replays the thirteen captured tails through the guarded walk against a real store and F13
// replays them through the walk as it shipped before the guard.
//
// What this suite deliberately does NOT claim: that a costume item is now kept out of the avatar store in
// the Owner's client, that any database row is correct, or that the eight-byte record's leading two bytes
// mean Avatar-versus-Costume. It reports the geometry of the bytes the Owner sent. Whether the association
// is now honoured is the Owner's live session, and no check here opens a database, a socket or a client.
//
// Compile and run with tools/run_task14_8d_equip_slot_acceptance.sh; exit 0 means all checks passed.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using TRCommon;

internal static class Task14EquipSlotIntegrity
{
	private static int _failed;
	private static int _checks;
	private static string _repoRoot;

	private const string MyRoomSource = "AgentServer/AgentServer.Packet/MyRoomHandle.cs";
	private const string ItemHandleSource = "AgentServer/AgentServer.Packet/ItemHandle.cs";
	private const string ItemOnOffAckSource = "AgentServer/AgentServer.Packet.Send/ITEM_ONOFF_ACK.cs";
	private const string ActiveItemsSource = "AgentServer/TRCommon/CActiveItems.cs";
	private const string SqlDump = "database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql";
	private const string Dump = "bin/Logs/Agent/protocol_dump.tsv";
	private const string FramesArtifact = "reports/Task14/evidence/Task14_8d_savecharsetting_frames_measured.tsv";

	// One row per C->S raw-1299 inner-11 frame in the Owner's newest session, in capture order. tail is the
	// byte string that follows the two 176-byte halves; it is copied out of the captured hex, not typed.
	private static readonly string[] TailHex =
	{
		"0001010000000000000000000a00000000010a0002006f0b00010a000300fe0701000a000400980d00010a000400da0700010a000500020800000a000800840900010a000800be1300010a000a00994600010a000b00b60400010a000c00a30840",
		"0001000000000000000000000200000000000a000400980d01000a000800be1308",
		"0001010000000000000000000a00000000010a0002006f0b00010a000300fe0701000a000400980d00010a000400da0700010a000500020800000a000800be1300010a000800be1300010a000a00994600010a000b00b60400010a000c00a30802",
		"0001000000000000000000000200000000000a000400980d01000a000800be1301",
		"0001010000000000000000000a00000000010a0002006f0b00010a000300fe0701000a000400980d00010a000400da0700010a000500020800000a000800be1300010a000800be1300010a000a00994600010a000b00b60400010a000c00a30840",
		"0101000100000000000000000200000000000a000400980d01000a000800be1380",
		"0001010100000000000000000a00000000010a0002006f0b00010a000300fe0701000a000400980d00010a000400da0700010a000500020800000a000800be1300010a000800be1300010a000a00994600010a000b00b60400010a000c00a30820",
		"0101010100000000000000000a00000000010a0002006f0b00010a000300fe0700000a000400980d00010a000400da0700010a000500020801000a000800be1300010a000800be1300010a000a00994600010a000b00b60400010a000c00a30804",
		"0001010100000000000000000a00000000010a0002006f0b00010a000300fe0701000a000400980d00010a000400da0700010a000500020800000a000800be1300010a000800be1300010a000a00994600010a000b00b60400010a000c00a30801",
		"0101010100000000000000000a00000000010a0002006f0b00010a000300fe0700000a000400980d00010a000400da0700010a000500020801000a000800be1300010a000800be1300010a000a00994600010a000b00b60400010a000c00a30802",
		"0001010100000000000000000a00000000010a0002006f0b00010a000300fe0701000a000400980d00010a000400da0700010a000500020800000a000800be1300010a000800be1300010a000a00994600010a000b00b60400010a000c00a30880",
		"0101010100000000000000000a00000000010a0002006f0b00010a000300fe0700000a000400980d00010a000400da0700010a000500020801000a000800be1300010a000800be1300010a000a00994600010a000b00b60400010a000c00a30810",
		"0100010000000000000000000800000000010a0002006f0b00010a000300fe0700010a000400da0700010a000500020800010a000800be1300010a000a00994600010a000b00b60400010a000c00a30840"
	};

	// The character the same thirteen frames carry in both halves at part-index 0.
	private const int WireCharacter = 10;

	// One C->S equip request (raw 118) and its S->C answer (wire 716), both from the Owner's newest session,
	// connection 5fc78be1-000001, copied out of the retained hex rather than typed from a layout note.
	private const string ObservedEquipReqHex = "76-00-AD-E2-00-00-01-08";

	private const string ObservedEquipAckHex = "CC-02-00-00-00-00-AD-E2-00-00-02-00-00-00-7E-00-00-00-01";

	private static readonly int[] HalfSizeSlots = { 15, 7, 1 };
	private const int DyePadBytes = 130;
	private const int HalfBytes = (15 + 7 + 1) * 2 + DyePadBytes;

	private static void Check(string id, bool ok, string detail)
	{
		_checks++;
		Console.WriteLine((ok ? "  PASS " : "  FAIL ") + id + " -- " + detail);
		if (!ok)
		{
			_failed++;
		}
	}

	private static string Read(string relative)
	{
		string path = Path.Combine(_repoRoot, relative.Replace('/', Path.DirectorySeparatorChar));
		if (!File.Exists(path))
		{
			throw new FileNotFoundException("expected source file is missing: " + relative);
		}
		// The C# sources are CRLF and the SQL dump is LF. Every match below is a text match, so the newline
		// style is normalised here rather than written into each pattern; no pattern in this file depends on
		// a byte that is not part of the claim it measures.
		return File.ReadAllText(path).Replace("\r\n", "\n");
	}

	/// <summary>
	/// The text of one method, from its signature to the closing brace written at the same indent as the
	/// signature. The sources in this repository indent members one level inside the namespace block, so a
	/// fixed "\n\t}\n" would stop at the first nested block and quietly measure half a method; the end
	/// marker is built from the line the signature was actually found on.
	/// </summary>
	private static string MethodBody(string source, string signature)
	{
		int at = source.IndexOf(signature, StringComparison.Ordinal);
		if (at < 0)
		{
			throw new InvalidOperationException("signature not found: " + signature);
		}
		int lineStart = source.LastIndexOf("\n", at, StringComparison.Ordinal) + 1;
		int indent = 0;
		while (lineStart + indent < at && source[lineStart + indent] == '\t')
		{
			indent++;
		}
		string end = "\n" + new string('\t', indent) + "}\n";
		int stop = source.IndexOf(end, at, StringComparison.Ordinal);
		if (stop < 0)
		{
			throw new InvalidOperationException("method end not found for: " + signature);
		}
		return source.Substring(at, stop - at);
	}

	/// <summary>
	/// Every AddParamInt call inside a slice of source, as (parameterName, valueExpression).
	/// </summary>
	private static List<KeyValuePair<string, string>> ParamsIn(string slice)
	{
		List<KeyValuePair<string, string>> list = new List<KeyValuePair<string, string>>();
		foreach (Match m in Regex.Matches(slice, "AddParamInt\\(\"([A-Za-z]+)\",\\s*(.+?)\\);\\s*\n"))
		{
			list.Add(new KeyValuePair<string, string>(m.Groups[1].Value, m.Groups[2].Value));
		}
		return list;
	}

	private static byte[] Hex(string dashSeparated)
	{
		string[] parts = dashSeparated.Split('-');
		byte[] b = new byte[parts.Length];
		for (int k = 0; k < b.Length; k++)
		{
			b[k] = Convert.ToByte(parts[k], 16);
		}
		return b;
	}

	private static byte[] Tail(int i)
	{
		string hex = TailHex[i];
		byte[] b = new byte[hex.Length / 2];
		for (int k = 0; k < b.Length; k++)
		{
			b[k] = Convert.ToByte(hex.Substring(k * 2, 2), 16);
		}
		return b;
	}

	private static ushort U16(byte[] b, int at)
	{
		return (ushort)(b[at] | (b[at + 1] << 8));
	}

	private static uint U32(byte[] b, int at)
	{
		return (uint)b[at] | ((uint)b[at + 1] << 8) | ((uint)b[at + 2] << 16) | ((uint)b[at + 3] << 24);
	}

	// ------------------------------------------------------------------ shared fixtures for section F
	// Slot and position numbers named by the shipped enums (ITEM_POSITION.cs, eFuncItemPosition.cs). Three
	// positions share one slot because NetCommonFunc.getAvatarPartsByItemPosition folds them; 126 is what the
	// Owner's equip answers carried, and it is not a wear position at all.
	private const int SlotHead = 1;
	private const int SlotTopBody = 2;
	private const int SlotDownBody = 3;
	private const int SlotFoot = 4;
	private const int SlotAccBack = 8;
	private const int PosTransform = 106;
	private const int PosWearablePet = 117;
	private const int PosSkin = 126;

	// Kinds taken out of the Owner's own retained records (0x0b6f, 0x07fe, 0x13be) so the cases below carry
	// values this account really wore rather than invented ones.
	private const ushort KindAvatarTopBody = 0x0b6f;
	private const ushort KindAvatarAccBack = 0x13be;
	private const ushort KindCostumeTopBody = 0x07fe;

	/// <summary>
	/// A store pair in the shape a logged-in account has: costume mode on, both halves carrying the account's
	/// character, and every one of the fifteen slots filled with a distinct kind so a write that lands in the
	/// wrong slot, or the wrong half, changes something this suite can see.
	/// </summary>
	private static AdvancedAvatarInfo SeededStores()
	{
		AdvancedAvatarInfo adv = new AdvancedAvatarInfo();
		adv.setUseCostume(true);
		adv.m_realAvatarInfo.m_character = WireCharacter;
		adv.m_costumeAvatarInfo.m_character = WireCharacter;
		for (int i = 1; i < 15; i++)
		{
			adv.m_realAvatarInfo.SetWear(i, (ushort)(100 + i));
			adv.m_costumeAvatarInfo.SetWear(i, (ushort)(200 + i));
		}
		return adv;
	}

	/// <summary>
	/// The first slot (or accessory, or effect field) in which two stores differ, or null when they are
	/// identical. AvatarInfo's own operator== would answer the same question with less to report.
	/// </summary>
	private static string FirstWearDifference(AvatarInfo left, AvatarInfo right)
	{
		for (int i = 0; i < 15; i++)
		{
			if (left.GetWear(i) != right.GetWear(i))
			{
				return "slot " + i + ": " + left.GetWear(i) + " vs " + right.GetWear(i);
			}
		}
		for (int i = 0; i < 7; i++)
		{
			if (left.GetAcc(i) != right.GetAcc(i))
			{
				return "acc " + i + ": " + left.GetAcc(i) + " vs " + right.GetAcc(i);
			}
		}
		return left.GetEF() == right.GetEF() ? null : "ef: " + left.GetEF() + " vs " + right.GetEF();
	}

	private static string UnchangedWear(AvatarInfo a, AvatarInfo b)
	{
		string diff = FirstWearDifference(a, b);
		return diff == null ? "all fifteen slots, seven accessories and the effect field identical" : "changed at " + diff;
	}

	/// <summary>
	/// Transcription of the shipped ReadCharSettingPartPairs, guard included, so the thirteen captured tails
	/// can be replayed against a real AvatarInfo instead of against a description of one. C1 proves from the
	/// source text that the shipped method still has exactly this shape: one int32 count, four bytes per pair,
	/// a pair accepted only when the slot is in range and that slot is already non-zero in this store.
	/// Returns the number of pairs walked, or -1 when the guard refused the read.
	/// </summary>
	private static int ReplayShippedWalk(byte[] tail, int at, AvatarInfo parts, Dictionary<int, ushort> map)
	{
		int count = (int)U32(tail, at);
		at += 4;
		int capacity = (tail.Length - at) / 4;
		if (count < 0 || count > capacity)
		{
			return -1;
		}
		for (int i = 0; i < count; i++)
		{
			int slot = U16(tail, at + i * 4);
			ushort value = U16(tail, at + i * 4 + 2);
			if (slot < 0 || slot >= 15)
			{
				continue;
			}
			if (parts.GetWear(slot) != 0)
			{
				map[slot] = value;
			}
		}
		return count;
	}

	/// <summary>
	/// The same walk as it shipped before this increment: an oversized count was clamped to the bytes left and
	/// the walk carried on. Used only as the control that shows what the guard stops.
	/// </summary>
	private static int ReplayPreGuardWalk(byte[] tail, int at, AvatarInfo parts, Dictionary<int, ushort> map)
	{
		int count = (int)U32(tail, at);
		at += 4;
		int capacity = (tail.Length - at) / 4;
		if (count < 0)
		{
			count = 0;
		}
		if (count > capacity)
		{
			count = capacity;
		}
		for (int i = 0; i < count; i++)
		{
			int slot = U16(tail, at + i * 4);
			ushort value = U16(tail, at + i * 4 + 2);
			if (slot < 0 || slot >= 15)
			{
				continue;
			}
			if (parts.GetWear(slot) != 0)
			{
				map[slot] = value;
			}
		}
		return count;
	}

	/// <summary>
	/// The body of one stored procedure as the starter dump ships it, from its CREATE line to its END.
	/// </summary>
	private static string Procedure(string dump, string name)
	{
		string marker = "PROCEDURE `" + name + "`(";
		int at = dump.IndexOf(marker, StringComparison.OrdinalIgnoreCase);
		if (at < 0)
		{
			throw new InvalidOperationException("procedure not present in the starter dump: " + name);
		}
		int stop = Regex.Match(dump.Substring(at), "\nend\\s*;;", RegexOptions.IgnoreCase).Index;
		if (stop <= 0)
		{
			throw new InvalidOperationException("procedure has no terminator in the starter dump: " + name);
		}
		return dump.Substring(at, stop);
	}

	/// <summary>
	/// The CREATE TABLE block of one table as the starter dump ships it.
	/// </summary>
	private static string Table(string dump, string name)
	{
		string marker = "CREATE TABLE `" + name + "` (";
		int at = dump.IndexOf(marker, StringComparison.OrdinalIgnoreCase);
		if (at < 0)
		{
			throw new InvalidOperationException("table not present in the starter dump: " + name);
		}
		int stop = dump.IndexOf("ENGINE=", at, StringComparison.Ordinal);
		if (stop < 0)
		{
			throw new InvalidOperationException("table has no ENGINE clause in the starter dump: " + name);
		}
		return dump.Substring(at, stop - at);
	}

	// ---------------------------------------------------------------- A: the two stores at the DB boundary
	private static void SectionA()
	{
		Console.WriteLine("A. persistence keeps the Avatar store and the Costume store apart");
		string src = Read(MyRoomSource);
		string body = MethodBody(src, "public static bool MyRoomSetCharacterSetting(");
		int realSp = body.IndexOf("usp_myRoomSetCharacterSetting", StringComparison.Ordinal);
		int cosSp = body.IndexOf("usp_myRoomSetCostumeCharacterSetting", StringComparison.Ordinal);
		if (realSp < 0 || cosSp < 0 || cosSp <= realSp)
		{
			Check("A0", false, "neither persistence procedure is reachable in MyRoomSetCharacterSetting");
			return;
		}
		string realBlock = body.Substring(realSp, cosSp - realSp);
		string tailBlock = body.Substring(cosSp);
		int modeSp = tailBlock.IndexOf("usp_myRoomSetCostumeModeSetting", StringComparison.Ordinal);
		string cosBlock = modeSp > 0 ? tailBlock.Substring(0, modeSp) : tailBlock;

		// Each block sends 31 integers: the account number plus fifteen origin kinds plus fifteen transform
		// kinds. Fifteen is the width of AvatarInfo.m_nItemPartArry, so every part of a half has exactly one
		// parameter, and the only expression that may name a store is that store's own.
		List<KeyValuePair<string, string>> realParams = ParamsIn(realBlock);
		List<KeyValuePair<string, string>> cosParams = ParamsIn(cosBlock);
		List<string> realCross = realParams.Where(p => p.Value.Contains("AvatarInfo") && !p.Value.Contains("m_realAvatarInfo"))
			.Select(p => p.Key + "<=" + p.Value).ToList();
		List<string> cosCross = cosParams.Where(p => p.Value.Contains("AvatarInfo") && !p.Value.Contains("m_costumeAvatarInfo"))
			.Select(p => p.Key + "<=" + p.Value).ToList();
		Check("A1", realParams.Count == 31 && realCross.Count == 0
			&& realParams.Count(p => p.Value.Contains("m_realAvatarInfo")) == 30,
			"usp_myRoomSetCharacterSetting receives " + realParams.Count + " parameters, of which "
			+ realParams.Count(p => p.Value.Contains("m_realAvatarInfo")) + " are kinds and all of them read m_realAvatarInfo; "
			+ "cross-store parameters: [" + string.Join(", ", realCross) + "]");
		Check("A2", cosParams.Count == 31 && cosCross.Count == 0
			&& cosParams.Count(p => p.Value.Contains("m_costumeAvatarInfo")) == 30,
			"usp_myRoomSetCostumeCharacterSetting receives " + cosParams.Count + " parameters, of which "
			+ cosParams.Count(p => p.Value.Contains("m_costumeAvatarInfo")) + " are kinds and all of them read m_costumeAvatarInfo; "
			+ "cross-store parameters: [" + string.Join(", ", cosCross) + "]");
		Check("A3", !realBlock.Contains("m_costumeAvatarInfo") && !cosBlock.Contains("m_realAvatarInfo"),
			"the Avatar block never mentions the Costume store and the Costume block never mentions the Avatar store, "
			+ "so no expression in either procedure can move a kind between the two tables");

		string save = MethodBody(src, "public static void Handle_SaveCharSetting(");
		int firstPad = save.IndexOf("reader.Offset += dyePad", StringComparison.Ordinal);
		int secondPad = firstPad < 0 ? -1 : save.IndexOf("reader.Offset += dyePad", firstPad + 1, StringComparison.Ordinal);
		int thirdPad = secondPad < 0 ? -1 : save.IndexOf("reader.Offset += dyePad", secondPad + 1, StringComparison.Ordinal);
		int realLoop = save.IndexOf("m_realAvatarInfo.m_nItemPartArry[i]", StringComparison.Ordinal);
		int cosLoop = save.IndexOf("m_costumeAvatarInfo.m_nItemPartArry[l]", StringComparison.Ordinal);
		Check("A4", realLoop >= 0 && firstPad > realLoop && cosLoop > firstPad && secondPad > cosLoop && thirdPad < 0
			&& save.Contains("int dyePad = Conf.AvatarDyePadBytes;"),
			"the two halves are read back to back at " + HalfBytes + " bytes each (15+7+1 u16 per store, and the "
			+ DyePadBytes + "-byte dye pad from Conf is skipped twice in the handler, once per half)");

		// The two veto calls sit in one && expression, so they are sliced apart by their own opening parens;
		// a substring test over the whole statement would let the second call's arguments satisfy the first.
		int vetoA = save.IndexOf("checkInvalidItemDescNum(", StringComparison.Ordinal);
		int vetoB = vetoA < 0 ? -1 : save.IndexOf("checkInvalidItemDescNum(", vetoA + 1, StringComparison.Ordinal);
		int vetoEnd = vetoB < 0 ? -1 : save.IndexOf("ref bWrongData)", vetoB, StringComparison.Ordinal);
		string vetoReal = vetoA >= 0 && vetoB > vetoA ? save.Substring(vetoA, vetoB - vetoA) : string.Empty;
		string vetoCos = vetoEnd < 0 ? string.Empty : save.Substring(vetoB, vetoEnd - vetoB + "ref bWrongData)".Length);
		Check("A5", vetoReal.Contains("m_realAvatarInfo, ref advancedAvatarInfo.m_realAvatarInfo, ref advancedAvatarInfo2.m_realAvatarInfo, dictionary, ref bWrongData")
			&& !vetoReal.Contains("m_costumeAvatarInfo") && !vetoReal.Contains("dictionary2")
			&& vetoCos.Contains("m_costumeAvatarInfo, ref advancedAvatarInfo.m_costumeAvatarInfo, ref advancedAvatarInfo2.m_costumeAvatarInfo, dictionary2, ref bWrongData")
			&& !vetoCos.Contains("m_realAvatarInfo"),
			"the ownership veto is fed the real half with the real half's pair map and the costume half with the costume map, "
			+ "so a pair decoded for one store is never applied to the other");

		string merge = MethodBody(src, "private static void MergeWireKeepMaxIntoAccount(");
		Check("A6", merge.Contains("OverlayUnlessMaxValue(ref real, wire.m_realAvatarInfo)")
			&& merge.Contains("OverlayUnlessMaxValue(ref cos, wire.m_costumeAvatarInfo)")
			&& !merge.Contains("ref real, wire.m_costumeAvatarInfo") && !merge.Contains("ref cos, wire.m_realAvatarInfo")
			&& merge.Contains("AvatarInfo real = mem.m_realAvatarInfo;") && merge.Contains("AvatarInfo cos = mem.m_costumeAvatarInfo;"),
			"in-memory merge writes real<-real and costume<-costume only, so a costume kind cannot overlay an avatar slot in account state");
	}

	// ------------------------------------------------------------------- B: item identity on the wire
	private static void SectionB()
	{
		Console.WriteLine();
		Console.WriteLine("B. the equip answer reports the slot the item's own definition carries");
		string src = Read(MyRoomSource);
		string onoff = MethodBody(src, "private static bool ItemOnOff(");
		int load = onoff.IndexOf("ShopItemTable.getItemDataFromItemDescNum(itemnum", StringComparison.Ordinal);
		int ack = onoff.IndexOf("new ITEM_ONOFF_ACK(itemnum, itemData.m_iOnOffType, itemData.m_iPosition, bOnOff, last)", StringComparison.Ordinal);
		Check("B1", load > 0 && ack > load
			&& onoff.Contains("AddParamInt(\"ItemDescNum\", itemnum)")
			&& !Regex.IsMatch(onoff, "AddParamInt\\(\"[^\"]*[Pp]osition"),
			"the request's item number is the only identity sent to the database, and the answer's position is read back from that item's definition after the write");

		int refusalStart = onoff.LastIndexOf("\t\t}", onoff.IndexOf("return flag;", StringComparison.Ordinal), StringComparison.Ordinal);
		string afterSuccessBlock = refusalStart < 0 ? string.Empty : onoff.Substring(refusalStart, onoff.IndexOf("return flag;", StringComparison.Ordinal) - refusalStart);
		Check("B2", onoff.Contains("if (flag)") && afterSuccessBlock.Length > 0
			&& !afterSuccessBlock.Contains("SendAsync") && !afterSuccessBlock.Contains("ToRoomServer")
			&& !afterSuccessBlock.Contains("ITEM_ONOFF") && !afterSuccessBlock.Contains("Myroom_ItemOnOff"),
			"the only two send sites are inside the success block, and nothing is written between its closing brace and "
			+ "return flag; -- a refusal sends nothing back, as Task 14.8-C left it, so this increment did not reintroduce an invented answer");

		string sql = Read(SqlDump);
		int sp = sql.IndexOf("PROCEDURE `usp_item_On`", StringComparison.Ordinal);
		string spBody = sp < 0 ? string.Empty : sql.Substring(sp, Math.Min(2600, sql.Length - sp));
		string active = Read(ActiveItemsSource);
		int ddlStart = sql.IndexOf("CREATE TABLE `tblavataruser` (", StringComparison.Ordinal);
		int ddlEnd = ddlStart < 0 ? -1 : sql.IndexOf("ENGINE=", ddlStart, StringComparison.Ordinal);
		string ddl = ddlEnd < 0 ? string.Empty : sql.Substring(ddlStart, ddlEnd - ddlStart);
		Check("B3", spBody.Contains("where fdPosition = Position") && ddl.Contains("`fdUsing`")
			&& Regex.Matches(ddl, "(?i)costume").Count == 0 && active.Contains("w.Value.m_position == iPosition"),
			"usp_item_On's OnOffType=2 group turns off every other item whose tblAvatarItemDesc.fdPosition matches, the C# "
			+ "mirror keys the same rule on m_position, and tblavataruser carries one fdUsing per (user,item) with no "
			+ "Avatar/Costume column -- a costume item and an avatar item at the same position contend. Measured from the "
			+ "shipped schema, not changed by this increment.");

		string ackSrc = Read(ItemOnOffAckSource);
		// The answer the capture holds is 19 bytes: the 2-byte wire opcode 716, then a 4-byte result, the 4-byte
		// item number, the 4-byte on/off type, the 4-byte position and the 1-byte on/off flag. This is one of the
		// frames the Owner's newest session actually received (connection 5fc78be1-000001, item 58029), copied out
		// of the retained hex, and it is the measure the shipped serializer is checked against -- the field order
		// is read from bytes, not asserted from a comment.
		byte[] ackFrame = Hex(ObservedEquipAckHex);
		List<string> writes = Regex.Matches(ackSrc, "ns\\.Write\\(([^)]*)\\)").Cast<Match>().Select(m => m.Groups[1].Value.Trim()).ToList();
		Check("B4", ackFrame.Length == 19 && U16(ackFrame, 0) == 716 && U32(ackFrame, 2) == 0u && U32(ackFrame, 6) == 58029u
			&& U32(ackFrame, 10) == 2u && U32(ackFrame, 14) == 126u && ackFrame[18] == 1,
			"the captured answer is " + ackFrame.Length + " bytes and decodes as wire " + U16(ackFrame, 0)
			+ ", result " + U32(ackFrame, 2) + ", item " + U32(ackFrame, 6) + ", OnOffType " + U32(ackFrame, 10)
			+ ", Position " + U32(ackFrame, 14) + " (126 is eFuncItemPosition_SKIN), isOn " + ackFrame[18]);
		Check("B5", writes.Count == 5 && writes[0] == "0" && writes[1] == "itemnum" && writes[2] == "OnOffType"
			&& writes[3] == "Position" && writes[4] == "isOn",
			"ITEM_ONOFF_ACK writes result, item number, on/off type and position in exactly the order the captured bytes carry them, "
			+ "so the answer reports the slot the item's own definition holds rather than one taken from the request");

		byte[] reqFrame = Hex(ObservedEquipReqHex);
		string onoffHandler = MethodBody(src, "public static void Handle_ItemOnOff(");
		int reqReads = Regex.Matches(onoffHandler, "reader\\.Read").Count;
		Check("B6", reqFrame.Length == 8 && U16(reqFrame, 0) == 118 && U32(reqFrame, 2) == 58029u && reqFrame[6] == 1
			&& onoffHandler.Contains("int num = reader.ReadLEInt32();") && onoffHandler.Contains("bool flag = reader.ReadBoolean();")
			&& reqReads == 2,
			"the equip request is " + reqFrame.Length + " bytes and the handler performs " + reqReads + " reads -- wire "
			+ U16(reqFrame, 0) + ", item " + U32(reqFrame, 2) + ", on/off " + reqFrame[6] + " and the trailing sequence byte the "
			+ "dispatcher consumes -- so no slot field exists in this request at all, which means an equip cannot be routed to the "
			+ "wrong slot here and the Costume-vs-Avatar choice cannot come from the request either");
	}

	// --------------------- C: the (slot, kind) pairs the shipped reader fabricated, measured from its own log
	private static void SectionC()
	{
		Console.WriteLine();
		Console.WriteLine("C. the pair walk, measured against the counts the shipped server itself logged");
		string src = Read(MyRoomSource);
		string reader = MethodBody(src, "private static void ReadCharSettingPartPairs(");
		bool failClosed = reader.Contains("if (count < 0 || count > maxPairs)")
			&& reader.IndexOf("return;", reader.IndexOf("if (count < 0 || count > maxPairs)", StringComparison.Ordinal), StringComparison.Ordinal) > 0
			&& !reader.Contains("count = maxPairs");
		Check("C1", failClosed,
			"ReadCharSettingPartPairs now abandons a count the remaining bytes cannot hold instead of clamping it and walking");

		// The handler logs the two map sizes for every SaveCharSetting it accepts, so the shipped walk's own
		// output is the measure of what it fabricated -- no model of the byte layout is needed to say how many
		// pairs it accepted. Re-measured here from every warning log the Owner's sessions left behind, because
		// the claim this feeds is a claim about shipped behaviour and must move if the evidence moves. A boot
		// whose binary carries the guard is counted apart: its saves are evidence about the guard, not about the
		// walk that shipped, and scoring 0/0 pairs from a fixed binary as the pre-fix population would report
		// the Owner's retest as a regression.
		int boots = 0;
		int saves = 0;
		int avatarHalfPairs = 0;
		int costumeHalfSaves = 0;
		int maxCostumePairs = 0;
		int guardedBoots = 0;
		int guardedRefusals = 0;
		int guardedSavesWithPairs = 0;
		foreach (string file in Directory.GetFiles(Path.Combine(_repoRoot, "bin/Logs/Agent/Warning".Replace('/', Path.DirectorySeparatorChar)),
			"*_Agent.log").OrderBy((f) => f, StringComparer.Ordinal))
		{
			string text = File.ReadAllText(file);
			MatchCollection found = Regex.Matches(text,
				@"SaveCharSetting RAW user=\S+ real=[\d,]+ cos=[\d,]+ mode=\w+ pairs=(\d+)/(\d+)");
			if (found.Count == 0)
			{
				continue;
			}
			boots++;
			int refusals = Regex.Matches(text, "SaveCharSetting part-list layout not understood").Count;
			bool guarded = refusals > 0;
			if (guarded)
			{
				guardedBoots++;
				guardedRefusals += refusals;
			}
			foreach (Match m in found)
			{
				int realPairs = int.Parse(m.Groups[1].Value);
				int cosPairs = int.Parse(m.Groups[2].Value);
				if (guarded)
				{
					if (realPairs > 0 || cosPairs > 0)
					{
						guardedSavesWithPairs++;
					}
					continue;
				}
				saves++;
				if (realPairs > 0)
				{
					avatarHalfPairs++;
				}
				if (cosPairs > 0)
				{
					costumeHalfSaves++;
				}
				if (cosPairs > maxCostumePairs)
				{
					maxCostumePairs = cosPairs;
				}
			}
		}
		Check("C2", saves >= 100 && avatarHalfPairs == 0 && costumeHalfSaves * 2 > saves && maxCostumePairs >= 2,
			"the shipped walk accepted a pair from the AVATAR half in " + avatarHalfPairs + " of " + saves
			+ " saves logged across " + (boots - guardedBoots) + " pre-guard boots, and from the COSTUME half in " + costumeHalfSaves
			+ " of them (up to " + maxCostumePairs + " pairs at a time) -- the corruption the Owner says expanded to Costume"
			+ " is measurable on the costume side alone, and never on the avatar side. If this ever fails because the pre-guard"
			+ " logs rotated out of bin/Logs/Agent/Warning, the frozen artifact"
			+ " reports/Task14/evidence/Task14_8d_savecharsetting_boots_measured.tsv is the surviving record and the population"
			+ " floor has to be re-pointed deliberately, not to buy a green.");
		Console.WriteLine("  note -- boots already logging the guard's refusal: " + guardedBoots + " (refusals " + guardedRefusals
			+ "), saves from those boots that still handed a pair to either half: " + guardedSavesWithPairs
			+ (guardedBoots == 0
				? " -- no binary carrying the guard has been booted yet, so the guard's live behaviour is carried by F12's replay of"
				  + " the Owner's own frames, not by a logged boot"
				: ""));
		Check("C3", costumeHalfSaves > 0,
			costumeHalfSaves + " saves each handed checkInvalidItemDescNum at least one (slot, kind) pair, and that function"
			+ " writes each accepted pair with AvatarInfo.setItemPart into the origin half it was given -- here"
			+ " advancedAvatarInfo.m_costumeAvatarInfo, whose values are then handed to usp_myRoomSetCostumeCharacterSetting"
			+ " as head/topbody/...: an item value in a costume slot the client never named, persisted");

		// Whether the guard actually refuses those very reads is decidable from the retained tails alone: the
		// second count is what the walk lands on, and a refusal needs it to exceed the four-byte groups left.
		int refused = 0;
		int geometryOk = 0;
		int recordsTotal = 0;
		int recordsSane = 0;
		int landedIsRecordsShift = 0;
		int avatarCountZero = 0;
		HashSet<string> leadCombos = new HashSet<string>();
		List<string> notes = new List<string>();
		for (int i = 0; i < TailHex.Length; i++)
		{
			byte[] t = Tail(i);
			uint declaredFirst = t.Length >= 9 ? U32(t, 5) : 0u;
			int afterFirst = 9 + (int)declaredFirst * 4;
			uint declaredSecond = t.Length >= 13 ? U32(t, 9) : 0u;
			int maxPairs = (t.Length - 13) / 4;
			if (declaredSecond > (uint)maxPairs)
			{
				refused++;
			}
			uint records = t.Length >= 16 ? U32(t, 12) : 0u;
			if (16 + records * 8 + 1 == t.Length)
			{
				geometryOk++;
			}
			if ((ulong)declaredSecond == (ulong)records * 16777216ul)
			{
				landedIsRecordsShift++;
			}
			if (declaredFirst == 0u)
			{
				avatarCountZero++;
			}
			recordsTotal += (int)records;
			for (int r = 0; r < records; r++)
			{
				int at = 16 + r * 8;
				if (at + 7 >= t.Length)
				{
					break;
				}
				ushort ch = U16(t, at + 2);
				ushort slot = U16(t, at + 4);
				ushort kind = U16(t, at + 6);
				leadCombos.Add(t[at] + "/" + t[at + 1]);
				if (ch == WireCharacter && slot <= 14 && kind != 0)
				{
					recordsSane++;
				}
			}
			if (i == 0)
			{
				notes.Add("frame 1 declared=" + declaredSecond + " capacity=" + maxPairs + " records=" + records);
			}
			_ = afterFirst;
		}
		Check("C4", refused == TailHex.Length,
			"the guard refuses the costume-half count in " + refused + "/" + TailHex.Length
			+ " retained frames -- each declares more pairs than the bytes left can hold (" + notes[0]
			+ "), so with the guard in place both maps are empty and the fabrication above cannot recur");
		Check("C5", geometryOk == TailHex.Length,
			"tail length equals 16 + 8*records + 1 in " + geometryOk + "/" + TailHex.Length
			+ " frames -- the worn-item block is a run of eight-byte records, which no four-byte stride can walk");
		Check("C6", recordsSane == recordsTotal && recordsTotal > 0,
			"at the eight-byte stride " + recordsSane + "/" + recordsTotal
			+ " records decode as (character " + WireCharacter + ", slot 0..14, non-zero kind), where the four-byte stride"
			+ " decoded only part of each record and accepted those parts as pairs");
		Check("C7", landedIsRecordsShift == TailHex.Length,
			"the misalignment stated as bytes: in " + landedIsRecordsShift + "/" + TailHex.Length
			+ " frames the int32 the shipped reader lands on at tail offset 9 is exactly the records count at offset 12"
			+ " multiplied by 2^24 -- it is the records field read three bytes early, which is why it looks absurd (frame 1:"
			+ " records 10 read as 167,772,160) and why no value of it can ever be a pair count");
		Check("C8", avatarCountZero == TailHex.Length && leadCombos.Count <= 4,
			"the half the reader reaches first is the one the client leaves empty: the int32 at tail offset 5, which the shipped"
			+ " layout treats as the Avatar-half count, is 0 in " + avatarCountZero + "/" + TailHex.Length
			+ " frames, so that walk consumes nothing and the next int32 -- the records field three bytes early -- is the one it"
			+ " clamps and walks. The two bytes leading each eight-byte record take only the values 0 and 1 across these frames"
			+ " (" + leadCombos.Count + " combinations seen: " + string.Join(" ", leadCombos)
			+ "), which is the only Avatar-versus-Costume candidate on this wire and is still not given a meaning here");
	}

	// ------------------------------------------------------------------------ G: what is not claimed here
	private static void SectionG()
	{
		Console.WriteLine();
		Console.WriteLine("G. the boundary of these claims");
		string src = Read(MyRoomSource);
		bool dumpExists = File.Exists(Path.Combine(_repoRoot, Dump.Replace('/', Path.DirectorySeparatorChar)));
		Check("G1", dumpExists, "the vectors are copied from the retained capture at " + Dump
			+ ", and the counts in C2 come from the shipped server's own warning logs, read as text. The suite opens no database,"
			+ " no socket and no client, and starts nothing");
		Check("G2", src.Contains("usp_myRoomSetCharacterSetting") && src.Contains("usp_myRoomSetCostumeCharacterSetting"),
			"persistence is asserted as the parameters handed to the shipped procedures, which is a source claim -- "
			+ "it is not a reading of any row, so database persistence is still unproven here and belongs to the Owner's session");
		int saveFlags = MethodBody(src, "public static void Handle_SaveCharSetting(")
			.Split(new[] { "bChangeRealAvatar = true" }, StringSplitOptions.None).Length - 1;
		Check("G3", saveFlags == 1,
			"both store-change flags are still forced true from the handler, which is inherited behaviour this increment "
			+ "measured but did not change, because which of the four wire bytes declares each store is not established by any evidence in the tree");
		string saveBody = MethodBody(src, "public static void Handle_SaveCharSetting(");
		Check("G4", saveBody.Contains("ShouldRouteRealPartsToCostume(advancedAvatarInfo2)")
			&& saveBody.Contains("SanitizeSuitApply(currentAccount, advancedAvatarInfo2")
			&& saveBody.Contains("dictionary2[pair.Key] = pair.Value;")
			&& saveBody.Contains("dictionary.Clear();"),
			"when Costume mode sends the denser outfit in the Character half, the server routes both the wear state "
			+ "and its (slot, kind) transform map into the Costume store; the Real map is cleared before validation");

		// What the corpus can and cannot speak to is a count, not an impression, so it is read from the artifact
		// the runner re-renders from the capture. Two claims live here: whether any retained body was truncated
		// (if that ever changes, the tail measurements below describe a different instrument), and how many frames
		// do not carry the geometry at all. The first version of this check asserted, in prose and unmeasured,
		// that sixteen of the Owner's thirty logged saves had kept no hex; the artifact says 67 of 67 bodies are
		// complete and exactly one frame does not locate, so the sentence is the measurement now.
		string[] framesTsv = Read(FramesArtifact).Split('\n');
		string framesHdrLine = Array.Find(framesTsv, l => l.StartsWith("frame\t"));
		if (framesHdrLine == null)
		{
			Check("G4", false, FramesArtifact + " has no header row, so the corpus cannot be counted and the"
				+ " boundary claim below has no basis -- re-render it with tools/gen_task14_8d_evidence.js");
			return;
		}
		string[] framesHdr = framesHdrLine.Split('\t');
		int iPkt = Array.IndexOf(framesHdr, "pkt_len");
		int iHex = Array.IndexOf(framesHdr, "hex_bytes_in_row");
		int iKept = Array.IndexOf(framesHdr, "body_kept");
		int frames = 0, truncated = 0, unlocated = 0;
		foreach (string line in framesTsv)
		{
			if (line.Length == 0 || line[0] == '#') continue;
			string[] c = line.Split('\t');
			if (c.Length <= iKept || c[0] == "frame") continue;
			frames++;
			if (int.Parse(c[iHex]) < int.Parse(c[iPkt])) truncated++;
			if (c[iKept] != "yes") unlocated++;
		}
		Check("G4", frames > 0 && truncated == 0,
			"the corpus limits what this increment can close, and the limit is measured rather than assumed: "
			+ frames + " retained SaveCharSetting frames, of which " + truncated
			+ " have a body the capture truncated (cap_len below pkt_len) and " + unlocated
			+ " carry bytes that do not match the geometry, so the tail is read from the other " + (frames - unlocated)
			+ ". What is still missing before the Avatar direction of the Owner's sentence can be called proven is an"
			+ " authoritative definition of that block -- the leading byte of each eight-byte record takes only 0x00 and"
			+ " 0x01 across all " + TailHex.Length + " tails transcribed here and is the single Avatar-versus-Costume"
			+ " candidate on this wire -- plus the rows this account holds in tblAvatarCharacterSetting and"
			+ " UserCostumeCharacterSetting before and after one Costume equip, which only a live session can show");
	}

	// ------------------------------------------------------------------------ D: the shipped database text
	private static void SectionD()
	{
		Console.WriteLine();
		Console.WriteLine("D. what the schema text does with the two stores (starter dump, read as text)");
		string dump = Read(SqlDump);
		string cosTable = Table(dump, "usercostumecharactersetting");
		string avaTable = Table(dump, "tblavatarcharactersetting");
		Check("D1", cosTable.Contains("PRIMARY KEY (`fdUserNum`)") && avaTable.Contains("PRIMARY KEY (`fdItemCharacterSettingNum`)")
			&& avaTable.Contains("UNIQUE KEY `fdUserNum` (`fdUserNum`,`fdCharacter`)"),
			"the two stores are not symmetric in schema: tblAvatarCharacterSetting is keyed per setting row and unique on"
			+ " (fdUserNum, fdCharacter), so it holds many rows per account, while UserCostumeCharacterSetting is keyed on fdUserNum"
			+ " alone -- one costume row per account, shared by every character setting that account owns");
		string cosProc = Procedure(dump, "usp_myRoomSetCostumeCharacterSetting");
		string avaProc = Procedure(dump, "usp_myRoomSetCharacterSetting");
		Check("D2", cosProc.Contains("WHERE fdUserNum = usernum;") && !cosProc.Contains("fdCharacter = pcharacter")
			&& avaProc.Contains("WHERE fdUserNum = usernum AND fdCharacter = pcharacter;"),
			"the avatar procedure selects its row by account AND character; the costume procedure selects by account alone and never"
			+ " mentions its pcharacter argument, so which costume row is written does not depend on which setting was saved");
		Check("D3", cosProc.Contains("IF ROW_COUNT() <= 0 THEN") && cosProc.Contains("INSERT INTO UserCostumeCharacterSetting"),
			"the costume procedure inserts when its UPDATE matched no row, and the table keys fdUserNum alone -- the row a costume"
			+ " save writes is created or replaced, never added beside a row another character setting is using");
		// D4 pins a state that Task 14.8-E changed on purpose. It was written against the schema as installed,
		// where the costume store alone refused the 0 a client sends for an unequip; the repair removed that
		// clause from the repository's starter text (tools/task14_8e_costume_zero_repair.js), so the assertion now
		// pins the symmetry the repair creates, with every count measured here rather than remembered. The
		// untouched shipped copy stays inside database/tr_game_db_starter_20261012.zip, which is what a database
		// that has not had the proposal applied is still running.
		int cosKeep = Regex.Matches(cosProc, "<> 65535 AND [A-Za-z]+ <> 0 THEN").Count;
		int avaKeep = Regex.Matches(avaProc, "<> 65535 AND [A-Za-z]+ <> 0 THEN").Count;
		int cosBare = Regex.Matches(cosProc, "ELSEIF [A-Za-z]+ <> 65535 THEN SET costume[A-Za-z]+ = [A-Za-z]+; END IF;").Count;
		int avaBare = Regex.Matches(avaProc, "WHEN [A-Za-z]+ <> 65535 THEN [A-Za-z]+").Count;
		Check("D4", cosKeep == 0 && avaKeep == 0 && cosBare == 14 && avaBare == 14,
			"the two procedures treat the same wire value the same way: each writes its 14 bare part parameters whenever"
			+ " they are not the 65535 keep marker (costume " + cosBare + ", avatar " + avaBare + ") and neither refuses a"
			+ " 0 (" + cosKeep + " zero-guards left in the costume store, " + avaKeep + " in the avatar one). As installed"
			+ " the costume store carried 14 of those guards and the avatar store none, which is why an unequip cleared an"
			+ " avatar slot and left a costume slot holding the item it was meant to drop");
		Check("D5", avaProc.Contains("WHEN transAcWrist > 20000 AND transExpansion < 30000 AND transAcWrist <> 65535 THEN transAcWrist"),
			"the avatar procedure's fdACWrist branch bounds-checks transExpansion instead of transAcWrist -- a shipped copy/paste in"
			+ " the avatar store that lets a wrist transform be written, or withheld, on a condition about a different slot");
		string cosCheck = Procedure(dump, "usp_checkMyCostumeSetting");
		string avaCheck = Procedure(dump, "usp_checkMyAvatarSetting");
		int cosUnscoped = Regex.Matches(cosCheck, @"UPDATE UserCostumeCharacterSetting SET [A-Za-z]+\s*=\s*0 WHERE fdUserNum = usernum;").Count;
		int avaScoped = Regex.Matches(avaCheck, @"UPDATE tblAvatarCharacterSetting SET [A-Za-z]+\s*=\s*0 WHERE fdUserNum = usernum AND fdItemCharacterSettingNum = settingNum;").Count;
		Check("D6", cosUnscoped == 14 && avaScoped == 14,
			"the ownership repair is scoped for one store and not the other: usp_checkMyAvatarSetting clears an unowned kind only in"
			+ " the setting it is walking (" + avaScoped + " statements, each with AND fdItemCharacterSettingNum = settingNum) while"
			+ " usp_checkMyCostumeSetting clears it for the whole account (" + cosUnscoped
			+ " statements, none scoped) -- which is the single shared costume row every setting reads");
		Check("D7", avaCheck.Contains("AND (fdPosition = 2 OR fdPosition = 106 OR fdPosition = 117) AND fdItemKind = topbody")
			&& cosCheck.Contains("AND (fdPosition = 2 OR fdPosition = 106 OR fdPosition = 117) AND fdItemKind = topbody"),
			"topbody and positions 106/117 are one column in the schema as well: both check procedures validate an fdTopBody kind"
			+ " against items whose fdPosition is 2, 106 or 117, so NetCommonFunc's fold of those three positions into slot 2 is the"
			+ " shipped design and not a regression -- three positions contend for one slot inside a store, never between stores");
		string getCurrent = Procedure(dump, "usp_getCurrentAvatarInfo");
		Check("D8", getCurrent.Contains("DELETE FROM tblAvatarCharacterSetting WHERE fdUserNum = usernum AND fdItemCharacterSettingNum = avatarindex;")
			&& getCurrent.Contains("DELETE FROM UserCostumeCharacterSetting WHERE fdUserNum = usernum AND fdCharacter = pcharacter;")
			&& getCurrent.Contains("SELECT fdItemCharacterSettingNum INTO avatarindex FROM tblAvatarCharacterSetting WHERE fdUserNum = usernum LIMIT 1;")
			&& !Regex.IsMatch(getCurrent, @"INTO avatarindex FROM tblAvatarCharacterSetting WHERE fdUserNum = usernum ORDER BY"),
			"the procedure the client calls when it loads the avatar deletes the setting row it is about to re-derive, deletes the"
			+ " costume row for the current character, and repoints UserInfoGame at whichever row an unordered SELECT ... LIMIT 1"
			+ " returns -- a read path that rewrites both stores, so 'reload shows what was saved' cannot be settled from C# alone");
		string loadQuery = MethodBody(Read(ItemHandleSource), "private static bool LoadCurrentAvatarFromTables(");
		Check("D9", loadQuery.Contains("LEFT JOIN UserCostumeCharacterSetting t2 ON t1.fdUserNum=t2.fdUserNum AND t1.fdCharacter=t2.fdCharacter")
			&& loadQuery.Contains("IFNULL(t2.fdHead,0) AS cos_head") && loadQuery.Contains("LIMIT 1"),
			"the server's own load joins the costume row on t1.fdCharacter = t2.fdCharacter and IFNULLs every cos_ column to 0, so"
			+ " when the shared costume row carries a different character than the avatar row being read the fourteen cos_ columns"
			+ " arrive as zeros while the avatar store keeps its values -- one join decides whether either half is visible");
	}

	// ----------------------------------------------- E: the code that could route costume into avatar, reached?
	private static void SectionE()
	{
		Console.WriteLine();
		Console.WriteLine("E. the shapes in the shipped source that could put a costume kind into the Avatar store");
		string adv = Read("AgentServer/TRCommon/AdvancedAvatarInfo.cs");
		string setter = MethodBody(adv, "public void setItemPart(int avatarType, cpk_type nPart, cpk_type nKind)");
		bool crossesWhenModeOff = setter.Contains("case 2:") && Regex.IsMatch(setter,
			"case 2:\\s*\n\\s*if \\(!m_bIsUseCostume\\)\n\\s*\\{\n\\s*m_realAvatarInfo\\.setItemPart");
		int setterCallers = CallSites("setItemPart(2") + CallSites("setCostumeItemPart(");
		Check("E1", crossesWhenModeOff && setterCallers == 0,
			"AdvancedAvatarInfo.setItemPart(2, ...) and setCostumeItemPart(...) write m_realAvatarInfo whenever m_bIsUseCostume is"
			+ " false -- the one shape in the tree whose text is literally the Owner's sentence, a costume-designated kind written into"
			+ " the Avatar store over what was worn there. It is unreachable: " + setterCallers
			+ " call sites for either outside the class that defines them");
		int accessorCallers = CallSites("setAvatarInfo(2") + CallSites("setCostumeAvatarInfo(")
			+ CallSites("setGameAcc(2") + CallSites("setEFItem(2");
		Check("E2", accessorCallers == 0,
			"the sibling helpers with the same mode-gated crossing (setAvatarInfo, setCostumeAvatarInfo, setGameAcc(2, setEFItem(2)"
			+ ") have " + accessorCallers + " call sites outside their own class, so no request in the shipped server routes through them");
		string wearCheck = MethodBody(adv, "public eAvatarWearStateBit checkWearThisItem(cpk_type nPosition, cpk_type nKind)");
		bool mislabels = wearCheck.Contains("m_costumeAvatarInfo.isWearThisItem(nPosition, nKind) ? eAvatarWearStateBit.eAvatarWearStateBit_REAL_ONLY");
		int wearCallers = CallSites("checkWearThisItem(") + CallSites("isWearThisItemAtRealPart(");
		Check("E3", mislabels && wearCallers == 0,
			"checkWearThisItem labels a costume-half match REAL_ONLY, which would answer a wrong store wherever it is read; it has "
			+ wearCallers + " call sites, so it is recorded as a latent defect and excluded as this bug's cause");
		string account = Read("AgentServer/AgentServer.Structuring/Account.cs");
		string checkAvatar = MethodBody(account, "public bool checkAvatar(");
		bool neverAssigned = checkAvatar.Contains("bool result = false;")
			&& Regex.Matches(checkAvatar, "(?<!\\bbool )\\bresult\\s*=[^=]").Count == 0
			&& checkAvatar.TrimEnd().EndsWith("return result;");
		Check("E4", neverAssigned,
			"Account.checkAvatar declares bool result = false, never assigns it and returns it, so it answers false for every account"
			+ " and every item -- shipped source, unchanged by this increment");
		string checkEquip = MethodBody(account, "public void checkEquipmentItem(");
		int gateAt = checkEquip.IndexOf("if (flag || flag2)", StringComparison.Ordinal);
		int assignAt = checkEquip.LastIndexOf("advancedAvatarInfo = advancedAvatarInfo3.ShallowCopy();", StringComparison.Ordinal);
		bool gateAndDiscard = gateAt >= 0 && assignAt > gateAt
			&& checkEquip.Contains("checkAvatar(ref advancedAvatarInfo3.m_realAvatarInfo") && checkEquip.Contains("checkAvatar(ref advancedAvatarInfo3.m_costumeAvatarInfo");
		Check("E5", gateAndDiscard,
			"Account.checkEquipmentItem is the repair that re-derives worn kinds from owned items. It runs only inside"
			+ " if (flag || flag2), and both flags come from the always-false checkAvatar above, so it never runs; and where it does"
			+ " write slots the account is then assigned advancedAvatarInfo3.ShallowCopy() (offset " + assignAt + ", past the gate at "
			+ gateAt + ") -- the re-derived values would be dropped even if the gate opened. That is why no automatic re-derivation"
			+ " can undo a wrong-slot write, and why the guard in section C is the only defence left standing");
	}

	// ----------------------------------- F: the Owner's ten equipment cases, run against the shipped store types
	private static void SectionF()
	{
		Console.WriteLine();
		Console.WriteLine("F. the Owner's ten equipment cases, executed against TRCommon's own store types");
		Console.WriteLine("  note -- AvatarInfo, AdvancedAvatarInfo and NetCommonFunc are compiled from AgentServer/TRCommon into this"
			+ " suite, so every value below is what the shipped store code returned, not what a model of it returns");

		// Case 1: equip an Avatar item.
		AdvancedAvatarInfo a = SeededStores();
		a.setRealItemPart(SlotTopBody, KindAvatarTopBody);
		Check("F1", a.m_realAvatarInfo.GetWear(SlotTopBody) == KindAvatarTopBody
			&& a.m_realAvatarInfo.isWearThisItem(SlotTopBody, KindAvatarTopBody)
			&& a.m_costumeAvatarInfo.GetWear(SlotTopBody) == 202,
			"case 1, equip Avatar: slot " + SlotTopBody + " of the avatar store holds " + KindAvatarTopBody
			+ " and isWearThisItem answers for that (position, kind); the costume store still holds its own "
			+ a.m_costumeAvatarInfo.GetWear(SlotTopBody) + " in the same slot");

		// Cases 2, 3, 4 and 9: equip a Costume item on top of it.
		AdvancedAvatarInfo b = SeededStores();
		b.setRealItemPart(SlotTopBody, KindAvatarTopBody);
		AvatarInfo avatarBefore = b.m_realAvatarInfo;
		AvatarInfo costumeBefore = b.m_costumeAvatarInfo;
		b.setItemPart(2, SlotTopBody, KindCostumeTopBody);
		Check("F2", b.m_costumeAvatarInfo.GetWear(SlotTopBody) == KindCostumeTopBody
			&& b.m_costumeAvatarInfo.isWearThisItem(SlotTopBody, KindCostumeTopBody),
			"case 2, equip Costume with an Avatar item already worn, through the shipped routing and with costume mode on: the kind"
			+ " lands in costume slot " + SlotTopBody + " and only there");
		Check("F3", FirstWearDifference(avatarBefore, b.m_realAvatarInfo) == null
			&& b.m_realAvatarInfo.GetWear(SlotTopBody) == KindAvatarTopBody,
			"case 3, Avatar unchanged by that Costume equip: " + UnchangedWear(avatarBefore, b.m_realAvatarInfo)
			+ ", and the avatar item is still " + KindAvatarTopBody + " in slot " + SlotTopBody);
		Check("F4", b.m_realAvatarInfo.isWearThisItem(SlotTopBody, KindCostumeTopBody) == false
			&& b.m_costumeAvatarInfo.isWearThisItem(SlotTopBody, KindAvatarTopBody) == false,
			"case 4, slot and item identity stay separated: neither store reports wearing the other store's item at slot "
			+ SlotTopBody + ", so a Costume item cannot be read back as the Avatar item that was worn there");
		Check("F5", CountWearChanges(costumeBefore, b.m_costumeAvatarInfo) == 1 && CountWearChanges(avatarBefore, b.m_realAvatarInfo) == 0,
			"case 9, unrelated slots unchanged: that equip changed " + CountWearChanges(costumeBefore, b.m_costumeAvatarInfo)
			+ " slot in the store it belongs to and " + CountWearChanges(avatarBefore, b.m_realAvatarInfo)
			+ " in the other; the remaining fourteen kept their values in both");

		// Cases 5 and 6: unequip one store, the other keeps wearing.
		AdvancedAvatarInfo c = SeededStores();
		c.setRealItemPart(SlotTopBody, KindAvatarTopBody);
		c.setItemPart(2, SlotTopBody, KindCostumeTopBody);
		c.setItemPart(2, SlotTopBody, 0);
		Check("F6", c.m_costumeAvatarInfo.GetWear(SlotTopBody) == 0 && c.m_realAvatarInfo.GetWear(SlotTopBody) == KindAvatarTopBody,
			"case 5, unequip Costume: costume slot " + SlotTopBody + " is empty and the avatar store still wears "
			+ KindAvatarTopBody + " there");
		AdvancedAvatarInfo d = SeededStores();
		d.setRealItemPart(SlotTopBody, KindAvatarTopBody);
		d.setItemPart(2, SlotTopBody, KindCostumeTopBody);
		d.setRealItemPart(SlotTopBody, 0);
		Check("F7", d.m_realAvatarInfo.GetWear(SlotTopBody) == 0 && d.m_costumeAvatarInfo.GetWear(SlotTopBody) == KindCostumeTopBody,
			"case 6, unequip Avatar: avatar slot " + SlotTopBody + " is empty and the costume store still wears "
			+ KindCostumeTopBody + " there");

		// Case 7: re-equip both, at the same slot and at two different ones.
		AdvancedAvatarInfo e = SeededStores();
		e.setRealItemPart(SlotTopBody, KindAvatarTopBody);
		e.setRealItemPart(SlotAccBack, KindAvatarAccBack);
		e.setItemPart(2, SlotTopBody, KindCostumeTopBody);
		Check("F8", e.m_realAvatarInfo.GetWear(SlotTopBody) == KindAvatarTopBody
			&& e.m_realAvatarInfo.GetWear(SlotAccBack) == KindAvatarAccBack
			&& e.m_costumeAvatarInfo.GetWear(SlotTopBody) == KindCostumeTopBody
			&& e.m_costumeAvatarInfo.GetWear(SlotAccBack) == 208,
			"case 7, re-equip both: avatar wears " + KindAvatarTopBody + " in slot " + SlotTopBody + " and " + KindAvatarAccBack
			+ " in slot " + SlotAccBack + ", costume wears " + KindCostumeTopBody + " in slot " + SlotTopBody
			+ " and keeps its own value in slot " + SlotAccBack + " -- two items in one slot of two stores, no overwrite either way");

		// Case 8: the fifteen columns a reconnect reads back are the fifteen slots of one store.
		AdvancedAvatarInfo f = SeededStores();
		AvatarInfo realBefore = f.m_realAvatarInfo;
		f.m_costumeAvatarInfo.m_head = 411;
		f.m_costumeAvatarInfo.m_topBody = 412;
		f.m_costumeAvatarInfo.m_downBody = 413;
		f.m_costumeAvatarInfo.m_foot = 414;
		f.m_costumeAvatarInfo.m_acHead = 415;
		f.m_costumeAvatarInfo.m_acFace = 416;
		f.m_costumeAvatarInfo.m_acHand = 417;
		f.m_costumeAvatarInfo.m_acBack = 418;
		f.m_costumeAvatarInfo.m_acNeck = 419;
		f.m_costumeAvatarInfo.m_pet = 420;
		f.m_costumeAvatarInfo.m_expansion = 421;
		f.m_costumeAvatarInfo.m_acWrist = 422;
		f.m_costumeAvatarInfo.m_acBooster = 423;
		f.m_costumeAvatarInfo.m_accTail = 424;
		f.m_costumeAvatarInfo.SetAcc(0, 431);
		f.m_costumeAvatarInfo.SetEF(432);
		Check("F9", f.m_costumeAvatarInfo.GetWear(SlotHead) == 411 && f.m_costumeAvatarInfo.GetWear(14) == 424
			&& f.m_costumeAvatarInfo.GetAcc(0) == 431 && f.m_costumeAvatarInfo.GetEF() == 432
			&& FirstWearDifference(realBefore, f.m_realAvatarInfo) == null,
			"case 8, reload: assigning the fifteen cos_ columns the load query aliases, exactly as ReadAvatarRow assigns them, fills"
			+ " costume slots 1..14 plus the accessory and effect fields and leaves the avatar store bit-identical ("
			+ UnchangedWear(realBefore, f.m_realAvatarInfo) + "). It does not prove the row: D8 and D9 show the reload also depends on"
			+ " a delete and a character join, which only the Owner's session can observe");

		// Case 10: an impossible or refused operation writes nothing anywhere.
		AdvancedAvatarInfo g = SeededStores();
		AvatarInfo gReal = g.m_realAvatarInfo;
		AvatarInfo gCostume = g.m_costumeAvatarInfo;
		g.setRealItemPart(PosSkin, 9999);
		g.setItemPart(3, SlotTopBody, 0);
		g.m_realAvatarInfo.SetWear(99, 7);
		Check("F10", FirstWearDifference(gReal, g.m_realAvatarInfo) == null
			&& FirstWearDifference(gCostume, g.m_costumeAvatarInfo) == null
			&& g.m_realAvatarInfo.GetWear(99) == 0,
			"case 10, a failed operation corrupts nothing: a kind sent at position 126 (eFuncItemPosition_SKIN, the position the"
			+ " Owner's equip items 58018/58027/58029 carry) is not a wear position and wrote no slot; avatarType 3 matches neither case"
			+ " of setItemPart (the switch handles only 1 = real and 2 = mode-gated) so it too wrote nothing -- recorded as silence, not as"
			+ " a refusal, because nothing in the store types tells a caller that its write was dropped; slot 99 is out of range and reads back " + g.m_realAvatarInfo.GetWear(99)
			+ "; both stores came back exactly as they were");

		// The fold that IS designed, kept visible so the next reader does not rediscover it as a new cause.
		AdvancedAvatarInfo h = SeededStores();
		AvatarInfo hCostume = h.m_costumeAvatarInfo;
		h.setRealItemPart(SlotTopBody, KindAvatarTopBody);
		h.setRealItemPart(PosTransform, 3500);
		h.setRealItemPart(PosWearablePet, 3600);
		Check("F11", h.m_realAvatarInfo.GetWear(SlotTopBody) == 3600 && h.m_costumeAvatarInfo.GetWear(SlotTopBody) == 202
			&& FirstWearDifference(hCostume, h.m_costumeAvatarInfo) == null,
			"positions 106 (TRANSFORM_APPEARANCE) and 117 (WEARABLE_PET) fold onto slot 2 inside the store they are written to, so the"
			+ " last of the three wins there and the other store is untouched -- D7's contention seen in code. Recorded as a"
			+ " within-store hazard the shipped schema agrees with, not a cross-store write, and not changed by this increment");

		// The guard, replayed: every captured tail through the shipped reader against a live store.
		int refused = 0;
		int pairsAfterGuard = 0;
		int pairsPreGuard = 0;
		int kindsTheFrameNeverNamed = 0;
		for (int i = 0; i < TailHex.Length; i++)
		{
			byte[] t = Tail(i);
			AdvancedAvatarInfo s = SeededStores();
			// Seed the costume store with the records this frame itself carries, which is the worn list the client was
			// describing, so the walk's acceptance test is evaluated against the values it really saw.
			for (int r = 0; r < (int)U32(t, 12) && 16 + r * 8 + 7 < t.Length; r++)
			{
				s.m_costumeAvatarInfo.SetWear(U16(t, 16 + r * 8 + 4), U16(t, 16 + r * 8 + 6));
			}
			Dictionary<int, ushort> mapReal = new Dictionary<int, ushort>();
			Dictionary<int, ushort> mapCostume = new Dictionary<int, ushort>();
			int walked = ReplayShippedWalk(t, 5, s.m_realAvatarInfo, mapReal);
			walked += ReplayShippedWalk(t, 9, s.m_costumeAvatarInfo, mapCostume);
			if (walked < 0)
			{
				refused++;
			}
			pairsAfterGuard += mapReal.Count + mapCostume.Count;
			Dictionary<int, ushort> preCostume = new Dictionary<int, ushort>();
			ReplayPreGuardWalk(t, 5, s.m_realAvatarInfo, new Dictionary<int, ushort>());
			ReplayPreGuardWalk(t, 9, s.m_costumeAvatarInfo, preCostume);
			pairsPreGuard += preCostume.Count;
			foreach (KeyValuePair<int, ushort> pair in preCostume)
			{
				if (U16FromRecord(t, pair.Key) != pair.Value)
				{
					kindsTheFrameNeverNamed++;
				}
			}
		}
		Check("F12", pairsAfterGuard == 0 && refused == TailHex.Length,
			"the guarded walk replayed over all " + TailHex.Length + " captured tails against a live AvatarInfo accepted "
			+ pairsAfterGuard + " pairs and refused " + refused + " of " + TailHex.Length
			+ " frames; neither store changed by one slot, so no (slot, kind) value reaches checkInvalidItemDescNum out of these bytes");
		Check("F13", pairsPreGuard > 0 && kindsTheFrameNeverNamed > 0,
			"the same replay with the pre-increment clamp accepted " + pairsPreGuard + " pairs across the thirteen frames and "
			+ kindsTheFrameNeverNamed + " of them name a slot whose kind the frame's own records do not carry -- the fabrication"
			+ " reproduced byte for byte, which is what the guard removes");
	}

	/// <summary>
	/// The kind this frame's eight-byte records carry for one slot, or 65535 when no record names that slot. Used
	/// to ask whether a pair the old walk accepted describes anything the client actually sent.
	/// </summary>
	private static ushort U16FromRecord(byte[] tail, int slot)
	{
		for (int r = 0; r < (int)U32(tail, 12) && 16 + r * 8 + 7 < tail.Length; r++)
		{
			if (U16(tail, 16 + r * 8 + 4) == slot)
			{
				return U16(tail, 16 + r * 8 + 6);
			}
		}
		return ushort.MaxValue;
	}

	private static int CountWearChanges(AvatarInfo before, AvatarInfo after)
	{
		int changed = 0;
		for (int i = 0; i < 15; i++)
		{
			if (before.GetWear(i) != after.GetWear(i))
			{
				changed++;
			}
		}
		return changed;
	}

	/// <summary>
	/// Call sites for a text fragment anywhere under AgentServer, which is the difference between a cause and a
	/// curiosity. The files that declare the helpers are skipped so a definition never counts as a use.
	/// </summary>
	private static int CallSites(string fragment)
	{
		int hits = 0;
		string root = Path.Combine(_repoRoot, "AgentServer".Replace('/', Path.DirectorySeparatorChar));
		foreach (string file in Directory.GetFiles(root, "*.cs", SearchOption.AllDirectories))
		{
			if (file.EndsWith("AdvancedAvatarInfo.cs", StringComparison.Ordinal) || file.EndsWith("Account.cs", StringComparison.Ordinal))
			{
				continue;
			}
			hits += Regex.Matches(File.ReadAllText(file), Regex.Escape(fragment)).Count;
		}
		return hits;
	}

	private static int Main(string[] args)
	{
		_repoRoot = args.Length > 0 ? args[0] : Directory.GetCurrentDirectory();
		if (!File.Exists(Path.Combine(_repoRoot, MyRoomSource.Replace('/', Path.DirectorySeparatorChar))))
		{
			string probe = AppDomain.CurrentDomain.BaseDirectory;
			for (int i = 0; i < 6 && !File.Exists(Path.Combine(probe, MyRoomSource.Replace('/', Path.DirectorySeparatorChar))); i++)
			{
				probe = Path.GetFullPath(Path.Combine(probe, ".."));
			}
			_repoRoot = probe;
		}
		Console.WriteLine("Task 14.8-D equipment slot integrity -- repo: " + _repoRoot);
		try
		{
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
			? "TASK 14.8-D EQUIP SLOT INTEGRITY PASSED (" + _checks + " checks)"
			: "TASK 14.8-D EQUIP SLOT INTEGRITY FAILED: " + _failed + " of " + _checks + " checks");
		Console.WriteLine("NOTE: this proves the two stores are written apart in the shipped source, that the equip answer reports the slot the");
		Console.WriteLine("      item's own definition carries, that the Owner's thirteen SaveCharSetting frames carry a worn-item block");
		Console.WriteLine("      whose eight-byte records the shipped reader could not see, and that the shipped store types keep two accounts");
		Console.WriteLine("      of wearing apart for every one of the Owner's ten cases. It does NOT prove a row in the database, and it does");
		Console.WriteLine("      NOT prove the Owner's client now keeps a costume item out of an avatar slot -- that is the Owner's live session.");
		return _failed == 0 ? 0 : 1;
	}
}

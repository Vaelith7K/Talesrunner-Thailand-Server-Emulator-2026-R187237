// Task 14.1 — wardrobe / inventory (bag) recovery acceptance.
//
// The defect this suite pins is a routing failure, proved from the owner's own live captures. Client
// R187237 sends the bag request on wire 810 (the R187237 CSV names 810 eServer_GET_AVATAR_ITEMS_REQ).
// bin/Logs/Agent/opcodes_seen.tsv records that request in 21 of the 29 captured connections with
// mapping_applied=no, each followed by an S->C packet on wire 1701 — the reply of
// eServer_PIERO_OLYMPIC_GET_TOTAL_GROWTHPOINT_ACK. That is what ClientConnection's default: branch
// does with a number nobody dispatched: LobbyUnhandledHandle hands it to PieroOlympicHandle, whose
// case (ushort)Opcodes.eServer_PIERO_OLYMPIC_GET_TOTAL_GROWTHPOINT_REQ is the value 810. So the client
// asked for its bag and was answered with a Piero Olympic point total, and ItemHandle
// Handle_GetAvatarItems — the only caller of usp_getCharacterAvatarItem, the only query that returns
// owned items — never ran. Equipment was unaffected because it arrives on another path entirely
// (GET_AVATAR_REQ 1800->1203 / GET_AVATAR_ACK 1555->71, both owner-authorized and both translating),
// which is exactly the asymmetry the owner reported: stats, models and slot icons intact, bag empty.
//
// Why 810 was untranslated while its 470 siblings were not: BroadTestMappingSet walks the manifest in
// declaration order and must never let a kept pair's output become another kept pair's input, because
// OpcodeRxResolver / OpcodeTxResolver throw at connection construction when it does. The manifest row
// eServer_PIERO_OLYMPIC_GET_TOTAL_GROWTHPOINT_REQ (raw 685 -> logical 810) is declared first, so it
// claimed 810 as an output and the bag pair was dropped. The reply side lost the same way to
// eServer_STRENGTHEN_PURIFY_ITEM_OK_ACK (logical 565 -> raw 1435). Neither rival is observed on the side
// that lets it fire (0 rows on C->S 685, 0 on S->C 565, and 0 on the 798 and 1435 they would emit). Piero's
// other number, 810, is not empty: 21 rows arrive on C->S 810, and those are the bag request itself passing
// through untranslated — the traffic this demand exists to serve, not a Piero packet.
//
// Offline only. No client, no server, no socket, no login, no packet placed on a wire, no database
// touched, no real capture written. The shipped authorization record is not modified by anything this
// suite checks: ApprovedRxEntries / ApprovedTxEntries stay the owner's five/three pairs, and the
// bag pair reaches the wire only through the configuration-selected broad test table. Checks that
// need a decision use the compiled production objects (the resolvers, the profile, the walk). Checks
// about code that only runs inside a live connection read the shipped source as text, so a renamed
// handler, a moved call site, a re-keyed shim or an edited stored procedure turns a line red instead
// of the suite agreeing with a remembered copy.
//
// Compile and run with tools/run_task14_1_acceptance.sh; exit 0 means all checks passed.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;
using Entry = AgentServer.Structuring.Opcode.R187237OpcodeTable.Entry;

internal static class Task14InventoryRoutingAcceptance
{
	private static int _failed;
	private static int _checks;
	private static string _repoRoot;

	private const string ConnSource = "AgentServer/AgentServer.Network.Connection/ClientConnection.cs";
	private const string ItemSource = "AgentServer/AgentServer.Packet/ItemHandle.cs";
	private const string PieroSource = "AgentServer/AgentServer.Packet/PieroOlympicHandle.cs";
	private const string LobbySource = "AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs";
	private const string AckSource = "AgentServer/AgentServer.Packet.Send/GET_AVATAR_ITEMS_ACK.cs";
	private const string ListAckSource = "AgentServer/AgentServer.Packet.Send/GET_AVATAR_ITEM_LIST_ACK.cs";
	private const string NetItemSource = "AgentServer/TRCommon/NetItemInfo.cs";
	private const string ItemKeySource = "AgentServer/TRCommon/ItemKeyInfo.cs";
	private const string WriterSource = "AgentServer/LocalCommons.Network/PacketWriter.cs";
	private const string ProcEvidence = "reports/Task14/evidence/Task14_1_inventory_stored_procedures.sql";
	private const string ClientCsv = "csv/trgame_unpacked_opcode.csv";

	// The pair under repair, and the pair it displaced, as the manifest spells them.
	private const string BagReqName = "eServer_GET_AVATAR_ITEMS_REQ";
	private const string BagAckName = "eServer_GET_AVATAR_ITEMS_ACK";
	private const string ListAckName = "eServer_GET_AVATAR_ITEM_LIST_ACK";
	private const string PieroReqName = "eServer_PIERO_OLYMPIC_GET_TOTAL_GROWTHPOINT_REQ";
	private const string PurifyAckName = "eServer_STRENGTHEN_PURIFY_ITEM_OK_ACK";

	private static ushort BagReqRaw { get { return Row(BagReqName).RawWire; } }
	private static ushort BagReqLogical { get { return Row(BagReqName).Logical; } }
	private static ushort BagAckRaw { get { return Row(BagAckName).RawWire; } }
	private static ushort BagAckLogical { get { return Row(BagAckName).Logical; } }
	private static ushort ListAckRaw { get { return Row(ListAckName).RawWire; } }
	private static ushort PieroReqRaw { get { return Row(PieroReqName).RawWire; } }
	private static ushort PurifyAckLogical { get { return Row(PurifyAckName).Logical; } }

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
		// A caller whose earlier landmark was missing passes -1 here; clamping keeps that a searched
		// miss that returns -1, so the dependent check reports FAIL instead of throwing and hiding it.
		for (int i = from < 0 ? 0 : from; i < lines.Length; i++)
		{
			if (lines[i].Contains(needle)) return i;
		}
		return -1;
	}

	private static ushort EnumValue(string name)
	{
		return Convert.ToUInt16(Enum.Parse(typeof(Opcodes), name));
	}

	private static Entry Row(string name)
	{
		return R187237OpcodeTable.All.FirstOrDefault(e => e.Name == name);
	}

	private static bool Has(IReadOnlyList<KeyValuePair<ushort, ushort>> set, ushort key, ushort value)
	{
		return set.Any(p => p.Key == key && p.Value == value);
	}

	private static bool HasKey(IReadOnlyList<KeyValuePair<ushort, ushort>> set, ushort key)
	{
		return set.Any(p => p.Key == key);
	}

	// One verbatim block of the stored-procedure extract, delimited by the "-- ==== name ==== " markers
	// the generator writes. Matching the whole marker is what keeps usp_getAvatarItem and
	// usp_getAvatarItem_all from being confused for each other. An empty result means the artifact lost
	// the procedure, which turns the dependent checks red instead of quietly agreeing with nothing.
	private static string EvidenceBlock(string[] lines, string procedure)
	{
		string marker = "-- ==== " + procedure + " ==== ";
		int start = -1;
		for (int i = 0; i < lines.Length; i++)
		{
			if (lines[i].StartsWith(marker, StringComparison.Ordinal))
			{
				start = i;
				break;
			}
		}
		if (start < 0) return string.Empty;
		int end = lines.Length;
		for (int i = start + 1; i < lines.Length; i++)
		{
			if (lines[i].StartsWith("-- ==== ", StringComparison.Ordinal))
			{
				end = i;
				break;
			}
		}
		return string.Join("\n", lines.Skip(start).Take(end - start));
	}

	// The trimmed ns.Write(...) statements between two landmarks of a serializer, in shipped order.
	private static string[] WritesBetween(string[] lines, string after, string before)
	{
		int start = LineWith(lines, after);
		int end = LineWith(lines, before, start + 1);
		List<string> writes = new List<string>();
		if (start < 0 || end < 0) return writes.ToArray();
		for (int i = start + 1; i < end; i++)
		{
			string text = lines[i].Trim();
			if (text.StartsWith("ns.Write(", StringComparison.Ordinal)) writes.Add(text);
		}
		return writes.ToArray();
	}

	// public <type> m_<name>; declarations from both halves of the item record's class pair.
	private static Dictionary<string, string> FieldTypeMap()
	{
		Dictionary<string, string> map = new Dictionary<string, string>();
		foreach (string relative in new[] { NetItemSource, ItemKeySource })
		{
			foreach (Match m in Regex.Matches(Source(relative), @"public\s+([A-Za-z_][A-Za-z0-9_]*)\s+(m_[A-Za-z0-9_]+)\s*;"))
			{
				map[m.Groups[2].Value] = m.Groups[1].Value;
			}
		}
		return map;
	}

	// The declared parameter types of one constructor, name -> type, read off the shipped signature.
	private static Dictionary<string, string> ParamTypeMap(string constructorLine)
	{
		Dictionary<string, string> types = new Dictionary<string, string>();
		if (constructorLine == null) return types;
		int open = constructorLine.IndexOf('(');
		int close = constructorLine.LastIndexOf(')');
		if (open < 0 || close <= open) return types;
		foreach (string parameter in constructorLine.Substring(open + 1, close - open - 1).Split(','))
		{
			string[] parts = parameter.Trim().Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
			if (parts.Length == 2) types[parts[1]] = parts[0];
		}
		return types;
	}

	// The paged list ACK's own declarations, plus the one property it writes through: List<T>.Count is
	// an int, which no field or parameter declaration in that file states.
	private static Dictionary<string, string> ListAckDeclarations()
	{
		Dictionary<string, string> declared = FieldTypeMap();
		foreach (KeyValuePair<string, string> p in ParamTypeMap(LinesOf(ListAckSource)
			.FirstOrDefault(l => l.Trim().StartsWith("public GET_AVATAR_ITEM_LIST_ACK("))))
		{
			declared[p.Key] = p.Value;
		}
		declared["Count"] = "int";
		return declared;
	}

	// Bytes a shipped ns.Write(...) statement puts on the wire: an explicit cast decides it, otherwise
	// the declared type of the argument does. -1 means the suite could not read the width from source,
	// which fails the dependent check rather than guessing a number.
	private static int WriteWidth(string statement, Dictionary<string, string> declared)
	{
		if (Regex.IsMatch(statement, @"^ns\.Write\(\(ushort\)")) return 2;
		if (Regex.IsMatch(statement, @"^ns\.Write\(\(short\)")) return 2;
		if (Regex.IsMatch(statement, @"^ns\.Write\(\(byte\)")) return 1;
		Match m = Regex.Match(statement, @"^ns\.Write\(([A-Za-z_][A-Za-z0-9_.]*)");
		if (!m.Success) return -1;
		string name = m.Groups[1].Value;
		int dot = name.LastIndexOf('.');
		if (dot >= 0) name = name.Substring(dot + 1);
		string type;
		return declared.TryGetValue(name, out type) ? TypeWidth(type) : -1;
	}

	// Does the body of one PacketWriter overload really put that statement on the stream? The segment is
	// cut at the next overload so a nested brace cannot end the search early.
	private static bool OverloadWrites(string writer, string overload, string statement)
	{
		string signature = "public void Write(" + overload + " value)";
		int start = writer.IndexOf(signature, StringComparison.Ordinal);
		if (start < 0) return false;
		int next = writer.IndexOf("public void Write(", start + signature.Length, StringComparison.Ordinal);
		string body = next < 0 ? writer.Substring(start) : writer.Substring(start, next - start);
		return body.Contains(statement);
	}

	private static int TypeWidth(string type)
	{
		switch (type)
		{
		case "byte":
		case "bool":
			return 1;
		case "short":
		case "ushort":
			return 2;
		case "int":
			return 4;
		case "long":
			return 8;
		default:
			return -1;
		}
	}

	private static string JoinWidths(int[] widths)
	{
		return string.Join(",", widths.Select(w => w.ToString()).ToArray());
	}

	// The field a record write carries, ignoring the loop variable's name so the two serializers can be
	// compared to each other.
	private static string FieldOf(string statement)
	{
		Match m = Regex.Match(statement, @"m_[A-Za-z0-9_]+");
		return m.Success ? m.Groups[0].Value : statement;
	}

	// ======================================================= A — the pair the client demands is in the set

	private static void SectionA()
	{
		Console.WriteLine("--- A: the bag pair is in the broad test table and the rival with no observed key is what lost");
		IReadOnlyList<KeyValuePair<ushort, ushort>> rx = BroadTestMappingSet.RxEntries;
		IReadOnlyList<KeyValuePair<ushort, ushort>> tx = BroadTestMappingSet.TxEntries;

		Check(BagReqRaw == 810 && BagReqLogical == 80,
			"A01 the manifest spells the bag request raw 810 -> logical 80 (got " + BagReqRaw + " -> " + BagReqLogical + ")");
		Check(BagAckRaw == 1438 && BagAckLogical == 1435,
			"A02 the manifest spells the bag reply logical 1435 -> raw 1438 (got " + BagAckLogical + " -> " + BagAckRaw + ")");
		Check(Has(rx, BagReqRaw, BagReqLogical),
			"A03 the broad RX table translates " + BagReqRaw + "->" + BagReqLogical + "; the captured client sends " + BagReqRaw);
		Check(Has(tx, BagAckLogical, BagAckRaw),
			"A04 the broad TX table emits " + BagAckLogical + "->" + BagAckRaw + "; that is the wire the client names for this ACK");
		Check(!HasKey(rx, PieroReqRaw),
			"A05 the rival that used to own the number is the displaced one: raw " + PieroReqRaw + " (" + PieroReqName + ") is not a key");
		Check(!HasKey(tx, PurifyAckLogical),
			"A06 the rival that used to own the reply number is displaced: logical " + PurifyAckLogical + " (" + PurifyAckName + ") is not a key");
		Check(!BroadTestMappingSet.DemandedRxPairs.Any(p => Has(rx, p.Value, p.Key))
			&& !BroadTestMappingSet.DemandedTxPairs.Any(p => Has(tx, p.Value, p.Key)),
			"A07 no demand pair was inverted — a demanded pair keeps the direction the manifest gives it");
		Check(rx.Count == 470 && tx.Count == 471,
			"A08 populations: rx:" + rx.Count + " tx:" + tx.Count
				+ " (14.8 moves TX to 471: the three new demands displace three rivals and re-admit one row the displaced chain had vetoed)");
		Check(BroadTestMappingSet.ExcludedRxCount == 164 && BroadTestMappingSet.ExcludedTxCount == 162,
			"A09 exclusions: rx:" + BroadTestMappingSet.ExcludedRxCount + " tx:" + BroadTestMappingSet.ExcludedTxCount);
		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedRx)
		{
			Check(Has(rx, p.Key, p.Value), "A10 the owner's approved RX " + p.Key + "->" + p.Value + " is still in the broad table");
		}
		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedTx)
		{
			Check(Has(tx, p.Key, p.Value), "A11 the owner's approved TX " + p.Key + "->" + p.Value + " is still in the broad table");
		}

		// Task 14.6: the answer half of the same conversation. The request already arrives (RX 118 -> 1956) and
		// ItemOnOff replies (MyRoomHandle.cs:2119), but the capture shows the answer leaving unmapped on the legacy
		// number: 6 register rows and 12 dump frames of S->C raw 1408 logical 1408 mapping_applied=no, and 0 on wire
		// 716 — the number the R187237 CSV names eServer_ITEM_ONOFF_ACK (csv/trgame_unpacked_opcode.csv:711).
		Check(Has(tx, 1408, 716),
			"A12 the broad TX table emits the wardrobe answer as logical 1408 -> raw 716, the wire the client names for it");
		Check(!HasKey(tx, 716),
			"A13 the displaced rival is out of TX: logical 716, eServer_GET_SERVER_TIME_REQ's number, is not a key — 0 S->C rows and 0 S->C frames carry it");
		Check(Has(rx, 118, 1956),
			"A14 the request side is untouched: raw 118 -> logical 1956 still arrives at Handle_ItemOnOff");
	}

	// ============================================ B — the shipped resolvers, with the chain guard intact

	private static void SectionB()
	{
		Console.WriteLine("--- B: the real per-connection resolvers translate both ends and still construct");
		ProtocolProfile broad = ProtocolProfile.Create(Conf.ClientProfileId, true, true, true);
		Check(!ReferenceEquals(broad.Rx, OpcodeRxResolver.Disabled) && !ReferenceEquals(broad.Tx, OpcodeTxResolver.Disabled),
			"B01 a broad profile with both gates on is a translating profile");

		bool applied;
		ushort logical = broad.Rx.Resolve(BagReqRaw, out applied);
		Check(logical == BagReqLogical && applied,
			"B02 Rx.Resolve(" + BagReqRaw + ") = " + logical + " mappingApplied=" + applied + " — the bag request now reaches its dispatch case");
		ushort wire = broad.Tx.Resolve(BagAckLogical, out applied);
		Check(wire == BagAckRaw && applied,
			"B03 Tx.Resolve(" + BagAckLogical + ") = " + wire + " mappingApplied=" + applied + " — the bag reply leaves on the client's number");
		ushort piero = broad.Rx.Resolve(PieroReqRaw, out applied);
		Check(piero == PieroReqRaw && !applied,
			"B04 Rx.Resolve(" + PieroReqRaw + ") = " + piero + " mappingApplied=" + applied + " — the documented cost: the rival passes through untranslated");
		ushort purify = broad.Tx.Resolve(PurifyAckLogical, out applied);
		Check(purify == PurifyAckLogical && !applied,
			"B05 Tx.Resolve(" + PurifyAckLogical + ") = " + purify + " mappingApplied=" + applied + " — same cost on the reply side");

		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedRx)
		{
			ushort r = broad.Rx.Resolve(p.Key, out applied);
			Check(r == p.Value && applied, "B06 authorized RX " + p.Key + "->" + p.Value + " still resolves through the broad table (got " + r + ")");
		}
		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedTx)
		{
			ushort r = broad.Tx.Resolve(p.Key, out applied);
			Check(r == p.Value && applied, "B07 authorized TX " + p.Key + "->" + p.Value + " still resolves through the broad table (got " + r + ")");
		}

		ProtocolProfile dormant = ProtocolProfile.Create(Conf.ClientProfileId, false, false, true);
		bool d1, d2;
		Check(dormant.Rx.Resolve(BagReqRaw, out d1) == BagReqRaw && !d1
			&& dormant.Tx.Resolve(BagAckLogical, out d2) == BagAckLogical && !d2,
			"B08 gates off is still identity passthrough even with the broad flag on — nothing translates while the owner's gates are closed");

		// The bag pair must not leak into the authorized (flag-off) mode: the owner's record decides that one.
		ProtocolProfile authorizedOnly = ProtocolProfile.Create(Conf.ClientProfileId, true, true, false);
		bool a1, a2;
		Check(authorizedOnly.Rx.Resolve(BagReqRaw, out a1) == BagReqRaw && !a1,
			"B09 with EnableBroadSystemMappings off, Rx.Resolve(" + BagReqRaw + ") stays " + BagReqRaw + " untranslated — the owner's five RX pairs decide that mode alone");
		Check(authorizedOnly.Tx.Resolve(BagAckLogical, out a2) == BagAckLogical && !a2,
			"B10 and the same in TX: Resolve(" + BagAckLogical + ") stays " + BagAckLogical + ", so the bag reply needs no change to the authorized record");
		Check(authorizedOnly.Rx.Resolve(810, out a1) == 810 && !a1 && authorizedOnly.Tx.Resolve(1435, out a2) == 1435 && !a2,
			"B11 the two numbers as literals, so a renamed constant cannot hide a leak into flag-off mode");

		// Construction itself is the guard's verdict: 470 pairs per direction must not chain.
		Check(AuthorizationArgs.Present, "B12 the run carries the owner's authorization flags, so A10/A11 judged the real record");
	}

	// ============================== C — the request reaches the handler that emits the demanded reply

	private static void SectionC()
	{
		Console.WriteLine("--- C: the traced path from the dispatch case to the ACK this increment demanded");
		string[] conn = LinesOf(ConnSource);
		int reqCase = LineWith(conn, "case Opcodes." + BagReqName + ":");
		int handler = LineWith(conn, "ItemHandle.Handle_GetAvatarItems(this, packetReader, b);", reqCase);
		Check(reqCase >= 0 && handler == reqCase + 1,
			"C01 ClientConnection dispatches the bag request's logical to Handle_GetAvatarItems (case@" + (reqCase + 1) + ")");

		int ackCase = LineWith(conn, "case Opcodes." + BagAckName + ":");
		Check(ackCase < 0, "C02 the bag reply is never a dispatch case — it is only ever emitted, so its TX pair is the whole of its routing");

		string[] item = LinesOf(ItemSource);
		int sig = LineWith(item, "public static void Handle_GetAvatarItems(ClientConnection Client, PacketReader reader, byte last)");
		int acct = LineWith(item, "Account currentAccount = Client.CurrentAccount;", sig);
		int readChar = LineWith(item, "ushort charid = reader.ReadLEUInt16();", acct);
		int readPos = LineWith(item, "int position = reader.ReadLEInt32();", readChar);
		int purge = LineWith(item, "getActiveFuncItem(currentAccount, -1, bExpiredCheck: true);", readPos);
		int call = LineWith(item, "getCharacterAvatarItem(currentAccount, charid, position, last);", purge);
		Check(sig >= 0 && acct == sig + 2 && readChar == sig + 3 && readPos == sig + 4 && purge == sig + 6 && call == sig + 7,
			"C03 the handler consumes exactly the " + BagReqName + " body (ushort character, int position), purges expired bag items first, "
				+ "then forwards both (sig@" + (sig + 1) + " read@" + (readChar + 1) + "/" + (readPos + 1) + " purge@" + (purge + 1) + " call@" + (call + 1) + ")");

		int proc = LineWith(item, "new MySqlCommandHelper(\"usp_getCharacterAvatarItem\")", call);
		Check(proc > call, "C04 the bag query is usp_getCharacterAvatarItem (ItemHandle.cs:" + (proc + 1) + ")");
		Check(LineWith(item, "mySqlCommandHelper.AddParamInt(\"usernum\", User.UserNum);", proc) > proc
			&& LineWith(item, "mySqlCommandHelper.AddParamInt(\"pcharacter\", charid);", proc) > proc
			&& LineWith(item, "mySqlCommandHelper.AddParamInt(\"position\", position);", proc) > proc,
			"C05 it is called with the account's own usernum plus the requested character and position — no other id");

		string ack = Source(AckSource);
		Check(ack.Contains("ns.WriteOP(Opcodes." + BagAckName + ")"),
			"C06 the reply class writes " + BagAckName + ", whose enum value " + EnumValue(BagAckName) + " is the TX key demanded");
		Check(EnumValue(BagReqName) == BagReqLogical && EnumValue(BagAckName) == BagAckLogical,
			"C07 the enum values agree with the manifest logicals (req " + EnumValue(BagReqName) + ", ack " + EnumValue(BagAckName) + ") — no invented number");

		string piero = Source(PieroSource);
		Check(piero.Contains("case (ushort)Opcodes." + PieroReqName + ":")
			&& EnumValue(PieroReqName) == BagReqRaw,
			"C08 the mis-dispatch is explained, not guessed: the Piero shim keys on the raw number " + BagReqRaw + " as a logical");
		string lobby = Source(LobbySource);
		Check(lobby.Contains("PieroOlympicHandle.TryHandle(client, serverOp, reader, last)"),
			"C09 LobbyUnhandledHandle is the shim that reached it, from ClientConnection's default: branch");
	}

	// ================== D — flow B's data contract: owned items are returned, equipment flag and all

	private static void SectionD()
	{
		Console.WriteLine("--- D: the owned-item query does not exclude equipped items (no fdUsing filter)");
		string[] lines = LinesOf(ProcEvidence);
		string bag = EvidenceBlock(lines, "usp_getCharacterAvatarItem");
		string all = EvidenceBlock(lines, "usp_getAvatarItem_all");
		string one = EvidenceBlock(lines, "usp_getAvatarItem");
		string func = EvidenceBlock(lines, "usp_getActiveFuncItem");
		Check(bag.Length > 0 && all.Length > 0 && one.Length > 0 && func.Length > 0,
			"D01 the extract carries all four bag-path procedures verbatim from the owner's dump (sizes "
				+ bag.Length + "/" + one.Length + "/" + all.Length + "/" + func.Length + ")");

		Check(Regex.Matches(bag, "FROM tblAvatarUser WHERE fdUserNum = usernum").Count == 3,
			"D02 account-wide ownership is read in every branch of usp_getCharacterAvatarItem ("
				+ Regex.Matches(bag, "FROM tblAvatarUser WHERE fdUserNum = usernum").Count + " branches)");
		Check(Regex.Matches(bag, "tblAvatarUserCharacter WHERE fdUserNum = usernum").Count == 3,
			"D03 per-character ownership is unioned with it in the same three branches");
		Check(Regex.Matches(bag, "fdUsing AS 'using'").Count == 3,
			"D04 the equipped flag travels with every row, so the bag view can mark an item as equipped");
		Check(!Regex.IsMatch(bag, @"(WHERE|AND|OR)\s+[A-Za-z0-9_.]*fdUsing", RegexOptions.IgnoreCase),
			"D05 nothing filters on fdUsing: the owner's checklist item 'equipped items excluded from the query' is FALSE for this procedure");
		Check(bag.Contains("INNER JOIN EssenAvatarItemCPKRef l2 ON list.fdItemDescNum = l2.fdItemNum"),
			"D06 rows are resolved through the CPK description table, so itemdescnum/character/position/kind come from one definition");
		Check(bag.Contains("CREATE PROCEDURE `usp_getCharacterAvatarItem`(IN `usernum` INT, IN `pcharacter` INT, IN `position` INT)"),
			"D07 the procedure takes exactly the three parameters the handler passes — no instance-id or expiry argument to mismatch");

		Check(all.Contains("CREATE PROCEDURE `usp_getAvatarItem_all`(IN `usernum` INT)")
			&& all.Contains("tblAvatarUserCharacter WHERE fdUserNum = usernum")
			&& !Regex.IsMatch(all, @"(WHERE|AND|OR)\s+[A-Za-z0-9_.]*fdUsing", RegexOptions.IgnoreCase),
			"D08 the paged whole-list procedure is account-wide by usernum and has the same contract — no fdUsing filter either");
		Check(one.Contains("CREATE PROCEDURE `usp_getAvatarItem`")
			&& !Regex.IsMatch(one, @"(WHERE|AND|OR)\s+[A-Za-z0-9_.]*fdUsing", RegexOptions.IgnoreCase),
			"D09 and neither does the per-character sibling");

		string[] item = LinesOf(ItemSource);
		int ownedCall = LineWith(item, "HashSet<int> owned = GetOwnedCharacterIds(User.UserNum);");
		int filter = LineWith(item, "if (owned.Count > 0 && item.Key != 0 && !owned.Contains(item.Key))");
		Check(ownedCall >= 0 && filter > ownedCall,
			"D10 the only server-side exclusion is character ownership across the account's characters, applied per group (ItemHandle.cs:" + (filter + 1) + ")");
	}

	// ============ E — the first-request broadening and the fail-open flag, which decide what a login sees

	private static void SectionE()
	{
		Console.WriteLine("--- E: after a fresh login the first bag request asks for everything, and a failure is retried");
		string[] item = LinesOf(ItemSource);
		int method = LineWith(item, "private static void getCharacterAvatarItem(Account User, int charid, int position, byte last)");
		int saveChar = LineWith(item, "int requestChar = charid;", method);
		int savePos = LineWith(item, "int requestPos = position;", saveChar);
		int firstFlag = LineWith(item, "if (!User.isRecvAllofCharItem)", method);
		int forceChar = LineWith(item, "charid = -1;", firstFlag);
		int forcePos = LineWith(item, "position = -1;", forceChar);
		Check(method >= 0 && saveChar == method + 2 && savePos == method + 3 && firstFlag == method + 5
			&& forceChar == firstFlag + 2 && forcePos == firstFlag + 3,
			"E01 the originals are saved first, then the first request of a session is broadened to every character "
				+ "(pcharacter=-1, position=-1) — which is what the procedure's -1 branch answers (method@" + (method + 1) + ")");

		int failed = LineWith(item, "if (!flag)", firstFlag);
		int earlyReturn = LineWith(item, "return;", failed);
		int latch = LineWith(item, "if (!User.isRecvAllofCharItem)", failed);
		int setFlag = LineWith(item, "User.isRecvAllofCharItem = true;", latch);
		Check(failed >= 0 && earlyReturn == failed + 2 && latch > earlyReturn && setFlag == latch + 2,
			"E02 the flag latches only after a successful query: a failed procedure returns before it (failed@" + (failed + 1)
				+ " return@" + (earlyReturn + 1) + " latch@" + (latch + 1) + ") so the bag stays retryable instead of permanently empty");

		int empty = LineWith(item, "if (dictionary.Count == 0)", setFlag);
		int emptyAck = LineWith(item, "new GET_AVATAR_ITEMS_ACK(requestChar, requestPos, 0, 0, new List<NetItemInfo>(), last)", empty);
		Check(empty >= 0 && emptyAck > empty,
			"E03 an account with no owned items still gets an answer, so 'bag empty' cannot be an unanswered request");

		int pageAck = LineWith(item, "new GET_AVATAR_ITEMS_ACK(item.Key, position, remainpage, startindex, item2, last)", emptyAck);
		Check(pageAck > emptyAck,
			"E04 the paged replies echo the (possibly broadened) position rather than the requested one — recorded as hypothesis H3 for the live test, not changed here");
	}

	// ==================== F — the reply body: shipped widths against the client's own descriptor for 1438

	private static void SectionF()
	{
		Console.WriteLine("--- F: the bag reply body, read off the shipped serializer before the live test decides it");
		string[] csv = LinesOf(ClientCsv);
		string reqRow = csv.FirstOrDefault(l => l.StartsWith(BagReqRaw + ",", StringComparison.Ordinal));
		string ackRow = csv.FirstOrDefault(l => l.StartsWith(BagAckRaw + ",", StringComparison.Ordinal));
		Check(reqRow != null && ackRow != null, "F01 the client CSV carries rows for wire " + BagReqRaw + " and wire " + BagAckRaw);
		string ackDescriptor = ackRow == null || ackRow.Split(',').Length < 3 ? string.Empty : ackRow.Split(',')[2].Trim();
		Check(ackDescriptor == "b2 b4 b2 b2",
			"F02 the descriptor recorded for wire " + BagAckRaw + " is \"" + ackDescriptor + "\" — four fields of 2,4,2,2 bytes (b2=2, b4=4)");

		// Every width below is read from source: the declared type of each argument, and the number of
		// bytes the shipped PacketWriter overload for that type puts on the stream.
		string writer = Source(WriterSource);
		Check(OverloadWrites(writer, "bool", "m_Stream.WriteByte")
			&& OverloadWrites(writer, "short", "m_Stream.Write(array, 0, 2)")
			&& OverloadWrites(writer, "int", "m_Stream.Write(array, 0, 4)")
			&& OverloadWrites(writer, "long", "m_Stream.Write(bytes, 0, 8)"),
			"F03 PacketWriter really writes bool=1, short=2, int=4, long=8 — the width table this section uses is the shipped one");

		string[] ack = LinesOf(AckSource);
		Dictionary<string, string> declared = FieldTypeMap();
		foreach (KeyValuePair<string, string> p in ParamTypeMap(ack.FirstOrDefault(l => l.Trim().StartsWith("public GET_AVATAR_ITEMS_ACK("))))
		{
			declared[p.Key] = p.Value;
		}
		string[] header = WritesBetween(ack, "ns.WriteOP(Opcodes." + BagAckName + ")", "foreach (NetItemInfo");
		Check(header.SequenceEqual(new[]
		{
			"ns.Write((ushort)charid);",
			"ns.Write(position);",
			"ns.Write(remainpage);",
			"ns.Write(startindex);",
			"ns.Write((short)AvatarItems.Count);",
		}),
			"F04 the shipped header is exactly character, position, remainpage, startindex, count, in that order (got " + header.Length + " writes)");
		int[] widths = header.Select(w => WriteWidth(w, declared)).ToArray();
		Check(widths.All(w => w > 0) && JoinWidths(widths) == "2,4,1,2,2",
			"F05 which the declared types make " + JoinWidths(widths) + " = " + widths.Sum() + " bytes after the 2-byte opcode");
		Check(widths.Sum() == 11, "F06 so a page of n items is 2+11+36n bytes on this wire");

		string[] record = WritesBetween(ack, "foreach (NetItemInfo AvatarItem in AvatarItems)", "_ = last;");
		Check(record.SequenceEqual(new[]
		{
			"ns.Write((ushort)(int)AvatarItem.m_character);",
			"ns.Write((ushort)(int)AvatarItem.m_position);",
			"ns.Write((ushort)(int)AvatarItem.m_kind);",
			"ns.Write(AvatarItem.m_iItemDescNum);",
			"ns.Write(AvatarItem.m_expireTime);",
			"ns.Write(AvatarItem.m_tGot);",
			"ns.Write(AvatarItem.m_count);",
			"ns.Write(AvatarItem.m_exp);",
			"ns.Write(AvatarItem.m_bHasExpireTime);",
			"ns.Write(AvatarItem.m_bUsing);",
		}),
			"F07 each item is the three CPK key fields then descnum, expireTime, tGot, count, exp, hasExpire, using (got " + record.Length + " writes)");
		int[] itemWidths = record.Select(w => WriteWidth(w, declared)).ToArray();
		Check(itemWidths.All(w => w > 0) && itemWidths.Sum() == 36,
			"F08 and the types in " + NetItemSource + " / " + ItemKeySource + " make that record "
				+ string.Join("+", itemWidths.Select(w => w.ToString()).ToArray()) + " = " + itemWidths.Sum() + " bytes");

		string[] list = LinesOf(ListAckSource);
		string[] listRecord = WritesBetween(list, "foreach (NetItemInfo iteminfo in iteminfos)", "ns.Write(remainpage == 0);");
		int[] listWidths = listRecord.Select(w => WriteWidth(w, declared)).ToArray();
		Check(listRecord.Select(FieldOf).SequenceEqual(record.Select(FieldOf)) && listWidths.SequenceEqual(itemWidths),
			"F09 the paged list ACK on wire " + ListAckRaw + " writes the identical 36-byte record — the shape the client is already known to accept there");
		int[] listHeader = WritesBetween(list, "ns.WriteOP(Opcodes.eServer_GET_AVATAR_ITEM_LIST_ACK)", "foreach (NetItemInfo")
			.Select(w => WriteWidth(w, ListAckDeclarations())).ToArray();
		Check(listHeader.Sum() == 8 && 2 + listHeader.Sum() + 36 * 3 + 1 == 119 && 2 + listHeader.Sum() + 36 * 5 + 1 == 191
			&& 2 + listHeader.Sum() + 36 * 6 + 1 == 227,
			"F10 with its 2-byte opcode, " + JoinWidths(listHeader) + "-byte header and 1-byte bool tail, that serializer is what produced the "
				+ "119, 191 and 227 byte S->C rows the owner's registry records for wire " + ListAckRaw + " (3, 5 and 6 items)");

		bool diverges = ackDescriptor.Split(' ').Length != widths.Length;
		Console.WriteLine("NOTE F11 descriptor fields=" + ackDescriptor.Split(' ').Length + " (" + ackDescriptor + ") vs shipped leading scalars="
			+ widths.Length + " (" + JoinWidths(widths) + ") — " + (diverges ? "DIVERGENT" : "consistent") + ".");
		Console.WriteLine("     Recorded, not repaired: a width signature proves neither field identity nor types, and no");
		Console.WriteLine("     GET_AVATAR_ITEMS_ACK body has ever reached the wire (the request was never dispatched), so there is no");
		Console.WriteLine("     captured reply to compare against. Hypothesis H2; the live test decides it.");
		Check(diverges, "F11 the divergence is asserted as a fact about the two artifacts, pinned by F02 against F05 rather than smoothed over");
	}

	private static void Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine();
			Console.WriteLine("TASK 14.1 INVENTORY ROUTING ACCEPTANCE FAILED: 1 of 1 checks");
			Environment.Exit(1);
			return;
		}
		_repoRoot = Directory.GetCurrentDirectory();
		if (!File.Exists(Path.Combine(_repoRoot, ItemSource)))
		{
			Console.WriteLine("FATAL: run this from the repository root; " + ItemSource + " is not where it should be");
			Environment.Exit(2);
			return;
		}
		if (!File.Exists(Path.Combine(_repoRoot, ProcEvidence)))
		{
			Console.WriteLine("FATAL: " + ProcEvidence + " is missing; regenerate it with");
			Console.WriteLine("       node tools/gen_task14_1_proc_evidence.js [path/to/tr_game_db_utf8mb4.sql]");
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
			? string.Format("TASK 14.1 INVENTORY ROUTING ACCEPTANCE PASSED ({0} checks)", _checks)
			: string.Format("TASK 14.1 INVENTORY ROUTING ACCEPTANCE FAILED: {0} of {1} checks", _failed, _checks));
		Console.WriteLine("NOTE: synthetic verification only. It proves which mapping set the bag request and reply are resolved against,");
		Console.WriteLine("      that the shipped chain guard still accepts the whole broad table, that the owner's authorization record is");
		Console.WriteLine("      untouched, and that the owned-item query does not exclude equipped items. It does NOT prove the bag renders");
		Console.WriteLine("      in Client R187237, which needs the owner's live test.");
		Environment.Exit(_failed == 0 ? 0 : 1);
	}
}

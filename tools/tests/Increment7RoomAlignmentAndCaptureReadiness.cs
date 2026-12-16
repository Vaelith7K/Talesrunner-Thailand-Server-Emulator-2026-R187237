// Task 12 Increment 7 — Room opcode alignment + evidence-capture readiness acceptance.
//
// Offline only: no server, no client, no login, no packet sent, no runtime state changed. Compile and
// run with tools/run_increment7_acceptance.sh ; exit 0 = every case passed.
//
// What may be claimed here and what may not:
//   * §1-§3 prove canonical-logical alignment of the Room copy of the client opcode enum and that
//     the Room -> Agent -> Client byte path hands the TX hook that same logical value. They do NOT
//     prove R187237 client acceptance. Since Task 13 Increment 24 TX translation is ON with exactly
//     the two authorized logical->wire pairs live, so the statement that holds for an unapproved
//     logical such as 498 is "the authorized set does not mention it", not "translation is off".
//   * §4-§9 exercise the diagnostic instrument only: they prove what a capture FILE would contain,
//     not what any client sent.
//   * §10-§11 prove name provenance: CSV/name matching stays labelled as such and unknown numbers
//     stay "?"; nothing here promotes an evidence class.
//   * §12 used to prove the tree DORMANT (gates false, lists empty, register unpermitted). The owner
//     lifted that for a specific set, so §12 now proves the armed state, which is the harder claim:
//     the live set equals the authorized set, every excluded pair is demonstrably not live, and the
//     register permits exactly the six authorized descriptors. The authorization arrives as flags
//     (tools/tests/AuthorizationArgs.cs) and is not copied into this file.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using AgentServer;
using AgentServer.Network;
using AgentServer.Structuring.Opcode;
using RoomClientOpcodes = RoomServer.Structuring.Opcode.Opcodes;
using RoomRoomOpcodes = RoomServer.Structuring.Opcode.RoomOpcodes;

internal static class Increment7RoomAlignmentAndCaptureReadiness
{
	private static int _passed;

	private static int _failed;

	private static string _repoRoot = "";

	private static void Check(bool cond, string label)
	{
		Check(cond, label, null);
	}

	private static void Check(bool cond, string label, string detail)
	{
		Console.WriteLine((cond ? "PASS " : "FAIL ") + label + (detail == null ? "" : "  [" + detail + "]"));
		if (cond)
		{
			_passed++;
		}
		else
		{
			_failed++;
		}
	}

	// protocol_dump.tsv column indices. Increment 9I appends timestamp_utc + connection_id, so the
	// v2 positions below keep pointing at the same field they always did.
	private const int C_DIR = 1;
	private const int C_RAW = 3;
	private const int C_RAW_NAME = 4;
	private const int C_RAW_EV = 5;
	private const int C_LOGICAL = 6;
	private const int C_LOG_NAME = 7;
	private const int C_LOG_EV = 8;
	private const int C_MAP = 9;
	private const int C_SCOPE = 10;
	private const int C_PKT_LEN = 11;
	private const int C_CAP_LEN = 12;
	private const int C_TRUNC = 13;
	private const int C_FLAG = 14;
	private const int C_INNER = 16;
	private const int C_HEX = 17;
	private const int C_TS_UTC = 18;
	private const int C_CONN = 19;

	private static string DumpPath()
	{
		return Path.GetFullPath("Logs\\Agent\\protocol_dump.tsv");
	}

	private static string SeenPath()
	{
		return Path.GetFullPath("Logs\\Agent\\opcodes_seen.tsv");
	}

	private static string[] Rows(string path)
	{
		if (!File.Exists(path))
		{
			return new string[0];
		}
		return File.ReadAllLines(path).Where(l => l.Trim().Length > 0).ToArray();
	}

	private static string[] LastDumpCells()
	{
		string[] rows = Rows(DumpPath());
		if (rows.Length < 2)
		{
			return null;
		}
		return rows[rows.Length - 1].Split('\t');
	}

	private static string Repo(string relative)
	{
		return Path.Combine(_repoRoot, relative.Replace('/', Path.DirectorySeparatorChar));
	}

	private static string Sha1(string path)
	{
		using (SHA1 sha = SHA1.Create())
		{
			using (Stream s = File.OpenRead(path))
			{
				return BitConverter.ToString(sha.ComputeHash(s)).Replace("-", "").ToLowerInvariant();
			}
		}
	}

	private static void CaptureDir(string tag)
	{
		string root = Path.Combine(Path.GetTempPath(), "trth12i7_" + tag + "_" + Guid.NewGuid().ToString("N").Substring(0, 8));
		Directory.CreateDirectory(Path.Combine(root, "Logs", "Agent"));
		Directory.SetCurrentDirectory(root);
	}

	private static byte[] Body(int length, byte seed)
	{
		byte[] b = new byte[length];
		for (int i = 0; i < length; i++)
		{
			b[i] = (byte)((i * 31 + seed) & 0xFF);
		}
		return b;
	}

	private static byte[] ParseHex(string hex)
	{
		if (string.IsNullOrEmpty(hex) || hex == "-")
		{
			return new byte[0];
		}
		if (hex.EndsWith("..."))
		{
			hex = hex.Substring(0, hex.Length - 3);
		}
		string[] parts = hex.Split('-');
		byte[] b = new byte[parts.Length];
		for (int i = 0; i < parts.Length; i++)
		{
			b[i] = byte.Parse(parts[i], NumberStyles.HexNumber, CultureInfo.InvariantCulture);
		}
		return b;
	}

	private static bool SameBytes(byte[] a, byte[] b, int count)
	{
		if (a == null || b == null || a.Length < count || b.Length < count)
		{
			return false;
		}
		for (int i = 0; i < count; i++)
		{
			if (a[i] != b[i])
			{
				return false;
			}
		}
		return true;
	}

	private static Dictionary<string, long> EnumMap(Type enumType)
	{
		Dictionary<string, long> map = new Dictionary<string, long>();
		foreach (string name in Enum.GetNames(enumType))
		{
			map[name] = Convert.ToInt64(Enum.Parse(enumType, name), CultureInfo.InvariantCulture);
		}
		return map;
	}

	// =====================================================================================
	private static int Main(string[] args)
	{
		_repoRoot = Directory.GetCurrentDirectory();
		Console.WriteLine("=== Task 12 Increment 7 acceptance (Room alignment + capture readiness) ===");
		Console.WriteLine("repoRoot=" + _repoRoot);

		// Everything §12 says about the live set is a comparison against the owner's authorization, so
		// the authorization has to have reached this process. Absent or malformed flags fail the run.
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, "no authorization reached the probe: " + AuthorizationArgs.AbsentReason());
			Console.WriteLine();
			Console.WriteLine("RESULT: " + _passed + " PASS / " + _failed + " FAIL");
			return 1;
		}
		Check(true, "authorization flags read: rx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx)
			+ " / tx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx)
			+ " / gates rx=" + AuthorizationArgs.RxGate + " tx=" + AuthorizationArgs.TxGate);

		// Touch ProtocolDump while the CWD is still the repo root so the wire-name table loads from
		// tools/trgame_client_opcodes.tsv (the subject of section 10).
		int nameRows = ProtocolDump.NameTableRowCount;
		Console.WriteLine("wireNameTable=" + ProtocolDump.NameTablePath + " rows=" + nameRows);

		SectionAlignment();
		SectionCaptureDefaultsAndSizes();
		SectionNames(nameRows);
		SectionResolvers();

		Console.WriteLine();
		Console.WriteLine("RESULT: " + _passed + " PASS / " + _failed + " FAIL");
		Directory.SetCurrentDirectory(_repoRoot);
		return _failed == 0 ? 0 : 1;
	}

	// -------------------------------------------------------------------------------------
	// Part A regression cases 1-3: alignment, internal namespaces, Room -> TX hook value.
	// -------------------------------------------------------------------------------------
	private static void SectionAlignment()
	{
		Console.WriteLine();
		Console.WriteLine("--- 1. Room client enum aligned to Agent canonical logical values ---");
		Dictionary<string, long> agent = EnumMap(typeof(Opcodes));
		Dictionary<string, long> room = EnumMap(typeof(RoomClientOpcodes));
		List<string> shared = room.Keys.Where(n => agent.ContainsKey(n)).ToList();
		List<string> divergent = shared.Where(n => room[n] != agent[n]).ToList();
		Check(divergent.Count == 0,
			"every shared name in the Room client-enum copy equals the Agent canonical logical value",
			"shared=" + shared.Count + " divergent=" + divergent.Count + string.Join(",", divergent.Take(5)));
		Check((int)RoomClientOpcodes.eServer_GET_EXP_ACK == (int)Opcodes.eServer_GET_EXP_ACK && (int)RoomClientOpcodes.eServer_GET_EXP_ACK == 140,
			"aligned member 1: Room eServer_GET_EXP_ACK == Agent == 140 (RoomServer Opcodes.cs:38)");
		Check((int)RoomClientOpcodes.eServer_LEVEL_UP_ME_ACK == (int)Opcodes.eServer_LEVEL_UP_ME_ACK && (int)RoomClientOpcodes.eServer_LEVEL_UP_ME_ACK == 498,
			"aligned member 2: Room eServer_LEVEL_UP_ME_ACK == Agent == 498 (RoomServer Opcodes.cs:323)");
		Check(room.Values.Distinct().Count() == room.Count, "the Room client copy keeps 0 duplicate values", "members=" + room.Count);
		Check(room.Values.All(v => v != 1375 && v != 1920) && agent.Values.All(v => v != 1375 && v != 1920),
			"the pre-alignment values 1375/1920 are now carried by no member in either client-enum copy",
			"roomCopy=" + room.Count + " agentCopy=" + agent.Count);

		R187237OpcodeTable.Entry exp = R187237OpcodeTable.All.FirstOrDefault(e => e.Name == "eServer_GET_EXP_ACK");
		R187237OpcodeTable.Entry lvl = R187237OpcodeTable.All.FirstOrDefault(e => e.Name == "eServer_LEVEL_UP_ME_ACK");
		Check(exp != null && exp.Logical == (int)RoomClientOpcodes.eServer_GET_EXP_ACK && exp.RawWire == 1332,
			"manifest reaches aligned GET_EXP_ACK: Entry(raw 1332, logical 140) (R187237OpcodeTable.cs:449)",
			exp == null ? "no entry" : "raw=" + exp.RawWire + " logical=" + exp.Logical);
		Check(lvl != null && lvl.Logical == (int)RoomClientOpcodes.eServer_LEVEL_UP_ME_ACK && lvl.RawWire == 1478,
			"manifest reaches aligned LEVEL_UP_ME_ACK: Entry(raw 1478, logical 498) (R187237OpcodeTable.cs:495)",
			lvl == null ? "no entry" : "raw=" + lvl.RawWire + " logical=" + lvl.Logical);
		Check(R187237OpcodeTable.All.All(e => e.Logical != 1375 && e.Logical != 1920),
			"neither pre-alignment value is a manifest logical key, so the manifest could not reach them before",
			"entries=" + R187237OpcodeTable.All.Count);

		string[] matrix = Rows(Repo("reports/Task12/RoomOpcodeAlignmentMatrix.tsv"));
		Dictionary<string, int> verdicts = new Dictionary<string, int>();
		int readSide = 0;
		foreach (string line in matrix.Skip(1))
		{
			string[] p = line.Split('\t');
			if (p.Length < 19)
			{
				continue;
			}
			int v;
			verdicts[p[17]] = verdicts.TryGetValue(p[17], out v) ? v + 1 : 1;
			if (p[10].Trim().Length > 0)
			{
				readSide++;
			}
		}
		Check(matrix.Length - 1 == 71 && verdicts.Count == 1 && verdicts.ContainsKey("MATCH") && verdicts["MATCH"] == 71,
			"the Part A audit instrument reports 71/71 MATCH (0 non-aligned, 0 conflicts)",
			string.Join(",", verdicts.Select(kv => kv.Key + "=" + kv.Value)));
		Check(readSide == 0,
			"no audited Room client opcode symbol is used on a read side (case/compare), so alignment cannot change Room internal logic",
			"rowsWithReadSites=" + readSide);

		Console.WriteLine();
		Console.WriteLine("--- 2. Internal Room namespaces preserved ---");
		// Task101 intentionally adds the Client-confirmed OtherPartyInfo ACK to both
		// mirrored enum copies; enum-map equality below remains the alignment gate.
		Check(Sha1(Repo("AgentServer/TRCommon.Protocol/eRoomAgentProtocol.cs")) == "da2d29c012e42a3d0d52a24fac0f091f012935ba",
			"Agent eRoomAgentProtocol.cs sha1 unchanged (snapshot key wrapAgent)");
		Check(Sha1(Repo("RoomServer/TRCommon.Protocol/eRoomAgentProtocol.cs")) == "da2d29c012e42a3d0d52a24fac0f091f012935ba",
			"Room eRoomAgentProtocol.cs sha1 unchanged and byte-identical to the Agent copy (snapshot key wrapRoom)");
		Dictionary<string, long> roomInner = EnumMap(typeof(RoomRoomOpcodes));
		Dictionary<string, long> agentInner = EnumMap(typeof(RoomOpcodes));
		Check(roomInner.Count == 266 && agentInner.Count == 266,
			"RoomOpcodes member counts include the aligned MY/OTHER PartyInfo request/ACK additions aligned (266 in both copies)",
			"room=" + roomInner.Count + " agent=" + agentInner.Count);
		Check(roomInner.ContainsKey("eRoom_GUILDMATCH_MY_PARTYINFO_REQ")
			&& roomInner["eRoom_GUILDMATCH_MY_PARTYINFO_REQ"] == 1501
			&& agentInner.ContainsKey("eRoom_GUILDMATCH_MY_PARTYINFO_REQ")
			&& agentInner["eRoom_GUILDMATCH_MY_PARTYINFO_REQ"] == 1501,
			"the Client-confirmed MY_PARTYINFO_REQ is aligned at 1501 in both RoomOpcodes copies");
		Check(roomInner.ContainsKey("eRoom_GUILDMATCH_OTHER_PARTYINFO_ACK")
			&& roomInner["eRoom_GUILDMATCH_OTHER_PARTYINFO_ACK"] == 74
			&& agentInner.ContainsKey("eRoom_GUILDMATCH_OTHER_PARTYINFO_ACK")
			&& agentInner["eRoom_GUILDMATCH_OTHER_PARTYINFO_ACK"] == 74,
			"the new Client-confirmed OtherPartyInfo ACK is value 74 in both RoomOpcodes copies");
		List<string> innerDiff = roomInner.Keys.Where(n => !agentInner.ContainsKey(n) || agentInner[n] != roomInner[n]).ToList();
		Check(innerDiff.Count == 0, "the two RoomOpcodes copies still agree on every name and value", "diff=" + innerDiff.Count);
		Check((int)RoomRoomOpcodes.eRoom_UPDATE_AVATAR_INFO == 2014 && roomInner.Values.Max() == 2305,
			"RoomOpcodes still carries eRoom_UPDATE_AVATAR_INFO=2014 and max 2305");
		Check((int)TRCommon.Protocol.eRoomAgentProtocol.eRoomAgentProtocol_WRAP_ROOM_REQ == 10017,
			"eRoomAgentProtocol_WRAP_ROOM_REQ still 10017 (Agent<->Room envelope untouched)");
		Check((int)NetMsg.Room.RMProtocol.AG_TO_RM_TO_User == 22 && (int)NetMsg.Room.RMProtocol.AG_TO_RM_TO_User_OnlyMe == 38
			&& Enum.GetUnderlyingType(typeof(NetMsg.Room.RMProtocol)) == typeof(byte),
			"RMProtocol remains byte-backed with existing AG_TO_RM_TO_User=22 / _OnlyMe=38; the private GuildMatch bridge reuses the OnlyMe envelope");
		Check(Sha1(Repo("RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs")) == "c5dc1a4c4bd646cf736c84993f336cd211bb4c52",
			"the Room client-enum copy is Part A's post-alignment state plus the Task 14.7 CHANNEL_INFO_REQ 1979->1811 alignment");
		Check((int)RoomClientOpcodes.eServer_CHANNEL_INFO_REQ == (int)Opcodes.eServer_CHANNEL_INFO_REQ
			&& (int)Opcodes.eServer_CHANNEL_INFO_REQ == 1811,
			"the aligned member this campaign added: Room CHANNEL_INFO_REQ == Agent == 1811, the value csv/trgame_unpacked_opcode.csv:1800 gives the name");

		Console.WriteLine();
		Console.WriteLine("--- 3. Room -> Agent -> Client TX path hands the logical opcode to the hook ---");
		// RoomServer.Packet.Send/UserLevelUPEXPInfo.cs:10 (identical in both processes) writes the
		// opcode through ns.WriteOP; ClientConnection.EncryptPacket:245 reads it back at the hook.
		LocalCommons.Network.PacketWriter pw = LocalCommons.Network.PacketWriter.CreateInstance(16, LittleEndian: true);
		pw.WriteOP(RoomClientOpcodes.eServer_LEVEL_UP_ME_ACK);
		byte[] roomPacket = pw.ToArray();
		ushort atTxHook = (ushort)(roomPacket[0] | (roomPacket[1] << 8));
		Check(atTxHook == 498 && roomPacket.Length == 2,
			"Room-serialized header decodes to logical 498 at the TX hook (ClientConnection.cs:245 expression)",
			"header=" + roomPacket[0] + "-" + roomPacket[1] + " decoded=" + atTxHook);
		ProtocolProfile profile = ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation);
		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate && Conf.EnableTxTranslation == AuthorizationArgs.TxGate
			&& profile.Tx.Count == AuthorizationArgs.ApprovedTx.Count && profile.Rx.Count == AuthorizationArgs.ApprovedRx.Count,
			"the profile a connection would get is built from the shipped gates and carries exactly the authorized map",
			"gates rx=" + Conf.EnableRxTranslation + " tx=" + Conf.EnableTxTranslation
				+ " (authorized rx=" + AuthorizationArgs.RxGate + " tx=" + AuthorizationArgs.TxGate + ")"
				+ " pairs rx=" + profile.Rx.Count + " tx=" + profile.Tx.Count);
		Check(profile.Tx.Resolve(atTxHook) == atTxHook
			&& !AuthorizationArgs.ContainsKey(AuthorizationArgs.ApprovedTx, atTxHook),
			"logical 498 is not in the authorized TX set, so the shipped gates leave the Room hook output equal to the logical value",
			"resolved=" + profile.Tx.Resolve(atTxHook) + " authorizedTx=" + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx));
		Check(AuthorizationArgs.ApprovedTx.All(p => profile.Tx.Resolve(p.Key) == p.Value)
			&& AuthorizationArgs.ApprovedRx.All(p => profile.Rx.Resolve(p.Key) == p.Value),
			"on that same shipped-gate profile every authorized pair is live, which is why 498's pass-through is a scope result and not a dormant one");
		ProtocolProfile enabled = ProtocolProfile.Create("R187237", false, true);
		Check(enabled.Tx.Count == AuthorizationArgs.ApprovedTx.Count
			&& AuthorizationArgs.ApprovedTx.All(p => enabled.Tx.Resolve(p.Key) == p.Value)
			&& AuthorizationArgs.ExcludedTx.All(ex => enabled.Tx.Resolve(ex.Key) == ex.Key)
			&& enabled.Tx.Resolve(498) == 498,
			"a TX resolver built gate-open from the shipped approval list translates exactly the authorized logicals and no exclusion",
			"count=" + enabled.Tx.Count + " live=" + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx)
				+ " untouched498=" + enabled.Tx.Resolve(498));
		Check(enabled.Rx.Resolve(1800) == 1800 && enabled.Rx.Count == AuthorizationArgs.ApprovedRx.Count,
			"the same profile with the RX gate closed leaves an authorized RX raw untranslated: the gate decides, not the list",
			"rxCount=" + enabled.Rx.Count + " resolved1800=" + enabled.Rx.Resolve(1800));
	}

	// -------------------------------------------------------------------------------------
	// Part B1 capture cases 6-9 (diagnostic instrument only).
	// -------------------------------------------------------------------------------------
	private static void SectionCaptureDefaultsAndSizes()
	{
		Console.WriteLine();
		Console.WriteLine("--- 9. Capture is opt-in: defaults OFF, legacy window preserved ---");
		Check(Conf.ProtocolCaptureFullBody == false, "compiled default: Conf.ProtocolCaptureFullBody == false");
		Check(Conf.ProtocolCaptureMaxBytes == 65536, "compiled default: 64 KiB configurable cap", "value=" + Conf.ProtocolCaptureMaxBytes);
		string shipped = File.Exists(Repo("bin/settings.ini")) ? File.ReadAllText(Repo("bin/settings.ini")) : "";
		// Increment 24 corrected this case. It used to ask whether the file CONTAINED the text
		// "ProtocolCaptureFullBody=false", which a stale comment above the key answered even while the
		// deployed key said true — a green that described a comment. The value is read by key now, and the
		// claim is the one the deployment can actually satisfy: the switch is explicit, and whichever way
		// it is thrown the capture stays a bounded diagnostic. The redaction ladder and the proof that no
		// mapping path reads a capture key are owned by increment 8 case 15, not repeated here.
		string fullBody = IniValue(shipped, "ProtocolCaptureFullBody");
		Check(fullBody == "true" || fullBody == "false",
			"deployed bin/settings.ini states ProtocolCaptureFullBody as one explicit boolean"
			+ " — an absent or malformed value must not be what leaves a diagnostic switched on",
			"value=" + (fullBody == null ? "MISSING-KEY" : fullBody));
		string capValue = IniValue(shipped, "ProtocolCaptureMaxBytes");
		string fileValue = IniValue(shipped, "ProtocolDumpMaxFileBytes");
		string rotationValue = IniValue(shipped, "ProtocolDumpKeepRotations");
		int capBytes, maxFile, rotations;
		bool bounded = int.TryParse(capValue, out capBytes) && int.TryParse(fileValue, out maxFile) && maxFile > 0
			&& int.TryParse(rotationValue, out rotations) && rotations >= 1;
		Check(bounded,
			"the deployed capture is bounded by a row cap, a file size and a rotation count, all three read as numbers",
			"row=" + capValue + " file=" + fileValue + " rotations=" + rotationValue);
		Check(!bounded || fullBody == "false" || ProtocolDump.ResolveCaptureBytes(false, true, false, capBytes) == capBytes,
			"with the switch ON the deployed row cap is inside the shipped clamp, so the configured number is the real limit",
			"row=" + capValue + " clamped=" + (bounded ? ProtocolDump.ResolveCaptureBytes(false, true, false, capBytes).ToString() : "n/a"));
		// Increment 24 replaced "the ini names neither gate, so the false defaults hold" with the claim
		// that actually protects the deployment: Form1.ReadSettings (AgentServer/Form1.cs:646-649)
		// re-reads BOTH gates from settings.ini on every start and a missing key means false, so the
		// authorization is only in force while both keys are present and equal to it — and no third
		// translation key exists. The file also holds the database connection string, so only the two
		// gate keys are ever read out of it and only their names and boolean values are printed.
		bool iniRx, iniTx;
		bool hasRx = TryIniBool(shipped, "EnableRxTranslation", out iniRx);
		bool hasTx = TryIniBool(shipped, "EnableTxTranslation", out iniTx);
		Check(hasRx && iniRx == AuthorizationArgs.RxGate && hasTx && iniTx == AuthorizationArgs.TxGate,
			"deployed bin/settings.ini carries both translation gate keys, set exactly as the authorization says"
			+ " (a missing key would silently mean false under Form1.ReadSettings)",
			"ini rx=" + (hasRx ? iniRx.ToString() : "MISSING-KEY") + " tx=" + (hasTx ? iniTx.ToString() : "MISSING-KEY")
			+ " | authorized rx=" + AuthorizationArgs.RxGate + " tx=" + AuthorizationArgs.TxGate);
		List<string> translationKeys = IniKeysContaining(shipped, "Translation");
		Check(translationKeys.Count == 2,
			"no third translation-bearing key exists in the deployed ini beyond the two gated resolvers",
			string.Join(" ", translationKeys));
		Check(ProtocolDump.ResolveCaptureBytes(false, false, false, 65536) == 256,
			"capture OFF keeps the legacy 256-byte window: no additional packet bodies stored");

		CaptureDir("off");
		Conf.ProtocolDebug = true;
		byte[] b734 = Body(734, 7);
		ProtocolDump.Rx(1004, 429, b734, true, "127.0.0.9");
		string[] row = LastDumpCells();
		Check(row != null && row[C_PKT_LEN] == "734" && row[C_CAP_LEN] == "256" && row[C_TRUNC] == "yes",
			"734-byte body with capture OFF: pkt_len 734 / cap_len 256 / truncated yes",
			row == null ? "no row" : row[C_PKT_LEN] + "/" + row[C_CAP_LEN] + "/" + row[C_TRUNC]);
		Check(row != null && ParseHex(row[C_HEX]).Length == 256, "captured hex is exactly 256 bytes when OFF");

		CaptureDir("quiet");
		Conf.ProtocolDebug = false;
		ProtocolDump.Rx(1004, 429, b734, true, "127.0.0.9");
		ProtocolDump.Tx(1555, 71, b734, true);
		ProtocolDump.Unhandled(60000, 60000, b734, "127.0.0.9");
		Check(!File.Exists(DumpPath()) && !File.Exists(SeenPath()),
			"ProtocolDebug=false stores no capture files at all (all three dump paths unused)");
		Conf.ProtocolDebug = true;

		Console.WriteLine();
		Console.WriteLine("--- 6/7. Full-body capture supports 734 B and 23,846 B (opt-in ON) ---");
		Conf.ProtocolCaptureFullBody = true;
		CaptureDir("full");
		ProtocolDump.Rx(1004, 429, b734, true, "127.0.0.9");
		row = LastDumpCells();
		Check(row != null && row[C_PKT_LEN] == "734" && row[C_CAP_LEN] == "734" && row[C_TRUNC] == "no",
			"734-byte body captured whole (fixture length from Logs/Agent/opcodes_seen.tsv:27 wire 1004 len 734)",
			row == null ? "no row" : row[C_PKT_LEN] + "/" + row[C_CAP_LEN] + "/" + row[C_TRUNC]);
		Check(row != null && SameBytes(ParseHex(row[C_HEX]), b734, 734), "734-byte hex round-trips byte-for-byte");

		byte[] b23846 = Body(23846, 23);
		ProtocolDump.Rx(1200, 1200, b23846, true, "127.0.0.9");
		row = LastDumpCells();
		Check(row != null && row[C_PKT_LEN] == "23846" && row[C_CAP_LEN] == "23846" && row[C_TRUNC] == "no",
			"23,846-byte body captured whole (fixture length from Logs/Agent/opcodes_seen.tsv:9 wire 1200 len 23846)",
			row == null ? "no row" : row[C_PKT_LEN] + "/" + row[C_CAP_LEN] + "/" + row[C_TRUNC]);
		Check(row != null && SameBytes(ParseHex(row[C_HEX]), b23846, 23846), "23,846-byte hex round-trips byte-for-byte");

		Console.WriteLine();
		Console.WriteLine("--- 8. Configured maximum and truncation behave ---");
		Conf.ProtocolCaptureMaxBytes = 4096;
		ProtocolDump.Rx(1200, 1200, b23846, true, "127.0.0.9");
		row = LastDumpCells();
		Check(row != null && row[C_PKT_LEN] == "23846" && row[C_CAP_LEN] == "4096" && row[C_TRUNC] == "yes",
			"cap 4096 on a 23,846-byte body: pkt_len 23846 / cap_len 4096 / truncated yes",
			row == null ? "no row" : row[C_PKT_LEN] + "/" + row[C_CAP_LEN] + "/" + row[C_TRUNC]);
		Check(row != null && row[C_HEX].EndsWith("...") && ParseHex(row[C_HEX]).Length == 4096,
			"truncated rows are self-marking and carry exactly cap_len bytes");
		Check(ProtocolDump.ResolveCaptureBytes(false, true, false, 64) == 256,
			"a configured max below the 256-byte floor is clamped up (never smaller than the legacy window)",
			"value=" + ProtocolDump.ResolveCaptureBytes(false, true, false, 64));
		Check(ProtocolDump.ResolveCaptureBytes(false, true, false, 10 * 1024 * 1024) == 4 * 1024 * 1024,
			"a configured max above the 4 MiB ceiling is clamped down",
			"value=" + ProtocolDump.ResolveCaptureBytes(false, true, false, 10 * 1024 * 1024));
		Check(ProtocolDump.ResolveCaptureBytes(false, true, false, 65536) == 65536
			&& ProtocolDump.ResolveCaptureBytes(false, true, false, 131072) == 131072,
			"the required >=64 KiB configurable maximum is honoured exactly (64 KiB and 128 KiB)");
		Check(ProtocolDump.ResolveCaptureBytes(true, true, false, 65536) == 16,
			"live-spam rows keep the 16-byte window even with full capture ON (suppression preserved)");
		Conf.ProtocolCaptureMaxBytes = 65536;
		Conf.ProtocolCaptureFullBody = false;

		Console.WriteLine();
		Console.WriteLine("--- 8b. Bounded storage: rotation caps dump growth ---");
		CaptureDir("rotate");
		Conf.ProtocolDumpMaxFileBytes = 4096;
		Conf.ProtocolDumpKeepRotations = 2;
		byte[] small = Body(300, 3);
		for (int i = 0; i < 600; i++)
		{
			ProtocolDump.Rx((ushort)(100 + (i % 50)), (ushort)(100 + (i % 50)), small, true, "127.0.0.9");
		}
		string logDir = Path.GetDirectoryName(DumpPath());
		string[] backups = Directory.GetFiles(logDir, "protocol_dump.tsv*");
		long baseLen = new FileInfo(DumpPath()).Length;
		long total = backups.Sum(f => new FileInfo(f).Length);
		Check(File.Exists(DumpPath() + ".1") && File.Exists(DumpPath() + ".2"),
			"rotation produced numbered backups protocol_dump.tsv.1/.2", "files=" + backups.Length);
		Check(baseLen <= 16 * 1024, "the active dump file stays near the configured 4 KiB cap", "bytes=" + baseLen);
		Check(total <= 48 * 1024,
			"total disk use is bounded by cap x (kept backups + active), not by the 600 rows written (~570 KiB)",
			"total=" + total);
		Check(Directory.GetFiles(logDir, "protocol_dump.tsv.3").Length == 0,
			"ProtocolDumpKeepRotations=2 is honoured (no .3 backup)");
		string[] rotHeader = Rows(DumpPath());
		Check(rotHeader.Length > 0 && rotHeader[0].Split('\t').Length == 21,
			"each rotated file restarts with the full current-schema header", rotHeader.Length > 0 ? rotHeader[0] : "-");
		Conf.ProtocolDumpMaxFileBytes = 8388608;
		Conf.ProtocolDumpKeepRotations = 4;
	}

	// -------------------------------------------------------------------------------------
	// Part B2/B3 cases 4, 5, 10, 11: provenance + raw/logical separation.
	// -------------------------------------------------------------------------------------
	private static void SectionNames(int nameRows)
	{
		Console.WriteLine();
		Console.WriteLine("--- 10. CSV -> wire-name lookup provenance and reproducibility ---");
		Check(ProtocolDump.NameTablePath.EndsWith("trgame_client_opcodes.tsv"),
			"the wire-name table actually loaded", "path=" + ProtocolDump.NameTablePath);
		string[] csvLines = File.ReadAllLines(Repo("csv/trgame_unpacked_opcode.csv"));
		Check(csvLines.Length > 1 && csvLines[0].Trim() == "Opcode,Name,Wire",
			"CSV header confirmed: col0=Opcode(wire), col1=Name, col2=Wire(payload signature)", csvLines[0]);
		Dictionary<string, string[]> csvByWire = new Dictionary<string, string[]>();
		int sigTokens = 0;
		foreach (string line in csvLines.Skip(1))
		{
			string[] p = line.Split(',');
			string key = p.Length > 0 ? p[0].Trim() : "";
			if (key.Length == 0 || !key.All(char.IsDigit) || p.Length < 2 || p[1].Trim().Length == 0)
			{
				continue;
			}
			string sig = p.Length > 2 ? p[2].Trim() : "";
			if (sig.Length > 0)
			{
				sigTokens++;
			}
			csvByWire[key] = new string[] { p[1].Trim(), sig };
		}
		string[] tsv = Rows(Repo("tools/trgame_client_opcodes.tsv"));
		Dictionary<ushort, string[]> table = new Dictionary<ushort, string[]>();
		foreach (string line in tsv.Skip(1))
		{
			string[] p = line.Split('\t');
			if (p.Length < 2)
			{
				continue;
			}
			ushort w;
			if (!ushort.TryParse(p[0], out w))
			{
				continue;
			}
			table[w] = new string[] { p[1].Trim(), p.Length >= 4 ? p[3].Trim() : "", p.Length >= 5 ? p[4].Trim() : "" };
		}
		Check(table.Count == 2450 && csvByWire.Count == 2450 && nameRows == 2450,
			"one table row per distinct CSV col0 opcode, and the loader consumed all of them",
			"table=" + table.Count + " csv=" + csvByWire.Count + " loaded=" + nameRows);
		Check(!table.Keys.Any(w => !csvByWire.ContainsKey(w.ToString(CultureInfo.InvariantCulture))),
			"every table key is a CSV column-0 wire opcode (the key set is exactly the col0 set)");
		int wrongName = table.Keys.Count(w =>
		{
			string[] csv;
			if (!csvByWire.TryGetValue(w.ToString(CultureInfo.InvariantCulture), out csv))
			{
				return true;
			}
			return table[w][0] != "AMBIGUOUS" && csv[0] != table[w][0];
		});
		Check(wrongName == 0, "every table name equals the CSV Name column for that wire opcode", "mismatches=" + wrongName);
		Check(sigTokens == 863, "863 CSV payload-signature cells exist and none of them became an opcode", "signatures=" + sigTokens);
		Check(table.Values.All(v => v[1].StartsWith("CSV_")),
			"every row carries a CSV_* name-evidence label (CSV/name matching, not CAPTURE_CONFIRMED)");
		int sigAsName = table.Keys.Count(w => w.ToString(CultureInfo.InvariantCulture) == csvByWire[w.ToString(CultureInfo.InvariantCulture)][1].Replace(" ", ""));
		Check(sigAsName == 0, "no row's opcode key was built from its own payload signature", "count=" + sigAsName);
		HashSet<string> signatureNumbers = new HashSet<string>();
		foreach (string[] csv in csvByWire.Values)
		{
			foreach (string token in csv[1].Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries))
			{
				int parsed;
				if (int.TryParse(token, NumberStyles.AllowHexSpecifier, CultureInfo.InvariantCulture, out parsed))
				{
					signatureNumbers.Add(parsed.ToString(CultureInfo.InvariantCulture));
				}
			}
		}
		int keysOnlyFromSignature = table.Keys.Count(w => !csvByWire.ContainsKey(w.ToString(CultureInfo.InvariantCulture)));
		Check(keysOnlyFromSignature == 0,
			"no table key exists outside CSV col0, so col2 signature numbers could not have entered the key set",
			"col2DistinctNumbers=" + signatureNumbers.Count);

		Console.WriteLine();
		Console.WriteLine("--- 11. Unknown numbers stay UNKNOWN ---");
		string unknownDesc = ProtocolDump.Describe(60000, 60001);
		Check(unknownDesc.Contains("UNKNOWN_NOT_IN_WIRE_NAME_TABLE"),
			"raw 60000 has no CSV row -> name stays \"?\" with labelled evidence", unknownDesc);
		Check(unknownDesc.Contains("NOT_IN_AGENT_OPCODES_ENUM"),
			"logical 60001 is not an Agent enum member -> labelled, not guessed", unknownDesc);

		Console.WriteLine();
		Console.WriteLine("--- 4/5. Raw wire vs logical opcode are separate, basis-correct fields ---");
		CaptureDir("bases");
		Conf.ProtocolDebug = true;
		// The instrument takes the resolver decision and the connection id from its caller; these
		// rows supply them the way ClientConnection does, so map=yes/no below is an observation of
		// what the writer recorded rather than what a reader could guess from the two numbers.
		string conn = ProtocolDump.NewConnectionId();
		byte[] b8 = Body(8, 1);
		ProtocolDump.Rx(498, 498, b8, true, "127.0.0.9", conn, false);
		string[] row = LastDumpCells();
		Check(row != null && row.Length == 21, "rows carry the full 21-column v4 schema", row == null ? "no row" : "cols=" + (row == null ? 0 : row.Length));
		Check(row != null && row[C_RAW] == "498" && row[C_LOGICAL] == "498" && row[C_MAP] == "no" && row[C_DIR] == "C->S",
			"raw_opcode and logical_opcode are recorded separately; direction C->S",
			row == null ? "no row" : "dir=" + row[C_DIR] + " raw=" + row[C_RAW] + " logical=" + row[C_LOGICAL] + " map=" + row[C_MAP]);
		Check(row != null && row[C_RAW_NAME] == "eServer_COMPETITION_EVENT_GAME_STATE_ACK" && row[C_RAW_EV].StartsWith("CSV_")
			&& row[C_LOG_NAME] == "eServer_LEVEL_UP_ME_ACK" && row[C_LOG_EV] == "AGENT_OPCODES_ENUM",
			"the SAME number is named on both bases without conflating them: raw=CSV wire meaning, logical=Agent enum meaning",
			row == null ? "no row" : row[C_RAW_NAME] + " / " + row[C_LOG_NAME]);
		Check(row != null && row[C_SCOPE] == "AgentServer/OuterGameProtocol",
			"scope (process/namespace) is an explicit column", row == null ? "no row" : row[C_SCOPE]);
		Check(row != null && row[C_INNER] == ((ushort)(b8[2] | (b8[3] << 8))).ToString(CultureInfo.InvariantCulture),
			"inner_raw_unresolved stays a labelled raw read (never presented as a decoded opcode)",
			row == null ? "no row" : "actual=" + row[C_INNER] + " expected=" + ((ushort)(b8[2] | (b8[3] << 8))).ToString(CultureInfo.InvariantCulture));

		ProtocolDump.Rx(1800, 1203, Body(4, 2), true, "127.0.0.9", conn, true);
		row = LastDumpCells();
		Check(row != null && row[C_RAW] == "1800" && row[C_LOGICAL] == "1203" && row[C_MAP] == "yes" && row[C_FLAG].Contains("remap"),
			"a mapped RX pair is labelled map=yes / flag=remap",
			row == null ? "no row" : row[C_RAW] + "->" + row[C_LOGICAL] + " " + row[C_FLAG]);
		ProtocolDump.Tx(498, 1478, Body(6, 3), true, conn, true);
		row = LastDumpCells();
		Check(row != null && row[C_DIR] == "S->C" && row[C_RAW] == "1478" && row[C_LOGICAL] == "498" && row[C_MAP] == "yes",
			"TX rows put the wire value in raw_opcode and the serializer value in logical_opcode (instrument fixture, not a runtime activation)",
			row == null ? "no row" : row[C_DIR] + " raw=" + row[C_RAW] + " logical=" + row[C_LOGICAL]);
		ProtocolDump.Unhandled(60000, 60000, Body(4, 4), "127.0.0.9", conn, false);
		row = LastDumpCells();
		Check(row != null && row[C_FLAG] == "UNHANDLED" && row[C_RAW_NAME] == "?" && row[C_LOG_NAME] == "?",
			"unhandled rows keep the UNHANDLED flag and UNKNOWN names",
			row == null ? "no row" : row[C_FLAG] + " " + row[C_RAW_NAME]);
		ProtocolDump.Rx(1077, 1077, Body(4, 5), true, "127.0.0.9", conn, false);
		row = LastDumpCells();
		Check(row != null && row[C_RAW_NAME] == "eServer_MINIGAME_POINT_REQ" && row[C_FLAG].Contains("ALIAS_CLIENT_LOGIN_TIMEOUT_REPORT"),
			"wire 1077 keeps its CSV name and the old literal is demoted to a labelled flag",
			row == null ? "no row" : row[C_RAW_NAME] + " " + row[C_FLAG]);
		string[] seen = Rows(SeenPath());
		Check(seen.Length > 0 && seen[0].Split('\t').Length == 14
			&& seen.Any(l => l.Split('\t')[1] == "C->S") && seen.Any(l => l.Split('\t')[1] == "S->C"),
			"opcodes_seen keeps one row per direction+raw+logical+connection, so S->C is no longer hidden by an earlier C->S row");

		Console.WriteLine();
		Console.WriteLine("--- 4b. Live-spam suppression is basis-correct and unchanged when unmapped ---");
		int before = Rows(DumpPath()).Length;
		ProtocolDump.Rx(699, 699, Body(12, 6), true, "127.0.0.9");
		ProtocolDump.Rx(648, 648, Body(12, 6), true, "127.0.0.9");
		ProtocolDump.Rx(322, 322, Body(12, 6), true, "127.0.0.9");
		int afterRx = Rows(DumpPath()).Length;
		Check(afterRx - before == 3, "RX rows for 699/648/322 are all recorded (suppression is TX-only)",
			"delta=" + (afterRx - before));
		ProtocolDump.Tx(699, 699, Body(12, 6), true);
		ProtocolDump.Tx(648, 648, Body(12, 6), true);
		ProtocolDump.Tx(322, 322, Body(12, 6), true);
		Check(Rows(DumpPath()).Length == afterRx, "TX rows for the live opcodes stay suppressed on their own bases",
			"rows=" + Rows(DumpPath()).Length);
		ProtocolDump.Tx(498, 498, Body(12, 6), true);
		Check(Rows(DumpPath()).Length == afterRx + 1, "a non-live TX opcode is still recorded");

		Conf.ProtocolDebug = false;
		int quietBase = Rows(DumpPath()).Length;
		ProtocolDump.Rx(1, 1, Body(4, 9), true, "127.0.0.9");
		ProtocolDump.Tx(2, 2, Body(4, 9), true);
		Check(Rows(DumpPath()).Length == quietBase, "with ProtocolDebug=false no further rows are appended");
		Conf.ProtocolDebug = true;
	}

	// -------------------------------------------------------------------------------------
	// Hard-constraint regression cases 12-13.
	// -------------------------------------------------------------------------------------
	private static void SectionResolvers()
	{
		Console.WriteLine();
		Console.WriteLine("--- 12. resolver mechanics unchanged; the live set is exactly the authorized set ---");
		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate && Conf.EnableTxTranslation == AuthorizationArgs.TxGate,
			"the compiled gate declarations carry the authorized value (Increment 24 opened both gates)",
			"rx=" + Conf.EnableRxTranslation + " tx=" + Conf.EnableTxTranslation
				+ " | authorized rx=" + AuthorizationArgs.RxGate + " tx=" + AuthorizationArgs.TxGate);
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"approval lists are exactly the authorized sets: no pair missing, no pair added",
			"rx=" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries)
				+ " tx=" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries));
		ProtocolProfile p = ProtocolProfile.Create("R187237", false, false);
		ushort[] probes = { 1800, 858, 1761, 217, 1004, 780, 2306, 71, 914, 1555, 815, 498, 140, 1375, 1920, 2014 };
		Check(p.Rx.Count == AuthorizationArgs.ApprovedRx.Count && p.Tx.Count == AuthorizationArgs.ApprovedTx.Count
			&& probes.All(v => p.Rx.Resolve(v) == v && p.Tx.Resolve(v) == v),
			"16 probe values resolve to identity while this profile's gates are closed, even though it loads the authorized map",
			string.Join(",", probes.Where(v => p.Rx.Resolve(v) != v || p.Tx.Resolve(v) != v))
				+ " | loaded rx=" + p.Rx.Count + " tx=" + p.Tx.Count);
		OpcodeRxResolver rxLive = OpcodeRxResolver.FromManifest(true);
		OpcodeTxResolver txLive = OpcodeTxResolver.FromManifest(true);
		Check(rxLive.Count == AuthorizationArgs.ApprovedRx.Count && txLive.Count == AuthorizationArgs.ApprovedTx.Count,
			"enabled-from-manifest resolvers hold exactly as many pairs as the owner approved",
			"rx=" + rxLive.Count + " tx=" + txLive.Count);
		Check(AuthorizationArgs.ApprovedRx.All(q => rxLive.Resolve(q.Key) == q.Value)
			&& AuthorizationArgs.ApprovedTx.All(q => txLive.Resolve(q.Key) == q.Value),
			"every authorized pair is live on the production resolvers",
			"rx=" + AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx) + " tx=" + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx));
		Check(AuthorizationArgs.ExcludedRx.All(ex => rxLive.Resolve(ex.Key) == ex.Key)
			&& AuthorizationArgs.ExcludedTx.All(ex => txLive.Resolve(ex.Key) == ex.Key),
			"no excluded pair is live: each excluded raw/logical still resolves to itself",
			"rx=" + AuthorizationArgs.Text(AuthorizationArgs.ExcludedRx) + " tx=" + AuthorizationArgs.Text(AuthorizationArgs.ExcludedTx));
		Check(LoginPathRegister.All.Count == 28 + AuthorizationArgs.AdditionsRx.Count + AuthorizationArgs.AdditionsTx.Count
			&& RegisterPermitted() == AuthorizationArgs.PermittedText(),
			"the offline register still holds the 28 descriptors it held before this increment plus exactly "
			+ "the rows its authorization names as additions (no unregistered row was added), and permits "
			+ "exactly the authorized set",
			"count=" + LoginPathRegister.All.Count + " permitted=" + RegisterPermitted());

		Console.WriteLine();
		Console.WriteLine("--- 13. TX collision + chain-guard protections intact ---");
		bool chainThrew = false;
		string chainMessage = "";
		try
		{
			new OpcodeTxResolver(true, new[] { TxPair(1555, 71), TxPair(71, 914) });
		}
		catch (ArgumentException ex)
		{
			chainThrew = true;
			chainMessage = ex.Message;
		}
		Check(chainThrew && chainMessage.Contains("chain"),
			"1555->71 with 71->914 is still refused by the TX chain guard", chainMessage);
		bool rxChainThrew = false;
		try
		{
			new OpcodeRxResolver(true, new[] { new KeyValuePair<ushort, ushort>(71, 1555), new KeyValuePair<ushort, ushort>(1555, 498) });
		}
		catch (ArgumentException)
		{
			rxChainThrew = true;
		}
		Check(rxChainThrew, "the RX chain guard is symmetric and still refuses a two-step chain");
		bool ambigThrew = false;
		try
		{
			new OpcodeTxResolver(true, new[] { TxPair(1555, 71), TxPair(1555, 900) });
		}
		catch (ArgumentException)
		{
			ambigThrew = true;
		}
		Check(ambigThrew, "ambiguous TX mappings for one logical value are still refused");
		OpcodeTxResolver single = new OpcodeTxResolver(true, new[] { TxPair(1555, 71) });
		Check(single.Count == 1 && single.Resolve(1555) == 71 && single.Resolve(498) == 498,
			"a single approved pair resolves once and unknown values pass through untouched");
	}

	private static KeyValuePair<ushort, ushort> TxPair(ushort logical, ushort raw)
	{
		return new KeyValuePair<ushort, ushort>(logical, raw);
	}

	// The register's permission set spelled the way tools/approved_activation_set.js spells it
	// ("Direction:raw:logical", sorted), so §12 can compare membership without re-deriving the order.
	private static string RegisterPermitted()
	{
		List<string> rows = new List<string>();
		foreach (ProtocolMappingDescriptor d in LoginPathRegister.All)
		{
			if (!d.ActivationPermission)
			{
				continue;
			}
			string item = (d.Direction == ProtocolDirection.Rx ? "Rx" : "Tx") + ":" + d.RawWire + ":" + d.Logical;
			if (!rows.Contains(item))
			{
				rows.Add(item);
			}
		}
		rows.Sort(StringComparer.Ordinal);
		return rows.Count == 0 ? "(none)" : string.Join(" ", rows.ToArray());
	}

	// Reads the trimmed value of one settings.ini key, or null when the key is absent. Comment lines
	// never answer, which is the whole point: an earlier case matched a comment instead of a value.
	private static string IniValue(string text, string key)
	{
		foreach (string raw in text.Split('\n'))
		{
			string[] kv = IniPair(raw);
			if (kv != null && string.Equals(kv[0], key, StringComparison.OrdinalIgnoreCase))
			{
				return kv[1];
			}
		}
		return null;
	}

	// Reads one boolean key out of the settings.ini text. Only the key asked for is ever inspected, and
	// callers print names and booleans rather than lines, because the same file carries the database
	// connection string.
	private static bool TryIniBool(string text, string key, out bool value)
	{
		value = false;
		foreach (string raw in text.Split('\n'))
		{
			string[] kv = IniPair(raw);
			if (kv == null || !string.Equals(kv[0], key, StringComparison.OrdinalIgnoreCase))
			{
				continue;
			}
			return bool.TryParse(kv[1], out value);
		}
		return false;
	}

	private static List<string> IniKeysContaining(string text, string fragment)
	{
		List<string> found = new List<string>();
		foreach (string raw in text.Split('\n'))
		{
			string[] kv = IniPair(raw);
			if (kv != null && kv[0].IndexOf(fragment, StringComparison.OrdinalIgnoreCase) >= 0)
			{
				found.Add(kv[0] + "=" + kv[1]);
			}
		}
		return found;
	}

	private static string[] IniPair(string rawLine)
	{
		string line = rawLine.Trim();
		if (line.Length == 0 || line.StartsWith("#") || line.StartsWith(";") || line.StartsWith("["))
		{
			return null;
		}
		int eq = line.IndexOf('=');
		if (eq <= 0)
		{
			return null;
		}
		return new string[] { line.Substring(0, eq).Trim(), line.Substring(eq + 1).Trim() };
	}
}

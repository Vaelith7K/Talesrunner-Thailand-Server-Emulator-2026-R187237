using System.Collections.Generic;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12-A.1 (Increment 4) — evidence-backed login/lobby protocol register expressed
	/// as inert descriptors. Every entry carries an EvidenceRef (source path:line / capture),
	/// an independently-assessed evidence class, body status and collision status. Since Task 13
	/// Increment 24 the permission flag is not a constant: every row asks IsOwnerApproved, which
	/// names exactly the descriptor pairs explicitly authorized so far — the limited lobby RX/TX
	/// mappings, the character-creation RX/TX pair, and the two GuildMatch mappings authorized in Task54 —
	/// and answers false for every
	/// other row, so the unapproved RX 1004->429 and 780->1764, the conflicting RX 2306->2306 and
	/// the excluded Divination TX 71->914 carry no permission. Permission is per descriptor, is one
	/// of several conditions the admission catalog checks, and still grants nothing by itself: the
	/// runtime resolver takes its pairs from R187237OpcodeTable.ApprovedRxEntries /
	/// ApprovedTxEntries, not from this register. Classifications are not promoted: a name-only pair stays
	/// NameMatched; the cross-name GAME_OPTION_GET route is SourceVerified (functional), not a
	/// name match; UDP_STATISTICS is Conflict (no case 2306; functional logout sits at 2045).
	/// See reports/Task12/Task12_Increment4_Report.md for the full register table.
	/// Citation resolution (Increment 9G): EvidenceRef file paths are repository-root-relative and name the
	/// AgentServer source they were read from, so no basename can silently resolve to RelayServer, RoomServer,
	/// CommunityAgentServer or LoadBalanceServer. csv:N is line N of csv/trgame_unpacked_opcode.csv (the client
	/// R187237 extraction: Opcode,Name,Wire). opcodes_seen.tsv:N and protocol_dump.tsv:N are line N of the local
	/// Agent capture logs under bin/Logs/Agent/, which are gitignored build output, not tracked repository files.
	/// </summary>
	public static class LoginPathRegister
	{
		public const string Process = "AgentServer";
		public const string OuterNamespace = "OuterGameProtocol";

		/// <summary>
		/// Owner-authorized mappings, written as data rather than as a flag. Each tuple is one approved pair
		/// in this register's own (raw, logical) order, so the granted set is readable without executing
		/// anything, and any row outside it stays unpermitted. Nothing here is derived from names,
		/// evidence class or collision status. GuildMatch additions are documented in Task54.
		/// </summary>
		private static bool IsOwnerApproved(ProtocolDirection direction, ushort raw, ushort logical)
		{
			if (direction == ProtocolDirection.Rx)
			{
				return (raw == 217 && logical == 716) || (raw == 858 && logical == 653) || (raw == 1456 && logical == 345) || (raw == 1761 && logical == 1129) || (raw == 1800 && logical == 1203) || (raw == 1459 && logical == 1216);
			}
			return (raw == 377 && logical == 815) || (raw == 1544 && logical == 1071) || (raw == 71 && logical == 1555) || (raw == 1150 && logical == 620);
		}

		private static ProtocolMappingDescriptor Rx(ushort raw, ushort logical, string name, string evidenceRef, EvidenceClass evidence, BodyStatus body, CollisionStatus collision)
		{
			return new ProtocolMappingDescriptor(Process, OuterNamespace, ProtocolDirection.Rx, raw, logical, name, evidenceRef, evidence, body, collision, activationPermission: IsOwnerApproved(ProtocolDirection.Rx, raw, logical));
		}

		private static ProtocolMappingDescriptor Tx(ushort raw, ushort logical, string name, string evidenceRef, EvidenceClass evidence, BodyStatus body, CollisionStatus collision)
		{
			return new ProtocolMappingDescriptor(Process, OuterNamespace, ProtocolDirection.Tx, raw, logical, name, evidenceRef, evidence, body, collision, activationPermission: IsOwnerApproved(ProtocolDirection.Tx, raw, logical));
		}

		public static readonly IReadOnlyList<ProtocolMappingDescriptor> All = new List<ProtocolMappingDescriptor>
		{
			// --- Pre-login / login family 1-18: identity (raw == logical), no translation needed ---
			Rx(1, 1, "eServer_LOGIN_REQ", "csv:3; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs(login family); capture opcodes_seen.tsv:8 C->S len80", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Tx(2, 2, "eServer_LOGIN_OK_ACK", "csv:4; capture 13/13 records S->C len263 (opcodes_seen.tsv:10); emitter AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs:20 target=263; sent AgentServer/AgentServer.Holders/LoginTrafficManager.cs:141", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),
			Rx(3, 3, "eServer_LOGIN_FAILED_ACK", "csv:5; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:17; no capture this session", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(4, 4, "eServer_LOGIN_FAILED_MISS_MATCH_PROTOCOL_VERSION_ACK", "csv:6; manifest identity; no capture", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(5, 5, "eServer_ADD_HACKING_TOOL_HASH_ACK", "csv:7; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:19; no capture", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(6, 6, "eServer_GET_PCROOMITEM_INFO", "csv:8; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:20; no capture", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(7, 7, "eServer_GET_PCROOMUSER_LUCKY_BONUS", "csv:9; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:21; no capture", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(8, 8, "eServer_NOTIFY_MY_UDP_REQ", "csv:10; capture opcodes_seen.tsv:21 C->S len51", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Tx(9, 9, "eServer_NOTIFY_MY_UDP_ACK", "csv:11; capture 13/13 records S->C len2 (opcodes_seen.tsv:22); emitter AgentServer/AgentServer.Packet.Send/Login_NOTIFY_MY_UDP.cs:10 (opcode-only body); sent AgentServer/AgentServer.Packet/LoginHandle.cs:348", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),
			Rx(10, 10, "eServer_I_AM_COMPLETE_FULL_CONNECTION", "csv:12; capture opcodes_seen.tsv:23 C->S len3", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Rx(11, 11, "eServer_DUMMY_11", "csv:13; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:25; no capture", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(12, 12, "eServer_CLIENT_HASH_CHECK_REQ", "csv:14; no capture this session", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(13, 13, "eServer_CLIENT_HASH_CHECK_ACK", "csv:15; no capture this session", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			// Wire 14 is left as declared Rx even though all 13 of its capture records are S->C
			// (opcodes_seen.tsv:2, len4): no emitter, dispatch case or serializer for 14 exists in this
			// tree, so its packet identity and the correct direction helper are both unresolved, and
			// flipping the helper alone would replace one unproven claim with another
			// (reports/Task12/Task12_Increment9A_Report.md section 2.5).
			Rx(14, 14, "eServer_USER_CONNECTION_POSSIBLE", "csv:16; capture opcodes_seen.tsv:2 S->C len4", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Rx(15, 15, "eServer_LOGIN_AUTH_REQ", "csv:17; capture opcodes_seen.tsv:3 C->S len66", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Tx(16, 16, "eServer_LOGIN_AUTH_ACK", "csv:18; capture 13/13 records S->C len29|35 (opcodes_seen.tsv:4); live emitter AgentServer/AgentServer.Packet.Send/LOGIN_AUTH_ACK_THAI.cs:13 (27+L); sent AgentServer/AgentServer.Packet/LoginHandle.cs:145; AgentServer/AgentServer.Packet.Send/LoginCheck.cs:10 exists but is never constructed", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),
			Rx(17, 17, "eServer_ECC_SESSIONKEY_EXCHANGE_REQ", "csv:19; capture opcodes_seen.tsv:6 C->S len257", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Tx(18, 18, "eServer_ECC_SESSIONKEY_EXCHANGE_ACK", "csv:20; capture 13/13 records S->C len259 (opcodes_seen.tsv:7); emitter AgentServer/AgentServer.Packet.Send/LoginGenKey.cs:10 (2+256+1); sent AgentServer/AgentServer.Packet/LoginHandle.cs:271", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),

			// --- Lobby RX reshuffles ---
			// GET_AVATAR_REQ: capture hex 08-07=1800; route case 1203 -> ItemHandle; body 1 defensive bool.
			Rx(1800, 1203, "eServer_GET_AVATAR_REQ", "protocol_dump.tsv:27 (08-07-01-40 len4); csv:1789; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:71; AgentServer/AgentServer.Network.Connection/ClientConnection.cs:585-586; AgentServer/AgentServer.Packet/ItemHandle.cs:23", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None),
			// GAME_OPTION_GET_REQ: cross-name functional route (CSV name != enum name). case 653 -> Handle_GetGameOption (no reader). len3 no payload.
			Rx(858, 653, "eServer_GAME_OPTION_GET_REQ=>eServer_GetGameOption", "protocol_dump.tsv:28 (5A-03-80 len3); csv:852; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:661; AgentServer/AgentServer.Network.Connection/ClientConnection.cs:518-519; AgentServer/AgentServer.Packet/LobbyHandle.cs:168", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.WireCrossing),
			// LIVE_MSG: capture C->S 1761 len3; case 1129 only updates LastPingTime (no body read). logical 1129 == wire CHALLENGE_MAP_END_REQ (TX-relevant crossing).
			Rx(1761, 1129, "eServer_LIVE_MSG", "opcodes_seen.tsv:5 C->S len3; csv:1750; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:80; AgentServer/AgentServer.Network.Connection/ClientConnection.cs:668-673; csv:1120 (1129=CHALLENGE_MAP_END_REQ)", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.WireCrossing),
			// GET_SERVER_TIME_REQ: capture C->S 217 len3; case 716 -> HandlePingTime. logical 716 == wire ITEM_ONOFF_ACK.
			Rx(217, 716, "eServer_GET_SERVER_TIME_REQ", "opcodes_seen.tsv:30 C->S len3; csv:216; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:53; AgentServer/AgentServer.Network.Connection/ClientConnection.cs:665-666; csv:711 (716=ITEM_ONOFF_ACK)", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.WireCrossing),
			// GAME_OPTION_SET_REQ: capture C->S 1004 len734. case 429 exists and DOES invoke LobbyHandle.Handle_SetGameOption
			// (ClientConnection.cs:521/523); with EnableRxTranslation=false an incoming R187237 raw 1004 is not translated to
			// logical 429, so that raw packet never reaches the handler while translation is disabled - the handler is not
			// missing. The 734-byte body stays UNKNOWN until a full-body capture is obtained.
			Rx(1004, 429, "eServer_GAME_OPTION_SET_REQ", "opcodes_seen.tsv:27 C->S len734; csv:996; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:662; AgentServer/AgentServer.Network.Connection/ClientConnection.cs:521-523; csv:424 (429=ANUBIS_START_GAME_ACK)", EvidenceClass.CaptureConfirmed, BodyStatus.Unknown, CollisionStatus.WireCrossing),
			// LOG_OUT_REQ: client's own logout. capture C->S 780 len3; case 1764 -> PackedLogout. logical 1764 == wire KICK_PLAYER_ACK_FAILED.
			Rx(780, 1764, "eServer_LOG_OUT_REQ", "opcodes_seen.tsv:29 C->S len3; csv:774; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:303; AgentServer/AgentServer.Network.Connection/ClientConnection.cs:1845-1848; csv:1753 (1764=KICK_PLAYER_ACK_FAILED)", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.WireCrossing),
			// UDP_STATISTICS_NOTIFY: identity by name (2306) but NO case 2306; functional UDP-statistics logout sits at case 2045 (RX_1912). No evidence links raw 2306 -> 2045. CONFLICT.
			Rx(2306, 2306, "eServer_UDP_STATISTICS_NOTIFY", "opcodes_seen.tsv:28 C->S len51; csv:2259; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:618 (no dispatch case); AgentServer/AgentServer.Network.Connection/ClientConnection.cs:1849-1855 (RX_1912=2045); AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:678", EvidenceClass.Conflict, BodyStatus.Unknown, CollisionStatus.None),
			// SELECT_START_CHARACTER_REQ: the client's Create Character click, captured C->S on wire 1456 with
			// mapping_applied=no while this pair was unactivated (protocol_dump.tsv:68, pkt_len 5 = cap_len 5,
			// truncated=no, hex B0-05-0A-00-04). The trailing byte is the sequence byte ClientConnection reads at
			// :465; the two before it are the int16 charKind this handler reads at FirstLoginHandle.cs:24.
			// Partial rather than BodyVerified: one sample, and what charKind=10 means to the client is unproven.
			Rx(1456, 345, "eServer_SELECT_START_CHARACTER_REQ", "protocol_dump.tsv:68 C->S len5; csv:1447; AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:485 (raw 1456 logical 345); AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:75; AgentServer/AgentServer.Network.Connection/ClientConnection.cs:591-592; AgentServer/AgentServer.Packet/FirstLoginHandle.cs:21-36", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),

			// --- TX ACKs (egress logical -> wire) ---
			// GET_AVATAR_ACK: emitter writes logical 1555; target wire 71. No emission capture; body UNKNOWN.
			// Collision: wire 71 is also logical Divination_CHECK_FREE_ASK (71->914) => chain risk if co-activated.
			Tx(71, 1555, "eServer_GET_AVATAR_ACK", "csv:70; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:72; AgentServer/AgentServer.Packet.Send/GET_AVATAR_ACK.cs:15; AgentServer/AgentServer.Packet.Send/GET_AVATAR_FAIL_ACK.cs:10; no S->C capture", EvidenceClass.NameMatched, BodyStatus.Unknown, CollisionStatus.ChainRisk),
			// Divination_CHECK_FREE_ASK: emitter writes logical 71; its R187237 wire is 914. Shares wire 71 with GET_AVATAR_ACK target.
			Tx(914, 71, "eServer_Divination_CHECK_FREE_ASK", "AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:239; AgentServer/AgentServer.Packet.Send/CheckDivinationFree_ACK.cs:10; AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:327 (raw914 logical71)", EvidenceClass.SourceVerified, BodyStatus.Unknown, CollisionStatus.ChainRisk),
			// GAME_OPTION_GET_ACK: emitter writes logical 815; target wire 377. Body UNKNOWN (2 flags vs CSV 12 b1). wire 815 == DISCONNECT_FROM_SERVER_ACK (structural).
			Tx(377, 815, "eServer_GAME_OPTION_GET_ACK", "csv:373; AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:737; AgentServer/AgentServer.Packet.Send/GameOptionGetAck.cs:14-19; csv:809 (815=DISCONNECT_FROM_SERVER_ACK); no S->C capture", EvidenceClass.NameMatched, BodyStatus.Unknown, CollisionStatus.None),
			// SELECT_START_CHARACTER_ACK: both branches of the handler above emit this (OK writes result 0, the
			// failure writes 64). No S->C capture exists and none could: the request was untranslated, so the
			// handler never ran. Wire 1544's CSV body spec is b4, which is the 4-byte int the serializers write
			// after the 2-byte opcode; neither the client's reading of result 0 nor the b4 field layout is proven.
			Tx(1544, 1071, "eServer_SELECT_START_CHARACTER_ACK", "csv:1534 (b4); AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:515 (raw 1544 logical 1071); AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:76; AgentServer/AgentServer.Packet.Send/FirstLoginMakeStartCharacterOK.cs:9-11; AgentServer/AgentServer.Packet.Send/FirstLoginMakeStartCharacterFa.cs:9-11; AgentServer/AgentServer/eServerResult.cs:68-69; no S->C capture", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),

			// GuildMatch searching-party start: client function 0x14068E910 sends raw 1459 with an Int16 mode;
			// the R187237 resolver maps it to logical 1216 before the existing ClientConnection switch.
			// That legacy switch dispatches logical 1216 to Handle_PickGuildForMatch (not Handle_LookingForGuildMatch).
			Rx(1459, 1216, "eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ", "reports/Task52/Task52_R187237_GuildMatch_RegistMatch_to_SearchingParty_Start_Chain.md; client disassembly 0x14068E910 (Int16 mode); AgentServer/AgentServer.Network.Connection/ClientConnection.cs logical 1216 switch; AgentServer/AgentServer.Packet/GuildMatchHandle.cs Handle_PickGuildForMatch", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
			// The RoomServer LookingForGuildMatch emitter writes logical 620 + Int16 mode + byte 1;
			// client callback 0x141523420 and callback slot 12 establish the expected mode/bool ACK contract.
			Tx(1150, 620, "eServer_GUILDMATCH_SEARCHING_PARTY_START_ACK", "reports/Task52/Task52_R187237_GuildMatch_RegistMatch_to_SearchingParty_Start_Chain.md; RoomServer/RoomServer.Packet.Send/LookingForGuildMatch.cs; client disassembly 0x141523420 and callback slot 12", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.None),
		}.AsReadOnly();
	}
}
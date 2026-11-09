using System.Collections.Generic;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12-A.1 (Increment 4) — evidence-backed login/lobby protocol register expressed
	/// as inert descriptors. Every entry carries an EvidenceRef (source path:line / capture),
	/// an independently-assessed evidence class, body status and collision status. ALL
	/// ActivationPermission flags are false: this data is NOT wired into the runtime resolver
	/// and produces zero active pairs. It exists so the admission catalog can be verified
	/// offline against real evidence. Classifications are not promoted: a name-only pair stays
	/// NameMatched; the cross-name GAME_OPTION_GET route is SourceVerified (functional), not a
	/// name match; UDP_STATISTICS is Conflict (no case 2306; functional logout sits at 2045).
	/// See reports/Task12/Task12_Increment4_Report.md for the full register table.
	/// </summary>
	public static class LoginPathRegister
	{
		public const string Process = "AgentServer";
		public const string OuterNamespace = "OuterGameProtocol";

		private static ProtocolMappingDescriptor Rx(ushort raw, ushort logical, string name, string evidenceRef, EvidenceClass evidence, BodyStatus body, CollisionStatus collision)
		{
			return new ProtocolMappingDescriptor(Process, OuterNamespace, ProtocolDirection.Rx, raw, logical, name, evidenceRef, evidence, body, collision, activationPermission: false);
		}

		private static ProtocolMappingDescriptor Tx(ushort raw, ushort logical, string name, string evidenceRef, EvidenceClass evidence, BodyStatus body, CollisionStatus collision)
		{
			return new ProtocolMappingDescriptor(Process, OuterNamespace, ProtocolDirection.Tx, raw, logical, name, evidenceRef, evidence, body, collision, activationPermission: false);
		}

		public static readonly IReadOnlyList<ProtocolMappingDescriptor> All = new List<ProtocolMappingDescriptor>
		{
			// --- Pre-login / login family 1-18: identity (raw == logical), no translation needed ---
			Rx(1, 1, "eServer_LOGIN_REQ", "csv:3; Opcodes.cs(login family); capture opcodes_seen.tsv:8 C->S len80", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Tx(2, 2, "eServer_LOGIN_OK_ACK", "csv:4; capture 13/13 records S->C len263 (opcodes_seen.tsv:10); emitter Send/LoginUserInfo.cs:20 target=263; sent Holders/LoginTrafficManager.cs:141", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),
			Rx(3, 3, "eServer_LOGIN_FAILED_ACK", "csv:5; Opcodes.cs:17; no capture this session", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(4, 4, "eServer_LOGIN_FAILED_MISS_MATCH_PROTOCOL_VERSION_ACK", "csv:6; manifest identity; no capture", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(5, 5, "eServer_ADD_HACKING_TOOL_HASH_ACK", "csv:7; Opcodes.cs:19; no capture", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(6, 6, "eServer_GET_PCROOMITEM_INFO", "csv:8; Opcodes.cs:20; no capture", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(7, 7, "eServer_GET_PCROOMUSER_LUCKY_BONUS", "csv:9; Opcodes.cs:21; no capture", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(8, 8, "eServer_NOTIFY_MY_UDP_REQ", "csv:10; capture opcodes_seen.tsv:21 C->S len51", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Tx(9, 9, "eServer_NOTIFY_MY_UDP_ACK", "csv:11; capture 13/13 records S->C len2 (opcodes_seen.tsv:22); emitter Send/Login_NOTIFY_MY_UDP.cs:10 (opcode-only body); sent Packet/LoginHandle.cs:366", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),
			Rx(10, 10, "eServer_I_AM_COMPLETE_FULL_CONNECTION", "csv:12; capture opcodes_seen.tsv:23 C->S len3", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Rx(11, 11, "eServer_DUMMY_11", "csv:13; Opcodes.cs:25; no capture", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(12, 12, "eServer_CLIENT_HASH_CHECK_REQ", "csv:14; no capture this session", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			Rx(13, 13, "eServer_CLIENT_HASH_CHECK_ACK", "csv:15; no capture this session", EvidenceClass.NameMatched, BodyStatus.Partial, CollisionStatus.None),
			// Wire 14 is left as declared Rx even though all 13 of its capture records are S->C
			// (opcodes_seen.tsv:2, len4): no emitter, dispatch case or serializer for 14 exists in this
			// tree, so its packet identity and the correct direction helper are both unresolved, and
			// flipping the helper alone would replace one unproven claim with another
			// (reports/Task12/Task12_Increment9A_Report.md section 2.5).
			Rx(14, 14, "eServer_USER_CONNECTION_POSSIBLE", "csv:16; capture opcodes_seen.tsv:2 S->C len4", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Rx(15, 15, "eServer_LOGIN_AUTH_REQ", "csv:17; capture opcodes_seen.tsv:3 C->S len66", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Tx(16, 16, "eServer_LOGIN_AUTH_ACK", "csv:18; capture 13/13 records S->C len29|35 (opcodes_seen.tsv:4); live emitter Send/LOGIN_AUTH_ACK_THAI.cs:12 (27+L); sent Packet/LoginHandle.cs:135; LoginCheck.cs:10 exists but is never constructed", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),
			Rx(17, 17, "eServer_ECC_SESSIONKEY_EXCHANGE_REQ", "csv:19; capture opcodes_seen.tsv:6 C->S len257", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
			Tx(18, 18, "eServer_ECC_SESSIONKEY_EXCHANGE_ACK", "csv:20; capture 13/13 records S->C len259 (opcodes_seen.tsv:7); emitter Send/LoginGenKey.cs:10 (2+256+1); sent Packet/LoginHandle.cs:294", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),

			// --- Lobby RX reshuffles ---
			// GET_AVATAR_REQ: capture hex 08-07=1800; route case 1203 -> ItemHandle; body 1 defensive bool.
			Rx(1800, 1203, "eServer_GET_AVATAR_REQ", "protocol_dump.tsv:27 (08-07-01-40 len4); csv:1789; Opcodes.cs:71; ClientConnection.cs:568-569; ItemHandle.cs:23", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None),
			// GAME_OPTION_GET_REQ: cross-name functional route (CSV name != enum name). case 653 -> Handle_GetGameOption (no reader). len3 no payload.
			Rx(858, 653, "eServer_GAME_OPTION_GET_REQ=>eServer_GetGameOption", "protocol_dump.tsv:28 (5A-03-80 len3); csv:852; Opcodes.cs:661; ClientConnection.cs:501-502; LobbyHandle.cs:168", EvidenceClass.SourceVerified, BodyStatus.BodyVerified, CollisionStatus.WireCrossing),
			// LIVE_MSG: capture C->S 1761 len3; case 1129 only updates LastPingTime (no body read). logical 1129 == wire CHALLENGE_MAP_END_REQ (TX-relevant crossing).
			Rx(1761, 1129, "eServer_LIVE_MSG", "opcodes_seen.tsv:5 C->S len3; csv:1750; Opcodes.cs:80; ClientConnection.cs:651-655; csv:1120 (1129=CHALLENGE_MAP_END_REQ)", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.WireCrossing),
			// GET_SERVER_TIME_REQ: capture C->S 217 len3; case 716 -> HandlePingTime. logical 716 == wire ITEM_ONOFF_ACK.
			Rx(217, 716, "eServer_GET_SERVER_TIME_REQ", "opcodes_seen.tsv:30 C->S len3; csv:216; Opcodes.cs:53; ClientConnection.cs:648-649; csv:711 (716=ITEM_ONOFF_ACK)", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.WireCrossing),
			// GAME_OPTION_SET_REQ: capture C->S 1004 len734; case 429 exists but handler never invoked; 734-byte body UNKNOWN.
			Rx(1004, 429, "eServer_GAME_OPTION_SET_REQ", "opcodes_seen.tsv:27 C->S len734; csv:996; Opcodes.cs:662; ClientConnection.cs:504; csv:424 (429=ANUBIS_START_GAME_ACK)", EvidenceClass.CaptureConfirmed, BodyStatus.Unknown, CollisionStatus.WireCrossing),
			// LOG_OUT_REQ: client's own logout. capture C->S 780 len3; case 1764 -> PackedLogout. logical 1764 == wire KICK_PLAYER_ACK_FAILED.
			Rx(780, 1764, "eServer_LOG_OUT_REQ", "opcodes_seen.tsv:29 C->S len3; csv:774; Opcodes.cs:303; ClientConnection.cs:1824-1826; csv:1753 (1764=KICK_PLAYER_ACK_FAILED)", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.WireCrossing),
			// UDP_STATISTICS_NOTIFY: identity by name (2306) but NO case 2306; functional UDP-statistics logout sits at case 2045 (RX_1912). No evidence links raw 2306 -> 2045. CONFLICT.
			Rx(2306, 2306, "eServer_UDP_STATISTICS_NOTIFY", "opcodes_seen.tsv:28 C->S len51; csv:2259; Opcodes.cs:618 (no dispatch case); ClientConnection.cs:1828-1833 (RX_1912=2045); Opcodes.cs:678", EvidenceClass.Conflict, BodyStatus.Unknown, CollisionStatus.None),

			// --- TX ACKs (egress logical -> wire) ---
			// GET_AVATAR_ACK: emitter writes logical 1555; target wire 71. No emission capture; body UNKNOWN.
			// Collision: wire 71 is also logical Divination_CHECK_FREE_ASK (71->914) => chain risk if co-activated.
			Tx(71, 1555, "eServer_GET_AVATAR_ACK", "csv:70; Opcodes.cs:72; GET_AVATAR_ACK.cs:15; GET_AVATAR_FAIL_ACK.cs:10; no S->C capture", EvidenceClass.NameMatched, BodyStatus.Unknown, CollisionStatus.ChainRisk),
			// Divination_CHECK_FREE_ASK: emitter writes logical 71; its R187237 wire is 914. Shares wire 71 with GET_AVATAR_ACK target.
			Tx(914, 71, "eServer_Divination_CHECK_FREE_ASK", "Opcodes.cs:239; CheckDivinationFree_ACK.cs:10; R187237OpcodeTable.cs:327 (raw914 logical71)", EvidenceClass.SourceVerified, BodyStatus.Unknown, CollisionStatus.ChainRisk),
			// GAME_OPTION_GET_ACK: emitter writes logical 815; target wire 377. Body UNKNOWN (2 flags vs CSV 12 b1). wire 815 == DISCONNECT_FROM_SERVER_ACK (structural).
			Tx(377, 815, "eServer_GAME_OPTION_GET_ACK", "csv:373; Opcodes.cs:737; GameOptionGetAck.cs:14-19; csv:809 (815=DISCONNECT_FROM_SERVER_ACK); no S->C capture", EvidenceClass.NameMatched, BodyStatus.Unknown, CollisionStatus.None),
		}.AsReadOnly();
	}
}
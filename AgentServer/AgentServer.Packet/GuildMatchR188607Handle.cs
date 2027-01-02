using System;
using System.Collections.Generic;
using AgentServer.Network;
using AgentServer.Network.Connections;
using AgentServer.Structuring;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// R188607-only raw-wire adapter for GuildMatch requests. Profile-neutral rank/database and
	/// shared request operations remain in the GuildMatch shared core.
	/// </summary>
	public static class GuildMatchR188607Handle
	{
		public static bool TryHandle(ClientConnection client, byte[] packet, byte last, int bodyBytes)
		{
			if (!string.Equals((client != null && client.Profile != null ? client.Profile.ProfileId : null), "R188607", StringComparison.OrdinalIgnoreCase)
				|| packet == null || bodyBytes < 8 || ReadUInt64LE(packet, 2) != 6UL)
			{
				return false;
			}

			// Client tag-6 format: raw opcode (2 bytes), QWORD tag (8 bytes), then DWORD command.
			// The command therefore starts at packet offset 10; offsets 8-9 are still part of tag=6.
			if (bodyBytes < 12)
			{
				return false;
			}

			int subCommand = ReadInt32LE(packet, 10);
			if (subCommand == 0 && bodyBytes == 12)
			{
				Log.Information("R188607 GuildMatch occupation rank my-guild request user={0} guild={1} headerTag=6 subCommand=0 rankKind=10", GetUserNum(client), GetGuildNum(client));
				GuildMatchHandle.Handle_OccupationRankMyGuild(client, last);
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "R188607_OCCUPATION_RANK_MY_GUILD", 561, bodyBytes, "headerTag=6;subCommand=0;rankKind=10;ackLogical=1668;ackRaw=280");
				return true;
			}

			if (subCommand == 1 && bodyBytes == 20)
			{
				int startRank = ReadInt32LE(packet, 14);
				int count = ReadInt32LE(packet, 18);
				if (startRank >= 1 && count >= 1 && count <= 10 && startRank <= int.MaxValue - count + 1)
				{
					Log.Information("R188607 GuildMatch occupation rank range request user={0} guild={1} start={2} count={3}", GetUserNum(client), GetGuildNum(client), startRank, count);
					GuildMatchHandle.Handle_OccupationRankRange(client, startRank, count, last);
					GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "R188607_OCCUPATION_RANK_RANGE", 561, bodyBytes, "headerTag=6;subCommand=1;rankKind=10;start=" + startRank + ";count=" + count + ";ackLogical=1002;ackRaw=1781");
				}
				else
				{
					Log.Warning("R188607 GuildMatch occupation rank range rejected user={0} guild={1} start={2} count={3}", GetUserNum(client), GetGuildNum(client), startRank, count);
					GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "R188607_OCCUPATION_RANK_RANGE_REJECTED", 561, bodyBytes, "reason=invalid_range;start=" + startRank + ";count=" + count);
				}
				return true;
			}

			if (subCommand == 2 && bodyBytes >= 18)
			{
				int searchNameBytes = packet[14] | (packet[15] << 8);
				if (searchNameBytes <= 256 && bodyBytes == 18 + searchNameBytes)
				{
					int searchCount = ReadInt32LE(packet, 16 + searchNameBytes);
					if (searchCount == 10)
					{
						// No GuildMatch search DB contract exists; do not fabricate a rank ACK.
						Log.Warning("R188607 GuildMatch occupation-rank search withheld user={0} guild={1} searchNameBytes={2} count={3} reason=no_guildmatch_search_db", GetUserNum(client), GetGuildNum(client), searchNameBytes, searchCount);
						GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "R188607_OCCUPATION_RANK_SEARCH_WITHHELD", 561, bodyBytes, "headerTag=6;subCommand=2;searchNameBytes=" + searchNameBytes + ";count=10;dispatch=withheld_no_guildmatch_search_db");
					}
					else
					{
						Log.Warning("R188607 GuildMatch occupation-rank search rejected user={0} count={1}", GetUserNum(client), searchCount);
					}
				}
				else
				{
					Log.Warning("R188607 GuildMatch occupation-rank search rejected user={0} bodyBytes={1} searchNameBytes={2}", GetUserNum(client), bodyBytes, searchNameBytes);
				}
				return true;
			}

			return false;
		}

		private static int GetUserNum(ClientConnection client)
				{
					return client != null && client.CurrentAccount != null ? client.CurrentAccount.UserNum : 0;
				}
		
				private static int GetGuildNum(ClientConnection client)
				{
					return client != null && client.CurrentAccount != null ? client.CurrentAccount.GuildNum : 0;
				}
		
				private static ushort ReadUInt16LE(byte[] packet, int offset)
				{
					return (ushort)(packet[offset] | (packet[offset + 1] << 8));
				}
				
				private static int ReadInt32LE(byte[] packet, int offset)
				{
					uint value = (uint)packet[offset]
						| ((uint)packet[offset + 1] << 8)
						| ((uint)packet[offset + 2] << 16)
						| ((uint)packet[offset + 3] << 24);
					return unchecked((int)value);
				}
		
				private static ulong ReadUInt64LE(byte[] packet, int offset)
				{
					ulong value = 0;
					for (int i = 0; i < 8; i++)
					{
						value |= (ulong)packet[offset + i] << (8 * i);
					}
					return value;
				}
		
				private static int GetBodyLength(byte[] packet)
				{
					// A valid decrypted outer frame has a 2-byte opcode and a trailing sequence byte.
					// Return -1 for a truncated frame so it cannot be mistaken for a valid empty body.
					return packet == null || packet.Length < 3 ? -1 : packet.Length - 3;
				}
		
				
		public static void Handle_GetGuildInfoRequest(ClientConnection client, byte[] packet, byte last)
		{
			if (!IsR188607(client)) return;
			GuildMatchR187237Handle.Handle_GetGuildInfoRequestCore(client, packet, last, 1378, 1447, "R188607");
		}

		public static void Handle_MyPartyInfoRequest(ClientConnection client, byte[] packet, byte last)
		{
			if (!IsR188607(client)) return;
			GuildMatchR187237Handle.Handle_MyPartyInfoRequestCore(client, packet, last, 191);
		}

		public static void HandleProtocol(ClientConnection client, byte[] packet, byte last)
		{
			if (!IsR188607(client)) return;
			int bodyBytes = GetBodyLength(packet);

			// R188607 Client showDialog emits raw1378 GetGuildInfo first, then raw561 + LE64(4).
			// Cache this lobby selector and replay only the matching deferred request sequences.
			if (bodyBytes == 8 && packet != null && ReadUInt64LE(packet, 2) == 4UL)
			{
				Account account = client.CurrentAccount;
				if (account == null)
				{
					Log.Warning("R188607 GuildMatch mode selector ignored: account missing");
					GuildMatchProtocolTrace.Event(client.ConnectionId, "R188607_GUILDMATCH_MODE_REJECTED", 561, bodyBytes, "reason=account_missing;protocolValue=4");
					return;
				}

				int previousMode;
				int protocolRevision;
				List<byte> pendingSequences = new List<byte>();
				lock (account.GuildMatchWaitingRoomLock)
				{
					// Mode publication and pending-queue drain are atomic with the core's
					// mode recheck/enqueue, so no request can be stranded behind the drain.
					previousMode = account.GuildMatchType;
					account.GuildMatchType = 4;
					protocolRevision = ++account.GuildMatchProtocolRevision;
					while (account.PendingGuildMatchGetGuildInfoSequences.Count > 0)
					{
						pendingSequences.Add(account.PendingGuildMatchGetGuildInfoSequences.Dequeue());
					}
				}
				Log.Information("R188607 GuildMatch mode cached user={0} guild={1} previousMode={2} mode=4 protocolRevision={3}", account.UserNum, account.GuildNum, previousMode, protocolRevision);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "R188607_GUILDMATCH_MODE_CACHED", 561, bodyBytes, "protocolValue=4;previousMode=" + previousMode + ";protocolRevision=" + protocolRevision);
				foreach (byte pendingLast in pendingSequences)
				{
					Log.Information("R188607 GuildMatch replay deferred GetGuildInfo user={0} guild={1} requestSequence={2} mode=4", account.UserNum, account.GuildNum, pendingLast);
					GuildMatchR187237Handle.Handle_GetGuildInfoRequestCore(client, new byte[3], pendingLast, 1378, 1447, "R188607");
				}
				return;
			}

			// These other Client writer shapes begin with WORD(2), but their consumers and
			// response contracts are unresolved. Recognize their bounded shapes for diagnostics;
			// never reinterpret them as the LE64 mode selector or fabricate an ACK.
			if (bodyBytes == 10 && packet != null && ReadUInt16LE(packet, 2) == 2 && ReadUInt64LE(packet, 4) == 2UL)
			{
				Log.Warning("R188607 GuildMatch WORD2/QWORD2 Party Channel request withheld user={0} guild={1} bodyBytes={2} reason=consumer_contract_unresolved", GetUserNum(client), GetGuildNum(client), bodyBytes);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "R188607_GUILDMATCH_WORD2_QWORD2_WITHHELD", 561, bodyBytes, "wordTag=2;qwordValue=2;dispatch=withheld_unresolved_consumer");
				return;
			}
			if (bodyBytes == 11 && packet != null && ReadUInt16LE(packet, 2) == 2)
			{
				Log.Warning("R188607 GuildMatch WORD2/9-byte-tail request withheld user={0} guild={1} bodyBytes={2} reason=consumer_contract_unresolved", GetUserNum(client), GetGuildNum(client), bodyBytes);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "R188607_GUILDMATCH_WORD2_TAIL9_WITHHELD", 561, bodyBytes, "wordTag=2;tailBytes=9;dispatch=withheld_unresolved_consumer");
				return;
			}

			if (TryHandle(client, packet, last, bodyBytes)) return;
			Log.Warning("R188607 GuildMatch protocol packet not recognized user={0} guild={1} bodyBytes={2}; legacy profile parser bypassed", GetUserNum(client), GetGuildNum(client), bodyBytes);
			GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null,
				"R188607_GUILDMATCH_PROTOCOL_UNHANDLED", 561, bodyBytes, "reason=profile_parser_no_match;legacy_fallback=blocked");
		}

		private static bool IsR188607(ClientConnection client)
		{
			return client != null && client.Profile != null && string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase);
		}

	}
}

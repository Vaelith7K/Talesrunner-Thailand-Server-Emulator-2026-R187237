using System;
using System.Globalization;
using System.IO;
using System.Text;
using AgentServer;

namespace AgentServer.Network
{
	/// <summary>
	/// Narrow, diagnostic-only trace for the R187237 standalone GuildMatch outer packets.
	/// RX is called after ClientConnection decrypts the frame; TX is called before encryption.
	/// The trace intentionally records no account name, user id, guild id, IP address, or keys.
	/// </summary>
	public static class GuildMatchProtocolTrace
	{
		private const string DirectoryPath = "Logs\\Agent";
		private const string FilePath = "Logs\\Agent\\guildmatch_r187237_trace.tsv";
		private const string Header = "timestamp_utc\tdir\tconnection_id\traw_opcode\tlogical_opcode\tframe_len\tbody_len\tsequence_byte\tframe_hex\tbody_hex\ttruncated";
		private const int MaxFrameBytes = 4096;
		private static readonly object Gate = new object();

		public static void Rx(ushort rawOpcode, ushort logicalOpcode, byte[] decryptedFrame, string connectionId)
		{
			if (rawOpcode == 1642 || rawOpcode == 1306)
			{
				Write("C->S", rawOpcode, logicalOpcode, decryptedFrame, connectionId);
			}
		}

		public static void Tx(ushort logicalOpcode, ushort rawOpcode, byte[] plaintextFrame, string connectionId)
		{
			if (rawOpcode == 646 || rawOpcode == 1518)
			{
				Write("S->C", rawOpcode, logicalOpcode, plaintextFrame, connectionId);
			}
		}

		private static void Write(string direction, ushort rawOpcode, ushort logicalOpcode, byte[] frame, string connectionId)
		{
			if (!Conf.ProtocolDebug || frame == null || frame.Length < 3 || CaptureRedactionPolicy.IsSensitive(rawOpcode, logicalOpcode))
			{
				return;
			}

			// The explicit GuildMatch wire allowlist is non-auth protocol; still fail closed if either numeric basis collides with a sensitive legacy opcode.
			// Frame layout at this call site: 2-byte little-endian opcode, payload, trailing sequence byte.
			int bodyLength = frame.Length - 3;
			byte sequence = frame[frame.Length - 1];
			int capturedLength = Math.Min(frame.Length, MaxFrameBytes);
			string frameHex = BitConverter.ToString(frame, 0, capturedLength);
			string bodyHex = bodyLength == 0 ? "" : BitConverter.ToString(frame, 2, Math.Min(bodyLength, Math.Max(0, capturedLength - 3)));
			bool truncated = frame.Length > MaxFrameBytes;
			string row = string.Join("\t", new string[]
			{
				DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture),
				direction,
				string.IsNullOrEmpty(connectionId) ? "unknown" : connectionId,
				rawOpcode.ToString(CultureInfo.InvariantCulture),
				logicalOpcode.ToString(CultureInfo.InvariantCulture),
				frame.Length.ToString(CultureInfo.InvariantCulture),
				bodyLength.ToString(CultureInfo.InvariantCulture),
				sequence.ToString(CultureInfo.InvariantCulture),
				frameHex,
				bodyHex,
				truncated ? "yes" : "no"
			});

			try
			{
				lock (Gate)
				{
					Directory.CreateDirectory(DirectoryPath);
					if (!File.Exists(FilePath))
					{
						File.WriteAllText(FilePath, Header + Environment.NewLine, Encoding.UTF8);
					}
					File.AppendAllText(FilePath, row + Environment.NewLine, Encoding.UTF8);
				}
			}
			catch
			{
				// Diagnostics must never affect packet dispatch or disconnect the client.
			}
		}
	}
}

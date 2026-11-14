// Task 12 Increment 9I — capture provenance and correlation columns: acceptance suite.
//
// Compiles and runs the REAL shipped instrument (ProtocolDump), the REAL RX/TX resolvers and the
// REAL Conf defaults, in a temp working directory, and asserts on the files the instrument writes.
// No client, no server, no login, no real capture. Since Task 13 Increment 24 the shipped tree this
// suite compiles is ARMED — both gates true and the approval lists carrying the owner's six
// authorized pairs — and this suite opens nothing of its own: it judges the capture layer under the
// armed defaults, next to the resolvers it builds inside this process from hard-coded pairs.
//
// Sections:
//   A timestamp_utc        (spec 4, 9A)
//   B connection_id        (spec 5, 9A)
//   C mapping_applied      (spec 6, 9B + the Increment 24 authorized per-opcode answer)
//   D schema v4 + rollover of v1/v2/v3 (spec 7, 9A; 9J widened it to v4)
//   E unchanged contracts  (spec 7 caps/rotation, 9D regression)
//   F activation boundary + scope guards (spec 11)
//
// Usage: bash tools/run_increment9i_acceptance.sh   (from the project root)
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using AgentServer;
using AgentServer.Network;
using AgentServer.Structuring.Opcode;

namespace TrthTools
{
	public static class CaptureProvenanceAcceptance
	{
		private static int _passed;
		private static int _failed;
		private static string _repoRoot = "";

		// protocol_dump.tsv v3: the v2 columns keep their positions and two are appended.
		// v4 (Increment 9J) appends one more, redacted, and changes no position before it.
		private const int C_TIME = 0;
		private const int C_DIR = 1;
		private const int C_RAW = 3;
		private const int C_LOGICAL = 6;
		private const int C_MAP = 9;
		private const int C_PKT_LEN = 11;
		private const int C_CAP_LEN = 12;
		private const int C_TRUNC = 13;
		private const int C_HEX = 17;
		private const int C_TS_UTC = 18;
		private const int C_CONN = 19;
		private const int C_REDACTED = 20;

		private const int S_TS_UTC = 11;
		private const int S_CONN = 12;
		private const int S_RAW = 2;
		private const int S_LOGICAL = 5;
		private const int S_REDACTED = 13;

		private const string V4_DUMP_HEADER = "time\tdir\tphase\traw_opcode\traw_name\traw_name_evidence\tlogical_opcode\tlogical_name\tlogical_name_evidence\tmapping_applied\tscope\tpkt_len\tcap_len\ttruncated\tflag\tip\tinner_raw_unresolved\thex\ttimestamp_utc\tconnection_id\tredacted";
		private const string V3_DUMP_HEADER = "time\tdir\tphase\traw_opcode\traw_name\traw_name_evidence\tlogical_opcode\tlogical_name\tlogical_name_evidence\tmapping_applied\tscope\tpkt_len\tcap_len\ttruncated\tflag\tip\tinner_raw_unresolved\thex\ttimestamp_utc\tconnection_id";
		private const string V2_DUMP_HEADER = "time\tdir\tphase\traw_opcode\traw_name\traw_name_evidence\tlogical_opcode\tlogical_name\tlogical_name_evidence\tmapping_applied\tscope\tpkt_len\tcap_len\ttruncated\tflag\tip\tinner_raw_unresolved\thex";
		private const string V1_DUMP_HEADER = "time\tdir\tphase\twire\tserver\tname\tlen\tip\tflag\tinner\thex";
		private const string V4_SEEN_HEADER = "first\tdir\traw_opcode\traw_name\traw_name_evidence\tlogical_opcode\tlogical_name\tlogical_name_evidence\tmapping_applied\tpkt_len\tflag\ttimestamp_utc\tconnection_id\tredacted";
		private const string V3_SEEN_HEADER = "first\tdir\traw_opcode\traw_name\traw_name_evidence\tlogical_opcode\tlogical_name\tlogical_name_evidence\tmapping_applied\tpkt_len\tflag\ttimestamp_utc\tconnection_id";
		private const string V2_SEEN_HEADER = "first\tdir\traw_opcode\traw_name\traw_name_evidence\tlogical_opcode\tlogical_name\tlogical_name_evidence\tmapping_applied\tpkt_len\tflag";
		private const string V1_SEEN_HEADER = "first\tdir\twire\tserver\tname\tinner\tlen\tflag";

		private const string TestIp = "127.0.0.9";
		private const string UtcStampPattern = @"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$";
		private const string ConnectionIdPattern = @"^[0-9a-f]{8}-\d{6}$";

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

		private static string DumpPath()
		{
			return Path.GetFullPath("Logs\\Agent\\protocol_dump.tsv");
		}

		private static string SeenPath()
		{
			return Path.GetFullPath("Logs\\Agent\\opcodes_seen.tsv");
		}

		private static string InterceptPath()
		{
			return Path.GetFullPath("Logs\\Agent\\intercept.txt");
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
			string[] r = Rows(DumpPath());
			return r.Length < 2 ? null : r[r.Length - 1].Split('\t');
		}

		private static string[] LastSeenCells()
		{
			string[] r = Rows(SeenPath());
			return r.Length < 2 ? null : r[r.Length - 1].Split('\t');
		}

		// A fresh working directory with an empty Logs\Agent, so every case observes a writer that
		// creates its own files instead of appending to another case's.
		private static void CaptureDir(string tag)
		{
			string root = Path.Combine(Path.GetTempPath(), "trth12i9_" + tag + "_" + Guid.NewGuid().ToString("N").Substring(0, 8));
			Directory.CreateDirectory(Path.Combine(root, "Logs", "Agent"));
			Directory.SetCurrentDirectory(root);
		}

		private static string Repo(string relative)
		{
			return Path.Combine(_repoRoot, relative.Replace('/', Path.DirectorySeparatorChar));
		}

		private static string Read(string relative)
		{
			return File.ReadAllText(Repo(relative), Encoding.UTF8);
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

		private static byte[] Copy(byte[] b)
		{
			byte[] c = new byte[b.Length];
			Buffer.BlockCopy(b, 0, c, 0, b.Length);
			return c;
		}

		private static string Fingerprint(byte[] b)
		{
			using (SHA1 sha = SHA1.Create())
			{
				return BitConverter.ToString(sha.ComputeHash(b)).Replace("-", "");
			}
		}

		private static DateTime ParseUtc(string stamp)
		{
			return DateTime.ParseExact(stamp, "yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture,
				DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal);
		}

		private static KeyValuePair<ushort, ushort> Pair(ushort key, ushort value)
		{
			return new KeyValuePair<ushort, ushort>(key, value);
		}

		// --------------------------------------------------------------------------------------
		// A. timestamp_utc (spec 4)
		// --------------------------------------------------------------------------------------
		private static void SectionTimestamp()
		{
			Console.WriteLine();
			Console.WriteLine("--- A. timestamp_utc: write-time UTC, same clock both directions ---");

			string formatted = ProtocolDump.TimestampUtc(new DateTime(2026, 11, 10, 5, 0, 1, 123, DateTimeKind.Utc));
			Check(formatted == "2026-11-10T05:00:01.123Z",
				"the formatter is ISO-8601 with milliseconds and an explicit Z, culture-invariant", formatted);
			Check(ProtocolDump.TimestampUtc(new DateTime(2026, 1, 2, 3, 4, 5, 6, DateTimeKind.Utc))
				== "2026-01-02T03:04:05.006Z", "month/day/hour/minute/second/millisecond are zero-padded");

			CaptureDir("ts");
			Conf.ProtocolDebug = true;
			string conn = ProtocolDump.NewConnectionId();
			DateTime before = DateTime.UtcNow.AddSeconds(-2);
			ProtocolDump.Rx(1004, 429, Body(16, 1), true, TestIp, conn, true);
			string[] rx = LastDumpCells();
			ProtocolDump.Tx(1555, 71, Body(16, 2), true, conn, true);
			string[] tx = LastDumpCells();
			Check(rx != null && tx != null, "one RX row and one TX row were written",
				"rx=" + (rx == null ? "none" : "ok") + " tx=" + (tx == null ? "none" : "ok"));
			Check(rx != null && Regex.IsMatch(rx[C_TS_UTC], UtcStampPattern),
				"the RX row carries a parsable timestamp_utc in the appended v3 column", rx == null ? "-" : rx[C_TS_UTC]);
			Check(tx != null && Regex.IsMatch(tx[C_TS_UTC], UtcStampPattern),
				"the TX row carries the same-shaped timestamp_utc (one clock for both directions)", tx == null ? "-" : tx[C_TS_UTC]);
			DateTime rxUtc = ParseUtc(rx[C_TS_UTC]);
			DateTime txUtc = ParseUtc(tx[C_TS_UTC]);
			Check(rxUtc >= before && rxUtc <= DateTime.UtcNow.AddSeconds(2)
				&& txUtc >= before && txUtc <= DateTime.UtcNow.AddSeconds(2),
				"the stamped instant is the write instant, in UTC (within the fixture's 2-second window)",
				"rx=" + rx[C_TS_UTC] + " tx=" + tx[C_TS_UTC]);
			Check(txUtc >= rxUtc, "successive rows never go backwards on the UTC clock",
				"delta_ms=" + (txUtc - rxUtc).TotalMilliseconds);
			Check(Math.Abs((txUtc - rxUtc).TotalSeconds) < 60,
				"RX and TX of the same exchange are stamped by the same clock, not by two calendars");
			Check(Regex.IsMatch(rx[C_TIME], @"^\d{2}:\d{2}:\d{2}\.\d{3}$") && Regex.IsMatch(tx[C_TIME], @"^\d{2}:\d{2}:\d{2}\.\d{3}$"),
				"the legacy local time column is still written and unchanged in shape", rx[C_TIME] + " / " + tx[C_TIME]);
			Check(rx[C_TS_UTC].Substring(11, 8) != rx[C_TIME].Substring(0, 8) || DateTime.Now.Hour == DateTime.UtcNow.Hour,
				"timestamp_utc is not the local clock relabelled: the two columns can differ and only one is UTC",
				"utc=" + rx[C_TS_UTC] + " local=" + rx[C_TIME]);

			// The stamp must not depend on intercept.txt. Structural proof: the writer takes it from
			// DateTime.UtcNow inside Write(), and Write() reads no file at all.
			string dump = Read("AgentServer/AgentServer.Network/ProtocolDump.cs");
			int writeStart = dump.IndexOf("private static void Write(", StringComparison.Ordinal);
			string writeBody = writeStart < 0 ? "" : dump.Substring(writeStart);
			writeBody = writeBody.Substring(0, writeBody.IndexOf("\n\t\tprivate ", StringComparison.Ordinal) < 0
				? writeBody.Length : writeBody.IndexOf("\n\t\tprivate ", StringComparison.Ordinal));
			Check(writeBody.Contains("TimestampUtc(DateTime.UtcNow)"),
				"Write() stamps the row from DateTime.UtcNow itself", "no read of any log file");
			Check(!writeBody.Contains("ReadAllText") && !writeBody.Contains("StreamReader") && !writeBody.Contains("File.Open"),
				"Write() opens no file for reading, so no timestamp can come from intercept.txt");
			Check(dump.Contains("File.AppendAllText(interceptPath") || writeBody.Contains("AddBounded(interceptPath"),
				"intercept.txt is still only appended to (the human log's role in dating did not grow)");
			Check(File.Exists(InterceptPath()), "the human log is still produced alongside the v4 rows");

			// A row is stamped even when the caller supplies no connection or decision: dating is not
			// conditional on the other provenance columns.
			CaptureDir("ts_min");
			ProtocolDump.Rx(2, 2, Body(4, 3), true, TestIp);
			string[] bare = LastDumpCells();
			Check(bare != null && Regex.IsMatch(bare[C_TS_UTC], UtcStampPattern),
				"a bare writer call still records timestamp_utc (dating never depends on intercept.txt)",
				bare == null ? "-" : bare[C_TS_UTC]);
		}

		// --------------------------------------------------------------------------------------
		// B. connection_id (spec 5)
		// --------------------------------------------------------------------------------------
		private static void SectionConnectionId()
		{
			Console.WriteLine();
			Console.WriteLine("--- B. connection_id: one per connection lifecycle, unique, impersonal ---");

			string first = ProtocolDump.NewConnectionId();
			Check(Regex.IsMatch(first, ConnectionIdPattern),
				"the id is <8 hex process tag>-<6 digit sequence>, so it carries no name, account or address", first);
			Check(!first.Contains(".") && !first.Contains(TestIp),
				"the id is not an IP address in disguise", first);

			// (1) stable for the lifetime: the same value on RX and TX rows of one connection.
			CaptureDir("conn_stable");
			Conf.ProtocolDebug = true;
			string conn = ProtocolDump.NewConnectionId();
			ProtocolDump.Rx(1004, 429, Body(8, 1), true, TestIp, conn, false);
			string[] rx = LastDumpCells();
			ProtocolDump.Tx(498, 498, Body(8, 2), true, conn, false);
			string[] tx = LastDumpCells();
			ProtocolDump.Unhandled(60000, 60000, Body(8, 3), TestIp, conn, false);
			string[] un = LastDumpCells();
			Check(rx != null && tx != null && un != null
				&& rx[C_CONN] == conn && tx[C_CONN] == conn && un[C_CONN] == conn,
				"(1) RX, TX and unhandled rows of one connection all carry the same id",
				"expected=" + conn + " rx=" + (rx == null ? "-" : rx[C_CONN]) + " tx=" + (tx == null ? "-" : tx[C_CONN])
					+ " un=" + (un == null ? "-" : un[C_CONN]));
			string[] seenRows = Rows(SeenPath()).Skip(1).ToArray();
			Check(seenRows.Length >= 2 && seenRows.All(l => l.Split('\t')[S_CONN] == conn),
				"opcodes_seen rows carry the same connection id as the dump rows", "rows=" + seenRows.Length);

			// (2) distinct between two live connections, and their packets are never merged.
			string a = ProtocolDump.NewConnectionId();
			string b = ProtocolDump.NewConnectionId();
			Check(a != b, "(2) two connections never share an id", a + " / " + b);
			CaptureDir("conn_distinct");
			ProtocolDump.Rx(1004, 429, Body(8, 4), true, TestIp, a, false);
			ProtocolDump.Rx(1004, 429, Body(8, 4), true, TestIp, b, false);
			string[] seen2 = Rows(SeenPath()).Skip(1).ToArray();
			Check(seen2.Length == 2 && seen2[0].Split('\t')[S_CONN] == a && seen2[1].Split('\t')[S_CONN] == b,
				"(2b) the same packet from a different connection is recorded, not deduplicated away",
				"seen=" + string.Join(" | ", seen2.Select(s => s.Split('\t')[S_CONN])));
			string[][] d2 = Rows(DumpPath()).Skip(1).Select(l => l.Split('\t')).ToArray();
			Check(d2.Length == 2 && d2[0][C_CONN] == a && d2[1][C_CONN] == b
				&& d2[0][C_RAW] == d2[1][C_RAW] && d2[0][C_TS_UTC].CompareTo(d2[1][C_TS_UTC]) <= 0,
				"(2c) both dump rows survive with their own ids and ordered stamps");

			// (3) uniqueness under concurrency: one generator, many threads, no duplicates.
			const int threads = 32;
			const int perThread = 200;
			string[] generated = new string[threads * perThread];
			ManualResetEvent go = new ManualResetEvent(false);
			Thread[] pool = Enumerable.Range(0, threads).Select(t => new Thread(() =>
			{
				go.WaitOne();
				for (int i = 0; i < perThread; i++)
				{
					generated[t * perThread + i] = ProtocolDump.NewConnectionId();
				}
			})).ToArray();
			foreach (Thread th in pool)
			{
				th.Start();
			}
			go.Set();
			foreach (Thread th in pool)
			{
				th.Join();
			}
			Check(generated.All(s => Regex.IsMatch(s, ConnectionIdPattern)), "(3) every generated id is well-formed");
			HashSet<string> distinct = new HashSet<string>(generated);
			Check(distinct.Count == generated.Length,
				"(3) thread-safe allocation: 6400 concurrent ids, all distinct",
				"distinct=" + distinct.Count + " of " + generated.Length);
			Check(distinct.All(s => s.Substring(0, 8) == first.Substring(0, 8)),
				"(3b) all ids in this process share one tag, so a reader can group rows per process",
				"tag=" + first.Substring(0, 8));

			// (4) a new connection after a close gets a new id: the sequence only ever advances, and
			// the instrument never recycles a value. (5) nothing about the account is embedded: the
			// generator takes no arguments at all, so it cannot be handed one.
			int seqBefore = int.Parse(generated[generated.Length - 1].Split('-')[1], CultureInfo.InvariantCulture);
			string after = ProtocolDump.NewConnectionId();
			Check(int.Parse(after.Split('-')[1], CultureInfo.InvariantCulture) > seqBefore,
				"(4) the sequence only advances, so a later connection gets a later id", after);
			string connSource = Read("AgentServer/AgentServer.Network/ProtocolDump.cs");
			Check(Regex.Matches(connSource, "NewConnectionId\\(\\s*\\)").Count >= 1
				&& !Regex.IsMatch(connSource, "NewConnectionId\\(\\s*[^)\\s]"),
				"(5) NewConnectionId() accepts no argument, so no account/user/ip value can be embedded");
			Check(connSource.Contains("Guid.NewGuid()") && connSource.Contains("Interlocked.Increment"),
				"(5b) the id comes from a process-random tag plus an atomic counter, not from connection data");

			// Lifecycle: one allocation per connection, made in the constructor.
			string cc = Read("AgentServer/AgentServer.Network.Connection/ClientConnection.cs");
			Check(Regex.Matches(cc, "ConnectionId\\s*=\\s*ProtocolDump\\.NewConnectionId\\(\\)").Count == 1,
				"ClientConnection allocates exactly one id per connection, in its constructor");
			Check(cc.Contains("public string ConnectionId { get; }"),
				"ConnectionId is a read-only property, so the value cannot drift during the lifecycle");
			int ctorAt = cc.IndexOf("public ClientConnection(IActorRef client, EndPoint remote)", StringComparison.Ordinal);
			int assignAt = cc.IndexOf("ConnectionId = ProtocolDump.NewConnectionId();", StringComparison.Ordinal);
			Check(ctorAt >= 0 && assignAt > ctorAt, "the allocation happens in the constructor, not per packet");
			Check(Regex.Matches(cc, "ProtocolDump\\.(Rx|Tx|Unhandled)\\([^)]*ConnectionId").Count == 3,
				"all three capture call sites pass the connection id (RX, TX, unhandled)");

			// A caller that supplies nothing records that fact instead of inventing an id.
			CaptureDir("conn_absent");
			ProtocolDump.Rx(3, 3, Body(4, 5), true, TestIp);
			string[] bare = LastDumpCells();
			Check(bare != null && bare[C_CONN] == "unknown",
				"no id supplied => the column states 'unknown'; the writer never fabricates a connection",
				bare == null ? "-" : bare[C_CONN]);
		}

		// --------------------------------------------------------------------------------------
		// C. mapping_applied comes from the resolver decision (spec 6)
		// --------------------------------------------------------------------------------------
		private static void SectionMappingDecision()
		{
			Console.WriteLine();
			Console.WriteLine("--- C. mapping_applied: the resolver's own answer, both directions ---");

			// The five spec rows, RX. These pairs are hard-coded fixtures inside this process and judge
			// the resolver's decision rule, which is the same rule in an armed and a dormant tree; the
			// block further down is what pins that rule to the owner's authorization specifically.
			OpcodeRxResolver off = new OpcodeRxResolver(false, new[] { Pair(1800, 1203), Pair(15, 15) });
			OpcodeRxResolver on = new OpcodeRxResolver(true, new[] { Pair(1800, 1203), Pair(15, 15) });
			bool applied;
			Check(on.Resolve(7, out applied) == 7 && !applied,
				"RX gate on, no entry for 7 => value unchanged AND mapping_applied=false", "applied=" + applied);
			Check(on.Resolve(1800, out applied) == 1203 && applied,
				"RX entry used and the wire changed => mapping_applied=true", "value=1203 applied=" + applied);
			Check(on.Resolve(15, out applied) == 15 && applied,
				"RX explicit IDENTITY entry used => mapping_applied=true while the number stays 15",
				"value=15 applied=" + applied);
			Check(off.Resolve(1800, out applied) == 1800 && !applied,
				"RX gate off => mapping_applied=false even for an approved pair", "value=1800 applied=" + applied);
			Check(off.Resolve(15, out applied) == 15 && !applied,
				"RX gate off => an identity entry is not 'used' either", "applied=" + applied);

			OpcodeTxResolver txOff = new OpcodeTxResolver(false, new[] { Pair(1555, 71), Pair(815, 815) });
			OpcodeTxResolver txOn = new OpcodeTxResolver(true, new[] { Pair(1555, 71), Pair(815, 815) });
			Check(txOn.Resolve(498, out applied) == 498 && !applied,
				"TX gate on, no entry for 498 => mapping_applied=false");
			Check(txOn.Resolve(1555, out applied) == 71 && applied,
				"TX entry used and the wire changed => mapping_applied=true", "value=71 applied=" + applied);
			Check(txOn.Resolve(815, out applied) == 815 && applied,
				"TX explicit IDENTITY entry used => mapping_applied=true at an unchanged number",
				"value=815 applied=" + applied);
			Check(txOff.Resolve(1555, out applied) == 1555 && !applied,
				"TX gate off => mapping_applied=false even for an approved pair");

			// RX/TX consistency: the same rule over the same pair table must give the same answer on
			// both bases. A key hit is true (an identity pair included), a miss is false.
			var probeKeys = new ushort[] { 1800, 15, 7, 1555, 815, 498, 0, 65535 };
			var table = new[] { Pair(1800, 1203), Pair(15, 15), Pair(1555, 71), Pair(815, 815) };
			bool consistent = true;
			string detail = "";
			foreach (ushort p in probeKeys)
			{
				bool r;
				bool t;
				ushort rv = new OpcodeRxResolver(true, table).Resolve(p, out r);
				ushort tv = new OpcodeTxResolver(true, table).Resolve(p, out t);
				bool expectApplied = p == 1800 || p == 15 || p == 1555 || p == 815;
				if (r != t || rv != tv || r != expectApplied)
				{
					consistent = false;
					detail = "probe=" + p + " rx=" + rv + "/" + r + " tx=" + tv + "/" + t + " expected_applied=" + expectApplied;
					break;
				}
			}
			Check(consistent,
				"RX and TX apply the same principle to the same pair table: key hit => true (identity pair included), miss => false",
				detail);

			// The decision overload must not change a single resolved value.
			var configs = new List<KeyValuePair<ushort, ushort>[]>
			{
				new KeyValuePair<ushort, ushort>[0],
				new[] { Pair(1800, 1203) },
				new[] { Pair(1800, 1203), Pair(15, 15) },
				new[] { Pair(1555, 71), Pair(815, 815), Pair(16, 16) },
			};
			bool identical = true;
			foreach (var cfg in configs)
			{
				foreach (bool enabled in new[] { false, true })
				{
					OpcodeRxResolver rx = new OpcodeRxResolver(enabled, cfg);
					OpcodeTxResolver tx = new OpcodeTxResolver(enabled, cfg);
					foreach (ushort p in new ushort[] { 0, 2, 15, 16, 498, 815, 1555, 1800, 65535 })
					{
						bool ignored;
						if (rx.Resolve(p) != rx.Resolve(p, out ignored) || tx.Resolve(p) != tx.Resolve(p, out ignored))
						{
							identical = false;
						}
					}
					if (rx.Count != cfg.Count(kv => kv.Key != kv.Value) || tx.Count != cfg.Count(kv => kv.Key != kv.Value))
					{
						identical = false;
					}
				}
			}
			Check(identical,
				"Resolve(x) and Resolve(x, out applied) return the same opcode everywhere, and Count still counts non-identity entries only");

			// Guards the mapping policy depends on: unchanged.
			bool chainThrew = false;
			try
			{
				new OpcodeTxResolver(true, new[] { Pair(1555, 71), Pair(71, 914) });
			}
			catch (ArgumentException)
			{
				chainThrew = true;
			}
			Check(chainThrew, "the DG-03 TX chain guard still refuses {1555->71, 71->914}");
			bool rxChainThrew = false;
			try
			{
				new OpcodeRxResolver(true, new[] { Pair(1800, 1203), Pair(1203, 819) });
			}
			catch (ArgumentException)
			{
				rxChainThrew = true;
			}
			Check(rxChainThrew, "the RX chain guard still refuses a two-step chain");
			bool ambiguousThrew = false;
			try
			{
				new OpcodeRxResolver(true, new[] { Pair(100, 200), Pair(100, 300) });
			}
			catch (ArgumentException)
			{
				ambiguousThrew = true;
			}
			Check(ambiguousThrew, "the ambiguity guard still throws");
			bool identityChainOk = false;
			try
			{
				OpcodeTxResolver idChain = new OpcodeTxResolver(true, new[] { Pair(1555, 71), Pair(71, 71) });
				bool a;
				identityChainOk = idChain.Count == 1 && idChain.Resolve(71, out a) == 71 && a && idChain.Resolve(1555, out a) == 71 && a;
			}
			catch (ArgumentException)
			{
				identityChainOk = false;
			}
			Check(identityChainOk,
				"adding an explicit identity pair neither trips the chain guard nor changes Count",
				"count=1, 71=>true, 1555=>true");

			// The shipped lists now carry the owner's Increment 24 authorization, so "they are empty and
			// therefore every answer is no" is no longer the truth worth checking. What replaces it is
			// stronger and per-opcode: through the shipped lists and shipped gates, an authorized opcode
			// must answer mapping_applied=TRUE together with its authorized translation, and every other
			// number — each section 4 exclusion included — must answer FALSE and leave the value it
			// arrived with. Both halves are read from the authorization flags, never copied here.
			Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
				&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
				"ApprovedRxEntries / ApprovedTxEntries are exactly the authorized sets",
				"rx=" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries)
					+ " tx=" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries));
			OpcodeRxResolver prodRx = OpcodeRxResolver.FromManifest(true);
			OpcodeTxResolver prodTx = OpcodeTxResolver.FromManifest(true);
			foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedRx)
			{
				bool rxUsed;
				ushort rxValue = prodRx.Resolve(p.Key, out rxUsed);
				Check(rxUsed && rxValue == p.Value,
					"an enabled production RX resolver reports mapping_applied=true WITH the authorized translation for " + p.Key + "->" + p.Value,
					"value=" + rxValue + " applied=" + rxUsed);
			}
			foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedTx)
			{
				bool txUsed;
				ushort txValue = prodTx.Resolve(p.Key, out txUsed);
				Check(txUsed && txValue == p.Value,
					"an enabled production TX resolver reports mapping_applied=true WITH the authorized translation for " + p.Key + "->" + p.Value,
					"value=" + txValue + " applied=" + txUsed);
			}
			foreach (KeyValuePair<ushort, ushort> ex in AuthorizationArgs.ExcludedRx)
			{
				bool rxUsed;
				ushort rxValue = prodRx.Resolve(ex.Key, out rxUsed);
				Check(!rxUsed && rxValue == ex.Key,
					"section 4 exclusion RX " + ex.Key + " reports mapping_applied=false and stays untranslated"
						+ (ex.Value == 0 ? "" : " (never " + ex.Value + ")"),
					"value=" + rxValue + " applied=" + rxUsed);
			}
			foreach (KeyValuePair<ushort, ushort> ex in AuthorizationArgs.ExcludedTx)
			{
				bool txUsed;
				ushort txValue = prodTx.Resolve(ex.Key, out txUsed);
				Check(!txUsed && txValue == ex.Key,
					"section 1/4 exclusion TX " + ex.Key + " reports mapping_applied=false and leaves as " + ex.Key
						+ " (never " + ex.Value + ")",
					"value=" + txValue + " applied=" + txUsed);
			}
			// The rest of the opcode space: a number that is neither approved nor named by section 4 is a
			// plain miss, and a miss is still false on both bases. This is the row that used to carry the
			// whole weight of "nothing is mapped" and now carries only its own honest share of it.
			var missed = new ushort[] { 1800, 1004, 1555, 815, 71, 498, 2, 0, 65535, 429, 1203, 377 }
				.Where(v => !AuthorizationArgs.ContainsKey(AuthorizationArgs.ApprovedRx, v)
					&& !AuthorizationArgs.ContainsKey(AuthorizationArgs.ApprovedTx, v)).ToArray();
			bool missDetail = true; string firstMiss = "";
			foreach (ushort v in missed)
			{
				bool a;
				bool b;
				ushort rxValue = prodRx.Resolve(v, out a);
				ushort txValue = prodTx.Resolve(v, out b);
				if (a || b || rxValue != v || txValue != v)
				{
					missDetail = false;
					firstMiss = "opcode=" + v + " rx=" + rxValue + "/" + a + " tx=" + txValue + "/" + b;
					break;
				}
			}
			Check(missDetail,
				"an opcode that is neither authorized nor excluded reports mapping_applied=false on both bases and keeps its number",
				firstMiss == "" ? missed.Length + " opcodes swept" : firstMiss);

			// Writer side: the recorded column follows the caller's decision, never the numbers.
			CaptureDir("map_writer");
			Conf.ProtocolDebug = true;
			string conn = ProtocolDump.NewConnectionId();
			ProtocolDump.Rx(1800, 1203, Body(4, 1), true, TestIp, conn, false);
			string[] changed = LastDumpCells();
			Check(changed != null && changed[C_RAW] == "1800" && changed[C_LOGICAL] == "1203" && changed[C_MAP] == "no",
				"wire 1800 -> logical 1203 with the resolver answering false is recorded as map=no (not derived)",
				changed == null ? "-" : "map=" + changed[C_MAP]);
			ProtocolDump.Rx(15, 15, Body(4, 2), true, TestIp, conn, true);
			string[] identity = LastDumpCells();
			Check(identity != null && identity[C_RAW] == "15" && identity[C_LOGICAL] == "15" && identity[C_MAP] == "yes",
				"an identity pair the resolver DID use is recorded as map=yes — impossible under the old wire!=logical rule",
				identity == null ? "-" : "map=" + identity[C_MAP]);
			ProtocolDump.Tx(498, 498, Body(4, 3), true, conn, false);
			string[] txNo = LastDumpCells();
			Check(txNo != null && txNo[C_MAP] == "no", "TX with no entry used => map=no");
			ProtocolDump.Tx(498, 1478, Body(4, 4), true, conn, true);
			string[] txYes = LastDumpCells();
			Check(txYes != null && txYes[C_MAP] == "yes", "TX with an entry used => map=yes");
			ProtocolDump.Rx(1800, 1203, Body(4, 5), true, TestIp);
			string[] noDecision = LastDumpCells();
			Check(noDecision != null && noDecision[C_MAP] == "unknown",
				"a caller that cannot state the decision writes 'unknown' — the instrument does not fall back to comparing opcodes",
				noDecision == null ? "-" : "map=" + noDecision[C_MAP]);
			ProtocolDump.Unhandled(60000, 60001, Body(4, 6), TestIp, conn, false);
			string[] unh = LastDumpCells();
			Check(unh != null && unh[C_MAP] == "no", "the unhandled path also takes the decision (raw != logical would have said yes)",
				unh == null ? "-" : "map=" + unh[C_MAP]);
			string instrument = Read("AgentServer/AgentServer.Network/ProtocolDump.cs");
			Check(!instrument.Contains("wire != logical ? \"yes\" : \"no\""),
				"the derived mapping_applied expression is gone from the instrument");
		}

		// --------------------------------------------------------------------------------------
		// D. schema v4, header rollover of v1/v2/v3, no loss (spec 7 + 9J)
		// --------------------------------------------------------------------------------------
		private static void SectionSchemaV4()
		{
			Console.WriteLine();
			Console.WriteLine("--- D. v4 header, v1/v2/v3 rollover, old files preserved byte-for-byte ---");

			CaptureDir("v4_header");
			Conf.ProtocolDebug = true;
			string conn = ProtocolDump.NewConnectionId();
			ProtocolDump.Rx(1004, 429, Body(4, 1), true, TestIp, conn, false);
			string[] header = Rows(DumpPath())[0].Split('\t');
			string[] seenHeader = Rows(SeenPath())[0].Split('\t');
			Check(string.Join("\t", header) == V4_DUMP_HEADER, "protocol_dump.tsv header is exactly the declared v4 21-column row",
				"cols=" + header.Length);
			Check(header.Length == 21 && seenHeader.Length == 14, "v4 widths: 21 dump columns, 14 seen columns");
			Check(V2_DUMP_HEADER.Split('\t').Select((c, i) => header[i] == c).All(x => x),
				"every v2 column keeps its v2 name and position; the new ones are appended");
			Check(V2_SEEN_HEADER.Split('\t').Select((c, i) => seenHeader[i] == c).All(x => x),
				"the seen file keeps its v2 columns in place too");
			Check(header[18] == "timestamp_utc" && header[19] == "connection_id"
				&& seenHeader[11] == "timestamp_utc" && seenHeader[12] == "connection_id",
				"the 9I columns are still named timestamp_utc then connection_id at the same positions in both files");
			Check(V3_DUMP_HEADER.Split('\t').Select((c, i) => header[i] == c).All(x => x)
				&& V3_SEEN_HEADER.Split('\t').Select((c, i) => seenHeader[i] == c).All(x => x),
				"every v3 column keeps its v3 name and position: v4 only appends redacted");
			Check(header[20] == "redacted" && seenHeader[13] == "redacted",
				"the appended column is named redacted in both files");
			string[] row = LastDumpCells();
			string[] seen = LastSeenCells();
			Check(row != null && row.Length == 21 && seen != null && seen.Length == 14,
				"row cell count equals the header column count in both files",
				"dump=" + (row == null ? 0 : row.Length) + " seen=" + (seen == null ? 0 : seen.Length));
			Check(row[C_HEX].Split('-').Length == int.Parse(row[C_CAP_LEN], CultureInfo.InvariantCulture),
				"the writer's own cap_len still equals the number of hex bytes it wrote (the intake's new consistency check)");

			// v1 -> v4, v2 -> v4 and v3 -> v4: the old file is moved, never rewritten or overwritten.
			foreach (var legacy in new[] {
				new Dictionary<string, string> { { "kind", "dump" }, { "tag", "v1" }, { "header", V1_DUMP_HEADER }, { "row", "05:00:01.100\tC->S\tlogin\t1800\t1203\t?\t4\t127.0.0.9\t\t1\t08-07-01-40" } },
				new Dictionary<string, string> { { "kind", "dump" }, { "tag", "v2" }, { "header", V2_DUMP_HEADER }, { "row", "05:00:01.200\tC->S\tlogin\t1004\teX\tcsv\t429\teY\tenum\tyes\tAgentServer/OuterGameProtocol\t734\t16\tyes\tUNHANDLED\t127.0.0.9\t145\t3C-04-80-00" } },
				new Dictionary<string, string> { { "kind", "dump" }, { "tag", "v3" }, { "header", V3_DUMP_HEADER }, { "row", "05:00:01.250\tC->S\tlogin\t1004\teX\tcsv\t429\teY\tenum\tyes\tAgentServer/OuterGameProtocol\t734\t16\tyes\tUNHANDLED\t127.0.0.9\t145\t3C-04-80-00\t2026-11-11T05:00:01.250Z\tabcdef01-000123" } },
				new Dictionary<string, string> { { "kind", "seen" }, { "tag", "v1" }, { "header", V1_SEEN_HEADER }, { "row", "05:00:01.300\tC->S\t1800\t1203\t?\t1\t4\t" } },
				new Dictionary<string, string> { { "kind", "seen" }, { "tag", "v2" }, { "header", V2_SEEN_HEADER }, { "row", "05:00:01.400\tC->S\t1004\teX\tcsv\t429\teY\tenum\tyes\t734\tUNHANDLED" } },
				new Dictionary<string, string> { { "kind", "seen" }, { "tag", "v3" }, { "header", V3_SEEN_HEADER }, { "row", "05:00:01.450\tC->S\t1004\teX\tcsv\t429\teY\tenum\tyes\t734\tUNHANDLED\t2026-11-11T05:00:01.450Z\tabcdef01-000123" } },
			})
			{
				bool isDump = legacy["kind"] == "dump";
				CaptureDir("roll_" + legacy["kind"] + "_" + legacy["tag"]);
				string legacyTarget = isDump ? DumpPath() : SeenPath();
				File.WriteAllText(legacyTarget, legacy["header"] + "\r\n" + legacy["row"] + "\r\n", Encoding.UTF8);
				string legacyBytes = File.ReadAllText(legacyTarget, Encoding.UTF8);
				// The seen log is deduplicated for the life of the process, so this case needs a key no
				// earlier case wrote: a fresh connection id supplies one. The roll-aside itself is what
				// is under test, and it is reached only when the writer actually appends.
				ProtocolDump.Rx(1004, 429, Body(4, 2), true, TestIp, ProtocolDump.NewConnectionId(), false);
				string[] newRows = Rows(legacyTarget);
				string aside = legacyTarget + ".pre-current-schema";
				Check(newRows.Length == 2 && newRows[0] == (isDump ? V4_DUMP_HEADER : V4_SEEN_HEADER),
					"the " + legacy["kind"] + " file (" + legacy["tag"] + ") was re-created with the v4 header", "rows=" + newRows.Length);
				Check(File.Exists(aside) && File.ReadAllText(aside, Encoding.UTF8) == legacyBytes,
					"the old " + legacy["kind"] + " file (" + legacy["tag"] + ") was moved aside intact, byte-for-byte (no rewrite, no truncation)");
				Check(newRows[1].Split('\t').Length == (isDump ? 21 : 14),
					"the new " + legacy["kind"] + " row (" + legacy["tag"] + ") matches the v4 width, not the old one");
			}

			// A second schema change must not clobber the first rolled-aside copy.
			CaptureDir("roll_twice");
			string target = DumpPath();
			File.WriteAllText(target, V2_DUMP_HEADER + "\r\n" + "05:00:01.500\tC->S\tlogin\t9\ta\tcsv\t9\tb\tenum\tno\tAgentServer/OuterGameProtocol\t0\t0\tno\t\t\t-\t-\r\n", Encoding.UTF8);
			ProtocolDump.Rx(1004, 429, Body(4, 3), true, TestIp, conn, false);
			Check(File.Exists(target + ".pre-current-schema"), "first rollover created .pre-current-schema");
			Directory.SetCurrentDirectory(_repoRoot);
			CaptureDir("roll_twice");
			// Re-arm the header check for the new directory by writing again; the instrument already
			// recorded this path, so emulate a fresh process only through the naming rule itself.
			File.WriteAllText(DumpPath() + ".pre-current-schema", "sentinel\r\n", Encoding.UTF8);
			File.WriteAllText(DumpPath(), V1_DUMP_HEADER + "\r\n" + "05:00:01.600\tC->S\tprelogin\t15\t15\t?\t0\t\t\t0\r\n", Encoding.UTF8);
			ProtocolDump.Rx(1004, 429, Body(4, 4), true, TestIp, conn, false);
			Check(File.ReadAllText(DumpPath() + ".pre-current-schema", Encoding.UTF8) == "sentinel\r\n"
				&& File.Exists(DumpPath() + ".pre-current-schema.1"),
				"an existing rolled-aside file is never overwritten: the next one takes .1",
				"sentinel kept, .1 present=" + File.Exists(DumpPath() + ".pre-current-schema.1"));
		}

		// --------------------------------------------------------------------------------------
		// E. contracts that must NOT have moved (spec 7 + 9D regression)
		// --------------------------------------------------------------------------------------
		private static void SectionUnchangedContracts()
		{
			Console.WriteLine();
			Console.WriteLine("--- E. size caps, rotation, gates and packet bytes are untouched ---");

			Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate
				&& Conf.EnableTxTranslation == AuthorizationArgs.TxGate
				&& AuthorizationArgs.RxGate && AuthorizationArgs.TxGate,
				"the translation gates are ON, which is what the authorization says and what this suite's rows are recorded under",
				"rx=" + Conf.EnableRxTranslation + " tx=" + Conf.EnableTxTranslation
					+ " authorized=rx=" + AuthorizationArgs.RxGate + "/tx=" + AuthorizationArgs.TxGate);
			Check(Conf.ProtocolCaptureFullBody == false, "ProtocolCaptureFullBody still defaults OFF");
			Check(Conf.ProtocolCaptureMaxBytes == 65536 && Conf.ProtocolDumpMaxFileBytes == 8388608L
				&& Conf.ProtocolDumpKeepRotations == 4,
				"the capture sizing defaults are unchanged",
				"max=" + Conf.ProtocolCaptureMaxBytes + " file=" + Conf.ProtocolDumpMaxFileBytes + " keep=" + Conf.ProtocolDumpKeepRotations);
			Check(ProtocolDump.ResolveCaptureBytes(false, false, false, 65536) == 256
				&& ProtocolDump.ResolveCaptureBytes(true, true, false, 65536) == 16
				&& ProtocolDump.ResolveCaptureBytes(false, true, false, 65536) == 65536
				&& ProtocolDump.ResolveCaptureBytes(false, true, false, 64) == 256
				&& ProtocolDump.ResolveCaptureBytes(false, true, false, 10 * 1024 * 1024) == 4 * 1024 * 1024,
				"the capture-window ladder is byte-for-byte the Increment 7 one (16 / 256 / configured / clamped)");

			// The instrument must not touch the buffer it is handed, in either direction.
			CaptureDir("bytes");
			Conf.ProtocolDebug = true;
			string conn = ProtocolDump.NewConnectionId();
			byte[] rxBody = Body(96, 11);
			string before = Fingerprint(rxBody);
			ProtocolDump.Rx(1004, 429, rxBody, true, TestIp, conn, false);
			ProtocolDump.Unhandled(1004, 429, rxBody, TestIp, conn, false);
			Check(before == Fingerprint(rxBody), "the body buffer handed to the capture is unmodified by RX recording");
			byte[] txBody = Body(96, 12);
			string txBefore = Fingerprint(txBody);
			ProtocolDump.Tx(498, 498, txBody, true, conn, false);
			Check(txBefore == Fingerprint(txBody), "the body buffer handed to the capture is unmodified by TX recording");
			int rowsAfterCapture = Rows(DumpPath()).Length;
			Conf.ProtocolDebug = false;
			ProtocolDump.Rx(1005, 430, Body(4, 13), true, TestIp, conn, false);
			ProtocolDump.Tx(499, 499, Body(4, 14), true, conn, false);
			ProtocolDump.Unhandled(1005, 430, Body(4, 15), TestIp, conn, false);
			Check(Rows(DumpPath()).Length == rowsAfterCapture, "ProtocolDebug=false still records nothing at all in v4");
			Conf.ProtocolDebug = true;

			// Rotation still restarts every file with the v4 header and keeps only N backups.
			CaptureDir("rotate");
			Conf.ProtocolDumpMaxFileBytes = 4096;
			Conf.ProtocolDumpKeepRotations = 2;
			for (int i = 0; i < 600; i++)
			{
				ProtocolDump.Rx((ushort)(200 + (i % 50)), (ushort)(200 + (i % 50)), Body(300, 3), true, TestIp, conn, false);
			}
			string dir = Path.GetDirectoryName(DumpPath());
			Check(File.Exists(DumpPath() + ".1") && File.Exists(DumpPath() + ".2")
				&& Directory.GetFiles(dir, "protocol_dump.tsv.3").Length == 0,
				"rotation still produces exactly ProtocolDumpKeepRotations numbered backups");
			Check(Rows(DumpPath()).Length > 0 && Rows(DumpPath())[0] == V4_DUMP_HEADER,
				"each rotated file restarts with the full v4 header");
			long total = Directory.GetFiles(dir, "protocol_dump.tsv*").Sum(f => new FileInfo(f).Length);
			Check(total <= 48 * 1024, "bounded storage is unchanged by the two extra columns", "total=" + total);
			Conf.ProtocolDumpMaxFileBytes = 8388608;
			Conf.ProtocolDumpKeepRotations = 4;

			// Live-spam suppression is unchanged, and a full capture window is unchanged.
			CaptureDir("spam");
			// Count data rows only: this directory is brand new, so the header line itself is the
			// first line the writer produces and would otherwise be counted as a packet.
			Func<string, int> dataRows = p => Math.Max(0, Rows(p).Length - 1);
			int baseRows = dataRows(DumpPath());
			ProtocolDump.Rx(699, 699, Body(12, 6), true, TestIp, conn, false);
			ProtocolDump.Tx(699, 699, Body(12, 6), true, conn, false);
			Check(dataRows(DumpPath()) == baseRows + 1,
				"live TX stays suppressed while its RX row is kept (with the per-connection dedup key in place)",
				"rows=" + (dataRows(DumpPath()) - baseRows));
			Conf.ProtocolCaptureFullBody = true;
			ProtocolDump.Rx(1200, 1200, Body(23846, 23), true, TestIp, conn, false);
			string[] full = LastDumpCells();
			Check(full != null && full[C_PKT_LEN] == "23846" && full[C_CAP_LEN] == "23846" && full[C_TRUNC] == "no"
				&& full[C_HEX].Split('-').Length == 23846,
				"full-body capture still writes a complete, self-consistent row",
				full == null ? "-" : full[C_CAP_LEN]);
			Conf.ProtocolCaptureFullBody = false;
		}

		// --------------------------------------------------------------------------------------
		// F. the authorized activation boundary + scope guards (spec 1 + spec 11)
		// --------------------------------------------------------------------------------------
		private static void SectionDormancy()
		{
			Console.WriteLine();
			Console.WriteLine("--- F. nothing beyond the authorized set was activated, nothing else was touched ---");

			// Increment 24: descriptor activation permission is the owner's authorized set, granted by
			// LoginPathRegister.IsOwnerApproved (LoginPathRegister.cs:37-44) instead of a constant. The
			// capture increments may not widen it, so the armed count is compared to the authorization
			// row by row, and every descriptor outside the authorized set must still carry none. The
			// population itself is the register as later increments left it plus only the rows the
			// authority names as authorized additions: a descriptor that arrived without being authorized
			// changes the count without changing that list, and fails here.
			List<string> permittedRows = LoginPathRegister.All.Where(d => d.ActivationPermission)
				.Select(d => d.Direction + ":" + d.RawWire + ":" + d.Logical).ToList();
			permittedRows.Sort(StringComparer.Ordinal);
			Check(LoginPathRegister.All.Count == 28 + AuthorizationArgs.AdditionsRx.Count + AuthorizationArgs.AdditionsTx.Count
				&& permittedRows.Count == AuthorizationArgs.Permitted.Count
				&& string.Join(" ", permittedRows.ToArray()) == AuthorizationArgs.PermittedText(),
				"the register holds its baseline population plus exactly the authorized additions, with activation permission on the authorized rows only",
				"count=" + LoginPathRegister.All.Count + " permitted=" + string.Join(" ", permittedRows.ToArray()));
			string table = Read("AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs");
			Check((Regex.Matches(table, "new Entry\\(\"").Count) == 735, "the runtime manifest is still 735 rows");
			foreach (string f in new[]
			{
				"AgentServer/AgentServer.Structuring.Opcode/ActivationFactory.cs",
				"AgentServer/AgentServer.Structuring.Opcode/ActivationSetVeto.cs",
				"AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs",
			})
			{
				string src = File.Exists(Repo(f)) ? Read(f) : "";
				Check(src.Length > 0 && !src.Contains("NewConnectionId") && !src.Contains("timestamp_utc")
					&& !src.Contains("mappingApplied"),
					f + " is still the untouched activation layer: it sees none of the 9I provenance API");
			}
			string dump = Read("AgentServer/AgentServer.Network/ProtocolDump.cs");
			string cc = Read("AgentServer/AgentServer.Network.Connection/ClientConnection.cs");
			string rx = Read("AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs");
			string tx = Read("AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs");
			Check(!dump.Contains("ActivationFactory") && !cc.Contains("ActivationFactory")
				&& !rx.Contains("ActivationFactory") && !tx.Contains("ActivationFactory"),
				"no capture or resolver file calls the activation factory (9I opens nothing)");
			Check(cc.Contains("if (wireOp != logicalOp)"),
				"the TX copy-before-mutate condition is unchanged: the decision column did not take over the buffer rewrite");
			Check(Regex.Matches(cc, "Profile\\.Rx\\.Resolve\\(").Count == 1
				&& Regex.Matches(cc, "Profile\\.Tx\\.Resolve\\(").Count == 1,
				"there is still exactly one RX and one TX resolve call site");
			Check(cc.Contains("Profile.Rx.Resolve(wire, out rxMappingApplied)")
				&& cc.Contains("Profile.Tx.Resolve(logicalOp, out txMappingApplied)"),
				"both call sites read the resolver's decision");
			Check(rx.Contains("_identityRawWires") && tx.Contains("_identityLogicalOpcodes"),
				"both resolvers keep an identity-key set, which is what makes the identity=true row expressible");
			Check(!Regex.IsMatch(rx, "ApprovedRxEntries\\.(Add|Insert|Clear)") && !Regex.IsMatch(tx, "ApprovedTxEntries\\.(Add|Insert|Clear)"),
				"the resolvers still only read the approval lists");
			// The ini file holds credentials, so nothing here echoes its contents: only the counts of the
			// two gate keys are printed. Form1.ReadSettings (Form1.cs:646-649) re-reads both gates from
			// settings.ini [Server] on every start and a missing key yields false, so a deployed server
			// is gated by these keys, not by the compiled defaults the rest of this suite reads. The
			// armed tree therefore has to carry both keys set to true, and must not carry a false one.
			string ini = File.Exists(Repo("bin/settings.ini")) ? Read("bin/settings.ini") : "";
			int rxTrue = Regex.Matches(ini, @"(?m)^\s*EnableRxTranslation\s*=\s*true\s*$").Count;
			int txTrue = Regex.Matches(ini, @"(?m)^\s*EnableTxTranslation\s*=\s*true\s*$").Count;
			int gateFalse = Regex.Matches(ini, @"(?m)^\s*Enable(?:Rx|Tx)Translation\s*=\s*false\s*$").Count;
			Check(AuthorizationArgs.RxGate && AuthorizationArgs.TxGate
				&& rxTrue == 1 && txTrue == 1 && gateFalse == 0,
				"shipped bin/settings.ini opens both translation gates, so a running server agrees with the armed defaults",
				"rx=true keys=" + rxTrue + " tx=true keys=" + txTrue + " false keys=" + gateFalse + " present=" + File.Exists(Repo("bin/settings.ini")));
			Check(!dump.Contains("userid") && !dump.Contains("UserID") && !dump.Contains("AccountName"),
				"the instrument records no account identity in v4 either");
		}

		private static int Main(string[] args)
		{
			// Increment 24: this suite judges the capture layer against the owner's authorization, and
			// the authorization is passed in rather than copied in. Absent or malformed flags fail the
			// run closed — a suite that fell back to "nothing is approved" would be green in precisely
			// the tree where six pairs are, which is the drift this file exists to notice.
			AuthorizationArgs.Parse(args);
			if (!AuthorizationArgs.Present)
			{
				Console.WriteLine("FAIL " + AuthorizationArgs.AbsentReason());
				Console.WriteLine("0/1 increment-9I capture-provenance checks passed");
				return 1;
			}
			_repoRoot = Directory.GetCurrentDirectory();
			Console.WriteLine("Task 12 Increment 9I — capture provenance acceptance");
			Console.WriteLine("repo root: " + _repoRoot);
			try
			{
				SectionTimestamp();
				SectionConnectionId();
				SectionMappingDecision();
				SectionSchemaV4();
				SectionUnchangedContracts();
				SectionDormancy();
			}
			catch (Exception ex)
			{
				Console.WriteLine("SUITE ABORTED: " + ex);
				_failed++;
			}
			finally
			{
				try
				{
					Directory.SetCurrentDirectory(_repoRoot);
				}
				catch
				{
				}
			}
			Console.WriteLine();
			Console.WriteLine(_passed + "/" + (_passed + _failed) + " increment-9I capture-provenance checks passed");
			return _failed == 0 ? 0 : 1;
		}
	}
}

// Task 12 Increment 9J — sensitive capture redaction: acceptance suite.
//
// Compiles and runs the REAL shipped instrument (ProtocolDump), the REAL redaction policy, the REAL
// RX/TX resolvers and the REAL Conf defaults in a temp working directory, and asserts on the files
// the instrument writes. Every payload in here is SYNTHETIC: no client is started, no server is
// started, no login is attempted and no real capture is read or produced. This suite opens nothing
// itself; since Task 13 Increment 24 the shipped tree it compiles is already armed with the owner's
// authorized set, and section D2 is what shows the withheld decision does not depend on that. The
// synthetic credential bytes below exist only to prove they cannot reach a log.
//
// Sections:
//   A sensitive RX rows withhold the body, keep metadata (spec B5 sensitive 1/5, rules 1-4)
//   B sensitive TX rows withhold the body (spec B5 sensitive 2, rule 2)
//   C no opt-in reopens the window: full body / verbose marker / raised cap / unhandled (rules 6-8)
//   D classification cannot be escaped: name-table miss, remap on either basis, unnamed frame (rule 9)
//   D2 redaction is independent of the armed translation state: both mapping states, every member
//   E non-sensitive diagnostics are unchanged (spec B5 non-sensitive set)
//   F secret scan: account, password, key material, token absent from every sink
//   G policy unit checks (enum-derived set, both bases, truth tables, marker shape)
//   H source-level sink scan of the login log paths (spec B2/B4)
//   I schema v4 + 9I provenance fields + the authorized activation boundary (spec B7)
//
// Usage: bash tools/run_increment9j_acceptance.sh   (from the project root)
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using AgentServer;
using AgentServer.Network;
using AgentServer.Structuring.Opcode;

namespace TrthTools
{
	public static class CaptureRedactionAcceptance
	{
		private static int _passed;
		private static int _failed;
		private static string _repoRoot = "";

		// protocol_dump.tsv v4 column positions (v3 columns keep theirs; redacted is appended).
		private const int C_DIR = 1;
		private const int C_PHASE = 2;
		private const int C_RAW = 3;
		private const int C_RAWNAME = 4;
		private const int C_LOGICAL = 6;
		private const int C_LOGNAME = 7;
		private const int C_MAP = 9;
		private const int C_SCOPE = 10;
		private const int C_PKT_LEN = 11;
		private const int C_CAP_LEN = 12;
		private const int C_TRUNC = 13;
		private const int C_FLAG = 14;
		private const int C_IP = 15;
		private const int C_INNER = 16;
		private const int C_HEX = 17;
		private const int C_TS_UTC = 18;
		private const int C_CONN = 19;
		private const int C_REDACTED = 20;

		private const int S_DIR = 1;
		private const int S_RAW = 2;
		private const int S_LOGICAL = 5;
		private const int S_MAP = 8;
		private const int S_PKT_LEN = 9;
		private const int S_TS_UTC = 11;
		private const int S_CONN = 12;
		private const int S_REDACTED = 13;

		private const string TestIp = "127.0.0.9";
		private const string UtcStampPattern = @"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$";
		private const string ConnectionIdPattern = @"^[0-9a-f]{8}-\d{6}$";

		// Synthetic secrets. They are only ever handed to the instrument as payload bytes, so every
		// occurrence of one of these forms in a log file is a leak of exactly what 9J withholds.
		private const string SecretAccount = "SYNTHACCT-ZZ9J-NOLEAK";
		private const string SecretPassword = "SYNTHPW-ZZ9J-NOLEAK";
		private const string SecretKeyMaterial = "SYNTHECC-PUBKEY-ZZ9J-MATERIAL";
		private const string SecretSessionToken = "SYNTHSESS-TOKEN-ZZ9J";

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

		private static string SinkText()
		{
			StringBuilder sb = new StringBuilder();
			foreach (string p in new[] { DumpPath(), SeenPath(), InterceptPath() })
			{
				if (File.Exists(p))
				{
					sb.Append(File.ReadAllText(p, Encoding.UTF8));
				}
			}
			return sb.ToString();
		}

		// A fresh working directory per case, so each secret scan sees only the rows of its own case.
		private static void CaptureDir(string tag)
		{
			string root = Path.Combine(Path.GetTempPath(), "trth12i9j_" + tag + "_" + Guid.NewGuid().ToString("N").Substring(0, 8));
			Directory.CreateDirectory(Path.Combine(root, "Logs", "Agent"));
			Directory.SetCurrentDirectory(root);
			Conf.ProtocolDebug = true;
			Conf.ProtocolCaptureFullBody = false;
			Conf.ProtocolCaptureMaxBytes = 65536;
		}

		private static string Repo(string relative)
		{
			return Path.Combine(_repoRoot, relative.Replace('/', Path.DirectorySeparatorChar));
		}

		/// <summary>
		/// Path of a source file for the sink scans. The mutation controls point one file at a
		/// deliberately broken copy through CAPREDACT_SRC_&lt;path&gt; (slashes and dots folded to
		/// underscores), so the same assertions judge the shipped file normally and the mutated copy
		/// under control. Without the variable nothing here reads anything but the repository file.
		/// </summary>
		private static string Src(string relative)
		{
			string alt = Environment.GetEnvironmentVariable("CAPREDACT_SRC_" + relative.Replace('/', '_').Replace('.', '_'));
			return string.IsNullOrEmpty(alt) ? Repo(relative) : alt;
		}

		private static string Read(string relative)
		{
			return File.ReadAllText(Src(relative), Encoding.UTF8);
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

		/// <summary>
		/// A synthetic credential frame: 2-byte length, 2-byte opcode, then the account name, the
		/// encoded password, an ECC key-material blob and a session token. This is the shape of the
		/// LOGIN_AUTH / ECC payloads the policy withholds; none of it is a real credential.
		/// </summary>
		private static byte[] CredentialBody(ushort opcode, byte seed)
		{
			List<byte> b = new List<byte>();
			b.AddRange(BitConverter.GetBytes((ushort)0));
			b.AddRange(BitConverter.GetBytes(opcode));
			b.AddRange(Encoding.ASCII.GetBytes(SecretAccount));
			b.Add(0);
			b.AddRange(Encoding.ASCII.GetBytes(SecretPassword));
			b.Add(0);
			b.AddRange(Encoding.ASCII.GetBytes(SecretKeyMaterial));
			b.Add(0);
			b.AddRange(Encoding.ASCII.GetBytes(SecretSessionToken));
			b.Add(0);
			for (int i = 0; i < 16; i++)
			{
				b.Add((byte)((i * 17 + seed) & 0xFF));
			}
			byte[] frame = b.ToArray();
			short len = (short)frame.Length;
			frame[0] = (byte)(len & 0xFF);
			frame[1] = (byte)((len >> 8) & 0xFF);
			return frame;
		}

		private static bool Has(string haystack, string needle)
		{
			return haystack.IndexOf(needle, StringComparison.Ordinal) >= 0;
		}

		private static string Sha1(byte[] data)
		{
			using (SHA1 sha = SHA1.Create())
			{
				return BitConverter.ToString(sha.ComputeHash(data)).Replace("-", "").ToLowerInvariant();
			}
		}

		/// <summary>
		/// Every representation of a secret that a redacted row could conceivably carry: the ASCII
		/// itself, its dashed and plain hex (upper and lower), and the digests of both the frame and
		/// the secret. A leak in any of these forms is a fail.
		/// </summary>
		private static IEnumerable<string> SecretForms(string secret)
		{
			byte[] raw = Encoding.ASCII.GetBytes(secret);
			yield return secret;
			string dashed = BitConverter.ToString(raw);
			yield return dashed;
			yield return dashed.ToLowerInvariant();
			string plain = dashed.Replace("-", "");
			yield return plain;
			yield return plain.ToLowerInvariant();
			yield return Sha1(raw);
			yield return Sha1(raw).ToUpperInvariant();
		}

		/// <summary>
		/// Paren-balanced extraction of every Log.&lt;Level&gt;(...) call in a source file, skipping
		/// string literals so a paren in a message does not truncate the statement. Used by the
		/// sink scan: an assertion over a whole call, not over one line of it.
		/// </summary>
		private static List<string> LogCalls(string source)
		{
			List<string> calls = new List<string>();
			int i = 0;
			while (i < source.Length)
			{
				int at = source.IndexOf("Log.", i, StringComparison.Ordinal);
				if (at < 0)
				{
					break;
				}
				int open = source.IndexOf('(', at);
				if (open < 0 || open - at > 40 || source.Substring(at, open - at).Contains(";"))
				{
					i = at + 4;
					continue;
				}
				int depth = 0;
				bool inString = false;
				bool inChar = false;
				bool inLineComment = false;
				int end = -1;
				for (int j = open; j < source.Length && j < open + 8000; j++)
				{
					char c = source[j];
					if (inLineComment)
					{
						if (c == '\n')
						{
							inLineComment = false;
						}
						continue;
					}
					if (inString)
					{
						if (c == '\\')
						{
							j++;
						}
						else if (c == '"')
						{
							inString = false;
						}
						continue;
					}
					if (inChar)
					{
						if (c == '\\')
						{
							j++;
						}
						else if (c == '\'')
						{
							inChar = false;
						}
						continue;
					}
					if (c == '"')
					{
						inString = true;
					}
					else if (c == '\'')
					{
						inChar = true;
					}
					else if (c == '/' && j + 1 < source.Length && source[j + 1] == '/')
					{
						inLineComment = true;
					}
					else if (c == '(')
					{
						depth++;
					}
					else if (c == ')')
					{
						depth--;
						if (depth == 0)
						{
							end = j;
							break;
						}
					}
				}
				if (end < 0)
				{
					i = at + 4;
					continue;
				}
				calls.Add(source.Substring(at, end - at + 1).Replace("\r\n", " ").Replace("\n", " "));
				i = end;
			}
			return calls;
		}

		private static List<string> Violations(List<string> calls, string[] forbidden, string[] allowedMarkers)
		{
			List<string> bad = new List<string>();
			foreach (string call in calls)
			{
				foreach (string token in forbidden)
				{
					if (!call.Contains(token))
					{
						continue;
					}
					bool guarded = allowedMarkers != null && allowedMarkers.Any(call.Contains);
					if (!guarded)
					{
						bad.Add(token + " :: " + (call.Length > 160 ? call.Substring(0, 160) + "..." : call));
					}
				}
			}
			return bad;
		}

		private static void ReportViolations(string label, List<string> bad)
		{
			if (bad.Count == 0)
			{
				Check(true, label);
				return;
			}
			Check(false, label, bad.Count + " site(s)");
			foreach (string b in bad.Take(5))
			{
				Console.WriteLine("      " + b);
			}
		}

		private static void ResetConf()
		{
			Conf.ProtocolDebug = true;
			Conf.ProtocolCaptureFullBody = false;
			Conf.ProtocolCaptureMaxBytes = 65536;
			string marker = Path.GetFullPath("Logs\\Agent\\protocol_dump_verbose");
			if (File.Exists(marker))
			{
				File.Delete(marker);
			}
		}

		// --------------------------------------------------------------------------------------
		// A. sensitive RX: no body anywhere, every metadata column still filled
		// --------------------------------------------------------------------------------------
		private static void SectionSensitiveRx()
		{
			Console.WriteLine();
			Console.WriteLine("--- A. sensitive RX rows withhold the body and keep the metadata ---");

			ResetConf();
			CaptureDir("rx_sensitive");
			string conn = ProtocolDump.NewConnectionId();
			ushort[] probes = { 1, 12, 15, 17, 72, 243 };
			foreach (ushort op in probes)
			{
				ProtocolDump.Rx(op, op, CredentialBody(op, (byte)op), true, TestIp, conn, false);
			}

			bool allRedacted = true;
			bool allCapZero = true;
			bool allMarker = true;
			bool allInnerDash = true;
			bool allTruncYes = true;
			bool metaComplete = true;
			foreach (string line in Rows(DumpPath()).Skip(1))
			{
				string[] c = line.Split('\t');
				if (c.Length != 21)
				{
					allRedacted = false;
					break;
				}
				if (c[C_REDACTED] != "yes")
				{
					allRedacted = false;
				}
				if (c[C_CAP_LEN] != "0")
				{
					allCapZero = false;
				}
				if (c[C_HEX] != CaptureRedactionPolicy.RedactedBodyMarker)
				{
					allMarker = false;
				}
				if (c[C_INNER] != "-")
				{
					allInnerDash = false;
				}
				if (c[C_TRUNC] != "yes")
				{
					allTruncYes = false;
				}
				if (c[C_TS_UTC].Length == 0 || c[C_CONN] != conn || c[C_MAP] != "no"
					|| c[C_SCOPE] != "AgentServer/OuterGameProtocol" || c[C_IP] != TestIp
					|| c[C_PHASE] != "login" || c[C_DIR] != "C->S")
				{
					metaComplete = false;
				}
			}
			Check(Rows(DumpPath()).Length == probes.Length + 1, "one dump row per sensitive RX probe",
				"rows=" + (Rows(DumpPath()).Length - 1));
			Check(allRedacted, "every sensitive RX row says redacted=yes");
			Check(allCapZero, "every sensitive RX row records cap_len=0 — no byte is claimed captured");
			Check(allMarker, "the hex column is exactly the word REDACTED in every sensitive row, never hex or a mix");
			Check(allInnerDash, "inner_raw_unresolved stays at its not-recorded token instead of leaking the payload's first two bytes");
			Check(allTruncYes, "truncated=yes is truthful for a withheld body (0 of N captured)");
			Check(metaComplete, "direction, phase, scope, ip, timestamp_utc, connection_id and mapping_applied are still complete on redacted rows");

			byte[] lastFrame = CredentialBody(243, 243);
			string[] row = LastDumpCells();
			Check(int.Parse(row[C_PKT_LEN], CultureInfo.InvariantCulture) == lastFrame.Length,
				"pkt_len still reports the real frame size, so the withheld body is measurable",
				"pkt_len=" + row[C_PKT_LEN] + " frame=" + lastFrame.Length);
			string seenLine = Rows(SeenPath()).Last();
			string[] seen = seenLine.Split('\t');
			Check(seen.Length == 14 && seen[S_REDACTED] == "yes" && seen[S_CONN] == conn
				&& Regex.IsMatch(seen[S_TS_UTC], UtcStampPattern),
				"opcodes_seen.tsv also carries redacted=yes plus its 9I provenance columns");
			string intercept = File.Exists(InterceptPath()) ? File.ReadAllText(InterceptPath(), Encoding.UTF8) : "";
			Check(intercept.Contains("redacted=yes") && intercept.Contains(CaptureRedactionPolicy.RedactedBodyMarker),
				"intercept.txt states the redaction explicitly instead of leaving a reader to infer it");
		}

		// --------------------------------------------------------------------------------------
		// B. sensitive TX: the egress path is not exempt
		// --------------------------------------------------------------------------------------
		private static void SectionSensitiveTx()
		{
			Console.WriteLine();
			Console.WriteLine("--- B. sensitive TX rows are withheld by the same decision ---");

			ResetConf();
			CaptureDir("tx_sensitive");
			string conn = ProtocolDump.NewConnectionId();
			ushort[] probes = { 2, 3, 16, 18, 13 };
			foreach (ushort op in probes)
			{
				ProtocolDump.Tx(op, op, CredentialBody(op, (byte)(op + 40)), true, conn, false);
			}
			string[] rows = Rows(DumpPath());
			Check(rows.Length == probes.Length + 1, "one dump row per sensitive TX probe", "rows=" + (rows.Length - 1));
			Check(rows.Skip(1).All(l => l.Split('\t')[C_REDACTED] == "yes"), "every TX row is redacted too — the egress call is not a separate policy");
			Check(rows.Skip(1).All(l => l.Split('\t')[C_HEX] == CaptureRedactionPolicy.RedactedBodyMarker), "TX hex cells are the marker, cap_len 0");
			Check(rows.Skip(1).All(l => l.Split('\t')[C_DIR] == "S->C"), "TX direction is still recorded for a redacted row");
			Check(SinkText().Contains(CaptureRedactionPolicy.RedactedBodyMarker), "the seen file for TX carries the redacted state");

			// The ECC exchange ACK is a 259-byte key blob: the largest login payload the corpus holds.
			ResetConf();
			Conf.ProtocolCaptureFullBody = true;
			CaptureDir("tx_ecc");
			ProtocolDump.Tx(18, 18, CredentialBody(18, 7), true, ProtocolDump.NewConnectionId(), false);
			string[] ecc = LastDumpCells();
			Check(ecc != null && ecc[C_REDACTED] == "yes" && ecc[C_CAP_LEN] == "0" && ecc[C_HEX] == CaptureRedactionPolicy.RedactedBodyMarker,
				"the ECC session-key ACK stays withheld with full-body capture ON",
				ecc == null ? "-" : "cap=" + ecc[C_CAP_LEN]);
		}

		// --------------------------------------------------------------------------------------
		// C. the opt-ins cannot reopen the window (spec rules 6, 7, 8)
		// --------------------------------------------------------------------------------------
		private static void SectionOptInsCannotOverride()
		{
			Console.WriteLine();
			Console.WriteLine("--- C. full-body capture, the verbose marker and the raised cap cannot override redaction ---");

			// Each lever is tried on its own and then all together, on the same sensitive frame.
			string[] levers = { "full-body", "verbose", "raised-cap", "all-three" };
			ResetConf();
			CaptureDir("optins");
			string conn = ProtocolDump.NewConnectionId();
			foreach (string lever in levers)
			{
				ResetConf();
				if (lever == "full-body" || lever == "all-three")
				{
					Conf.ProtocolCaptureFullBody = true;
				}
				if (lever == "verbose" || lever == "all-three")
				{
					File.WriteAllText(Path.GetFullPath("Logs\\Agent\\protocol_dump_verbose"), "");
				}
				if (lever == "raised-cap" || lever == "all-three")
				{
					Conf.ProtocolCaptureMaxBytes = 4 * 1024 * 1024;
				}
				ProtocolDump.Rx(15, 15, CredentialBody(15, 3), true, TestIp, conn, false);
				string[] c = LastDumpCells();
				Check(c != null && c[C_REDACTED] == "yes" && c[C_CAP_LEN] == "0"
					&& c[C_HEX] == CaptureRedactionPolicy.RedactedBodyMarker,
					lever + " cannot widen a redacted packet's capture window back open",
					c == null ? "-" : "hex=" + c[C_HEX] + " cap=" + c[C_CAP_LEN]);
			}
			ResetConf();

			// The unhandled path goes through the same Write(), including for a login opcode.
			Conf.ProtocolCaptureFullBody = true;
			CaptureDir("optin_unhandled");
			ProtocolDump.Unhandled(16, 16, CredentialBody(16, 9), TestIp, ProtocolDump.NewConnectionId(), false);
			string[] unh = LastDumpCells();
			Check(unh != null && unh[C_REDACTED] == "yes" && unh[C_HEX] == CaptureRedactionPolicy.RedactedBodyMarker
				&& unh[C_FLAG].Contains("UNHANDLED"),
				"the unhandled-opcode route withholds a sensitive body too, and still flags UNHANDLED",
				unh == null ? "-" : "flag=" + unh[C_FLAG]);

			// The ladder itself is only reached for a non-redacted packet: prove the ordering, not
			// just the outcome, so a future refactor cannot move the check after the cap decision.
			string instrument = Read("AgentServer/AgentServer.Network/ProtocolDump.cs");
			int decision = instrument.IndexOf("bool redact = CaptureRedactionPolicy.IsSensitive", StringComparison.Ordinal);
			int ladder = instrument.IndexOf("ResolveCaptureBytes(live && !unhandled", StringComparison.Ordinal);
			Check(decision > 0 && ladder > decision,
				"in the writer the redaction decision is taken before the capture ladder, so no ladder branch can override it");
			Check(instrument.Contains("int cap = redact ? 0 :") && instrument.Contains("string hex = redact ? CaptureRedactionPolicy.RedactedBodyMarker"),
				"the capture window and the hex cell are both keyed on the redaction decision in one place");

			// Conf.ProtocolDebug is still the master switch for the instrument itself: redaction did
			// not become the only writer, and it did not disable logging for other packets.
			ResetConf();
			CaptureDir("debug_off");
			Conf.ProtocolDebug = false;
			ProtocolDump.Rx(15, 15, CredentialBody(15, 1), true, TestIp, ProtocolDump.NewConnectionId(), false);
			ProtocolDump.Rx(498, 498, Body(40, 2), true, TestIp, ProtocolDump.NewConnectionId(), false);
			Check(Rows(DumpPath()).Length == 0 && Rows(SeenPath()).Length == 0,
				"ProtocolDebug=false still writes no capture at all — redaction did not become a second always-on writer",
				"dump=" + Rows(DumpPath()).Length);
			Conf.ProtocolDebug = true;
		}

		// --------------------------------------------------------------------------------------
		// D. classification cannot be escaped (spec rule 9 + "missing from the name table")
		// --------------------------------------------------------------------------------------
		private static void SectionClassificationRobustness()
		{
			Console.WriteLine();
			Console.WriteLine("--- D. neither a name-table miss nor a remap nor an unnamed frame escapes redaction ---");

			ResetConf();
			Check(ProtocolDump.NameTableRowCount > 2000, "the client wire-name table is loaded for this run",
				"rows=" + ProtocolDump.NameTableRowCount);

			// A login opcode the CSV-derived wire table does not name: a name-based policy would have
			// seen "?" and dumped it. Wire 19 is absent from the table, and eServer_PRELOGIN_19 is in
			// the enum.
			CaptureDir("d_namemiss");
			string conn = ProtocolDump.NewConnectionId();
			ProtocolDump.Rx(19, 19, CredentialBody(19, 5), true, TestIp, conn, false);
			string[] miss = LastDumpCells();
			Check(miss != null && miss[C_RAWNAME] == "?" && miss[C_REDACTED] == "yes"
				&& miss[C_HEX] == CaptureRedactionPolicy.RedactedBodyMarker,
				"a sensitive packet missing from the wire-name table is still withheld (lookup miss does not mean harmless)",
				miss == null ? "-" : "raw_name=" + miss[C_RAWNAME] + " redacted=" + miss[C_REDACTED]);

			// A remap on either basis must not move a login packet out of the set.
			CaptureDir("d_remap");
			conn = ProtocolDump.NewConnectionId();
			ProtocolDump.Rx(1800, 1, CredentialBody(1, 6), true, TestIp, conn, true);
			string[] logicalSensitive = LastDumpCells();
			Check(logicalSensitive != null && logicalSensitive[C_RAW] == "1800" && logicalSensitive[C_LOGICAL] == "1"
				&& logicalSensitive[C_REDACTED] == "yes",
				"wire 1800 remapped onto LOGIN_REQ (logical 1) is withheld on the logical basis alone");
			ProtocolDump.Rx(1, 1203, CredentialBody(1, 7), true, TestIp, conn, true);
			string[] rawSensitive = LastDumpCells();
			Check(rawSensitive != null && rawSensitive[C_RAW] == "1" && rawSensitive[C_LOGICAL] == "1203"
				&& rawSensitive[C_REDACTED] == "yes",
				"LOGIN_REQ moved to a game-protocol logical value is withheld on the raw basis alone");
			ProtocolDump.Tx(1077, 2039, CredentialBody(2039, 8), true, conn, true);
			string[] alias = LastDumpCells();
			Check(alias != null && alias[C_RAW] == "2039" && alias[C_LOGICAL] == "1077" && alias[C_REDACTED] == "yes",
				"the pre-auth RX_1077=2039 login-timeout report is withheld on its enum number even when the wire says 1077");

			// Rule 9: named by neither source => unclassifiable => withheld, whatever the numbers look like.
			CaptureDir("d_unclassifiable");
			conn = ProtocolDump.NewConnectionId();
			Conf.ProtocolCaptureFullBody = true;
			ProtocolDump.Rx(60000, 60001, CredentialBody(60000, 9), false, TestIp, conn, false);
			string[] unknown = LastDumpCells();
			Check(unknown != null && unknown[C_RAWNAME] == "?" && unknown[C_LOGNAME] == "?"
				&& unknown[C_REDACTED] == "yes" && unknown[C_CAP_LEN] == "0",
				"a frame named by neither the enum nor the wire table is withheld rather than assumed harmless",
				unknown == null ? "-" : "raw_name=" + unknown[C_RAWNAME] + " logical_name=" + unknown[C_LOGNAME]);
			Check(unknown != null && unknown[C_PHASE] == "prelogin", "the pre-login phase is still recorded on an unclassifiable frame");

			// The other side of the same rule: a number named on exactly ONE basis is classifiable, so
			// the ordinary game protocol keeps full body capture. Wire 498 is in the CSV table, logical
			// 60001 is in neither.
			ResetConf();
			CaptureDir("d_onebasis");
			ProtocolDump.Rx(498, 60001, Body(64, 11), true, TestIp, ProtocolDump.NewConnectionId(), false);
			string[] one = LastDumpCells();
			Check(one != null && one[C_RAWNAME] != "?" && one[C_LOGNAME] == "?" && one[C_REDACTED] == "no"
				&& one[C_CAP_LEN] == "64",
				"a packet named on one basis only and not sensitive is still captured in full — rule 9 does not swallow the protocol",
				one == null ? "-" : "redacted=" + one[C_REDACTED] + " cap=" + one[C_CAP_LEN]);

			Check(!CaptureRedactionPolicy.IsSensitive(1077, 1077),
				"the CSV wire 1077 / enum 1077 (Anubis expedition ack) is not swept into the login set by the 2039 alias");
		}

		// --------------------------------------------------------------------------------------
		// D2. the withheld decision does not depend on the armed translation state
		// --------------------------------------------------------------------------------------
		private static void SectionRedactionUnderTranslation()
		{
			Console.WriteLine();
			Console.WriteLine("--- D2. with the Increment 24 gates open, redaction still fires in both mapping states ---");

			ResetConf();
			CaptureDir("d2_both_states");
			OpcodeRxResolver prodRx = OpcodeRxResolver.FromManifest(true);
			OpcodeTxResolver prodTx = OpcodeTxResolver.FromManifest(true);
			string conn = ProtocolDump.NewConnectionId();
			List<ushort> withheld = CaptureRedactionPolicy.SensitiveOpcodes.OrderBy(v => v).ToList();

			// The capture layer now sees the shipped, authorized translations, so "redaction still works"
			// can no longer be shown on a dormant tree only. Each credential-bearing opcode is recorded
			// twice per direction: once with the answer the shipped resolver really gives for it, and once
			// with a translation asserted on the row. The withheld decision must not move between them.
			foreach (ushort op in withheld)
			{
				bool rxUsed;
				ushort logical = prodRx.Resolve(op, out rxUsed);
				ProtocolDump.Rx(op, logical, CredentialBody(op, (byte)op), true, TestIp, conn, rxUsed);
				ProtocolDump.Rx(op, logical, CredentialBody(op, (byte)op), true, TestIp, conn, true);
				bool txUsed;
				ushort wire = prodTx.Resolve(op, out txUsed);
				ProtocolDump.Tx(op, wire, CredentialBody(op, (byte)(op + 40)), true, conn, txUsed);
				ProtocolDump.Tx(op, wire, CredentialBody(op, (byte)(op + 40)), true, conn, true);
			}

			string[] rows = Rows(DumpPath());
			Check(rows.Length == withheld.Count * 4 + 1,
				"every credential-bearing opcode was recorded in both mapping states, RX and TX",
				"rows=" + (rows.Length - 1) + " expected=" + (withheld.Count * 4));
			bool allWithheld = true;
			HashSet<string> states = new HashSet<string>();
			foreach (string line in rows.Skip(1))
			{
				string[] c = line.Split('\t');
				if (c.Length != 21 || c[C_REDACTED] != "yes" || c[C_CAP_LEN] != "0"
					|| c[C_HEX] != CaptureRedactionPolicy.RedactedBodyMarker)
				{
					allWithheld = false;
					continue;
				}
				states.Add(c[C_MAP]);
			}
			Check(allWithheld,
				"redaction fires on every one of those rows — redacted=yes, cap_len=0 and the hex cell is the marker — whatever mapping_applied says");
			Check(states.Contains("no") && states.Contains("yes") && states.Count == 2,
				"the two mapping states really were both recorded, so the check above is not one state in disguise",
				string.Join(",", states.OrderBy(s => s, StringComparer.Ordinal)));

			List<string> leaks = new List<string>();
			string sinks = SinkText();
			foreach (string secret in new[] { SecretAccount, SecretPassword, SecretKeyMaterial, SecretSessionToken })
			{
				leaks.AddRange(SecretForms(secret).Where(form => Has(sinks, form)));
			}
			ReportViolations("no account, password, key material or session token reaches any sink while the gates are open and translations are being asserted", leaks);

			// Why the states above come out the way they do: the owner's six pairs sit entirely outside the
			// audited credential set, so activation moves no login frame into or out of redaction. Read
			// from the flags, this stops being true the moment a future authorization names one.
			Check(withheld.All(op => !AuthorizationArgs.ContainsKey(AuthorizationArgs.ApprovedRx, op)
					&& !AuthorizationArgs.ContainsKey(AuthorizationArgs.ApprovedTx, op))
				&& AuthorizationArgs.ApprovedRx.Concat(AuthorizationArgs.ApprovedTx)
					.All(p => !CaptureRedactionPolicy.IsSensitive(p.Key, p.Value)),
				"the authorized pairs name no credential-bearing opcode, and no authorized pair is itself withheld by the policy");
		}

		// --------------------------------------------------------------------------------------
		// E. non-sensitive diagnostics are unchanged
		// --------------------------------------------------------------------------------------
		private static void SectionNonSensitiveUnchanged()
		{
			Console.WriteLine();
			Console.WriteLine("--- E. non-sensitive packets keep every diagnostic they had before 9J ---");

			ResetConf();
			CaptureDir("e_legacy");
			string conn = ProtocolDump.NewConnectionId();
			byte[] legacyBody = Body(300, 1);
			ProtocolDump.Rx(498, 498, legacyBody, true, TestIp, conn, false);
			string[] legacy = LastDumpCells();
			Check(legacy != null && legacy[C_REDACTED] == "no" && legacy[C_CAP_LEN] == "256"
				&& legacy[C_PKT_LEN] == "300" && legacy[C_TRUNC] == "yes"
				&& legacy[C_HEX].EndsWith("...") && legacy[C_HEX].Split('-').Length == 256,
				"the legacy 256-byte window still records a non-sensitive body and says it clipped",
				legacy == null ? "-" : "cap=" + legacy[C_CAP_LEN]);
			Check(legacy != null && legacy[C_INNER] == (legacyBody[2] | (legacyBody[3] << 8)).ToString(CultureInfo.InvariantCulture),
				"inner_raw_unresolved is still the raw little-endian read of the recorded body", legacy == null ? "-" : "inner=" + legacy[C_INNER]);

			ResetConf();
			CaptureDir("e_fullbody");
			Conf.ProtocolCaptureFullBody = true;
			conn = ProtocolDump.NewConnectionId();
			ProtocolDump.Rx(1004, 429, Body(734, 2), true, TestIp, conn, false);
			string[] full = LastDumpCells();
			Check(full != null && full[C_REDACTED] == "no" && full[C_CAP_LEN] == "734" && full[C_TRUNC] == "no"
				&& !full[C_HEX].EndsWith("..."),
				"full-body capture still records a 734-byte GAME_OPTION_SET frame end to end",
				full == null ? "-" : "cap=" + full[C_CAP_LEN]);
			Check(full != null && full[C_RAWNAME] != "?" && full[C_LOGNAME] == "eServer_GAME_OPTION_SET_REQ"
				&& full[C_MAP] == "no" && full[C_CONN] == conn && Regex.IsMatch(full[C_TS_UTC], UtcStampPattern),
				"names, the resolver decision, connection_id and timestamp_utc are unchanged on recorded rows");
			Conf.ProtocolCaptureFullBody = false;

			// The verbose marker still does what it always did for a non-sensitive packet.
			CaptureDir("e_verbose");
			File.WriteAllText(Path.GetFullPath("Logs\\Agent\\protocol_dump_verbose"), "");
			ProtocolDump.Rx(498, 498, Body(600, 3), true, TestIp, ProtocolDump.NewConnectionId(), false);
			string[] verbose = LastDumpCells();
			Check(verbose != null && verbose[C_REDACTED] == "no" && verbose[C_CAP_LEN] == "600",
				"the verbose marker still raises the window for non-sensitive packets (600 of 600 bytes)",
				verbose == null ? "-" : "cap=" + verbose[C_CAP_LEN]);

			// Live spam suppression is untouched by redaction.
			ResetConf();
			CaptureDir("e_live");
			conn = ProtocolDump.NewConnectionId();
			ProtocolDump.Rx(322, 322, Body(120, 4), true, TestIp, conn, false);
			string[] live = LastDumpCells();
			Check(live != null && live[C_REDACTED] == "no" && live[C_CAP_LEN] == "16" && live[C_TRUNC] == "yes",
				"the 16-byte live-spam window still applies to a non-sensitive frame",
				live == null ? "-" : "cap=" + live[C_CAP_LEN]);

			// TX direction, mapping tri-state and the not-recorded tokens all keep their meaning.
			CaptureDir("e_txmeta");
			conn = ProtocolDump.NewConnectionId();
			ProtocolDump.Tx(498, 498, Body(20, 5), true, conn, true);
			string[] txYes = LastDumpCells();
			ProtocolDump.Tx(498, 1478, Body(20, 6), true, conn, null);
			string[] txUnknown = LastDumpCells();
			Check(txYes != null && txYes[C_DIR] == "S->C" && txYes[C_REDACTED] == "no" && txYes[C_MAP] == "yes"
				&& txYes[C_IP] == "", "TX of a non-sensitive packet still records direction, cap and the resolver's yes");
			Check(txUnknown != null && txUnknown[C_MAP] == "unknown" && txUnknown[C_CONN] == conn
				&& txUnknown[C_REDACTED] == "no", "a caller that cannot state the decision still writes mapping_applied=unknown, not a guess");

			// Rotation and header rollover are driven by the same AddBounded path.
			CaptureDir("e_rotate");
			Conf.ProtocolDumpMaxFileBytes = 4096;
			Conf.ProtocolDumpKeepRotations = 2;
			for (int i = 0; i < 60; i++)
			{
				ProtocolDump.Rx(498, 498, Body(40, (byte)i), true, TestIp, ProtocolDump.NewConnectionId(), false);
			}
			string[] rotated = Directory.GetFiles(Path.GetDirectoryName(DumpPath()), "protocol_dump.tsv*").ToArray();
			Check(rotated.Length > 1, "bounded rotation still runs for recorded rows", "files=" + rotated.Length);
			Check(Rows(DumpPath()).Length >= 2 && Rows(DumpPath()).Skip(1).All(l => l.Split('\t')[C_REDACTED] == "no"),
				"the current file keeps the v4 header and redacted=no for every recorded row after rotation");
			Conf.ProtocolDumpMaxFileBytes = 8388608;
			Conf.ProtocolDumpKeepRotations = 4;
		}

		// --------------------------------------------------------------------------------------
		// F. secret scan over every sink of the instrument
		// --------------------------------------------------------------------------------------
		private static void SectionSecretScan()
		{
			Console.WriteLine();
			Console.WriteLine("--- F. no account, password, key material or session token reaches any sink ---");

			ResetConf();
			Conf.ProtocolCaptureFullBody = true;
			Conf.ProtocolCaptureMaxBytes = 4 * 1024 * 1024;
			CaptureDir("secret_scan");
			string conn = ProtocolDump.NewConnectionId();
			List<byte[]> frames = new List<byte[]>();
			foreach (ushort op in new ushort[] { 1, 2, 12, 13, 15, 16, 17, 18, 72, 243, 1188, 2039, 19, 10, 11, 14 })
			{
				byte[] rx = CredentialBody(op, (byte)(op & 0x7F));
				frames.Add(rx);
				ProtocolDump.Rx(op, op, rx, true, TestIp, conn, false);
				byte[] tx = CredentialBody(op, (byte)((op + 1) & 0x7F));
				frames.Add(tx);
				ProtocolDump.Tx(op, op, tx, true, conn, true);
			}
			// An unclassifiable frame on top: rule 9 must hold in the scan too.
			frames.Add(CredentialBody(60000, 12));
			ProtocolDump.Rx(60000, 60001, frames.Last(), false, TestIp, conn, false);
			ResetConf();

			string sinks = SinkText();
			List<string> leaks = new List<string>();
			foreach (string secret in new[] { SecretAccount, SecretPassword, SecretKeyMaterial, SecretSessionToken })
			{
				foreach (string form in SecretForms(secret))
				{
					if (Has(sinks, form))
					{
						leaks.Add(secret + " as " + (form.Length > 24 ? form.Substring(0, 24) + "..." : form));
					}
				}
			}
			ReportViolations("neither the account name, the password, the ECC key material nor the session token appears as text, hex or hex-digest", leaks);

			// Digests: rule 5 forbids publishing a hash of the withheld payload, because a short
			// login payload is guessable and a digest would leak as much as the body.
			List<string> digestLeaks = new List<string>();
			foreach (byte[] frame in frames)
			{
				string bodyDigest = Sha1(frame);
				string hexDigest = Sha1(Encoding.ASCII.GetBytes(BitConverter.ToString(frame)));
				if (Has(sinks, bodyDigest))
				{
					digestLeaks.Add("sha1(body) " + bodyDigest.Substring(0, 12) + "...");
				}
				if (Has(sinks, hexDigest))
				{
					digestLeaks.Add("sha1(hex) " + hexDigest.Substring(0, 12) + "...");
				}
			}
			ReportViolations("no digest of a withheld payload is written anywhere in the capture", digestLeaks);

			// No partial window either: every redacted row's hex cell must be the marker exactly.
			string[] rows = Rows(DumpPath());
			Check(rows.Skip(1).All(l => l.Split('\t')[C_HEX] == CaptureRedactionPolicy.RedactedBodyMarker),
				"not one sensitive row slipped through as a short prefix, an empty cell or a placeholder mixed into hex",
				rows.Count(l => l.Split('\t').Length == 21 && l.Split('\t')[C_REDACTED] == "yes") + " redacted rows checked");
			Check(rows.Skip(1).Count(l => l.Split('\t')[C_REDACTED] == "yes") == frames.Count,
				"the scan really covered every sensitive frame written", "rows=" + frames.Count);
		}

		// --------------------------------------------------------------------------------------
		// G. policy unit checks
		// --------------------------------------------------------------------------------------
		private static void SectionPolicyUnits()
		{
			Console.WriteLine();
			Console.WriteLine("--- G. the classifier itself ---");

			ushort[] expected = { 1, 2, 3, 4, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 72, 243, 1188, 2039 };
			List<ushort> actual = CaptureRedactionPolicy.SensitiveOpcodes.OrderBy(v => v).ToList();
			Check(actual.SequenceEqual(expected), "the withheld set is exactly the audited login / key / pre-auth opcodes",
				string.Join(",", actual));

			// Every member must be red on BOTH bases: the set is consulted on each, so a remap on one
			// side cannot hide it.
			Check(expected.All(op => CaptureRedactionPolicy.IsSensitive(op, 0) && CaptureRedactionPolicy.IsSensitive(0, op)),
				"IsSensitive fires on the raw basis alone and on the logical basis alone for every member");

			// The set is derived from the shipped enum, not copied numbers: every member must be a
			// real enum value and its name must state why it is in the set.
			Dictionary<ushort, string> enumNames = new Dictionary<ushort, string>();
			foreach (Opcodes v in Enum.GetValues(typeof(Opcodes)))
			{
				ushort n = (ushort)v;
				if (!enumNames.ContainsKey(n))
				{
					enumNames[n] = Enum.GetName(typeof(Opcodes), v);
				}
			}
			Check(expected.All(enumNames.ContainsKey), "every withheld number is a member of the shipped Opcodes enum");
			Check(!enumNames[5].Contains("LOGIN") && !CaptureRedactionPolicy.IsSensitiveNumber(5),
				"opcode 5 (the XIGNCODE hash ACK, not a credential frame) is deliberately outside the set", enumNames[5]);

			ushort[] ordinary = { 498, 429, 1203, 71, 815, 1077, 2045, 322, 699, 648, 0 };
			Check(ordinary.All(op => !CaptureRedactionPolicy.IsSensitive(op, op)),
				"game-protocol and zero numbers are not withheld — diagnostics stay usable for them",
				string.Join(",", ordinary.Where(op => CaptureRedactionPolicy.IsSensitive(op, op))));

			Check(CaptureRedactionPolicy.IsUnclassifiable(false, false), "IsUnclassifiable is true only when neither basis is named");
			Check(!CaptureRedactionPolicy.IsUnclassifiable(true, false) && !CaptureRedactionPolicy.IsUnclassifiable(false, true)
				&& !CaptureRedactionPolicy.IsUnclassifiable(true, true),
				"a name on either basis makes the frame classifiable, which is what keeps the corpus usable");

			// IsSafeToDumpSingleBasis: known and not sensitive, else withhold. Derived, not hardcoded.
			ushort[] sample = { 0, 1, 15, 18, 498, 1203, 429, 1004, 1800, 60000 };
			bool allMatch = sample.All(op => CaptureRedactionPolicy.IsSafeToDumpSingleBasis(op)
				== (op != 0 && enumNames.ContainsKey(op) && !CaptureRedactionPolicy.IsSensitiveNumber(op)));
			Check(allMatch, "IsSafeToDumpSingleBasis is exactly 'an enum-named, non-sensitive opcode' for every probed number",
				string.Join(",", sample.Where(op => CaptureRedactionPolicy.IsSafeToDumpSingleBasis(op))));
			Check(!CaptureRedactionPolicy.IsSafeToDumpSingleBasis(0),
				"opcode 0 — the case where the read itself threw and nothing was parsed — is withheld, not dumped");
			Check(!CaptureRedactionPolicy.IsSafeToDumpSingleBasis(1004) && !CaptureRedactionPolicy.IsSafeToDumpSingleBasis(1800),
				"a wire-only number the Agent enum does not name is treated as uncertain on the single-basis sink");

			Check(CaptureRedactionPolicy.RedactAccount(SecretAccount) == CaptureRedactionPolicy.RedactedAccountToken
				&& CaptureRedactionPolicy.RedactAccount("") == "-" && CaptureRedactionPolicy.RedactAccount(null) == "-",
				"RedactAccount replaces a name with a constant token and never with a digest of it");
			Check(!CaptureRedactionPolicy.RedactedAccountToken.Contains(SecretAccount),
				"the account token itself carries no identity");

			// The marker must never be mistakable for payload: it is a word, not a hex byte run.
			Check(!Regex.IsMatch(CaptureRedactionPolicy.RedactedBodyMarker, @"^[0-9A-F]{2}(-[0-9A-F]{2})*$"),
				"REDACTED is not parseable as a hex byte sequence, so a reader cannot take it for captured payload",
				CaptureRedactionPolicy.RedactedBodyMarker);
			Check(CaptureRedactionPolicy.SensitiveOpcodes.Count == expected.Length,
				"the published view of the set cannot be enlarged or shrunk by a caller",
				"count=" + CaptureRedactionPolicy.SensitiveOpcodes.Count);
		}

		// --------------------------------------------------------------------------------------
		// H. source-level sink scan of the login log paths
		// --------------------------------------------------------------------------------------
		private static void SectionSinkScan()
		{
			Console.WriteLine();
			Console.WriteLine("--- H. the other login log paths, scanned as shipped source ---");

			string loginHandle = "AgentServer/AgentServer.Packet/LoginHandle.cs";
			string ackFile = "AgentServer/AgentServer.Packet.Send/LOGIN_AUTH_ACK_THAI.cs";
			string clientConnection = "AgentServer/AgentServer.Network.Connection/ClientConnection.cs";
			string iconn = "AgentServer/LocalCommons.Network/IConnection.cs";
			string iconn2 = "AgentServer/LocalCommons.Network/IConnection2.cs";

			string[] dumpHelpers = { "BitConverter.ToString", "ByteArrayToString" };
			string[] credentialVars = { "raw", "pwBytes", "passwordArray", "candidates", "EncryptKey", "XorKey", "array", "Buffer" };

			foreach (string f in new[] { loginHandle, ackFile, iconn, iconn2 })
			{
				List<string> calls = LogCalls(Read(f));
				ReportViolations(f + ": no diagnostic call converts a buffer to hex at all",
					Violations(calls, dumpHelpers, null));
			}

			// LoginHandle: the credential locals never reach a log line; the account name only through
			// the policy token. A ".Length" read of one of them is metadata and stays allowed, so the
			// forbidden tokens are the bare locals and the key fields themselves.
			List<string> lh = LogCalls(Read(loginHandle));
			ReportViolations(loginHandle + ": no log call receives the credential locals",
				Violations(lh, new[] { "pwBytes", "passwordArray", "EncryptKey", "XorKey", "candidates", "raw", "Buffer" },
					new[] { ".Length", ".Count" }));
			List<string> bareUser = lh.Where(c => c.Contains("user:") || c.Contains("user={0}") || c.Contains("userid:")).ToList();
			ReportViolations(loginHandle + ": every login line that names a user does it through RedactAccount",
				Violations(bareUser, new[] { "text", "UserID" }, new[] { "RedactAccount" }));
			Check(Read(loginHandle).Contains("Login frame bytes={0} redacted=yes"),
				loginHandle + ": the whole-frame arrival line kept its size and dropped its bytes");
			Check(Read(loginHandle).Contains("NOTIFY_MY_UDP bytes={0} redacted=yes"),
				loginHandle + ": the pre-auth UDP notify records only its size");

			// The login ACK emitter writes the account name into the packet body, so its own log line
			// must not repeat it.
			List<string> ackCalls = LogCalls(Read(ackFile));
			ReportViolations(ackFile + ": the login ACK emitter names the account only through RedactAccount",
				Violations(ackCalls.Where(c => c.Contains("UserID") || c.Contains("user:{1}")).ToList(),
					new[] { "UserID" }, new[] { "RedactAccount" }));
			Check(Read(ackFile).Contains("CaptureRedactionPolicy.RedactAccount(UserID)"),
				ackFile + ": the result and the frame size are still logged, only the name is replaced");

			// ClientConnection: the one surviving buffer dump is the gated, single-basis sink.
			List<string> cc = LogCalls(Read(clientConnection));
			ReportViolations(clientConnection + ": no log call hex-dumps a buffer without the policy gate",
				Violations(cc, dumpHelpers, new[] { "dumpable", "propertyValue" }));
			// The audited exception: the session-lifecycle logout line names the account because the
			// operator needs to correlate a disconnect, and it is not a ProtocolDebug payload dump.
			// Exactly one such line may exist, so a new cleartext identity sink cannot slip in.
			List<string> cleartextIdentity = cc.Where(c => c.Contains("UserID") && !c.Contains("RedactAccount")).ToList();
			Check(cleartextIdentity.Count == 1 && cleartextIdentity[0].Contains("Packed logout"),
				clientConnection + ": the only unredacted account name left is the audited PackedLogout lifecycle line",
				cleartextIdentity.Count + " site(s): " + string.Join(" | ", cleartextIdentity.Select(s => s.Length > 90 ? s.Substring(0, 90) + "..." : s)));
			ReportViolations(clientConnection + ": every login-path / dispatch log call that names a user does it through RedactAccount",
				Violations(cc.Where(c => c.Contains("UserID") && !c.Contains("Packed logout")).ToList(),
					new[] { "UserID" }, new[] { "RedactAccount" }));
			string ccSrc = Read(clientConnection);
			Check(ccSrc.Contains("CaptureRedactionPolicy.IsSensitive(wire, num)"),
				clientConnection + ": the RX auth-frame dump is now gated on both numeric bases");
			Check(ccSrc.Contains("RX auth-frame raw={0} logical={1} bytes={2} redacted=yes"),
				clientConnection + ": the LOGIN_REQ hex line was replaced by numbers plus an explicit redacted flag");
			Check(ccSrc.Contains("IsSafeToDumpSingleBasis(num)"),
				clientConnection + ": the catch-all sink asks the single-basis question before it dumps anything");
			Check(ccSrc.Contains("bodyRedacted="),
				clientConnection + ": the catch-all line states whether the body it printed was withheld");
			Check(Regex.Matches(ccSrc, "BitConverter\\.ToString").Count == 0,
				clientConnection + ": no BitConverter buffer dump survives anywhere in the connection dispatch file");
			Check(!Regex.IsMatch(ccSrc, "LOGIN_REQ hex"),
				clientConnection + ": the LOGIN_REQ hex line is gone by name as well as by content");

			// The framing-error sinks in the connection scaffolding.
			foreach (string f in new[] { iconn, iconn2 })
			{
				string src = Read(f);
				Check(src.Contains("bytes=") && src.Contains("CaptureRedactionPolicy.RedactedBodyMarker"),
					f + ": the framing-error and ArgumentException lines report a byte count and the withheld marker");
				Check(src.Contains("Utility.ByteArrayToString") == false,
					f + ": the raw-buffer helper call is removed from this file entirely");
			}

			// Repo-wide: no diagnostic in the Agent server dumps a buffer outside the policy.
			List<string> ungated = new List<string>();
			foreach (string file in Directory.GetFiles(Repo("AgentServer"), "*.cs", SearchOption.AllDirectories))
			{
				string rel = file.Substring(_repoRoot.Length).TrimStart('\\', '/').Replace(Path.DirectorySeparatorChar, '/');
				if (rel.Contains("/bin/") || rel.Contains("/obj/"))
				{
					continue;
				}
				List<string> calls = LogCalls(File.ReadAllText(file, Encoding.UTF8));
				ungated.AddRange(Violations(calls, dumpHelpers, new[] { "dumpable", "propertyValue" }));
			}
			ReportViolations("repo-wide over AgentServer/**: not one log call converts a packet buffer to hex without the policy", ungated);

			// The instrument itself must not name identities.
			string dump = Read("AgentServer/AgentServer.Network/ProtocolDump.cs");
			Check(!dump.Contains("UserID") && !dump.Contains("userid") && !dump.Contains("AccountName"),
				"the instrument records no account identity in v4 either");
			Check(dump.Contains("CaptureRedactionPolicy.IsUnclassifiable"),
				"the instrument asks the fail-closed question, not only the sensitive-set question");
			Check(dump.Contains("redacted={17}") || dump.Contains("  redacted="),
				"the human-readable intercept line carries the explicit state");
		}

		// --------------------------------------------------------------------------------------
		// J. the same rule applied to the sibling servers
		// --------------------------------------------------------------------------------------
		private static void SectionSiblingSinks()
		{
			Console.WriteLine();
			Console.WriteLine("--- J. the other servers that read client bytes, scanned as shipped source ---");

			// The receive loop is copied into every server project. A framing fault in any of them prints the
			// buffer it choked on, and the first frame of any of those sockets can be a login or pre-login
			// request, so the copies get the same treatment as the Agent's own: numbers kept, bytes withheld.
			string[] framingCopies =
			{
				"CommunityAgentServer/LocalCommons.Network/IConnection.cs",
				"CommunityAgentServer/LocalCommons.Network/IConnection2.cs",
				"LoadBalanceServer/LocalCommons.Network/IConnection.cs",
				"LoadBalanceServer/LocalCommons.Network/IConnection2.cs",
				"LocalCommons/LocalCommons.Network/IConnection.cs",
				"LocalCommons/LocalCommons.Network/IConnection2.cs",
				"RelayServer/LocalCommons.Network/IConnection.cs",
				"RelayServer/LocalCommons.Network/IConnection2.cs",
				"RoomServer/LocalCommons.Network/IConnection.cs",
				"RoomServer/LocalCommons.Network/IConnection2.cs",
			};
			foreach (string f in framingCopies)
			{
				string src = Read(f);
				Check(!Has(src, "Utility.ByteArrayToString"),
					f + ": the receive loop converts no buffer to text at all");
				Check(Has(src, "Packet Length Error: offset: {0}, length: {1}, ip,:{2}, bytes={3} buffer={4} redacted=yes"),
					f + ": the length fault keeps offset/length/ip, states the size and marks the body withheld");
				Check(Has(src, "ip,:{4} bytes={5} buffer={6} redacted=yes"),
					f + ": the ArgumentException fault keeps the exception text and marks the body withheld");
			}

			// The relay's own sinks. Each one sits on the UDP path the client uses during the login window.
			string relay = "RelayServer/RelayServer.Network.Connection/ClientConnection.cs";
			string relaySrc = Read(relay);
			Check(Has(relaySrc, "Unknown UDP Packet: bytes={0}, ip:{1}, body=REDACTED, redacted=yes"),
				relay + ": a datagram the parser cannot identify is reported by size, not by bytes");
			Check(!Has(relaySrc, "Utility.ByteArrayToString"), relay + ": no buffer helper is left in the relay connection file");

			string intercept = "RelayServer/RelayServer.Network/UdpIntercept.cs";
			string interceptSrc = Read(intercept);
			Check(Has(interceptSrc, "string hex = len > 0 ? RedactedBody : \"-\";"),
				intercept + ": the intercept file writes the marker where the hex used to be");
			Check(Has(interceptSrc, "  redacted=yes\\r\\n"),
				intercept + ": every intercept line carries the explicit state");
			Check(!Has(interceptSrc, "BitConverter.ToString"),
				intercept + ": the intercept file turns no bytes into text any more");

			string rawHost = "RelayServer/RelayServer/RawUdpHost.cs";
			string honeypot = "RelayServer/RelayServer/UdpHoneypot.cs";
			foreach (string f in new[] { rawHost, honeypot })
			{
				string src = Read(f);
				Check(Has(src, "body=REDACTED redacted=yes"),
					f + ": the raw datagram sink states the size and the withheld body in both the file and the log");
				Check(!Has(src, "BitConverter.ToString"),
					f + ": no datagram bytes reach Logs\\Relay\\udp.txt");
			}

			// The community server: its first frames are the community login (version + nickname).
			string cmIntercept = "CommunityAgentServer/CommunityAgentServer.Network/CmIntercept.cs";
			string cmInterceptSrc = Read(cmIntercept);
			Check(Has(cmInterceptSrc, "string hex = len > 0 ? RedactedBody : \"-\";"),
				cmIntercept + ": the CMA intercept file writes the marker, not the body");
			Check(Has(cmInterceptSrc, "op={2}  len={3}  redacted=yes"),
				cmIntercept + ": the classified CMA line keeps opcode and length and states the state");
			Check(Has(cmInterceptSrc, "RAW  claimedLen={1}  redacted=yes"),
				cmIntercept + ": the unframed RAW line states the state too, because it is the least classifiable");
			Check(!Has(cmInterceptSrc, "BitConverter.ToString"),
				cmIntercept + ": the CMA intercept file turns no bytes into text any more");

			string cmConn = "CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs";
			string cmConnSrc = Read(cmConn);
			Check(Has(cmConnSrc, "Unhandle opcode: {0:X2} | bytes={1}, ip:{2}, body=REDACTED, redacted=yes"),
				cmConn + ": an opcode this switch does not know is recorded by number and size only");
			Check(Has(cmConnSrc, "Packet Receive Error:{0}, HeadLength:{1}, bytes={2}, body=REDACTED, redacted=yes"),
				cmConn + ": the datagram receive fault keeps the head length and drops the buffer");

			string cmCommon = "CommunityAgentServer/CommunityAgentServer.Packet/CommonHandle.cs";
			Check(Has(Read(cmCommon), "Handle_0x06 Error:{0} bytes={1} redacted=yes"),
				cmCommon + ": the friend-payload fault reports the exception text and the size, not the bytes");

			// The load balancer sees the pre-login hash-check channel, so an unclassified frame there is the
			// client hash itself.
			string lb = "LoadBalanceServer/LoadBalanceServer.Network.Conn/ClientConnection.cs";
			string lbSrc = Read(lb);
			Check(Has(lbSrc, "Unhandle opcode: {0} bytes={1}, ip:{2} redacted=yes"),
				lb + ": the hash-check channel records the opcode it could not classify and its size");
			Check(Has(lbSrc, "short opcode = packetReader.ReadLEInt16();"),
				lb + ": the opcode is now identified instead of being printed as a hex blob");
			Check(!Has(lbSrc, "Utility.ByteArrayToString"),
				lb + ": no buffer helper is left in the load balancer connection file");

			// The room server: post-login frames, but the two farm-craft lines printed the whole decrypted
			// room buffer on every frame and were not even behind the debug switch.
			string room = "RoomServer/RoomServer/AgentServer.cs";
			string roomSrc = Read(room);
			Check(Has(roomSrc, "farmcraft sub={0} bytes={1} redacted=yes"),
				room + ": the farm-craft dispatch keeps the sub-opcode and the size, not the bytes");
			Check(Has(roomSrc, "farm room opcode: {0} bytes={1} redacted=yes"),
				room + ": an unknown farm sub-opcode is treated as unclassified, which means withheld");
			Check(!Has(roomSrc, "Utility.ByteArrayToString"),
				room + ": no buffer helper is left in the room dispatch file");

			// What is deliberately still recorded: the relay's own ACK frames. These are bodies this server
			// compiles itself (handshake constants plus the peer address and session number that the same line
			// already prints as metadata), never client credentials, and their exact bytes are what a lobby
			// framing bug is diagnosed from. The count is pinned so a new ACK dump cannot join silently.
			string udpHandle = "RelayServer/RelayServer.Network.Packet/UDPHandle.cs";
			string udpSrc = Read(udpHandle);
			int ackDumps = Regex.Matches(udpSrc, "BitConverter\\.ToString\\(ack\\)").Count;
			Check(ackDumps == 4,
				udpHandle + ": exactly the four audited server-generated relay ACK frames are still hex-dumped",
				"count=" + ackDumps);
			Check(Regex.Matches(udpSrc, "Log\\.Information\\(.Send e[^,]*bytes=\\{2\\} \\{3\\}").Count == 4,
				udpHandle + ": every retained hex dump is a Send e*ACK line, not a received client frame");
			Check(Has(udpSrc, "ConnectUser Error:{0}, bytes={1}, body=REDACTED, redacted=yes"),
				udpHandle + ": the one relay sink that handles an opaque client blob is withheld");

			// The whole-repository inventory. Every expression that turns bytes into text is either inside the
			// gated instrument, inside the gated catch-all, or on this list with a reason. A new dump site in
			// any shipped server makes this check red, which is the point: the audit cannot go stale quietly.
			Dictionary<string, int> allowed = new Dictionary<string, int>
			{
				// the capture instrument itself, and only after the policy has said the packet is not sensitive
				{ "AgentServer/AgentServer.Network/ProtocolDump.cs", 1 },
				// the dispatch catch-all, gated on the single-basis question
				{ "AgentServer/AgentServer.Network.Connection/ClientConnection.cs", 1 },
				// three character-colour bytes bound as SQL parameters — a database value, not a diagnostic log
				{ "AgentServer/AgentServer.Packet/DyeingHandle.cs", 3 },
				// the anti-cheat file digest manifest: hashes of the server's own binaries on disk. The
				// XIGNCODE/anti-cheat area is out of bounds for this task and no login payload is read here.
				{ "AgentServer/AgentServer.XignCode/XignCodeRuntime.cs", 1 },
				// the four audited server-generated relay ACK frames, above
				{ "RelayServer/RelayServer.Network.Packet/UDPHandle.cs", 4 },
			};
			List<string> surprises = new List<string>();
			List<string> missing = new List<string>();
			HashSet<string> seen = new HashSet<string>();
			foreach (string project in new[] { "AgentServer", "CommunityAgentServer", "LoadBalanceServer", "LocalCommons", "RelayServer", "RoomServer", "TRServerSetup" })
			{
				string root = Repo(project);
				if (!Directory.Exists(root))
				{
					continue;
				}
				foreach (string file in Directory.GetFiles(root, "*.cs", SearchOption.AllDirectories))
				{
					string rel = file.Substring(_repoRoot.Length).TrimStart('\\', '/').Replace(Path.DirectorySeparatorChar, '/');
					if (rel.Contains("/bin/") || rel.Contains("/obj/"))
					{
						continue;
					}
					string[] lines = File.ReadAllLines(Src(rel), Encoding.UTF8);
					int hits = 0;
					foreach (string line in lines)
					{
						if (line.Contains("string ByteArrayToString(byte"))
						{
							continue; // the helper's own declaration, not a use
						}
						hits += Regex.Matches(line, "BitConverter\\.ToString\\(|ByteArrayToString\\(").Count;
					}
					if (hits == 0)
					{
						continue;
					}
					seen.Add(rel);
					int want;
					if (!allowed.TryGetValue(rel, out want) || want != hits)
					{
						surprises.Add(rel + " has " + hits + " byte-to-text expression(s)");
					}
				}
			}
			foreach (string rel in allowed.Keys)
			{
				if (!seen.Contains(rel))
				{
					missing.Add(rel);
				}
			}
			Check(surprises.Count == 0 && missing.Count == 0,
				"the byte-to-text inventory across all seven shipped projects is exactly the audited list: nothing new dumps bytes, nothing on the list disappeared",
				"allowed files=" + allowed.Count + ", unexpected=" + surprises.Count + ", vanished=" + missing.Count);
			foreach (string s in surprises.Take(6))
			{
				Console.WriteLine("      unexpected: " + s);
			}
			foreach (string s in missing.Take(6))
			{
				Console.WriteLine("      vanished:   " + s);
			}

			// Redaction must not have cost the sibling servers their diagnostics: the lines above still carry
			// the fault numbers, and the debug switch still decides whether the relay/intercept files are
			// written at all.
			Check(Has(interceptSrc, "if (!Conf.ProtocolDebug)"),
				intercept + ": the relay intercept sink is still behind the same debug switch");
			Check(Has(Read("CommunityAgentServer/CommunityAgentServer.Network/CmIntercept.cs"), "if (!Conf.ProtocolDebug)"),
				cmIntercept + ": the CMA intercept sink is still behind the same debug switch");
		}

		// --------------------------------------------------------------------------------------
		// I. schema v4, 9I fields, the authorized activation boundary
		// --------------------------------------------------------------------------------------
		private static void SectionSchemaAndDormancy()
		{
			Console.WriteLine();
			Console.WriteLine("--- I. schema v4 keeps every 9I field, and 9J opens nothing ---");

			ResetConf();
			CaptureDir("i_schema");
			string conn = ProtocolDump.NewConnectionId();
			ProtocolDump.Rx(15, 15, CredentialBody(15, 1), true, TestIp, conn, false);
			ProtocolDump.Rx(498, 498, Body(30, 2), true, TestIp, conn, false);
			string[] header = Rows(DumpPath())[0].Split('\t');
			string[] seenHeader = Rows(SeenPath())[0].Split('\t');
			Check(header.Length == 21 && seenHeader.Length == 14, "v4 widths unchanged: 21 dump columns, 14 seen columns");
			Check(header[C_REDACTED] == "redacted" && seenHeader[S_REDACTED] == "redacted",
				"the appended column is named redacted at the end of both files");
			string[] v3Prefix = ("time\tdir\tphase\traw_opcode\traw_name\traw_name_evidence\tlogical_opcode\tlogical_name\tlogical_name_evidence\tmapping_applied\tscope\tpkt_len\tcap_len\ttruncated\tflag\tip\tinner_raw_unresolved\thex\ttimestamp_utc\tconnection_id").Split('\t');
			Check(v3Prefix.Select((c, i) => header[i] == c).All(x => x),
				"every 9I column keeps its name and position: 9J only appends, it does not renumber");
			string[] v3Seen = ("first\tdir\traw_opcode\traw_name\traw_name_evidence\tlogical_opcode\tlogical_name\tlogical_name_evidence\tmapping_applied\tpkt_len\tflag\ttimestamp_utc\tconnection_id").Split('\t');
			Check(v3Seen.Select((c, i) => seenHeader[i] == c).All(x => x),
				"the seen file's 9I columns keep their names and positions; redacted is only appended");
			string[] rec = LastDumpCells();
			Check(rec != null && rec[C_TS_UTC].Length == 24 && rec[C_CONN] == conn && rec[C_MAP] == "no"
				&& rec[C_REDACTED] == "no",
				"a recorded row still carries the full 9I provenance triple");

			// The activation state is Increment 24's, not 9J's: the redaction work is a logging change
			// only, so what this suite insists on is that the shipped state is still EXACTLY the
			// authorized one — gates as the authorization sets them, the approval lists equal to the
			// authorized pairs, and descriptor permission on the authorized rows and no others. "All
			// empty and off" was the dormant tree's shape and would now pass a widened set.
			Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate
				&& Conf.EnableTxTranslation == AuthorizationArgs.TxGate
				&& AuthorizationArgs.RxGate && AuthorizationArgs.TxGate,
				"EnableRxTranslation / EnableTxTranslation are ON, as the authorization sets them",
				"rx=" + Conf.EnableRxTranslation + " tx=" + Conf.EnableTxTranslation);
			Check(Conf.ProtocolCaptureFullBody == false, "ProtocolCaptureFullBody is still off by default");
			Check(Conf.ProtocolCaptureMaxBytes == 65536, "the capture cap default is unchanged at 65536");
			Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
				&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
				"the shipped approval lists are exactly the pairs the owner authorized, and nothing was approved while fixing the logging defect",
				"rx=" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries)
					+ " tx=" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries));
			List<string> permittedRows = LoginPathRegister.All.Where(d => d.ActivationPermission)
				.Select(d => d.Direction + ":" + d.RawWire + ":" + d.Logical).ToList();
			permittedRows.Sort(StringComparer.Ordinal);
			Check(LoginPathRegister.All.Count == 28 + AuthorizationArgs.AdditionsRx.Count + AuthorizationArgs.AdditionsTx.Count
				&& permittedRows.Count == AuthorizationArgs.Permitted.Count
				&& string.Join(" ", permittedRows.ToArray()) == AuthorizationArgs.PermittedText(),
				"the register holds its baseline population plus exactly the authorized additions, with activation permission on the authorized rows only",
				"count=" + LoginPathRegister.All.Count + " permitted=" + string.Join(" ", permittedRows.ToArray()));
			string table = Read("AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs");
			Check(Regex.Matches(table, "new Entry\\(\"").Count == 735, "the runtime manifest is still 735 rows");

			// DG-03: the chain guard that 9D froze is untouched by the redaction work.
			bool chainThrew = false;
			try
			{
				new OpcodeTxResolver(true, new[]
				{
					new KeyValuePair<ushort, ushort>(1555, 71),
					new KeyValuePair<ushort, ushort>(71, 914)
				});
			}
			catch (ArgumentException)
			{
				chainThrew = true;
			}
			Check(chainThrew, "DG-03 still refuses the {1555 -> 71, 71 -> 914} TX chain");
			bool rxChainThrew = false;
			try
			{
				new OpcodeRxResolver(true, new[]
				{
					new KeyValuePair<ushort, ushort>(1800, 1203),
					new KeyValuePair<ushort, ushort>(1203, 819)
				});
			}
			catch (ArgumentException)
			{
				rxChainThrew = true;
			}
			Check(rxChainThrew, "the RX chain guard is likewise still armed");

			int productionFactory = 0;
			foreach (string file in Directory.GetFiles(Repo("AgentServer"), "*.cs", SearchOption.AllDirectories))
			{
				string rel = file.Substring(_repoRoot.Length).TrimStart('\\', '/').Replace(Path.DirectorySeparatorChar, '/');
				if (rel.Contains("/bin/") || rel.Contains("/obj/") || rel.Contains("Structuring.Opcode/Activation")
					|| rel.Contains("OperatorActivationAuthorization"))
				{
					continue;
				}
				if (File.ReadAllText(file, Encoding.UTF8).Contains("ActivationFactory."))
				{
					productionFactory++;
					Console.WriteLine("      factory reference in " + rel);
				}
			}
			Check(productionFactory == 0, "no production call site for the activation factory was added", "files=" + productionFactory);
			string policy = Read("AgentServer/AgentServer.Network/CaptureRedactionPolicy.cs");
			Check(!policy.Contains("R187237OpcodeTable") && !policy.Contains("ActivationFactory") && !policy.Contains("Resolve("),
				"the classifier reads only the shipped enum: it does not consult a mapping table or open a gate");
			Check(Regex.Matches(policy, "new ushort\\[|new int\\[").Count == 0,
				"the withheld set is derived from the enum, not hard-coded as a copied number array");
		}

		private static int Main(string[] args)
		{
			// Increment 24: this suite judges the redaction layer against the owner's authorization, and
			// the authorization is handed to it rather than copied into it. Absent or malformed flags
			// fail the run closed instead of falling back to the old "nothing is approved, both gates
			// off" expectation the armed tree has stopped matching.
			AuthorizationArgs.Parse(args);
			if (!AuthorizationArgs.Present)
			{
				Console.WriteLine("FAIL " + AuthorizationArgs.AbsentReason());
				Console.WriteLine("0/1 increment-9J redaction checks passed");
				return 1;
			}
			_repoRoot = Directory.GetCurrentDirectory();
			Console.WriteLine("Task 12 Increment 9J — sensitive capture redaction acceptance");
			Console.WriteLine("repo root: " + _repoRoot);
			// Touch the instrument while the CWD is still the repo root so the wire-name table loads
			// from tools/trgame_client_opcodes.tsv, exactly as it does in production.
			Console.WriteLine("wire name table rows: " + ProtocolDump.NameTableRowCount);
			try
			{
				SectionSensitiveRx();
				SectionSensitiveTx();
				SectionOptInsCannotOverride();
				SectionClassificationRobustness();
				SectionRedactionUnderTranslation();
				SectionNonSensitiveUnchanged();
				SectionSecretScan();
				SectionPolicyUnits();
				SectionSinkScan();
				SectionSchemaAndDormancy();
				SectionSiblingSinks();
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
			Console.WriteLine(_passed + "/" + (_passed + _failed) + " increment-9J redaction checks passed");
			return _failed == 0 ? 0 : 1;
		}
	}
}

using System;
using System.Collections.Generic;
using AgentServer.Structuring.Opcode;

namespace AgentServer.Network
{
	/// <summary>
	/// Task 12 Increment 9J (H-5): the single fail-closed classifier that decides whether a packet
	/// BODY may reach a diagnostic sink at all.
	///
	/// It answers one question — is this packet part of the credential / authentication / key
	/// exchange / session material of the login path — and every diagnostic sink asks it the same
	/// way, so a body cannot leak through a path that forgot to check. Metadata (opcode numbers,
	/// names, lengths, direction, phase, provenance) is always still recordable; only the body is
	/// withheld, which is what keeps protocol diagnostics and Full Body Capture usable for the
	/// rest of the protocol.
	///
	/// Membership is derived from the shipped Opcodes enum, never from a hand-copied number list:
	///   * group 1 — the member NAME states the role (login request/response, ECC session-key
	///     exchange, client hash check, pre-auth connection handshake, login-state notification).
	///     Each of these carries account name, password material, key material or a login response
	///     on the handler evidence in the 9J report;
	///   * group 2 — members that arrive inside the pre-authentication window and whose body this
	///     server never parses, so the payload cannot be classified. Spec rule 9 makes the
	///     unclassifiable case redact rather than record.
	///
	/// Both numeric bases are tested (raw wire AND logical), so a resolver remap on either side
	/// cannot move a login packet out of the redacted set by changing one of its two numbers.
	/// </summary>
	public static class CaptureRedactionPolicy
	{
		/// <summary>
		/// Written in place of hex for a redacted body. It is a word, not hex, and it is never
		/// interleaved with hex bytes, so no reader can mistake it for captured payload.
		/// </summary>
		public const string RedactedBodyMarker = "REDACTED";

		/// <summary>
		/// Stands in for an account name inside a login-path diagnostic line. It is a constant, so
		/// no digest of the name is ever published — a hash of an account name is guessable and
		/// would leak as much as the name.
		/// </summary>
		public const string RedactedAccountToken = "<redacted>";

		/// <summary>
		/// Name fragments that state a credential / auth / key / session role on the login path.
		/// Matched against the enum member name, which is the shipped, auditable identity of the
		/// opcode's purpose.
		/// </summary>
		private static readonly string[] SensitiveNameFragments =
		{
			"LOGIN",              // 1 2 3 4 15 16 72 243 — login req/ack, auth req/ack, login-state
			"ECC",                // 17 18 — ECC session key exchange
			"SESSIONKEY",         // 17 18 — same pair, named on the key-exchange half
			"CLIENT_HASH_CHECK",  // 12 13 — pre-authentication client hash exchange
			"USER_CONNECTION_POSSIBLE", // 14 — pre-authentication connection handshake
			"NOTIFY_MY_UDP",      // 8 9 — client UDP blob accepted before authentication
		};

		/// <summary>
		/// Group 2: reached during the pre-authentication window, body never parsed by this server
		/// (no reader in the handler, or no handler at all), so its contents cannot be classified.
		/// </summary>
		private static readonly string[] UnclassifiablePreAuthNames =
		{
			"eServer_I_AM_COMPLETE_FULL_CONNECTION", // 10 — whitelisted pre-auth, dispatch reads nothing
			"eServer_DUMMY_11",                      // 11 — declared, never named or parsed
			"eServer_PRELOGIN_19",                   // 19 — whitelisted pre-auth, no dispatch case
			"eServer_PRELOGIN_1188",                 // 1188 — whitelisted pre-auth, no dispatch case
			"eServer_RX_1077",                       // 2039 — whitelisted pre-auth, case ignores the body
		};

		/// <summary>
		/// Every opcode number the shipped enum names, used as the classifiable set. Declared before
		/// Sensitive because static initializers run in declaration order and Build() fills it.
		/// </summary>
		private static readonly HashSet<ushort> Known = new HashSet<ushort>();

		private static readonly HashSet<ushort> Sensitive = Build();

		private static HashSet<ushort> Build()
		{
			HashSet<ushort> set = new HashSet<ushort>();
			foreach (Opcodes value in Enum.GetValues(typeof(Opcodes)))
			{
				ushort number = (ushort)value;
				Known.Add(number);
				string name = Enum.GetName(typeof(Opcodes), value);
				if (name == null)
				{
					continue;
				}
				foreach (string fragment in SensitiveNameFragments)
				{
					if (name.IndexOf(fragment, StringComparison.Ordinal) >= 0)
					{
						set.Add(number);
						break;
					}
				}
				foreach (string explicitName in UnclassifiablePreAuthNames)
				{
					if (string.Equals(name, explicitName, StringComparison.Ordinal))
					{
						set.Add(number);
					}
				}
			}
			return set;
		}

		/// <summary>Every opcode number whose body is withheld from diagnostics.</summary>
		public static IReadOnlyCollection<ushort> SensitiveOpcodes
		{
			get { return Sensitive; }
		}

		public static bool IsSensitiveNumber(ushort opcode)
		{
			return Sensitive.Contains(opcode);
		}

		/// <summary>
		/// The classification a diagnostic sink must consult before it writes a body. Passing BOTH
		/// bases is what makes a remap unable to bypass redaction; the two are checked
		/// independently because a caller may only reliably know one of them.
		/// </summary>
		public static bool IsSensitive(ushort rawWire, ushort logical)
		{
			return Sensitive.Contains(rawWire) || Sensitive.Contains(logical);
		}

		/// <summary>
		/// Fail-closed half of the decision (spec rule 9): a frame is unclassifiable when NEITHER of
		/// its two numeric bases is named by any shipped naming source — not the Agent Opcodes enum
		/// and not the client CSV-derived wire table. Nothing is known about such a payload, so it
		/// is treated as sensitive rather than assumed harmless; assuming "not a login request,
		/// therefore safe" is exactly the inference this rule forbids. A number that IS named on
		/// either basis is classifiable, which keeps body capture working for the ordinary game
		/// protocol and for the still-unmapped client wires that the evidence campaign needs.
		/// rawNamed / logicalNamed are the lookup results the caller already has, so this never
		/// re-reads a table or re-derives a name from a number.
		/// </summary>
		public static bool IsUnclassifiable(bool rawNamed, bool logicalNamed)
		{
			return !rawNamed && !logicalNamed;
		}

		/// <summary>
		/// Sink-side helper for a diagnostic path that holds only ONE numeric basis — an error
		/// handler that caught before the wire/logical split was made. The body may be dumped only
		/// when that number is a member of the shipped enum, so its role is known, and is not
		/// sensitive. 0 (the read itself threw, nothing was parsed) and any unnamed number are the
		/// uncertain case and redact.
		/// </summary>
		public static bool IsSafeToDumpSingleBasis(ushort opcode)
		{
			return opcode != 0 && Known.Contains(opcode) && !Sensitive.Contains(opcode);
		}

		/// <summary>
		/// The account name for a login-path diagnostic line: the constant token, or "" when the
		/// caller had no name to begin with. Non-login diagnostics keep naming the account.
		/// </summary>
		public static string RedactAccount(string account)
		{
			return string.IsNullOrEmpty(account) ? "-" : RedactedAccountToken;
		}
	}
}

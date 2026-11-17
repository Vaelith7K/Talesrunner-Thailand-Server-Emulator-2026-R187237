using System;
using System.Collections.Generic;
using System.Linq;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12 Increment 9C (DG-01 first half, ADR-12-3) — how a protocol namespace's numbers
	/// actually reach a reader. The value is the <em>surface</em> the number travels on, which is
	/// what decides which transport constraints apply; it is never inferred from the namespace string.
	/// </summary>
	public enum ProtocolTransport
	{
		/// <summary>First Int16 field of a packet on that process's own client socket.</summary>
		ClientWire,
		/// <summary>Read from inside another packet's body, so the socket ceiling does not govern it.</summary>
		WrappedPayloadSelector,
		/// <summary>Envelope opcode of a server-to-server packet (Agent &lt;-&gt; Room).</summary>
		InterServerEnvelope,
		/// <summary>Selector inside the compiled Akka envelope (NetMsg POCO), not a socket opcode.</summary>
		CompiledActorSelector,
		/// <summary>Source does not establish the surface.</summary>
		Unknown,
	}

	/// <summary>
	/// One registered protocol namespace. Every field is a fact read out of a declaration or a call
	/// site; where source does not establish one, the field says UNKNOWN and admission fails closed
	/// (<see cref="ProtocolDomainValidator"/>) instead of guessing. Nothing here is used by the
	/// runtime resolvers.
	/// </summary>
	public sealed class ProtocolNamespaceEntry
	{
		/// <summary>Stable identity: the declaring type's full name. Two aliases never differ in meaning.</summary>
		public string Id { get; internal set; }
		/// <summary>Strings this workspace already uses for the namespace; each binds to exactly one Id.</summary>
		public string[] Aliases { get; internal set; }
		/// <summary>Primary declaration file, repo-relative, with the declaration line.</summary>
		public string SourceArtifact { get; internal set; }
		/// <summary>Additional declarations of the same logical namespace (duplicated copies).</summary>
		public string[] DuplicateDeclarations { get; internal set; }
		public string OwningProcess { get; internal set; }
		public ProtocolTransport Transport { get; internal set; }
		/// <summary>CIL underlying type of the enum: the capacity it can encode.</summary>
		public string UnderlyingType { get; internal set; }
		public long RepresentableMin { get; internal set; }
		public long RepresentableMax { get; internal set; }
		/// <summary>Smallest / largest value actually declared by the enum. -1 when not established.</summary>
		public long DeclaredMin { get; internal set; }
		public long DeclaredMax { get; internal set; }
		/// <summary>Declared member count; -1 when not established.</summary>
		public int MemberCount { get; internal set; }
		/// <summary>RX ceiling for this surface: the number must be below it. -1 when not proven.</summary>
		public long WireCeilingExclusive { get; internal set; }
		/// <summary>Upper bound for a value this surface writes through PacketWriter.WriteOP. -1 when not proven.</summary>
		public long SignedWriteMax { get; internal set; }
		/// <summary>Prefix pattern the declared member names share; verified against the declaration by the 9C suite.</summary>
		public string NamePattern { get; internal set; }
		public string EvidenceRef { get; internal set; }

		/// <summary>True when source established every numeric fact this namespace needs.</summary>
		public bool DomainKnown =>
			!string.Equals(UnderlyingType, ProtocolNamespaceRegistry.UNKNOWN, StringComparison.Ordinal)
			&& MemberCount >= 0;

		public bool IsOuterClientProtocol => Id == ProtocolNamespaceRegistry.OuterId;

		public bool Matches(string value)
		{
			if (string.IsNullOrEmpty(value)) return false;
			if (string.Equals(Id, value, StringComparison.Ordinal)) return true;
			return Aliases != null && Aliases.Any(a => string.Equals(a, value, StringComparison.Ordinal));
		}

		public override string ToString() { return Id; }
	}

	/// <summary>
	/// Task 12 Increment 9C (DG-01 first half) — the authoritative list of protocol namespaces.
	///
	/// Before this file, a namespace was a free-form string: the scope test was
	/// <c>d.Namespace == @namespace</c> and any plausible-looking but unregistered string silently
	/// invented a new scope. The registry replaces that with a declared identity, so the catalog can
	/// tell "a different real namespace" from "a typo nobody ever declared" — and it says so with a
	/// named error instead of an invented scope.
	///
	/// This is the single definition the admission catalog and the offline tools are required to share
	/// (ADR-12-3 plan step 3): <c>tools/namespace_registry.js</c> parses the rows below rather than
	/// keeping its own copy, and the 9C suite cross-checks the parsed rows against this compiled list.
	///
	/// Ownership is recorded, not enforced: who authors a number is DG-02's half that ADR-12-4 defers
	/// until the multi-unit data model exists.
	/// </summary>
	public static class ProtocolNamespaceRegistry
	{
		public const string UNKNOWN = "UNKNOWN";

		/// <summary>The outer client protocol namespace the login register and manifest claim.</summary>
		public const string OuterId = "AgentServer.Structuring.Opcode.Opcodes";
		public const string OuterAlias = "OuterGameProtocol";

		private static readonly ProtocolNamespaceEntry[] Entries = Build();

		private static ProtocolNamespaceEntry[] Build()
		{
			return new[]
			{
				// --- outer client protocol: the only surface the 8192 RX gate governs ---
				Ns("AgentServer.Structuring.Opcode.Opcodes", OuterAlias + "|Opcodes", "AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:9",
					new[] { "RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs:9" }, "AgentServer",
					ProtocolTransport.ClientWire, "System.Int32", -2147483648L, 2147483647L, 1L, 2572L, 757,
					8192L, 32767L, "^eServer_|^eRoom_",
					"Opcodes.cs:9-765; read as the first Int16 at AgentServer.Network.Connection/ClientConnection.cs:423, dispatch at :216/:231; RX ceiling >=8192 dropped+disconnected at :440; written through PacketWriter.WriteOP Convert.ToInt16 at LocalCommons.Network/PacketWriter.cs:144-148; workspace alias LoginPathRegister.cs:19; duplicate Room copy aligned in Increment 7"),
				// --- Room inner opcode surface (Agent holds a byte-identical duplicate copy) ---
				Ns("RoomServer.Structuring.Opcode.RoomOpcodes", "RoomOpcodes|eRoom", "RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs:9",
					new[] { "AgentServer/AgentServer.Structuring.Opcode/RoomOpcodes.cs:9" }, "RoomServer",
					ProtocolTransport.WrappedPayloadSelector, "System.Int32", -2147483648L, 2147483647L, 53L, 2305L, 266,
					-1L, -1L, "^eRoom_|^eRoomProtocol_|^eServer_",
					"RoomOpcodes.cs:9-275 (both copies, 266 members, min 53 max 2305, [Flags], verified equal by the 9C suite); the member shapes are NOT a namespace proof - this enum also declares eRoomProtocol_WRAP=970 (:11) and eServer_FARM_CRAFT_PROTOCOL=2166 (:235), while the outer Opcodes enum declares seven eRoom_* members (Opcodes.cs:712-758); carried as the inner value after the 10017 envelope, eRoom_CHANGE_USER_ACTIVE_ITEMS.cs:12-43 and RoomServer/RoomServer.cs:567-570; no socket ceiling proven for this surface"),
				// --- Agent <-> Room inter-server envelope ---
				Ns("TRCommon.Protocol.eRoomAgentProtocol", "eRoomAgentProtocol", "AgentServer/TRCommon.Protocol/eRoomAgentProtocol.cs:3",
					new[] { "RoomServer/TRCommon.Protocol/eRoomAgentProtocol.cs:3" }, "AgentServer|RoomServer",
					ProtocolTransport.InterServerEnvelope, "System.Int32", -2147483648L, 2147483647L, 311L, 10311L, 313,
					-1L, 32767L, "^eRoomAgentProtocol_",
					"eRoomAgentProtocol.cs:3-316 declared twice (same type name in both trees); WRAP_ROOM_REQ=10017 written at AgentServer.Packet.RoomServer/eRoom_CHANGE_USER_ACTIVE_ITEMS.cs:12 via WriteOP; the >=8192 client gate at AgentServer Network Connection/ClientConnection.cs:440 does NOT govern this surface, so 10017 is legal here and illegal as a client wire"),
				// --- compiled Room-message selectors (byte-backed, shipped only as a binary) ---
				Ns("NetMsg.Room.RMProtocol", "RMProtocol", "packages/NetMsg.dll",
					null, "AgentServer|RoomServer",
					ProtocolTransport.CompiledActorSelector, "System.Byte", 0L, 255L, 1L, 39L, 39,
					-1L, -1L, "^RM_|^AG_TO_RM_",
					"packages/NetMsg.dll (no source in this workspace): byte underlying, 39 members, declared min 1 max 39, read via Enum.GetUnderlyingType/GetValues by tools/tests/ProtocolSurfaceAcceptance.cs:57-63 and Increment7RoomAlignmentAndCaptureReadiness.cs:281; selectors dispatched at AgentServer/AgentServer/RoomServer.cs:79-99, written by AgentServer.Packet.RoomServer/AG_TO_RM_TO_User.cs:10"),
				// --- Community agent server's own client socket ---
				Ns("CommunityAgentServer.Structuring.Opcode.eCommunityAgentOpcode", "eCommunityAgentOpcode", "CommunityAgentServer/CommunityAgentServer.Structuring.Opcode/eCommunityAgentOpcode.cs:3",
					null, "CommunityAgentServer",
					ProtocolTransport.ClientWire, "System.Int16", -32768L, 32767L, 0L, 18L, 12,
					-1L, -1L, "^[A-Z][A-Z0-9_]*$",
					"eCommunityAgentOpcode.cs:3-16 (short underlying, 12 members, 0..18, FORWARD_ONE_REQ and FORWARD_ONE_ACK share 7); read as the first Int16 at CommunityAgentServer.Network.C/ClientConnection.cs:157-179; no >=8192 gate exists in that process (grep 8192 matches only the Agent socket and unrelated Room constants)"),
				// --- the opaque payload INSIDE the Community forward: namespace never established ---
				Ns("CommunityAgentServer.Structuring.Opcode.eCommunityAgentOpcode.Inner", "eCommunityAgentOpcode.Inner", "UNKNOWN",
					null, "UNKNOWN",
					ProtocolTransport.Unknown, UNKNOWN, long.MinValue, long.MaxValue, -1L, -1L, -1,
					-1L, -1L, UNKNOWN,
					"UNKNOWN by source: CommonHandle.cs:102,120-122 forward literals 7/8/18 through the body without naming a namespace or a width (Increment 6 report B-09), so nothing here is claimed and admission fails closed"),
				// --- load balancer's own two-value client socket ---
				Ns("LoadBalanceServer.Structuring.Opcode.LBSOpcodes", "LBSOpcodes", "LoadBalanceServer/LoadBalanceServer.Structuring.Opcode/LBSOpcodes.cs:3",
					null, "LoadBalanceServer",
					ProtocolTransport.ClientWire, "System.Int16", -32768L, 32767L, 1L, 2L, 2,
					-1L, -1L, "^HASH_CHECK_",
					"LBSOpcodes.cs:3-7 (short, exactly HASH_CHECK_REQ=1 / HASH_CHECK_ACK=2); compared against the first Int16 at LoadBalanceServer.Network.Conn/ClientConnection.cs:77 and written through WriteOP in LoadBalanceServer.Packet.Send/HashCheckOK.cs:11; own port from bin/settings.ini:7 LoadBalanceServerPort=9500"),
				// --- relay server surface ---
				Ns("RelayServer.Structuring.Opcode.Opcodes", "RelayOpcodes", "RelayServer/RelayServer.Structuring.Opcode/Opcodes.cs:6",
					null, "RelayServer",
					ProtocolTransport.ClientWire, "System.Int32", -2147483648L, 2147483647L, 21L, 39L, 10,
					-1L, -1L, "^eRelayServer_|^eUDPProtocol_",
					"RelayServer.Structuring.Opcode/Opcodes.cs:6-17 (10 members, 21..39); first-field compare at RelayServer.Network.Connection/ClientConnection.cs:70 and dispatch at :126-132; no >=8192 gate in this process"),
				// --- inner selector namespaces read out of an outer packet body ---
				Ns("AgentServer.Structuring.Opcode.eCommunityProtocol", "eCommunityProtocol|Community", "AgentServer/AgentServer.Structuring.Opcode/eCommunityProtocol.cs:3",
					null, "AgentServer",
					ProtocolTransport.WrappedPayloadSelector, "System.Int32", -2147483648L, 2147483647L, 0L, 47L, 38,
					-1L, -1L, "^[A-Z][A-Z0-9_]*$|^eServer_",
					"eCommunityProtocol.cs:3-45 (38 members, 0..47); the Int16 read from the COMMUNITY_SERVER_PROTOCOL body is cast to it at AgentServer Network Connection/ClientConnection.cs:581-586, so the outer socket ceiling governs the OUTER wire only, never this selector"),
				Ns("AgentServer.Structuring.Opcode.eGuildProtocol", "eGuildProtocol|Guild", "AgentServer/AgentServer.Structuring.Opcode/eGuildProtocol.cs:3",
					null, "AgentServer",
					ProtocolTransport.WrappedPayloadSelector, "System.Int32", -2147483648L, 2147483647L, 0L, 573L, 53,
					-1L, -1L, "^[A-Z][A-Z0-9_]*$",
					"eGuildProtocol.cs:3-56 (53 members, 0..573); body Int16 read at AgentServer Network Connection/ClientConnection.cs:1485 and cast at :1486, unknown values reaching the default arm at :1551-1553"),
				Ns("AgentServer.Structuring.Opcode.eMyRoomProtocol", "eMyRoomProtocol|MyRoom", "AgentServer/AgentServer.Structuring.Opcode/eMyRoomProtocol.cs:3",
					null, "AgentServer",
					ProtocolTransport.WrappedPayloadSelector, "System.Int32", -2147483648L, 2147483647L, 0L, 244L, 81,
					-1L, -1L, "^eServer_|^[A-Z][A-Z0-9_]*$|^_WIRE_",
					"eMyRoomProtocol.cs:3-84 (81 members, 0..244, last one only wire-known and named _WIRE_244); body Int16 cast at AgentServer Network Connection/ClientConnection.cs:741"),
			};
		}

		private static ProtocolNamespaceEntry Ns(string id, string aliases, string source, string[] duplicates,
			string owner, ProtocolTransport transport, string underlying, long repMin, long repMax,
			long declaredMin, long declaredMax, int memberCount, long ceiling, long writeMax,
			string namePattern, string evidenceRef)
		{
			return new ProtocolNamespaceEntry
			{
				Id = id,
				Aliases = string.IsNullOrEmpty(aliases) ? new string[0] : aliases.Split('|'),
				SourceArtifact = source,
				DuplicateDeclarations = duplicates ?? new string[0],
				OwningProcess = owner,
				Transport = transport,
				UnderlyingType = underlying,
				RepresentableMin = repMin,
				RepresentableMax = repMax,
				DeclaredMin = declaredMin,
				DeclaredMax = declaredMax,
				MemberCount = memberCount,
				WireCeilingExclusive = ceiling,
				SignedWriteMax = writeMax,
				NamePattern = namePattern,
				EvidenceRef = evidenceRef,
			};
		}

		static ProtocolNamespaceRegistry()
		{
			// Fail closed on a broken registry: one string must never name two namespaces, and two
			// rows must never claim one identity. An id is also usable as its own alias, which is
			// checked after the alias set so a self-listed id is not reported as a collision.
			var seenId = new HashSet<string>(StringComparer.Ordinal);
			foreach (ProtocolNamespaceEntry e in Entries)
			{
				if (!seenId.Add(e.Id))
					throw new InvalidOperationException("duplicate namespace identity in the registry: " + e.Id);
				if (string.IsNullOrWhiteSpace(e.EvidenceRef))
					throw new InvalidOperationException("namespace " + e.Id + " has no source evidence reference");
			}
			var seenAlias = new Dictionary<string, string>(StringComparer.Ordinal);
			foreach (ProtocolNamespaceEntry e in Entries)
			{
				foreach (string alias in e.Aliases.Concat(new[] { e.Id }))
				{
					string owner;
					if (seenAlias.TryGetValue(alias, out owner) && owner != e.Id)
						throw new InvalidOperationException(string.Format(
							"namespace string \"{0}\" binds to two identities: {1} and {2}", alias, owner, e.Id));
					seenAlias[alias] = e.Id;
				}
			}
		}

		public static IReadOnlyList<ProtocolNamespaceEntry> All { get { return Entries; } }
		public static int Count { get { return Entries.Length; } }

		/// <summary>Resolve an identity or any registered alias. Never invents an entry.</summary>
		public static bool TryResolve(string ns, out ProtocolNamespaceEntry entry)
		{
			entry = Entries.FirstOrDefault(e => e.Matches(ns));
			return entry != null;
		}

		public static ProtocolNamespaceEntry ResolveOrThrow(string ns)
		{
			ProtocolNamespaceEntry entry;
			if (!TryResolve(ns, out entry))
				throw new ArgumentException(string.Format(
					"{0}: namespace \"{1}\" is not declared in ProtocolNamespaceRegistry",
					ProtocolDomainValidator.NamespaceNotRegistered, ns));
			return entry;
		}

		/// <summary>
		/// Scope equality by registered identity. Two strings that resolve to the same entry are one
		/// namespace; either side unresolvable means "not the same registered namespace", which the
		/// catalog reports as an explicit error rather than as a scope of its own.
		/// </summary>
		public static bool SameScope(string a, string b)
		{
			ProtocolNamespaceEntry ea, eb;
			if (!TryResolve(a, out ea) || !TryResolve(b, out eb)) return false;
			return string.Equals(ea.Id, eb.Id, StringComparison.Ordinal);
		}

		public static bool IsRegistered(string ns)
		{
			ProtocolNamespaceEntry entry;
			return TryResolve(ns, out entry);
		}

		/// <summary>The outer client namespace, from the registry rather than a hardcoded string.</summary>
		public static ProtocolNamespaceEntry Outer
		{
			get { return ResolveOrThrow(OuterAlias); }
		}
	}
}

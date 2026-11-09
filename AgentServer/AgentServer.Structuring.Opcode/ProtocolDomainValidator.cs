using System;
using System.Collections.Generic;
using System.Linq;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12 Increment 9C (DG-04, ADR-12-2) — is a number even producible by the namespace and the
	/// surface that claims to carry it?
	///
	/// Four different facts get confused if this is one test, so they are four reasons:
	///   * the enum's underlying type and the range it can encode at all (a byte protocol cannot yield 256);
	///   * the range of values that protocol actually declares (an interval, NOT a member set);
	///   * the transport's own constraint (the Agent client socket drops wire &gt;= 8192 before dispatch);
	///   * a behaviour proven in the writer (PacketWriter.WriteOP converts with Convert.ToInt16).
	///
	/// It runs at admission time only. The runtime resolvers keep their single dictionary lookup, and
	/// validation can only ever reject more, never admit more: a descriptor that evidence already
	/// rejected is still rejected here.
	/// </summary>
	public static class ProtocolDomainValidator
	{
		public const string NamespaceNotRegistered = "namespace-not-registered";
		public const string UnderlyingType = "out-of-domain:underlying-type";
		public const string DeclaredRange = "out-of-domain:declared-range";
		public const string WireCeiling = "out-of-domain:client-wire-ceiling";
		public const string SignedWriteOp = "out-of-domain:signed-writeop";
		public const string DomainUnknown = "out-of-domain:domain-unknown";

		/// <summary>
		/// The declared range is min..max of the members that exist, so falling inside it says a value is
		/// plausible for the protocol, not that a member carries that name. Recorded so no caller can read
		/// a domain pass as a naming proof.
		/// </summary>
		public const string DeclaredRangeLimitation = "declared range is an interval, not a member set: passing it does not prove a named member exists";

		/// <summary>
		/// True when the descriptor's raw number is the opcode on a socket rather than a member of the
		/// namespace's own enum: for a client-wire surface the raw side is the R187237 wire and the
		/// logical side is the value the enum declares, so the declared interval governs only the logical.
		/// For an inner, inter-server or compiled envelope the raw number is itself a member.
		/// </summary>
		public static bool RawIsSocketWire(ProtocolNamespaceEntry entry)
		{
			return entry != null && entry.Transport == ProtocolTransport.ClientWire;
		}

		/// <summary>Every rule this number violates, as stable reason codes. Empty means in-domain.</summary>
		public static IReadOnlyList<string> Reasons(ProtocolNamespaceEntry entry, ProtocolDirection direction, ushort rawWire, ushort logical)
		{
			var reasons = new List<string>();
			if (entry == null)
			{
				reasons.Add(NamespaceNotRegistered);
				return reasons;
			}
			if (!entry.DomainKnown)
			{
				reasons.Add(DomainUnknown);
				return reasons;
			}

			// Transport constraints are properties of the surface, and only of that surface: the 8192
			// gate is proven on the Agent client socket, so no other namespace carries it.
			if (entry.WireCeilingExclusive >= 0 && rawWire >= entry.WireCeilingExclusive)
				reasons.Add(string.Format("{0}: raw {1} is at or above the {2} ceiling proven for {3}",
					WireCeiling, rawWire, entry.WireCeilingExclusive, entry.Id));
			if (direction == ProtocolDirection.Tx && entry.SignedWriteMax >= 0 && rawWire > entry.SignedWriteMax)
				reasons.Add(string.Format("{0}: raw {1} exceeds Convert.ToInt16 (max {2}) in PacketWriter.WriteOP for {3}",
					SignedWriteOp, rawWire, entry.SignedWriteMax, entry.Id));

			Member(entry, reasons, "raw", rawWire, RawIsSocketWire(entry) ? false : true);
			Member(entry, reasons, "logical", logical, true);
			return reasons;
		}

		private static void Member(ProtocolNamespaceEntry entry, List<string> reasons, string side, long value, bool checkDeclared)
		{
			if (value < entry.RepresentableMin || value > entry.RepresentableMax)
			{
				reasons.Add(string.Format("{0}: {1} {2} is outside the {3} range [{4},{5}] of {6}",
					UnderlyingType, side, value, entry.UnderlyingType, entry.RepresentableMin, entry.RepresentableMax, entry.Id));
			}
			if (checkDeclared && (value < entry.DeclaredMin || value > entry.DeclaredMax))
			{
				reasons.Add(string.Format("{0}: {1} {2} is outside the declared interval [{3},{4}] of {5} ({6} members; {7})",
					DeclaredRange, side, value, entry.DeclaredMin, entry.DeclaredMax, entry.Id, entry.MemberCount, DeclaredRangeLimitation));
			}
		}

		/// <summary>Single stable string for a decision: the first reason, joined when several apply.</summary>
		public static string Summarize(IReadOnlyList<string> reasons)
		{
			return reasons == null || reasons.Count == 0 ? string.Empty : string.Join(" | ", reasons.ToArray());
		}

		public static bool InDomain(ProtocolNamespaceEntry entry, ProtocolDirection direction, ushort rawWire, ushort logical)
		{
			return Reasons(entry, direction, rawWire, logical).Count == 0;
		}
	}
}

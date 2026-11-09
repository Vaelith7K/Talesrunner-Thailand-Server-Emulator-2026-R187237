using System;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12-A.4 (Increment 4) — immutable evidence descriptor for one opcode mapping.
	/// Carries scope (process + namespace), explicit direction, raw/logical values, an
	/// evidence reference, and the independently-assessed body/collision status. It does
	/// NOT decide its own admission: <see cref="MappingAdmissionCatalog"/> computes that.
	/// ActivationPermission is a separate, operator-gated flag (default false) so an
	/// admitted descriptor still cannot translate at runtime until explicitly permitted.
	/// This type is inert infrastructure; nothing in the runtime path references it yet.
	/// </summary>
	public sealed class ProtocolMappingDescriptor
	{
		public string Process { get; }
		public string Namespace { get; }
		public ProtocolDirection Direction { get; }
		public ushort RawWire { get; }
		public ushort Logical { get; }
		public string PacketName { get; }
		public string EvidenceRef { get; }
		public EvidenceClass Evidence { get; }
		public BodyStatus Body { get; }
		public CollisionStatus Collision { get; }
		public bool ActivationPermission { get; }

		public ProtocolMappingDescriptor(
			string process,
			string @namespace,
			ProtocolDirection direction,
			ushort rawWire,
			ushort logical,
			string packetName,
			string evidenceRef,
			EvidenceClass evidence,
			BodyStatus body,
			CollisionStatus collision,
			bool activationPermission = false)
		{
			if (string.IsNullOrWhiteSpace(process)) throw new ArgumentException("process required", nameof(process));
			if (string.IsNullOrWhiteSpace(@namespace)) throw new ArgumentException("namespace required", nameof(@namespace));
			if (string.IsNullOrWhiteSpace(evidenceRef)) throw new ArgumentException("evidence reference required", nameof(evidenceRef));
			Process = process;
			Namespace = @namespace;
			Direction = direction;
			RawWire = rawWire;
			Logical = logical;
			PacketName = packetName ?? string.Empty;
			EvidenceRef = evidenceRef;
			Evidence = evidence;
			Body = body;
			Collision = collision;
			ActivationPermission = activationPermission;
		}

		/// <summary>Identity mappings need no translation; they are never active pairs.</summary>
		public bool IsIdentity => RawWire == Logical;
	}
}
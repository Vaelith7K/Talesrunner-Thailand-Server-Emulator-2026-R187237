namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12-A.4 (Increment 4) — evidence vocabulary for descriptor-based admission.
	/// These classifications are deliberately ordered from weakest to strongest so the
	/// admission catalog can require a minimum evidence bar. NAME_MATCHED is NEVER
	/// sufficient on its own; CONFLICT is a negative finding, not a rank.
	/// </summary>
	public enum EvidenceClass
	{
		Unknown = 0,
		NameMatched = 1,
		SourceVerified = 2,
		CaptureConfirmed = 3,
		Conflict = 4
	}

	public enum ProtocolDirection
	{
		Rx = 0,
		Tx = 1
	}

	/// <summary>Body compatibility of the target client/server layout.</summary>
	public enum BodyStatus
	{
		Unknown = 0,
		Partial = 1,
		BodyVerified = 2,
		BodyBlocked = 3
	}

	/// <summary>Collision findings from independent source/capture analysis.</summary>
	public enum CollisionStatus
	{
		None = 0,
		/// <summary>Logical value equals a different name's raw wire (reshuffle crossing).</summary>
		WireCrossing = 1,
		/// <summary>Two descriptors share a raw wire (RX) or a target wire (TX).</summary>
		SharedWire = 2,
		/// <summary>Two raw wires map to one logical (RX) / two logicals map to one wire (TX).</summary>
		AmbiguousTarget = 3,
		/// <summary>An output value is itself a key in the same scope (translate-once chain risk).</summary>
		ChainRisk = 4
	}

	/// <summary>Computed by the catalog, never self-asserted by a descriptor.</summary>
	public enum AdmissionStatus
	{
		Rejected = 0,
		Candidate = 1,
		Admitted = 2
	}
}
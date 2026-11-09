namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12-A.2/A.3 — immutable per-connection protocol profile (ADR-7/ADR-8).
	/// Strategy A: one client version (R187237) per server instance, selected from
	/// configuration at Boot() before the listener starts, then snapshotted onto each
	/// ClientConnection at construction. The snapshot lives on the connection (not on
	/// Account) so it survives the Account replacement at login, and is never re-read
	/// from mutable global config per packet. A config reload affects new connections
	/// only; existing snapshots are unchanged.
	/// </summary>
	public sealed class ProtocolProfile
	{
		public string ProfileId { get; }

		public OpcodeRxResolver Rx { get; }

		public OpcodeTxResolver Tx { get; }

		public ProtocolProfile(string profileId, OpcodeRxResolver rx, OpcodeTxResolver tx)
		{
			ProfileId = profileId ?? string.Empty;
			Rx = rx ?? OpcodeRxResolver.Disabled;
			Tx = tx ?? OpcodeTxResolver.Disabled;
		}

		/// <summary>
		/// Build an immutable snapshot from operator configuration. Called at connection
		/// construction; the config values were loaded in Boot() before the listener.
		/// </summary>
		public static ProtocolProfile Create(string profileId, bool rxTranslationEnabled, bool txTranslationEnabled)
		{
			return new ProtocolProfile(profileId, OpcodeRxResolver.FromManifest(rxTranslationEnabled), OpcodeTxResolver.FromManifest(txTranslationEnabled));
		}

		/// <summary>Conservative default: no translation, legacy behavior preserved.</summary>
		public static readonly ProtocolProfile Disabled = new ProtocolProfile(string.Empty, OpcodeRxResolver.Disabled, OpcodeTxResolver.Disabled);
	}
}
using System;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12-A.2/A.3 — immutable per-connection protocol profile (ADR-7/ADR-8).
	/// Strategy A: one client version (R187237 or R188607) per server instance, selected from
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
			return Create(profileId, rxTranslationEnabled, txTranslationEnabled, false);
		}

		/// <summary>
		/// Same snapshot, with the mapping source selected by <paramref name="broadSystemMappings" />:
		/// false keeps the owner's authorized pairs, true feeds both boundaries the broadly enabled test
		/// set. The gate flags still decide whether anything translates at all, in both modes.
		/// </summary>
		public static ProtocolProfile Create(string profileId, bool rxTranslationEnabled, bool txTranslationEnabled, bool broadSystemMappings)
		{
			if (!broadSystemMappings)
			{
				return new ProtocolProfile(profileId, OpcodeRxResolver.FromManifest(rxTranslationEnabled, profileId), OpcodeTxResolver.FromManifest(txTranslationEnabled, profileId));
			}
			return new ProtocolProfile(profileId, OpcodeRxResolver.FromBroadTestManifest(rxTranslationEnabled, profileId), OpcodeTxResolver.FromBroadTestManifest(txTranslationEnabled, profileId));
		}

		/// <summary>Conservative default: no translation, legacy behavior preserved.</summary>
		public static readonly ProtocolProfile Disabled = new ProtocolProfile(string.Empty, OpcodeRxResolver.Disabled, OpcodeTxResolver.Disabled);
	}
}
using System;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Immutable protocol profile snapshot for one AgentServer runtime (ADR-7/ADR-8).
	/// Strategy A: one client version (R187237 or R188607) is selected from configuration
	/// during Boot(), before the single client listener starts. The listener creates this
	/// snapshot once and passes the same object to every ClientConnection it accepts.
	/// The connection retains the reference (not Account) so it survives Account replacement
	/// at login. Packet handlers must read the connection snapshot, never mutable global
	/// profile configuration. A separate server runtime may select another client version.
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
		/// Build the immutable runtime snapshot from operator configuration. The listener
		/// calls this once before binding and shares the result with accepted connections.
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
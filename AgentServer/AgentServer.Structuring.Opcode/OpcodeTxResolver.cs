using System;
using System.Collections.Generic;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12-A.4 — Agent outer eServer TX resolver (boundary TX-01).
	/// Translates the server's logical enum value (written by the serializers via
	/// ns.WriteOP) to the raw selected ClientProfileId client wire value exactly once, at egress before
	/// encryption/framing. The enum itself is never mutated.
	///
	/// Failure policy (mirrors RX, confirmed architecture):
	/// - Disabled or unknown logical value: return the logical value unchanged (no
	///   guessing) so behavior matches the legacy server.
	/// - Translation is applied once at the boundary; the output is never re-resolved.
	/// - The caller MUST copy-before-mutate: SendAsync(byte[]) can pass a caller-owned
	///   buffer and the non-encrypt path keeps that reference (TX-05 / ADR-6). This
	///   resolver only computes the value; the buffer rewrite is the caller's job.
	/// </summary>
	public sealed class OpcodeTxResolver
	{
		private readonly Dictionary<ushort, ushort> _logicalToRaw;

		/// <summary>
		/// Approved identity pairs (logical == raw). They stay out of the translate map, so Count
		/// and every resolved value are exactly what they were before Increment 9I; the set exists
		/// only so the resolver itself can state that an approved entry was used for a value.
		/// </summary>
		private readonly HashSet<ushort> _identityLogicalOpcodes;

		public bool Enabled { get; }

		public int Count => _logicalToRaw.Count;

		public OpcodeTxResolver(bool enabled, IEnumerable<KeyValuePair<ushort, ushort>> approvedPairs)
		{
			Enabled = enabled;
			var map = new Dictionary<ushort, ushort>();
			var identity = new HashSet<ushort>();
			if (approvedPairs != null)
			{
				foreach (KeyValuePair<ushort, ushort> pair in approvedPairs)
				{
					ushort logical = pair.Key;
					ushort raw = pair.Value;
					if (logical == raw)
					{
						identity.Add(logical);
						continue;
					}
					if (map.TryGetValue(logical, out ushort existing) && existing != raw)
					{
						throw new ArgumentException($"Ambiguous TX mapping for logical {logical}: {existing} vs {raw}", nameof(approvedPairs));
					}
					map[logical] = raw;
				}
			}

			// Output/input overlaps are safe: Resolve performs exactly one lookup using the
			// original logical opcode and immediately returns the raw wire result. It never
			// recursively resolves that result. Duplicate logical keys remain guarded above.
			_logicalToRaw = map;
			_identityLogicalOpcodes = identity;
		}

		/// <summary>Translate once. Unknown/disabled returns the logical value unchanged.</summary>
		public ushort Resolve(ushort logicalOp)
		{
			bool unused;
			return Resolve(logicalOp, out unused);
		}

		/// <summary>
		/// Task 12 Increment 9I — translate once and report the resolver's own decision, on the same
		/// principle as the RX resolver: true only when an approved entry was used for this value
		/// (including an explicitly approved identity pair), false when the gate is off or the value
		/// has no entry. The returned opcode is identical to Resolve(logicalOp).
		/// </summary>
		public ushort Resolve(ushort logicalOp, out bool mappingApplied)
		{
			if (!Enabled)
			{
				mappingApplied = false;
				return logicalOp;
			}
			ushort raw;
			if (_logicalToRaw.TryGetValue(logicalOp, out raw))
			{
				mappingApplied = true;
				return raw;
			}
			mappingApplied = _identityLogicalOpcodes.Contains(logicalOp);
			return logicalOp;
		}

		/// <summary>Production resolver built from the gated runtime approval list.</summary>
		public static OpcodeTxResolver FromManifest(bool enabled)
		{
			return FromManifest(enabled, R187237OpcodeTable.ProfileId);
		}
		public static OpcodeTxResolver FromManifest(bool enabled, string profileId)
		{
			if (string.Equals(profileId, R187237OpcodeTable.ProfileId, StringComparison.OrdinalIgnoreCase)) return new OpcodeTxResolver(enabled, R187237OpcodeTable.ApprovedTxEntries);
			if (string.Equals(profileId, R188607OpcodeTable.ProfileId, StringComparison.OrdinalIgnoreCase)) return new OpcodeTxResolver(enabled, R188607OpcodeTable.ApprovedTxEntries);
			throw new ArgumentException("Unsupported ClientProfileId: " + profileId, nameof(profileId));
		}

		/// <summary>
		/// The broadly enabled test resolver, the inverse of FromBroadTestManifest's RX map, so a request
		/// that arrived on a client wire number and the reply to it are translated by the same table.
		/// </summary>
		public static OpcodeTxResolver FromBroadTestManifest(bool enabled)
		{
			return FromBroadTestManifest(enabled, R187237OpcodeTable.ProfileId);
		}
		public static OpcodeTxResolver FromBroadTestManifest(bool enabled, string profileId)
		{
			if (string.Equals(profileId, R187237OpcodeTable.ProfileId, StringComparison.OrdinalIgnoreCase)) return new OpcodeTxResolver(enabled, BroadTestMappingSet.TxEntries);
			if (string.Equals(profileId, R188607OpcodeTable.ProfileId, StringComparison.OrdinalIgnoreCase)) return new OpcodeTxResolver(enabled, R188607BroadTestMappingSet.TxEntries);
			throw new ArgumentException("Unsupported ClientProfileId: " + profileId, nameof(profileId));
		}

		/// <summary>Conservative no-op resolver used when no profile is selected.</summary>
		public static readonly OpcodeTxResolver Disabled = new OpcodeTxResolver(false, null);
	}
}
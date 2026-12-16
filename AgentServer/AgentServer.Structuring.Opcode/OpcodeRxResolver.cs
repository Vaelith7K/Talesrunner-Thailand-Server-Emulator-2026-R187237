using System;
using System.Collections.Generic;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12-A.4/A.5 — Agent outer eServer RX resolver (boundary RX-01).
	/// Translates a raw selected ClientProfileId client wire value to the server's logical enum value
	/// exactly once, before dispatch. The enum itself is never mutated.
	///
	/// Failure policy (confirmed architecture):
	/// - Disabled or unknown raw value: return the raw value unchanged (no guessing,
	///   no fallback to an arbitrary logical key) so behavior matches the legacy server.
	/// - Translation is applied once at the boundary; the output is never re-resolved.
	/// - Inner-namespace opcodes are NOT handled here; they have their own dispatch
	///   points and require per-namespace target tables (B-04, still UNKNOWN).
	/// </summary>
	public sealed class OpcodeRxResolver
	{
		private readonly Dictionary<ushort, ushort> _rawToLogical;

		/// <summary>
		/// Approved identity pairs (raw == logical). They stay out of the translate map, so Count
		/// and every resolved value are exactly what they were before Increment 9I; the set exists
		/// only so the resolver itself can state that an approved entry was used for a value.
		/// </summary>
		private readonly HashSet<ushort> _identityRawWires;

		public bool Enabled { get; }

		public int Count => _rawToLogical.Count;

		public OpcodeRxResolver(bool enabled, IEnumerable<KeyValuePair<ushort, ushort>> approvedPairs)
		{
			Enabled = enabled;
			var map = new Dictionary<ushort, ushort>();
			var identity = new HashSet<ushort>();
			if (approvedPairs != null)
			{
				foreach (KeyValuePair<ushort, ushort> pair in approvedPairs)
				{
					ushort raw = pair.Key;
					ushort logical = pair.Value;
					if (raw == logical)
					{
						identity.Add(raw);
						continue;
					}
					if (map.TryGetValue(raw, out ushort existing) && existing != logical)
					{
						throw new ArgumentException($"Ambiguous RX mapping for raw {raw}: {existing} vs {logical}", nameof(approvedPairs));
					}
					map[raw] = logical;
				}
			}

			// Output/input overlaps are safe: Resolve performs exactly one lookup using the
			// original raw wire value and immediately returns the logical result. It never
			// recursively resolves that result. Duplicate raw keys remain guarded above.
			_rawToLogical = map;
			_identityRawWires = identity;
		}

		/// <summary>Translate once. Unknown/disabled returns the raw value unchanged.</summary>
		public ushort Resolve(ushort rawWire)
		{
			bool unused;
			return Resolve(rawWire, out unused);
		}

		/// <summary>
		/// Task 12 Increment 9I — translate once and report the resolver's own decision.
		/// mappingApplied is true only when an approved entry was used for this value, which
		/// includes an explicitly approved identity pair; a value that simply has no entry, and
		/// every value seen while the gate is off, reports false. The returned opcode is identical
		/// to Resolve(rawWire), so no dispatch or wire value changes.
		/// </summary>
		public ushort Resolve(ushort rawWire, out bool mappingApplied)
		{
			if (!Enabled)
			{
				mappingApplied = false;
				return rawWire;
			}
			ushort logical;
			if (_rawToLogical.TryGetValue(rawWire, out logical))
			{
				mappingApplied = true;
				return logical;
			}
			mappingApplied = _identityRawWires.Contains(rawWire);
			return rawWire;
		}

		/// <summary>Production resolver built from the gated runtime approval list.</summary>
		public static OpcodeRxResolver FromManifest(bool enabled)
		{
			return FromManifest(enabled, R187237OpcodeTable.ProfileId);
		}
		public static OpcodeRxResolver FromManifest(bool enabled, string profileId)
		{
			if (string.Equals(profileId, R187237OpcodeTable.ProfileId, StringComparison.OrdinalIgnoreCase)) return new OpcodeRxResolver(enabled, R187237OpcodeTable.ApprovedRxEntries);
			if (string.Equals(profileId, R188607OpcodeTable.ProfileId, StringComparison.OrdinalIgnoreCase)) return new OpcodeRxResolver(enabled, R188607OpcodeTable.ApprovedRxEntries);
			throw new ArgumentException("Unsupported ClientProfileId: " + profileId, nameof(profileId));
		}

		/// <summary>
		/// The broadly enabled test resolver: the same single boundary resolve, fed with every manifest
		/// mapping the guards accept instead of only the authorized pairs.
		/// </summary>
		public static OpcodeRxResolver FromBroadTestManifest(bool enabled)
		{
			return FromBroadTestManifest(enabled, R187237OpcodeTable.ProfileId);
		}
		public static OpcodeRxResolver FromBroadTestManifest(bool enabled, string profileId)
		{
			if (string.Equals(profileId, R187237OpcodeTable.ProfileId, StringComparison.OrdinalIgnoreCase)) return new OpcodeRxResolver(enabled, BroadTestMappingSet.RxEntries);
			if (string.Equals(profileId, R188607OpcodeTable.ProfileId, StringComparison.OrdinalIgnoreCase)) return new OpcodeRxResolver(enabled, R188607BroadTestMappingSet.RxEntries);
			throw new ArgumentException("Unsupported ClientProfileId: " + profileId, nameof(profileId));
		}

		/// <summary>Conservative no-op resolver used when no profile is selected.</summary>
		public static readonly OpcodeRxResolver Disabled = new OpcodeRxResolver(false, null);
	}
}
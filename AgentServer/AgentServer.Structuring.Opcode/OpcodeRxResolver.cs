using System;
using System.Collections.Generic;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12-A.4/A.5 — Agent outer eServer RX resolver (boundary RX-01).
	/// Translates a raw R187237 client wire value to the server's logical enum value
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

		public bool Enabled { get; }

		public int Count => _rawToLogical.Count;

		public OpcodeRxResolver(bool enabled, IEnumerable<KeyValuePair<ushort, ushort>> approvedPairs)
		{
			Enabled = enabled;
			var map = new Dictionary<ushort, ushort>();
			if (approvedPairs != null)
			{
				foreach (KeyValuePair<ushort, ushort> pair in approvedPairs)
				{
					ushort raw = pair.Key;
					ushort logical = pair.Value;
					if (raw == logical)
					{
						continue;
					}
					if (map.TryGetValue(raw, out ushort existing) && existing != logical)
					{
						throw new ArgumentException($"Ambiguous RX mapping for raw {raw}: {existing} vs {logical}", nameof(approvedPairs));
					}
					map[raw] = logical;
				}
			}
			// Chain guard: a logical output must not itself be a raw key, otherwise a
			// second (accidental) resolve would corrupt the value (896->1716->... chain).
			foreach (KeyValuePair<ushort, ushort> pair in map)
			{
				if (map.ContainsKey(pair.Value))
				{
					throw new ArgumentException($"RX mapping chain detected: raw {pair.Key} -> logical {pair.Value} is itself a raw key", nameof(approvedPairs));
				}
			}
			_rawToLogical = map;
		}

		/// <summary>Translate once. Unknown/disabled returns the raw value unchanged.</summary>
		public ushort Resolve(ushort rawWire)
		{
			if (!Enabled)
			{
				return rawWire;
			}
			return _rawToLogical.TryGetValue(rawWire, out ushort logical) ? logical : rawWire;
		}

		/// <summary>Production resolver built from the gated runtime approval list.</summary>
		public static OpcodeRxResolver FromManifest(bool enabled)
		{
			return new OpcodeRxResolver(enabled, R187237OpcodeTable.ApprovedRxEntries);
		}

		/// <summary>Conservative no-op resolver used when no profile is selected.</summary>
		public static readonly OpcodeRxResolver Disabled = new OpcodeRxResolver(false, null);
	}
}
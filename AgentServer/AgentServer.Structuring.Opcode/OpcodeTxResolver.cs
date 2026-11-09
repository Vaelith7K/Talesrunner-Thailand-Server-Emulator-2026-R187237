using System;
using System.Collections.Generic;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12-A.4 — Agent outer eServer TX resolver (boundary TX-01).
	/// Translates the server's logical enum value (written by the serializers via
	/// ns.WriteOP) to the raw R187237 client wire value exactly once, at egress before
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

		public bool Enabled { get; }

		public int Count => _logicalToRaw.Count;

		public OpcodeTxResolver(bool enabled, IEnumerable<KeyValuePair<ushort, ushort>> approvedPairs)
		{
			Enabled = enabled;
			var map = new Dictionary<ushort, ushort>();
			if (approvedPairs != null)
			{
				foreach (KeyValuePair<ushort, ushort> pair in approvedPairs)
				{
					ushort logical = pair.Key;
					ushort raw = pair.Value;
					if (logical == raw)
					{
						continue;
					}
					if (map.TryGetValue(logical, out ushort existing) && existing != raw)
					{
						throw new ArgumentException($"Ambiguous TX mapping for logical {logical}: {existing} vs {raw}", nameof(approvedPairs));
					}
					map[logical] = raw;
				}
			}
			// Chain guard: a raw output must not itself be a logical key, otherwise a
			// second (accidental) resolve would corrupt the value.
			foreach (KeyValuePair<ushort, ushort> pair in map)
			{
				if (map.ContainsKey(pair.Value))
				{
					throw new ArgumentException($"TX mapping chain detected: logical {pair.Key} -> raw {pair.Value} is itself a logical key", nameof(approvedPairs));
				}
			}
			_logicalToRaw = map;
		}

		/// <summary>Translate once. Unknown/disabled returns the logical value unchanged.</summary>
		public ushort Resolve(ushort logicalOp)
		{
			if (!Enabled)
			{
				return logicalOp;
			}
			return _logicalToRaw.TryGetValue(logicalOp, out ushort raw) ? raw : logicalOp;
		}

		/// <summary>Production resolver built from the gated runtime approval list.</summary>
		public static OpcodeTxResolver FromManifest(bool enabled)
		{
			return new OpcodeTxResolver(enabled, R187237OpcodeTable.ApprovedTxEntries);
		}

		/// <summary>Conservative no-op resolver used when no profile is selected.</summary>
		public static readonly OpcodeTxResolver Disabled = new OpcodeTxResolver(false, null);
	}
}
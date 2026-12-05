using System;
using System.Collections.Generic;
using System.Linq;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Broad R187237 outer eServer mapping set for end-to-end compatibility testing.
	/// It combines every non-identity name-matched manifest row with every explicitly
	/// approved runtime pair. RX maps client RawWire -> legacy Logical; TX maps legacy
	/// Logical -> client RawWire.
	///
	/// The approved lists are included even when a pair is not present in the generated
	/// name-matched table (for example RX 858 -> 653). Conflicting source keys fail fast
	/// instead of silently choosing one mapping.
	///
	/// This exposes candidate routes for live testing; it does not certify handler
	/// implementations or packet body layouts. Identity rows need no translation.
	/// </summary>
	public static class BroadTestMappingSet
	{
		public static IReadOnlyList<KeyValuePair<ushort, ushort>> RxEntries { get; }
		public static IReadOnlyList<KeyValuePair<ushort, ushort>> TxEntries { get; }
		public static int ExcludedRxCount => 0;
		public static int ExcludedTxCount => 0;
		public static IReadOnlyList<KeyValuePair<ushort, ushort>> DemandedRxPairs { get; } = new List<KeyValuePair<ushort, ushort>>().AsReadOnly();
		public static IReadOnlyList<KeyValuePair<ushort, ushort>> DemandedTxPairs { get; } = new List<KeyValuePair<ushort, ushort>>().AsReadOnly();

		static BroadTestMappingSet()
		{
			var rx = new Dictionary<ushort, ushort>();
			var tx = new Dictionary<ushort, ushort>();

			foreach (R187237OpcodeTable.Entry entry in R187237OpcodeTable.All)
			{
				if (entry.Identity) continue;
				AddUnique(rx, entry.RawWire, entry.Logical, "RX manifest");
				AddUnique(tx, entry.Logical, entry.RawWire, "TX manifest");
			}

			// Keep the explicitly approved runtime pairs in the broad test profile too.
			// Some approved pairs are intentionally absent from the generated name match.
			foreach (KeyValuePair<ushort, ushort> pair in R187237OpcodeTable.ApprovedRxEntries)
			{
				if (pair.Key == pair.Value) continue;
				AddUnique(rx, pair.Key, pair.Value, "approved RX");
			}
			foreach (KeyValuePair<ushort, ushort> pair in R187237OpcodeTable.ApprovedTxEntries)
			{
				if (pair.Key == pair.Value) continue;
				AddUnique(tx, pair.Key, pair.Value, "approved TX");
			}

			if (!rx.TryGetValue(858, out ushort gameOptionLogical) || gameOptionLogical != 653)
			{
				throw new InvalidOperationException("Broad RX mapping must include approved R187237 Game Option mapping 858 -> 653.");
			}

			RxEntries = rx.OrderBy(pair => pair.Key).ToList().AsReadOnly();
			TxEntries = tx.OrderBy(pair => pair.Key).ToList().AsReadOnly();
		}

		private static void AddUnique(
			IDictionary<ushort, ushort> mappings,
			ushort source,
			ushort destination,
			string sourceDescription)
		{
			if (mappings.TryGetValue(source, out ushort existing))
			{
				if (existing != destination)
				{
					throw new InvalidOperationException(
						$"Conflicting {sourceDescription} opcode mapping for {source}: {existing} vs {destination}.");
				}
				return;
			}

			mappings.Add(source, destination);
		}
	}
}

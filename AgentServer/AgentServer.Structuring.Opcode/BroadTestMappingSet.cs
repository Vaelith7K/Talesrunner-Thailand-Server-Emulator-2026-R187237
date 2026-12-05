using System.Collections.Generic;
using System.Linq;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Full R187237 outer eServer mapping set for end-to-end compatibility testing.
	/// Every non-identity row in R187237OpcodeTable.All is enabled in both directions:
	/// RX maps client RawWire -> legacy Logical; TX maps legacy Logical -> client RawWire.
	/// Resolution is one dictionary lookup at the protocol boundary; output/input overlaps
	/// are safe because the returned value is never recursively resolved.
	///
	/// This exposes all name-matched routes for live testing; it does not certify handler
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
			var rx = new List<KeyValuePair<ushort, ushort>>();
			var tx = new List<KeyValuePair<ushort, ushort>>();
			foreach (R187237OpcodeTable.Entry entry in R187237OpcodeTable.All)
			{
				if (entry.Identity) continue;
				rx.Add(new KeyValuePair<ushort, ushort>(entry.RawWire, entry.Logical));
				tx.Add(new KeyValuePair<ushort, ushort>(entry.Logical, entry.RawWire));
			}
			RxEntries = rx.OrderBy(pair => pair.Key).ToList().AsReadOnly();
			TxEntries = tx.OrderBy(pair => pair.Key).ToList().AsReadOnly();
		}
	}
}

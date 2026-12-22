using System;
using System.Collections.Generic;
using System.Linq;
namespace AgentServer.Structuring.Opcode
{
 public static class R188607BroadTestMappingSet
 {
  public static IReadOnlyList<KeyValuePair<ushort,ushort>> RxEntries { get; }
  public static IReadOnlyList<KeyValuePair<ushort,ushort>> TxEntries { get; }
  public static int ExcludedRxCount => 0;
  public static int ExcludedTxCount => 0;
  public static IReadOnlyList<KeyValuePair<ushort,ushort>> DemandedRxPairs { get; } = new List<KeyValuePair<ushort,ushort>>().AsReadOnly();
  public static IReadOnlyList<KeyValuePair<ushort,ushort>> DemandedTxPairs { get; } = new List<KeyValuePair<ushort,ushort>>().AsReadOnly();
  static R188607BroadTestMappingSet(){var rx=new Dictionary<ushort,ushort>();var tx=new Dictionary<ushort,ushort>();foreach(var e in R188607OpcodeTable.All){if(e.Identity)continue;AddUnique(rx,e.RawWire,e.Logical,"RX");AddUnique(tx,e.Logical,e.RawWire,"TX");}RxEntries=rx.OrderBy(x=>x.Key).ToList().AsReadOnly();TxEntries=tx.OrderBy(x=>x.Key).ToList().AsReadOnly();}
  private static void AddUnique(IDictionary<ushort,ushort> map,ushort key,ushort value,string direction){if(map.TryGetValue(key,out ushort old)&&old!=value)throw new InvalidOperationException("Conflicting R188607 "+direction+" mapping "+key);map[key]=value;}
 }
}

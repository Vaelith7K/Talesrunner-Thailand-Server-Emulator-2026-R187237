// Task 14.8-E — the resolver A/B: what the same client wire number becomes in the original source and in the
// current source, measured by running each tree's own resolver rather than reading about it.
//
// This file is compiled TWICE by tools/run_task14_8e_regression_acceptance.sh:
//   once against the baseline AgentServer.Structuring.Opcode tree extracted from the root commit (no define),
//   once against the working tree's own copy (CURRENT_TREE defined).
// Only API that exists in both trees is used unconditionally; the broad test mapping set is a current-tree
// structure, so it sits behind CURRENT_TREE and the runner says so where the table is printed.
//
// The numbers are the equipment pair, not invented ones:
//   R187237OpcodeTable.cs:77   Entry("eServer_ITEM_ONOFF_REQ",  118, 1956)   request  raw -> logical
//   R187237OpcodeTable.cs:267  Entry("eServer_ITEM_ONOFF_ACK",  716, 1408)   answer   raw <- logical
//   R187237OpcodeTable.cs:442  Entry("eServer_MYROOM_REQ",     1299, 2071)   the frame that carries inner 11,
//                                                                            which is Handle_SaveCharSetting
//   R187237OpcodeTable.cs:359  Entry("eServer_MYROOM_ACK",      999, 1525)
//   Opcodes.cs:51-52           eServer_ITEM_ONOFF_REQ = 1956, _ACK = 1408
//   Opcodes.cs:248             eServer_MYROOM_REQ = 2071
//   Opcodes.cs:71              eServer_GET_AVATAR_REQ = 1203
// and the client's own answer basis is the raw number 716 (csv/trgame_unpacked_opcode.csv:711).
//
// Q1 (request reachability): after RX translation, does the wire the R187237 client sends land on
//    eServer_ITEM_ONOFF_REQ, i.e. does ClientConnection's switch take Handle_ItemOnOff at all? The same
//    question is asked of eServer_MYROOM_REQ, because that is the request whose inner 11 is
//    Handle_SaveCharSetting, and of eServer_GET_AVATAR_REQ, because that is the reconstruction read.
// Q2 (answer basis): after TX translation, does the answer leave on the number that client names
//    eServer_ITEM_ONOFF_ACK, or on the legacy 1408 it does not read?
using System;
using System.Collections.Generic;
using AgentServer.Structuring.Opcode;

internal static class Task14EquipResolverAb
{
    private const ushort ClientReqWire = (ushort)118;
    private const ushort LegacyReqLogical = (ushort)1956;
    private const ushort ClientAckWire = (ushort)716;
    private const ushort LegacyAckLogical = (ushort)1408;
    private const ushort ClientMyRoomWire = (ushort)1299;
    private const ushort ClientAvatarWire = (ushort)1800;

    private static void Main()
    {
#if CURRENT_TREE
        string tree = "current";
#else
        string tree = "baseline";
#endif
        Line("TREE", tree);
        Line("APPROVED_RX_COUNT", R187237OpcodeTable.ApprovedRxEntries.Count.ToString());
        Line("APPROVED_TX_COUNT", R187237OpcodeTable.ApprovedTxEntries.Count.ToString());
        Line("LEGACY_REQ_ENUM", ((ushort)Opcodes.eServer_ITEM_ONOFF_REQ).ToString());
        Line("LEGACY_ACK_ENUM", ((ushort)Opcodes.eServer_ITEM_ONOFF_ACK).ToString());

        // The approval-list path, which both trees hold in the same structure.
        Report("approved", new OpcodeRxResolver(true, R187237OpcodeTable.ApprovedRxEntries),
            new OpcodeTxResolver(true, R187237OpcodeTable.ApprovedTxEntries));

        // The gate-off path: what every connection did before translation was armed.
        Report("gate-off", new OpcodeRxResolver(false, R187237OpcodeTable.ApprovedRxEntries),
            new OpcodeTxResolver(false, R187237OpcodeTable.ApprovedTxEntries));

#if CURRENT_TREE
        // The set the shipped settings.ini actually selects (EnableBroadSystemMappings = true).
        Report("broad", OpcodeRxResolver.FromBroadTestManifest(true), OpcodeTxResolver.FromBroadTestManifest(true));
        Line("BROAD_RX_COUNT", OpcodeRxResolver.FromBroadTestManifest(true).Count.ToString());
        Line("BROAD_TX_COUNT", OpcodeTxResolver.FromBroadTestManifest(true).Count.ToString());
        Line("BROAD_HAS_EQUIR_RX", Contains(BroadTestMappingSet.RxEntries, ClientReqWire, LegacyReqLogical).ToString());
        Line("BROAD_HAS_EQUIR_TX", Contains(BroadTestMappingSet.TxEntries, LegacyAckLogical, ClientAckWire).ToString());
#else
        Line("BROAD_RX_COUNT", "absent");
        Line("BROAD_TX_COUNT", "absent");
#endif
    }

    private static bool Contains(IReadOnlyList<KeyValuePair<ushort, ushort>> entries, ushort first, ushort second)
    {
        foreach (KeyValuePair<ushort, ushort> e in entries)
        {
            if (e.Key == first && e.Value == second)
            {
                return true;
            }
        }
        return false;
    }

    private static void Report(string source, OpcodeRxResolver rx, OpcodeTxResolver tx)
    {
        ushort resolved = rx.Resolve(ClientReqWire);
        bool reaches = resolved == (ushort)Opcodes.eServer_ITEM_ONOFF_REQ;
        Line(source + " RX wire=" + ClientReqWire + " -> logical=" + resolved
            + " reaches_Handle_ItemOnOff=" + (reaches ? "yes" : "no")
            + " rx_count=" + rx.Count);
        ushort answered = tx.Resolve(LegacyAckLogical);
        Line(source + " TX logical=" + LegacyAckLogical + " -> wire=" + answered
            + " on_client_basis_716=" + (answered == ClientAckWire ? "yes" : "no")
            + " tx_count=" + tx.Count);
        // The request that carries inner 11, i.e. Handle_SaveCharSetting, and the reconstruction read.
        ushort myRoom = rx.Resolve(ClientMyRoomWire);
        Line(source + " RX wire=" + ClientMyRoomWire + " -> logical=" + myRoom
            + " reaches_Handle_SaveCharSetting=" + (myRoom == (ushort)Opcodes.eServer_MYROOM_REQ ? "yes" : "no"));
        ushort avatar = rx.Resolve(ClientAvatarWire);
        Line(source + " RX wire=" + ClientAvatarWire + " -> logical=" + avatar
            + " reaches_Handle_GetAvatar=" + (avatar == (ushort)Opcodes.eServer_GET_AVATAR_REQ ? "yes" : "no"));
    }

    private static void Line(string label, string value)
    {
        Console.WriteLine("8E-RESOLVER " + label + " " + value);
    }

    private static void Line(string text)
    {
        Console.WriteLine("8E-RESOLVER " + text);
    }
}

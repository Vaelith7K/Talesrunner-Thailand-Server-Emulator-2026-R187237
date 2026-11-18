using System;
using System.Collections.Generic;
using System.Linq;
using AgentServer.Structuring.Opcode;

internal static class Task14ShuRoutingAcceptance
{
    private static int failures;
    private static int checks;

    private static void Check(bool passed, string name)
    {
        checks++;
        if (!passed) failures++;
        Console.WriteLine((passed ? "PASS " : "FAIL ") + name);
    }

    private static void Rejects(Action action, string name)
    {
        bool rejected = false;
        try { action(); }
        catch (ArgumentException) { rejected = true; }
        Check(rejected, name);
    }

    public static int Main(string[] args)
    {
        AuthorizationArgs.Parse(args);
        Check(AuthorizationArgs.Present, "owner authorization flags supplied");
        if (!AuthorizationArgs.Present) return 1;
        ushort channel = (ushort)Opcodes.eServer_CHANNEL_INFO_REQ;
        Check(R187237OpcodeTable.All.Single(e => e.Name == "eServer_CHANNEL_INFO_REQ").Logical == channel,
            "channel enum and generated manifest agree");
        Check(R187237OpcodeTable.All.Single(e => e.Name == "eServer_CHANNEL_INFO_REQ").RawWire == 1811,
            "channel client wire remains 1811");
        Check(R187237OpcodeTable.All.Single(e => e.Name == "eServer_SHU_PROTOCOL").RawWire == 1979 &&
            (ushort)Opcodes.eServer_SHU_PROTOCOL == 850, "Shu manifest and legacy logical unchanged");
        Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx), "RX approval unchanged");
        Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx), "TX approval unchanged");
        Check(BroadTestMappingSet.DemandedRxPairs.Count == 4 && BroadTestMappingSet.DemandedTxPairs.Count == 11,
            "no demands added by the Shu work (4 RX / 11 TX is the recorded set after Task 14.8 BUG-1)");
        var rx = OpcodeRxResolver.FromBroadTestManifest(true);
        var tx = OpcodeTxResolver.FromBroadTestManifest(true);
        bool applied;
        bool native = channel == 1811;
        bool blocked = channel == 1979;
        Check(rx.Resolve(1979, out applied) == (blocked ? 1979 : 850) && applied == !blocked,
            "Shu RX candidate decision");
        Check(tx.Resolve(850, out applied) == (blocked ? 850 : 1979) && applied == !blocked,
            "Shu TX candidate decision");
        Check(rx.Resolve(1811, out applied) == channel && applied == !native, "Channel Info RX decision including native identity");
        Check(tx.Resolve(channel, out applied) == (channel == 815 ? 377 : 1811) && applied == !native,
            "Channel Info TX decision exposes 815 rival");
        Check(tx.Resolve(2055) == 693, "Channel Info ACK wire unchanged");
        Check(rx.Resolve(118) == 1956 && tx.Resolve(1408) == 716, "wardrobe request and reply intact");
        Check(rx.Resolve(1789) == 142 && tx.Resolve(656) == 157, "shop purchase path intact");
        Check(rx.Resolve(1615) == 273 && tx.Resolve(197) == 1731, "attendance path intact");
        Check(rx.Resolve(1800) == 1203 && tx.Resolve(1555) == 71, "login avatar path intact");
        Check(rx.Resolve(1456) == 345 && tx.Resolve(1071) == 1544, "character creation path intact");

        bool idempotent = true;
        for (int i = 0; i <= ushort.MaxValue; i++)
        {
            ushort n = (ushort)i;
            if (rx.Resolve(rx.Resolve(n)) != rx.Resolve(n) || tx.Resolve(tx.Resolve(n)) != tx.Resolve(n)) idempotent = false;
        }
        Check(idempotent, "exhaustive 65536-value idempotence in both directions");
        foreach (bool broad in new[] { false, true })
        foreach (bool rxGate in new[] { false, true })
        foreach (bool txGate in new[] { false, true })
        {
            var profile = ProtocolProfile.Create("R187237", rxGate, txGate, broad);
            bool rxApplied, txApplied;
            ushort inbound = profile.Rx.Resolve(1979, out rxApplied);
            ushort outbound = profile.Tx.Resolve(850, out txApplied);
            bool wantRx = broad && rxGate && !blocked;
            bool wantTx = broad && txGate && !blocked;
            Check(inbound == (wantRx ? 850 : 1979) && rxApplied == wantRx &&
                outbound == (wantTx ? 1979 : 850) && txApplied == wantTx,
                "Shu gates broad=" + broad + " RX=" + rxGate + " TX=" + txGate);
        }
        Rejects(() => new OpcodeRxResolver(true, new[] {
            new KeyValuePair<ushort, ushort>(1811, 1979), new KeyValuePair<ushort, ushort>(1979, 850) }), "RX chain still rejected");
        Rejects(() => new OpcodeTxResolver(true, new[] {
            new KeyValuePair<ushort, ushort>(850, 1979), new KeyValuePair<ushort, ushort>(1979, 1811) }), "TX chain still rejected");
        Rejects(() => new OpcodeRxResolver(true, new[] {
            new KeyValuePair<ushort, ushort>(1979, 850), new KeyValuePair<ushort, ushort>(1979, 717) }), "RX ambiguity still rejected");
        Rejects(() => new OpcodeTxResolver(true, new[] {
            new KeyValuePair<ushort, ushort>(850, 1979), new KeyValuePair<ushort, ushort>(850, 1811) }), "TX ambiguity still rejected");

        foreach (var p in BroadTestMappingSet.RxEntries) Console.WriteLine("MAP RX " + p.Key + " " + p.Value);
        foreach (var p in BroadTestMappingSet.TxEntries) Console.WriteLine("MAP TX " + p.Key + " " + p.Value);
        Console.WriteLine("COUNTS " + BroadTestMappingSet.RxEntries.Count + " " + BroadTestMappingSet.TxEntries.Count + " " +
            BroadTestMappingSet.ExcludedRxCount + " " + BroadTestMappingSet.ExcludedTxCount);
        Console.WriteLine("SUMMARY " + checks + " checks; " + failures + " failures");
        return failures == 0 ? 0 : 1;
    }
}

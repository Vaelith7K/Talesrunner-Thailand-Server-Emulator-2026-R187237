// Task 12-A.6 — headless acceptance cases for the RX resolver + manifest.
// Not part of the server build. Compile with Roslyn csc against the three subsystem
// files and run; exit code 0 = all pass. See tools/run_rx_acceptance.sh.
using System;
using System.Collections.Generic;
using AgentServer.Structuring.Opcode;

internal static class RxResolverAcceptance
{
	private static int _failed;

	private static void Check(bool cond, string label)
	{
		Console.WriteLine((cond ? "PASS " : "FAIL ") + label);
		if (!cond) _failed++;
	}

	private static int Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine("1 ACCEPTANCE CASE(S) FAILED");
			return 1;
		}
		Check(true, "authorization flags read: rx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx)
			+ " / tx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx));

		// 1. Disabled resolver preserves legacy behavior (raw passthrough).
		var off = new OpcodeRxResolver(false, new[] { new KeyValuePair<ushort, ushort>(1800, 1203) });
		Check(off.Resolve(1800) == 1800, "disabled resolver returns raw unchanged");
		Check(off.Resolve(858) == 858, "disabled resolver unknown passthrough");

		// 2. Enabled resolver translates an approved pair exactly once.
		var on = new OpcodeRxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1800, 1203) });
		Check(on.Resolve(1800) == 1203, "enabled translates 1800->1203 (GET_AVATAR_REQ)");
		Check(on.Resolve(1203) == 1203, "output logical is not re-resolved (translate once)");
		Check(on.Resolve(9999) == 9999, "unknown raw returns unchanged (no guessing)");

		// 3. Identity pairs are skipped (no pointless entries).
		var ident = new OpcodeRxResolver(true, new[] { new KeyValuePair<ushort, ushort>(15, 15) });
		Check(ident.Count == 0, "identity pair skipped");
		Check(ident.Resolve(15) == 15, "identity value unchanged");

		// 4. Output/input overlap is safe because Resolve performs one lookup only.
		var rxOneShot = new OpcodeRxResolver(true, new[] { new KeyValuePair<ushort, ushort>(896, 1716), new KeyValuePair<ushort, ushort>(1716, 1105) });
		Check(rxOneShot.Resolve(896) == 1716 && rxOneShot.Resolve(1716) == 1105,
			"RX one-shot mappings allow output/input overlap without recursive translation");

		// 5. Ambiguous raw key throws.
		bool ambThrew = false;
		try { _ = new OpcodeRxResolver(true, new[] { new KeyValuePair<ushort, ushort>(100, 200), new KeyValuePair<ushort, ushort>(100, 300) }); }
		catch (ArgumentException) { ambThrew = true; }
		Check(ambThrew, "ambiguous raw mapping throws");

		// 6. Manifest invariants (evidence-derived census).
		Check(R187237OpcodeTable.All.Count == 738, "manifest has 738 name-matched entries");
		int identity = 0, reshuffled = 0;
		foreach (var e in R187237OpcodeTable.All) { if (e.Identity) identity++; else reshuffled++; }
		Check(identity == 104, "manifest identity count == 104");
		Check(reshuffled == 634, "manifest reshuffled count == 634");
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx),
			"the shipped RX approval list is exactly the authorized set [" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + "]");

		// 6b. Full compatibility-test set: every one of the 633 reshuffled manifest rows
		// is active in both directions, including mappings whose output is another input.
		var fullRx = OpcodeRxResolver.FromBroadTestManifest(true, "R187237");
		var fullTx = OpcodeTxResolver.FromBroadTestManifest(true, "R187237");
		Check(fullRx.Count == 635 && fullTx.Count == 636, "independent broad files expose 635 RX and 636 TX pairs including approvals");
		bool fullRxCorrect = true, fullTxCorrect = true;
		foreach (var entry in R187237OpcodeTable.All)
		{
			if (entry.Identity) continue;
			if (fullRx.Resolve(entry.RawWire) != entry.Logical) fullRxCorrect = false;
			if (fullTx.Resolve(entry.Logical) != entry.RawWire) fullTxCorrect = false;
		}
		Check(fullRxCorrect, "all 633 RX manifest pairs resolve raw wire -> legacy logical");
		Check(fullTxCorrect, "all 633 TX manifest pairs resolve legacy logical -> raw wire");
		Check(fullRx.Resolve(1470) == 2042 && fullRx.Resolve(958) == 1470,
			"room leave 1470->2042 coexists with itemcube 958->1470");

		// 7. Capture-confirmed login pairs present with correct raw/logical.
		Check(Pair(1800, 1203, "eServer_GET_AVATAR_REQ"), "manifest GET_AVATAR_REQ 1800->1203");
		Check(Pair(1761, 1129, "eServer_LIVE_MSG"), "manifest LIVE_MSG 1761->1129");
		Check(Pair(217, 716, "eServer_GET_SERVER_TIME_REQ"), "manifest GET_SERVER_TIME_REQ 217->716");
		Check(Pair(780, 1764, "eServer_LOG_OUT_REQ"), "manifest LOG_OUT_REQ 780->1764");
		Check(Pair(1004, 429, "eServer_GAME_OPTION_SET_REQ"), "manifest GAME_OPTION_SET_REQ 1004->429");

		// 8. Increment 24 replaced "the production list is empty" with the boundary that always
		// mattered: through the shipped lists an authorized raw becomes its logical, and a raw the
		// owner did not approve — including every section 4 exclusion — stays the number it arrived with.
		var prod = OpcodeRxResolver.FromManifest(false, "R187237");
		Check(prod.Resolve(1800) == 1800, "a resolver built with the gate closed preserves raw, whatever the lists hold");
		var prodOpen = OpcodeRxResolver.FromManifest(true, "R187237");
		Check(prodOpen.Count == AuthorizationArgs.ApprovedRx.Count,
			"gate open on the shipped lists gives exactly as many active RX pairs as the owner approved [" + prodOpen.Count + "]");
		foreach (var p in AuthorizationArgs.ApprovedRx)
		{
			Check(prodOpen.Resolve(p.Key) == p.Value, "authorized RX " + p.Key + "->" + p.Value + " is live on the wire path");
		}
		foreach (var ex in AuthorizationArgs.ExcludedRx)
		{
			Check(prodOpen.Resolve(ex.Key) == ex.Key,
				"section 4 exclusion RX " + ex.Key + " is still not translated" + (ex.Value == 0 ? " (no approved logical side)" : " (not " + ex.Value + ")"));
		}

		// 9. Profile snapshot is immutable and conservative by default.
		Check(ProtocolProfile.Disabled.Rx.Resolve(1800) == 1800, "disabled profile rx passthrough");
		Check(ProtocolProfile.Disabled.Tx.Resolve(1555) == 1555, "disabled profile tx passthrough");
		var prof = ProtocolProfile.Create("R187237", false, false);
		Check(prof.ProfileId == "R187237" && prof.Rx.Resolve(1800) == 1800 && prof.Tx.Resolve(1555) == 1555, "profile snapshot id + conservative rx/tx");

		// 10. TX resolver: disabled passthrough, translate-once, unknown passthrough.
		var txOff = new OpcodeTxResolver(false, new[] { new KeyValuePair<ushort, ushort>(1555, 71) });
		Check(txOff.Resolve(1555) == 1555, "tx disabled returns logical unchanged");
		var txOn = new OpcodeTxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1555, 71), new KeyValuePair<ushort, ushort>(815, 377) });
		Check(txOn.Resolve(1555) == 71, "tx enabled translates 1555->71 (GET_AVATAR_ACK)");
		Check(txOn.Resolve(815) == 377, "tx enabled translates 815->377 (GAME_OPTION_GET_ACK)");
		Check(txOn.Resolve(71) == 71, "tx output wire is not re-resolved (translate once)");
		Check(txOn.Resolve(9999) == 9999, "tx unknown logical returns unchanged (no guessing)");

		// 11. TX identity skip, one-shot overlap, ambiguity guard.
		var txIdent = new OpcodeTxResolver(true, new[] { new KeyValuePair<ushort, ushort>(16, 16) });
		Check(txIdent.Count == 0 && txIdent.Resolve(16) == 16, "tx identity pair skipped");
		var txOneShot = new OpcodeTxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1555, 71), new KeyValuePair<ushort, ushort>(71, 12) });
		Check(txOneShot.Resolve(1555) == 71 && txOneShot.Resolve(71) == 12,
			"TX one-shot mappings allow output/input overlap without recursive translation");
		bool txAmbThrew = false;
		try { _ = new OpcodeTxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1555, 71), new KeyValuePair<ushort, ushort>(1555, 72) }); }
		catch (ArgumentException) { txAmbThrew = true; }
		Check(txAmbThrew, "tx ambiguous logical mapping throws");

		// 12. TX side of the same Increment 24 boundary: the two authorized logical opcodes reach
		// their wires, and the wire-71 collision the owner excluded by name stays unreachable because
		// nothing rewrites logical 71 (Divination) or logical 1746 (the third candidate) at all.
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"the shipped TX approval list is exactly the authorized set [" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + "]");
		Check(OpcodeTxResolver.FromManifest(false, "R187237").Resolve(1555) == 1555, "a TX resolver built with the gate closed preserves logical");
		var txProdOpen = OpcodeTxResolver.FromManifest(true, "R187237");
		Check(txProdOpen.Count == AuthorizationArgs.ApprovedTx.Count,
			"TX gate open on the shipped lists gives exactly as many active pairs as the owner approved [" + txProdOpen.Count + "]");
		foreach (var p in AuthorizationArgs.ApprovedTx)
		{
			Check(txProdOpen.Resolve(p.Key) == p.Value, "authorized TX logical " + p.Key + " -> wire " + p.Value + " is live on the egress path");
		}
		foreach (var ex in AuthorizationArgs.ExcludedTx)
		{
			Check(txProdOpen.Resolve(ex.Key) == ex.Key, "section 1/4 exclusion TX " + ex.Key + "->" + ex.Value + " is not live; logical " + ex.Key + " still leaves as " + ex.Key);
		}

		// 13. TX ACK pairs present in manifest with correct logical/raw (inverse of RX).
		Check(TxPair(1555, 71, "eServer_GET_AVATAR_ACK"), "manifest GET_AVATAR_ACK logical 1555 -> wire 71");
		Check(TxPair(815, 377, "eServer_GAME_OPTION_GET_ACK"), "manifest GAME_OPTION_GET_ACK logical 815 -> wire 377");

		// 14. Copy-before-mutate (TX-05 / ADR-6): rewriting the opcode on a private copy
		// must leave a caller-owned/shared buffer untouched. Mirrors EncryptPacket logic.
		byte[] shared = new byte[] { 0x13, 0x06, 0xAA, 0xBB }; // logical 1555 = 0x0613 LE
		ushort logicalOp = (ushort)(shared[0] | (shared[1] << 8));
		ushort wireOp = txOn.Resolve(logicalOp);
		byte[] copy = new byte[shared.Length];
		Buffer.BlockCopy(shared, 0, copy, 0, shared.Length);
		copy[0] = (byte)(wireOp & 0xFF);
		copy[1] = (byte)((wireOp >> 8) & 0xFF);
		Check(shared[0] == 0x13 && shared[1] == 0x06, "copy-before-mutate leaves shared buffer opcode intact");
		Check(copy[0] == 71 && copy[1] == 0 && copy[2] == 0xAA && copy[3] == 0xBB, "copy carries translated wire opcode + unchanged body");

		// 15. Increment 3 — TX wire-target collision (NOT a runtime approval; offline fixture).
		// GET_AVATAR_ACK candidate 1555->71. Logical 71 is Divination_CHECK_FREE_ASK
		// (CheckDivinationFree_ACK.cs:10 emits it; manifest raw=914). With only 1555->71
		// approved, an emission of logical 71 passes through as wire 71 => the client would
		// read it as GET_AVATAR_ACK. The resolver does NOT prevent this; collision analysis
		// must be external to the resolver.
		var txCollision = new OpcodeTxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1555, 71) });
		Check(txCollision.Resolve(1555) == 71, "collision fixture: 1555->71 translates");
		Check(txCollision.Resolve(71) == 71, "collision fixture: logical 71 passes through as wire 71 (wrong-dispatch risk)");

		// 16. Increment 3 — two logical sources may target the same wire (ambiguity guard
		// only rejects same KEY->different value). Proves the resolver alone cannot guarantee
		// a collision-free wire space. Synthetic fixture, not a mapping.
		var txSharedTarget = new OpcodeTxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1555, 71), new KeyValuePair<ushort, ushort>(999, 71) });
		Check(txSharedTarget.Count == 2 && txSharedTarget.Resolve(999) == 71, "shared wire target allowed (no ambiguity throw on distinct keys)");

		// 17. Increment 3 — output/input overlap is safe under one-shot translation; both rows can coexist.
		var txCoActivate = new OpcodeTxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1555, 71), new KeyValuePair<ushort, ushort>(71, 914) });
		Check(txCoActivate.Resolve(1555) == 71 && txCoActivate.Resolve(71) == 914,
			"co-activation 1555->71 + 71->914 is valid under translate-once");

		// 18. Increment 3 — RX output/input overlap fixture. Raw 1203 is independently a valid
		// client input, so the map must translate each original wire value exactly once.
		var rxCollision = new OpcodeRxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1800, 1203) });
		Check(rxCollision.Resolve(1203) == 1203, "rx fixture: logical 1203 passes through (no re-resolve)");
		var rxCoActivate = new OpcodeRxResolver(true, new[] { new KeyValuePair<ushort, ushort>(1800, 1203), new KeyValuePair<ushort, ushort>(1203, 819) });
		Check(rxCoActivate.Resolve(1800) == 1203 && rxCoActivate.Resolve(1203) == 819,
			"co-activation 1800->1203 + 1203->819 is valid under translate-once");

		// 19. Explicitly disabled TX resolver makes NO copy and leaves the buffer reference
		// intact (byte-identical to legacy). Mirrors EncryptPacket when Resolve returns input.
		byte[] legacyBuf = new byte[] { 0x13, 0x06, 0xAA };
		ushort offLogical = (ushort)(legacyBuf[0] | (legacyBuf[1] << 8));
		ushort offWire = OpcodeTxResolver.FromManifest(false, "R187237").Resolve(offLogical);
		bool offCopied = offWire != offLogical;
		Check(!offCopied && offWire == 1555, "default-OFF TX: no translation, no copy, opcode preserved");

		Console.WriteLine(_failed == 0 ? "ALL ACCEPTANCE CASES PASSED" : (_failed + " ACCEPTANCE CASE(S) FAILED"));
		return _failed == 0 ? 0 : 1;
	}

	private static bool TxPair(ushort logical, ushort raw, string name)
	{
		foreach (var e in R187237OpcodeTable.All)
		{
			if (e.Name == name) return e.Logical == logical && e.RawWire == raw;
		}
		return false;
	}

	private static bool Pair(ushort raw, ushort logical, string name)
	{
		foreach (var e in R187237OpcodeTable.All)
		{
			if (e.Name == name) return e.RawWire == raw && e.Logical == logical;
		}
		return false;
	}
}
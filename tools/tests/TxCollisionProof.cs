// Task 12 Increment 5 — headless TX collision proof (cases A/B/C) + evidence-crossing checks.
// Offline only: builds resolvers from explicit pair sets and from the shipped approval lists, and
// never opens a connection or reads bin/settings.ini. Since Task 13 Increment 24 the production
// lists are no longer empty, so section 5 judges them against the owner's authorization, which
// arrives as flags from tools/approved_activation_set.js. Compile with tools/run_tx_collision_proof.sh.
using System;
using System.Collections.Generic;
using System.Linq;
using AgentServer.Structuring.Opcode;

internal static class TxCollisionProof
{
	private static int _failed;

	private static void Check(bool cond, string label)
	{
		Console.WriteLine((cond ? "PASS " : "FAIL ") + label);
		if (!cond) _failed++;
	}

	private static KeyValuePair<ushort, ushort> TxPair(ushort logical, ushort raw)
	{
		return new KeyValuePair<ushort, ushort>(logical, raw);
	}

	private static R187237OpcodeTable.Entry ByName(string name)
	{
		return R187237OpcodeTable.All.FirstOrDefault(e => e.Name == name);
	}

	private static ProtocolMappingDescriptor Desc(ProtocolDirection dir, ushort raw, ushort logical, string ns, bool act)
	{
		return new ProtocolMappingDescriptor("AgentServer", ns, dir, raw, logical, "fixture", "evidence:fixture-line", EvidenceClass.CaptureConfirmed, BodyStatus.BodyVerified, CollisionStatus.None, act);
	}

	private static int Main(string[] args)
	{
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, AuthorizationArgs.AbsentReason());
			Console.WriteLine("1 TX COLLISION PROOF CHECK(S) FAILED");
			return 1;
		}
		Check(true, "authorization flags read: rx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx)
			+ " / tx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx));
		// The gate values were read out of AgentServer/AgentServer/Conf.cs by the module that built
		// these flags, so this is a claim about the shipped tree. It also stops section 5 below from
		// being satisfiable by a dormant input: with both gates closed, "nothing translates" needs no
		// authorization at all.
		Check(AuthorizationArgs.RxGate && AuthorizationArgs.TxGate,
			"the shipped Conf gate defaults are on/on (rx=" + AuthorizationArgs.RxGate + " tx=" + AuthorizationArgs.TxGate + "); a running server re-reads them from settings.ini, which this probe never opens, so the armed claims below are about the shipped defaults and the shipped lists");

		// ---- 0. The two instruments genuinely disagree on 71 and 1555 (computed, not asserted).
		Check((ushort)Opcodes.eServer_GET_AVATAR_ACK == 1555, "R186632 enum: eServer_GET_AVATAR_ACK = 1555");
		Check((ushort)Opcodes.eServer_Divination_CHECK_FREE_ASK == 71, "R186632 enum: eServer_Divination_CHECK_FREE_ASK = 71");
		R187237OpcodeTable.Entry avatarAck = ByName("eServer_GET_AVATAR_ACK");
		R187237OpcodeTable.Entry divinationAck = ByName("eServer_Divination_CHECK_FREE_ASK");
		Check(avatarAck.RawWire == 71 && avatarAck.Logical == 1555, "R187237 table: GET_AVATAR_ACK wire 71 <- logical 1555");
		Check(divinationAck.RawWire == 914 && divinationAck.Logical == 71, "R187237 table: Divination_CHECK_FREE_ASK wire 914 <- logical 71");

		// Uniqueness on both sides: each wire is claimed by exactly one name, each logical by one name.
		Check(R187237OpcodeTable.All.Count(e => e.RawWire == 71) == 1, "wire 71 claimed by exactly one R187237 name (GET_AVATAR_ACK)");
		Check(R187237OpcodeTable.All.Count(e => e.RawWire == 914) == 1, "wire 914 claimed by exactly one R187237 name (Divination)");
		Check(R187237OpcodeTable.All.Count(e => e.Logical == 71) == 1, "logical 71 belongs to exactly one packet (Divination)");
		Check(R187237OpcodeTable.All.Count(e => e.Logical == 1555) == 1, "logical 1555 belongs to exactly one packet (GET_AVATAR_ACK)");

		// Chain terminator must be PROVEN from the table, not assumed: TX keys are logical values,
		// and 914 is never a logical value, so the path 1555 -> 71 -> 914 cannot continue.
		Check(!R187237OpcodeTable.All.Any(e => e.Logical == 914), "chain terminator proof: 914 is not a TX key in the manifest");
		Check(!R187237OpcodeTable.All.Any(e => e.RawWire == 1555),
			"legacy avatar wire 1555 is claimed by another R187237 name (csv:1544 ROOMKIND_PLAYCOUNT_4_LIMITED_ACK) and has no server producer");

		// ---- CASE A: only 1555 -> 71 activated.
		OpcodeTxResolver caseA = new OpcodeTxResolver(true, new[] { TxPair(1555, 71) });
		Check(caseA.Resolve(1555) == 71, "A: GET_AVATAR_ACK (1555) exits on wire 71 = matches R187237 name row");
		Check(caseA.Resolve(71) == 71, "A: Divination ACK (71) is NOT translated, stays on wire 71");
		Check(caseA.Resolve(1555) == caseA.Resolve(71), "A: two different packets share ONE wire (71) -> wrong-dispatch risk");
		Check(caseA.Resolve(1200) == 1200 && caseA.Resolve(815) == 815, "A: unrelated logicals (1200 settings ACK, 815 game option) untouched");

		// ---- CASE B: only 71 -> 914 activated.
		OpcodeTxResolver caseB = new OpcodeTxResolver(true, new[] { TxPair(71, 914) });
		Check(caseB.Resolve(71) == 914, "B: Divination ACK (71) exits on wire 914 = matches R187237 name row");
		Check(caseB.Resolve(1555) == 1555, "B: GET_AVATAR_ACK stays on 1555, which R187237 names ROOMKIND_PLAYCOUNT_4_LIMITED_ACK");
		Check(caseB.Resolve(1555) != ByName("eServer_GET_AVATAR_ACK").RawWire, "B: avatar reply lands on the WRONG wire (not 71)");

		// ---- CASE C: both pairs together (the only self-consistent state for these two packets).
		bool chainGuardThrew = false;
		string chainMessage = string.Empty;
		try
		{
			_ = new OpcodeTxResolver(true, new[] { TxPair(1555, 71), TxPair(71, 914) });
		}
		catch (ArgumentException ex)
		{
			chainGuardThrew = true;
			chainMessage = ex.Message;
		}
		Check(chainGuardThrew, "C: current chain guard REFUSES the self-consistent pair set (construction fails)");
		Check(chainMessage.Contains("chain"), "C: guard reason is the chain check: " + chainMessage);

		// The intended combined behaviour, computed without constructing the rejected resolver:
		// on the domain {1555, 71} the pair set is injective and total, so each packet keeps its
		// own R187237 wire and no wire is shared.
		Dictionary<ushort, ushort> combined = new Dictionary<ushort, ushort> { { 1555, 71 }, { 71, 914 } };
		Check(combined.Values.Distinct().Count() == combined.Count, "C(designed): combined wire outputs are distinct (71 and 914)");
		Check(combined[1555] == ByName("eServer_GET_AVATAR_ACK").RawWire && combined[71] == ByName("eServer_Divination_CHECK_FREE_ASK").RawWire,
			"C(designed): each output equals that packet's own R187237 wire row");

		// ---- 2. Ambiguous-key rejection still holds (no silent last-write-wins).
		bool ambiguousThrew = false;
		try
		{
			_ = new OpcodeTxResolver(true, new[] { TxPair(1555, 71), TxPair(1555, 999) });
		}
		catch (ArgumentException)
		{
			ambiguousThrew = true;
		}
		Check(ambiguousThrew, "duplicate logical key with different wires is rejected, not guessed");

		// ---- 3. Shared wire target builds in the resolver but must be vetoed by admission.
		OpcodeTxResolver shared = new OpcodeTxResolver(true, new[] { TxPair(1555, 71), TxPair(1556, 71) });
		Check(shared.Count == 2, "two sources -> one wire builds (the resolver alone cannot see the ambiguity)");
		AdmissionReport sharedReport = new MappingAdmissionCatalog("AgentServer", "OuterGameProtocol", ProtocolDirection.Tx,
			new List<ProtocolMappingDescriptor> { Desc(ProtocolDirection.Tx, 71, 1555, "OuterGameProtocol", true), Desc(ProtocolDirection.Tx, 71, 1556, "OuterGameProtocol", true) }).Validate();
		Check(sharedReport.ActivePairs.Count == 0 && sharedReport.RejectedCount == 2, "admission catalog vetoes the shared-wire set even with activation permission");

		// ---- 4. Namespace isolation: an inner value equal to 71 must never enter the outer scope.
		// (Source shows inner enums are written in the SECOND field, e.g. GetGuildUserInfoACK.cs:11-12.)
		AdmissionReport innerReport = new MappingAdmissionCatalog("AgentServer", "OuterGameProtocol", ProtocolDirection.Tx,
			new List<ProtocolMappingDescriptor> { Desc(ProtocolDirection.Tx, 71, 71, "eGuildProtocol", true) }).Validate();
		Check(innerReport.ScopeExcludedCount == 1 && innerReport.ActivePairs.Count == 0, "inner-namespace value 71 excluded from the outer TX scope");

		// ---- 5. Unknown passthrough + the armed production lists.
		// Increment 24 replaced "the production TX manifest is EMPTY" and "default-OFF RX unchanged
		// alongside" — two dormancy claims — with the armed pair of claims: each shipped approval list is
		// exactly the set the owner authorized, a resolver built from it with the gate closed still
		// rewrites nothing, and with the gate open every authorized pair is live while every excluded
		// pair is demonstrably not. That last half is what CASE A above predicted, now measured on the
		// shipped lists rather than on a fixture.
		OpcodeTxResolver production = OpcodeTxResolver.FromManifest(false);
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx),
			"the shipped TX approval list is exactly the authorized set [" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + "]");
		Check(production.Count == AuthorizationArgs.ApprovedTx.Count,
			"a TX resolver built from the shipped list with the gate closed loads exactly the authorized pairs and nothing else [" + production.Count + "]");
		Check(production.Resolve(1555) == 1555 && production.Resolve(71) == 71 && production.Resolve(914) == 914,
			"gate closed on the armed list: 1555/71/914 still pass through byte-identical (legacy behavior holds whenever the gate is closed)");
		OpcodeTxResolver txArmed = OpcodeTxResolver.FromManifest(true);
		Check(txArmed.Count == AuthorizationArgs.ApprovedTx.Count,
			"TX gate open on the shipped list gives exactly as many live pairs as the owner approved [" + txArmed.Count + "]");
		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedTx)
		{
			Check(txArmed.Resolve(p.Key) == p.Value, "authorized TX logical " + p.Key + " -> wire " + p.Value + " is live on the egress path");
		}
		foreach (KeyValuePair<ushort, ushort> ex in AuthorizationArgs.ExcludedTx)
		{
			Check(txArmed.Resolve(ex.Key) == ex.Key,
				"section 1/4 exclusion TX " + ex.Key + "->" + ex.Value + " is not live; logical " + ex.Key + " still leaves as " + ex.Key);
		}
		// The live form of CASE A: on the shipped armed list 1555 leaves on wire 71 and logical 71 is not
		// rewritten, so two different packets share one wire exactly as the fixture predicted.
		Check(txArmed.Resolve(1555) == caseA.Resolve(1555) && txArmed.Resolve(71) == caseA.Resolve(71) && txArmed.Resolve(1555) == txArmed.Resolve(71),
			"armed production list behaves exactly like CASE A: GET_AVATAR_ACK and Divination's logical 71 share wire 71, so the wrong-dispatch risk is live, not hypothetical");
		OpcodeRxResolver productionRx = OpcodeRxResolver.FromManifest(false);
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx),
			"the shipped RX approval list alongside is exactly the authorized set [" + AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + "]");
		Check(productionRx.Count == AuthorizationArgs.ApprovedRx.Count && productionRx.Resolve(1800) == 1800,
			"RX gate closed on the armed list: " + productionRx.Count + " pairs loaded and 1800 still passes through (legacy behavior intact)");
		OpcodeRxResolver rxArmed = OpcodeRxResolver.FromManifest(true);
		Check(rxArmed.Count == AuthorizationArgs.ApprovedRx.Count,
			"RX gate open on the shipped list gives exactly as many live pairs as the owner approved [" + rxArmed.Count + "]");
		foreach (KeyValuePair<ushort, ushort> p in AuthorizationArgs.ApprovedRx)
		{
			Check(rxArmed.Resolve(p.Key) == p.Value, "authorized RX " + p.Key + "->" + p.Value + " is live on the dispatch path");
		}
		foreach (KeyValuePair<ushort, ushort> ex in AuthorizationArgs.ExcludedRx)
		{
			Check(rxArmed.Resolve(ex.Key) == ex.Key,
				"section 4 exclusion RX " + ex.Key + (ex.Value == 0 ? "" : "->" + ex.Value) + " is not live; raw " + ex.Key
				+ " still dispatches as " + ex.Key + (ex.Value == 0 ? " (the owner approved no logical side for it)" : " (not " + ex.Value + ")"));
		}

		// ---- 6. Translate-once: the boundary resolves the value read from bytes[0..1] exactly once,
		// so a mapping output is never fed back as an input (call sites ClientConnection.cs:216/231).
		OpcodeTxResolver singlePass = new OpcodeTxResolver(true, new[] { TxPair(1555, 71) });
		ushort wire = singlePass.Resolve(1555);
		Check(wire == 71 && singlePass.Resolve(wire) == 71, "single pass gives wire 71; 71 is not a key in case A, so a redundant re-resolve is a no-op");
		OpcodeTxResolver caseADiv = new OpcodeTxResolver(true, new[] { TxPair(1555, 71) });
		Check(caseADiv.Resolve(caseADiv.Resolve(1555)) == 71, "case A is chain-safe precisely because 71 has no mapping in that set");

		// ---- 7. The resolver is producer-blind: it sees one u16, not a packet kind. Any other
		// packet that ever puts value 71 in the first field would follow the same rule, which is
		// why the source census (only 3 producers, inner enums never first) is part of the proof.
		OpcodeTxResolver blind = new OpcodeTxResolver(true, new[] { TxPair(71, 914) });
		Check(blind.Resolve(71) == 914, "producer-blind: value 71 rewrites to 914 whatever packet emitted it");
		HashSet<ushort> innerSeventyOne = new HashSet<ushort> { (ushort)eGuildProtocol.GET_GUILD_USER_INFO_ACK, (ushort)eMyRoomProtocol.eMyRoomProtocol_GET_USERSLOT_INFO_FAILED_ACK };
		Check(innerSeventyOne.Count == 1 && innerSeventyOne.Contains((ushort)71),
			"two INNER-namespace members also equal 71; only the first-field census keeps them out of the outer TX key space");

		Console.WriteLine(_failed == 0 ? "TX COLLISION PROOF PASSED" : (_failed + " TX COLLISION PROOF CHECK(S) FAILED"));
		return _failed == 0 ? 0 : 1;
	}
}

using System;
using System.Collections.Generic;
using System.Linq;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// The outcome of one activation attempt. A rejected attempt exposes NO resolver: the constructor
	/// nulls both resolver fields whenever <see cref="ResolverConstructed"/> is false, so a caller cannot
	/// reach a half-approved mapping through a rejection. The constructor is internal — only
	/// <see cref="ActivationFactory"/> creates an outcome, and there is no public way to fabricate one.
	///
	/// "Resolver constructed" is an offline fact about this object. It is not production activation:
	/// nothing in the live path calls the factory, and the production resolvers still come from
	/// <c>ProtocolProfile.Create -&gt; FromManifest -&gt;</c> the empty approval lists.
	/// </summary>
	public sealed class ActivationFactoryResult
	{
		public ActivationCandidateSet Set { get; }

		/// <summary>The mandatory whole-set veto's verdict, preserved in full even when a later gate rejects.</summary>
		public ActivationSetVerdict Verdict { get; }

		public bool ResolverConstructed { get; }
		public OpcodeRxResolver Rx { get; }
		public OpcodeTxResolver Tx { get; }

		/// <summary>Every reason, from all six conditions, each in its own category. Never merged.</summary>
		public IReadOnlyList<ActivationSetFinding> Findings { get; }

		internal ActivationFactoryResult(ActivationCandidateSet set, ActivationSetVerdict verdict,
			bool resolverConstructed, IEnumerable<ActivationSetFinding> findings, OpcodeRxResolver rx, OpcodeTxResolver tx)
		{
			Set = set;
			Verdict = verdict;
			ResolverConstructed = resolverConstructed;
			Findings = Array.AsReadOnly((findings ?? Enumerable.Empty<ActivationSetFinding>()).ToArray());
			Rx = resolverConstructed ? rx : null;
			Tx = resolverConstructed ? tx : null;
		}

		public IReadOnlyList<string> Reasons
		{
			get { return Array.AsReadOnly(Findings.Select(f => f.ToString()).ToArray()); }
		}

		public string PrimaryCode
		{
			get { return Findings.Count == 0 ? string.Empty : Findings[0].Code; }
		}

		public bool HasCategory(ActivationFindingCategory category)
		{
			return Findings.Any(f => f.Category == category);
		}

		public IReadOnlyList<ActivationSetFinding> OfCategory(ActivationFindingCategory category)
		{
			return Array.AsReadOnly(Findings.Where(f => f.Category == category).ToArray()); }
	}

	/// <summary>
	/// Task 12 Increment 9E — the descriptor-carrying, operator-gated activation factory. DORMANT.
	///
	/// Six conditions are separate and all six are required. Passing one never implies another:
	///   1. the candidate set is structurally valid (9D snapshot),
	///   2. <see cref="ActivationSetVeto"/> accepts that exact set,
	///   3. every member is admitted by the supplied evidence ledger (namespace + domain + evidence),
	///   4. every member carries its own explicit <c>ActivationPermission</c>,
	///   5. an operator separately authorized THIS exact snapshot,
	///   6. production configuration enables the direction — which this factory neither reads nor changes.
	/// <see cref="ActivationSetVerdict.Accepted"/> alone is never sufficient: it satisfies condition 2 only.
	/// Condition 6 stays with <c>Conf</c> and <c>ProtocolProfile</c>, exactly as before.
	///
	/// Ledger policy (9E decision, fail closed): every proposed member must correspond to an exact catalog
	/// descriptor in the supplied ledger, matched by <see cref="ActivationCandidateSet.MemberIdentity"/> —
	/// process, namespace, direction, both numbers, packet name, evidence reference, evidence/body/collision
	/// class and permission. A member with no decision is an <c>Evidence</c> finding and stays in the
	/// evaluated result. Namespace registration and domain-range validity are NOT substitutes for evidence
	/// admission, no descriptor is created on the fly, and nothing is inferred from a matching opcode number
	/// or packet name. Automatic DG-04 recomputation for unseen members is deliberately not implemented.
	///
	/// The factory has no production call site. It is not connected to <c>ProtocolProfile.Create</c>,
	/// <c>ClientConnection</c> or <c>FromManifest</c>; it adds no fallback route and no bypass; it cannot
	/// open a gate or populate an approval list. Its product is an ENABLED resolver, which is precisely why
	/// wiring it into the live path is a separate, explicitly authorized activation decision.
	/// </summary>
	public static class ActivationFactory
	{
		public const string AuthorizationRequired = "activation-factory:authorization-required";
		public const string PermissionRequired = "activation-factory:permission-required";
		public const string MapMismatch = "activation-factory:map-mismatch";

		/// <summary>
		/// Attempt one activation of one exact immutable proposal. Returns a result either way; a rejection
		/// carries every finding and no resolver. Nothing here writes configuration, approval lists or the
		/// manifest, and nothing here is reachable from the live connection path.
		/// </summary>
		public static ActivationFactoryResult Activate(ActivationCandidateSet set,
			IEnumerable<AdmissionDecision> ledger, OperatorActivationAuthorization authorization)
		{
			if (set == null) throw new ArgumentNullException(nameof(set));

			// Materialized once: a lazy or one-shot ledger sequence must not change between reads.
			AdmissionDecision[] decisions = (ledger ?? Enumerable.Empty<AdmissionDecision>()).ToArray();

			// Conditions 1-3. Mandatory, with no overload that skips it and no way to supply a pre-approved verdict.
			ActivationSetVerdict verdict = ActivationSetVeto.Evaluate(set, decisions);
			var findings = new List<ActivationSetFinding>(verdict.Findings);

			// Condition 4: permission is per member. An accepted set whose members are all unpermitted is
			// still rejected, and one permitted member never lends its permission to another.
			foreach (ProtocolMappingDescriptor d in set.Proposed)
			{
				if (d.ActivationPermission) continue;
				KeyValuePair<ushort, ushort> pair = ActivationCandidateSet.Project(set.Direction, d);
				findings.Add(new ActivationSetFinding(ActivationFindingCategory.Permission, PermissionRequired,
					string.Format("{0}->{1} ({2}) carries no ActivationPermission; permission is per member, is never inherited from another member, and is not implied by an accepted veto",
						pair.Key, pair.Value, d.PacketName), new[] { pair }));
			}

			// Condition 5: a separate operator decision, bound by value to this exact snapshot.
			if (authorization == null)
			{
				findings.Add(new ActivationSetFinding(ActivationFindingCategory.Authorization, AuthorizationRequired,
					"no operator authorization was supplied; the factory never generates one, and an accepted veto is not an authorization",
					set.ResolverPairs));
			}
			else
			{
				findings.AddRange(authorization.Mismatches(set));
			}

			if (findings.Count > 0)
				return new ActivationFactoryResult(set, verdict, false, findings, null, null);

			// Conditions 1-5 all passed. Build from exactly the verdict's approved pairs: not from the
			// manifest, not from a filtered subset, not from a second projection. The resolver's own
			// constructor is unchanged and still runs its identity drop, ambiguity throw and chain guard.
			// enabled:true because the product of an activation is a translating resolver; dormancy comes
			// from the absence of any production call site, not from building a disabled one.
			IReadOnlyList<KeyValuePair<ushort, ushort>> approved = verdict.ApprovedPairs;
			OpcodeRxResolver rx = set.Direction == ProtocolDirection.Rx ? new OpcodeRxResolver(true, approved) : null;
			OpcodeTxResolver tx = set.Direction == ProtocolDirection.Tx ? new OpcodeTxResolver(true, approved) : null;
			int count = rx != null ? rx.Count : tx.Count;

			// The effective map must be exactly the proposal's non-identity translations. The map is built
			// only from the approved pairs, and the veto has already rejected repeats and ambiguous keys,
			// so equal counts plus a correct resolve for every proposed translation is an exact equality.
			var expected = new Dictionary<ushort, ushort>();
			foreach (KeyValuePair<ushort, ushort> p in set.TranslationPairs) expected[p.Key] = p.Value;
			bool exact = count == expected.Count;
			foreach (KeyValuePair<ushort, ushort> p in set.TranslationPairs)
				if (Resolve(rx, tx, p.Key) != p.Value) exact = false;
			foreach (KeyValuePair<ushort, ushort> p in set.ResolverPairs)
				if (p.Key == p.Value && Resolve(rx, tx, p.Key) != p.Key) exact = false;

			if (!exact)
			{
				findings.Add(new ActivationSetFinding(ActivationFindingCategory.Construction, MapMismatch,
					string.Format("the constructed {0} resolver holds {1} entries but the proposal defines {2} translations; the resolver is discarded, not returned",
						set.Direction, count, expected.Count), set.ResolverPairs));
				return new ActivationFactoryResult(set, verdict, false, findings, null, null);
			}

			return new ActivationFactoryResult(set, verdict, true, findings, rx, tx);
		}

		private static ushort Resolve(OpcodeRxResolver rx, OpcodeTxResolver tx, ushort value)
		{
			return rx != null ? rx.Resolve(value) : tx.Resolve(value);
		}
	}
}
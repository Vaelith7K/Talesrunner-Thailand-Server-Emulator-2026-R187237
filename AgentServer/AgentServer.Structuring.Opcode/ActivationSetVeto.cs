using System;
using System.Collections.Generic;
using System.Linq;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>Why a proposal was rejected. These never convert into one another (DG-03 requirement).</summary>
	public enum ActivationFindingCategory
	{
		/// <summary>The scope names a namespace the registry never declared (DG-01).</summary>
		Namespace,
		/// <summary>A number this namespace/surface cannot produce or carry (DG-04).</summary>
		Domain,
		/// <summary>A member's own evidence/body/collision verdict, quoted from the admission ledger.</summary>
		Evidence,
		/// <summary>The proposal is not a usable set: empty, repeated, out of scope, ambiguous, shared.</summary>
		SetIntegrity,
		/// <summary>An output is also an input inside this exact proposal (ADR-12-1 chain rule).</summary>
		ChainRisk,
		/// <summary>9E: a member carries no explicit ActivationPermission. Never emitted by the veto.</summary>
		Permission,
		/// <summary>9E: operator authorization is missing or not bound to this exact snapshot. Never emitted by the veto.</summary>
		Authorization,
		/// <summary>9E: a constructed resolver's effective map is not the proposal's translations. Never emitted by the veto.</summary>
		Construction,
	}

	/// <summary>One stable, categorized reason, with the exact pairs it is about.</summary>
	public sealed class ActivationSetFinding
	{
		public ActivationFindingCategory Category { get; }
		public string Code { get; }
		public string Reason { get; }
		public IReadOnlyList<KeyValuePair<ushort, ushort>> Pairs { get; }

		public ActivationSetFinding(ActivationFindingCategory category, string code, string reason,
			IEnumerable<KeyValuePair<ushort, ushort>> pairs)
		{
			Category = category;
			Code = code ?? string.Empty;
			Reason = reason ?? string.Empty;
			Pairs = Array.AsReadOnly((pairs ?? Enumerable.Empty<KeyValuePair<ushort, ushort>>()).ToArray());
		}

		public override string ToString()
		{
			return Category + "/" + Code + ": " + Reason
				+ (Pairs.Count == 0 ? string.Empty : " [" + string.Join(", ", Pairs.Select(p => p.Key + "->" + p.Value)) + "]");
		}
	}

	/// <summary>
	/// One chain inside the proposed set: the upstream pair whose output is re-used as an input, and
	/// every downstream pair that consumes it. Both halves are reported because both are co-activated.
	/// </summary>
	public sealed class ActivationChain
	{
		public KeyValuePair<ushort, ushort> Upstream { get; }
		public IReadOnlyList<KeyValuePair<ushort, ushort>> Downstream { get; }

		public ActivationChain(KeyValuePair<ushort, ushort> upstream, IEnumerable<KeyValuePair<ushort, ushort>> downstream)
		{
			Upstream = upstream;
			Downstream = Array.AsReadOnly((downstream ?? Enumerable.Empty<KeyValuePair<ushort, ushort>>()).ToArray());
		}

		public IReadOnlyList<KeyValuePair<ushort, ushort>> Involved
		{
			get { return Array.AsReadOnly(new[] { Upstream }.Concat(Downstream).ToArray()); }
		}

		public string Reason
		{
			get
			{
				return string.Format("chain risk {0}->{1}: output {1} is the input of {2} in the same proposed activation set",
					Upstream.Key, Upstream.Value,
					string.Join(", ", Downstream.Select(q => q.Key + "->" + q.Value)));
			}
		}
	}

	/// <summary>
	/// The whole-set outcome. A rejected set yields NO approved pairs: there is no safe subset to fall
	/// back to, and the risky member is never quietly dropped so the rest can proceed.
	/// </summary>
	public sealed class ActivationSetVerdict
	{
		public ActivationCandidateSet Set { get; }
		public bool Accepted { get; }
		public IReadOnlyList<ActivationSetFinding> Findings { get; }

		/// <summary>What was evaluated, always: the exact proposed pairs, even when the set is rejected.</summary>
		public IReadOnlyList<KeyValuePair<ushort, ushort>> EvaluatedPairs { get; }

		/// <summary>
		/// What would be handed to a resolver IF activation were separately authorized. Empty on rejection.
		/// Acceptance is a validation result, not an activation: the gates and the approval lists are untouched.
		/// </summary>
		public IReadOnlyList<KeyValuePair<ushort, ushort>> ApprovedPairs { get; }

		/// <summary>Approved pairs whose descriptor also carries the operator's ActivationPermission. Empty while gated.</summary>
		public IReadOnlyList<KeyValuePair<ushort, ushort>> PermittedPairs { get; }

		public ActivationSetVerdict(ActivationCandidateSet set, bool accepted, IEnumerable<ActivationSetFinding> findings,
			IEnumerable<KeyValuePair<ushort, ushort>> evaluatedPairs, IEnumerable<KeyValuePair<ushort, ushort>> approvedPairs,
			IEnumerable<KeyValuePair<ushort, ushort>> permittedPairs)
		{
			Set = set;
			Accepted = accepted;
			Findings = Array.AsReadOnly((findings ?? Enumerable.Empty<ActivationSetFinding>()).ToArray());
			EvaluatedPairs = Array.AsReadOnly((evaluatedPairs ?? Enumerable.Empty<KeyValuePair<ushort, ushort>>()).ToArray());
			ApprovedPairs = Array.AsReadOnly((approvedPairs ?? Enumerable.Empty<KeyValuePair<ushort, ushort>>()).ToArray());
			PermittedPairs = Array.AsReadOnly((permittedPairs ?? Enumerable.Empty<KeyValuePair<ushort, ushort>>()).ToArray());
		}

		public IReadOnlyList<string> Reasons
		{
			get { return Array.AsReadOnly(Findings.Select(f => f.ToString()).ToArray()); }
		}

		public bool HasCategory(ActivationFindingCategory category)
		{
			return Findings.Any(f => f.Category == category);
		}

		public IReadOnlyList<ActivationSetFinding> OfCategory(ActivationFindingCategory category)
		{
			return Array.AsReadOnly(Findings.Where(f => f.Category == category).ToArray());
		}
	}

	/// <summary>
	/// Task 12 Increment 9D (DG-03, ADR-12-1) — the whole-set veto, applied to the EXACT proposed
	/// activation set and to nothing else.
	///
	/// The rule the ADR accepted is a set rule, not a row rule: if one member's output is another
	/// member's input inside the same proposal, the whole proposal is rejected. The 735-row manifest is
	/// an offline reference, not a proposal, so a number appearing elsewhere in it says nothing about a
	/// set that does not contain the other half of the chain.
	///
	/// Two callers share this one contract:
	///   * the catalog (<see cref="MappingAdmissionCatalog.ProposeActivation"/>), which supplies the
	///     admission ledger so each member keeps its own namespace/domain/evidence reason verbatim;
	///   * the activation boundary, which in this architecture is the resolver constructor. That
	///     constructor receives pairs only, so <see cref="Evaluate(ActivationCandidateSet)"/> is the
	///     pair-only form: it runs the identical set rules and then fails closed because no evidence is
	///     available. It can never accept, and it never activates anything.
	///
	/// The resolvers themselves are unchanged: their existing constructor guard already fails closed
	/// before any mapping becomes reachable, and <see cref="Chains"/> is the same predicate over the
	/// same pairs, which the 9D suite proves by feeding both the real constructor and this contract.
	/// </summary>
	public static class ActivationSetVeto
	{
		public const string EmptySet = "activation-set:empty";
		public const string DuplicatePair = "activation-set:duplicate-pair";
		public const string OutOfScope = "activation-set:out-of-scope";
		public const string AmbiguousKey = "activation-set:ambiguous-key";
		public const string SharedTarget = "activation-set:shared-target";
		public const string ChainRisk = "activation-set:chain-risk";
		public const string MemberNotAdmitted = "activation-set:member-not-admitted";
		public const string EvidenceUnavailable = "activation-set:evidence-unavailable";

		private static readonly KeyValuePair<ushort, ushort>[] NoPairs = new KeyValuePair<ushort, ushort>[0];

		/// <summary>Pair-only form for a boundary that has no admission ledger. Always fails closed.</summary>
		public static ActivationSetVerdict Evaluate(ActivationCandidateSet set)
		{
			return Evaluate(set, null);
		}

		/// <summary>
		/// Evaluate exactly <paramref name="set"/>. When <paramref name="ledger"/> is supplied, member
		/// reasons are inherited from it verbatim; set-level rules are always recomputed over the
		/// proposal, never inherited from the backlog the ledger was computed against.
		/// </summary>
		public static ActivationSetVerdict Evaluate(ActivationCandidateSet set, IEnumerable<AdmissionDecision> ledger)
		{
			if (set == null) throw new ArgumentNullException(nameof(set));
			var findings = new List<ActivationSetFinding>();
			IReadOnlyList<KeyValuePair<ushort, ushort>> pairs = set.ResolverPairs;

			if (!set.ScopeRegistered)
			{
				findings.Add(new ActivationSetFinding(ActivationFindingCategory.Namespace,
					ProtocolDomainValidator.NamespaceNotRegistered,
					string.Format("{0}: scope namespace \"{1}\" is not registered; no implicit scope is created",
						ProtocolDomainValidator.NamespaceNotRegistered, set.Namespace), NoPairs));
			}

			if (set.Proposed.Count == 0)
			{
				findings.Add(new ActivationSetFinding(ActivationFindingCategory.SetIntegrity, EmptySet,
					"an activation operation must propose at least one mapping; an empty proposal is rejected, not treated as a successful no-op", NoPairs));
			}

			// Set identity: a repeated pair is a malformed proposal. The resolver dictionary would
			// collapse it silently, so the veto refuses it instead of changing what was proposed.
			foreach (IGrouping<uint, KeyValuePair<ushort, ushort>> g in pairs.GroupBy(Pack).Where(g => g.Count() > 1))
			{
				KeyValuePair<ushort, ushort> p = g.First();
				findings.Add(new ActivationSetFinding(ActivationFindingCategory.SetIntegrity, DuplicatePair,
					string.Format("pair {0}->{1} was proposed {2} times; a resolver would silently collapse the copies, so the proposal is rejected rather than deduplicated",
						p.Key, p.Value, g.Count()), new[] { p }));
			}

			// The constructor drops identity pairs before building its map, so the map-level rules run
			// over the same population it would: non-identity pairs only.
			List<KeyValuePair<ushort, ushort>> mapped = pairs.Where(p => p.Key != p.Value).ToList();
			foreach (IGrouping<ushort, KeyValuePair<ushort, ushort>> g in mapped.GroupBy(p => p.Key))
			{
				List<ushort> targets = g.Select(p => p.Value).Distinct().ToList();
				if (targets.Count > 1)
				{
					findings.Add(new ActivationSetFinding(ActivationFindingCategory.SetIntegrity, AmbiguousKey,
						string.Format("key {0} was proposed with {1} different targets ({2}); the resolver constructor rejects this as an ambiguous mapping",
							g.Key, targets.Count, string.Join(", ", targets)), g.ToList()));
				}
			}
			foreach (IGrouping<ushort, KeyValuePair<ushort, ushort>> g in mapped.GroupBy(p => p.Value))
			{
				List<ushort> sources = g.Select(p => p.Key).Distinct().ToList();
				if (sources.Count > 1)
				{
					findings.Add(new ActivationSetFinding(ActivationFindingCategory.SetIntegrity, SharedTarget,
						string.Format("target {0} was proposed from {1} different sources ({2}); two inputs cannot share one output in a single activation set",
							g.Key, sources.Count, string.Join(", ", sources)), g.ToList()));
				}
			}

			foreach (ActivationChain chain in Chains(pairs))
			{
				findings.Add(new ActivationSetFinding(ActivationFindingCategory.ChainRisk, ChainRisk, chain.Reason, chain.Involved));
			}

			if (ledger == null)
			{
				findings.Add(new ActivationSetFinding(ActivationFindingCategory.Evidence, EvidenceUnavailable,
					"the activation boundary was handed pairs only: no admission ledger, so no member's evidence, body or collision status is known and the set cannot be accepted",
					pairs));
			}
			else
			{
				AddMemberFindings(set, ledger, findings);
			}

			bool accepted = findings.Count == 0;
			IEnumerable<KeyValuePair<ushort, ushort>> approved = accepted ? pairs : Enumerable.Empty<KeyValuePair<ushort, ushort>>();
			IEnumerable<KeyValuePair<ushort, ushort>> permitted = accepted
				? set.Proposed.Where(d => d.ActivationPermission).Select(d => ActivationCandidateSet.Project(set.Direction, d))
				: Enumerable.Empty<KeyValuePair<ushort, ushort>>();
			return new ActivationSetVerdict(set, accepted, findings, pairs, approved, permitted);
		}

		private static void AddMemberFindings(ActivationCandidateSet set, IEnumerable<AdmissionDecision> ledger,
			List<ActivationSetFinding> findings)
		{
			var byIdentity = new Dictionary<string, AdmissionDecision>(StringComparer.Ordinal);
			foreach (AdmissionDecision decision in ledger ?? Enumerable.Empty<AdmissionDecision>())
			{
				if (decision == null || decision.Descriptor == null) continue;
				string key = ActivationCandidateSet.MemberIdentity(decision.Descriptor);
				if (!byIdentity.ContainsKey(key)) byIdentity[key] = decision;
			}

			foreach (ProtocolMappingDescriptor d in set.Proposed)
			{
				KeyValuePair<ushort, ushort> pair = ActivationCandidateSet.Project(set.Direction, d);
				if (!set.IsInScope(d))
				{
					findings.Add(new ActivationSetFinding(ActivationFindingCategory.SetIntegrity, OutOfScope,
						string.Format("{0}->{1} belongs to {2}/{3}/{4}, not the proposed scope {5}/{6}/{7}",
							pair.Key, pair.Value, d.Process, d.Namespace, d.Direction, set.Process, set.Namespace, set.Direction),
						new[] { pair }));
					continue;
				}

				AdmissionDecision decision;
				if (!byIdentity.TryGetValue(ActivationCandidateSet.MemberIdentity(d), out decision)
					|| !ActivationCandidateSet.SameMember(d, decision.Descriptor))
				{
					findings.Add(new ActivationSetFinding(ActivationFindingCategory.Evidence, MemberNotAdmitted,
						string.Format("{0}->{1} has no admission decision in the supplied ledger, so its evidence is unknown; member={2}",
							pair.Key, pair.Value, ActivationCandidateSet.MemberIdentity(d)),
						new[] { pair }));
					continue;
				}

				if (decision.RejectedByNamespace)
				{
					findings.Add(new ActivationSetFinding(ActivationFindingCategory.Namespace,
						ProtocolDomainValidator.NamespaceNotRegistered, decision.Reason, new[] { pair }));
				}
				else if (decision.RejectedByDomain)
				{
					findings.Add(new ActivationSetFinding(ActivationFindingCategory.Domain,
						CodeOf(decision.Reason), decision.Reason, new[] { pair }));
				}
				else if (decision.EvidenceStatus != AdmissionStatus.Admitted)
				{
					// EvidenceStatus is the member's own verdict with the backlog's set-level rules
					// removed, so a pair is never rejected here for a chain it is not part of.
					findings.Add(new ActivationSetFinding(ActivationFindingCategory.Evidence,
						MemberNotAdmitted, decision.EvidenceReason, new[] { pair }));
				}
			}
		}

		/// <summary>
		/// The ADR-12-1 chain rule over an exact pair set: an output that is also an input of the same
		/// set. This is the resolver constructors' guard (<c>map.ContainsKey(pair.Value)</c>) widened only
		/// to report the downstream half as well; the population and the predicate are identical.
		/// Identity pairs are excluded because the constructors drop them before the guard runs.
		/// </summary>
		public static IReadOnlyList<ActivationChain> Chains(IEnumerable<KeyValuePair<ushort, ushort>> resolverPairs)
		{
			List<KeyValuePair<ushort, ushort>> mapped = (resolverPairs ?? Enumerable.Empty<KeyValuePair<ushort, ushort>>())
				.Where(p => p.Key != p.Value).ToList();
			var keys = new HashSet<ushort>(mapped.Select(p => p.Key));
			var chains = new List<ActivationChain>();
			var reported = new HashSet<uint>();
			foreach (KeyValuePair<ushort, ushort> p in mapped)
			{
				if (!keys.Contains(p.Value) || !reported.Add(Pack(p))) continue;
				List<KeyValuePair<ushort, ushort>> downstream = mapped.Where(q => q.Key == p.Value)
					.GroupBy(Pack).Select(g => g.First()).ToList();
				chains.Add(new ActivationChain(p, downstream));
			}
			return chains;
		}

		private static uint Pack(KeyValuePair<ushort, ushort> p)
		{
			return ((uint)p.Key << 16) | p.Value;
		}

		/// <summary>The stable code at the head of a domain reason ("out-of-domain:declared-range: ...").</summary>
		private static string CodeOf(string reason)
		{
			string text = reason ?? string.Empty;
			int split = text.IndexOf(": ", StringComparison.Ordinal);
			return split <= 0 ? text : text.Substring(0, split);
		}
	}
}
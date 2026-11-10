using System;
using System.Collections.Generic;
using System.Linq;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12 Increment 9E — an operator's SEPARATE authorization for one exact activation proposal.
	///
	/// This is condition 5 of the activation boundary and it is independent of the other five: a
	/// structurally valid set, an accepted whole-set veto, admitted evidence, in-domain numbers and
	/// per-member ActivationPermission still do not authorize anything. The authorization is bound by
	/// value to the complete scope identity (process, namespace, registry identity, direction), the
	/// proposal's provenance, its member count and its order-sensitive SHA-256 fingerprint, so it can
	/// never be carried over to a different, reordered, altered or later snapshot.
	///
	/// The object is immutable and holds no collection: its identity is the fingerprint string, not a
	/// mutable list and not an object reference. It is a declaration of an out-of-band operator
	/// decision (named operator + auditable reference); this tree has no key infrastructure, so the
	/// factory can verify the BINDING but cannot verify the operator's real-world identity. That limit
	/// is recorded rather than hidden.
	///
	/// Creating one is the operator's side of the boundary. <see cref="ActivationFactory"/> never calls
	/// <see cref="ForCandidateSet"/>, never generates an authorization, and rejects a missing one.
	/// </summary>
	public sealed class OperatorActivationAuthorization
	{
		/// <summary>The fingerprint scope marker ActivationCandidateSet uses for a namespace nobody declared.</summary>
		public const string UnregisteredScope = "(unregistered)";

		public const string ProcessMismatch = "activation-authorization:process-mismatch";
		public const string NamespaceMismatch = "activation-authorization:namespace-mismatch";
		public const string ScopeIdentityMismatch = "activation-authorization:scope-identity-mismatch";
		public const string DirectionMismatch = "activation-authorization:direction-mismatch";
		public const string ProvenanceMismatch = "activation-authorization:provenance-mismatch";
		public const string MemberCountMismatch = "activation-authorization:member-count-mismatch";
		public const string FingerprintMismatch = "activation-authorization:fingerprint-mismatch";

		public string OperatorId { get; }

		/// <summary>Where the decision is recorded outside this process (ticket, change record, signed note).</summary>
		public string AuthorizationRef { get; }

		public string Process { get; }
		public string Namespace { get; }
		public string ScopeNamespaceId { get; }
		public ProtocolDirection Direction { get; }
		public string Provenance { get; }

		/// <summary>The exact proposal's <see cref="ActivationCandidateSet.Digest"/>: 64 lowercase hex characters.</summary>
		public string CandidateSetDigest { get; }

		public int MemberCount { get; }

		public OperatorActivationAuthorization(string operatorId, string authorizationRef, string process,
			string @namespace, string scopeNamespaceId, ProtocolDirection direction, string provenance,
			string candidateSetDigest, int memberCount)
		{
			if (string.IsNullOrWhiteSpace(operatorId)) throw new ArgumentException("operator id required: an authorization must name who decided", nameof(operatorId));
			if (string.IsNullOrWhiteSpace(authorizationRef)) throw new ArgumentException("authorization reference required: the decision must be auditable outside this process", nameof(authorizationRef));
			if (string.IsNullOrWhiteSpace(process)) throw new ArgumentException("process required", nameof(process));
			if (string.IsNullOrWhiteSpace(@namespace)) throw new ArgumentException("namespace required", nameof(@namespace));
			if (string.IsNullOrWhiteSpace(provenance)) throw new ArgumentException("provenance required: the authorization binds the proposal's own provenance", nameof(provenance));
			if (!IsFingerprint(candidateSetDigest)) throw new ArgumentException("a 64-character lowercase SHA-256 candidate-set fingerprint is required; an authorization without one binds nothing", nameof(candidateSetDigest));
			if (memberCount <= 0) throw new ArgumentException("an authorization must bind a non-empty proposal", nameof(memberCount));

			OperatorId = operatorId;
			AuthorizationRef = authorizationRef;
			Process = process;
			Namespace = @namespace;
			ScopeNamespaceId = string.IsNullOrWhiteSpace(scopeNamespaceId) ? UnregisteredScope : scopeNamespaceId;
			Direction = direction;
			Provenance = provenance;
			CandidateSetDigest = candidateSetDigest;
			MemberCount = memberCount;
		}

		/// <summary>
		/// Bind an authorization to the exact immutable snapshot the operator reviewed. Operator-side helper:
		/// the factory never calls it, so supplying an authorization is always an explicit input.
		/// </summary>
		public static OperatorActivationAuthorization ForCandidateSet(ActivationCandidateSet set, string operatorId, string authorizationRef)
		{
			if (set == null) throw new ArgumentNullException(nameof(set));
			return new OperatorActivationAuthorization(operatorId, authorizationRef, set.Process, set.Namespace,
				set.ScopeNamespaceId, set.Direction, set.Provenance, set.Digest, set.Proposed.Count);
		}

		public bool Matches(ActivationCandidateSet set)
		{
			return Mismatches(set).Count == 0;
		}

		/// <summary>
		/// Every bound field that differs, as a stable categorized finding. All differences are reported,
		/// not just the first, and a fingerprint difference is never rewritten into a scope difference.
		/// </summary>
		public IReadOnlyList<ActivationSetFinding> Mismatches(ActivationCandidateSet set)
		{
			if (set == null) throw new ArgumentNullException(nameof(set));
			var findings = new List<ActivationSetFinding>();
			IReadOnlyList<KeyValuePair<ushort, ushort>> pairs = set.ResolverPairs;

			if (!Same(Process, set.Process))
				findings.Add(Difference(ProcessMismatch, "process", Process, set.Process, pairs));
			if (!Same(Namespace, set.Namespace))
				findings.Add(Difference(NamespaceMismatch, "namespace", Namespace, set.Namespace, pairs));
			if (!Same(ScopeNamespaceId, set.ScopeNamespaceId ?? UnregisteredScope))
				findings.Add(Difference(ScopeIdentityMismatch, "registry scope identity", ScopeNamespaceId, set.ScopeNamespaceId ?? UnregisteredScope, pairs));
			if (Direction != set.Direction)
				findings.Add(Difference(DirectionMismatch, "direction", Direction.ToString(), set.Direction.ToString(), pairs));
			if (!Same(Provenance, set.Provenance))
				findings.Add(Difference(ProvenanceMismatch, "provenance", Provenance, set.Provenance, pairs));
			if (MemberCount != set.Proposed.Count)
				findings.Add(Difference(MemberCountMismatch, "member count", MemberCount.ToString(), set.Proposed.Count.ToString(), pairs));
			if (!Same(CandidateSetDigest, set.Digest))
				findings.Add(Difference(FingerprintMismatch, "candidate-set fingerprint", CandidateSetDigest, set.Digest, pairs));

			return Array.AsReadOnly(findings.ToArray());
		}

		public override string ToString()
		{
			return string.Format("{0} by {1} ({2}) for {3}/{4}/{5} provenance \"{6}\" members={7} digest={8}",
				GetType().Name, OperatorId, AuthorizationRef, Process, Namespace, Direction, Provenance, MemberCount, CandidateSetDigest);
		}

		private static ActivationSetFinding Difference(string code, string field, string authorized, string proposed,
			IEnumerable<KeyValuePair<ushort, ushort>> pairs)
		{
			return new ActivationSetFinding(ActivationFindingCategory.Authorization, code,
				string.Format("operator authorization {0} binds {1}=\"{2}\" but the proposal has \"{3}\"; the authorization is for a different candidate set and is not reused",
					code, field, authorized, proposed), pairs);
		}

		private static bool Same(string a, string b)
		{
			return string.Equals(a, b, StringComparison.Ordinal);
		}

		private static bool IsFingerprint(string text)
		{
			if (text == null || text.Length != 64) return false;
			foreach (char c in text)
			{
				bool hex = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f');
				if (!hex) return false;
			}
			return true;
		}
	}
}
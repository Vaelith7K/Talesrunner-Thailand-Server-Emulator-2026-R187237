using System;
using System.Collections.Generic;
using System.Linq;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>One descriptor's computed admission decision (never self-asserted).</summary>
	public sealed class AdmissionDecision
	{
		public ProtocolMappingDescriptor Descriptor { get; }
		public AdmissionStatus Status { get; }
		public string Reason { get; }
		/// <summary>True when the rejection came from the namespace/surface domain, not from evidence.</summary>
		public bool RejectedByDomain { get; }
		/// <summary>True when the scope named a namespace the registry never declared.</summary>
		public bool RejectedByNamespace { get; }

		public AdmissionDecision(ProtocolMappingDescriptor descriptor, AdmissionStatus status, string reason,
			bool rejectedByDomain = false, bool rejectedByNamespace = false)
		{
			Descriptor = descriptor;
			Status = status;
			Reason = reason ?? string.Empty;
			RejectedByDomain = rejectedByDomain;
			RejectedByNamespace = rejectedByNamespace;
		}
	}

	public sealed class AdmissionReport
	{
		public IReadOnlyList<AdmissionDecision> Decisions { get; }
		/// <summary>Runtime-usable pairs: Admitted AND ActivationPermission AND non-identity. Empty while gated.</summary>
		public IReadOnlyList<KeyValuePair<ushort, ushort>> ActivePairs { get; }
		public IReadOnlyList<string> Collisions { get; }
		public int ScopeExcludedCount { get; }
		/// <summary>Domain rejections, counted apart from evidence rejections (DG-04 requirement 7).</summary>
		public int DomainRejectedCount { get; }
		/// <summary>Rejections caused by a namespace nobody declared, counted apart from both.</summary>
		public int NamespaceRejectedCount { get; }
		/// <summary>Named registry problems found while resolving this scope (never silent).</summary>
		public IReadOnlyList<string> ValidationErrors { get; }

		public AdmissionReport(IReadOnlyList<AdmissionDecision> decisions, IReadOnlyList<KeyValuePair<ushort, ushort>> activePairs, IReadOnlyList<string> collisions, int scopeExcludedCount,
			int domainRejectedCount = 0, int namespaceRejectedCount = 0, IReadOnlyList<string> validationErrors = null)
		{
			Decisions = decisions;
			ActivePairs = activePairs;
			Collisions = collisions;
			ScopeExcludedCount = scopeExcludedCount;
			DomainRejectedCount = domainRejectedCount;
			NamespaceRejectedCount = namespaceRejectedCount;
			ValidationErrors = validationErrors ?? new string[0];
		}

		public int AdmittedCount => Decisions.Count(d => d.Status == AdmissionStatus.Admitted);
		public int CandidateCount => Decisions.Count(d => d.Status == AdmissionStatus.Candidate);
		public int RejectedCount => Decisions.Count(d => d.Status == AdmissionStatus.Rejected);
		/// <summary>Rejections from evidence or set-level rules only, with scope exclusion separated out.</summary>
		public int EvidenceRejectedCount => RejectedCount - DomainRejectedCount - NamespaceRejectedCount - ScopeExcludedCount;
	}

	/// <summary>
	/// Task 12-A.4 (Increment 4) — descriptor-based admission for ONE scope
	/// (process + namespace + direction). Enforces the confirmed admission rules:
	/// - Scope isolation: descriptors outside this process/namespace/direction are excluded,
	///   so an eRoom/RoomServer mapping can never leak into the Agent outer resolver.
	/// - A name match alone is never admitted (Candidate at most).
	/// - Admission requires SourceVerified/CaptureConfirmed evidence + BodyVerified + no
	///   blocking collision. Conflict/Unknown are rejected.
	/// - Set-level guards reject duplicate keys (ambiguous raw/target), shared targets
	///   (two sources -> one wire), and chain risk (an output that is itself a key).
	/// - ActivePairs is empty unless a descriptor is Admitted AND ActivationPermission=true.
	///
	/// Increment 9C adds two integrity layers in front of the evidence rules; both can only reject
	/// more, never admit more (DG-01 first half / DG-04):
	/// - Scope is resolved through <see cref="ProtocolNamespaceRegistry"/>, so scope equality is a
	///   declared identity rather than a string comparison, and a namespace the registry never
	///   declared is a named error that admits nothing instead of an implicit new scope.
	/// - An in-scope descriptor is domain-checked against its own namespace and surface
	///   (<see cref="ProtocolDomainValidator"/>); a number the protocol cannot produce, or that its
	///   transport cannot carry, is rejected out-of-domain and counted separately from evidence.
	/// The chain guard, the evidence rules and the population the collision sets run over are
	/// untouched, so these layers cannot rewrite a verdict that already existed.
	/// This catalog is inert: the runtime resolver still reads the (empty) approval lists.
	/// Nothing here is wired into ClientConnection; it is offline-verifiable infrastructure.
	/// </summary>
	public sealed class MappingAdmissionCatalog
	{
		public string Process { get; }
		public string Namespace { get; }
		public ProtocolDirection Direction { get; }

		/// <summary>The registry entry this scope resolves to, or null when the string declares nothing.</summary>
		public ProtocolNamespaceEntry ScopeNamespaceEntry { get { return _scopeEntry; } }
		public bool ScopeNamespaceRegistered { get { return _scopeEntry != null; } }

		private readonly ProtocolNamespaceEntry _scopeEntry;
		private readonly List<string> _errors = new List<string>();
		private readonly List<ProtocolMappingDescriptor> _inScope = new List<ProtocolMappingDescriptor>();
		private readonly List<ProtocolMappingDescriptor> _excluded = new List<ProtocolMappingDescriptor>();

		public MappingAdmissionCatalog(string process, string @namespace, ProtocolDirection direction, IEnumerable<ProtocolMappingDescriptor> descriptors)
		{
			Process = process;
			Namespace = @namespace;
			Direction = direction;
			if (!ProtocolNamespaceRegistry.TryResolve(@namespace, out _scopeEntry))
				_errors.Add(string.Format("{0}: scope namespace \"{1}\" is not declared in ProtocolNamespaceRegistry, so it cannot be an admission scope",
					ProtocolDomainValidator.NamespaceNotRegistered, @namespace));

			foreach (ProtocolMappingDescriptor d in descriptors ?? Enumerable.Empty<ProtocolMappingDescriptor>())
			{
				if (d == null) continue;
				ProtocolNamespaceEntry entry;
				if (!ProtocolNamespaceRegistry.TryResolve(d.Namespace, out entry))
					_errors.Add(string.Format("{0}: descriptor namespace \"{1}\" ({2}->{3}) is not declared in ProtocolNamespaceRegistry",
						ProtocolDomainValidator.NamespaceNotRegistered, d.Namespace, d.RawWire, d.Logical));
				if (d.Process == process && NamespaceMatches(d.Namespace) && d.Direction == direction)
				{
					_inScope.Add(d);
				}
				else
				{
					_excluded.Add(d);
				}
			}
		}

		/// <summary>
		/// Registry identity decides scope membership. When either side is unregistered there is no
		/// identity to compare, so the strings are compared only to keep an unregistered descriptor
		/// beside the equally unregistered scope it was written against - and Validate() then refuses
		/// that whole scope rather than inventing it.
		/// </summary>
		private bool NamespaceMatches(string descriptorNamespace)
		{
			ProtocolNamespaceEntry entry;
			if (ScopeNamespaceEntry != null && ProtocolNamespaceRegistry.TryResolve(descriptorNamespace, out entry))
				return string.Equals(entry.Id, ScopeNamespaceEntry.Id, StringComparison.Ordinal);
			return string.Equals(descriptorNamespace, Namespace, StringComparison.Ordinal);
		}

		private ushort Key(ProtocolMappingDescriptor d) => Direction == ProtocolDirection.Rx ? d.RawWire : d.Logical;
		private ushort Value(ProtocolMappingDescriptor d) => Direction == ProtocolDirection.Rx ? d.Logical : d.RawWire;

		public AdmissionReport Validate()
		{
			var collisions = new List<string>();
			var ambiguous = new HashSet<ProtocolMappingDescriptor>();
			var shared = new HashSet<ProtocolMappingDescriptor>();
			var chain = new HashSet<ProtocolMappingDescriptor>();
			List<ProtocolMappingDescriptor> mapped = _inScope.Where(d => !d.IsIdentity).ToList();

			foreach (IGrouping<ushort, ProtocolMappingDescriptor> g in mapped.GroupBy(Key))
			{
				if (g.Select(Value).Distinct().Count() > 1)
				{
					foreach (ProtocolMappingDescriptor d in g) ambiguous.Add(d);
					collisions.Add(string.Format("ambiguous key {0} -> multiple targets in {1}/{2}/{3}", g.Key, Process, Namespace, Direction));
				}
			}
			foreach (IGrouping<ushort, ProtocolMappingDescriptor> g in mapped.GroupBy(Value))
			{
				if (g.Select(Key).Distinct().Count() > 1)
				{
					foreach (ProtocolMappingDescriptor d in g) shared.Add(d);
					collisions.Add(string.Format("shared target {0} <- multiple sources in {1}/{2}/{3}", g.Key, Process, Namespace, Direction));
				}
			}
			var keys = new HashSet<ushort>(mapped.Select(Key));
			foreach (ProtocolMappingDescriptor d in mapped)
			{
				if (keys.Contains(Value(d)))
				{
					chain.Add(d);
					collisions.Add(string.Format("chain risk {0}->{1} (output is a key) in {2}/{3}/{4}", Key(d), Value(d), Process, Namespace, Direction));
				}
			}

			var decisions = new List<AdmissionDecision>();
			foreach (ProtocolMappingDescriptor d in _inScope)
			{
				// Integrity layer 1 (DG-01): a scope the registry never declared admits nothing.
				if (ScopeNamespaceEntry == null)
				{
					decisions.Add(new AdmissionDecision(d, AdmissionStatus.Rejected, string.Format(
						"{0}: scope namespace \"{1}\" is not registered; no implicit scope is created",
						ProtocolDomainValidator.NamespaceNotRegistered, Namespace), false, true));
					continue;
				}
				// Integrity layer 2 (DG-04): the number has to be producible on this namespace and surface.
				IReadOnlyList<string> domain = ProtocolDomainValidator.Reasons(ScopeNamespaceEntry, Direction, d.RawWire, d.Logical);
				if (domain.Count > 0)
				{
					decisions.Add(new AdmissionDecision(d, AdmissionStatus.Rejected, ProtocolDomainValidator.Summarize(domain), true));
					continue;
				}

				AdmissionStatus status;
				string reason;
				if (d.Evidence == EvidenceClass.Conflict)
				{
					status = AdmissionStatus.Rejected;
					reason = "conflict: unresolved routing/semantics";
				}
				else if (d.Evidence == EvidenceClass.Unknown)
				{
					status = AdmissionStatus.Rejected;
					reason = "no evidence";
				}
				else if (d.IsIdentity)
				{
					status = AdmissionStatus.Candidate;
					reason = "identity: no translation needed";
				}
				else if (ambiguous.Contains(d))
				{
					status = AdmissionStatus.Rejected;
					reason = "duplicate key ambiguity";
				}
				else if (shared.Contains(d))
				{
					status = AdmissionStatus.Rejected;
					reason = "shared target collision";
				}
				else if (chain.Contains(d))
				{
					status = AdmissionStatus.Rejected;
					reason = "chain risk: co-activation blocked";
				}
				else if (d.Evidence == EvidenceClass.NameMatched)
				{
					status = AdmissionStatus.Candidate;
					reason = "name match alone is insufficient";
				}
				else if (d.Body != BodyStatus.BodyVerified)
				{
					status = AdmissionStatus.Candidate;
					reason = "body not verified";
				}
				else if (d.Collision == CollisionStatus.SharedWire || d.Collision == CollisionStatus.AmbiguousTarget || d.Collision == CollisionStatus.ChainRisk)
				{
					status = AdmissionStatus.Candidate;
					reason = "descriptor-level collision flag";
				}
				else
				{
					status = AdmissionStatus.Admitted;
					reason = "evidence + body + collision gates passed";
				}
				decisions.Add(new AdmissionDecision(d, status, reason));
			}
			foreach (ProtocolMappingDescriptor d in _excluded)
			{
				decisions.Add(new AdmissionDecision(d, AdmissionStatus.Rejected, "out of scope: process/namespace/direction isolation"));
			}

			List<KeyValuePair<ushort, ushort>> active = decisions
				.Where(x => x.Status == AdmissionStatus.Admitted && x.Descriptor.ActivationPermission && !x.Descriptor.IsIdentity)
				.Select(x => new KeyValuePair<ushort, ushort>(Key(x.Descriptor), Value(x.Descriptor)))
				.ToList();

			return new AdmissionReport(decisions, active, collisions, _excluded.Count,
				decisions.Count(d => d.RejectedByDomain),
				decisions.Count(d => d.RejectedByNamespace),
				_errors.Distinct().ToList());
		}
	}
}
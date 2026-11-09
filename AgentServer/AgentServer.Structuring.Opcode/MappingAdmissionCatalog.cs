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

		public AdmissionDecision(ProtocolMappingDescriptor descriptor, AdmissionStatus status, string reason)
		{
			Descriptor = descriptor;
			Status = status;
			Reason = reason ?? string.Empty;
		}
	}

	public sealed class AdmissionReport
	{
		public IReadOnlyList<AdmissionDecision> Decisions { get; }
		/// <summary>Runtime-usable pairs: Admitted AND ActivationPermission AND non-identity. Empty while gated.</summary>
		public IReadOnlyList<KeyValuePair<ushort, ushort>> ActivePairs { get; }
		public IReadOnlyList<string> Collisions { get; }
		public int ScopeExcludedCount { get; }

		public AdmissionReport(IReadOnlyList<AdmissionDecision> decisions, IReadOnlyList<KeyValuePair<ushort, ushort>> activePairs, IReadOnlyList<string> collisions, int scopeExcludedCount)
		{
			Decisions = decisions;
			ActivePairs = activePairs;
			Collisions = collisions;
			ScopeExcludedCount = scopeExcludedCount;
		}

		public int AdmittedCount => Decisions.Count(d => d.Status == AdmissionStatus.Admitted);
		public int CandidateCount => Decisions.Count(d => d.Status == AdmissionStatus.Candidate);
		public int RejectedCount => Decisions.Count(d => d.Status == AdmissionStatus.Rejected);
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
	/// This catalog is inert: the runtime resolver still reads the (empty) approval lists.
	/// Nothing here is wired into ClientConnection; it is offline-verifiable infrastructure.
	/// </summary>
	public sealed class MappingAdmissionCatalog
	{
		public string Process { get; }
		public string Namespace { get; }
		public ProtocolDirection Direction { get; }

		private readonly List<ProtocolMappingDescriptor> _inScope = new List<ProtocolMappingDescriptor>();
		private readonly List<ProtocolMappingDescriptor> _excluded = new List<ProtocolMappingDescriptor>();

		public MappingAdmissionCatalog(string process, string @namespace, ProtocolDirection direction, IEnumerable<ProtocolMappingDescriptor> descriptors)
		{
			Process = process;
			Namespace = @namespace;
			Direction = direction;
			foreach (ProtocolMappingDescriptor d in descriptors ?? Enumerable.Empty<ProtocolMappingDescriptor>())
			{
				if (d != null && d.Process == process && d.Namespace == @namespace && d.Direction == direction)
				{
					_inScope.Add(d);
				}
				else if (d != null)
				{
					_excluded.Add(d);
				}
			}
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

			return new AdmissionReport(decisions, active, collisions, _excluded.Count);
		}
	}
}
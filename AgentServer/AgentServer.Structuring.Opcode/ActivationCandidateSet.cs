using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;

namespace AgentServer.Structuring.Opcode
{
	/// <summary>
	/// Task 12 Increment 9D (DG-03, ADR-12-1) — the exact set proposed for ONE activation operation.
	///
	/// Four populations were being confused: the 735 offline manifest rows, the catalog's descriptors
	/// and their verdicts, the set an operator actually proposes to activate, and the pairs a resolver
	/// receives. This type is the third one, made first-class and immutable, so the catalog and the
	/// activation boundary can be handed the SAME object instead of each rebuilding a set from the
	/// manifest. Nothing is filtered, deduplicated or reordered on the way in: a proposal that repeats
	/// a pair keeps both copies, and <see cref="ActivationSetVeto"/> rejects it rather than silently
	/// repairing it.
	///
	/// This type activates nothing. It is a description of a proposal, and the resolvers still read the
	/// (empty) approval lists.
	/// </summary>
	public sealed class ActivationCandidateSet
	{
		public string Process { get; }
		public string Namespace { get; }
		public ProtocolDirection Direction { get; }

		/// <summary>Registry identity of the proposed scope, or null when nobody declared the namespace.</summary>
		public string ScopeNamespaceId { get; }
		public bool ScopeRegistered { get { return ScopeNamespaceId != null; } }

		/// <summary>Where this proposal came from. Required: an unevidenced proposal cannot be audited.</summary>
		public string Provenance { get; }

		/// <summary>Every proposed member, in proposal order, including identity pairs and repeats.</summary>
		public IReadOnlyList<ProtocolMappingDescriptor> Proposed { get; }

		/// <summary>
		/// Exactly what a resolver constructor would be handed for this proposal: one input-&gt;output
		/// pair per member, in proposal order, identity pairs and repeats included. The constructor's
		/// own identity drop and duplicate handling are NOT applied here, so the evaluated set and the
		/// proposed set stay provably the same.
		/// </summary>
		public IReadOnlyList<KeyValuePair<ushort, ushort>> ResolverPairs { get; }

		/// <summary>The non-identity subset: the entries a resolver map would actually hold.</summary>
		public IReadOnlyList<KeyValuePair<ushort, ushort>> TranslationPairs { get; }

		/// <summary>Order-sensitive fingerprint of scope + provenance + every member field.</summary>
		public string Digest { get; }

		public ActivationCandidateSet(string process, string @namespace, ProtocolDirection direction,
			IEnumerable<ProtocolMappingDescriptor> proposed, string provenance)
		{
			if (string.IsNullOrWhiteSpace(process)) throw new ArgumentException("process required", nameof(process));
			if (string.IsNullOrWhiteSpace(@namespace)) throw new ArgumentException("namespace required", nameof(@namespace));
			if (string.IsNullOrWhiteSpace(provenance)) throw new ArgumentException("provenance required: a proposal must say where it came from", nameof(provenance));
			if (proposed == null) throw new ArgumentNullException(nameof(proposed));

			Process = process;
			Namespace = @namespace;
			Direction = direction;
			Provenance = provenance;
			ProtocolNamespaceEntry entry;
			ScopeNamespaceId = ProtocolNamespaceRegistry.TryResolve(@namespace, out entry) ? entry.Id : null;

			var members = new List<ProtocolMappingDescriptor>();
			foreach (ProtocolMappingDescriptor d in proposed)
			{
				// Dropping a null would change the identity of the set that was proposed.
				if (d == null) throw new ArgumentException("a proposed activation set cannot contain a null member", nameof(proposed));
				members.Add(d);
			}
			Proposed = Array.AsReadOnly(members.ToArray());

			KeyValuePair<ushort, ushort>[] pairs = members.Select(d => Project(direction, d)).ToArray();
			ResolverPairs = Array.AsReadOnly(pairs);
			TranslationPairs = Array.AsReadOnly(pairs.Where(p => p.Key != p.Value).ToArray());
			Digest = ComputeDigest(this);
		}

		/// <summary>The resolver's input side: raw wire for RX, the server's logical value for TX.</summary>
		public static ushort InputKey(ProtocolDirection direction, ProtocolMappingDescriptor d)
		{
			return direction == ProtocolDirection.Rx ? d.RawWire : d.Logical;
		}

		/// <summary>The resolver's output side: the logical value for RX, the raw wire for TX.</summary>
		public static ushort OutputValue(ProtocolDirection direction, ProtocolMappingDescriptor d)
		{
			return direction == ProtocolDirection.Rx ? d.Logical : d.RawWire;
		}

		public static KeyValuePair<ushort, ushort> Project(ProtocolDirection direction, ProtocolMappingDescriptor d)
		{
			return new KeyValuePair<ushort, ushort>(InputKey(direction, d), OutputValue(direction, d));
		}

		/// <summary>
		/// Scope identity is the registry's, not the string's: two aliases of one declared namespace are
		/// one scope, and an unregistered string is only ever equal to itself. Shared with the catalog so
		/// the proposal and the admission ledger cannot disagree about who is in scope.
		/// </summary>
		public static bool ScopeMatches(string scopeNamespace, string descriptorNamespace)
		{
			if (ProtocolNamespaceRegistry.IsRegistered(scopeNamespace) && ProtocolNamespaceRegistry.IsRegistered(descriptorNamespace))
			{
				return ProtocolNamespaceRegistry.SameScope(scopeNamespace, descriptorNamespace);
			}
			return string.Equals(scopeNamespace, descriptorNamespace, StringComparison.Ordinal);
		}

		public bool IsInScope(ProtocolMappingDescriptor d)
		{
			return d != null
				&& string.Equals(d.Process, Process, StringComparison.Ordinal)
				&& d.Direction == Direction
				&& ScopeMatches(Namespace, d.Namespace);
		}

		/// <summary>
		/// Everything that distinguishes one descriptor from another, including its evidence. Two
		/// proposals that differ only in payload position are NOT the same member, which is what makes
		/// the DG-01 duplicate visible as a duplicate instead of merging it into one admitted row.
		/// </summary>
		public static string MemberIdentity(ProtocolMappingDescriptor d)
		{
			using (var bytes = new MemoryStream())
			using (var writer = new BinaryWriter(bytes))
			{
				WriteText(writer, d.Process);
				WriteText(writer, d.Namespace);
				writer.Write((int)d.Direction);
				writer.Write(d.RawWire);
				writer.Write(d.Logical);
				WriteText(writer, d.PacketName);
				WriteText(writer, d.EvidenceRef);
				writer.Write((int)d.Evidence);
				writer.Write((int)d.Body);
				writer.Write((int)d.Collision);
				writer.Write(d.ActivationPermission);
				return "descriptor-v2:" + Convert.ToBase64String(bytes.ToArray());
			}
		}

		internal static bool SameMember(ProtocolMappingDescriptor a, ProtocolMappingDescriptor b)
		{
			return string.Equals(a.Process, b.Process, StringComparison.Ordinal)
				&& string.Equals(a.Namespace, b.Namespace, StringComparison.Ordinal)
				&& a.Direction == b.Direction && a.RawWire == b.RawWire && a.Logical == b.Logical
				&& string.Equals(a.PacketName, b.PacketName, StringComparison.Ordinal)
				&& string.Equals(a.EvidenceRef, b.EvidenceRef, StringComparison.Ordinal)
				&& a.Evidence == b.Evidence && a.Body == b.Body && a.Collision == b.Collision
				&& a.ActivationPermission == b.ActivationPermission;
		}

		private static void WriteText(BinaryWriter writer, string value)
		{
			writer.Write(value == null ? -1 : value.Length);
			if (value == null) return;
			// Raw UTF-16 code units preserve even unpaired surrogates without encoder replacement.
			foreach (char c in value) writer.Write((ushort)c);
		}

		private static string ComputeDigest(ActivationCandidateSet set)
		{
			using (var bytes = new MemoryStream())
			using (var writer = new BinaryWriter(bytes))
			using (SHA256 sha = SHA256.Create())
			{
				WriteText(writer, "activation-candidate-set-v2");
				WriteText(writer, set.Process);
				WriteText(writer, set.Namespace);
				writer.Write((int)set.Direction);
				WriteText(writer, set.ScopeNamespaceId);
				WriteText(writer, set.Provenance);
				writer.Write(set.Proposed.Count);
				foreach (ProtocolMappingDescriptor d in set.Proposed) WriteText(writer, MemberIdentity(d));
				byte[] hash = sha.ComputeHash(bytes.ToArray());
				var hex = new StringBuilder(hash.Length * 2);
				foreach (byte b in hash) hex.Append(b.ToString("x2"));
				return hex.ToString();
			}
		}
	}
}
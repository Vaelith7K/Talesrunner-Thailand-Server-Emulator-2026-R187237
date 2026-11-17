using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Threading;
using AgentServer.Structuring.Opcode;
using Conf = AgentServer.Conf;

internal static class CanonicalIdentityAcceptance
{
	private const string Process = "AgentServer";
	private const string Outer = "OuterGameProtocol";
	private const string Provenance = "9e-offline-identity-binding-probe";
	private const string LegacyMember = "AgentServer|OuterGameProtocol|0|1800|1203|fixture|segment|evidence:reviewed|3|2|0|1";
	private const string LegacyDigest = "a46b22d01eaee604f4ccb607b04041ac583119df575caf589816061962860e48";
	private static int _passed;
	private static int _failed;

	private static bool Check(bool condition, string label)
	{
		Console.WriteLine((condition ? "PASS " : "FAIL ") + label);
		if (condition) _passed++; else _failed++;
		return condition;
	}

	private static void Run(string label, Action test)
	{
		try { test(); }
		catch (Exception ex) { Check(false, label + ": unexpected " + ex.GetType().Name + ": " + ex.Message); }
	}

	private static void Throws<T>(Action action, string label) where T : Exception
	{
		try { action(); }
		catch (T) { Check(true, label); return; }
		catch (Exception ex) { Check(false, label + ": got " + ex.GetType().Name); return; }
		Check(false, label + ": no exception");
	}

	private static ProtocolMappingDescriptor D(string process = Process, string ns = Outer,
		ProtocolDirection direction = ProtocolDirection.Rx, ushort raw = 1800, ushort logical = 1203,
		string name = "fixture|segment", string evidenceRef = "evidence:reviewed",
		EvidenceClass evidence = EvidenceClass.CaptureConfirmed, BodyStatus body = BodyStatus.BodyVerified,
		CollisionStatus collision = CollisionStatus.None, bool permission = true)
	{
		return new ProtocolMappingDescriptor(process, ns, direction, raw, logical, name, evidenceRef,
			evidence, body, collision, permission);
	}

	private static ProtocolMappingDescriptor Copy(ProtocolMappingDescriptor d)
	{
		return new ProtocolMappingDescriptor(d.Process, d.Namespace, d.Direction, d.RawWire, d.Logical,
			d.PacketName, d.EvidenceRef, d.Evidence, d.Body, d.Collision, d.ActivationPermission);
	}

	private static ActivationCandidateSet Set(IEnumerable<ProtocolMappingDescriptor> members,
		string process = Process, string ns = Outer, ProtocolDirection direction = ProtocolDirection.Rx,
		string provenance = Provenance)
	{
		return new ActivationCandidateSet(process, ns, direction, members, provenance);
	}

	private static KeyValuePair<ushort, ushort> Pair(ushort input, ushort output)
	{
		return new KeyValuePair<ushort, ushort>(input, output);
	}

	private static object[] Fields(ProtocolMappingDescriptor d)
	{
		return new object[] { d.Process, d.Namespace, (int)d.Direction, d.RawWire, d.Logical,
			d.PacketName, d.EvidenceRef, (int)d.Evidence, (int)d.Body, (int)d.Collision, d.ActivationPermission };
	}

	private static bool EqualDescriptor(ProtocolMappingDescriptor a, ProtocolMappingDescriptor b)
	{
		return a != null && b != null
			&& string.Equals(a.Process, b.Process, StringComparison.Ordinal)
			&& string.Equals(a.Namespace, b.Namespace, StringComparison.Ordinal)
			&& a.Direction == b.Direction && a.RawWire == b.RawWire && a.Logical == b.Logical
			&& string.Equals(a.PacketName, b.PacketName, StringComparison.Ordinal)
			&& string.Equals(a.EvidenceRef, b.EvidenceRef, StringComparison.Ordinal)
			&& a.Evidence == b.Evidence && a.Body == b.Body && a.Collision == b.Collision
			&& a.ActivationPermission == b.ActivationPermission;
	}

	private static bool EqualMembers(IReadOnlyList<ProtocolMappingDescriptor> actual, params ProtocolMappingDescriptor[] expected)
	{
		return actual != null && actual.Count == expected.Length
			&& actual.Zip(expected, EqualDescriptor).All(equal => equal);
	}

	private static string ReadText(BinaryReader reader)
	{
		int length = reader.ReadInt32();
		if (length == -1) return null;
		if (length < 0 || length > (reader.BaseStream.Length - reader.BaseStream.Position) / 2)
			throw new InvalidDataException("invalid UTF-16 code-unit length");
		var units = new char[length];
		for (int i = 0; i < units.Length; i++) units[i] = (char)reader.ReadUInt16();
		return new string(units);
	}

	private static bool RoundTrips(ProtocolMappingDescriptor d)
	{
		const string prefix = "descriptor-v2:";
		string identity = ActivationCandidateSet.MemberIdentity(d);
		if (identity == null || !identity.StartsWith(prefix, StringComparison.Ordinal)) return false;
		try
		{
			byte[] bytes = Convert.FromBase64String(identity.Substring(prefix.Length));
			if (prefix + Convert.ToBase64String(bytes) != identity) return false;
			using (var reader = new BinaryReader(new MemoryStream(bytes)))
			{
				var decoded = new object[] { ReadText(reader), ReadText(reader), reader.ReadInt32(),
					reader.ReadUInt16(), reader.ReadUInt16(), ReadText(reader), ReadText(reader),
					reader.ReadInt32(), reader.ReadInt32(), reader.ReadInt32() };
				byte permission = reader.ReadByte();
				return permission <= 1 && reader.BaseStream.Position == reader.BaseStream.Length
					&& decoded.Concat(new object[] { permission == 1 }).SequenceEqual(Fields(d));
			}
		}
		catch (FormatException) { return false; }
		catch (IOException) { return false; }
	}

	private static void AppendInt32(Stream stream, int value)
	{
		for (int shift = 0; shift < 32; shift += 8) stream.WriteByte(unchecked((byte)(value >> shift)));
	}

	private static void AppendText(Stream stream, string value)
	{
		AppendInt32(stream, value == null ? -1 : value.Length);
		if (value == null) return;
		foreach (char unit in value)
		{
			stream.WriteByte(unchecked((byte)unit));
			stream.WriteByte((byte)(unit >> 8));
		}
	}

	private static string ExpectedDigest(ActivationCandidateSet set)
	{
		using (var stream = new MemoryStream())
		using (SHA256 sha = SHA256.Create())
		{
			AppendText(stream, "activation-candidate-set-v2");
			AppendText(stream, set.Process);
			AppendText(stream, set.Namespace);
			AppendInt32(stream, (int)set.Direction);
			AppendText(stream, set.ScopeNamespaceId);
			AppendText(stream, set.Provenance);
			AppendInt32(stream, set.Proposed.Count);
			foreach (ProtocolMappingDescriptor member in set.Proposed)
				AppendText(stream, ActivationCandidateSet.MemberIdentity(member));
			return string.Concat(sha.ComputeHash(stream.ToArray()).Select(b => b.ToString("x2", CultureInfo.InvariantCulture)));
		}
	}

	private static void CheckDigest(ActivationCandidateSet set, string label)
	{
		Check(set.Digest != null && set.Digest.Length == 64
			&& set.Digest.All(c => (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))
			&& set.Digest == ExpectedDigest(set), label + ": lowercase SHA256 of framed v2 fields");
	}

	private static bool Finding(ActivationSetVerdict verdict, ActivationFindingCategory category, string code,
		params KeyValuePair<ushort, ushort>[] pairs)
	{
		return verdict != null && verdict.Findings.Any(f => f != null && f.Category == category
			&& string.Equals(f.Code, code, StringComparison.Ordinal) && pairs.All(p => f.Pairs.Contains(p)));
	}

	private static void MissingMember(ActivationSetVerdict verdict, ProtocolMappingDescriptor member, string label)
	{
		Check(verdict != null && !verdict.Accepted && verdict.ApprovedPairs.Count == 0
			&& verdict.PermittedPairs.Count == 0, label + ": no admission or partial approval");
		Check(Finding(verdict, ActivationFindingCategory.Evidence, ActivationSetVeto.MemberNotAdmitted,
			Pair(member.RawWire, member.Logical)), label + ": Evidence/MemberNotAdmitted includes the RX pair");
		Check(verdict != null && verdict.Set != null && EqualMembers(verdict.Set.Proposed, member),
			label + ": all eleven actual descriptor fields retained");
	}

	private static void DelimiterCounterexample()
	{
		ProtocolMappingDescriptor a = D();
		ProtocolMappingDescriptor b = D(name: "fixture", evidenceRef: "segment|evidence:reviewed");
		ActivationCandidateSet setA = Set(new[] { a });
		ActivationCandidateSet setB = Set(new[] { b });
		Check(!EqualDescriptor(a, b), "A/B: distinct PacketName and EvidenceRef fields");
		Check(ActivationCandidateSet.MemberIdentity(a) != ActivationCandidateSet.MemberIdentity(b), "A/B: distinct member identities");
		Check(setA.Digest != setB.Digest, "A/B: distinct candidate digests");
		Check(RoundTrips(a) && RoundTrips(b), "A/B: independent decoder recovers all eleven fields");
		Check(ActivationCandidateSet.MemberIdentity(a) != LegacyMember
			&& ActivationCandidateSet.MemberIdentity(b) != LegacyMember, "A/B: old raw delimiter identity cannot match v2");
		Check(setA.Digest != LegacyDigest && setB.Digest != LegacyDigest, "A/B: known old collision hash cannot match v2");
		CheckDigest(setA, "A");
		CheckDigest(setB, "B");

		var catalog = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Rx, new[] { a });
		AdmissionReport ledger = catalog.Validate();
		Check(ledger.Decisions.Count == 1 && ledger.AdmittedCount == 1 && ledger.ActivePairs.SequenceEqual(new[] { Pair(1800, 1203) }),
			"A ledger: real evidence/body/domain admission passes");
		ActivationSetVerdict own = ActivationSetVeto.Evaluate(setA, ledger.Decisions);
		Check(own != null && own.Accepted && own.ApprovedPairs.SequenceEqual(setA.ResolverPairs), "A ledger admits A");
		ActivationSetVerdict foreign = ActivationSetVeto.Evaluate(setB, ledger.Decisions);
		MissingMember(foreign, b, "A ledger versus B");
		Check(foreign != null && ReferenceEquals(foreign.Set, setB)
			&& foreign.EvaluatedPairs.SequenceEqual(new[] { Pair(1800, 1203) }), "B verdict retains the exact snapshot and pair");
		ActivationSetVerdict again = ActivationSetVeto.Evaluate(setB, ledger.Decisions);
		Check(foreign != null && again != null && foreign.Reasons.SequenceEqual(again.Reasons), "B rejection code, category and reason are stable");
		MissingMember(catalog.ProposeActivation(new[] { b }, Provenance), b, "Catalog proposal of B");
		var reverse = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Rx, new[] { b });
		MissingMember(reverse.ProposeActivation(new[] { a }, Provenance), a, "B ledger versus A");
		Check(reverse.ProposeActivation(new[] { Copy(b) }, Provenance).Accepted, "B ledger admits an exact eleven-field copy of B");
	}

	private static void EveryMemberField()
	{
		ProtocolMappingDescriptor original = D();
		string[] labels = { "Process", "Namespace", "Direction", "RawWire", "Logical", "PacketName", "EvidenceRef", "Evidence", "Body", "Collision", "Permission" };
		ProtocolMappingDescriptor[] variants = { D(process: "agentserver"), D(ns: "Opcodes"), D(direction: ProtocolDirection.Tx),
			D(raw: 1801), D(logical: 1204), D(name: "Fixture|segment"), D(evidenceRef: "evidence:Reviewed"),
			D(evidence: EvidenceClass.SourceVerified), D(body: BodyStatus.Partial), D(collision: CollisionStatus.WireCrossing), D(permission: false) };
		var catalog = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Rx, new[] { original });
		string identity = ActivationCandidateSet.MemberIdentity(original);
		string digest = Set(new[] { original }).Digest;
		for (int i = 0; i < variants.Length; i++)
		{
			ProtocolMappingDescriptor changed = variants[i];
			string label = "Member field " + labels[i];
			Run(label, () =>
			{
				Check(Fields(original).Zip(Fields(changed), (a, b) => object.Equals(a, b)).Count(equal => !equal) == 1,
					label + ": exactly one field changed");
				Check(!EqualDescriptor(original, changed) && identity != ActivationCandidateSet.MemberIdentity(changed), label + ": identity binds exact field");
				Check(digest != Set(new[] { changed }).Digest, label + ": digest binds exact field");
				Check(RoundTrips(changed), label + ": lossless binary roundtrip");
				ActivationSetVerdict verdict = catalog.ProposeActivation(new[] { changed }, Provenance);
				if (changed.Process != Process || changed.Direction != ProtocolDirection.Rx)
					Check(verdict != null && !verdict.Accepted && Finding(verdict, ActivationFindingCategory.SetIntegrity,
						ActivationSetVeto.OutOfScope), label + ": scope mismatch stays SetIntegrity");
				else MissingMember(verdict, changed, label);
			});
		}
		ProtocolMappingDescriptor copy = Copy(original);
		Check(!ReferenceEquals(copy, original) && EqualDescriptor(copy, original)
			&& ActivationCandidateSet.MemberIdentity(copy) == identity && Set(new[] { copy }).Digest == digest,
			"Exact copy: object identity is irrelevant");
		Check(catalog.ProposeActivation(new[] { copy }, Provenance).Accepted, "Exact copy: real ledger membership is value-based");
	}

	private static void ContextFields()
	{
		var members = new[] { D() };
		ActivationCandidateSet baseline = Set(members);
		ActivationCandidateSet[] variants = { Set(members, process: "agentserver"), Set(members, ns: "Opcodes"),
			Set(members, direction: ProtocolDirection.Tx), Set(members, provenance: Provenance + "|reviewed") };
		string[] labels = { "Process", "Namespace spelling", "Direction", "Provenance" };
		for (int i = 0; i < variants.Length; i++)
		{
			ActivationCandidateSet variant = variants[i];
			Check(EqualMembers(variant.Proposed, members) && variant.ScopeNamespaceId == baseline.ScopeNamespaceId
				&& variant.Digest != baseline.Digest, "Context " + labels[i] + ": different digest with identical members and registry ID");
			CheckDigest(variant, "Context " + labels[i]);
		}
		ActivationCandidateSet left = Set(members, process: "process|segment", ns: "namespace");
		ActivationCandidateSet right = Set(members, process: "process", ns: "segment|namespace");
		Check(left.ScopeNamespaceId == null && right.ScopeNamespaceId == null && left.Digest != right.Digest,
			"Context: moving a pipe-delimited segment between fields cannot alias");
		CheckDigest(left, "Unregistered context");
	}

	private static void ScopeIdentityOnly()
	{
		ProtocolNamespaceEntry entry = ProtocolNamespaceRegistry.Outer;
		string saved = entry.Id;
		string[] aliases = entry.Aliases.ToArray();
		var members = new[] { D() };
		ActivationCandidateSet baseline = Set(members);
		var variants = new List<ActivationCandidateSet>();
		try
		{
			foreach (string id in new[] { saved + ":9e", saved + "\ud800", saved + "\ud801", null, "", "(unregistered)" })
			{
				entry.Id = id;
				variants.Add(Set(members));
			}
		}
		finally { entry.Id = saved; }
		Check(ProtocolNamespaceRegistry.Outer.Id == saved && entry.Aliases.SequenceEqual(aliases), "Scope ID probe restores registry before validation");
		Check(baseline.ScopeNamespaceId == saved, "Scope ID: existing snapshot keeps its original ID");
		Check(variants.All(s => s.Process == baseline.Process && s.Namespace == baseline.Namespace
			&& s.Direction == baseline.Direction && s.Provenance == baseline.Provenance && EqualMembers(s.Proposed, members)),
			"Scope ID: aliases, context and all member fields held constant");
		Check(variants.Select(s => s.Digest).Concat(new[] { baseline.Digest }).Distinct(StringComparer.Ordinal).Count() == variants.Count + 1,
			"Scope ID alone: distinct IDs, surrogates, null, empty and old sentinel have distinct digests");
		for (int i = 0; i < variants.Count; i++) CheckDigest(variants[i], "Scope ID variant " + i);
		Check(Set(members).Digest == baseline.Digest, "Scope ID: restoring registry restores reproducible digest");
	}

	private static void TextRoundTrips()
	{
		string[] texts = { "", "x", "X", "x ", "x|y", "x\ry", "x\ny", "x\r\ny", "x\0y",
			"\U0001f680", "\u00e9", "e\u0301", "\ud800", "\ud801", "\udc00", "\udc01", "\ufffd", "?", new string('z', 130) };
		for (int field = 0; field < 4; field++)
		{
			var identities = new HashSet<string>(StringComparer.Ordinal);
			var digests = new HashSet<string>(StringComparer.Ordinal);
			for (int i = 0; i < texts.Length; i++)
			{
				string text = texts[i];
				ProtocolMappingDescriptor d = D(process: field == 0 ? "p:" + text : Process,
					ns: field == 1 ? "ns:" + text : Outer, name: field == 2 ? text : "fixture|segment",
					evidenceRef: field == 3 ? "e:" + text : "evidence:reviewed");
				string label = "Text member field " + field + " case " + i;
				Check(RoundTrips(d), label + ": raw UTF-16 code units and lengths roundtrip");
				Check(identities.Add(ActivationCandidateSet.MemberIdentity(d)) && digests.Add(Set(new[] { d }).Digest),
					label + ": no delimiter, normalization, case or surrogate alias");
			}
		}
		for (int field = 0; field < 3; field++)
		{
			var digests = new HashSet<string>(StringComparer.Ordinal);
			for (int i = 0; i < texts.Length; i++)
			{
				ActivationCandidateSet set = Set(new[] { D() }, process: field == 0 ? "p:" + texts[i] : Process,
					ns: field == 1 ? "ns:" + texts[i] : Outer, provenance: field == 2 ? "source:" + texts[i] : Provenance);
				string label = "Text context field " + field + " case " + i;
				Check(digests.Add(set.Digest), label + ": exact text remains distinct");
				CheckDigest(set, label);
			}
		}
		ProtocolMappingDescriptor empty = D(name: "");
		ProtocolMappingDescriptor normalized = D(name: null);
		Check(normalized.PacketName == "" && EqualDescriptor(empty, normalized) && RoundTrips(normalized), "Null PacketName normalizes to empty before identity encoding");
		Check(ActivationCandidateSet.MemberIdentity(empty) == ActivationCandidateSet.MemberIdentity(normalized)
			&& Set(new[] { empty }).Digest == Set(new[] { normalized }).Digest, "Null and empty PacketName share the normalized descriptor identity");
		var catalog = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Rx, new[] { empty });
		Check(catalog.ProposeActivation(new[] { normalized }, Provenance).Accepted, "Normalized empty PacketName retains real ledger membership");
	}

	private static void CultureInvariance()
	{
		CultureInfo saved = Thread.CurrentThread.CurrentCulture;
		CultureInfo savedUi = Thread.CurrentThread.CurrentUICulture;
		try
		{
			Thread.CurrentThread.CurrentCulture = CultureInfo.InvariantCulture;
			Thread.CurrentThread.CurrentUICulture = CultureInfo.InvariantCulture;
			ProtocolMappingDescriptor valid = D(name: "I|i|\u0130|\u0131|\u00e9|e\u0301");
			ProtocolMappingDescriptor invalidOrdinals = D(direction: (ProtocolDirection)(-17), evidence: (EvidenceClass)(-23),
				body: (BodyStatus)(-29), collision: (CollisionStatus)(-31));
			string validIdentity = ActivationCandidateSet.MemberIdentity(valid);
			string invalidIdentity = ActivationCandidateSet.MemberIdentity(invalidOrdinals);
			string digest = Set(new[] { valid }).Digest;
			var custom = (CultureInfo)CultureInfo.InvariantCulture.Clone();
			custom.NumberFormat.NegativeSign = "negative:";
			CultureInfo[] cultures = { CultureInfo.InvariantCulture, new CultureInfo("en-US"), new CultureInfo("tr-TR"),
				new CultureInfo("fr-FR"), new CultureInfo("ar-SA"), custom };
			for (int i = 0; i < cultures.Length; i++)
			{
				Thread.CurrentThread.CurrentCulture = cultures[i];
				Thread.CurrentThread.CurrentUICulture = cultures[i];
				Check(ActivationCandidateSet.MemberIdentity(valid) == validIdentity && Set(new[] { valid }).Digest == digest,
					"Culture " + i + ": valid descriptor identity and digest invariant");
				Check(ActivationCandidateSet.MemberIdentity(invalidOrdinals) == invalidIdentity && RoundTrips(invalidOrdinals),
					"Culture " + i + ": negative enum ordinals are binary identity fields, never localized text");
			}
			Check((-17).ToString() == "negative:17", "Custom negative-sign culture is actually exercised");
		}
		finally
		{
			Thread.CurrentThread.CurrentCulture = saved;
			Thread.CurrentThread.CurrentUICulture = savedUi;
		}
		Check(ReferenceEquals(Thread.CurrentThread.CurrentCulture, saved) && ReferenceEquals(Thread.CurrentThread.CurrentUICulture, savedUi),
			"Culture and UI culture restored");
	}

	private static void ReadOnly<T>(IReadOnlyList<T> values, T replacement, string label)
	{
		IList<T> list = values as IList<T>;
		if (!Check(list != null && list.IsReadOnly && list.Count > 0, label + ": read-only collection")) return;
		Throws<NotSupportedException>(() => list.Add(replacement), label + ": add rejected");
		Throws<NotSupportedException>(() => list[0] = replacement, label + ": replacement rejected");
		Throws<NotSupportedException>(() => list.RemoveAt(0), label + ": removal rejected");
	}

	private static void SnapshotOrderAndMultiplicity()
	{
		ProtocolMappingDescriptor a = D();
		ProtocolMappingDescriptor b = D(name: "fixture", evidenceRef: "segment|evidence:reviewed");
		ProtocolMappingDescriptor identity = D(raw: 7, logical: 7);
		ProtocolMappingDescriptor[] expected = { a, identity, b, Copy(a) };
		var source = new List<ProtocolMappingDescriptor>(expected);
		ActivationCandidateSet snapshot = Set(source);
		string digest = snapshot.Digest;
		source[0] = D(raw: 100);
		source.Add(D(raw: 200));
		source.Clear();
		KeyValuePair<ushort, ushort>[] pairs = { Pair(1800, 1203), Pair(7, 7), Pair(1800, 1203), Pair(1800, 1203) };
		Check(EqualMembers(snapshot.Proposed, expected) && snapshot.ResolverPairs.SequenceEqual(pairs)
			&& snapshot.TranslationPairs.SequenceEqual(new[] { pairs[0], pairs[2], pairs[3] }),
			"Snapshot: copied input preserves order, duplicates and identity pairs without normalization");
		ReadOnly(snapshot.Proposed, D(raw: 100), "Proposed snapshot");
		ReadOnly(snapshot.ResolverPairs, Pair(100, 200), "Resolver pair snapshot");
		ReadOnly(snapshot.TranslationPairs, Pair(100, 200), "Translation pair snapshot");
		Check(snapshot.Digest == digest && Set(expected).Digest == digest && EqualMembers(snapshot.Proposed, expected)
			&& snapshot.ResolverPairs.SequenceEqual(pairs), "Snapshot unchanged after all attempted mutations");
		CheckDigest(snapshot, "Ordered duplicate snapshot");
		Check(Set(new[] { a, b }).Digest != Set(new[] { b, a }).Digest, "Order binds full A/B descriptors even when projected pairs match");
		Check(Set(new[] { a }).Digest != Set(new[] { a, Copy(a) }).Digest, "Duplicate count contributes to digest");
		Check(Set(new[] { a }).Digest != Set(new[] { a, identity }).Digest, "Identity pairs contribute to digest although excluded from translations");
		var catalog = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Rx, new[] { a, b, identity });
		Check(catalog.Validate().ActivePairs.Count == 2, "Existing catalog duplicate active-pair behavior is not silently repaired");
		ActivationSetVerdict verdict = ActivationSetVeto.Evaluate(snapshot, catalog.Validate().Decisions);
		Check(verdict != null && !verdict.Accepted && Finding(verdict, ActivationFindingCategory.SetIntegrity,
			ActivationSetVeto.DuplicatePair, Pair(1800, 1203)) && verdict.ApprovedPairs.Count == 0 && verdict.PermittedPairs.Count == 0,
			"Duplicate proposal vetoes the whole set without a safe subset");
		Check(verdict != null && verdict.Set != null && EqualMembers(verdict.Set.Proposed, expected)
			&& verdict.EvaluatedPairs.SequenceEqual(pairs), "Duplicate verdict retains every actual field and evaluated pair");
		ActivationCandidateSet empty = Set(new ProtocolMappingDescriptor[0]);
		CheckDigest(empty, "Empty snapshot");
		ActivationSetVerdict emptyVerdict = ActivationSetVeto.Evaluate(empty, catalog.Validate().Decisions);
		Check(emptyVerdict != null && !emptyVerdict.Accepted && Finding(emptyVerdict, ActivationFindingCategory.SetIntegrity,
			ActivationSetVeto.EmptySet) && emptyVerdict.ApprovedPairs.Count == 0, "Empty snapshot is representable but cannot activate");
	}

	private static void ForbiddenInputs()
	{
		string[] forbidden = { null, "", " ", "\t\r\n" };
		for (int i = 0; i < forbidden.Length; i++)
		{
			string value = forbidden[i];
			string label = "Forbidden text " + i;
			Throws<ArgumentException>(() => D(process: value), label + ": descriptor Process");
			Throws<ArgumentException>(() => D(ns: value), label + ": descriptor Namespace");
			Throws<ArgumentException>(() => D(evidenceRef: value), label + ": descriptor EvidenceRef");
			Throws<ArgumentException>(() => Set(new[] { D() }, process: value), label + ": candidate Process");
			Throws<ArgumentException>(() => Set(new[] { D() }, ns: value), label + ": candidate Namespace");
			Throws<ArgumentException>(() => Set(new[] { D() }, provenance: value), label + ": candidate Provenance");
		}
		Throws<ArgumentNullException>(() => Set(null), "Null proposed collection rejected");
		Throws<ArgumentException>(() => Set(new ProtocolMappingDescriptor[] { null }), "Null member rejected, not dropped");
		Throws<ArgumentException>(() => Set(new[] { D(), null, D(raw: 858, logical: 653) }), "Embedded null member rejected, not filtered");
		Throws<ArgumentNullException>(() => ActivationSetVeto.Evaluate(null), "Null veto snapshot rejected");
	}

	private static ProtocolMappingDescriptor Register(ProtocolDirection direction, ushort raw, ushort logical)
	{
		return LoginPathRegister.All.FirstOrDefault(d => d != null && d.Direction == direction && d.RawWire == raw && d.Logical == logical);
	}

	private static bool Granted(ProtocolDirection direction, ushort raw, ushort logical)
	{
		ProtocolMappingDescriptor d = Register(direction, raw, logical);
		return d != null && d.ActivationPermission;
	}

	/// <summary>
	/// The register's own spelling of the rows it grants activation permission to, as
	/// "Direction:raw:logical" — the same shape AuthorizationArgs.PermittedText() sorts and joins, so
	/// the granted set and the authorized set are compared as data instead of re-derived here.
	/// </summary>
	private static string PermittedRegisterRows()
	{
		List<string> rows = LoginPathRegister.All
			.Where(d => d != null && d.ActivationPermission)
			.Select(d => d.Direction + ":" + d.RawWire + ":" + d.Logical)
			.ToList();
		rows.Sort(StringComparer.Ordinal);
		return string.Join(" ", rows.ToArray());
	}

	private static void RegisterRegression()
	{
		Check(R187237OpcodeTable.All.Count == 735 && R187237OpcodeTable.All.Count(e => e.RawWire == e.Logical) == 102,
			"Manifest unchanged: 735 rows, 102 identity and 633 translation pairs");
		Check(LoginPathRegister.All.Count == 30
			&& LoginPathRegister.All.Count(d => d.ActivationPermission) == AuthorizationArgs.Permitted.Count
			&& PermittedRegisterRows() == AuthorizationArgs.PermittedText(),
			"Register unchanged: 30 rows, activation permission on exactly the authorized set [" + PermittedRegisterRows() + "]");
		// Increment 24 moved permission from a constant into LoginPathRegister.IsOwnerApproved
		// (LoginPathRegister.cs:38-45), which matches (direction, raw, logical) tuples and nothing else.
		// The rows the owner excluded by name therefore stay unpermitted even though their evidence class
		// and body status are as strong as an approved row's: permission is granted by the authorization,
		// never earned by evidence. RX 1004->429 and RX 780->1764 are both CaptureConfirmed and 780->1764
		// is also BodyVerified, exactly like the approved lobby rows; RX 2306->2306 is the Conflict row
		// and TX 914->71 is SourceVerified.
		Check(LoginPathRegister.All.Count(d => !d.ActivationPermission) == 30 - AuthorizationArgs.Permitted.Count
			&& !Granted(ProtocolDirection.Rx, 1004, 429) && !Granted(ProtocolDirection.Rx, 780, 1764)
			&& !Granted(ProtocolDirection.Rx, 2306, 2306) && !Granted(ProtocolDirection.Tx, 914, 71)
			&& Register(ProtocolDirection.Rx, 1004, 429).Evidence == EvidenceClass.CaptureConfirmed
			&& Register(ProtocolDirection.Rx, 780, 1764).Body == BodyStatus.BodyVerified,
			"Register: the named exclusions keep CaptureConfirmed/BodyVerified evidence and still carry no activation permission");
		foreach (ProtocolDirection direction in new[] { ProtocolDirection.Rx, ProtocolDirection.Tx })
		{
			ProtocolMappingDescriptor[] members = LoginPathRegister.All.Where(d => d.Direction == direction).ToArray();
			var catalog = new MappingAdmissionCatalog(Process, Outer, direction, members);
			AdmissionReport report = catalog.Validate();
			bool rx = direction == ProtocolDirection.Rx;
			Check(report.Decisions.Count == (rx ? 22 : 8) && report.AdmittedCount == (rx ? 5 : 0)
				&& report.CandidateCount == (rx ? 16 : 7) && report.RejectedCount == 1,
				direction + " register: committed admission totals unchanged");
			// Increment 24: ActivePairs is no longer empty on the RX side — the ledger admits approved
			// lobby rows and those rows now carry permission. What must not drift is its MEMBERSHIP: an
			// active pair on either side is only ever an authorized pair of that very direction.
			// Increment 25 adds a second condition, because the new Rx 1456->345 is authorized while its
			// body is only Partial: the catalog keeps it a Candidate, so ActivePairs is now the authorized
			// RX set MINUS that row. Saying "minus" is only honest if the ledger itself states the reason
			// for every missing row and never Rejected one — an authorized pair the catalog rejects would
			// mean the authorization granted a mapping the evidence rules refuse, which is the case this
			// check exists to catch. The TX side stays empty because this register admits no TX row at all
			// (name match, partial body, and the whole-backlog chain risk against 914->71).
			List<KeyValuePair<ushort, ushort>> authorizedHere = (rx ? AuthorizationArgs.ApprovedRx : AuthorizationArgs.ApprovedTx)
				// The authorization writes a TX pair as (logical, wire) because that is the order the
				// runtime approval list uses; the register writes the same mapping as (wire, logical).
				// Flipping once here keeps one comparison honest in both directions.
				.Select(p => rx ? p : new KeyValuePair<ushort, ushort>(p.Value, p.Key))
				.ToList();
			List<AdmissionDecision> authorizedNotActive = report.Decisions
				.Where(d => AuthorizationArgs.Contains(authorizedHere, d.Descriptor.RawWire, d.Descriptor.Logical)
					&& !AuthorizationArgs.Contains(report.ActivePairs, d.Descriptor.RawWire, d.Descriptor.Logical))
				.ToList();
			List<KeyValuePair<ushort, ushort>> activePlusExplained = report.ActivePairs
				.Concat(authorizedNotActive.Select(d => new KeyValuePair<ushort, ushort>(d.Descriptor.RawWire, d.Descriptor.Logical)))
				.ToList();
			Check(report.ScopeExcludedCount == 0 && report.DomainRejectedCount == 0 && report.NamespaceRejectedCount == 0
				&& report.ValidationErrors.Count == 0
				&& report.ActivePairs.All(p => AuthorizationArgs.Contains(authorizedHere, p.Key, p.Value))
				&& (rx ? !authorizedNotActive.Any(d => d.Status == AdmissionStatus.Rejected)
						&& AuthorizationArgs.SameSet(activePlusExplained, authorizedHere)
					: report.ActivePairs.Count == 0),
				direction + " register: no new domain/scope rejections, and the live pairs are the authorized set for this direction and nothing else [" + AuthorizationArgs.Text(report.ActivePairs) + "]"
				+ " | authorized but not active: " + (authorizedNotActive.Count == 0 ? "none"
					: string.Join(", ", authorizedNotActive.Select(d => d.Descriptor.RawWire + "->" + d.Descriptor.Logical + " " + d.Status + " (" + d.Reason + ")"))));
			Check(members.All(RoundTrips), direction + " register: every real descriptor decodes losslessly");
			foreach (AdmissionDecision decision in report.Decisions)
			{
				ProtocolMappingDescriptor member = decision.Descriptor;
				ActivationSetVerdict single = catalog.ProposeActivation(new[] { Copy(member) }, Provenance);
				bool expected = decision.EvidenceStatus == AdmissionStatus.Admitted;
				Check(single != null && single.Accepted == expected && single.Set != null && EqualMembers(single.Set.Proposed, member)
					&& (expected || single.Findings.Any(f => f.Category == ActivationFindingCategory.Evidence
						&& f.Code == ActivationSetVeto.MemberNotAdmitted && f.Reason == decision.EvidenceReason)),
					direction + " register " + member.RawWire + "->" + member.Logical + ": exact copy inherits its own existing admission reason");
			}
		}
	}

	private static void Sweep(ActivationSetVerdict verdict, ProtocolDirection direction, KeyValuePair<ushort, ushort>[] expected)
	{
		if (!Check(verdict != null && verdict.Accepted && verdict.Set != null && verdict.Findings.Count == 0
			&& verdict.ApprovedPairs.SequenceEqual(expected) && verdict.EvaluatedPairs.SequenceEqual(expected),
			direction + ": real catalog and veto approve the exact proposal")) return;
		var map = expected.ToDictionary(p => p.Key, p => p.Value);
		Func<ushort, ushort> resolve;
		Func<ushort, ushort> disabled;
		int count;
		if (direction == ProtocolDirection.Rx)
		{
			var on = new OpcodeRxResolver(true, verdict.ApprovedPairs);
			var off = new OpcodeRxResolver(false, verdict.ApprovedPairs);
			resolve = on.Resolve; disabled = off.Resolve; count = on.Count;
		}
		else
		{
			var on = new OpcodeTxResolver(true, verdict.ApprovedPairs);
			var off = new OpcodeTxResolver(false, verdict.ApprovedPairs);
			resolve = on.Resolve; disabled = off.Resolve; count = on.Count;
		}
		bool exact = true, gated = true, once = true;
		for (int i = 0; i <= ushort.MaxValue; i++)
		{
			ushort input = (ushort)i, want;
			if (!map.TryGetValue(input, out want)) want = input;
			ushort actual = resolve(input);
			if (actual != want) exact = false;
			if (disabled(input) != input) gated = false;
			if (resolve(actual) != actual) once = false;
		}
		Check(exact && count == expected.Length, direction + ": all 65536 inputs translate exactly the approved map, nothing else");
		Check(gated && once, direction + ": all 65536 inputs preserve disabled passthrough and translate-once behavior");
	}

	private static void ValidProposals()
	{
		ProtocolMappingDescriptor avatar = Register(ProtocolDirection.Rx, 1800, 1203);
		ProtocolMappingDescriptor options = Register(ProtocolDirection.Rx, 858, 653);
		if (!Check(avatar != null && options != null, "RX acceptance fixtures exist in the real register")) return;
		var rxCatalog = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Rx, LoginPathRegister.All);
		ActivationSetVerdict rx = rxCatalog.ProposeActivation(new[] { Copy(avatar), Copy(options) }, Provenance);
		Sweep(rx, ProtocolDirection.Rx, new[] { Pair(1800, 1203), Pair(858, 653) });
		// Increment 24: these two register rows ARE owner-approved, so PermittedPairs is no longer empty
		// and asserting emptiness would only measure the old dormant tree. The property that always
		// mattered is that the acceptance path grants nothing on its own: every permitted pair must be
		// an authorized pair AND a pair this proposal actually put forward, so a pair invented by the
		// identity work — or an approved pair smuggled in without being proposed — is still a FAIL.
		KeyValuePair<ushort, ushort>[] proposed = { Pair(avatar.RawWire, avatar.Logical), Pair(options.RawWire, options.Logical) };
		KeyValuePair<ushort, ushort>[] authorizedProposal = proposed
			.Where(p => AuthorizationArgs.Contains(AuthorizationArgs.ApprovedRx, p.Key, p.Value)).ToArray();
		Check(rx != null && AuthorizationArgs.SameSet(rx.PermittedPairs, authorizedProposal)
			&& rx.PermittedPairs.All(p => AuthorizationArgs.Contains(AuthorizationArgs.ApprovedRx, p.Key, p.Value))
			&& rx.PermittedPairs.Count == authorizedProposal.Length,
			"RX register acceptance grants permission to exactly the proposed rows the owner approved [" + AuthorizationArgs.Text(rx.PermittedPairs) + "]");
		ProtocolMappingDescriptor[] txMembers = { D(direction: ProtocolDirection.Tx, raw: 71, logical: 1555),
			D(direction: ProtocolDirection.Tx, raw: 377, logical: 815) };
		var txCatalog = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Tx, txMembers);
		ActivationSetVerdict tx = txCatalog.ProposeActivation(txMembers.Select(Copy), Provenance);
		Sweep(tx, ProtocolDirection.Tx, new[] { Pair(1555, 71), Pair(815, 377) });
		Check(tx != null && tx.PermittedPairs.SequenceEqual(new[] { Pair(1555, 71), Pair(815, 377) }), "TX fixture permissions remain attached to exact members");
		ActivationSetVerdict boundary = ActivationSetVeto.Evaluate(Set(new[] { avatar, options }));
		Check(boundary != null && !boundary.Accepted && Finding(boundary, ActivationFindingCategory.Evidence,
			ActivationSetVeto.EvidenceUnavailable) && boundary.ApprovedPairs.Count == 0, "Pair-only boundary still fails closed without an admission ledger");
	}

	private static void WholeChainVeto()
	{
		ProtocolMappingDescriptor avatar = Register(ProtocolDirection.Tx, 71, 1555);
		ProtocolMappingDescriptor divination = Register(ProtocolDirection.Tx, 914, 71);
		ProtocolMappingDescriptor unrelated = Register(ProtocolDirection.Tx, 377, 815);
		if (!Check(avatar != null && divination != null && unrelated != null, "Chain fixtures exist in the real register")) return;
		var catalog = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Tx, LoginPathRegister.All);
		foreach (ProtocolMappingDescriptor[] members in new[] { new[] { avatar, divination }, new[] { unrelated, avatar, divination } })
		{
			ActivationSetVerdict verdict = catalog.ProposeActivation(members, Provenance);
			Check(verdict != null && !verdict.Accepted && verdict.ApprovedPairs.Count == 0 && verdict.PermittedPairs.Count == 0
				&& Finding(verdict, ActivationFindingCategory.ChainRisk, ActivationSetVeto.ChainRisk, Pair(1555, 71), Pair(71, 914)),
				"Chain with " + members.Length + " members: {1555->71,71->914} vetoes the whole set without subset salvage");
			Check(verdict != null && verdict.Set != null && EqualMembers(verdict.Set.Proposed, members)
				&& verdict.EvaluatedPairs.SequenceEqual(members.Select(d => Pair(d.Logical, d.RawWire)))
				&& !verdict.HasCategory(ActivationFindingCategory.Domain) && !verdict.HasCategory(ActivationFindingCategory.Namespace),
				"Chain with " + members.Length + " members: fields, pairs and categories unchanged");
		}
		ActivationSetVerdict alone = catalog.ProposeActivation(new[] { avatar }, Provenance);
		Check(alone != null && !alone.Accepted && !alone.HasCategory(ActivationFindingCategory.ChainRisk)
			&& alone.Findings.Any(f => f.Category == ActivationFindingCategory.Evidence && f.Reason == "name match alone is insufficient"),
			"TX 1555->71 alone retains its evidence reason, not the backlog chain veto");
		Throws<ArgumentException>(() => new OpcodeTxResolver(true, new[] { Pair(1555, 71), Pair(71, 914) }), "Real TX constructor still refuses the chain");
		Throws<ArgumentException>(() => new OpcodeRxResolver(true, new[] { Pair(1555, 71), Pair(71, 914) }), "Real RX constructor still refuses the chain");
	}

	private static void CategoriesAndAliases()
	{
		ProtocolMappingDescriptor unknown = D(ns: "9e-undeclared-namespace");
		var unknownCatalog = new MappingAdmissionCatalog(Process, unknown.Namespace, ProtocolDirection.Rx, new[] { unknown });
		ActivationSetVerdict namespaceVerdict = unknownCatalog.ProposeActivation(new[] { unknown }, Provenance);
		Check(namespaceVerdict != null && !namespaceVerdict.Accepted
			&& Finding(namespaceVerdict, ActivationFindingCategory.Namespace, ProtocolDomainValidator.NamespaceNotRegistered)
			&& namespaceVerdict.Findings.All(f => f.Category == ActivationFindingCategory.Namespace), "Unknown namespace retains Namespace category and stable code");
		ProtocolMappingDescriptor domain = D(raw: 9000, logical: 200);
		var domainCatalog = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Rx, new[] { domain });
		AdmissionDecision domainDecision = domainCatalog.Validate().Decisions.FirstOrDefault();
		ActivationSetVerdict domainVerdict = domainCatalog.ProposeActivation(new[] { domain }, Provenance);
		Check(domainDecision != null && domainVerdict != null && !domainVerdict.Accepted
			&& Finding(domainVerdict, ActivationFindingCategory.Domain, ProtocolDomainValidator.WireCeiling, Pair(9000, 200))
			&& domainVerdict.Findings.All(f => f.Category == ActivationFindingCategory.Domain && f.Reason == domainDecision.Reason),
			"Client wire ceiling retains Domain category, pair, code and verbatim ledger reason");
		ProtocolMappingDescriptor conflict = D(evidence: EvidenceClass.Conflict);
		var evidenceCatalog = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Rx, new[] { conflict });
		ActivationSetVerdict evidenceVerdict = evidenceCatalog.ProposeActivation(new[] { conflict }, Provenance);
		Check(evidenceVerdict != null && !evidenceVerdict.Accepted && Finding(evidenceVerdict, ActivationFindingCategory.Evidence,
			ActivationSetVeto.MemberNotAdmitted) && evidenceVerdict.Findings.All(f => f.Category == ActivationFindingCategory.Evidence
				&& f.Reason == "conflict: unresolved routing/semantics"), "Evidence conflict remains evidence, never domain or namespace");
		ProtocolMappingDescriptor original = D();
		ProtocolMappingDescriptor alias = D(ns: "Opcodes");
		var catalog = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Rx, new[] { original });
		Check(ProtocolNamespaceRegistry.SameScope(original.Namespace, alias.Namespace) && Set(new[] { alias }).IsInScope(alias),
			"Aliases share registry scope without sharing descriptor spelling");
		MissingMember(catalog.ProposeActivation(new[] { alias }, Provenance), alias, "Alias spelling absent from ledger");
		var ownAlias = new MappingAdmissionCatalog(Process, Outer, ProtocolDirection.Rx, new[] { alias });
		Check(ownAlias.ProposeActivation(new[] { Copy(alias) }, Provenance).Accepted, "Exact alias spelling is admitted by its own ledger");
		var aliasScope = new MappingAdmissionCatalog(Process, "Opcodes", ProtocolDirection.Rx, new[] { original });
		Check(aliasScope.ProposeActivation(new[] { Copy(original) }, Provenance).Accepted, "Changing catalog scope alias does not rewrite member identity");
	}

	private static void Safety()
	{
		// Increment 24 lifted the dormancy these three checks used to assert, so they now measure the
		// narrower, stronger boundary: the shipped tree is armed with EXACTLY the owner's set. Each half
		// is read from the authorization flags instead of copied here, and a closed gate over populated
		// lists must still translate nothing — the canonical-identity repair may not have turned the
		// shipped approval lists into a second, ungated source of translation.
		Check(Conf.EnableRxTranslation == AuthorizationArgs.RxGate && Conf.EnableTxTranslation == AuthorizationArgs.TxGate
			&& AuthorizationArgs.RxGate && AuthorizationArgs.TxGate,
			"Safety: real Conf translation gates are ON, as the authorization sets them [rx=" + Conf.EnableRxTranslation
				+ " tx=" + Conf.EnableTxTranslation + "]");
		Check(AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedRxEntries, AuthorizationArgs.ApprovedRx)
			&& AuthorizationArgs.SameSet(R187237OpcodeTable.ApprovedTxEntries, AuthorizationArgs.ApprovedTx)
			&& R187237OpcodeTable.ApprovedRxEntries.Count == AuthorizationArgs.ApprovedRx.Count
			&& R187237OpcodeTable.ApprovedTxEntries.Count == AuthorizationArgs.ApprovedTx.Count,
			"Safety: both real runtime approval lists are exactly the authorized set [rx="
				+ AuthorizationArgs.Text(R187237OpcodeTable.ApprovedRxEntries) + " tx="
				+ AuthorizationArgs.Text(R187237OpcodeTable.ApprovedTxEntries) + "]");
		var openRx = OpcodeRxResolver.FromManifest(true);
		var openTx = OpcodeTxResolver.FromManifest(true);
		var closedRx = OpcodeRxResolver.FromManifest(false);
		var closedTx = OpcodeTxResolver.FromManifest(false);
		Check(openRx.Count == AuthorizationArgs.ApprovedRx.Count && openTx.Count == AuthorizationArgs.ApprovedTx.Count
			&& AuthorizationArgs.ApprovedRx.All(p => closedRx.Resolve(p.Key) == p.Key)
			&& AuthorizationArgs.ApprovedTx.All(p => closedTx.Resolve(p.Key) == p.Key)
			&& AuthorizationArgs.ExcludedRx.All(ex => openRx.Resolve(ex.Key) == ex.Key)
			&& AuthorizationArgs.ExcludedTx.All(ex => openTx.Resolve(ex.Key) == ex.Key),
			"Safety: the enabled manifest resolvers carry exactly the authorized pairs, the closed ones translate nothing, and no section 4 exclusion translates either [rx="
				+ openRx.Count + " tx=" + openTx.Count + "]");
		Check(ProtocolNamespaceRegistry.Count == 11 && ProtocolNamespaceRegistry.Outer.Id == ProtocolNamespaceRegistry.OuterId,
			"Safety: registry count and outer identity unchanged");
	}

	private static int Main(string[] args)
	{
		// Increment 24: this probe judges the armed tree against the owner's authorization, and the
		// authorization is handed to it rather than copied into it. Without the flags there is nothing
		// honest to compare against, so the run fails closed instead of falling back to "no pair is
		// approved" — the expectation that would pass in exactly the tree where six are.
		AuthorizationArgs.Parse(args);
		if (!AuthorizationArgs.Present)
		{
			Check(false, "authorization flags absent: " + AuthorizationArgs.AbsentReason());
			Console.WriteLine("Canonical identity acceptance: " + _passed + " PASS, " + _failed + " FAIL, " + (_passed + _failed) + " checks");
			return 1;
		}
		Check(true, "authorization flags read: rx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedRx)
			+ " / tx " + AuthorizationArgs.Text(AuthorizationArgs.ApprovedTx)
			+ " / permitted " + AuthorizationArgs.PermittedText());
		Run("Initial safety", Safety);
		Run("Scope ID isolation", ScopeIdentityOnly);
		Run("Exact delimiter counterexample", DelimiterCounterexample);
		Run("All eleven member fields", EveryMemberField);
		Run("Candidate context fields", ContextFields);
		Run("Lossless text", TextRoundTrips);
		Run("Culture invariance", CultureInvariance);
		Run("Ordered read-only snapshots", SnapshotOrderAndMultiplicity);
		Run("Forbidden inputs", ForbiddenInputs);
		Run("Committed register behavior", RegisterRegression);
		Run("Valid RX and TX proposals", ValidProposals);
		Run("Whole chain veto", WholeChainVeto);
		Run("Categories and alias spelling", CategoriesAndAliases);
		Run("Final safety", Safety);
		Console.WriteLine("Canonical identity acceptance: " + _passed + " PASS, " + _failed + " FAIL, " + (_passed + _failed) + " checks");
		return _failed == 0 ? 0 : 1;
	}
}

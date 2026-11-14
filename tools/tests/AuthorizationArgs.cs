// Task 13 Increment 24 — the one reading of the owner's authorization that the compiled probes share.
//
// Before Increment 24 these probes asserted dormancy ("the shipped RX approval list is empty", "both
// gates false"). The owner lifted that state for a specific set, so the honest replacement is not a
// smaller claim but a narrower, stronger one: the live set equals the authorized set, and every pair
// the owner excluded still does not translate. Neither half is checkable without knowing the
// authorization, so it arrives as flags from tools/approved_activation_set.js (--flags), which is the
// only copy of those numbers a probe may read. A probe that hard-coded 217->716 in twelve files would
// still be green after a change it was supposed to notice.
//
// Fail-closed by design: absent or malformed flags are a FAIL, never a fallback to the old
// "empty means dormant" expectation.
using System;
using System.Collections.Generic;

internal static class AuthorizationArgs
{
	private static readonly string[] RequiredFlags =
	{
		"--approved-rx", "--approved-tx", "--excluded-rx", "--excluded-tx", "--gates", "--permitted",
		"--additions-rx", "--additions-tx"
	};

	public static readonly List<KeyValuePair<ushort, ushort>> ApprovedRx = new List<KeyValuePair<ushort, ushort>>();
	public static readonly List<KeyValuePair<ushort, ushort>> ApprovedTx = new List<KeyValuePair<ushort, ushort>>();
	// An excluded RX printed bare (363) arrives with Value == 0 and means "this raw must not translate".
	public static readonly List<KeyValuePair<ushort, ushort>> ExcludedRx = new List<KeyValuePair<ushort, ushort>>();
	public static readonly List<KeyValuePair<ushort, ushort>> ExcludedTx = new List<KeyValuePair<ushort, ushort>>();
	// The authorized pairs that did not come from the earlier proposal packet, each one justified in the
	// authority by a `from` evidence line. Required rather than optional because a probe that pins a
	// register population as "what the proposal enumerated, plus these" cannot answer "plus what?" when
	// the list is missing: an absent list would silently mean "nothing was added", which is the exact
	// false negative a widening would produce.
	public static readonly List<KeyValuePair<ushort, ushort>> AdditionsRx = new List<KeyValuePair<ushort, ushort>>();
	public static readonly List<KeyValuePair<ushort, ushort>> AdditionsTx = new List<KeyValuePair<ushort, ushort>>();
	public static readonly List<string> Permitted = new List<string>(); // "Rx:217:716", the register's own order
	public static bool RxGate;
	public static bool TxGate;
	public static bool Present;
	public static readonly List<string> Missing = new List<string>();

	public static void Parse(string[] args)
	{
		Present = false;
		Missing.Clear();
		ApprovedRx.Clear(); ApprovedTx.Clear(); ExcludedRx.Clear(); ExcludedTx.Clear(); Permitted.Clear();
		AdditionsRx.Clear(); AdditionsTx.Clear();
		RxGate = false; TxGate = false;
		var seen = new Dictionary<string, string>();
		foreach (var raw in args ?? new string[0])
		{
			if (raw == null) continue;
			int eq = raw.IndexOf('=');
			if (eq > 0) seen[raw.Substring(0, eq)] = raw.Substring(eq + 1);
		}
		foreach (var flag in RequiredFlags) if (!seen.ContainsKey(flag)) Missing.Add(flag);
		if (Missing.Count > 0) return;
		if (!Pairs(seen["--approved-rx"], ApprovedRx) || !Pairs(seen["--approved-tx"], ApprovedTx)
			|| !Excluded(seen["--excluded-rx"], ExcludedRx) || !Pairs(seen["--excluded-tx"], ExcludedTx)
			|| !Pairs(seen["--additions-rx"], AdditionsRx) || !Pairs(seen["--additions-tx"], AdditionsTx)
			|| !Gates(seen["--gates"]) || !PermittedRows(seen["--permitted"])) return;
		Present = true;
	}

	private static bool Pairs(string text, List<KeyValuePair<ushort, ushort>> into)
	{
		into.Clear();
		if (text == null) return false;
		if (text.Length == 0) return true;
		foreach (var item in text.Split(','))
		{
			ushort key, value;
			if (!Pair(item, out key, out value)) return false;
			into.Add(new KeyValuePair<ushort, ushort>(key, value));
		}
		return true;
	}

	private static bool Excluded(string text, List<KeyValuePair<ushort, ushort>> into)
	{
		into.Clear();
		if (text == null) return false;
		if (text.Length == 0) return true;
		foreach (var item in text.Split(','))
		{
			ushort key, value;
			if (item.IndexOf(':') < 0)
			{
				if (!ushort.TryParse(item, out key)) return false;
				value = 0;
			}
			else if (!Pair(item, out key, out value)) return false;
			into.Add(new KeyValuePair<ushort, ushort>(key, value));
		}
		return true;
	}

	private static bool Pair(string item, out ushort key, out ushort value)
	{
		key = 0; value = 0;
		int colon = item.IndexOf(':');
		if (colon < 0) return false;
		return ushort.TryParse(item.Substring(0, colon), out key) && ushort.TryParse(item.Substring(colon + 1), out value);
	}

	private static bool Gates(string text)
	{
		if (text == null) return false;
		foreach (var item in text.Split(','))
		{
			int eq = item.IndexOf('=');
			bool parsed;
			if (eq < 0 || !bool.TryParse(item.Substring(eq + 1), out parsed)) return false;
			string name = item.Substring(0, eq);
			if (name == "rx") RxGate = parsed;
			else if (name == "tx") TxGate = parsed;
			else return false;
		}
		return true;
	}

	private static bool PermittedRows(string text)
	{
		Permitted.Clear();
		if (string.IsNullOrEmpty(text)) return false;
		foreach (var item in text.Split(','))
		{
			string[] parts = item.Split(':');
			ushort raw, logical;
			if (parts.Length != 3 || (parts[0] != "Rx" && parts[0] != "Tx")) return false;
			if (!ushort.TryParse(parts[1], out raw) || !ushort.TryParse(parts[2], out logical)) return false;
			Permitted.Add(parts[0] + ":" + raw + ":" + logical);
		}
		return true;
	}

	/// <summary>
	/// Bucket the rows the authorization names as additions by the verdict a probe reports for each one,
	/// so an instrument can pin an offline census as "the population this increment started from, plus
	/// what the rows it added actually became" instead of a typed total that goes red the moment the
	/// owner authorizes another pair. The delegate receives each pair in the flag's own order — RX as
	/// (raw, logical), TX as (logical, raw), the convention ApprovedRx/ApprovedTx use — and returns the
	/// verdict text. Anything the delegate cannot resolve lands in its own bucket, because an addition
	/// the register does not carry is evidence of a different widening than one it carries, and a census
	/// that counted it as nothing would be green either way.
	/// </summary>
	public static void AdditionBuckets(IEnumerable<KeyValuePair<ushort, ushort>> additions,
		Func<ushort, ushort, string> verdict, out int total, out int admitted, out int candidate,
		out int rejected, out int missing)
	{
		total = 0; admitted = 0; candidate = 0; rejected = 0; missing = 0;
		if (additions == null) return;
		foreach (var p in additions)
		{
			total++;
			string v = verdict == null ? null : verdict(p.Key, p.Value);
			if (v == "Admitted") admitted++;
			else if (v == "Candidate") candidate++;
			else if (v == "Rejected") rejected++;
			else missing++;
		}
	}

	/// <summary>Same membership, order-insensitive; a duplicate on either side counts as a difference.</summary>
	public static bool SameSet(IEnumerable<KeyValuePair<ushort, ushort>> live, IEnumerable<KeyValuePair<ushort, ushort>> authorized)
	{
		return string.Equals(Text(live), Text(authorized), StringComparison.Ordinal);
	}

	public static bool Contains(IEnumerable<KeyValuePair<ushort, ushort>> set, ushort key, ushort value)
	{
		foreach (var p in set) if (p.Key == key && p.Value == value) return true;
		return false;
	}

	public static bool ContainsKey(IEnumerable<KeyValuePair<ushort, ushort>> set, ushort key)
	{
		foreach (var p in set) if (p.Key == key) return true;
		return false;
	}

	/// <summary>Sorted, deduplicated "key->value" text, so one spelling of a set comparison is enough.</summary>
	public static string Text(IEnumerable<KeyValuePair<ushort, ushort>> set)
	{
		var items = new List<string>();
		if (set != null) foreach (var p in set)
		{
			string s = p.Key + "->" + p.Value;
			if (!items.Contains(s)) items.Add(s);
		}
		items.Sort(StringComparer.Ordinal);
		return items.Count == 0 ? "(empty)" : string.Join(" ", items.ToArray());
	}

	public static string PermittedText()
	{
		var items = new List<string>(Permitted);
		items.Sort(StringComparer.Ordinal);
		return items.Count == 0 ? "(none)" : string.Join(" ", items.ToArray());
	}

	/// <summary>
	/// The refusal a probe prints when the authorization did not reach it. A suite that quietly falls
	/// back to "no pair is approved" would pass in exactly the tree where the owner has approved four.
	/// </summary>
	public static string AbsentReason()
	{
		return "no authorization flags (" + string.Join(", ", Missing.ToArray())
			+ "); run the probe with $(node tools/approved_activation_set.js --flags)";
	}
}

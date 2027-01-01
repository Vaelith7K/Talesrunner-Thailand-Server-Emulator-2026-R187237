using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;

namespace AgentServer.Structuring.Opcode
{
	public sealed class ClientOpcodeMappingSet
	{
		public string ProfileId { get; private set; }
		public IReadOnlyList<KeyValuePair<ushort, ushort>> BroadRxEntries { get; private set; }
		public IReadOnlyList<KeyValuePair<ushort, ushort>> BroadTxEntries { get; private set; }
		public IReadOnlyList<KeyValuePair<ushort, ushort>> ApprovedRxEntries { get; private set; }
		public IReadOnlyList<KeyValuePair<ushort, ushort>> ApprovedTxEntries { get; private set; }
		public int ExcludedRxCount { get { return 0; } }
		public int ExcludedTxCount { get { return 0; } }
		public IReadOnlyList<KeyValuePair<ushort, ushort>> DemandedRxPairs { get { return EmptyPairs; } }
		public IReadOnlyList<KeyValuePair<ushort, ushort>> DemandedTxPairs { get { return EmptyPairs; } }
		private static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> EmptyPairs = new List<KeyValuePair<ushort, ushort>>().AsReadOnly();

		internal ClientOpcodeMappingSet(string id, IReadOnlyList<KeyValuePair<ushort, ushort>> rx, IReadOnlyList<KeyValuePair<ushort, ushort>> tx, IReadOnlyList<KeyValuePair<ushort, ushort>> approvedRx, IReadOnlyList<KeyValuePair<ushort, ushort>> approvedTx)
		{
			ProfileId=id; BroadRxEntries=rx; BroadTxEntries=tx; ApprovedRxEntries=approvedRx; ApprovedTxEntries=approvedTx;
		}
	}
	public static class ClientOpcodeMappingCatalog
	{
		private static readonly object Sync=new object();
		private static readonly Dictionary<string,ClientOpcodeMappingSet> Cache=new Dictionary<string,ClientOpcodeMappingSet>(StringComparer.OrdinalIgnoreCase);
		public static bool IsSupportedProfile(string id)
		{
			if(!Safe(id))return false;string d=Find(id);
			return d!=null&&File.Exists(Path.Combine(d,"agent_rx_broad.tsv"))&&File.Exists(Path.Combine(d,"agent_tx_broad.tsv"))&&File.Exists(Path.Combine(d,"agent_rx_approved.tsv"))&&File.Exists(Path.Combine(d,"agent_tx_approved.tsv"));
		}
		public static ClientOpcodeMappingSet Get(string id)
		{
			if(!Safe(id))throw new ArgumentException("Invalid ClientProfileId: "+(id??"<null>"),nameof(id));
			lock(Sync)
			{
				ClientOpcodeMappingSet cached;if(Cache.TryGetValue(id,out cached))return cached;
				string d=Find(id);if(d==null)throw new DirectoryNotFoundException("No protocol-maps directory for ClientProfileId "+id);
				string canonical=Path.GetFileName(d);
				var result=new ClientOpcodeMappingSet(canonical,Load(Path.Combine(d,"agent_rx_broad.tsv")),Load(Path.Combine(d,"agent_tx_broad.tsv")),Load(Path.Combine(d,"agent_rx_approved.tsv")),Load(Path.Combine(d,"agent_tx_approved.tsv")));
				if(result.BroadRxEntries.Count==0||result.BroadTxEntries.Count==0)throw new InvalidDataException("Broad Agent RX/TX maps must not be empty for "+canonical);
				Cache.Add(canonical,result);if(!string.Equals(canonical,id,StringComparison.OrdinalIgnoreCase))Cache.Add(id,result);return result;
			}
		}
		private static bool Safe(string id){if(string.IsNullOrWhiteSpace(id))return false;foreach(char c in id.Trim())if(!(char.IsLetterOrDigit(c)||c=='_'||c=='-'))return false;return true;}
		private static string Root(){string p=Environment.GetEnvironmentVariable("TR_CLIENT_MAPS_ROOT");return string.IsNullOrWhiteSpace(p)?Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"protocol-maps"):Path.GetFullPath(p);}
		private static string Find(string id){string root=Root();if(!Directory.Exists(root))return null;foreach(string d in Directory.GetDirectories(root))if(string.Equals(Path.GetFileName(d),id.Trim(),StringComparison.OrdinalIgnoreCase))return d;return null;}
		private static IReadOnlyList<KeyValuePair<ushort,ushort>> Load(string path)
		{
			if(!File.Exists(path))throw new FileNotFoundException("Required Client-specific opcode map is missing.",path);
			string[] lines=File.ReadAllLines(path);if(lines.Length==0||lines[0]!="source_opcode\ttarget_opcode\tname")throw new InvalidDataException("Invalid opcode map header: "+path);
			var seen=new HashSet<ushort>();var rows=new List<KeyValuePair<ushort,ushort>>();
			for(int i=1;i<lines.Length;i++){if(string.IsNullOrWhiteSpace(lines[i]))continue;string[] f=lines[i].Split('\t');ushort a,b;
				if(f.Length<3||!ushort.TryParse(f[0],NumberStyles.Integer,CultureInfo.InvariantCulture,out a)||!ushort.TryParse(f[1],NumberStyles.Integer,CultureInfo.InvariantCulture,out b)||string.IsNullOrWhiteSpace(f[2]))throw new InvalidDataException("Invalid map row "+(i+1)+": "+path);
				if(a==b)throw new InvalidDataException("Identity row in Agent translation map: "+path+":"+(i+1));
				if(!seen.Add(a))throw new InvalidDataException("Duplicate source opcode "+a+" in "+path+":"+(i+1));
				rows.Add(new KeyValuePair<ushort,ushort>(a,b));
			}
			return rows.AsReadOnly();
		}
	}
}
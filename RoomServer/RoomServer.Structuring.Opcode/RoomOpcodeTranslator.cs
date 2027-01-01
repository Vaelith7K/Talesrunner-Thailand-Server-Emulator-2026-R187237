using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;

namespace RoomServer.Structuring.Opcode
{
    /// <summary>Room inner RX/TX maps are loaded independently per ClientProfileId; no cross-profile fallback is allowed.</summary>
    public static class RoomOpcodeTranslator
    {
        private sealed class Maps { public readonly Dictionary<ushort,ushort> Rx,Tx; public Maps(Dictionary<ushort,ushort> rx,Dictionary<ushort,ushort> tx){Rx=rx;Tx=tx;} }
        private static readonly object Sync=new object();
        private static readonly Dictionary<string,Maps> Cache=new Dictionary<string,Maps>(StringComparer.OrdinalIgnoreCase);
        public static bool IsSupportedProfile(string id)
        {
            if (!Safe(id)) return false;
            string directory = Find(id);
            if (directory == null
                || !File.Exists(Path.Combine(directory, "room_rx.tsv"))
                || !File.Exists(Path.Combine(directory, "room_tx.tsv"))) return false;
            // Parse and cache both selected-profile directions now; corrupt files fail startup.
            Get(id);
            return true;
        }
        public static bool TryTranslateRx(string id,ushort wire,out ushort logical){return Get(id).Rx.TryGetValue(wire,out logical);}
        public static bool TryTranslateTx(string id,ushort logical,out ushort wire){return Get(id).Tx.TryGetValue(logical,out wire);}
        private static Maps Get(string id)
        {
            if(!Safe(id))throw new ArgumentException("Invalid Room ClientProfileId: "+(id??"<null>"),nameof(id));
            lock(Sync){Maps m;if(Cache.TryGetValue(id,out m))return m;string d=Find(id);if(d==null)throw new DirectoryNotFoundException("No Room protocol maps for "+id);
                var loaded=new Maps(Load(Path.Combine(d,"room_rx.tsv")),Load(Path.Combine(d,"room_tx.tsv")));string canonical=Path.GetFileName(d);Cache.Add(canonical,loaded);if(!string.Equals(canonical,id,StringComparison.OrdinalIgnoreCase))Cache.Add(id,loaded);return loaded;}
        }
        private static bool Safe(string id){if(string.IsNullOrWhiteSpace(id))return false;foreach(char c in id.Trim())if(!(char.IsLetterOrDigit(c)||c=='_'||c=='-'))return false;return true;}
        private static string Find(string id){string p=Environment.GetEnvironmentVariable("TR_CLIENT_MAPS_ROOT");string root=string.IsNullOrWhiteSpace(p)?Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"protocol-maps"):Path.GetFullPath(p);if(!Directory.Exists(root))return null;foreach(string d in Directory.GetDirectories(root))if(string.Equals(Path.GetFileName(d),id.Trim(),StringComparison.OrdinalIgnoreCase))return d;return null;}
        private static Dictionary<ushort,ushort> Load(string path)
        {
            if(!File.Exists(path))throw new FileNotFoundException("Required Client-specific Room map is missing.",path);
            string[] lines=File.ReadAllLines(path);if(lines.Length==0||lines[0]!="source_opcode\ttarget_opcode\tname")throw new InvalidDataException("Invalid Room map header: "+path);
            var rows=new Dictionary<ushort,ushort>();for(int i=1;i<lines.Length;i++){if(string.IsNullOrWhiteSpace(lines[i]))continue;string[] f=lines[i].Split('\t');ushort a,b;
                if(f.Length<3||!ushort.TryParse(f[0],NumberStyles.Integer,CultureInfo.InvariantCulture,out a)||!ushort.TryParse(f[1],NumberStyles.Integer,CultureInfo.InvariantCulture,out b)||string.IsNullOrWhiteSpace(f[2]))throw new InvalidDataException("Invalid Room map row "+(i+1)+": "+path);
                if(rows.ContainsKey(a))throw new InvalidDataException("Duplicate Room source opcode "+a+" in "+path+":"+(i+1));rows.Add(a,b);}
            return rows;
        }
    }
}
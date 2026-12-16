using System;
namespace RoomServer.Structuring.Opcode
{
    /// <summary>Version-selected Room inner eRoom_* translator for both RX and TX.</summary>
    public static class RoomOpcodeTranslator
    {
        public static bool TryTranslateRx(ushort wireOpcode, out ushort logicalOpcode)
        {
            string profile = global::RoomServer.Conf.ClientProfileId;
            if (string.Equals(profile, "R188607", StringComparison.OrdinalIgnoreCase)) return R188607RoomOpcodeTranslator.TryTranslateRx(wireOpcode, out logicalOpcode);
            if (string.Equals(profile, "R187237", StringComparison.OrdinalIgnoreCase)) return R187237RoomOpcodeTranslator.TryTranslateRx(wireOpcode, out logicalOpcode);
            logicalOpcode = 0; return false;
        }
        public static bool TryTranslateTx(ushort logicalOpcode, out ushort wireOpcode)
        {
            string profile = global::RoomServer.Conf.ClientProfileId;
            if (string.Equals(profile, "R188607", StringComparison.OrdinalIgnoreCase)) return R188607RoomOpcodeTranslator.TryTranslateTx(logicalOpcode, out wireOpcode);
            if (string.Equals(profile, "R187237", StringComparison.OrdinalIgnoreCase)) return R187237RoomOpcodeTranslator.TryTranslateTx(logicalOpcode, out wireOpcode);
            wireOpcode = 0; return false;
        }
    }
}

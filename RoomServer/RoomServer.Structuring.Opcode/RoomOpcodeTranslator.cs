using System;
namespace RoomServer.Structuring.Opcode
{
    /// <summary>
    /// Profile-specific Room inner opcode translation. Callers must supply the profile
    /// captured for the owning session; process-global configuration is never consulted.
    /// </summary>
    public static class RoomOpcodeTranslator
    {
        public static bool IsSupportedProfile(string profileId)
        {
            return string.Equals(profileId, "R188607", StringComparison.OrdinalIgnoreCase)
                || string.Equals(profileId, "R187237", StringComparison.OrdinalIgnoreCase);
        }

        public static bool TryTranslateRx(string profileId, ushort wireOpcode, out ushort logicalOpcode)
        {
            if (string.Equals(profileId, "R188607", StringComparison.OrdinalIgnoreCase))
                return R188607RoomOpcodeTranslator.TryTranslateRx(wireOpcode, out logicalOpcode);
            if (string.Equals(profileId, "R187237", StringComparison.OrdinalIgnoreCase))
                return R187237RoomOpcodeTranslator.TryTranslateRx(wireOpcode, out logicalOpcode);
            logicalOpcode = 0;
            return false;
        }

        public static bool TryTranslateTx(string profileId, ushort logicalOpcode, out ushort wireOpcode)
        {
            if (string.Equals(profileId, "R188607", StringComparison.OrdinalIgnoreCase))
                return R188607RoomOpcodeTranslator.TryTranslateTx(logicalOpcode, out wireOpcode);
            if (string.Equals(profileId, "R187237", StringComparison.OrdinalIgnoreCase))
                return R187237RoomOpcodeTranslator.TryTranslateTx(logicalOpcode, out wireOpcode);
            wireOpcode = 0;
            return false;
        }
    }
}

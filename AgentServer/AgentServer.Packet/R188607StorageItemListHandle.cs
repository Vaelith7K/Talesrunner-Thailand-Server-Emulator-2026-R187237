using System;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
    /// <summary>
    /// R188607 STORAGE_ITEM_LIST_REQ capture adapter.
    /// Native code confirms one uint32 request argument, but mode semantics are not
    /// yet proven. It consumes and logs the request without returning a fabricated ACK.
    /// </summary>
    public static class R188607StorageItemListHandle
    {
        private const ushort OuterWireOpcode = 962;
        private const int ExpectedBodyBytes = 4;

        public static void HandleProtocol(ClientConnection client, byte[] packet)
        {
            int bodyBytes = packet == null || packet.Length < 3 ? -1 : packet.Length - 3;
            TryHandle(client, packet, bodyBytes);
        }

        public static bool TryHandle(ClientConnection client, byte[] packet, int bodyBytes)
        {
            if (!IsR188607(client))
            {
                return false;
            }

            if (packet == null || packet.Length < 3
                || ReadUInt16LE(packet, 0) != OuterWireOpcode
                || bodyBytes != packet.Length - 3)
            {
                Log.Warning(
                    "R188607 StorageItemList raw packet rejected user={0} bodyBytes={1} packetBytes={2} reason=invalid_outer_frame",
                    GetUserNum(client), bodyBytes, packet != null ? packet.Length : 0);
                return true;
            }

            if (bodyBytes != ExpectedBodyBytes)
            {
                Log.Warning(
                    "R188607 StorageItemList request rejected user={0} raw={1} bodyBytes={2} expectedBodyBytes={3} reason=invalid_request_length",
                    GetUserNum(client), OuterWireOpcode, bodyBytes, ExpectedBodyBytes);
                return true;
            }

            uint mode = ReadUInt32LE(packet, 2);
            if (mode > 1)
            {
                Log.Warning(
                    "R188607 StorageItemList request captured unknown mode user={0} raw={1} mode={2}",
                    GetUserNum(client), OuterWireOpcode, mode);
            }
            else
            {
                Log.Warning(
                    "R188607 StorageItemList request captured user={0} raw={1} mode={2} bodyBytes={3} reason=awaiting_mode_semantics_and_storage_service",
                    GetUserNum(client), OuterWireOpcode, mode, bodyBytes);
            }

            return true;
        }

        private static bool IsR188607(ClientConnection client)
        {
            return client != null && client.Profile != null
                && string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase);
        }

        private static int GetUserNum(ClientConnection client)
        {
            return client != null && client.CurrentAccount != null ? client.CurrentAccount.UserNum : 0;
        }

        private static ushort ReadUInt16LE(byte[] packet, int offset)
        {
            return (ushort)(packet[offset] | (packet[offset + 1] << 8));
        }

        private static uint ReadUInt32LE(byte[] packet, int offset)
        {
            return (uint)packet[offset]
                | ((uint)packet[offset + 1] << 8)
                | ((uint)packet[offset + 2] << 16)
                | ((uint)packet[offset + 3] << 24);
        }
    }
}

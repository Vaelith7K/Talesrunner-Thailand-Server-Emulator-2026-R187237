using System;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
    /// <summary>
    /// R188607 raw Competition Event ItemPoint request capture.
    ///
    /// The Client opcode-name table identifies raw 1150 as POINT_ADD_USE_ITEM_REQ,
    /// raw 1739 as CONTRIBUTE_ITEM_LIST_REQ, and raw 1224 as ACC_TEAMPOINT_REQ.
    /// These requests are not mapped to a legacy AgentServer logical handler.
    /// Capture the actual decrypted frame before the shared enum switch; do not
    /// infer field widths, score ownership, or a team model from the names alone.
    /// In particular, the 1224 name is not treated as an Atelier team-score path.
    /// No ACK or persistence mutation is performed until the payload contract is proven.
    /// </summary>
    public static class CompetitionEventItemPointR188607Handle
    {
        public const ushort PointAddUseItemRequest = 1150;
        public const ushort ContributeItemListRequest = 1739;
        public const ushort AccTeamPointRequest = 1224;

        public static bool Handles(ushort rawOpcode)
        {
            return rawOpcode == PointAddUseItemRequest
                || rawOpcode == ContributeItemListRequest
                || rawOpcode == AccTeamPointRequest;
        }

        public static bool HandleProtocol(ClientConnection client, byte[] decryptedPacket)
        {
            if (client == null || client.CurrentAccount == null
                || !string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase)
                || decryptedPacket == null || decryptedPacket.Length < 2)
            {
                return false;
            }

            ushort rawOpcode = (ushort)(decryptedPacket[0] | (decryptedPacket[1] << 8));
            if (!Handles(rawOpcode))
            {
                return false;
            }

            int packetBytes = decryptedPacket.Length;
            // The decrypted outer frame contains a 2-byte opcode and trailing sequence byte.
            int bodyBytes = Math.Max(0, packetBytes - 3);
            int sequenceByte = decryptedPacket[packetBytes - 1];
            int pointAddUseItemArg0 = rawOpcode == PointAddUseItemRequest && bodyBytes >= 4
                ? ReadInt32LE(decryptedPacket, 2) : int.MinValue;
            int pointAddUseItemArg1 = rawOpcode == PointAddUseItemRequest && bodyBytes >= 8
                ? ReadInt32LE(decryptedPacket, 6) : int.MinValue;
            string requestShape = rawOpcode != PointAddUseItemRequest
                ? "opaque-pending"
                : (bodyBytes == 8 && pointAddUseItemArg1 == 1 ? "matches-static-client-builder" : "differs-from-static-client-builder");
            string payloadHex = BitConverter.ToString(decryptedPacket);

            Log.Warning(
                "R188607 CompetitionEvent ItemPoint request captured connectionId={ConnectionId} session={Session} userNum={UserNum} rawWire={RawWire} requestName={RequestName} packetBytes={PacketBytes} bodyBytes={BodyBytes} requestShape={RequestShape} pointAddUseItemArg0={PointAddUseItemArg0} pointAddUseItemArg1={PointAddUseItemArg1} sequenceByte={SequenceByte} ackSent=false persistenceChanged=false reason=payload-contract-pending packet={PacketHex}",
                client.ConnectionId, client.session, client.CurrentAccount.UserNum, rawOpcode,
                RequestName(rawOpcode), packetBytes, bodyBytes, requestShape, pointAddUseItemArg0, pointAddUseItemArg1, sequenceByte, payloadHex);

            // No ACK, reward, point update, or team aggregate is emitted here.
            return true;
        }

        private static int ReadInt32LE(byte[] packet, int offset)
        {
            return packet[offset]
                | (packet[offset + 1] << 8)
                | (packet[offset + 2] << 16)
                | (packet[offset + 3] << 24);
        }

        private static string RequestName(ushort rawOpcode)
        {
            switch (rawOpcode)
            {
                case PointAddUseItemRequest: return "eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_REQ";
                case ContributeItemListRequest: return "eServer_COMPETITION_EVENT_CONTRIBUTE_ITEM_LIST_REQ";
                case AccTeamPointRequest: return "eServer_COMPETITION_EVENT_ACC_TEAMPOINT_REQ_unclassified_for_Atelier";
                default: return "unknown";
            }
        }
    }
}

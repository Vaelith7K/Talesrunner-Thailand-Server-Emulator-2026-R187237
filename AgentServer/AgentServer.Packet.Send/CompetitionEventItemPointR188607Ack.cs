using LocalCommons.Network;

namespace AgentServer.Packet.Send
{
    /// <summary>
    /// R188607 raw-wire 1303 ItemPoint result.
    /// Body: point delta, accumulated-point delta, inventory ItemNum, status.
    /// Status 4 updates the Client's active EventType personal-point pair.
    /// This packet must be sent through ClientConnection.SendAsyncRaw.
    /// </summary>
    public sealed class CompetitionEventItemPointR188607Ack : NetPacket
    {
        public CompetitionEventItemPointR188607Ack(
            int pointDelta, int accPointDelta, int itemNum, byte status)
        {
            ns.Write((short)1303);
            ns.Write(pointDelta);
            ns.Write(accPointDelta);
            ns.Write(itemNum);
            ns.Write(status);
        }
    }
}

using System;
using System.Collections.Generic;
using System.Text;
using AgentServer.Network.Connections;
using AgentServer.Packet.Send;
using AgentServer.Structuring.Opcode;
using LocalCommons.Network;
using Serilog;

namespace AgentServer.Packet
{
    public static class StatSystemHandle
    {
        public static void HandleSavePage(ClientConnection client, PacketReader reader, byte last)
        {
            try
            {
                if (client == null || client.CurrentAccount == null)
                    throw new InvalidOperationException("StatSystem account is unavailable.");
                if (reader == null || reader.Remaining < 17)
                    throw new InvalidOperationException("StatSystem SavePage frame is too short.");

                int page = reader.ReadLEInt32();
                int count = reader.ReadLEInt32();
                if (count < 0 || count > 64)
                    throw new InvalidOperationException("StatSystem SavePage node count is invalid: " + count);
                // R188607 serializes claimedRemain and the page number a second time
                // after the node pairs; the packet finalizer then appends one sequence byte.
                int expectedRemaining = checked(count * 8 + 9); // node pairs + remain + repeated page + sequence
                if (reader.Remaining != expectedRemaining)
                    throw new InvalidOperationException("StatSystem SavePage payload length mismatch.");

                var desired = new Dictionary<int, int>();
                for (int i = 0; i < count; i++)
                {
                    int nodeType = reader.ReadLEInt32();
                    int selected = reader.ReadLEInt32();
                    if (nodeType < 0 || selected < 0 || desired.ContainsKey(nodeType))
                        throw new InvalidOperationException("StatSystem SavePage contains an invalid or duplicate node.");
                    desired.Add(nodeType, selected);
                }
                int claimedRemain = reader.ReadLEInt32();
                int repeatedPage = reader.ReadLEInt32();
                if (repeatedPage != page)
                    throw new InvalidOperationException("StatSystem SavePage repeated page does not match the leading page.");
                if (reader.Remaining != 1)
                    throw new InvalidOperationException("StatSystem SavePage has unexpected trailing bytes.");

                int newRemain = StatSystemSp.SavePage(client.CurrentAccount, page, desired, claimedRemain);
                StatSystemSnapshot snapshot = StatSystemSp.Load(client.CurrentAccount);
                client.SendAsync(new StatSystemSavePageAck(page, snapshot, snapshot.LastSlot, last));
                // Preserve the existing PackedAckMap post-save refresh sequence.
                client.SendAsync(new eServer_GET_USER_CHARACTER_ATTR_ACK(client.CurrentAccount, last));
                client.SendAsync(new GET_AVATAR_ACK(client.CurrentAccount, false, last));
                Log.Information("StatSystem SavePage accepted userNum={UserNum} page={Page} nodes={NodeCount} remain={Remain}",
                    client.CurrentAccount.UserNum, page, desired.Count, newRemain);
            }
            catch (Exception ex)
            {
                Log.Warning(ex, "StatSystem SavePage rejected userNum={UserNum}", client != null ? client.CurrentAccount?.UserNum : (int?)null);
                if (client != null)
                    client.SendAsync(new LobbyEmptyAck((ushort)Opcodes.eServer_STAT_SYSTEM_SAVE_PAGE_ACK, last, 1));
            }
        }

        public static void HandleSetPageNum(ClientConnection client, PacketReader reader, byte last)
        {
            try
            {
                if (client == null || client.CurrentAccount == null)
                    throw new InvalidOperationException("StatSystem account is unavailable.");
                if (reader == null || reader.Remaining != 5)
                    throw new InvalidOperationException("StatSystem SetPageNum payload length mismatch.");

                int page = reader.ReadLEInt32();
                if (reader.Remaining != 1)
                    throw new InvalidOperationException("StatSystem SetPageNum has unexpected trailing bytes.");
                int remain = StatSystemSp.SetActivePage(client.CurrentAccount, page);
                client.SendAsync(new StatSystemSetPageNumAck(page, last));
                Log.Information("StatSystem SetPageNum accepted userNum={UserNum} page={Page} remain={Remain}",
                    client.CurrentAccount.UserNum, page, remain);
            }
            catch (Exception ex)
            {
                Log.Warning(ex, "StatSystem SetPageNum rejected userNum={UserNum}", client != null ? client.CurrentAccount?.UserNum : (int?)null);
                if (client != null)
                    client.SendAsync(new LobbyEmptyAck((ushort)Opcodes.eServer_STAT_SYSTEM_SET_PAGENUM_ACK, last, 1));
            }
        }

        public static void HandleSaveTitle(ClientConnection client, PacketReader reader, byte last)
        {
            try
            {
                if (client == null || client.CurrentAccount == null)
                    throw new InvalidOperationException("StatSystem account is unavailable.");
                if (reader == null || reader.Remaining < 7)
                    throw new InvalidOperationException("StatSystem SaveTitle frame is too short.");

                int page = reader.ReadLEInt32();
                short titleLength = reader.ReadLEInt16();
                if (titleLength < 0 || titleLength > 1024 || reader.Remaining != titleLength + 1)
                    throw new InvalidOperationException("StatSystem SaveTitle string length mismatch.");
                string title = Encoding.GetEncoding("big5").GetString(reader.Buffer, reader.Offset, titleLength);
                reader.Offset += titleLength;
                if (reader.Remaining != 1)
                    throw new InvalidOperationException("StatSystem SaveTitle has unexpected trailing bytes.");

                StatSystemSp.SaveTitle(client.CurrentAccount, page, title);
                client.SendAsync(new StatSystemSaveTitleAck(page, title, last));
                Log.Information("StatSystem SaveTitle accepted userNum={UserNum} page={Page} titleLength={TitleLength}",
                    client.CurrentAccount.UserNum, page, title.Length);
            }
            catch (Exception ex)
            {
                Log.Warning(ex, "StatSystem SaveTitle rejected userNum={UserNum}", client != null ? client.CurrentAccount?.UserNum : (int?)null);
                if (client != null)
                    client.SendAsync(new LobbyEmptyAck((ushort)Opcodes.eServer_STAT_SYSTEM_SAVE_TITLE_ACK, last, 1));
            }
        }
    }
}

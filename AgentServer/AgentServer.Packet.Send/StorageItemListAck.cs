using System.Collections.Generic;
using AgentServer.Structuring.Opcode;
using AgentServer.Structuring.User;
using LocalCommons.Network;

namespace AgentServer.Packet.Send
{
    /// <summary>
    /// R188607 STORAGE_ITEM_LIST_ACK.
    /// Body: messageCode, status, itemCount, then item records and typed float attributes.
    /// </summary>
    public sealed class StorageItemListAck : NetPacket
    {
        public StorageItemListAck(
            int messageCode,
            int status,
            IList<R188607StorageItemRecord> items)
            : base((byte)1, (int)Opcodes.eServer_STORAGE_ITEM_LIST_ACK)
        {
            IList<R188607StorageItemRecord> safeItems =
                items ?? new List<R188607StorageItemRecord>();

            ns.Write(messageCode);
            ns.Write(status);
            ns.Write(safeItems.Count);

            foreach (R188607StorageItemRecord item in safeItems)
            {
                IList<R188607StorageItemAttribute> attributes =
                    item.Attributes ?? new List<R188607StorageItemAttribute>();

                ns.Write(item.UniqueNum);
                ns.Write(item.ItemNum);
                ns.Write(item.DateTimeValue);
                ns.Write(attributes.Count);

                foreach (R188607StorageItemAttribute attribute in attributes)
                {
                    ns.Write(attribute.Type);
                    ns.Write(attribute.Value);
                }
            }
        }
    }
}

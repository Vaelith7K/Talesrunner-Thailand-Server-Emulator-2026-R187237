using System.Collections.Generic;

namespace AgentServer.Structuring.User
{
    /// <summary>
    /// R188607 ItemStorage record as consumed by the native STORAGE_ITEM_LIST_ACK parser.
    /// </summary>
    public sealed class R188607StorageItemRecord
    {
        public long UniqueNum { get; set; }
        public uint UniqueNumLow32 { get; set; }
        public int ItemNum { get; set; }
        public long DateTimeValue { get; set; }
        public List<R188607StorageItemAttribute> Attributes { get; set; } =
            new List<R188607StorageItemAttribute>();
    }

    /// <summary>
    /// Attribute pair in STORAGE_ITEM_LIST_ACK: uint type + float32 value.
    /// </summary>
    public sealed class R188607StorageItemAttribute
    {
        public uint Type { get; set; }
        public float Value { get; set; }
    }
}

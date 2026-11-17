using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using AgentServer.Packet.Send;
using AgentServer.Structuring.Shu;
using LocalCommons.Network;
using TRCommon;

internal static class Task14ShuDataTruthAcceptance
{
    private static int failures;
    private static int checks;

    private static void Check(bool passed, string name)
    {
        checks++;
        if (!passed) failures++;
        Console.WriteLine((passed ? "PASS " : "FAIL ") + name);
    }

    private static PacketReader Body(NetPacket packet)
    {
        return new PacketReader(packet.ToArray(), 0);
    }

    private static List<int> ReadInts(PacketReader r, int count)
    {
        List<int> values = new List<int>();
        for (int i = 0; i < count; i++) values.Add(r.ReadLEInt32());
        return values;
    }

    private static string ReadAnsi(PacketReader r)
    {
        short length = r.ReadLEInt16();
        return Encoding.GetEncoding(874).GetString(r.ReadByteArray(length));
    }

    private static ShuCharInfo Char(string name, int state)
    {
        return new ShuCharInfo
        {
            avatarItemNum = 4001,
            Name = name,
            state = state,
            MotionList = 7L,
            PurchaseMotionList = 9L
        };
    }

    private static List<ShuStatusInfo> Statuses(params int[] byType)
    {
        List<ShuStatusInfo> list = new List<ShuStatusInfo>();
        for (int i = 0; i < byType.Length; i++)
        {
            list.Add(new ShuStatusInfo { statustype = i, value = byType[i] });
        }
        return list;
    }

    private static PacketWriter Writer()
    {
        return PacketWriter.CreateInstance(1024, LittleEndian: true);
    }

    private const int CharBody = 8 + 8 + 4 + 2 + 48 + 2 + 16 + 8 + 8;

    private const int ItemRecord = 4 + 8 + 8 + 4 + 4;

    private const int PacketHeader = 2 + 4 + 4;

    private static int Main(string[] args)
    {
        if (args.Length != 1 || args[0] != "--owner-authorized-offline-only")
        {
            Console.WriteLine("FAIL owner authorization flag missing; no database or client touched");
            return 1;
        }
        Check(true, "owner authorization flag supplied for offline byte-layout probe");

        PacketWriter pw = Writer();
        ShuWire.WriteCharacter(pw, 1234567890123L, Char("แมวไทย", 1), null, null);
        PacketReader nameReader = new PacketReader(pw.ToArray(), 0);
        nameReader.Offset += CharBody;
        Check(ReadAnsi(nameReader) == "แมวไทย", "Thai fdShuName survives the CP874 length prefix");
        Check(nameReader.ReadLEInt32() == 1, "name field cannot desync the trailing state");
        Check(!Encoding.ASCII.GetString(pw.ToArray()).Contains("Shu1234567890123"),
            "no synthetic Shu<itemID> label reaches the wire");

        PacketWriter nullNameWriter = Writer();
        ShuWire.WriteCharacter(nullNameWriter, 5L, Char(null, 0), null, null);
        PacketReader nullNameReader = new PacketReader(nullNameWriter.ToArray(), 0);
        nullNameReader.Offset += CharBody;
        Check(ReadAnsi(nullNameReader) == string.Empty && nullNameReader.ReadLEInt32() == 0,
            "null name encodes as an empty string without shifting state");

        PacketWriter zeroWriter = Writer();
        ShuWire.WriteCharacter(zeroWriter, 5L, Char("M", 1), null, Statuses(0, 0, 0, 0));
        PacketReader zeroReader = new PacketReader(zeroWriter.ToArray(), 0);
        zeroReader.Offset += CharBody - 32;
        Check(ReadInts(zeroReader, 4).TrueForAll(v => v == 0),
            "starving Shu reports 0 satiety instead of 240/100/1000");

        PacketWriter partialWriter = Writer();
        ShuWire.WriteCharacter(partialWriter, 5L, Char("M", 1), null,
            new List<ShuStatusInfo> { new ShuStatusInfo { statustype = 2, value = 55 } });
        PacketReader partialReader = new PacketReader(partialWriter.ToArray(), 0);
        partialReader.Offset += CharBody - 32;
        Check(string.Join(",", ReadInts(partialReader, 4)) == "0,0,55,0",
            "status values stay positional by fdStatusType");

        PacketWriter negativeWriter = Writer();
        ShuWire.WriteCharacter(negativeWriter, 5L, Char("M", 1), null, Statuses(-30, 0, 0, 0));
        PacketReader negativeReader = new PacketReader(negativeWriter.ToArray(), 0);
        negativeReader.Offset += CharBody - 32;
        Check(ReadInts(negativeReader, 4)[0] == 0, "negative status is floored at zero");

        DBShuInfo charactersOnly = new DBShuInfo();
        charactersOnly.remainMP = 5;
        charactersOnly.maxMP = 20;
        charactersOnly.characterItemID.Add(11L);
        charactersOnly.shuchars.TryAdd(11L, Char("A", 0));
        PacketReader listReader = Body(new Shu_GetUserCharacterItemList(charactersOnly, 0));
        listReader.Offset += PacketHeader;
        Check(string.Join(",", ReadInts(listReader, 3)) == "5,20,0",
            "list header keeps remainMP, maxMP and itemCount");
        Check(string.Join(",", ReadInts(listReader, 2)) == "0,1",
            "characters serialize even with zero Shu items");
        listReader.Offset += CharBody;
        Check(ReadAnsi(listReader) == "A" && listReader.ReadLEInt32() == 0,
            "no character is forced to state 1 when the database selects none");

        DBShuInfo empty = new DBShuInfo();
        PacketReader emptyReader = Body(new Shu_GetUserCharacterItemList(empty, 0));
        emptyReader.Offset += PacketHeader;
        Check(string.Join(",", ReadInts(emptyReader, 5)) == "0,10,0,0,0",
            "empty inventory ACK keeps its 30-byte shape");

        DBShuInfo topped = new DBShuInfo();
        topped.remainMP = 500;
        topped.maxMP = 20;
        PacketReader toppedReader = Body(new Shu_GetUserCharacterItemList(topped, 0));
        toppedReader.Offset += PacketHeader;
        Check(string.Join(",", ReadInts(toppedReader, 2)) == "500,500",
            "fdMP above shuDefaultMP is not truncated to 20");

        DBShuInfo selected = new DBShuInfo();
        selected.remainMP = 3;
        selected.maxMP = 20;
        selected.characterItemID.Add(21L);
        selected.shuchars.TryAdd(21L, Char("B", 1));
        PacketReader selectedReader = Body(new Shu_GetUserCharacterItemList(selected, 0));
        selectedReader.Offset += PacketHeader + 20;
        Check(selectedReader.ReadLEInt64() == 21L && selectedReader.ReadLEInt64() == 21L,
            "selected character keeps its real id in the ACK");

        DBShuInfo hatchNoEgg = new DBShuInfo();
        hatchNoEgg.characterItemID.Add(31L);
        hatchNoEgg.shuchars.TryAdd(31L, Char("New", 1));
        hatchNoEgg.shuitems.TryAdd(31L, new List<ShuItemInfo>
        {
            new ShuItemInfo { itemdescnum = 4002, itemID = 77L, gotDateTime = 1234L, count = 3, state = 0 }
        });
        PacketReader noEggReader = Body(new Shu_HatchOK(99L, 4000, hatchNoEgg, 0));
        noEggReader.Offset += PacketHeader + 8;
        Check(noEggReader.ReadLEInt64() == 31L && noEggReader.ReadLEInt32() == 1,
            "consumed egg is not counted back into the ACK");
        Check(noEggReader.ReadLEInt32() == 4002 && noEggReader.ReadLEInt64() == 77L
            && noEggReader.ReadLEInt64() == 1234L && noEggReader.ReadLEInt32() == 3,
            "first hatch record is the granted item, not an invented egg");

        DBShuInfo hatchWithEgg = new DBShuInfo();
        hatchWithEgg.characterItemID.Add(31L);
        hatchWithEgg.shuchars.TryAdd(31L, Char("New", 1));
        hatchWithEgg.shuitems.TryAdd(0L, new List<ShuItemInfo>
        {
            new ShuItemInfo { itemdescnum = 4000, itemID = 99L, gotDateTime = 4321L, count = 2, state = 0 }
        });
        PacketReader eggReader = Body(new Shu_HatchOK(99L, 4000, hatchWithEgg, 0));
        eggReader.Offset += PacketHeader + 8;
        Check(eggReader.ReadLEInt64() == 31L && eggReader.ReadLEInt32() == 1,
            "an egg with count 2 still yields one row, not a duplicated group");
        Check(eggReader.ReadLEInt32() == 4000 && eggReader.ReadLEInt64() == 99L,
            "egg record keeps the requested egg id");
        Check(eggReader.ReadLEInt64() == 4321L && eggReader.ReadLEInt32() == 2,
            "egg timestamp and stack count come from the row, not Now() and 1");

        UserShuInfo cache = new UserShuInfo();
        cache.updateavatar(new List<ShuAvatarInfo>
        {
            new ShuAvatarInfo { Position = 0, itemID = 1L, avatarItemNum = 4001 },
            new ShuAvatarInfo { Position = 2, itemID = 2L, avatarItemNum = 4002 }
        });
        Check(cache.ShuAvatarKind[0] != 0 && cache.ShuAvatarKind[2] != 0, "worn slots populate the cache");
        cache.updateavatar(new List<ShuAvatarInfo>
        {
            new ShuAvatarInfo { Position = 0, itemID = 1L, avatarItemNum = 4001 }
        });
        Check(cache.ShuAvatarKind[2] == 0, "slot missing from the snapshot is cleared on unequip");
        cache.updateavatar(new List<ShuAvatarInfo>
        {
            new ShuAvatarInfo { Position = 9, itemID = 3L, avatarItemNum = 4003 }
        });
        Check(cache.ShuAvatarKind[0] == 0 && cache.ShuAvatarKind[5] == 0,
            "out-of-range avatar position cannot corrupt the cache");

        Check(ItemRecord == 28, "record width used by the assertions");
        Console.WriteLine("SUMMARY " + checks + " checks; " + failures + " failures");
        return failures == 0 ? 0 : 1;
    }
}

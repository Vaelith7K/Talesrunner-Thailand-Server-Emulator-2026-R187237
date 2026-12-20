using System.Collections.Generic;
using System.Data;
using AgentServer.Structuring.User;

namespace AgentServer.Database
{
    /// <summary>
    /// R188607-owned storage-item persistence. It intentionally does not use the
    /// legacy userstoragekeepingitem/userstorageitemattr tables or their procedures.
    /// </summary>
    public sealed class R188607StorageItemRepository
    {
        public List<R188607StorageItemRecord> GetItems(int userNum)
        {
            var items = new List<R188607StorageItemRecord>();
            var byUniqueNum = new Dictionary<long, R188607StorageItemRecord>();

            const string itemSql =
                "SELECT fdUniqueNum, fdUniqueNumLow32, fdItemNum, fdDateTime " +
                "FROM R188607_UserStorageItem " +
                "WHERE fdUserNum = @fdUserNum ORDER BY fdUniqueNum";

            using (var db = new MySqlCommandHelper(itemSql, CommandType.Text))
            {
                db.AddParamInt("@fdUserNum", userNum);
                db.Execute();

                while (db.HasResult())
                {
                    var item = new R188607StorageItemRecord
                    {
                        UniqueNum = db.GetLong("fdUniqueNum"),
                        UniqueNumLow32 = db.GetUInt("fdUniqueNumLow32"),
                        ItemNum = db.GetInt("fdItemNum"),
                        DateTimeValue = db.GetLong("fdDateTime")
                    };

                    items.Add(item);
                    byUniqueNum[item.UniqueNum] = item;
                }
            }

            const string attrSql =
                "SELECT fdUniqueNum, fdAttrType, fdAttrValue " +
                "FROM R188607_UserStorageItemAttr " +
                "WHERE fdUserNum = @fdUserNum ORDER BY fdUniqueNum, fdAttrType";

            using (var db = new MySqlCommandHelper(attrSql, CommandType.Text))
            {
                db.AddParamInt("@fdUserNum", userNum);
                db.Execute();

                while (db.HasResult())
                {
                    long uniqueNum = db.GetLong("fdUniqueNum");
                    R188607StorageItemRecord item;
                    if (byUniqueNum.TryGetValue(uniqueNum, out item))
                    {
                        item.Attributes.Add(new R188607StorageItemAttribute
                        {
                            Type = db.GetUInt("fdAttrType"),
                            Value = db.GetFloat("fdAttrValue")
                        });
                    }
                }
            }

            return items;
        }

        public bool TryGetByUniqueNumLow32(
            int userNum,
            uint uniqueNumLow32,
            int itemNum,
            out R188607StorageItemRecord item)
        {
            item = null;

            const string sql =
                "SELECT fdUniqueNum, fdUniqueNumLow32, fdItemNum, fdDateTime " +
                "FROM R188607_UserStorageItem " +
                "WHERE fdUserNum = @fdUserNum " +
                "AND fdUniqueNumLow32 = @fdUniqueNumLow32 " +
                "AND fdItemNum = @fdItemNum LIMIT 1";

            using (var db = new MySqlCommandHelper(sql, CommandType.Text))
            {
                db.AddParamInt("@fdUserNum", userNum);
                db.AddParamLong("@fdUniqueNumLow32", uniqueNumLow32);
                db.AddParamInt("@fdItemNum", itemNum);
                db.ExecuteSingle();

                if (!db.HasResult())
                {
                    return false;
                }

                item = new R188607StorageItemRecord
                {
                    UniqueNum = db.GetLong("fdUniqueNum"),
                    UniqueNumLow32 = db.GetUInt("fdUniqueNumLow32"),
                    ItemNum = db.GetInt("fdItemNum"),
                    DateTimeValue = db.GetLong("fdDateTime")
                };
                return true;
            }
        }

        public void UpsertItem(int userNum, long uniqueNum, int itemNum, long dateTimeValue)
        {
            const string sql =
                "INSERT INTO R188607_UserStorageItem " +
                "(fdUserNum, fdUniqueNum, fdUniqueNumLow32, fdItemNum, fdDateTime) " +
                "VALUES (@fdUserNum, @fdUniqueNum, @fdUniqueNumLow32, @fdItemNum, @fdDateTime) " +
                "ON DUPLICATE KEY UPDATE " +
                "fdUniqueNumLow32 = VALUES(fdUniqueNumLow32), " +
                "fdItemNum = VALUES(fdItemNum), " +
                "fdDateTime = VALUES(fdDateTime), " +
                "fdUpdatedAt = CURRENT_TIMESTAMP";

            using (var db = new MySqlCommandHelper(sql, CommandType.Text))
            {
                db.AddParamInt("@fdUserNum", userNum);
                db.AddParamLong("@fdUniqueNum", uniqueNum);
                db.AddParamLong("@fdUniqueNumLow32", unchecked((uint)uniqueNum));
                db.AddParamInt("@fdItemNum", itemNum);
                db.AddParamLong("@fdDateTime", dateTimeValue);
                db.ExecuteNonQuery();
            }
        }

        public void UpsertAttribute(int userNum, long uniqueNum, uint attrType, float attrValue)
        {
            const string sql =
                "INSERT INTO R188607_UserStorageItemAttr " +
                "(fdUserNum, fdUniqueNum, fdAttrType, fdAttrValue) " +
                "VALUES (@fdUserNum, @fdUniqueNum, @fdAttrType, @fdAttrValue) " +
                "ON DUPLICATE KEY UPDATE fdAttrValue = VALUES(fdAttrValue)";

            using (var db = new MySqlCommandHelper(sql, CommandType.Text))
            {
                db.AddParamInt("@fdUserNum", userNum);
                db.AddParamLong("@fdUniqueNum", uniqueNum);
                db.AddParamLong("@fdAttrType", attrType);
                db.AddParamFloat("@fdAttrValue", attrValue);
                db.ExecuteNonQuery();
            }
        }

        public void DeleteItem(int userNum, long uniqueNum)
        {
            const string sql =
                "DELETE FROM R188607_UserStorageItem " +
                "WHERE fdUserNum = @fdUserNum AND fdUniqueNum = @fdUniqueNum";

            using (var db = new MySqlCommandHelper(sql, CommandType.Text))
            {
                db.AddParamInt("@fdUserNum", userNum);
                db.AddParamLong("@fdUniqueNum", uniqueNum);
                db.ExecuteNonQuery();
            }
        }
    }
}

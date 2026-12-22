using System.Data;

namespace AgentServer.Database
{
    /// <summary>
    /// Persistence for the R188607 CGameUserPointManagement point-type values.
    /// This repository deliberately uses the R188607-owned table rather than
    /// legacy Exchange or 2021 user-point procedures.
    /// </summary>
    public sealed class R188607UserPointRepository
    {
        public const int ClientMyPointTypeA = 0x4B1;
        public const int ClientMyPointTypeB = 0x4B2;

        public bool TryGet(int userNum, int pointType, out int totalPoint, out int currentPoint)
        {
            totalPoint = 0;
            currentPoint = 0;

            const string sql =
                "SELECT fdTotalPoint, fdCurrentPoint " +
                "FROM R188607_UserPointBalance " +
                "WHERE fdUserNum = @fdUserNum AND fdPointType = @fdPointType " +
                "LIMIT 1";

            using (var db = new MySqlCommandHelper(sql, CommandType.Text))
            {
                db.AddParamInt("@fdUserNum", userNum);
                db.AddParamInt("@fdPointType", pointType);
                db.ExecuteSingle();

                if (!db.HasResult())
                {
                    return false;
                }

                totalPoint = db.GetInt("fdTotalPoint");
                currentPoint = db.GetInt("fdCurrentPoint");
                return true;
            }
        }

        public void Upsert(int userNum, int pointType, int totalPoint, int currentPoint)
        {
            const string sql =
                "INSERT INTO R188607_UserPointBalance " +
                "(fdUserNum, fdPointType, fdTotalPoint, fdCurrentPoint) " +
                "VALUES (@fdUserNum, @fdPointType, @fdTotalPoint, @fdCurrentPoint) " +
                "ON DUPLICATE KEY UPDATE " +
                "fdTotalPoint = VALUES(fdTotalPoint), " +
                "fdCurrentPoint = VALUES(fdCurrentPoint), " +
                "fdUpdatedAt = CURRENT_TIMESTAMP";

            using (var db = new MySqlCommandHelper(sql, CommandType.Text))
            {
                db.AddParamInt("@fdUserNum", userNum);
                db.AddParamInt("@fdPointType", pointType);
                db.AddParamInt("@fdTotalPoint", totalPoint);
                db.AddParamInt("@fdCurrentPoint", currentPoint);
                db.ExecuteNonQuery();
            }
        }

        /// <summary>
        /// Matches the client MyPoint label: currentpoint[0x4B1] +
        /// currentpoint[0x4B2], using 32-bit unchecked arithmetic.
        /// </summary>
        public int GetClientMyPointTotal(int userNum)
        {
            const string sql =
                "SELECT fdCurrentPoint " +
                "FROM R188607_UserPointBalance " +
                "WHERE fdUserNum = @fdUserNum " +
                "AND fdPointType IN (@fdTypeA, @fdTypeB)";

            int total = 0;
            using (var db = new MySqlCommandHelper(sql, CommandType.Text))
            {
                db.AddParamInt("@fdUserNum", userNum);
                db.AddParamInt("@fdTypeA", ClientMyPointTypeA);
                db.AddParamInt("@fdTypeB", ClientMyPointTypeB);
                db.Execute();

                while (db.HasResult())
                {
                    total = unchecked(total + db.GetInt("fdCurrentPoint"));
                }
            }

            return total;
        }
    }
}

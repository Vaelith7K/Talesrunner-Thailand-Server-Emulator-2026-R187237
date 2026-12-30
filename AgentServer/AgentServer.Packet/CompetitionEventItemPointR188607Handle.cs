using System;
using System.Data;
using AgentServer.Holders;
using AgentServer.Network.Connections;
using AgentServer.Packet.Send;
using MySql.Data.MySqlClient;
using Serilog;

namespace AgentServer.Packet
{
    /// <summary>
    /// R188607 raw Competition Event ItemPoint adapter.
    /// Only raw 1150 is implemented here. The unrelated raw 1739 and raw 1224
    /// requests remain capture-only; ACC_TEAMPOINT is not an Atelier team model.
    /// </summary>
    public static class CompetitionEventItemPointR188607Handle
    {
        public const ushort PointAddUseItemRequest = 1150;
        public const ushort ContributeItemListRequest = 1739;
        public const ushort AccTeamPointRequest = 1224;

        private const int AtelierEventType = 34;
        private const int AtelierItemPointPartyType = 148;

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

            if (rawOpcode != PointAddUseItemRequest)
            {
                Log.Warning(
                    "R188607 CompetitionEvent request remains capture-only connectionId={ConnectionId} session={Session} userNum={UserNum} rawWire={RawWire} requestName={RequestName} packetBytes={PacketBytes} ackSent=false persistenceChanged=false",
                    client.ConnectionId, client.session, client.CurrentAccount.UserNum,
                    rawOpcode, RequestName(rawOpcode), decryptedPacket.Length);
                return true;
            }

            // The decrypted outer frame is [opcode:UInt16][body][sequence:Byte].
            int packetBytes = decryptedPacket.Length;
            int bodyBytes = packetBytes - 3;
            int sequenceByte = decryptedPacket[packetBytes - 1];
            if (bodyBytes != 8)
            {
                Log.Warning(
                    "R188607 ItemPoint rejected malformed raw1150 connectionId={ConnectionId} session={Session} userNum={UserNum} bodyBytes={BodyBytes} sequenceByte={SequenceByte} ackSent=false persistenceChanged=false",
                    client.ConnectionId, client.session, client.CurrentAccount.UserNum, bodyBytes, sequenceByte);
                return true;
            }

            int itemNum = ReadInt32LE(decryptedPacket, 2);
            int requestCount = ReadInt32LE(decryptedPacket, 6);
            if (requestCount != 1 || !TryGetItemPoint(itemNum, out int point))
            {
                Log.Warning(
                    "R188607 ItemPoint rejected unsupported raw1150 values connectionId={ConnectionId} session={Session} userNum={UserNum} itemNum={ItemNum} requestCount={RequestCount} ackSent=false persistenceChanged=false",
                    client.ConnectionId, client.session, client.CurrentAccount.UserNum, itemNum, requestCount);
                return true;
            }

            if (!ServerSettingHolder.ServerSettings.competitionEventOn
                || ServerSettingHolder.ServerSettings.useCompetitionEvent != AtelierEventType)
            {
                Log.Warning(
                    "R188607 ItemPoint blocked by cached event settings connectionId={ConnectionId} session={Session} userNum={UserNum} competitionEventOn={CompetitionEventOn} useCompetitionEvent={EventType} ackSent=false persistenceChanged=false",
                    client.ConnectionId, client.session, client.CurrentAccount.UserNum,
                    ServerSettingHolder.ServerSettings.competitionEventOn,
                    ServerSettingHolder.ServerSettings.useCompetitionEvent);
                return true;
            }

            if (!TryAwardPersonalPoint(client, itemNum, point, out string failureReason))
            {
                Log.Warning(
                    "R188607 ItemPoint transaction not committed connectionId={ConnectionId} session={Session} userNum={UserNum} itemNum={ItemNum} point={Point} reason={Reason} ackSent=false persistenceChanged=false",
                    client.ConnectionId, client.session, client.CurrentAccount.UserNum,
                    itemNum, point, failureReason);
                return true;
            }

            // Status 4 updates the Client's active useCompetitionEvent point pair.
            // The third DWORD drives its one-item inventory refresh. Send only after COMMIT.
            bool ackQueued = client.SendAsyncRaw(
                new CompetitionEventItemPointR188607Ack(point, point, itemNum, 4));
            Log.Information(
                "R188607 ItemPoint transaction committed connectionId={ConnectionId} session={Session} userNum={UserNum} itemNum={ItemNum} point={Point} ackQueued={AckQueued} rawAck=1303 status=4",
                client.ConnectionId, client.session, client.CurrentAccount.UserNum,
                itemNum, point, ackQueued);
            return true;
        }

        private static bool TryAwardPersonalPoint(
            ClientConnection client, int itemNum, int point, out string failureReason)
        {
            failureReason = "unknown";
            int userNum = client.CurrentAccount.UserNum;

            try
            {
                using (MySqlConnection connection = new MySqlConnection(Conf.Connstr))
                {
                    connection.Open();
                    using (MySqlTransaction transaction = connection.BeginTransaction(IsolationLevel.ReadCommitted))
                    {
                        try
                        {
                            // Lock and verify the same active settings the stored procedure reads.
                            string competitionEventOn = ReadSettingForUpdate(
                                connection, transaction, "competitionEventOn");
                            string eventTypeText = ReadSettingForUpdate(
                                connection, transaction, "useCompetitionEvent");
                            if (!string.Equals(competitionEventOn, "true", StringComparison.OrdinalIgnoreCase)
                                || !int.TryParse(eventTypeText, out int eventType)
                                || eventType != AtelierEventType)
                            {
                                failureReason = "database-event-settings-not-active-for-event34";
                                transaction.Rollback();
                                return false;
                            }

                            // The resource-backed item list is a single personal PartyType 148 bucket.
                            // Validate descriptor metadata before touching inventory.
                            if (!ValidateItemDescriptor(connection, transaction, itemNum))
                            {
                                failureReason = "item-descriptor-does-not-match-atelier-itempoint-contract";
                                transaction.Rollback();
                                return false;
                            }

                            // This join must resolve exactly one active EventType-34 membership,
                            // and it must be the sole ItemPoint bucket. No guessed 149/team rows.
                            long pointBefore;
                            long accPointBefore;
                            int membershipCount = 0;
                            int resolvedPartyType = 0;
                            using (MySqlCommand membershipCommand = new MySqlCommand(
                                @"SELECT p.fdPartyType, p.fdPoint, p.fdAccPoint
                                  FROM UserCompetitionEventPartyInfo p
                                  INNER JOIN EssenCompetitionEventInfo e
                                      ON e.fdPartyType = p.fdPartyType
                                  WHERE p.fdUserNum = @userNum AND e.fdEventType = @eventType
                                  ORDER BY p.fdPartyType
                                  FOR UPDATE", connection, transaction))
                            {
                                membershipCommand.Parameters.AddWithValue("@userNum", userNum);
                                membershipCommand.Parameters.AddWithValue("@eventType", AtelierEventType);
                                using (MySqlDataReader reader = membershipCommand.ExecuteReader())
                                {
                                    pointBefore = 0;
                                    accPointBefore = 0;
                                    while (reader.Read())
                                    {
                                        membershipCount++;
                                        resolvedPartyType = Convert.ToInt32(reader["fdPartyType"]);
                                        pointBefore = Convert.ToInt64(reader["fdPoint"]);
                                        accPointBefore = Convert.ToInt64(reader["fdAccPoint"]);
                                    }
                                }
                            }

                            if (membershipCount != 1 || resolvedPartyType != AtelierItemPointPartyType)
                            {
                                failureReason = membershipCount == 0
                                    ? "event34-personal-membership-not-configured"
                                    : "event34-membership-is-not-one-partytype148-row";
                                transaction.Rollback();
                                return false;
                            }

                            if (pointBefore > long.MaxValue - point || accPointBefore > long.MaxValue - point)
                            {
                                failureReason = "personal-point-counter-overflow";
                                transaction.Rollback();
                                return false;
                            }

                            // Match the legacy delete helper's ordinary inventory branch,
                            // but keep all writes under this caller-owned transaction.
                            int itemCount;
                            using (MySqlCommand inventoryLock = new MySqlCommand(
                                @"SELECT fdCount FROM tblAvatarUser
                                  WHERE fdUserNum = @userNum AND fdItemDescNum = @itemNum
                                  FOR UPDATE", connection, transaction))
                            {
                                inventoryLock.Parameters.AddWithValue("@userNum", userNum);
                                inventoryLock.Parameters.AddWithValue("@itemNum", itemNum);
                                object countValue = inventoryLock.ExecuteScalar();
                                if (countValue == null || countValue == DBNull.Value)
                                {
                                    failureReason = "item-not-owned";
                                    transaction.Rollback();
                                    return false;
                                }
                                itemCount = Convert.ToInt32(countValue);
                            }

                            if (itemCount < 1)
                            {
                                failureReason = "item-count-insufficient";
                                transaction.Rollback();
                                return false;
                            }

                            using (MySqlCommand debit = new MySqlCommand(
                                @"UPDATE tblAvatarUser
                                  SET fdCount = fdCount - 1
                                  WHERE fdUserNum = @userNum
                                    AND fdItemDescNum = @itemNum
                                    AND fdCount >= 1", connection, transaction))
                            {
                                debit.Parameters.AddWithValue("@userNum", userNum);
                                debit.Parameters.AddWithValue("@itemNum", itemNum);
                                if (debit.ExecuteNonQuery() != 1)
                                {
                                    failureReason = "inventory-debit-rowcount-mismatch";
                                    transaction.Rollback();
                                    return false;
                                }
                            }

                            bool inventoryRowRemoved;
                            using (MySqlCommand removeEmptyStack = new MySqlCommand(
                                @"DELETE FROM tblAvatarUser
                                  WHERE fdUserNum = @userNum
                                    AND fdItemDescNum = @itemNum
                                    AND fdCount <= 0", connection, transaction))
                            {
                                removeEmptyStack.Parameters.AddWithValue("@userNum", userNum);
                                removeEmptyStack.Parameters.AddWithValue("@itemNum", itemNum);
                                inventoryRowRemoved = removeEmptyStack.ExecuteNonQuery() > 0;
                            }

                            if (inventoryRowRemoved)
                            {
                                using (MySqlCommand removeItemAttributes = new MySqlCommand(
                                    @"DELETE FROM tblAvatarUserAttr
                                      WHERE fdUserNum = @userNum AND fdItemDescNum = @itemNum",
                                    connection, transaction))
                                {
                                    removeItemAttributes.Parameters.AddWithValue("@userNum", userNum);
                                    removeItemAttributes.Parameters.AddWithValue("@itemNum", itemNum);
                                    removeItemAttributes.ExecuteNonQuery();
                                }
                            }

                            // Preserve every Collection side effect of usp_deleteUserItem.
                            // The live read-only diagnostic found no matching descriptor/elements
                            // for these four Atelier Potion IDs, so the normal delta is zero.
                            int collectionPoint = ReadCollectionPointOrZero(
                                connection, transaction, itemNum);
                            using (MySqlCommand updateCollectionPoints = new MySqlCommand(
                                @"UPDATE UserItemCollection
                                  SET fdPoint = fdPoint - @collectionPoint
                                  WHERE fdUserNum = @userNum", connection, transaction))
                            {
                                updateCollectionPoints.Parameters.AddWithValue("@collectionPoint", collectionPoint);
                                updateCollectionPoints.Parameters.AddWithValue("@userNum", userNum);
                                updateCollectionPoints.ExecuteNonQuery();
                            }

                            int removedCollectionElements;
                            using (MySqlCommand removeCollectionElement = new MySqlCommand(
                                @"DELETE FROM UserItemCollectionElements
                                  WHERE fdUserNum = @userNum AND fdItemNum = @itemNum",
                                connection, transaction))
                            {
                                removeCollectionElement.Parameters.AddWithValue("@userNum", userNum);
                                removeCollectionElement.Parameters.AddWithValue("@itemNum", itemNum);
                                removedCollectionElements = removeCollectionElement.ExecuteNonQuery();
                            }

                            if (removedCollectionElements > 0)
                            {
                                using (MySqlCommand decrementReleasedCount = new MySqlCommand(
                                    @"UPDATE UserItemCollection
                                      SET fdReleasedItemCount = fdReleasedItemCount - 1
                                      WHERE fdUserNum = @userNum", connection, transaction))
                                {
                                    decrementReleasedCount.Parameters.AddWithValue("@userNum", userNum);
                                    decrementReleasedCount.ExecuteNonQuery();
                                }
                            }

                            // The supplied live AddPoint procedure is transaction-neutral for EventType 34.
                            // Its silent no-op path is guarded by the membership lock above and checked below.
                            using (MySqlCommand addPoint = new MySqlCommand(
                                "usp_competitionEvent_addPoint", connection, transaction))
                            {
                                addPoint.CommandType = CommandType.StoredProcedure;
                                addPoint.Parameters.AddWithValue("userNum", userNum);
                                addPoint.Parameters.AddWithValue("point", (long)point);
                                addPoint.ExecuteNonQuery();
                            }

                            long pointAfter;
                            long accPointAfter;
                            using (MySqlCommand scoreCheck = new MySqlCommand(
                                @"SELECT fdPoint, fdAccPoint
                                  FROM UserCompetitionEventPartyInfo
                                  WHERE fdUserNum = @userNum AND fdPartyType = @partyType
                                  FOR UPDATE", connection, transaction))
                            {
                                scoreCheck.Parameters.AddWithValue("@userNum", userNum);
                                scoreCheck.Parameters.AddWithValue("@partyType", AtelierItemPointPartyType);
                                using (MySqlDataReader reader = scoreCheck.ExecuteReader())
                                {
                                    if (!reader.Read())
                                    {
                                        failureReason = "personal-membership-disappeared-before-score-verification";
                                        transaction.Rollback();
                                        return false;
                                    }
                                    pointAfter = Convert.ToInt64(reader["fdPoint"]);
                                    accPointAfter = Convert.ToInt64(reader["fdAccPoint"]);
                                }
                            }

                            if (pointAfter != pointBefore + point || accPointAfter != accPointBefore + point)
                            {
                                failureReason = "personal-point-delta-verification-failed";
                                transaction.Rollback();
                                return false;
                            }

                            transaction.Commit();
                            failureReason = null;
                            return true;
                        }
                        catch
                        {
                            try { transaction.Rollback(); } catch { }
                            throw;
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                failureReason = "transaction-exception:" + ex.GetType().Name;
                Log.Error(ex,
                    "R188607 ItemPoint transaction failed connectionId={ConnectionId} session={Session} userNum={UserNum} itemNum={ItemNum} point={Point}",
                    client.ConnectionId, client.session, userNum, itemNum, point);
                return false;
            }
        }

        private static string ReadSettingForUpdate(
            MySqlConnection connection, MySqlTransaction transaction, string key)
        {
            using (MySqlCommand command = new MySqlCommand(
                "SELECT fdValue FROM tblServerSettingInfo WHERE fdKey = @key LIMIT 1 FOR UPDATE",
                connection, transaction))
            {
                command.Parameters.AddWithValue("@key", key);
                object value = command.ExecuteScalar();
                return value == null || value == DBNull.Value ? null : Convert.ToString(value);
            }
        }

        private static bool ValidateItemDescriptor(
            MySqlConnection connection, MySqlTransaction transaction, int itemNum)
        {
            int expectedItemKind;
            switch (itemNum)
            {
                case 132388: expectedItemKind = 69; break;
                case 132394: expectedItemKind = 70; break;
                case 132400: expectedItemKind = 71; break;
                case 132406: expectedItemKind = 72; break;
                default: return false;
            }

            using (MySqlCommand command = new MySqlCommand(
                @"SELECT fdCharacter, fdPosition, fdItemKind, fdCanStack, fdNotDeleteWhenExpired
                  FROM tblAvatarItemDesc
                  WHERE fdItemNum = @itemNum
                  LIMIT 1
                  FOR UPDATE", connection, transaction))
            {
                command.Parameters.AddWithValue("@itemNum", itemNum);
                using (MySqlDataReader reader = command.ExecuteReader())
                {
                    return reader.Read()
                        && Convert.ToInt32(reader["fdCharacter"]) == 0
                        && Convert.ToInt32(reader["fdPosition"]) == 178
                        && Convert.ToInt32(reader["fdItemKind"]) == expectedItemKind
                        && Convert.ToInt32(reader["fdCanStack"]) == 1
                        && Convert.ToInt32(reader["fdNotDeleteWhenExpired"]) == 0;
                }
            }
        }

        private static int ReadCollectionPointOrZero(
            MySqlConnection connection, MySqlTransaction transaction, int itemNum)
        {
            using (MySqlCommand command = new MySqlCommand(
                "SELECT fdPoint FROM EssenItemCollectionDesc WHERE fdItemNum = @itemNum LIMIT 1",
                connection, transaction))
            {
                command.Parameters.AddWithValue("@itemNum", itemNum);
                object value = command.ExecuteScalar();
                return value == null || value == DBNull.Value ? 0 : Convert.ToInt32(value);
            }
        }

        private static bool TryGetItemPoint(int itemNum, out int point)
        {
            switch (itemNum)
            {
                case 132388: point = 100; return true;
                case 132394: point = 1000; return true;
                case 132400: point = 10000; return true;
                case 132406: point = 50000; return true;
                default: point = 0; return false;
            }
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

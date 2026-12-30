-- G01: compare Server Event Channel RoomKind/MapInfo data around Atelier
-- Client profile: R188607
-- All statements are SELECT-only. No DML/DDL/CALL.
--
-- Purpose:
--   Compare the historical Event Channel RoomKinds around Atelier (Client
--   resource rows include Spring2025=369-374, Summer2025=381-386,
--   Conan2025=388-390, Atelier=392-400/402) against the live Server DB.
--   Query a broad enough RoomKind range to reveal neighboring historical rows.
--
-- IMPORTANT:
--   Client fdRoomMode and MapOption fdNum are not Server GameMode/RoomKindID.
--   Historical rows are controls for pattern comparison only; do not copy values
--   into Atelier without an exact Client/Server contract.

-- Result 1: actual Server RoomKindInfo source rows.
SELECT fdRoomKind, fdRoomKindName, fdRoomKindID, fdGameMode, fdChannel, fdPlayMode
FROM essenroomkindid
WHERE fdRoomKindID BETWEEN 285 AND 402
ORDER BY fdRoomKindID;

-- Result 2: actual enabled/disabled PlayerCount source rows.
SELECT fdRoomKindID, fdMin, fdMax, fdUse
FROM EssenCompetitionEvent_PlayerCount
WHERE fdRoomKindID BETWEEN 285 AND 402
ORDER BY fdRoomKindID;

-- Result 3: actual RoomKind-to-Map crosswalk loaded by RoomServer.
SELECT fdRoomKindID, fdMapNum
FROM EssenMapNumByRoomKind
WHERE fdRoomKindID BETWEEN 285 AND 402
ORDER BY fdRoomKindID, fdMapNum;

-- Result 4: actual MapInfo source rows for Client event maps (historical controls + Atelier).
SELECT *
FROM tblMapInfo
WHERE fdMapNum IN (
  5308,5309,80201,80202,5310,5311,
  98029,98030,98031,5266,80001,98032,
  5313,5245,5246,98027,98028,5247,5248,5249,8801,5250,
  5314,5315,80301,80302,5316,5317,5318,
  5207,5208,5203,5204,5210,5211,5212,5214,5213,5215,5216,
  5221,5222,5223,98022,5224,5225,98023,5236,98024,
  4128,5184,5188,5189,5190,5187,5185,5186,5181,5182,5183,98008,
  5001,5191,5192,5193,5194
)
ORDER BY fdMapNum;

-- Result 5: MapOption rows for the same event maps.
-- fdNum remains a MapOption key, not a Server RoomKind ID.
SELECT fdNum, fdMapNum, fdGameMode, fdSteppingMode, fdItemMode,
       fdMinUserCount, fdMaxUserCount
FROM EssenCompetitionEvent_MapOption
WHERE fdMapNum IN (
  5308,5309,80201,80202,5310,5311,
  98029,98030,98031,5266,80001,98032,
  5313,5245,5246,98027,98028,5247,5248,5249,8801,5250,
  5314,5315,80301,80302,5316,5317,5318,
  5207,5208,5203,5204,5210,5211,5212,5214,5213,5215,5216,
  5221,5222,5223,98022,5224,5225,98023,5236,98024,
  4128,5184,5188,5189,5190,5187,5185,5186,5181,5182,5183,98008,
  5001,5191,5192,5193,5194
)
ORDER BY fdMapNum, fdNum;

-- Result 6: per-RoomKind attribute settings (separate from RoomKindInfo).
SELECT fdRoomKindID, fdAttrKey, fdAttrValue
FROM EssenRoomKindAttr
WHERE fdRoomKindID BETWEEN 285 AND 402
ORDER BY fdRoomKindID, fdAttrKey;

-- Result 7: other historical RoomKind-to-Map relation candidates.
SELECT *
FROM EssenMapEvent
WHERE fdRoomkindID BETWEEN 285 AND 402
ORDER BY fdRoomkindID, fdMapNum;

-- Result 8: RoomKind/Map board relation rows.
SELECT *
FROM EssenMapBoardInfo
WHERE fdRoomKindID BETWEEN 285 AND 402
ORDER BY fdRoomKindID, fdMapNum;

-- Result 9: actual Server-consumed Assault AttackPoint limits.
SELECT fdRoomKindID, fdAttackLimit
FROM EssenAssaultModeLimitInfo
WHERE fdRoomKindID BETWEEN 285 AND 402
ORDER BY fdRoomKindID;

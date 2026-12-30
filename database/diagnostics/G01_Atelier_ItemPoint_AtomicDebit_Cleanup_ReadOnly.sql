-- G01 Atelier ItemPoint atomic-debit cleanup cross-check (READ ONLY)
-- Target: MariaDB 10.4 / active tr_game_db. Run while connected to the target schema.
-- No procedure is created, altered, called, or executed by this script.
--
-- Why this follow-up exists:
-- usp_deleteUserItem does more than decrement tblAvatarUser.fdCount:
-- it also consults EssenItemCollectionDesc and removes any matching
-- UserItemCollectionElements row, adjusting UserItemCollection totals.
-- The four ItemPoint descriptors are fdCharacter=0/fdPosition=178, so the
-- ordinary tblAvatarUser inventory branch applies. Before replacing the legacy
-- helper with direct DML inside an atomic score+debit transaction, confirm
-- whether any of its collection side effects are relevant for these ItemNums.

SELECT
    fdItemNum,
    fdType,
    fdCharacter,
    fdPosition,
    fdItemKind,
    fdCanStack,
    fdNotDeleteWhenExpired
FROM tblAvatarItemDesc
WHERE fdItemNum IN (132388, 132394, 132400, 132406)
ORDER BY fdItemNum;

-- A matching EssenItemCollectionDesc row determines the legacy collection-point
-- delta used by usp_deleteUserItem. No result means that routine's local default
-- delCollectionPoint remains zero for that ItemNum.
SELECT fdItemNum, fdPoint
FROM EssenItemCollectionDesc
WHERE fdItemNum IN (132388, 132394, 132400, 132406)
ORDER BY fdItemNum;

-- A matching UserItemCollectionElements row would be deleted by
-- usp_deleteUserItem even if the descriptor has a zero collection-point delta.
SELECT fdUserNum, fdItemNum
FROM UserItemCollectionElements
WHERE fdItemNum IN (132388, 132394, 132400, 132406)
ORDER BY fdItemNum, fdUserNum;

-- Recheck ownership/count/expiry after granting one test Potion through the
-- normal item-grant path (do not INSERT inventory rows manually).
-- Add AND fdUserNum = <test-user-number> to both branches if you prefer.
SELECT
    'tblAvatarUser' AS InventoryTable,
    fdUserNum,
    fdItemDescNum,
    fdCount,
    fdExpireDateTime
FROM tblAvatarUser
WHERE fdItemDescNum IN (132388, 132394, 132400, 132406)
UNION ALL
SELECT
    'tblAvatarUserCharacter' AS InventoryTable,
    fdUserNum,
    fdItemDescNum,
    fdCount,
    fdExpireDateTime
FROM tblAvatarUserCharacter
WHERE fdItemDescNum IN (132388, 132394, 132400, 132406)
ORDER BY fdUserNum, fdItemDescNum, InventoryTable;


-- Confirm the Collection and score tables are transaction-capable before
-- deciding whether direct DML can preserve usp_deleteUserItem's side effects.
SELECT TABLE_NAME, ENGINE
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
      'EssenItemCollectionDesc',
      'UserItemCollection',
      'UserItemCollectionElements',
      'UserCompetitionEventPartyInfo',
      'EssenCompetitionEventInfo'
  )
ORDER BY TABLE_NAME;

-- Capture the exact columns and indexes needed for safe row locking.
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND (
       (TABLE_NAME = 'UserCompetitionEventPartyInfo'
        AND COLUMN_NAME IN ('fdUserNum','fdPartyType','fdSubPartyType','fdPoint','fdAccPoint'))
       OR (TABLE_NAME = 'EssenCompetitionEventInfo'
        AND COLUMN_NAME IN ('fdEventType','fdPartyType'))
       OR (TABLE_NAME = 'UserItemCollection'
        AND COLUMN_NAME IN ('fdUserNum','fdPoint','fdReleasedItemCount'))
       OR (TABLE_NAME = 'UserItemCollectionElements'
        AND COLUMN_NAME IN ('fdUserNum','fdItemNum'))
       OR (TABLE_NAME = 'EssenItemCollectionDesc'
        AND COLUMN_NAME IN ('fdItemNum','fdPoint'))
  )
ORDER BY TABLE_NAME, ORDINAL_POSITION;

SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('tblAvatarUser','UserCompetitionEventPartyInfo','UserItemCollectionElements')
ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX;

-- The raw1150 transaction must verify the active event gate and an event-scoped
-- PartyType-148 membership row; report current settings/definitions without
-- assuming that legacy EventType 34 rows have already been seeded.
SELECT fdKey, fdValue
FROM tblServerSettingInfo
WHERE fdKey IN ('useCompetitionEvent','competitionEventOn')
ORDER BY fdKey;

SELECT fdEventType, fdPartyType, fdRewardGroupID, fdMemberCountLimitExp, fdGroup
FROM EssenCompetitionEventInfo
WHERE fdEventType = 34 AND fdPartyType IN (148,149)
ORDER BY fdPartyType;

SELECT
    p.fdUserNum,
    p.fdPartyType,
    IFNULL(p.fdSubPartyType,0) AS fdSubPartyType,
    p.fdPoint,
    p.fdAccPoint,
    e.fdEventType
FROM UserCompetitionEventPartyInfo p
INNER JOIN EssenCompetitionEventInfo e ON e.fdPartyType = p.fdPartyType
WHERE e.fdEventType = 34 AND p.fdPartyType IN (148,149)
ORDER BY p.fdUserNum, p.fdPartyType;


-- Confirm the exact parameter contracts before preparing a separate,
-- reversible test-item grant. This is metadata-only; it does not call anything.
SELECT
    SPECIFIC_NAME,
    ORDINAL_POSITION,
    PARAMETER_MODE,
    PARAMETER_NAME,
    DATA_TYPE,
    DTD_IDENTIFIER
FROM information_schema.PARAMETERS
WHERE SPECIFIC_SCHEMA = DATABASE()
  AND SPECIFIC_NAME IN (
      'usp_giveItemByUserNum',
      'usp_giveItemByDescNum',
      'usp_deleteUserItem',
      'usp_competitionEvent_addPoint'
  )
ORDER BY SPECIFIC_NAME, ORDINAL_POSITION;

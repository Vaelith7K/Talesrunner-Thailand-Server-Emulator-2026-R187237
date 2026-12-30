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

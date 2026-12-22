-- Task 14.8-R187237 MyRoom Status Confirm consistency fix
-- Replaces only usp_UserCharacterStatConfirm.
--
-- Purpose:
--   * Validate ownership, character compatibility, and the selected Stat row
--     BEFORE changing tblAvatarUserCharacter.fdStatReset.
--   * Require at least one row in EssenCharacterStatAttr so the C# Status
--     handler can build a non-empty Stat attribute result.
--   * Keep the existing result-set contract and base-attribute UNION.
--   * Treat confirming the already-selected stat as valid (ROW_COUNT() may be 0).
--   * Roll back the DB update if any SQL exception occurs.
--
-- This migration is NOT executed by the repository patch. Back up the database
-- and apply manually to the intended schema. The C# caller must continue to
-- require a non-empty result before updating in-memory attributes / ACKing.
--
-- Compatibility note:
--   Confirm receives only pUserNum, pcharacter, statNum. The client-side
--   optional Stat Node tail is not persisted by this procedure and is not
--   guessed or added to this SQL contract.

SET @myroom_saved_sql_mode = @@sql_mode;
SET sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_AUTO_CREATE_USER,NO_ENGINE_SUBSTITUTION';

DROP PROCEDURE IF EXISTS usp_UserCharacterStatConfirm;

DELIMITER //

CREATE DEFINER=`root`@`localhost`
PROCEDURE usp_UserCharacterStatConfirm(
  IN pUserNum INT,
  IN pcharacter INT,
  IN statNum INT
)
MODIFIES SQL DATA
BEGIN
  DECLARE vItemDescNum INT DEFAULT NULL;
  DECLARE vOwnedItemDescNum INT DEFAULT NULL;
  DECLARE vStatCharacter INT DEFAULT NULL;
  DECLARE vStatKind INT DEFAULT NULL;
  DECLARE vCurrentStatReset INT DEFAULT -1;
  DECLARE vExcludedStat INT DEFAULT NULL;
  DECLARE vStatAttrCount INT DEFAULT 0;
  DECLARE vTransactionStarted TINYINT DEFAULT 0;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    IF vTransactionStarted = 1 THEN
      ROLLBACK;
      SET vTransactionStarted = 0;
    END IF;
    RESIGNAL;
  END;

  IF pUserNum IS NULL OR pcharacter IS NULL OR statNum IS NULL OR statNum < 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'invalid character stat confirm';
  END IF;

  START TRANSACTION;
  SET vTransactionStarted = 1;

  SELECT fdItemNum INTO vItemDescNum
  FROM EssenAvatarItemCPKRef
  WHERE fdChar = pcharacter AND fdPos = 0 AND fdKind = 0
  LIMIT 1;

  IF vItemDescNum IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'no character template';
  END IF;

  SELECT fdItemDescNum, IFNULL(fdStatReset, -1)
    INTO vOwnedItemDescNum, vCurrentStatReset
  FROM tblAvatarUserCharacter
  WHERE fdUserNum = pUserNum AND fdItemDescNum = vItemDescNum
  LIMIT 1
  FOR UPDATE;

  IF vOwnedItemDescNum IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'no have character';
  END IF;

  SELECT fdCharacter, fdKind INTO vStatCharacter, vStatKind
  FROM EssenCharacterStat
  WHERE fdStatNum = statNum
  LIMIT 1;

  IF vStatKind IS NULL OR vStatKind NOT IN (0, 1) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'invalid character stat kind';
  END IF;

  -- Match the candidate rules used by usp_UserCharacterStatReset:
  -- statType=0 selects any fdKind=0 row (no character predicate there);
  -- statType=1 selects fdKind=1, the requested character or shared rows,
  -- and stat numbers below 181, excluding the currently/initially reserved Stat.
  IF vStatKind = 1 THEN
    IF (vStatCharacter <> pcharacter AND vStatCharacter <> 0) OR statNum >= 181 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'invalid character stat';
    END IF;

    IF vCurrentStatReset < 1 THEN
      SELECT fdStatNum INTO vExcludedStat
      FROM EssenCharacterStat
      WHERE fdExceptItemNums LIKE CONCAT('%,', vItemDescNum, ',%')
      LIMIT 1;
    ELSE
      SET vExcludedStat = vCurrentStatReset;
    END IF;

    IF vExcludedStat IS NOT NULL AND statNum = vExcludedStat THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'character stat already selected';
    END IF;
  END IF;

  SELECT COUNT(*) INTO vStatAttrCount
  FROM EssenCharacterStatAttr
  WHERE fdStatNum = statNum;

  IF vStatAttrCount < 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'character stat has no attributes';
  END IF;

  -- Do not use ROW_COUNT() as an existence check: setting the same statNum
  -- again is a valid no-op update when the owned character row exists.
  UPDATE tblAvatarUserCharacter
  SET fdStatReset = statNum
  WHERE fdUserNum = pUserNum
    AND fdItemDescNum = vOwnedItemDescNum;

  COMMIT;
  SET vTransactionStarted = 0;

  -- Preserve the original C# reader contract and original base-stat filtering.
  SELECT vOwnedItemDescNum AS itemDescNum,
         fdAttr AS AttrType,
         fdValue AS AttrValue
  FROM EssenCharacterStatAttr
  WHERE fdStatNum = statNum
  UNION
  SELECT fdItemNum AS itemDescNum,
         fdAttr AS AttrType,
         fdValue AS AttrValue
  FROM tblAvatarItemDescAttr
  WHERE fdItemNum = vOwnedItemDescNum
    AND fdAttr NOT IN (17,18,19,20);
END //

DELIMITER ;

SET sql_mode = @myroom_saved_sql_mode;

-- Read-only verification:
-- SHOW CREATE PROCEDURE usp_UserCharacterStatConfirm;
-- Confirm that the routine still has exactly 3 IN parameters.
-- Test invalid statNum and a stat with no EssenCharacterStatAttr rows:
--   both must SIGNAL and leave fdStatReset unchanged.
-- Test a valid stat for the owned character and a shared fdCharacter=0 stat:
--   both must return attributes and update fdStatReset.

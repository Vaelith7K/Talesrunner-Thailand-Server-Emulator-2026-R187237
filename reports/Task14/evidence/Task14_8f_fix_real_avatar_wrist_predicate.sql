-- Task14.8f: targeted live-schema repair for Real Avatar wrist transform predicate.
-- Source: SHOW CREATE PROCEDURE usp_myRoomSetCharacterSetting supplied on 2026-12-12.
-- Changes exactly one identifier in the transAcWrist transform upper-bound check:
--   transExpansion < 30000  ->  transAcWrist < 30000
-- All other procedure logic, parameter order, metadata, sentinel behavior, and clear behavior are preserved.
--
-- Review before applying. This script replaces the live stored procedure.
-- It does NOT modify Costume procedures or any table data.
-- The SHOW CREATE output also reported this creation SQL_MODE and character metadata.
-- Select the intended database first; its default collation must be utf8mb4_general_ci.

SET @TASK14_OLD_SQL_MODE = @@SESSION.sql_mode;
SET @TASK14_OLD_CHARACTER_SET_CLIENT = @@SESSION.character_set_client;
SET @TASK14_OLD_COLLATION_CONNECTION = @@SESSION.collation_connection;
SET @TASK14_OLD_COLLATION_DATABASE = @@SESSION.collation_database;

SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_AUTO_CREATE_USER,NO_ENGINE_SUBSTITUTION';
SET NAMES utf8mb4 COLLATE utf8mb4_general_ci;

DROP PROCEDURE IF EXISTS `usp_myRoomSetCharacterSetting`;
DELIMITER //

CREATE DEFINER=`root`@`localhost` PROCEDURE `usp_myRoomSetCharacterSetting`(
    IN `usernum` INT,
    IN `pcharacter` INT,
    IN `head` INT,
    IN `topbody` INT,
    IN `downbody` INT,
    IN `foot` INT,
    IN `acHead` INT,
    IN `acFace` INT,
    IN `acHand` INT,
    IN `acBack` INT,
    IN `acNeck` INT,
    IN `pet` INT,
    IN `expansion` INT,
    IN `acWrist` INT,
    IN `acBooster` INT,
    IN `acTail` INT,
    IN `transCharacter` INT,
    IN `transHead` INT,
    IN `transTopBody` INT,
    IN `transDownBody` INT,
    IN `transFoot` INT,
    IN `transAcHead` INT,
    IN `transAcFace` INT,
    IN `transAcHand` INT,
    IN `transAcBack` INT,
    IN `transAcNeck` INT,
    IN `transPet` INT,
    IN `transExpansion` INT,
    IN `transAcWrist` INT,
    IN `transAcBooster` INT,
    IN `transAcTail` INT
)
NO SQL
BEGIN
    UPDATE tblAvatarCharacterSetting
    SET fdHead =
        (CASE
            WHEN transHead > 20000 AND transHead < 30000 AND transHead <> 65535 THEN transHead
            WHEN head <> 65535 THEN head
            ELSE fdHead
        END),
        fdtopBody =
        (CASE
            WHEN transTopBody > 20000 AND transTopBody < 30000 AND transTopBody <> 65535 THEN transTopBody
            WHEN topbody <> 65535 THEN topbody
            ELSE fdtopBody
        END),
        fdDownBody =
        (CASE
            WHEN transDownBody > 20000 AND transDownBody < 30000 AND transDownBody <> 65535 THEN transDownBody
            WHEN downbody <> 65535 THEN downbody
            ELSE fdDownBody
        END),
        fdFoot =
        (CASE
            WHEN transFoot > 20000 AND transFoot < 30000 AND transFoot <> 65535 THEN transFoot
            WHEN foot <> 65535 THEN foot
            ELSE fdFoot
        END),
        fdACHead =
        (CASE
            WHEN transAcHead > 20000 AND transAcHead < 30000 AND transAcHead <> 65535 THEN transAcHead
            WHEN acHead <> 65535 THEN acHead
            ELSE fdACHead
        END),
        fdACFace =
        (CASE
            WHEN transAcFace > 20000 AND transAcFace < 30000 AND transAcFace <> 65535 THEN transAcFace
            WHEN acFace <> 65535 THEN acFace
            ELSE fdACFace
        END),
        fdACHand =
        (CASE
            WHEN transAcHand > 20000 AND transAcHand < 30000 AND transAcHand <> 65535 THEN transAcHand
            WHEN acHand <> 65535 THEN acHand
            ELSE fdACHand
        END),
        fdACBack =
        (CASE
            WHEN transAcBack > 20000 AND transAcBack < 30000 AND transAcBack <> 65535 THEN transAcBack
            WHEN acBack <> 65535 THEN acBack
            ELSE fdACBack
        END),
        fdACNeck =
        (CASE
            WHEN transAcNeck > 20000 AND transAcNeck < 30000 AND transAcNeck <> 65535 THEN transAcNeck
            WHEN acNeck <> 65535 THEN acNeck
            ELSE fdACNeck
        END),
        fdPet =
        (CASE
            WHEN transPet > 20000 AND transPet < 30000 AND transPet <> 65535 THEN transPet
            WHEN pet <> 65535 THEN pet
            ELSE fdPet
        END),
        fdExpansion =
        (CASE
            WHEN transExpansion > 20000 AND transExpansion < 30000 AND transExpansion <> 65535 THEN transExpansion
            WHEN expansion <> 65535 THEN expansion
            ELSE fdExpansion
        END),
        fdACWrist =
        (CASE
            WHEN transAcWrist > 20000 AND transAcWrist < 30000 AND transAcWrist <> 65535 THEN transAcWrist
            WHEN acWrist <> 65535 THEN acWrist
            ELSE fdACWrist
        END),
        fdACBooster =
        (CASE
            WHEN transAcBooster > 20000 AND transAcBooster < 30000 AND transAcBooster <> 65535 THEN transAcBooster
            WHEN acBooster <> 65535 THEN acBooster
            ELSE fdACBooster
        END),
        fdPart =
        (CASE
            WHEN transAcTail > 20000 AND transAcTail < 30000 AND transAcTail <> 65535 THEN transAcTail
            WHEN acTail <> 65535 THEN acTail
            ELSE fdPart
        END)
    WHERE fdUserNum = usernum AND fdCharacter = pcharacter;

    IF ROW_COUNT() <= 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'no avatarCharacterSetting';
    END IF;
END//

DELIMITER ;

-- Restore the caller's session settings after successful creation.
SET SESSION sql_mode = @TASK14_OLD_SQL_MODE;
SET SESSION character_set_client = @TASK14_OLD_CHARACTER_SET_CLIENT;
SET SESSION collation_connection = @TASK14_OLD_COLLATION_CONNECTION;
SET SESSION collation_database = @TASK14_OLD_COLLATION_DATABASE;

-- Verify after execution:
-- SHOW CREATE PROCEDURE usp_myRoomSetCharacterSetting;
-- Confirm fdACWrist uses:
-- WHEN transAcWrist > 20000 AND transAcWrist < 30000 AND transAcWrist <> 65535

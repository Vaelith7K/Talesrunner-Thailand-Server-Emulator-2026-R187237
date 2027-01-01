-- SUPERSEDED for the Owner's LIVE database by
-- reports/Task14/evidence/Task14_8e_Live_DB_Correction_20261211.md.
-- DO NOT APPLY THIS FILE TO THE LIVE DATABASE.
-- The Owner's live usp_myRoomSetCostumeCharacterSetting already accepts 0 as a clear
-- marker; the 14-atom <> 0 diagnosis below describes only an older starter-schema dump.
-- The confirmed live SQL typo is in usp_myRoomSetCharacterSetting (Real Avatar):
-- transAcWrist upper-bound incorrectly compares transExpansion. The exact live CREATE
-- wrapper/metadata must be captured before preparing a lossless replacement.
-- No database change was made by this repository commit.
--
-- Task 14.8-E - the reviewable replacement for usp_myRoomSetCostumeCharacterSetting.
-- NOT RUN BY THIS TASK. The database is read-only here: no connection was opened and no statement was
--   executed by any tool in this repository. Applying this file is an Owner action against a database that
--   already exists, and until it is applied the running server keeps the behaviour the retained logs show.
--
-- Why: tools/task14_8e_sp_persistence_model.js replays both save procedures against the rows the Owner's
--   booted server read back, out of the schema text as it stood BEFORE this repair and as it stands AFTER it.
--   Its 8E-SPMODEL lines carry the counts. What separates the two procedures is one atom, `AND <bare> <> 0`,
--   in 14 costume part rules and 0 avatar part rules - the table above (## how far the atom reaches) is that
--   count measured out of this file, not asserted here. The read path is IFNULL(<column>,0)
--   (AgentServer/AgentServer.Packet/ItemHandle.cs:281-298) and usp_checkMyCostumeSetting already writes 0 into
--   these same columns to clear them, so a 0 in a costume column already means "nothing worn" in the schema;
--   a save procedure that refuses to store 0 cannot record the unequip the client asked for.
--
-- What this file is: the procedure text exactly as it stands in database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql right now, which is
--   the shipped starter schema with that one atom removed from those 14 rules and nothing else changed.
--   No table, column, index, parameter or statement was added, removed or reordered.
--
-- Safe investigation plan, in order, none of it run by this task:
--   1. read-only, before:  SHOW CREATE PROCEDURE tr_game_db.usp_myRoomSetCostumeCharacterSetting;
--      confirm the 14 `<> 0` atoms are still there and keep that output as the baseline.
--   2. read-only, before:  for the Owner test account, SELECT fdTopBody and the other 13 part columns from
--      UserCostumeCharacterSetting for the character being tested, and record which slot holds an item the
--      player already tried to take off. That row is the stuck item.
--   3. apply on a scratch copy of the database first, never on the only instance.
--   4. re-run SHOW CREATE PROCEDURE and diff it against step 1: the only lines that may differ are the 14.
--   5. boot AgentServer from the rebuilt binaries and have the Client unequip one costume item, then reload.
--      Expected: the slot reads empty after the reload. That is the Level 6 observation only the Owner can make.
--   6. read-only, after:  SELECT the same columns and confirm the cleared slot now holds 0.
--

DROP PROCEDURE IF EXISTS `usp_myRoomSetCostumeCharacterSetting`;
DELIMITER ;;
CREATE PROCEDURE `usp_myRoomSetCostumeCharacterSetting`(IN usernum INT, IN pcharacter INT,
  IN head INT, IN topbody INT, IN downbody INT, IN foot INT,
  IN acHead INT, IN acFace INT, IN acHand INT, IN acBack INT, IN acNeck INT,
  IN pet INT, IN expansion INT, IN acWrist INT, IN acBooster INT, IN acTail INT,
  IN transCharacter INT, IN transHead INT, IN transTopBody INT, IN transDownBody INT, IN transFoot INT,
  IN transAcHead INT, IN transAcFace INT, IN transAcHand INT, IN transAcBack INT, IN transAcNeck INT,
  IN transPet INT, IN transExpansion INT, IN transAcWrist INT, IN transAcBooster INT, IN transAcTail INT)
    NO SQL
BEGIN
  DECLARE costumeHead INT DEFAULT NULL;
  DECLARE costumeTopBody INT DEFAULT NULL;
  DECLARE costumeDownBody INT DEFAULT NULL;
  DECLARE costumeFoot INT DEFAULT NULL;
  DECLARE costumeAcHead INT DEFAULT NULL;
  DECLARE costumeAcFace INT DEFAULT NULL;
  DECLARE costumeAcHand INT DEFAULT NULL;
  DECLARE costumeAcBack INT DEFAULT NULL;
  DECLARE costumeAcNeck INT DEFAULT NULL;
  DECLARE costumePet INT DEFAULT NULL;
  DECLARE costumeExpansion INT DEFAULT NULL;
  DECLARE costumeAcWrist INT DEFAULT NULL;
  DECLARE costumeAcBooster INT DEFAULT NULL;
  DECLARE costumeAcTail INT DEFAULT NULL;

  
  IF transHead > 20000 AND transHead < 30000 AND transHead <> 65535 THEN SET costumeHead = transHead;
  ELSEIF head <> 65535 THEN SET costumeHead = head; END IF;

  IF transTopBody > 20000 AND transTopBody < 30000 AND transTopBody <> 65535 THEN SET costumeTopBody = transTopBody;
  ELSEIF topbody <> 65535 THEN SET costumeTopBody = topbody; END IF;

  IF transDownBody > 20000 AND transDownBody < 30000 AND transDownBody <> 65535 THEN SET costumeDownBody = transDownBody;
  ELSEIF downbody <> 65535 THEN SET costumeDownBody = downbody; END IF;

  IF transFoot > 20000 AND transFoot < 30000 AND transFoot <> 65535 THEN SET costumeFoot = transFoot;
  ELSEIF foot <> 65535 THEN SET costumeFoot = foot; END IF;

  IF transAcHead > 20000 AND transAcHead < 30000 AND transAcHead <> 65535 THEN SET costumeAcHead = transAcHead;
  ELSEIF acHead <> 65535 THEN SET costumeAcHead = acHead; END IF;

  IF transAcFace > 20000 AND transAcFace < 30000 AND transAcFace <> 65535 THEN SET costumeAcFace = transAcFace;
  ELSEIF acFace <> 65535 THEN SET costumeAcFace = acFace; END IF;

  IF transAcHand > 20000 AND transAcHand < 30000 AND transAcHand <> 65535 THEN SET costumeAcHand = transAcHand;
  ELSEIF acHand <> 65535 THEN SET costumeAcHand = acHand; END IF;

  IF transAcBack > 20000 AND transAcBack < 30000 AND transAcBack <> 65535 THEN SET costumeAcBack = transAcBack;
  ELSEIF acBack <> 65535 THEN SET costumeAcBack = acBack; END IF;

  IF transAcNeck > 20000 AND transAcNeck < 30000 AND transAcNeck <> 65535 THEN SET costumeAcNeck = transAcNeck;
  ELSEIF acNeck <> 65535 THEN SET costumeAcNeck = acNeck; END IF;

  IF transPet > 20000 AND transPet < 30000 AND transPet <> 65535 THEN SET costumePet = transPet;
  ELSEIF pet <> 65535 THEN SET costumePet = pet; END IF;

  IF transExpansion > 20000 AND transExpansion < 30000 AND transExpansion <> 65535 THEN SET costumeExpansion = transExpansion;
  ELSEIF expansion <> 65535 THEN SET costumeExpansion = expansion; END IF;

  IF transAcWrist > 20000 AND transAcWrist < 30000 AND transAcWrist <> 65535 THEN SET costumeAcWrist = transAcWrist;
  ELSEIF acWrist <> 65535 THEN SET costumeAcWrist = acWrist; END IF;

  IF transAcBooster > 20000 AND transAcBooster < 30000 AND transAcBooster <> 65535 THEN SET costumeAcBooster = transAcBooster;
  ELSEIF acBooster <> 65535 THEN SET costumeAcBooster = acBooster; END IF;

  IF transAcTail > 20000 AND transAcTail < 30000 AND transAcTail <> 65535 THEN SET costumeAcTail = transAcTail;
  ELSEIF acTail <> 65535 THEN SET costumeAcTail = acTail; END IF;

  UPDATE UserCostumeCharacterSetting
  SET fdCharacter = transCharacter,
      fdHead = IFNULL(costumeHead, fdHead),
      fdTopBody = IFNULL(costumeTopBody, fdTopBody),
      fdDownBody = IFNULL(costumeDownBody, fdDownBody),
      fdFoot = IFNULL(costumeFoot, fdFoot),
      fdACHead = IFNULL(costumeAcHead, fdACHead),
      fdACFace = IFNULL(costumeAcFace, fdACFace),
      fdACHand = IFNULL(costumeAcHand, fdACHand),
      fdACBack = IFNULL(costumeAcBack, fdACBack),
      fdACNeck = IFNULL(costumeAcNeck, fdACNeck),
      fdPet = IFNULL(costumePet, fdPet),
      fdExpansion = IFNULL(costumeExpansion, fdExpansion),
      fdACWrist = IFNULL(costumeAcWrist, fdACWrist),
      fdACBooster = IFNULL(costumeAcBooster, fdACBooster),
      fdPart = IFNULL(costumeAcTail, fdPart)
  WHERE fdUserNum = usernum;

  IF ROW_COUNT() <= 0 THEN
    INSERT INTO UserCostumeCharacterSetting
      VALUES(usernum, transCharacter, IFNULL(costumeHead,0), IFNULL(costumeTopBody,0),
             IFNULL(costumeDownBody,0), IFNULL(costumeFoot,0), IFNULL(costumeAcHead,0),
             IFNULL(costumeAcFace,0), IFNULL(costumeAcHand,0), IFNULL(costumeAcBack,0),
             IFNULL(costumeAcNeck,0), IFNULL(costumePet,0), IFNULL(costumeExpansion,0),
             IFNULL(costumeAcWrist,0), IFNULL(costumeAcBooster,0), IFNULL(costumeAcTail,0));
  END IF;
END ;;
DELIMITER ;

# sha256 of the statement above: 75629f4c04fd4e3b67fc2a5c1b15df48de576ece39f33f6a36b95dd8571c5ec0
# sha256 of the procedure text as it stands in database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql: db7ea204bb2a195c8a4d428bd218af79eb47dfc86c188e1936cf749cad194589 (this script is that text trimmed at its own END ;;, 883 bytes of mysqldump scaffolding for the next procedure left out)
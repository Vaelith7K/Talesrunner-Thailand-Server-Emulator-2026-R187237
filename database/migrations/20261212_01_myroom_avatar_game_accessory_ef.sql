-- Task 14.8-R187237 MyRoom full Avatar persistence extension
-- Adds the 7 Game Accessory values and 1 EF value already present in AvatarInfo
-- to Real, Costume and Preset storage, then updates every MyRoom read/write routine.
--
-- IMPORTANT:
--   * Run once against the intended MariaDB schema after taking a backup.
--   * DDL implicitly commits in MariaDB; this script is not an atomic transaction.
--   * fdPart remains the legacy acTail source. fdACTail/fdTail are NOT substituted.
--   * Existing rows receive zero for the newly introduced fields.
--   * 65535 remains KEEP for SaveCharSetting; zero remains a valid clear.
--   * This migration is not executed by the repository patch.

ALTER TABLE tblAvatarCharacterSetting
  ADD COLUMN fdGHead INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccHand INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccFoot INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGTopBody INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccPose INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccBack INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccEvent INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdEFHeadBack INT(11) NOT NULL DEFAULT 0;

ALTER TABLE UserCostumeCharacterSetting
  ADD COLUMN fdGHead INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccHand INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccFoot INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGTopBody INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccPose INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccBack INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccEvent INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdEFHeadBack INT(11) NOT NULL DEFAULT 0;

ALTER TABLE UserMyRoomSlotSettingInfo
  ADD COLUMN fdGHead INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccHand INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccFoot INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGTopBody INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccPose INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccBack INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdGAccEvent INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdEFHeadBack INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdCosGHead INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdCosGAccHand INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdCosGAccFoot INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdCosGTopBody INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdCosGAccPose INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdCosGAccBack INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdCosGAccEvent INT(11) NOT NULL DEFAULT 0,
  ADD COLUMN fdCosEFHeadBack INT(11) NOT NULL DEFAULT 0;

-- Preserve the routine SQL_MODE observed in the owner's live definitions.
SET @myroom_saved_sql_mode = @@sql_mode;
SET sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_AUTO_CREATE_USER,NO_ENGINE_SUBSTITUTION';

DROP PROCEDURE IF EXISTS usp_myRoomSetCharacterSetting;
DROP PROCEDURE IF EXISTS usp_myRoomSetCostumeCharacterSetting;
DROP PROCEDURE IF EXISTS usp_myRoomGetCharacterSetting;
DROP PROCEDURE IF EXISTS usp_myRoomGetUserSlotInfo;
DROP PROCEDURE IF EXISTS usp_myRoomSetSlotItemSetting;
DROP PROCEDURE IF EXISTS usp_myRoomSetDefaultCharacter;

DELIMITER //

CREATE DEFINER=`root`@`localhost`
PROCEDURE usp_myRoomSetCharacterSetting(
  IN usernum INT,
  IN pcharacter INT,
  IN transCharacter INT,
  IN head INT, IN topbody INT, IN downbody INT, IN foot INT,
  IN acHead INT, IN acFace INT, IN acHand INT, IN acBack INT, IN acNeck INT,
  IN pet INT, IN expansion INT, IN acWrist INT, IN acBooster INT, IN acTail INT,
  IN gHead INT, IN gAccHand INT, IN gAccFoot INT, IN gTopBody INT,
  IN gAccPose INT, IN gAccBack INT, IN gAccEvent INT, IN efHeadBack INT,
  IN transHead INT, IN transTopBody INT, IN transDownBody INT, IN transFoot INT,
  IN transAcHead INT, IN transAcFace INT, IN transAcHand INT, IN transAcBack INT,
  IN transAcNeck INT, IN transPet INT, IN transExpansion INT, IN transAcWrist INT,
  IN transAcBooster INT, IN transAcTail INT,
  IN transGHead INT, IN transGAccHand INT, IN transGAccFoot INT, IN transGTopBody INT,
  IN transGAccPose INT, IN transGAccBack INT, IN transGAccEvent INT, IN transEfHeadBack INT
)
NO SQL
BEGIN
  UPDATE tblAvatarCharacterSetting
  SET
    fdHead = CASE
      WHEN transHead > 20000 AND transHead < 30000 AND transHead <> 65535 THEN transHead
      WHEN head <> 65535 THEN head ELSE fdHead END,
    fdTopBody = CASE
      WHEN transTopBody > 20000 AND transTopBody < 30000 AND transTopBody <> 65535 THEN transTopBody
      WHEN topbody <> 65535 THEN topbody ELSE fdTopBody END,
    fdDownBody = CASE
      WHEN transDownBody > 20000 AND transDownBody < 30000 AND transDownBody <> 65535 THEN transDownBody
      WHEN downbody <> 65535 THEN downbody ELSE fdDownBody END,
    fdFoot = CASE
      WHEN transFoot > 20000 AND transFoot < 30000 AND transFoot <> 65535 THEN transFoot
      WHEN foot <> 65535 THEN foot ELSE fdFoot END,
    fdACHead = CASE
      WHEN transAcHead > 20000 AND transAcHead < 30000 AND transAcHead <> 65535 THEN transAcHead
      WHEN acHead <> 65535 THEN acHead ELSE fdACHead END,
    fdACFace = CASE
      WHEN transAcFace > 20000 AND transAcFace < 30000 AND transAcFace <> 65535 THEN transAcFace
      WHEN acFace <> 65535 THEN acFace ELSE fdACFace END,
    fdACHand = CASE
      WHEN transAcHand > 20000 AND transAcHand < 30000 AND transAcHand <> 65535 THEN transAcHand
      WHEN acHand <> 65535 THEN acHand ELSE fdACHand END,
    fdACBack = CASE
      WHEN transAcBack > 20000 AND transAcBack < 30000 AND transAcBack <> 65535 THEN transAcBack
      WHEN acBack <> 65535 THEN acBack ELSE fdACBack END,
    fdACNeck = CASE
      WHEN transAcNeck > 20000 AND transAcNeck < 30000 AND transAcNeck <> 65535 THEN transAcNeck
      WHEN acNeck <> 65535 THEN acNeck ELSE fdACNeck END,
    fdPet = CASE
      WHEN transPet > 20000 AND transPet < 30000 AND transPet <> 65535 THEN transPet
      WHEN pet <> 65535 THEN pet ELSE fdPet END,
    fdExpansion = CASE
      WHEN transExpansion > 20000 AND transExpansion < 30000 AND transExpansion <> 65535 THEN transExpansion
      WHEN expansion <> 65535 THEN expansion ELSE fdExpansion END,
    fdACWrist = CASE
      WHEN transAcWrist > 20000 AND transAcWrist < 30000 AND transAcWrist <> 65535 THEN transAcWrist
      WHEN acWrist <> 65535 THEN acWrist ELSE fdACWrist END,
    fdACBooster = CASE
      WHEN transAcBooster > 20000 AND transAcBooster < 30000 AND transAcBooster <> 65535 THEN transAcBooster
      WHEN acBooster <> 65535 THEN acBooster ELSE fdACBooster END,
    fdPart = CASE
      WHEN transAcTail > 20000 AND transAcTail < 30000 AND transAcTail <> 65535 THEN transAcTail
      WHEN acTail <> 65535 THEN acTail ELSE fdPart END,
    fdGHead = IF(transGHead <> 65535, transGHead, IF(gHead <> 65535, gHead, fdGHead)),
    fdGAccHand = IF(transGAccHand <> 65535, transGAccHand, IF(gAccHand <> 65535, gAccHand, fdGAccHand)),
    fdGAccFoot = IF(transGAccFoot <> 65535, transGAccFoot, IF(gAccFoot <> 65535, gAccFoot, fdGAccFoot)),
    fdGTopBody = IF(transGTopBody <> 65535, transGTopBody, IF(gTopBody <> 65535, gTopBody, fdGTopBody)),
    fdGAccPose = IF(transGAccPose <> 65535, transGAccPose, IF(gAccPose <> 65535, gAccPose, fdGAccPose)),
    fdGAccBack = IF(transGAccBack <> 65535, transGAccBack, IF(gAccBack <> 65535, gAccBack, fdGAccBack)),
    fdGAccEvent = IF(transGAccEvent <> 65535, transGAccEvent, IF(gAccEvent <> 65535, gAccEvent, fdGAccEvent)),
    fdEFHeadBack = IF(transEfHeadBack <> 65535, transEfHeadBack, IF(efHeadBack <> 65535, efHeadBack, fdEFHeadBack))
  WHERE fdUserNum = usernum AND fdCharacter = pcharacter;

  IF ROW_COUNT() <= 0 THEN
    IF NOT EXISTS(SELECT 1 FROM tblAvatarCharacterSetting
                  WHERE fdUserNum = usernum AND fdCharacter = pcharacter) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'no avatarCharacterSetting';
    END IF;
  END IF;
END //

CREATE DEFINER=`root`@`localhost`
PROCEDURE usp_myRoomSetCostumeCharacterSetting(
  IN usernum INT,
  IN pcharacter INT,
  IN transCharacter INT,
  IN head INT, IN topbody INT, IN downbody INT, IN foot INT,
  IN acHead INT, IN acFace INT, IN acHand INT, IN acBack INT, IN acNeck INT,
  IN pet INT, IN expansion INT, IN acWrist INT, IN acBooster INT, IN acTail INT,
  IN gHead INT, IN gAccHand INT, IN gAccFoot INT, IN gTopBody INT,
  IN gAccPose INT, IN gAccBack INT, IN gAccEvent INT, IN efHeadBack INT,
  IN transHead INT, IN transTopBody INT, IN transDownBody INT, IN transFoot INT,
  IN transAcHead INT, IN transAcFace INT, IN transAcHand INT, IN transAcBack INT,
  IN transAcNeck INT, IN transPet INT, IN transExpansion INT, IN transAcWrist INT,
  IN transAcBooster INT, IN transAcTail INT,
  IN transGHead INT, IN transGAccHand INT, IN transGAccFoot INT, IN transGTopBody INT,
  IN transGAccPose INT, IN transGAccBack INT, IN transGAccEvent INT, IN transEfHeadBack INT
)
NO SQL
BEGIN
  DECLARE vHead INT DEFAULT NULL;
  DECLARE vTopBody INT DEFAULT NULL;
  DECLARE vDownBody INT DEFAULT NULL;
  DECLARE vFoot INT DEFAULT NULL;
  DECLARE vAcHead INT DEFAULT NULL;
  DECLARE vAcFace INT DEFAULT NULL;
  DECLARE vAcHand INT DEFAULT NULL;
  DECLARE vAcBack INT DEFAULT NULL;
  DECLARE vAcNeck INT DEFAULT NULL;
  DECLARE vPet INT DEFAULT NULL;
  DECLARE vExpansion INT DEFAULT NULL;
  DECLARE vAcWrist INT DEFAULT NULL;
  DECLARE vAcBooster INT DEFAULT NULL;
  DECLARE vAcTail INT DEFAULT NULL;

  IF transHead > 20000 AND transHead < 30000 AND transHead <> 65535 THEN SET vHead=transHead;
  ELSEIF head <> 65535 THEN SET vHead=head; END IF;
  IF transTopBody > 20000 AND transTopBody < 30000 AND transTopBody <> 65535 THEN SET vTopBody=transTopBody;
  ELSEIF topbody <> 65535 THEN SET vTopBody=topbody; END IF;
  IF transDownBody > 20000 AND transDownBody < 30000 AND transDownBody <> 65535 THEN SET vDownBody=transDownBody;
  ELSEIF downbody <> 65535 THEN SET vDownBody=downbody; END IF;
  IF transFoot > 20000 AND transFoot < 30000 AND transFoot <> 65535 THEN SET vFoot=transFoot;
  ELSEIF foot <> 65535 THEN SET vFoot=foot; END IF;
  IF transAcHead > 20000 AND transAcHead < 30000 AND transAcHead <> 65535 THEN SET vAcHead=transAcHead;
  ELSEIF acHead <> 65535 THEN SET vAcHead=acHead; END IF;
  IF transAcFace > 20000 AND transAcFace < 30000 AND transAcFace <> 65535 THEN SET vAcFace=transAcFace;
  ELSEIF acFace <> 65535 THEN SET vAcFace=acFace; END IF;
  IF transAcHand > 20000 AND transAcHand < 30000 AND transAcHand <> 65535 THEN SET vAcHand=transAcHand;
  ELSEIF acHand <> 65535 THEN SET vAcHand=acHand; END IF;
  IF transAcBack > 20000 AND transAcBack < 30000 AND transAcBack <> 65535 THEN SET vAcBack=transAcBack;
  ELSEIF acBack <> 65535 THEN SET vAcBack=acBack; END IF;
  IF transAcNeck > 20000 AND transAcNeck < 30000 AND transAcNeck <> 65535 THEN SET vAcNeck=transAcNeck;
  ELSEIF acNeck <> 65535 THEN SET vAcNeck=acNeck; END IF;
  IF transPet > 20000 AND transPet < 30000 AND transPet <> 65535 THEN SET vPet=transPet;
  ELSEIF pet <> 65535 THEN SET vPet=pet; END IF;
  IF transExpansion > 20000 AND transExpansion < 30000 AND transExpansion <> 65535 THEN SET vExpansion=transExpansion;
  ELSEIF expansion <> 65535 THEN SET vExpansion=expansion; END IF;
  IF transAcWrist > 20000 AND transAcWrist < 30000 AND transAcWrist <> 65535 THEN SET vAcWrist=transAcWrist;
  ELSEIF acWrist <> 65535 THEN SET vAcWrist=acWrist; END IF;
  IF transAcBooster > 20000 AND transAcBooster < 30000 AND transAcBooster <> 65535 THEN SET vAcBooster=transAcBooster;
  ELSEIF acBooster <> 65535 THEN SET vAcBooster=acBooster; END IF;
  IF transAcTail > 20000 AND transAcTail < 30000 AND transAcTail <> 65535 THEN SET vAcTail=transAcTail;
  ELSEIF acTail <> 65535 THEN SET vAcTail=acTail; END IF;

  UPDATE UserCostumeCharacterSetting
  SET fdCharacter=transCharacter,
      fdHead=IFNULL(vHead,fdHead), fdTopBody=IFNULL(vTopBody,fdTopBody),
      fdDownBody=IFNULL(vDownBody,fdDownBody), fdFoot=IFNULL(vFoot,fdFoot),
      fdACHead=IFNULL(vAcHead,fdACHead), fdACFace=IFNULL(vAcFace,fdACFace),
      fdACHand=IFNULL(vAcHand,fdACHand), fdACBack=IFNULL(vAcBack,fdACBack),
      fdACNeck=IFNULL(vAcNeck,fdACNeck), fdPet=IFNULL(vPet,fdPet),
      fdExpansion=IFNULL(vExpansion,fdExpansion), fdACWrist=IFNULL(vAcWrist,fdACWrist),
      fdACBooster=IFNULL(vAcBooster,fdACBooster), fdPart=IFNULL(vAcTail,fdPart),
      fdGHead=IF(transGHead<>65535,transGHead,IF(gHead<>65535,gHead,fdGHead)),
      fdGAccHand=IF(transGAccHand<>65535,transGAccHand,IF(gAccHand<>65535,gAccHand,fdGAccHand)),
      fdGAccFoot=IF(transGAccFoot<>65535,transGAccFoot,IF(gAccFoot<>65535,gAccFoot,fdGAccFoot)),
      fdGTopBody=IF(transGTopBody<>65535,transGTopBody,IF(gTopBody<>65535,gTopBody,fdGTopBody)),
      fdGAccPose=IF(transGAccPose<>65535,transGAccPose,IF(gAccPose<>65535,gAccPose,fdGAccPose)),
      fdGAccBack=IF(transGAccBack<>65535,transGAccBack,IF(gAccBack<>65535,gAccBack,fdGAccBack)),
      fdGAccEvent=IF(transGAccEvent<>65535,transGAccEvent,IF(gAccEvent<>65535,gAccEvent,fdGAccEvent)),
      fdEFHeadBack=IF(transEfHeadBack<>65535,transEfHeadBack,IF(efHeadBack<>65535,efHeadBack,fdEFHeadBack))
  WHERE fdUserNum=usernum;

  IF ROW_COUNT() <= 0 AND NOT EXISTS(
    SELECT 1 FROM UserCostumeCharacterSetting WHERE fdUserNum=usernum
  ) THEN
    INSERT INTO UserCostumeCharacterSetting
      (fdUserNum,fdCharacter,fdHead,fdTopBody,fdDownBody,fdFoot,fdACHead,fdACFace,
       fdACHand,fdACBack,fdACNeck,fdPet,fdExpansion,fdACWrist,fdACBooster,fdPart,
       fdGHead,fdGAccHand,fdGAccFoot,fdGTopBody,fdGAccPose,fdGAccBack,fdGAccEvent,fdEFHeadBack)
    VALUES
      (usernum,transCharacter,IFNULL(vHead,0),IFNULL(vTopBody,0),IFNULL(vDownBody,0),
       IFNULL(vFoot,0),IFNULL(vAcHead,0),IFNULL(vAcFace,0),IFNULL(vAcHand,0),
       IFNULL(vAcBack,0),IFNULL(vAcNeck,0),IFNULL(vPet,0),IFNULL(vExpansion,0),
       IFNULL(vAcWrist,0),IFNULL(vAcBooster,0),IFNULL(vAcTail,0),
       IF(transGHead<>65535,transGHead,IF(gHead=65535,0,gHead)),IF(transGAccHand<>65535,transGAccHand,IF(gAccHand=65535,0,gAccHand)),
       IF(transGAccFoot<>65535,transGAccFoot,IF(gAccFoot=65535,0,gAccFoot)),IF(transGTopBody<>65535,transGTopBody,IF(gTopBody=65535,0,gTopBody)),
       IF(transGAccPose<>65535,transGAccPose,IF(gAccPose=65535,0,gAccPose)),IF(transGAccBack<>65535,transGAccBack,IF(gAccBack=65535,0,gAccBack)),
       IF(transGAccEvent<>65535,transGAccEvent,IF(gAccEvent=65535,0,gAccEvent)),IF(transEfHeadBack<>65535,transEfHeadBack,IF(efHeadBack=65535,0,efHeadBack)));
  END IF;
END //

CREATE DEFINER=`root`@`localhost`
PROCEDURE usp_myRoomGetCharacterSetting(IN usernum INT, IN characterKind INT)
NO SQL
BEGIN
  DECLARE vHead INT DEFAULT 0;
  DECLARE vTopBody INT DEFAULT 0;
  DECLARE vDownBody INT DEFAULT 0;
  DECLARE vFoot INT DEFAULT 0;
  DECLARE vAcHead INT DEFAULT 0;
  DECLARE vAcHand INT DEFAULT 0;
  DECLARE vAcFace INT DEFAULT 0;
  DECLARE vAcBack INT DEFAULT 0;
  DECLARE vAcNeck INT DEFAULT 0;
  DECLARE vPet INT DEFAULT 0;
  DECLARE vExpansion INT DEFAULT 0;
  DECLARE vAcWrist INT DEFAULT 0;
  DECLARE vAcBooster INT DEFAULT 0;
  DECLARE vAcTail INT DEFAULT 0;
  DECLARE vCharItemNum INT DEFAULT NULL;

  SELECT IFNULL(fdHead,0),IFNULL(fdTopBody,0),IFNULL(fdDownBody,0),IFNULL(fdFoot,0),
         IFNULL(fdACHead,0),IFNULL(fdACHand,0),IFNULL(fdACFace,0),IFNULL(fdACBack,0),
         IFNULL(fdACNeck,0),IFNULL(fdPet,0),IFNULL(fdExpansion,0),IFNULL(fdACWrist,0),
         IFNULL(fdACBooster,0),IFNULL(fdPart,0)
    INTO vHead,vTopBody,vDownBody,vFoot,vAcHead,vAcHand,vAcFace,vAcBack,
         vAcNeck,vPet,vExpansion,vAcWrist,vAcBooster,vAcTail
  FROM tblAvatarCharacterSetting
  WHERE fdUserNum=usernum AND fdCharacter=characterKind
  LIMIT 1;

  IF NOT EXISTS(SELECT 1 FROM tblAvatarCharacterSetting
                WHERE fdUserNum=usernum AND fdCharacter=characterKind) THEN
    SELECT fdItemNum INTO vCharItemNum FROM EssenAvatarItemCPKRef
    WHERE fdChar=characterKind AND fdPos=0 AND fdKind=0 LIMIT 1;

    IF EXISTS(SELECT 1 FROM tblAvatarUserCharacter
              WHERE fdUserNum=usernum AND fdItemDescNum=vCharItemNum) THEN
      INSERT INTO tblAvatarCharacterSetting
        (fdUserNum,fdCharacter,fdHead,fdTopBody,fdDownBody,fdFoot,fdACHead,fdACFace,
         fdACHand,fdACBack,fdACNeck,fdPet,fdExpansion,fdACWrist,fdACBooster,fdPart,
         fdGHead,fdGAccHand,fdGAccFoot,fdGTopBody,fdGAccPose,fdGAccBack,fdGAccEvent,fdEFHeadBack)
      VALUES(usernum,characterKind,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);
    ELSE
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='there is no character setting.';
    END IF;
  END IF;

  IF ((vTopBody BETWEEN 2123 AND 2138) OR vTopBody IN (20028))
     AND (vHead<>0 OR vDownBody<>0 OR vFoot<>0) THEN
    SET vHead=0; SET vTopBody=0; SET vDownBody=0; SET vFoot=0;
    SET vAcHead=0; SET vAcFace=0; SET vAcHand=0; SET vAcBack=0;
    SET vAcNeck=0; SET vPet=0; SET vExpansion=0; SET vAcWrist=0;
    SET vAcBooster=0; SET vAcTail=0;
    UPDATE tblAvatarCharacterSetting
    SET fdHead=0,fdTopBody=0,fdDownBody=0,fdFoot=0,fdACHead=0,fdACFace=0,
        fdACHand=0,fdACBack=0,fdACNeck=0,fdPet=0,fdExpansion=0,
        fdACWrist=0,fdACBooster=0,fdPart=0
    WHERE fdUserNum=usernum AND fdCharacter=characterKind;
  END IF;

  SELECT characterKind AS `character`,
         IFNULL(fdHead,0) AS head,IFNULL(fdTopBody,0) AS topBody,
         IFNULL(fdDownBody,0) AS downBody,IFNULL(fdFoot,0) AS foot,
         IFNULL(fdACHead,0) AS acHead,IFNULL(fdACFace,0) AS acFace,
         IFNULL(fdACHand,0) AS acHand,IFNULL(fdACBack,0) AS acBack,
         IFNULL(fdACNeck,0) AS acNeck,IFNULL(fdPet,0) AS pet,
         IFNULL(fdExpansion,0) AS expansion,IFNULL(fdACWrist,0) AS acWrist,
         IFNULL(fdACBooster,0) AS acBooster,IFNULL(fdPart,0) AS acTail,
         IFNULL(fdGHead,0) AS gHead,IFNULL(fdGAccHand,0) AS gAccHand,
         IFNULL(fdGAccFoot,0) AS gAccFoot,IFNULL(fdGTopBody,0) AS gTopBody,
         IFNULL(fdGAccPose,0) AS gAccPose,IFNULL(fdGAccBack,0) AS gAccBack,
         IFNULL(fdGAccEvent,0) AS gAccEvent,IFNULL(fdEFHeadBack,0) AS efHeadBack
  FROM tblAvatarCharacterSetting
  WHERE fdUserNum=usernum AND fdCharacter=characterKind
  LIMIT 1;
END //

CREATE DEFINER=`root`@`localhost`
PROCEDURE usp_myRoomGetUserSlotInfo(IN pUserNum INT)
NO SQL
BEGIN
  SELECT fdUserNum,fdSlotNum,fdSlotName,
    IFNULL(fdCharacter,0) AS `character`,
    IFNULL(fdHead,0) AS head,IFNULL(fdTopBody,0) AS topbody,
    IFNULL(fdDownBody,0) AS downbody,IFNULL(fdFoot,0) AS foot,
    IFNULL(fdACHead,0) AS acHead,IFNULL(fdACFace,0) AS acFace,
    IFNULL(fdACHand,0) AS acHand,IFNULL(fdACBack,0) AS acBack,
    IFNULL(fdACNeck,0) AS acNeck,IFNULL(fdPet,0) AS pet,
    IFNULL(fdExpansion,0) AS expansion,IFNULL(fdACWrist,0) AS acWrist,
    IFNULL(fdACBooster,0) AS acBooster,IFNULL(fdTail,0) AS acTail,
    IFNULL(fdGHead,0) AS gHead,IFNULL(fdGAccHand,0) AS gAccHand,
    IFNULL(fdGAccFoot,0) AS gAccFoot,IFNULL(fdGTopBody,0) AS gTopBody,
    IFNULL(fdGAccPose,0) AS gAccPose,IFNULL(fdGAccBack,0) AS gAccBack,
    IFNULL(fdGAccEvent,0) AS gAccEvent,IFNULL(fdEFHeadBack,0) AS efHeadBack,
    IFNULL(fdCosCharacter,0) AS cos_character,
    IFNULL(fdCosHead,0) AS cos_head,IFNULL(fdCosTopBody,0) AS cos_topBody,
    IFNULL(fdCosDownBody,0) AS cos_downBody,IFNULL(fdCosFoot,0) AS cos_foot,
    IFNULL(fdCosACHead,0) AS cos_acHead,IFNULL(fdCosACFace,0) AS cos_acFace,
    IFNULL(fdCosACHand,0) AS cos_acHand,IFNULL(fdCosACBack,0) AS cos_acBack,
    IFNULL(fdCosACNeck,0) AS cos_acNeck,IFNULL(fdCosPet,0) AS cos_pet,
    IFNULL(fdCosExpansion,0) AS cos_expansion,IFNULL(fdCosACWrist,0) AS cos_acWrist,
    IFNULL(fdCosACBooster,0) AS cos_acBooster,IFNULL(fdCosTail,0) AS cos_acTail,
    IFNULL(fdCosGHead,0) AS cos_gHead,IFNULL(fdCosGAccHand,0) AS cos_gAccHand,
    IFNULL(fdCosGAccFoot,0) AS cos_gAccFoot,IFNULL(fdCosGTopBody,0) AS cos_gTopBody,
    IFNULL(fdCosGAccPose,0) AS cos_gAccPose,IFNULL(fdCosGAccBack,0) AS cos_gAccBack,
    IFNULL(fdCosGAccEvent,0) AS cos_gAccEvent,IFNULL(fdCosEFHeadBack,0) AS cos_efHeadBack,
    IFNULL(fdCostumeMode,0) AS costumeMode
  FROM UserMyRoomSlotSettingInfo WHERE fdUserNum=pUserNum;
END //

CREATE DEFINER=`root`@`localhost`
PROCEDURE usp_myRoomSetSlotItemSetting(
  IN usernum INT, IN slotNum INT, IN pSlotName VARCHAR(128), IN charact INT,
  IN head INT, IN topbody INT, IN downbody INT, IN foot INT,
  IN acHead INT, IN acFace INT, IN acHand INT, IN acBack INT, IN acNeck INT,
  IN pet INT, IN expansion INT, IN acWrist INT, IN acBooster INT, IN acTail INT,
  IN gHead INT, IN gAccHand INT, IN gAccFoot INT, IN gTopBody INT,
  IN gAccPose INT, IN gAccBack INT, IN gAccEvent INT, IN efHeadBack INT
)
NO SQL
BEGIN
  DECLARE existSlotNum INT DEFAULT NULL;
  DECLARE ret INT DEFAULT 0;

  SELECT fdSlotNum INTO existSlotNum FROM UserMyRoomSlotSettingInfo
  WHERE fdUserNum=usernum AND fdSlotNum=slotNum LIMIT 1;

  this_proc: BEGIN
    IF slotNum=0 AND existSlotNum IS NULL THEN
      INSERT INTO UserMyRoomSlotSettingInfo
        (fdUserNum,fdSlotNum,fdSlotName,fdCharacter,fdHead,fdTopBody,fdDownBody,fdFoot,
         fdACHead,fdACFace,fdACHand,fdACBack,fdACNeck,fdPet,fdExpansion,fdACWrist,
         fdACBooster,fdTail,fdGHead,fdGAccHand,fdGAccFoot,fdGTopBody,fdGAccPose,
         fdGAccBack,fdGAccEvent,fdEFHeadBack)
      VALUES
        (usernum,slotNum,pSlotName,charact,head,topbody,downbody,foot,acHead,acFace,
         acHand,acBack,acNeck,pet,expansion,acWrist,acBooster,acTail,gHead,gAccHand,
         gAccFoot,gTopBody,gAccPose,gAccBack,gAccEvent,efHeadBack);
    ELSEIF existSlotNum IS NULL THEN
      SET ret=1;
      LEAVE this_proc;
    END IF;

    UPDATE UserMyRoomSlotSettingInfo
    SET fdSlotName=pSlotName,fdCharacter=charact,
        fdHead=head,fdTopBody=topbody,fdDownBody=downbody,fdFoot=foot,
        fdACHead=acHead,fdACFace=acFace,fdACHand=acHand,fdACBack=acBack,
        fdACNeck=acNeck,fdPet=pet,fdExpansion=expansion,fdACWrist=acWrist,
        fdACBooster=acBooster,fdTail=acTail,
        fdGHead=gHead,fdGAccHand=gAccHand,fdGAccFoot=gAccFoot,fdGTopBody=gTopBody,
        fdGAccPose=gAccPose,fdGAccBack=gAccBack,fdGAccEvent=gAccEvent,fdEFHeadBack=efHeadBack
    WHERE fdUserNum=usernum AND fdSlotNum=slotNum;
    SET ret=0;
  END;
  SELECT ret;
END //

CREATE DEFINER=`root`@`localhost`
PROCEDURE usp_myRoomSetDefaultCharacter(IN usernum INT, IN pcharacter INT)
NO SQL
BEGIN
  DECLARE characterSettingNum INT DEFAULT NULL;

  main_proc: BEGIN
    IF NOT EXISTS(
      SELECT 1 FROM tblAvatarUserCharacter t1
      INNER JOIN EssenAvatarItemCPKRef t2 ON t1.fdItemDescNum=t2.fdItemNum
      WHERE t1.fdUserNum=usernum AND t2.fdChar=pcharacter AND t2.fdPos=0 AND t2.fdKind=0
    ) THEN
      SELECT fdItemCharacterSettingNum INTO characterSettingNum
      FROM tblAvatarCharacterSetting
      WHERE fdUserNum=usernum AND fdCharacter=pcharacter LIMIT 1;
      IF characterSettingNum IS NULL THEN
        SELECT fdItemCharacterSettingNum INTO characterSettingNum
        FROM tblAvatarCharacterSetting WHERE fdUserNum=usernum LIMIT 1;
      END IF;
    ELSE
      SELECT fdItemCharacterSettingNum INTO characterSettingNum
      FROM tblAvatarCharacterSetting
      WHERE fdUserNum=usernum AND fdCharacter=pcharacter LIMIT 1;
      IF characterSettingNum IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='no selected character setting';
      END IF;
    END IF;

    UPDATE UserInfoGame SET fdAvatarCharacterSettingNum=characterSettingNum
    WHERE fdUserNum=usernum;
    IF FOUND_ROWS()=0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='failed to update character setting.';
    END IF;

    SELECT
      t1.fdCharacter AS `character`,
      IFNULL(t1.fdHead,0) AS head,IFNULL(t1.fdTopBody,0) AS topBody,
      IFNULL(t1.fdDownBody,0) AS downBody,IFNULL(t1.fdFoot,0) AS foot,
      IFNULL(t1.fdACHead,0) AS acHead,IFNULL(t1.fdACFace,0) AS acFace,
      IFNULL(t1.fdACHand,0) AS acHand,IFNULL(t1.fdACBack,0) AS acBack,
      IFNULL(t1.fdACNeck,0) AS acNeck,IFNULL(t1.fdPet,0) AS pet,
      IFNULL(t1.fdExpansion,0) AS expansion,IFNULL(t1.fdACWrist,0) AS acWrist,
      IFNULL(t1.fdACBooster,0) AS acBooster,IFNULL(t1.fdPart,0) AS acTail,
      IFNULL(t1.fdGHead,0) AS gHead,IFNULL(t1.fdGAccHand,0) AS gAccHand,
      IFNULL(t1.fdGAccFoot,0) AS gAccFoot,IFNULL(t1.fdGTopBody,0) AS gTopBody,
      IFNULL(t1.fdGAccPose,0) AS gAccPose,IFNULL(t1.fdGAccBack,0) AS gAccBack,
      IFNULL(t1.fdGAccEvent,0) AS gAccEvent,IFNULL(t1.fdEFHeadBack,0) AS efHeadBack,
      IFNULL(t2.fdCharacter,t1.fdCharacter) AS cos_character,
      IFNULL(t2.fdHead,0) AS cos_head,IFNULL(t2.fdTopBody,0) AS cos_topBody,
      IFNULL(t2.fdDownBody,0) AS cos_downBody,IFNULL(t2.fdFoot,0) AS cos_foot,
      IFNULL(t2.fdACHead,0) AS cos_acHead,IFNULL(t2.fdACFace,0) AS cos_acFace,
      IFNULL(t2.fdACHand,0) AS cos_acHand,IFNULL(t2.fdACBack,0) AS cos_acBack,
      IFNULL(t2.fdACNeck,0) AS cos_acNeck,IFNULL(t2.fdPet,0) AS cos_pet,
      IFNULL(t2.fdExpansion,0) AS cos_expansion,IFNULL(t2.fdACWrist,0) AS cos_acWrist,
      IFNULL(t2.fdACBooster,0) AS cos_acBooster,IFNULL(t2.fdPart,0) AS cos_acTail,
      IFNULL(t2.fdGHead,0) AS cos_gHead,IFNULL(t2.fdGAccHand,0) AS cos_gAccHand,
      IFNULL(t2.fdGAccFoot,0) AS cos_gAccFoot,IFNULL(t2.fdGTopBody,0) AS cos_gTopBody,
      IFNULL(t2.fdGAccPose,0) AS cos_gAccPose,IFNULL(t2.fdGAccBack,0) AS cos_gAccBack,
      IFNULL(t2.fdGAccEvent,0) AS cos_gAccEvent,IFNULL(t2.fdEFHeadBack,0) AS cos_efHeadBack,
      IFNULL(t3.fdCostumeMode,0) AS costumeMode
    FROM tblAvatarCharacterSetting t1
    LEFT JOIN UserCostumeCharacterSetting t2
      ON t1.fdUserNum=t2.fdUserNum AND t1.fdCharacter=t2.fdCharacter
    LEFT JOIN UserCostumeModeSetting t3 ON t1.fdUserNum=t3.fdUserNum
    WHERE t1.fdItemCharacterSettingNum=characterSettingNum AND t1.fdUserNum=usernum;
  END;
END //

DELIMITER ;
SET sql_mode = @myroom_saved_sql_mode;

-- Post-migration verification (read-only):
-- SHOW COLUMNS FROM tblAvatarCharacterSetting LIKE 'fdG%';
-- SHOW COLUMNS FROM UserCostumeCharacterSetting LIKE 'fdG%';
-- SHOW COLUMNS FROM UserMyRoomSlotSettingInfo LIKE 'fdCosG%';
-- SHOW CREATE PROCEDURE usp_myRoomSetCharacterSetting;
-- SHOW CREATE PROCEDURE usp_myRoomSetCostumeCharacterSetting;
-- SHOW CREATE PROCEDURE usp_myRoomGetCharacterSetting;
-- SHOW CREATE PROCEDURE usp_myRoomGetUserSlotInfo;
-- SHOW CREATE PROCEDURE usp_myRoomSetSlotItemSetting;
-- SHOW CREATE PROCEDURE usp_myRoomSetDefaultCharacter;

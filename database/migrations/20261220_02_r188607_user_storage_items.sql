CREATE TABLE IF NOT EXISTS `R188607_UserStorageItem` (
    `fdUserNum` INT NOT NULL,
    `fdUniqueNum` BIGINT NOT NULL,
    `fdUniqueNumLow32` INT UNSIGNED NOT NULL,
    `fdItemNum` INT NOT NULL,
    `fdDateTime` BIGINT NOT NULL DEFAULT 0,
    `fdCreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `fdUpdatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`fdUserNum`, `fdUniqueNum`),
    UNIQUE KEY `UQ_R188607_UserStorageItem_Low32` (`fdUserNum`, `fdUniqueNumLow32`),
    KEY `IX_R188607_UserStorageItem_ItemNum` (`fdUserNum`, `fdItemNum`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `R188607_UserStorageItemAttr` (
    `fdUserNum` INT NOT NULL,
    `fdUniqueNum` BIGINT NOT NULL,
    `fdAttrType` INT UNSIGNED NOT NULL,
    `fdAttrValue` FLOAT NOT NULL DEFAULT 0,
    PRIMARY KEY (`fdUserNum`, `fdUniqueNum`, `fdAttrType`),
    CONSTRAINT `FK_R188607_UserStorageItemAttr_Item`
        FOREIGN KEY (`fdUserNum`, `fdUniqueNum`)
        REFERENCES `R188607_UserStorageItem` (`fdUserNum`, `fdUniqueNum`)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

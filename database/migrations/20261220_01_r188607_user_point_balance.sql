-- R188607 client-backed user-point state.
-- The client CGameUserPointManagement stores two values per point type:
-- totalpoint and currentpoint. Stock Exchange MyPoint displays the sum of
-- currentpoint for point types 0x4B1 and 0x4B2.
-- This table is independent of legacy 2021 Exchange schemas and has no FK
-- dependency on an unavailable/legacy account or inventory table.

CREATE TABLE IF NOT EXISTS `R188607_UserPointBalance` (
    `fdUserNum` INT NOT NULL,
    `fdPointType` INT NOT NULL,
    `fdTotalPoint` INT NOT NULL DEFAULT 0,
    `fdCurrentPoint` INT NOT NULL DEFAULT 0,
    `fdCreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `fdUpdatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`fdUserNum`, `fdPointType`),
    KEY `IX_R188607_UserPointBalance_PointType` (`fdPointType`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Inflationsrechner: Verbraucherpreisindex (Destatis, GENESIS-Tabelle 61111-0002), Monatswerte ab 1991
CREATE TABLE IF NOT EXISTS vpi_monat (
  monat      DATE         NOT NULL PRIMARY KEY COMMENT 'jeweils der 1. des Monats',
  wert       DECIMAL(6,1) NOT NULL COMMENT 'Indexstand',
  basis      SMALLINT     NOT NULL COMMENT 'Basisjahr, z. B. 2020 (= 100)',
  abgerufen  DATETIME     NOT NULL COMMENT 'UTC'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vpi_abruf (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  zeit       DATETIME     NOT NULL COMMENT 'UTC',
  monate     SMALLINT UNSIGNED NULL,
  geaendert  SMALLINT UNSIGNED NULL COMMENT 'neue oder geänderte Monatswerte',
  letzter    DATE         NULL,
  fehler     TEXT         NULL,
  dauer      DECIMAL(6,1) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

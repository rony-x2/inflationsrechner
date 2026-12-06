# Einrichtung auf dem Server

Voraussetzungen: PHP 8.2 oder neuer mit curl und pdo_mysql, MariaDB/MySQL, ein kostenloses Konto bei [GENESIS-Online](https://www-genesis.destatis.de/) mit API-Token.

## Ablage

```
~/poc/config.php            Datenbankzugang (gemeinsam mit den übrigen PoCs, außerhalb des Webroots)
~/poc/genesis.token         GENESIS-Token, nur für den Besitzer lesbar
~/poc/vpi/                  Inhalt von server/
~/public_html/poc/inflationsrechner/   Inhalt von seite/, dazu die erzeugte vpi.json
```

`config.php` gibt ein Array zurück:

```php
<?php
return [
    'host'  => 'localhost',
    'name'  => 'datenbank',
    'admin' => ['user' => '…', 'pass' => '…'],   // schreibt (Abruf)
    'lesen' => ['user' => '…', 'pass' => '…'],   // nur lesen
];
```

## Token ablegen

Die Eingabe wird nicht angezeigt und landet in keiner Verlaufsdatei:

```bash
read -rs -p "GENESIS-Token: " t; echo; printf "%s" "$t" > ~/poc/genesis.token && chmod 600 ~/poc/genesis.token
```

## Erster Lauf

```bash
cd ~/poc/vpi
php abruf.php --trocken   # abrufen und prüfen, nichts schreiben
php abruf.php             # Tabellen anlegen, speichern, vpi.json schreiben
```

Vor dem Speichern prüft der Abruf die Reihe:
- erkanntes Basisjahr;
- mindestens 400 Monate und nicht weniger als bisher;
- lückenlos ab Januar 1991;
- Werte zwischen 20 und 400;
- kein Monat in der Zukunft.

Schlägt eine Prüfung fehl, bleibt der alte Stand erhalten. Der Fehler steht dann in `vpi_abruf` und auf stderr.

## Cron

Jede Nacht die ganze Reihe neu laden, damit Korrekturen und eine Umstellung des Basisjahres vollständig ankommen:

```cron
43 3 * * * /usr/bin/flock -n $HOME/.tmp/vpi_abruf.lck /usr/bin/php $HOME/poc/vpi/abruf.php --still >> $HOME/poc/vpi/cron.log 2>&1
```

## Schnittstelle

`POST https://genesis.destatis.de/genesisWS/rest/2020/data/table` mit den Kopfzeilen `username: <Token>` und `password:` (leer); im Rumpf `name=61111-0002&area=all&startyear=1991&language=de`. Die Antwort enthält die Tabelle als Text (`Object.Content`, Zeilen `Jahr;Monat;Wert`).

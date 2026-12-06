<?php
/**
 * abruf.php – holt den Verbraucherpreisindex (Destatis, GENESIS-Tabelle 61111-0002) als Monatsreihe ab 1991,
 * schreibt ihn in die Datenbank (vpi_monat) und erzeugt daraus die vpi.json für den Inflationsrechner.
 * Nur auf der Kommandozeile; nächtlich per cron. Es wird jedes Mal die ganze Reihe geladen, damit Korrekturen
 * und eine Umstellung des Basisjahres vollständig ankommen.
 *
 *   php abruf.php             abrufen, prüfen, speichern, vpi.json schreiben
 *   php abruf.php --trocken   abrufen und prüfen, nichts schreiben
 *   php abruf.php --still     nur Fehler ausgeben (für cron)
 *
 * Der GENESIS-Token liegt in ~/poc/genesis.token (nur für den Besitzer lesbar) und wird nie ausgegeben.
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/db.php';

const VPI_TABELLE = '61111-0002';
const VPI_START   = 1991;
const VPI_API     = 'https://genesis.destatis.de/genesisWS/rest/2020/data/table';
const VPI_MONATE  = ['januar' => 1, 'februar' => 2, 'märz' => 3, 'maerz' => 3, 'april' => 4, 'mai' => 5, 'juni' => 6,
                     'juli' => 7, 'august' => 8, 'september' => 9, 'oktober' => 10, 'november' => 11, 'dezember' => 12];

$opt = getopt('', ['trocken', 'still']);
$trocken = isset($opt['trocken']);
$still = isset($opt['still']);
$t0 = microtime(true);
$log = static function (string $s) use ($still): void {
    if (!$still) {
        echo date('H:i:s'), ' ', $s, PHP_EOL;
    }
};

/** Tabelle als Text (datencsv) von GENESIS holen. */
function vpi_holen(): string
{
    $tokenDatei = vpi_home() . '/poc/genesis.token';
    $token = is_readable($tokenDatei) ? trim((string)file_get_contents($tokenDatei)) : '';
    if ($token === '') {
        throw new RuntimeException('Kein GENESIS-Token in ~/poc/genesis.token');
    }
    $ch = curl_init(VPI_API);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => http_build_query([
            'name' => VPI_TABELLE, 'area' => 'all', 'compress' => 'false', 'transpose' => 'false',
            'startyear' => (string)VPI_START, 'endyear' => '', 'language' => 'de',
        ]),
        CURLOPT_HTTPHEADER     => ['Content-Type: application/x-www-form-urlencoded', 'username: ' . $token, 'password: '],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 60,
        CURLOPT_CONNECTTIMEOUT => 15,
        CURLOPT_USERAGENT      => 'poc.deutschkaemer.info Inflationsrechner',
    ]);
    $roh = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $fehler = curl_error($ch);
    curl_close($ch);
    if ($roh === false) {
        throw new RuntimeException("GENESIS nicht erreichbar: $fehler");
    }
    $j = json_decode((string)$roh, true);
    $status = $j['Status'] ?? $j;
    $inhalt = $j['Object']['Content'] ?? null;
    if (!is_string($inhalt) || $inhalt === '') {
        $text = is_array($status) ? (($status['Code'] ?? '?') . ' ' . ($status['Content'] ?? '')) : substr((string)$roh, 0, 200);
        throw new RuntimeException("GENESIS-Antwort ohne Tabelle (HTTP $code): $text");
    }
    return $inhalt;
}

/**
 * Monatswerte aus dem Tabellentext lesen: Zeilen der Form „1991;Januar;61,9;…“ (Jahr; Monat; Wert).
 * Liefert ['basis' => 2020, 'werte' => ['1991-01' => 61.9, …], 'stand' => '…' | null].
 */
function vpi_lesen(string $text): array
{
    $basis = null;
    if (preg_match('/(?:Basis|=)\s*(\d{4})\s*=\s*100|(\d{4})\s*=\s*100/u', $text, $m)) {
        $basis = (int)($m[1] ?: $m[2]);
    }
    $stand = null;
    if (preg_match('/Stand:\s*([0-9.: ]+)/u', $text, $m)) {
        $stand = trim($m[1]);
    }
    $werte = [];
    foreach (preg_split('/\r?\n/', $text) as $zeile) {
        $f = array_map('trim', explode(';', $zeile));
        if (count($f) < 3 || !preg_match('/^(19|20)\d{2}$/', $f[0])) {
            continue;
        }
        $monat = VPI_MONATE[mb_strtolower($f[1])] ?? null;
        if ($monat === null) {
            continue;                     // Jahresdurchschnitt o. ä.
        }
        $w = str_replace(',', '.', $f[2]);
        if (!is_numeric($w)) {
            continue;                     // „...“ = noch kein Wert
        }
        $werte[sprintf('%s-%02d', $f[0], $monat)] = (float)$w;
    }
    ksort($werte);
    return ['basis' => $basis, 'werte' => $werte, 'stand' => $stand];
}

/** Plausibilität: lückenlos ab Januar 1991, Werte in vernünftigem Bereich, nicht kürzer als der bisherige Stand. */
function vpi_pruefen(array $d, int $bisher): void
{
    $w = $d['werte'];
    if (!$d['basis'] || $d['basis'] < 1990 || $d['basis'] > 2100) {
        throw new RuntimeException('Basisjahr nicht erkannt');
    }
    if (count($w) < 400) {
        throw new RuntimeException('Zu wenige Monatswerte: ' . count($w));
    }
    if (count($w) < $bisher) {
        throw new RuntimeException('Weniger Monatswerte als bisher (' . count($w) . " statt $bisher)");
    }
    $schluessel = array_keys($w);
    if ($schluessel[0] !== VPI_START . '-01') {
        throw new RuntimeException('Reihe beginnt nicht im Januar ' . VPI_START . ': ' . $schluessel[0]);
    }
    $erwartet = new DateTimeImmutable(VPI_START . '-01-01');
    foreach ($w as $monat => $wert) {
        if ($monat !== $erwartet->format('Y-m')) {
            throw new RuntimeException("Lücke in der Reihe bei $monat");
        }
        if ($wert < 20 || $wert > 400) {
            throw new RuntimeException("Unplausibler Wert $wert für $monat");
        }
        $erwartet = $erwartet->modify('+1 month');
    }
    $letzter = end($schluessel);
    if ($letzter > gmdate('Y-m')) {
        throw new RuntimeException("Monat in der Zukunft: $letzter");
    }
}

/** vpi.json für die Seite schreiben (atomar über eine temporäre Datei). */
function vpi_json_schreiben(array $d, string $abgerufen): string
{
    $ziel = vpi_home() . '/public_html/poc/inflationsrechner/vpi.json';
    $schluessel = array_keys($d['werte']);
    $daten = [
        'tabelle'   => VPI_TABELLE,
        'titel'     => 'Verbraucherpreisindex für Deutschland',
        'quelle'    => 'Statistisches Bundesamt (Destatis), GENESIS-Online, Tabelle ' . VPI_TABELLE,
        'lizenz'    => 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
        'lizenz_url' => 'https://www.govdata.de/dl-de/by-2-0',
        'basis'     => $d['basis'],
        'stand'     => $d['stand'],
        'abgerufen' => $abgerufen,
        'erster'    => $schluessel[0],
        'letzter'   => end($schluessel),
        'werte'     => array_values($d['werte']),
    ];
    $json = json_encode($daten, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    if (!is_dir(dirname($ziel))) {
        throw new RuntimeException('Zielordner fehlt: ' . dirname($ziel));
    }
    $tmp = $ziel . '.tmp';
    file_put_contents($tmp, $json . "\n");
    rename($tmp, $ziel);
    return $ziel;
}

$db = null;
$n = $geaendert = 0;
$letzter = null;
$fehler = null;
try {
    $d = vpi_lesen(vpi_holen());
    $n = count($d['werte']);
    $letzter = $n ? array_key_last($d['werte']) : null;
    $log("$n Monatswerte gelesen, Basis {$d['basis']} = 100, zuletzt $letzter" . ($d['stand'] ? ", Stand {$d['stand']}" : ''));

    $db = vpi_db('admin');
    $db->exec((string)file_get_contents(__DIR__ . '/schema.sql'));
    $bisher = $db->query('SELECT monat, wert, basis FROM vpi_monat')->fetchAll(PDO::FETCH_UNIQUE);
    vpi_pruefen($d, count($bisher));

    foreach ($d['werte'] as $monat => $wert) {
        $alt = $bisher[$monat . '-01'] ?? null;
        if (!$alt || (float)$alt['wert'] !== $wert || (int)$alt['basis'] !== $d['basis']) {
            $geaendert++;
        }
    }
    $log("$geaendert neu oder geändert");
    if ($trocken) {
        $log('Trockenlauf: nichts geschrieben');
        exit(0);
    }

    $jetzt = gmdate('Y-m-d H:i:s');
    $db->beginTransaction();
    $ins = $db->prepare('INSERT INTO vpi_monat (monat, wert, basis, abgerufen) VALUES (?,?,?,?)
                         ON DUPLICATE KEY UPDATE wert = VALUES(wert), basis = VALUES(basis), abgerufen = VALUES(abgerufen)');
    foreach ($d['werte'] as $monat => $wert) {
        $ins->execute([$monat . '-01', $wert, $d['basis'], $jetzt]);
    }
    $db->commit();
    $datei = vpi_json_schreiben($d, gmdate('c'));
    $log("gespeichert, $datei geschrieben");
} catch (Throwable $e) {
    if ($db && $db->inTransaction()) {
        $db->rollBack();
    }
    $fehler = $e->getMessage();
    fwrite(STDERR, date('Y-m-d H:i:s') . ' Fehler: ' . $fehler . PHP_EOL);
}

if (!$trocken) {
    try {
        $db ??= vpi_db('admin');
        $db->exec((string)file_get_contents(__DIR__ . '/schema.sql'));
        $db->prepare('INSERT INTO vpi_abruf (zeit, monate, geaendert, letzter, fehler, dauer) VALUES (UTC_TIMESTAMP(),?,?,?,?,?)')
           ->execute([$n ?: null, $fehler ? null : $geaendert, $letzter ? $letzter . '-01' : null, $fehler,
                      round(microtime(true) - $t0, 1)]);
        $db->exec('DELETE FROM vpi_abruf WHERE zeit < UTC_TIMESTAMP() - INTERVAL 180 DAY');
    } catch (Throwable $e) {
        fwrite(STDERR, 'Protokoll nicht geschrieben: ' . $e->getMessage() . PHP_EOL);
    }
}
exit($fehler ? 1 : 0);

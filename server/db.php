<?php
/**
 * Datenbankzugang für den Inflationsrechner. Zugangsdaten liegen außerhalb des Webroots in ~/poc/config.php
 * (Rolle 'lesen' oder 'admin'), gemeinsam mit den übrigen PoCs; die Tabellen dieses Projekts beginnen mit vpi_.
 */
declare(strict_types=1);

function vpi_home(): string
{
    if (function_exists('posix_getpwuid') && function_exists('posix_geteuid')) {
        $pw = posix_getpwuid(posix_geteuid());
        if (!empty($pw['dir'])) {
            return rtrim($pw['dir'], '/');
        }
    }
    return rtrim((string)(getenv('HOME') ?: dirname(__DIR__, 2)), '/');
}

function vpi_db(string $rolle = 'lesen'): PDO
{
    static $verb = [];
    if (isset($verb[$rolle])) {
        return $verb[$rolle];
    }
    $c = require vpi_home() . '/poc/config.php';
    $z = $c[$rolle] ?? throw new RuntimeException("Rolle $rolle fehlt in config.php");
    $pdo = new PDO(
        'mysql:host=' . $c['host'] . ';dbname=' . $c['name'] . ';charset=utf8mb4',
        $z['user'], $z['pass'],
        [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::ATTR_TIMEOUT            => 10,
        ]
    );
    $pdo->exec("SET time_zone = '+00:00'");
    return $verb[$rolle] = $pdo;
}

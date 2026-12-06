# Gehalt und Inflation

Ein Rechner, der zeigt, wie viel Kaufkraft ein Gehalt seit einem bestimmten Monat verloren hat – und wie hoch es heute sein müsste, damit man sich davon genauso viel kaufen kann. Gerechnet wird monatsgenau mit dem Verbraucherpreisindex (VPI) des Statistischen Bundesamts, zurück bis Januar 1991.

**Live:** https://poc.deutschkaemer.info/inflationsrechner/

Ein Proof of Concept von [poc.deutschkaemer.info](https://poc.deutschkaemer.info).

## Was der Rechner kann

- **Gehalt mit gleicher Kaufkraft** und **Kaufkraftverlust** zwischen einem Startmonat und dem neuesten Monat (oder einem frei gewählten Vergleichsmonat).
- **Heutiges Gehalt** zum Vergleich: Hat es mit den Preisen Schritt gehalten?
- **Rückrechnung:** Bleibt „Gehalt damals“ leer, rechnet der Rechner aus dem heutigen Gehalt zurück, welches Gehalt im Startmonat dieselbe Kaufkraft hatte.
- **D-Mark:** Für Startmonate vor 2002 springt die Währung auf DM. Umgerechnet wird zum Kurs der Bargeldumstellung (1 € = 1,95583 DM).
- **Verlauf** als Diagramm, wahlweise das Gehalt mit gleicher Kaufkraft oder die Inflationsrate gegenüber dem Vorjahresmonat.
- **Gehaltsanpassungen** jährlich, alle zwei oder alle drei Jahre:
  - die nötige Erhöhung je Anpassung und im Durchschnitt;
  - die durchschnittliche Kaufkraftlücke zwischen den Anpassungen;
  - eine Variante **mit Nachholung**, bei der jede Anpassung zusätzlich die Kaufkraft zurückgibt, die in der vergangenen Periode gefehlt hat.
- **Speichern, Zurücksetzen, Link kopieren.** Gespeichert wird nur im Browser (localStorage), der Link trägt die Eingaben im `#`-Teil der Adresse.

Alle Berechnungen laufen im Browser. Vom Server kommt nur die Indexreihe als `vpi.json`; Eingaben werden nicht übertragen.

## So wird gerechnet

| Größe | Formel |
|---|---|
| Gehalt mit gleicher Kaufkraft | Gehalt × VPI(Vergleichsmonat) ÷ VPI(Startmonat) |
| Kaufkraftverlust | 1 − VPI(Startmonat) ÷ VPI(Vergleichsmonat) |
| Rückrechnung | heutiges Gehalt × VPI(Startmonat) ÷ VPI(Vergleichsmonat) |
| Nötige Erhöhung bei einer Anpassung | VPI(Anpassung) ÷ VPI(vorige Anpassung) − 1 |

Gerechnet wird direkt mit den Indexständen, nicht mit aneinandergereihten Inflationsraten. Die veröffentlichten Raten sind auf eine Nachkommastelle gerundet. Über viele Jahre verkettet, summieren sich ihre Rundungsfehler.

**Nachholung:** Der Verlust einer Periode wird in Preisen des Startmonats gemessen, also als Summe von 1/VPI(Start) − Stufe/VPI(t) über ihre Monate. Er wird als Zuschlag über die folgende Periode zurückgezahlt und entfällt danach. Damit erhält jede vollständige Periode samt Rückzahlung genau die Kaufkraft des Ausgangsgehalts.

## Aufbau

```
server/
  abruf.php     holt Tabelle 61111-0002 aus GENESIS, prüft, speichert, schreibt vpi.json (nur Kommandozeile)
  db.php        Datenbankzugang (Zugangsdaten außerhalb des Webroots)
  schema.sql    Tabellen vpi_monat und vpi_abruf
seite/
  index.html, seite.css, seite.js   die Seite (ohne Build-Schritt)
  favicon.svg, *.png                Projektzeichen
werkzeuge/
  zeichen.py    erzeugt die Favicons
docs/
  server.md     Einrichtung auf dem Server
```

Die Seite nutzt zusätzlich das gemeinsame Stylesheet `/style.css` der PoC-Seite.

## Daten

Statistisches Bundesamt (Destatis), GENESIS-Online, Tabelle 61111-0002 „Verbraucherpreisindex: Deutschland, Monate“, [Datenlizenz Deutschland – Namensnennung – Version 2.0](https://www.govdata.de/dl-de/by-2-0). Die Berechnungen sind eigene Berechnungen auf Grundlage dieser Daten. Das Repository enthält keine Daten; `vpi.json` entsteht beim Abruf.

## Grenzen

- Der VPI bildet einen durchschnittlichen Warenkorb ab. Die persönliche Teuerung kann davon abweichen; dafür gibt es den persönlichen Inflationsrechner des Statistischen Bundesamts.
- Verglichen werden Beträge, keine Abzüge: Brutto ist nicht netto. Am aussagekräftigsten ist der Vergleich, wenn damals und heute dieselbe Größe eingegeben wird.
- Jüngere Monatswerte können nachträglich korrigiert werden. Deshalb lädt der Abruf jede Nacht die ganze Reihe neu.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Gilt für den Code, nicht für die Daten des Statistischen Bundesamts.

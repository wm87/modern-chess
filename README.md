# Modern Chess

Schach im Browser mit 3D- und 2D-Brett, vollständigem Regelwerk und Stockfish 19 als Gegner, Trainer und Analysewerkzeug. Alles läuft auf dem eigenen Gerät und ohne Anmeldung. Nur wer die Endspieldatenbank einschaltet, sendet Stellungen mit höchstens 7 Figuren an den Server von Lichess.

## Starten

Unter Windows genügt ein Doppelklick auf `start.cmd`. Das Spiel öffnet sich im Browser unter <http://127.0.0.1:5175/>.

Mit Node.js ab Version 24:

```bash
npm ci
npm start
```

Beides startet die fertig gebaute Version und baut sie vorher neu, falls sich etwas geändert hat.

## Spielstufen

| Stufe                      | Für wen          | Verhalten                                      |
| -------------------------- | ---------------- | ---------------------------------------------- |
| 1. Einsteiger              | Anfänger         | wählt zufällig, bevorzugt gute Züge nur leicht |
| 2. Lernender               | Anfänger         | sieht einfache Drohungen, macht viele Fehler   |
| 3. Hobbyspieler            | Anfänger         | spielt ordentlich, patzt gelegentlich          |
| 4. Vereinsspieler          | Fortgeschrittene | Stockfish, gedrosselt auf 1500 Elo             |
| 5. Turnierspieler          | Fortgeschrittene | Stockfish, gedrosselt auf 1850 Elo             |
| 6. Meisterkandidat         | Profis           | Stockfish, gedrosselt auf 2150 Elo             |
| 7. Internationaler Meister | Profis           | Stockfish, gedrosselt auf 2450 Elo             |
| 8. Großmeister             | Profis           | Stockfish, gedrosselt auf 2650 Elo             |
| 9. Weltmeister             | Weltmeister      | Stockfish, gedrosselt auf 2850 Elo             |
| 10. Stockfish              | Weltmeister      | ohne Drosselung, bis zu 3 Sekunden pro Zug     |
| 11. Stockfish Maximum      | Weltmeister      | ohne Drosselung, bis zu 10 Sekunden pro Zug    |

Die Elo-Zahlen sind Einstellwerte von Stockfish. Sie wurden nicht gegen Menschen gemessen. Die Stufen 4 bis 9 beenden die Suche früh, damit sie auf jedem Gerät gleich spielen. Dadurch sind sie etwas schwächer, als die Zahl vermuten lässt.

So viele Punkte holte jede Stufe gegen die nächstniedrigere:

| Stufe | Punkte | Partien |
| ----- | ------ | ------- |
| 2     | 85,0 % | 100     |
| 3     | 87,0 % | 100     |
| 4     | 71,5 % | 100     |
| 5     | 86,8 % | 200     |
| 6     | 68,3 % | 200     |
| 7     | 82,3 % | 200     |
| 8     | 85,8 % | 200     |
| 9     | 84,3 % | 200     |
| 10    | 100 %  | 60      |
| 11    | 74,2 % | 60      |

Die Stufen 10 und 11 spielten dabei mit einem Zehntel ihrer Bedenkzeit. `npm run match -- 4 5 100` wiederholt eine solche Messung.

## Funktionen

- **Regeln:** Rochade, en passant, Umwandlung, Matt, Patt, drei- und fünffache Wiederholung, 50- und 75-Züge-Regel, ungenügendes Material, blockierte Bauernstellungen, Zeitüberschreitung, Remisreklamation auch mit angekündigtem Zug
- **Lernen:** mögliche Züge, Tipp, „Was droht?“, Warnung vor groben Fehlern, Zurücknehmen
- **Taktikaufgaben:** 9152 Aufgaben aus echten Partien, nach 23 Themen und passend zur eigenen Wertung, mit Tipp und Lösung
- **Nächste Züge:** bis zu fünf Varianten mit Bewertung, Pfeile auf dem 2D- und 3D-Brett, anklickbare Züge, Eröffnungsbuch mit 3865 benannten Stellungen
- **Analysebrett:** eigene Varianten an jeder Stelle ausprobieren, ohne die Partie zu verändern. Sie werden mit der Partie gespeichert und als PGN ausgegeben
- **Schach960:** alle 960 Startstellungen, zufällig oder nach Nummer
- **Auswertung:** Genauigkeit, Verlaufskurve und bessere Fortsetzung zu jedem Zug, in drei Gründlichkeiten
- **Engine:** kompakte oder volle Ausgabe von Stockfish, Prozessorkerne und Arbeitsspeicher einstellbar. In der Voreinstellung spielen die Stufen 10 und 11 mit der vollen Ausgabe. Tipp, Trainer und die Auswertungen „Schnell“ und „Gründlich“ rechnen immer mit der kompakten
- **Endspiele:** Datenbank für höchstens 7 Figuren, ab Werk ausgeschaltet
- **Turnier:** Schachuhr von Bullet bis klassisch mit Zeitzugabe, Remisangebot, Aufgabe
- **Austausch:** PGN und FEN laden, kopieren und speichern
- **Bedienung:** Maus, Finger und Tastatur, Beschriftung für Vorleseprogramme, vier Brettfarben, automatische Speicherung

## Tastatur

| Taste                     | Wirkung                                   |
| ------------------------- | ----------------------------------------- |
| Pfeiltasten auf dem Brett | Feld wechseln, Enter wählt aus            |
| Pfeil links und rechts    | in der Partie blättern                    |
| Pos1 und Ende             | zum Anfang, zur aktuellen Stellung        |
| N, U, H, A                | neue Partie, Zurücknehmen, Tipp, Analyse  |
| D, B                      | Was droht?, Analysebrett                  |
| T                         | Taktikaufgaben, zurück zur Partie         |
| F, V                      | Brett drehen, zwischen 2D und 3D wechseln |
| Esc                       | Auswahl aufheben                          |

## Entwicklung

| Aufgabe                              | Befehl             |
| ------------------------------------ | ------------------ |
| Format, Lint, Tests und Build        | `npm run check`    |
| Spiel in Chrome durchspielen         | `npm run test:e2e` |
| Fertige Seite nach `dist/` schreiben | `npm run build`    |

`npm run test:e2e` braucht vorher einen Build und ein installiertes Chrome. Mit `E2E_BROWSER=firefox` oder `webkit` läuft der Test in anderen Browsern, nachdem `npx playwright-core install firefox webkit` sie geladen hat. Blockiert Windows diese Browser, hilft der Weg über Docker, der in `scripts/e2e/in-container.sh` steht.

Bei jeder Änderung auf GitHub laufen alle Prüfungen in Chrome, Firefox und WebKit. Nur wenn sie bestehen, wird die Seite veröffentlicht.

`npm run puzzles -- <Datei>` wählt die Taktikaufgaben neu aus der [Sammlung von Lichess](https://database.lichess.org/#puzzles) aus.

`npm test` bedient den Partieablauf auch in zufälliger Reihenfolge und prüft nach jedem Schritt, ob alle Regeln noch gelten. Die Umgebungsvariable `FUZZ_RUNS=1500` erhöht die Zahl der Durchläufe von 40 auf 1500.

| Ordner       | Inhalt                                                   |
| ------------ | -------------------------------------------------------- |
| `src/core`   | Regeln, Notation, Uhr und Bewertung, ohne Browserzugriff |
| `src/engine` | Anbindung von Stockfish und Spielstufen                  |
| `src/app`    | Partieablauf, Trainer, Auswertung, Speichern             |
| `src/scene`  | 3D-Brett                                                 |
| `src/ui`     | Oberfläche und 2D-Brett                                  |

Der Inhalt von `dist/` läuft auf jedem Webserver. Ganze Partien wertet Stockfish überall auf mehreren Prozessorkernen aus. Für die laufende Analyse und die Stufen 10 und 11 nutzt es sie nur, wenn der Server die Header `Cross-Origin-Opener-Policy: same-origin` und `Cross-Origin-Embedder-Policy: require-corp` sendet. Sonst rechnet die kompakte Ausgabe auf einem Kern.

## Grenzen

- Keine Partien über das Internet
- Oberfläche nur auf Deutsch, Eröffnungsnamen nur auf Englisch
- Die volle Ausgabe von Stockfish lädt rund 94 MB. In 100 Partien mit verkürzter Bedenkzeit holte sie 56,5 % der Punkte gegen die kompakte
- Die Endspieldatenbank braucht eine Internetverbindung
- Blockierte Stellungen werden nur erkannt, wenn außer Königen und Bauern nichts auf dem Brett steht
- Handyformat und Fingerbedienung sind nur im simulierten Browser geprüft, nicht auf echten Geräten

## Lizenz

[GPL-3.0](LICENSE), weil Stockfish unter dieser Lizenz steht.

| Bestandteil                                                      | Urheber                                | Lizenz             |
| ---------------------------------------------------------------- | -------------------------------------- | ------------------ |
| [Stockfish.js](https://github.com/nmrugg/stockfish.js)           | Stockfish-Team, Nathan Rugg, Chess.com | GPL-3.0            |
| 2D-Figuren                                                       | Colin M.L. Burnett                     | GPL-2.0 oder neuer |
| [Eröffnungsnamen](https://github.com/lichess-org/chess-openings) | Lichess                                | CC0                |
| [Taktikaufgaben](https://database.lichess.org/#puzzles)          | Lichess                                | CC0                |
| [Three.js](https://threejs.org)                                  | Three.js-Autoren                       | MIT                |

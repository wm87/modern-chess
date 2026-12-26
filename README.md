<div align="center">

<img src="public/favicon.svg" width="72" height="72" alt="">

# Modern Chess

**Schach als 3D-Brett im Browser. Gegen Stockfish in elf Stufen oder zu zweit am selben Gerät.**

[![Testen und veröffentlichen](https://github.com/wm87/modern-chess/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wm87/modern-chess/actions/workflows/ci.yml)
[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL_2-000000?logo=threedotjs&logoColor=white)](src/scene/viewport.ts)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](vite.config.ts)
[![Lizenz: GPL-3.0](https://img.shields.io/badge/Lizenz-GPL--3.0-1F5FD0)](LICENSE)

### [▶ Jetzt spielen](https://wm87.github.io/modern-chess/)

Kostenlos · ohne Anmeldung · ohne Werbung

[![Schachbrett in 3D mitten in einer Partie: Pfeile zeigen die besten Züge, rechts stehen Varianten und Zugliste](assets/screenshot.png)](https://wm87.github.io/modern-chess/)

</div>

Ein Brett aus Nussbaum, Figuren zum Anfassen und ein Gegner, der sich vom Einsteiger bis Stockfish 19 steigert. Beim Lernen helfen ein Trainer, der vor groben Fehlern warnt, 9152 Taktikaufgaben und eine Auswertung ganzer Partien. Gerechnet wird auf dem eigenen Gerät. Zum Start lädt das Spiel komprimiert rund 1,5 MB, das meiste davon ist Stockfish.

> [!NOTE]
> Partien über das Internet gibt es nicht. Auf der Webseite rechnet Stockfish außerdem etwas schwächer als auf dem eigenen Rechner. Warum, steht unter [Grenzen](#grenzen).

**Inhalt:** [Schnellstart](#schnellstart) · [Bedienung](#bedienung) · [Funktionen](#funktionen) · [Computergegner](#computergegner) · [Regeln](#regeln) · [Architektur](#architektur) · [Entwicklung](#entwicklung) · [Veröffentlichen](#veröffentlichen) · [Datenschutz](#datenschutz) · [Grenzen](#grenzen) · [Lizenz](#lizenz)

## Schnellstart

Zum Spielen genügt der Browser: **<https://wm87.github.io/modern-chess/>**

Auf dem eigenen Rechner läuft es mit Node.js ab Version 24:

```bash
git clone https://github.com/wm87/modern-chess.git
cd modern-chess
npm ci
npm start
```

Unter Windows genügt danach ein Doppelklick auf `start.cmd`.

Das Spiel öffnet sich unter **<http://127.0.0.1:5175>**. Vor dem ersten Start und nach Änderungen am Code wird es automatisch gebaut. Ein Doppelklick auf `index.html` genügt nicht, weil Vite den Code erst übersetzen muss.

## Bedienung

1. „Neue Partie“ drücken und Gegner, Spielstärke und Bedenkzeit wählen.
2. Eine Figur wählen, dann eines der markierten Felder.
3. Nach der Partie „Auswerten“ drücken und nachsehen, wo mehr drin war.

| Eingabe  | Figur ziehen                                | Zurücknehmen                                   | Kamera                                             |
| -------- | ------------------------------------------- | ---------------------------------------------- | -------------------------------------------------- |
| Maus     | Figur und Ziel anklicken oder Figur ziehen  | „Zurücknehmen“                                 | neben den Figuren ziehen dreht, Mausrad zoomt      |
| Finger   | Figur und Ziel antippen oder Figur ziehen   | „Zurücknehmen“                                 | neben den Figuren ziehen dreht, zwei Finger zoomen |
| Tastatur | Pfeiltasten auf dem Brett, <kbd>Enter</kbd> | <kbd>U</kbd> oder <kbd>Strg</kbd>+<kbd>Z</kbd> | „Kamera zurücksetzen“ im Kopf                      |

| Taste                                                       | Wirkung                                                      |
| ----------------------------------------------------------- | ------------------------------------------------------------ |
| <kbd>N</kbd> / <kbd>T</kbd>                                 | neue Partie / Taktikaufgaben und zurück                      |
| <kbd>H</kbd> / <kbd>D</kbd>                                 | Tipp / Was droht?                                            |
| <kbd>A</kbd> / <kbd>B</kbd>                                 | Analyse / Analysebrett                                       |
| <kbd>F</kbd> / <kbd>V</kbd>                                 | Brett drehen / zwischen 2D und 3D wechseln                   |
| <kbd>←</kbd> <kbd>→</kbd> / <kbd>Pos1</kbd> <kbd>Ende</kbd> | Zug für Zug blättern / zum Anfang und zur aktuellen Stellung |
| <kbd>Esc</kbd>                                              | Auswahl aufheben                                             |

## Funktionen

**Ein Brett zum Drehen**

Die Kamera lässt sich frei um das Brett bewegen, ein Klick wählt immer die Figur, die man sieht. Wer es klassisch mag, schaltet auf das 2D-Brett um. Beide gibt es in vier Farben.

**Die nächsten besten Züge**

Die Analyse zeigt bis zu fünf Varianten mit Bewertung und zeichnet die besten Züge als Pfeile auf das Brett. Jeder Zug einer Variante ist anklickbar. Dazu nennt das Eröffnungsbuch bekannte Fortsetzungen, und „Was droht?“ verrät, was der Gegner am liebsten spielen würde.

**Ein Trainer, der rechtzeitig warnt**

Vor der Antwort des Computers prüft er den eigenen Zug. Bei einem groben Fehler nennt er einen besseren, und man entscheidet selbst, ob man zurücknimmt.

**9152 Taktikaufgaben**

Sie stammen aus echten Partien, sind nach 23 Themen sortiert und passen sich der eigenen Wertung an. Es zählt der erste Versuch. Tipp und Lösung gibt es trotzdem.

**Ganze Partien auswerten**

Genauigkeit für beide Seiten, eine Verlaufskurve und zu jedem schwächeren Zug die bessere Fortsetzung, in drei Gründlichkeiten.

**Eigene Varianten**

Auf dem Analysebrett lassen sich an jeder Stelle andere Züge ausprobieren, ohne die Partie zu verändern. Sie werden mitgespeichert und als PGN ausgegeben. PGN und FEN lassen sich auch laden.

**Weiterspielen, wo du aufgehört hast**

Jeder Zug wird im Browser gespeichert, mitsamt Uhr, Varianten und Statistik. Ein beschädigter Spielstand wird erkannt und verworfen, statt das Spiel lahmzulegen.

**Auch ohne 3D und ohne Maus**

Kann der Browser kein WebGL 2, erscheint das 2D-Brett mit denselben Funktionen. Jedes Feld hat eine Beschreibung für Vorleseprogramme, etwa „e2, weißer Bauer, ausgewählt“. Wer im System weniger Bewegung einstellt, bekommt keine Zuganimationen.

## Computergegner

| Stufe                      | Für wen          | So spielt er                                   |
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

Die Elo-Zahlen sind Einstellwerte von Stockfish und nicht an Menschen gemessen. Die Stufen 4 bis 9 beenden die Suche früh, damit sie auf jedem Gerät gleich spielen, und sind dadurch etwas schwächer, als die Zahl vermuten lässt. Der Code dazu steht in [`src/engine/levels.ts`](src/engine/levels.ts).

<details>
<summary><strong>So deutlich schlägt jede Stufe die nächstniedrigere</strong></summary>

<br>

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

Die Stufen 10 und 11 spielten dabei mit einem Zehntel ihrer Bedenkzeit und der kompakten Ausgabe von Stockfish. `npm run match -- 4 5 100` wiederholt eine solche Messung.

</details>

## Regeln

Es gelten die Regeln des Weltschachbunds FIDE. Zur Wahl stehen nur erlaubte Züge.

<details>
<summary><strong>Besondere Regeln und wie das Spiel sie umsetzt</strong></summary>

<br>

| Regel                                    | Im Spiel                                                                           |
| ---------------------------------------- | ---------------------------------------------------------------------------------- |
| Rochade                                  | König zwei Felder ziehen, in Schach960 auf den eigenen Turm                        |
| En passant                               | das Zielfeld ist markiert, solange der Zug erlaubt ist                             |
| Umwandlung                               | das Spiel fragt nach der Figur                                                     |
| Schachmatt und Patt                      | beenden die Partie mit einer Meldung auf dem Brett                                 |
| Dreifache Wiederholung und 50-Züge-Regel | Remis auf Wunsch, auch mit angekündigtem Zug; der Computer reklamiert selbst       |
| Fünffache Wiederholung und 75-Züge-Regel | Remis ohne Zutun                                                                   |
| Kein Matt mehr möglich                   | Remis bei zu wenig Material und bei blockierten Bauernstellungen                   |
| Zeit abgelaufen                          | verloren, außer der Gegner könnte gar nicht mehr matt setzen                       |
| Remisangebot                             | der Computer nimmt frühestens nach 15 Zügen an und nur, wenn er nicht besser steht |
| Schach960                                | alle 960 Startstellungen, zufällig oder nach Nummer                                |

</details>

## Architektur

Die Spielregeln wissen nichts vom Browser, und die 3D-Szene entscheidet nichts: Sie zeigt eine Stellung und meldet, welches Feld angeklickt wurde.

```mermaid
flowchart LR
  ui["<b>src/ui</b><br>Eingaben, Anzeige, Ton"]
  app["<b>src/app</b><br>Ablauf, Trainer, Aufgaben"]
  core["<b>src/core</b><br>Regeln, Notation, Uhr"]
  engine["<b>src/engine</b><br>Stockfish, Spielstufen"]
  scene["<b>src/scene</b><br>3D-Szene"]
  storage[("localStorage")]

  ui -->|"gewählter Zug"| app
  app -->|"neuer Zustand"| ui
  ui -->|"erlaubte Züge abfragen"| core
  app -->|"prüfen und ausführen"| core
  app -->|"Stellung"| engine
  engine -->|"Züge und Bewertung"| app
  ui -->|"Stellung und Pfeile"| scene
  scene -->|"angeklicktes Feld"| ui
  ui <-->|"Spielstand"| storage
```

- **Unveränderlicher Zustand:** Jeder Zug liefert eine neue Stellung, statt die alte zu ändern. Zurücknehmen und Blättern setzen nur eine frühere wieder ein.
- **Ein Regelwerk für alle:** Markierungen, Computerzüge und Aufgaben laufen durch [denselben Zuggenerator](src/core/moves.ts). Auch Stockfish kann nur spielen, was er erlaubt.
- **Abgeschirmter Kern:** ESLint verbietet in `src/core` den Zugriff auf `document`, `window` und `localStorage` sowie Importe aus Oberfläche, Ablauf und Engine.
- **Austauschbare Szene:** 2D- und 3D-Brett erfüllen dieselbe [Schnittstelle `Stage`](src/ui/stage.ts). Das 2D-Brett läuft immer mit, als Ersatz ohne WebGL und für Tastatur und Vorleseprogramme.
- **Mehrere Engines:** Beim Auswerten rechnen in der Voreinstellung bis zu acht gleichzeitig, jede an einer anderen Stellung.
- **Austauschbare Umgebung:** Engine, Uhrzeit und Zufall werden von außen übergeben. Tests können dadurch immer dieselben Partien spielen.

## Entwicklung

| Aufgabe                          | Befehl                       |
| -------------------------------- | ---------------------------- |
| Fertiges Spiel starten           | `npm start`                  |
| Entwicklungsserver starten       | `npm run dev`                |
| Format, Lint, Tests und Build    | `npm run check`              |
| Tests                            | `npm test`                   |
| Tests mit Abdeckung              | `npm run test:coverage`      |
| Spiel im Browser durchspielen    | `npm run test:e2e`           |
| Code prüfen                      | `npm run lint`               |
| Code formatieren                 | `npm run format`             |
| Fertige Seite nach `dist/` bauen | `npm run build`              |
| Zwei Spielstufen vergleichen     | `npm run match -- 4 5 100`   |
| Taktikaufgaben neu auswählen     | `npm run puzzles -- <Datei>` |

Die Tests vergleichen den Zuggenerator mit veröffentlichten Zugzahlen, auch für Schach960. Außerdem bedienen sie das Spiel in zufälliger Reihenfolge und prüfen nach jedem Schritt, ob alles noch zusammenpasst. `FUZZ_RUNS=1500` erhöht die Zahl dieser Durchläufe von 40 auf 1500.

`npm run test:e2e` braucht vorher einen Build und ein installiertes Chrome. `E2E_BROWSER=firefox` oder `webkit` wählt einen anderen Browser, den `npx playwright-core install firefox webkit` einmalig lädt. Blockiert Windows diese Browser, hilft der Weg über Docker in [`in-container.sh`](scripts/e2e/in-container.sh). Bei jedem Push auf `main` und jedem Pull Request laufen alle Prüfungen in der [CI](.github/workflows/ci.yml), der Browsertest in Chrome, Firefox und WebKit.

Fehler gefunden oder eine Idee? [Schreib ein Issue.](https://github.com/wm87/modern-chess/issues)

## Veröffentlichen

Nach jedem Push auf `main` stellt derselbe Workflow das Spiel auf GitHub Pages online. Schlägt eine Prüfung fehl, bleibt die bisherige Version stehen.

Für eine eigene Kopie:

1. Repository forken und unter _Settings → Pages → Source_ „GitHub Actions“ wählen.
2. Auf `main` pushen.

Der Inhalt von `dist/` läuft auch auf jedem anderen Webserver, selbst in einem Unterordner. Volle Stärke erreicht Stockfish nur, wenn der Server diese beiden Header sendet:

```text
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

## Datenschutz

- Spielstand, Statistik und Einstellungen bleiben im Speicher des Browsers und verlassen das Gerät nicht
- Keine Cookies, keine Nutzungsanalyse, keine fremden Schriften
- Nur wer die Endspieldatenbank einschaltet, sendet in der Analyse Stellungen mit höchstens 7 Figuren an den Server von Lichess; ab Werk ist sie aus
- Die veröffentlichte Seite liegt bei GitHub Pages; für den Abruf gilt die [Datenschutzerklärung von GitHub](https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement)

## Grenzen

- **Ein Gerät für alle:** Partien über das Internet gibt es nicht, dafür wäre ein Server nötig.
- **Webseite schwächer als lokal:** GitHub Pages sendet die nötigen Header nicht. Dort spielt Stockfish in der kompakten Ausgabe und rechnet an einem Zug nur auf einem Kern. Lokal nutzen die Stufen 10 und 11 mehrere Kerne und die volle Ausgabe mit 94 MB.
- **Blockierte Stellungen:** Als Remis erkannt werden sie nur, wenn außer Königen und Bauern nichts auf dem Brett steht.
- **Ein Browser, ein Gedächtnis:** Spielstände wandern nicht auf andere Geräte.
- **Handys:** Layout und Fingerbedienung sind nur im simulierten Browser getestet, nicht auf echten Geräten.
- **Eine Sprache:** Die Oberfläche gibt es nur auf Deutsch, die Eröffnungsnamen nur auf Englisch.

## Lizenz

[GPL-3.0](LICENSE), weil Stockfish unter dieser Lizenz steht: Nutzen, ändern und weitergeben ist erlaubt, solange der Quellcode offen und die Lizenz dieselbe bleibt.

| Bestandteil                                                      | Urheber                                | Lizenz             |
| ---------------------------------------------------------------- | -------------------------------------- | ------------------ |
| [Stockfish.js](https://github.com/nmrugg/stockfish.js)           | Stockfish-Team, Nathan Rugg, Chess.com | GPL-3.0            |
| 2D-Figuren                                                       | Colin M.L. Burnett                     | GPL-2.0 oder neuer |
| [Eröffnungsnamen](https://github.com/lichess-org/chess-openings) | Lichess                                | CC0                |
| [Taktikaufgaben](https://database.lichess.org/#puzzles)          | Lichess                                | CC0                |
| [Three.js](https://threejs.org)                                  | Three.js-Autoren                       | MIT                |

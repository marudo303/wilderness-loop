# Wilderness Loop 3.0 — Phase 5 erweiterte Recherche-Vorschau

**Entwicklungsstand, noch nicht veröffentlichen.** Entwicklungsstand mit recherchierter Winterbibliothek; noch kein Release.

## Starten
- `python -m http.server 8000` im Projektordner; danach `http://localhost:8000/` öffnen. Alternativ auf einem separaten GitHub-Pages-Testprojekt veröffentlichen.
- `index.html` ist die Editionsauswahl, `player.html?edition=original` die alte Sammlung mit gemeinsamem Player, `player.html?edition=christmas` die recherchierte Winterbibliothek.
- Internet und YouTube-Einbettungsfreigabe sind für echte Wiedergabe erforderlich.

## Daten und Architektur
- `playlists/original.js`: alle 75 Standardclips (36.000 s), frühere Standardlisten und Ersatzquellen unverändert aus V2.2.
- `playlists/christmas.js`: 11 Kategorien mit vereinbarten Gewichten; 106 recherchierte, noch nicht im echten Player geprüfte Ausschnitte.
- `js/player.js`: bestehender Player, für die beiden Konfigurationen geöffnet; Football-Test bleibt nur im Original sichtbar.
- `js/storage.js`: Original nutzt genau die bisherigen sechs Schlüssel. Weihnachtsdaten haben eigene Schlüssel; keine Übernahme aus der alten Sammlung.
- `js/editions.js`: Editionsauswahl, Beschriftungen, Kategorien.
- `themes/`: Basisdesign und vorläufige Weihnachtsvarianten; finales Design folgt.

## Sicherheit
Originale Quellversion: Commit `568ffa4e7cf7aaa8fd262b325f976b5ed906f64e`, `index.html` Git-Blob `6800db471cc22229d78145244c39f0d57f7ae91f`. Die separate Backup-ZIP enthält beide Originaldateien bytegenau. Keine Änderungen wurden auf GitHub vorgenommen.

Lokale Playlistdaten sind nicht im Git-Repository gespeichert. Bei gleichem Browserprofil und gleicher Web-Origin bleiben sie verfügbar; eine separate Testdomain hat eigenen Speicher. Vor Veröffentlichung bei Bedarf zusätzlich das alte JSON-Backup exportieren. Die alte automatische Migration unveränderter V2.0/V2.1-Standardlisten auf V2.2 bleibt bestehen.

## Nächste Phasen
Echte Wiedergabetests in Firefox, Sichtprüfung und Anpassung der Zeitfenster; anschließend Veröffentlichung. Höher aufgelöste Bildassets bleiben optional.

## Phase 2 – Design-Vorschau

Die Startseite und die Northern Christmas-Oberfläche enthalten jetzt lokale WebP- und SVG-Assets. Der Weihnachtsplayer steht optisch zuerst; die bisherige Bedienlogik ist unverändert. Damals war die Weihnachtsbibliothek noch leer. Für die lokale Vorschau: `python -m http.server 8000` im Projektordner, dann `http://localhost:8000`. Erst nach erfolgreichem realem Wiedergabetest produktiv veröffentlichen.

## Phase 3 – Player und Bedienung
- Player zuerst; Playlist/Clipbibliothek, Editor, Einstellungen und Quellen & Tests als getrennt ein-/ausklappbare Bereiche.
- Kategorien je Edition anklickbar, inklusive aktiver Spielzeit. Eine Änderung beendet die laufende Wiedergabe; START beginnt die neue Auswahl. Manuelles Auswählen eines Clips aktiviert dessen Kategorie wieder.
- Smart Mix verteilt alle aktiven Clips gewichtet und ohne Wiederholung desselben Ausschnitts innerhalb eines Durchlaufs. Die Gesamtkategorieanteile eines vollständigen Durchlaufs werden durch das Ausgangsmaterial bestimmt.
- Source Check prüft jede eindeutige aktive Video-ID am ersten ausgewählten Zeitfenster, mit 3 Sekunden Zeitfortschritt als Erfolg. Zeitlimit 25 Sekunden je Quelle; Abbruch möglich. Ergebnisse im JSON-Testbericht. Dies ist keine Lizenzprüfung und keine Garantie für alle Ausschnitte. Football-Test der Originaledition bleibt separat erhalten.
- Watchdog (standardmäßig aktiv): bei 25 Sekunden ohne beobachteten Fortschritt während laufender bzw. startender Wiedergabe wird ein Fehler behandelt; manuelle Pause bleibt unberührt. Bei durchgehend fehlgeschlagenen Clips endet der Durchlauf. Einstellbar.
- TV-Modus: eigene Bedienleiste blendet sich nach 4,5 Sekunden aus und lässt sich über den kleinen Pfeil wieder öffnen; YouTube-eigene UI bleibt unverändert. Browser-Vollbild hängt vom Gerät ab.
- In Phase 3 waren keine Winter-Links integriert, keine Änderung auf GitHub. Phase 4 ergänzt die Inhalte; bei einer zuvor im Browser gespeicherten Test-Winterbibliothek muss der neue Standard ggf. einmal geladen werden (eigene Clips vorher sichern).
- Tests: `node tests/phase1.cjs`; optional `python tests/phase3_browser.py` mit Python-Playwright und Chromium unter `/usr/bin/chromium`. Browser-Test setzt Assets inline und simuliert YouTube sowie lokalen Speicher. Keine Verbindung zu YouTube.



# Northern Christmas – Phase 5 / erweiterte Recherche-Vorschau

Stand 30.11.2026. **106 Ausschnitte, 78 unterschiedliche Video-IDs, 10:23:59 geplante Laufzeit.** Zuwachs: 33 Ausschnitte, 28 neue IDs, 3:33:35. Alle bisherigen Clips wurden erhalten und neue zwischen die bisherigen positioniert. Keine überlappenden Zeitfenster je ID; keine Videodateien heruntergeladen.

- 7:59:44 mit öffentlich dokumentierten Kapiteln, Ortszeitmarken oder Gesamtlängen (teilweise nur Angaben zu einer Produzentenfassung; konkrete Szenen und Länge der YouTube-Fassung nicht bestätigt).
- 2:24:15 vorläufige Testfenster ohne gesicherte Laufzeit.
- Keine Einbettung im echten YouTube-Player verifiziert. Links auf YouTube-Videos; Belegseiten können Drittanbieter sein. Keine vollständige Sichtung; Qualität, tatsächlicher Schnitt, Rechteinhaber und geographische Zuordnung teilweise offen. Mögliche Moderation, Jagdszenen oder Produktwerbung vor dem Weihnachtskaffee prüfen.
- Keine NHL-/NFL-Übertragungen; zusätzlich lokale Pond-Hockey-Quellen und Ski-POV. Keine TV-Serie Ice Road Truckers.
- Originalplaylist und bisherige Speicher-Keys unverändert. Bei bereits gespeicherter Winterbibliothek bleibt diese erhalten; neuer Standard über „Winter-Standard laden“ (vorher Backup bei eigenen Änderungen).

| Kategorie | Clips | Geplant | Ziel (Min.) |
|---|---:|---:|---:|
| wilderness | 18 | 1:59:09 | 120 |
| christmas | 11 | 1:29:41 | 90 |
| aurora | 8 | 0:58:11 | 60 |
| wildlife | 12 | 0:56:39 | 60 |
| trucking | 14 | 1:00:14 | 60 |
| adventure | 13 | 0:56:40 | 60 |
| sports | 8 | 0:32:00 | 30 |
| cabin | 5 | 0:45:00 | 30 |
| railroads | 4 | 0:40:00 | 30 |
| offroad | 6 | 0:44:00 | 30 |
| forestry | 7 | 0:22:25 | 30 |

Die Anteile sind nicht exakt nach Ziel verteilt. Keine künstliche Verlängerung statischer Szenen oder Wiederholungen zum Erreichen von exakt zehn Stunden. Nordamerikanische Quellen wurden in dieser Runde stärker berücksichtigt. Nach geplanter Laufzeit rund 47 % nordische Länder, 50 % Nordamerika, 3 % andere/unklar. Die Geozuordnung ist eine redaktionelle Schätzung.

## Test und Veröffentlichung

Lokaler Entwicklungsstand, nicht veröffentlicht. `ERGAENZUNGEN.csv` enthält nur die neue Recherche, `RECHERCHE.csv` sämtliche Links und Zeitmarken. Über eine HTTP(S)-Seite bereitstellen (z. B. GitHub Pages), Christmas wählen, Info → Quellencheck. Nicht über file:// testen. Testbericht exportieren; Sichtprüfung der vorläufigen Ausschnitte. Fehler 101/150 sind Einbettungssperren, Fehler 153 kann auf fehlenden Referrer hindeuten. Einbetten ist nicht gleichbedeutend mit freier Lizenz.

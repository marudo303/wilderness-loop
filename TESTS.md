# Phase 1 – Prüfprotokoll

- PASS: Zwei Editionslinks vorhanden
- PASS: Original: 75 Clips, 64 Quellen, 10 Stunden
- PASS: Original: fünf Kategorien und unveränderter Football-Test
- PASS: Original: Start mit Zeitmarken und stumm (Mock)
- PASS: Original: Clipwechsel (Mock)
- PASS: Original: Bewertung nutzt bestehenden Speicherkey
- PASS: Original: eigene Clips und Einstellungen übernommen
- PASS: Winter: leer und 11 Kategorien
- PASS: Winter: eigener Theme-Selektor und kein Football-Test
- PASS: Winter: leere Bibliothek lädt kein YouTube
- PASS: Winter: Editor und getrennter Speicher
- PASS: Winter: Fehler 150 überspringt Quelle ohne Football-Ersatz (Mock)
- PASS: Winter: getrennte Bewertungen und Fehlerprotokoll
- PASS: Winter: eigene Sammlung bleibt nach Neuladen
- PASS: Winter: Reset betrifft nur eigene Sammlung
- PASS: Ungültige Edition fällt auf Original zurück
- PASS: Alle verlinkten Skripte und CSS-Dateien existieren

Ausführung: Node.js, simulierte DOM- und YouTube-API, ohne Netzwerk. JavaScript-Syntax separat mit node --check geprüft. Ein Chromium-Test war wegen der Laufzeitumgebungsrichtlinie (ERR_BLOCKED_BY_ADMINISTRATOR) nicht möglich. Echte Wiedergabe, Einbettbarkeit, Firefox-Addon, Vollbild am Fernseher und finale Grafiken noch nicht geprüft.

## Phase 2 – zusätzliche Prüfungen

- PASS: Alle 17 Phase-1-Tests erneut ausgeführt.
- PASS: Player-Engine, Speicherlogik und beide Playlistdateien bytegenau unverändert.
- PASS: Alle lokalen Asset-, CSS- und Skriptpfade vorhanden; SVG-Dateien sind gültiges XML.
- PASS: JavaScript-Syntaxprüfung (Node).
- Browser-Vorschau: Chromium mit inline eingebetteten lokalen Projektdateien, 1440 × 900 und 390 × 844; keine JavaScript-Fehler gemeldet. Beide Designs gerendert. Die normale HTTP-Navigation wurde durch die Laufzeitumgebungsrichtlinie blockiert. Die Screenshots sind daher eine gerenderte Designvorschau, kein vollständiger Navigationstest.
- Offen: echte YouTube-Wiedergabe, endgültiges TV-Layout, höher aufgelöste Bilddateien, interaktive Kategoriefilter und Weihnachtsplaylist.

## Phase 3 – zusätzliche Prüfungen

17 bestehende Node-Tests erneut erfolgreich. 18 zusätzliche Chromium-Prüfungen mit simulierter YouTube-API, inline geladenen Projektdateien und simuliertem Browserspeicher:

- PASS: Player im Mittelpunkt, Verwaltungsbereiche initial geschlossen
- PASS: Playlist und Clipbibliothek ausklappbar
- PASS: Playlist wieder verborgen
- PASS: Einstellungen ausklappbar
- PASS: Kategorie deaktiviert und gespeichert
- PASS: Gefilterte Wiedergabe lädt nur aktive Kategorie
- PASS: Manuelle Pause bleibt vom Watchdog unberührt
- PASS: Watchdog stoppt vollständig gescheiterten Durchlauf
- PASS: Quellenprüfung erkennt Zeitfortschritt
- PASS: Quellenprüfung meldet Sperre 150
- PASS: Quellenprüfung abbrechbar
- PASS: Smart Mix spielt alle drei unterschiedlichen Testclips ohne Wiederholung
- PASS: TV-Modus blendet eigene Bedienelemente nach 4,5 s aus
- PASS: TV-Bedienung wieder einblendbar
- PASS: TV-Modus lässt sich schließen
- PASS: Original zeigt 75 Clips und fünf Filter
- PASS: Mobil kein horizontaler Überlauf bei 390 × 844
- PASS: Keine JavaScript-Fehler

Testcode in `tests/phase3_browser.py`. Die drei Test-ID-Beispiele existieren ausschließlich im Test, nicht in der Winterbibliothek. Die reale YouTube-API, Firefox-Addon, Wiedergabe am Fernseher und echte GitHub-Pages-Navigation sind weiterhin nicht geprüft. Die grafischen Assets stammen weiterhin aus Phase 2.

## Phase 4 – Recherche-Vorschau (30.11.2026)
- Node.js: 18 Prüfungen bestanden, einschließlich neuem Winterstandard (73 Ausschnitte, 50 IDs, 6:50:24) und Reset ohne Änderung der Originalbibliothek.
- Chromium/Playwright: 18 Prüfungen bestanden. Für die Bedienungs- und Fehlerprüfungen wird eine leere Winterbibliothek als isolierte Testfixture verwendet. YouTube-Schnittstelle simuliert; keine Netzwerkanfragen.
- Kein realer YouTube-/Firefox-Wiedergabetest. Quellen und Zeitfenster siehe RECHERCHE.csv.

## Phase 5 – erweiterte Recherche
- Node.js: 18 Prüfungen bestanden, inkl. neuer Winterstandard 106 Clips, 78 IDs, 10:23:59.
- Chromium/Playwright: 18 Prüfungen bestanden, simulierte YouTube-API.
- Syntaxprüfung aller JS-Dateien erfolgreich.
- Datenprüfung: gültiges ID-Format, positive Zeitfenster, keine Überlappungen, bisherige 73 Ausschnitte unverändert in relativer Reihenfolge.
- Originalplaylist, Player-Engine, Speicherlogik, Player-HTML, Themes und sämtliche Assets bytegenau unverändert gegenüber Phase 4.
- Offen: echte Einbettung, Laufzeiten der tatsächlichen YouTube-Fassungen, Sichtung und Firefox-/TV-Praxistest.

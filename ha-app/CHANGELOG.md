# Änderungen

## 0.13.1

- **P3C/H3C mit zusätzlichem AMS am ersten Druckkopf**: Druckkopf 1 zeigt jetzt das angeschlossene AMS mit den Farben seiner Plätze, der gerade aktive Platz ist markiert. Die übrigen Druckköpfe nennen ihren Platz im AMS 3P/3H (z.B. B3) statt fälschlich im kleinen AMS.
- **Extern** ist der externe Spulenhalter. Meldet der Drucker dort nur eine Kopie des gerade benutzten AMS-Platzes, wird die Zeile nicht mehr angezeigt.
- Die Druckkopf-Karten brechen um, damit Filamentname und Details lesbar bleiben.

## 0.13.0

- **Bambu H3C**: Das Hotend-Rack wird angezeigt. Jeder Druckkopf zeigt Platz, Zustand (eingesetzt oder im Rack), Düse, Filament, Restmenge, Temperatur und Betriebsstunden. Das AMS 3H wird wie ein normales AMS erkannt (mit allen Plätzen) und lässt sich mit Spulen verknüpfen.
- **AMS Temperatur, Luftfeuchte und Trocknung**: Beim AMS 3H zeigt der Drucker jetzt, ob die Trocknung läuft und wie lange noch; dazu Temperatur und Luftfeuchte je Zone.
- Jeder Druckkopf nennt den AMS-Platz (z.B. A4), aus dem er sein Filament bekommt – dort ist die Spule verknüpft.

## 0.12.3

- **Bambu P3C**: Die Solltemperatur des Druckbetts wird jetzt erkannt (dort heißt die Entität „Zieltemperatur vom Druckbett“).

## 0.12.2

- **AMS 3P** (neue Bambu-Drucker): Die Plätze heißen jetzt A1, A2 … statt C1, C2 …, weil die „3“ im
  Gerätenamen nicht mehr als AMS-Nummer gilt.
- Plätze, deren Spule der Drucker noch nicht erkannt hat (Anzeige „?“), erscheinen ohne Namen und
  ohne schwarzen Farbpunkt.

## 0.12.1

- Ersatzteile haben ein Feld **Ausführung** (z.B. „gehärtet“, „0,6 mm“). Es steht neben dem Namen
  und überall, wo das Teil vorkommt, auch in den Wartungsnachrichten.
- **Kopieren** bei jedem Ersatzteil: legt ein neues Teil mit denselben Angaben an (ohne Bestand).
- **Notizen** stehen jetzt direkt auf der Teilekarte; die Suche findet auch Text aus Ausführung und
  Notizen.

## 0.12.0

- Ersatzteile haben jetzt **Kategorien** (Hotend, Düsen, Extruder, Filamentführung, AMS / MMU,
  Druckbett, Achsen & Führungen, Antrieb & Motoren, Kühlung, Elektronik, Steuerung, Gehäuse,
  Wartung & Verbrauchsmaterial, Sonstiges). Unter Einstellungen → Ersatzteile & Wartung lassen sie
  sich umbenennen, sortieren, löschen und eigene anlegen. Bestehende Teile werden nach dem Namen
  zugeordnet, neue bekommen die Kategorie vorgeschlagen.
- Ersatzteil-Seite: **Suche** nach dem Namen, Sortierung nach Kategorie oder Hersteller, Abschnitte
  lassen sich **zusammenklappen**.
- Backup: eigener Bereich **Ersatzteile** (bisher bei „Drucker“; ältere Backups enthalten sie weiter).
- Klipper mit MMU: Ohne Haken bei „Mit AMS bzw. MMU“ gibt es wieder nur den einen Platz „Spule“.
  Die Anzahl Slots geht nur noch von 1 bis 24, und die MMU-Anzeige zeigt, woher die Anzahl kommt.

## 0.11.1

- Neues Ersatzteil: Der Hersteller des Teils zeigt gleich dessen Druckermodelle zum Antippen –
  kein zweites Mal Hersteller wählen. Modelle anderer Hersteller lassen sich darunter dazuwählen.
- Fehlt der Hersteller noch, lassen sich Hersteller und Modell direkt beim Ersatzteil anlegen.
- Behoben: Ein Klick neben die Modell-Chips schaltete den ersten Chip um.

## 0.11.0

- Neu: **Druckermodelle** unter Einstellungen – eine Liste je Hersteller, schon mit gängigen Modellen
  von Bambu Lab, Prusa, Anycubic, Creality, Elegoo, QIDI, Flashforge und weiteren, selbst erweiterbar.
- Im Druckerformular erst den Hersteller wählen, dann erscheinen nur dessen Modelle. Beim Verknüpfen
  mit Home Assistant wird das Modell automatisch gewählt. Bestehende Drucker sind schon zugeordnet.
- Ersatzteile passen jetzt zu **mehreren Modellen**; die Ersatzteil-Seite lässt sich nach Modell
  filtern, und beim Wartungspunkt stehen die passenden Teile oben.
- Wartungsnachrichten an **mehrere Ziele** und auch per **Telegram** (wenn die Telegram-Integration in
  Home Assistant eingerichtet ist). Text aus einer Vorlage oder selbst geschrieben, mit Vorschau.
- Optional eine **Erinnerung** alle paar Tage, solange eine Wartung fällig ist.
- Das bisher gewählte Handy bleibt als Ziel erhalten.

## 0.10.0

- Klipper mit **MMU** (z.B. Happy Hare): ein Platz je Gate statt nur einer Spule. Die Gates kommen aus
  den Filamentsensoren von Moonraker, oder du gibst die Anzahl Slots im Druckerformular an.
- Optional eine **Zusatz-Entity** am Drucker (z.B. REST-Sensor auf Happy Hares `mmu`-Objekt): dann
  zeigt Druckwerk Material, Farbe und Name je Gate, „Übernehmen“ legt die Spule im Bestand an, und
  der Verbrauch wird nach Druckzeit auf die Gates aufgeteilt.
- Ohne Zusatz-Entity weiß Druckwerk nicht, welches Gate gedruckt hat, und bucht nur ab, wenn genau
  einem Gate eine Spule zugeordnet ist.
- Bei Klipper-Druckern heißt es jetzt „MMU“ statt „AMS“.

## 0.9.0

- Neu: **Ersatzteile & Wartung** (unter Einstellungen einschalten). Ersatzteile mit Hersteller,
  Artikelnummer, Shop-Link, Preis, Lagerbestand und Mindestbestand – auch im Lager an ihrem Platz.
- Jeder Drucker bekommt einen Wartungsplan: Punkte zum Tauschen, Reinigen, Schmieren oder Prüfen,
  fällig nach Betriebsstunden und/oder Monaten. Die Betriebsstunden kommen bei Bambu-Druckern aus
  „Gesamtnutzung“, bei Klipper aus der Gesamtdruckzeit; ohne Home Assistant trägst du sie selbst ein.
- Vorwarnung (Standard 300 h bzw. 14 Tage vorher) auf der Druckerkarte und in der Übersicht unter
  „Wartung fällig“, mit den benötigten Teilen und ihrem Lagerstand.
- „Wartung erledigt“ setzt die Zähler zurück, bucht getauschte Teile vom Lager ab und schreibt ins
  Wartungsprotokoll; die letzte Wartung lässt sich rückgängig machen.
- Für P1S/P1P gibt es eine Vorlage nach Bambus Wartungsempfehlung: Stangen monatlich reinigen,
  Z-Spindeln alle drei Monate fetten usw. Punkte, die Bambu nach Rollen oder Zustand empfiehlt
  (Schneidklinge, PTFE-Schlauch, Hotend …), bekommen beim Übernehmen dein eigenes Intervall.
- Optional eine Push-Nachricht über die Companion App, wenn eine Wartung bald bzw. jetzt fällig ist.

## 0.8.4

- Spulen-Auswahl am AMS-Slot nennt den Lagerplatz jeder Spule, bzw. in welchem Slot sie schon steckt.
- Unter einer zugeordneten Spule steht ihr Lagerplatz – so weißt du beim Wechseln, wohin sie zurückgehört.
- Lager: jede Spule zeigt ihr Finish (Basic, Matt …) und, wenn sie in Verwendung ist,
  in welchem Drucker und Slot sie gerade steckt.

## 0.8.3

- Spulen-Auswahl am AMS-Slot zeigt nur Spulen mit Typ, Hersteller und Finish aus dem Slot
  („Bambu PETG Basic“ → Bambu Lab, PETG, Normal), die ähnlichste Farbe zuerst.
- Die Auswahl nennt das Finish jeder Spule; „Alle Spulen anzeigen“ holt den restlichen Bestand dazu.

## 0.8.2

- Neuer Drucker: Die Auswahl des Home-Assistant-Geräts füllt Name und Modell vor
  (z.B. „the_one“ / „Bambu Lab P1S“). Eingetippte Werte bleiben stehen.

## 0.8.1

- Nach einer abgelaufenen HA-Sitzung (Tab lange im Hintergrund) erscheint kein leeres
  „401: Unauthorized“ mehr; Druckwerk lädt die Daten weiter, sobald HA die Sitzung erneuert.

## 0.8.0

- Backup nach Bereichen: beim Sichern und Einspielen lassen sich Projekte, Kunden, Team,
  Filament, Lager, Drucker, Firmendaten und Einstellungen einzeln wählen.
- Vor dem Einspielen zeigt Druckwerk, was im Backup steckt.

## 0.7.2

- „Gleiche Spule nochmal anlegen“ kopiert die AMS-Zuordnung nicht mehr mit.
  Doppelte Zuordnungen werden aufgelöst (die zuerst angelegte Spule bleibt im Slot).

## 0.7.1

- Das Backup-ZIP lässt sich im Windows-Explorer entpacken (Fehler 0x80004005 behoben).

## 0.7.0

- Klipper-Drucker über die Integration „Moonraker“: Status, Fortschritt, Restzeit, Schichten,
  Temperaturen, Vorschaubild, Pause/Fortsetzen/Abbrechen und Geschwindigkeit in Prozent.
- Platz „Spule im Drucker“: der Verbrauch in Metern wird in Gramm umgerechnet und abgebucht.
- Drucker-Seite am Handy nicht mehr breiter als der Bildschirm.

## 0.6.1

- Scannen in der Home-Assistant-App: Live-Scanner statt Foto (Fotos öffnen dort nur die Galerie).
- Bei einem neuen Barcode wird der Aufdruck daneben gleich mitgelesen.

## 0.6.0

- „Filament wird knapp“ nach Sorten, wahlweise je Hersteller und Farbe oder nur je Farbe.
- Mindestmenge je Filamenttyp (Vorgabe 200 g) und eigene Menge je Sorte.
- Herstellerliste mit einheitlicher Schreibweise; neue Typen PCTG, PVB, PP, TPE.
- Backup: alle Daten und Dateien als ZIP herunterladen und wieder einspielen.

## 0.5.2

- Handy: Kanban-Spalten 72 % breit, ruhigeres Scrollen beim Ziehen, „Mehr“-Menü in der unteren Leiste.
- Kostenvergleich der Drucker passt ohne seitliches Scrollen.

## 0.5.1

- Verkaufspreis folgt automatisch den Gesamtkosten plus Aufschlag, bis du selbst einen einträgst.
- PDF: die eigene Adresse steht nicht mehr doppelt.

## 0.5.0

- Angebot/Rechnung listen Filament, Druckzeit und alle Zusatzkosten einzeln auf
  (umschaltbar auf eine Pauschalposition).
- Zusatzkosten-Kategorien mit Einheit und Standardpreis in den Einstellungen.
- PDFs und Rechnungsfotos öffnen in der App (kein 401 mehr in der HA-App am Handy).
- Projekt speichern lässt das Fenster offen.
- Zahlenfelder lassen sich leeren und neu tippen.

## 0.4.0

- „Sorte bearbeiten“ ändert Preis, Farbe, Hersteller, Finish usw. für alle Spulen einer Sorte.
- Aufschlag in Prozent und UID-Nummer je Projekt und je Angebot/Rechnung.

## 0.3.0

- Lagerplätze für Spulen, Angebote und Rechnungen als PDF.

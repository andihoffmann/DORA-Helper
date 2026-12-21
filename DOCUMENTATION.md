# DORA Lib4ri Assistant

The **DORA Lib4ri Assistant** is a powerful browser extension designed to streamline the workflow for editing metadata in the DORA repository (Lib4ri). It provides automated metadata fetching, intelligent form validation, PDF analysis, and an integrated keyword manager.

---

## Installation

1.  **Download**: Get the latest `.xpi` file (for Firefox) or the unpacked extension folder (for Chrome/Edge).
2.  **Firefox**:
    *   Drag and drop the `.xpi` file into any open browser window.
    *   Alternatively, go to `about:addons`, click the gear icon, and select **"Install Add-on From File..."**.
3.  **Chrome/Edge**:
    *   Go to `chrome://extensions`.
    *   Enable **"Developer mode"** (toggle in the top right).
    *   Click **"Load unpacked"** and select the extension folder.

---

## Core Features

### 1. Metadata Auto-Fetch & Cross-Check
When an edit page is opened in DORA, the assistant automatically scans for a DOI and fetches data from **Crossref**, **Unpaywall**, **Scopus**, and **DOAJ**.

![Metadata Auto-Fetch Result Box](./images/metadata_autofetch_ui.png)


*   **Einklappen statt schließen**: Neben dem **×** sitzt ein **–**. Damit
    schrumpft die Box auf eine schmale Leiste mit Logo und DOI; ein Klick auf
    die Leiste (oder auf **▢**) holt sie zurück. Der Zustand bleibt über
    weitere Abfragen erhalten – die Box springt beim Durcharbeiten also nicht
    ständig wieder auf. **×** entfernt sie wie bisher ganz; beim nächsten
    Abruf startet sie dann wieder offen.
*   **Result Box**: A floating panel on the right displays:
    *   **Open Access Status** (Gold, Green, Hybrid, Bronze, Closed).
    *   **License Information** (e.g., CC-BY) with direct links.
    *   **Version Detection** (Published Version/VoR vs. Accepted Manuscript/AAM).
*   **Sentence case, sprachbewusst**: Die Prüfung von Artikel-, Buch-,
    Proceedings- und Konferenztiteln arbeitet jetzt mehrsprachig
    (de/fr/it/es/en, Sprache aus Funktionswörtern und Diakritika bestimmt):
    *   **Satzgrenzen zählen**: Nach Punkt, Doppelpunkt, Frage-/Ausrufezeichen,
        Gedankenstrich, Klammer und Anführung darf gross weitergehen – „Der
        Schneehase in den Alpen. **Ein** Überlebenskünstler" ist korrekt und
        wurde vorher beanstandet.
    *   **Gross geschriebene Funktionswörter** mitten im Segment sind der
        verlässliche Hinweis auf Title Case – in jeder Sprache und mit Nennung
        der Wörter („enthält «Von», «Das»"). Artikel vor einem Namen sind
        ausgenommen („Die Grüne Reihe", „Le Havre").
    *   **Die Quote gross geschriebener Wörter** zählt nur in Sprachen, die
        Substantive klein schreiben – im Deutschen also nicht, und nur wenn die
        Sprache belegt ist.
    *   **Ausgenommen**: Kursives (in DORA die Artnamen), Akronyme,
        Binnenmajuskeln (`pH`, `eDNA`), Zahlen, taxonomische Endungen
        (`-idae`, `-aceae`), Länder-/Regionennamen und Bestandteile
        geografischer Eigennamen (Kanton, National Park, Alpi, Svizzera …).
    *   **Neu erkannt**: durchgehende GROSSSCHREIBUNG und fehlender
        Grossbuchstabe am Anfang.
    *   **Feldgerecht**: Das Feld `edit-host-titleinfo-title` führt bei
        Aufsätzen den **Journalnamen** – ein Eigenname, in DORA korrekt in
        Title Case („Physical Review B"). Dort wird nur noch auf
        Grossschreibung geprüft; Serientitel („WSL Berichte", „Proceedings of
        SPIE") nur auf gross geschriebene Funktionswörter.
    *   **Kurze Titel zählen mit**: Sind *alle* inhaltstragenden Wörter gross,
        gilt das ab zwei Wörtern als Title Case („Snow Cover Dynamics in the
        Swiss Alps"). Diese scharfe Variante gilt nur für Englisch und
        Spanisch – im Französischen und Italienischen sind kurze Namensketten
        („Grand Tétras", „Vallée de la Sionne") zu häufig.
    *   **Allerweltswörter im Eigennamen**: `Mountains`, `Park`, `Forest`,
        `Lake` … werden nur übergangen, wenn sie in einer Kette
        grossgeschriebener Wörter stehen, die auch einen echten Namen enthält
        („Rodnei Mountains National Park"). Allein stehend sind sie gewöhnliche
        Substantive – „Forest Ecosystems" bleibt also Title Case.
    *   **Spracherkennung mit Endungen**: `in` zählt für Deutsch wie für
        Englisch; Endungen wie `-ung`, `-ische`, `-tion`, `-zione` brechen den
        Gleichstand („Genetische Vielfalt in Wildpflanzen-Samenmischungen" →
        Deutsch, also kein Quotentest).
    *   Gemessen an **480 echten DORA-Titeln** (120 je Sprache): 0 % Fehlalarm
        bei Deutsch, Französisch und Italienisch, 4 von 120 bei Englisch –
        davon drei Titel, die tatsächlich in Title Case erfasst sind.
    *   **Reihenfolge der Skripte**: Das Inhaltsskript ist auf mehrere
        Dateien verteilt (`content.js` zuerst, `content_start.js` zuletzt;
        Reihenfolge in `manifest.json`). Alle teilen sich einen
        Gültigkeitsbereich. Gestartet wird erst in `content_start.js`, wenn
        alle `const`/`let` angelegt sind – sonst `ReferenceError: can't
        access lexical declaration`. Code, der schon beim Laden läuft, darf
        nur Dinge aus derselben oder einer früheren Datei benutzen.
*   **⟳ Journal neu abfragen**: Unter dem Feld *Journal Title* sitzt ein Knopf,
    der die Journalangaben frisch holt – **Titel, Abkürzung, Publisher, ISSN,
    E-ISSN und die PID**. Sie stammen aus einem MADS-Objekt der Sammlung
    `journals:` und ändern sich dort gelegentlich (Verlagswechsel, korrigierte
    ISSN), ohne dass die Aufsätze nachgezogen würden.
    *   **Wie abgefragt wird**: Nicht über einen eigenen Solr-Weg, sondern
        indem die **Autovervollständigung des Formulars ferngesteuert** wird –
        derselbe Authority-Endpunkt, dieselbe Sitzung, derselbe Code-Pfad wie
        bei einer Eingabe von Hand. Der Helper stösst `keyup` an, wartet auf
        Drupals `<div id="autocomplete">` und löst am passenden Vorschlag ein
        `mousedown` aus. Was die Seite daraufhin in die Nachbarfelder schreibt,
        schreibt sie also selbst; der Helper parst kein eigenes Format.
    *   **Felder werden über `name` gefunden**, nicht über die ID: im
        Ingest-Formular sind die IDs zufällig
        (`form-fGroc…--00000000668c…`), im Edit-Formular sprechend
        (`edit-host-titleinfo-title`). Die Namen (`host[titleInfo][title]` …)
        sind in beiden gleich.
    *   **Es wird nicht geraten**: Übernommen wird nur ein Vorschlag, dessen
        Titel exakt passt (Gross-/Kleinschreibung, `&`/`and` und Satzzeichen
        werden dabei ignoriert). Sonst erscheint eine Auswahlliste – sonst
        würde „Water Research" auch „Water Research X" treffen. Von 6482
        Journal-Objekten tragen nur zwei Titel doppelt („Metall", „Physics").
    *   **Danach**: Geänderte Felder werden kurz gelb hinterlegt, und die
        Meldung nennt jede Änderung einzeln („Publisher: Wiley → Springer
        Nature") mit **↩ Rückgängig**. Ändert sich nichts, sagt sie das.
    *   **Wo**: In Ingest- und Edit-Formular – und damit automatisch auch in
        der **Batch-QC**, weil deren mittleres iframe dasselbe Formular lädt
        und der Content-Script mit `all_frames: true` darin mitläuft.
    *   **Nur bei Journals**: Trägt dasselbe Eingabefeld den Proceedings-Titel
        (`feldIstJournalname` prüft die Beschriftung), erscheint kein Knopf –
        dort gibt es kein MADS-Objekt.
*   **⟳ Journal für alle N prüfen (Batch-QC)**: In der Werkzeugleiste über dem
    Formular. Schlägt das Journal für **jeden ausgewählten Datensatz** neu nach,
    indem er ihn nacheinander in einem verborgenen iframe öffnet.
    *   **Zwei Stufen, mit Absicht**: Stufe 1 prüft nur – öffnen,
        nachschlagen, verwerfen; **gespeichert wird nichts**. Erst danach
        zeigt das Fenster die gefundenen Änderungen zum Ankreuzen (alle
        vorausgewählt), und Stufe 2 schreibt nur die angehakten. Ein
        Massenschreibzugriff auf echte Datensätze soll nicht an einem
        einzigen Klick hängen.
    *   **Seriell, nicht parallel**: der Server bekommt nicht fünfzig
        Formulare auf einmal, und der Fortschritt bleibt lesbar. Rechnen Sie
        mit ein paar Sekunden je Datensatz; der Lauf ist jederzeit
        abbrechbar, offene Rahmen werden dabei weggeräumt.
    *   **Ergebnisarten**: `Änderung` · `aktuell` · `mehrdeutig` ·
        `kein Treffer` · `kein Journal` (z.B. Proceedings) · `Fehler`.
        Mehrdeutige und titellose Datensätze werden **nicht** angefasst –
        sie stehen in der Liste und bleiben Handarbeit.
    *   **Neu geladene Datensätze werden erneut nachgeschlagen**: Musste ein
        Formular für Stufe 2 neu geladen werden (kein Parkplatz mehr frei),
        steht der geprüfte Stand nicht mehr darin – es wird also nochmal
        abgefragt. Ist der Datensatz inzwischen aktuell, wird er als solcher
        gemeldet statt blind gespeichert.
    *   **Geprüfte Formulare bleiben offen stehen**: Ein Datensatz mit
        Änderung wird nach Stufe 1 **nicht** geschlossen; beim Speichern ist
        dann nur noch ein Klick nötig statt Neuladen plus zweiter Abfrage.
        Das halbiert die Wartezeit des Laufs. Obergrenze
        `JOURNAL_PARKPLAETZE` = **20**, weil die Trefferliste genau so viele
        Publikationen zeigt: mehr kann in einem Lauf gar nicht ausgewählt
        sein, also landet kein Datensatz auf dem langsamen Weg. Jedes offene
        Formular ist eine gerenderte Seite – wird der Browser bei zwanzig
        gleichzeitig geänderten Datensätzen zäh, ist diese Zahl die einzige
        Stellschraube.
    *   **Warten nur so lange wie nötig**: Nach dem Auswählen eines
        Vorschlags wartet `journalAufAenderungWarten` darauf, dass sich ein
        Feld rührt, statt einen festen Puffer abzusitzen. Bei einem Stapel
        summiert sich ein fester Puffer schnell zu Minuten Leerlauf.
    *   **Nicht auf die Zielseite warten**: Nach dem Klick auf Speichern
        genügt es, dass ein *neues* Dokument da ist; der Rahmen wird sofort
        auf `about:blank` gesetzt. Auf das `load` der Objektansicht zu warten
        hiesse, noch jedes Bild und Skript darin abzuwarten – reine
        Wartezeit, nachdem längst gespeichert wurde.
    *   **`load` allein ist kein Beleg fürs Speichern**: Lehnt Drupal das
        Formular ab (Pflichtfeld leer, Validierung), liefert es dasselbe
        Formular mit Fehlermeldungen erneut aus – das feuert ebenfalls
        `load`. `journalSpeichern` misst den Erfolg darum an **Drupals
        Fehlermeldung** (`.messages.error`) und meldet sonst Erfolg.
    *   **Woran es NICHT zu erkennen ist**: daran, dass wieder ein Formular
        dasteht. DORA führt nach dem Speichern zur Bearbeitung zurück, das
        Formular ist also auch im Erfolgsfall wieder da – ein erster Versuch,
        das als Misserfolg zu werten, meldete bei jedem Speichern
        fälschlich «Nicht gespeichert».
    *   **Gespeichert wird über den Formular-Knopf** (`#edit-submit`), und
        der Lauf wartet die Navigation des iframes ab – erst dann steht die
        Änderung wirklich im Repositorium.
    *   **Technisch**: Alle Journal-Funktionen nehmen Dokument und Fenster
        entgegen (`journalAbfrageAusfuehren(fenster)`), damit derselbe
        Ablauf im eigenen Formular und in einem fremden iframe läuft. Die
        Ereignisse werden aus dem Fenster des jeweiligen Formulars erzeugt
        (`new fenster.KeyboardEvent(…)`).
    *   **Das leere Startdokument ist eine Falle**: Ein frisch eingehängtes
        iframe meldet für sein `about:blank` bereits ein `load`. Wer darauf
        hereinfällt, liest ein leeres Dokument und meldet jeden Datensatz als
        „kein Journalfeld" – so geschehen bei `eawag:5136`. Darum wird die
        **Adresse vor dem Einhängen** gesetzt, `about:blank`-Ladeereignisse
        werden zusätzlich übersprungen, und statt eines festen Zeitpuffers
        wartet `journalAufFormularWarten` bis zu 2,5 s auf das Feld.
    *   **Die Lage wird benannt, nicht nur verneint**: statt „kein
        Journalfeld" meldet der Lauf, was er stattdessen vorfand – die
        Publikationsart (`Publication Type: Report`), eine fehlende
        Berechtigung oder eine Seite ganz ohne Bearbeitungsformular.
    *   **Die Rahmen müssen still sein**: Die Erweiterung läuft mit
        `"all_frames": true`. Ohne Bremse startet in **jedem** verborgenen
        Rahmen die volle Oberfläche – Ergebnisbox, DOI-Abfrage und über
        `openPopupWindow` sogar ein echtes Browserfenster. Bei zwanzig
        Datensätzen zwanzig Mal; das ergab übereinanderliegende, grau
        bleibende Fenster. Der Rahmen bekommt darum **vor** der Adresse den
        Namen `dora-journal-still`, und `startObserver()` bricht sofort ab,
        wenn `window.name` so lautet. Gesteuert wird das Formular ohnehin
        von aussen.
    *   **Aufräumen an einer Stelle**: `journalStapelAufraeumen()` entfernt
        Fenster und Rahmen; aufgerufen vom Stapelfenster, vom
        Schliessen-Knopf der Batch-QC (sonst rendern die Rahmen im
        Hintergrund weiter) und bei `pagehide`. Ein Rahmen wird erst auf
        `about:blank` gesetzt und dann entfernt, sonst läuft sein Skript
        unter Umständen weiter. `position: absolute` statt `fixed` – eine
        eigene Zeichenebene wäre für ein unsichtbares Dokument verschenkt.


*   **📖 Handbuch am Feld**: Neben jeder bekannten Feldbeschriftung sitzt ein
    kleines **📖**. Ein Klick zeigt unter dem Feld, was das **DORA-Handbuch**
    (Confluence-Wiki) zu diesem Feld sagt – die Regeln des Abschnitts mit
    Thema und Seiten-ID, ein weiterer Klick schliesst wieder. Das gilt
    unabhängig davon, ob die Prüfung etwas beanstandet.
*   **📖 Handbuch am Fehler**: Jede beanstandete Zeile bekommt den Verweis
    **📖 Regel am Feld zeigen**. Er klappt nichts im schmalen Fehlerpanel auf,
    sondern springt zum Feld im Formular und schlägt die Regel dort auf – dort
    steht auch der Wert, um den es geht. Gezeigt werden die drei zur Meldung
    passendsten Regeln; damit die richtige oben steht, überbrückt eine
    Synonymtabelle den Wortschatz (Title Case ↔ Gross-/Kleinschreibung,
    „fehlt“ ↔ „muss erfasst werden“). Der Sprung ist absichtlich hart
    (`behavior: 'instant'`) und hebt den Kasten kurz hervor
    (`.dora-handbuch-kasten-blitz`), damit sofort klar ist, wohin es ging.
    Steht das Feld gerade nicht im Formular, klappen die Regeln als Rückfall
    weiterhin im Panel auf.
    Zugeklappte Fieldsets und nicht gewählte Reiter über dem Feld werden
    vorher geöffnet (`macheFeldSichtbar`) – sonst springt der Browser zu
    etwas Unsichtbarem und es sieht aus, als tue der Verweis nichts. Der
    Aufstieg endet **am Formular**: ein Walk bis zum `body` hatte früher den
    Seitenrahmen mitaufgedeckt.
*   **Eine stolpernde Regel legt die Prüfung nicht still**: In `validateForm`
    läuft jede Regelgruppe in ihrem eigenen `try/catch` (Helfer `regel()`),
    und `handbuchSymbolAlarm` ist in `markError` abgeschirmt – es ist reine
    Dekoration. Vorher hätte ein Fehler in einer Regel alle folgenden Felder
    ungeprüft gelassen und ein veraltetes Fehlerpanel stehen lassen, weil
    `renderErrorSummary` am Ende steht. Der Abbruch landet jetzt als
    `console.error` mit Regelnamen in der Konsole.
*   **📖 Symbol leuchtet bei Beanstandung**: Beanstandet die Prüfung ein Feld,
    bekommt dessen 📖 einen roten Schein (zwei gestapelte `drop-shadow`,
    kurzes Pulsieren) und im Tooltip die Meldung. Kein Abzeichen, kein
    Farbklecks – das Symbol bleibt ein Symbol; bei `prefers-reduced-motion`
    ohne Animation.
    *   **Woher**: `handbuch.json` im Erweiterungsordner, erzeugt von
        `scripts/handbuch/erzeuge_handbuch.js` aus dem Wiki-Export des
        Projekts *DORA-MCP-Checker* (`docs/kb/wiki`, 926 Seiten → 126 Themen →
        27 Formularfelder, 253 KB). Neu erzeugen nach einem Wiki-Export:
        `node scripts/handbuch/erzeuge_handbuch.js`.
    *   **Warum ein Auszug**: Die Wissensbasis dort ist eine Chroma-SQLite mit
        lokalem Einbettungsmodell. Eine Browser-Erweiterung kann weder SQLite
        lesen noch Vektoren rechnen, und es soll **kein lokaler Dienst** laufen
        müssen. Der Auszug ist deshalb statisch, nach Feldern geordnet, offline
        und kostenlos – und zugleich der Kontext, den eine spätere
        LLM-Beurteilung mitschicken kann.
    *   **Entwurfsfassungen**: Im Wiki liegen Arbeitsstände neben der gültigen
        Seite (`Keywords_neu`, `Volume_in Abklärung`, `Kopie von …`). Der
        Generator wählt die gültige Fassung (kein Entwurf, sonst die jüngere
        Seiten-ID) und vermerkt, wie viele Fassungen es gibt.
*   **🔍 Data Cross-Check**: An intelligent validation layer that compares sources:
    *   **Corresponding Author Check**: Validates if the corresponding author is affiliated with Eawag, Empa, PSI, or WSL (requires Scopus API key).
    *   **DOAJ Integration**: Warns if a "Gold OA" article is not listed in DOAJ or if a "Hybrid" article is listed.
    *   **License Match**: Flags discrepancies between Unpaywall and Crossref license data.
*   **Quick Actions**:
    *   `Metadaten importieren`: (Book Chapters/Proceedings) Imports title, host title, pages, year, publisher, authors, editors, and abstract.

---

### 2. Projekt- & Funding-Verknüpfung (Crossref + OpenAIRE)

Die Förderangaben aus Scopus hängen stark von der Formulierung im Acknowledgement ab. Der Assistent fragt deshalb über die DOI zusätzlich **Crossref** (Verlagsangabe aus der Funder Registry) und **OpenAIRE** (Projektregister von SNSF und EU) ab und gleicht die Treffer mit dem Formular ab.

*   **Panel "🔗 Projekte aus Crossref & OpenAIRE"**: sitzt direkt unter dem Formularbereich *Funding (only EC and SNSF Projects)* – im Arbeitskontext, nicht in der Result-Box. Die Kopfzeile zeigt „x von y fehlen" und lässt sich zuklappen; sind alle Projekte erfasst, startet es eingeklappt.
    *   `✅` bereits im Datensatz erfasst
    *   `➕` fehlt und ist belegt (Verlagsangabe oder registrierte Projektrelation) → Button **Eintragen**
    *   `❓` nur per OpenAIRE-Textmining abgeleitet oder ohne Projekttitel → bitte vor dem Übernehmen prüfen
    *   `🚫` DORA kennt das Projekt nicht → **kein Button**. Zwei Fälle, beide im Klartext benannt: „Nicht in DORAs Funding-Auswahlliste – kann nicht eingetragen werden" bzw. „Abgleich mit DORAs Auswahlliste fehlgeschlagen – kein Eintrag möglich" (mit *erneut prüfen*). Solche Projekte zählen nicht als „fehlend", sondern als „nicht eintragbar".
*   **Eintragen**: Nutzt eine leere Zeile im Bereich *Funding (only EC and SNSF Projects)* oder legt per Drupal-AJAX eine neue an und füllt sie in der Reihenfolge, die das Formular erwartet:
    1.  *Funder Name* (Select) – steuert die abhängigen Felder, danach kurze Wartezeit
    2.  *Funder* / Funding Stream (Select)
    3.  *Project Title and Number* – der Titel kommt aus DORAs eigener Auswahlliste (siehe unten), nicht aus OpenAIRE.
    4.  *Award Number* (readonly, wird sonst vom Autocomplete gefüllt) und das versteckte *funder_identifier*
    Jedes Feld wird nach dem Schreiben kontrolliert und – falls das Widget den Wert verworfen hat – ohne Events erneut gesetzt; was endgültig nicht durchgeht, meldet die Zeile im Klartext. Es wird nie etwas ohne Klick geschrieben und keine bestehende Zeile überschrieben.
*   **`Alle N fehlenden eintragen`**: Sammelaktion, nur für vollständige Treffer mit hoher Konfidenz.

**Datenkonventionen** (aus dem DORA-Bestand abgeleitet):

| Feld | SNSF | European Commission |
| --- | --- | --- |
| `funderName` | Swiss National Science Foundation | European Commission |
| `funderIdentifier` | `http://dx.doi.org/10.13039/501100001711` | `http://dx.doi.org/10.13039/501100000780` |
| `fundingStream` | SNSF | Horizon 2020 / Horizon Europe / Seventh Framework Programme |
| `awardNumber` | nackter Code (`200021E_203578` → `203578`) | Grant Agreement Number |
| `awardTitle` | Projekttitel | `AKRONYM - Titel` |

*   **Nur SNSF und EU**: In DORA existieren ausschliesslich diese beiden Förderer. Weitere in Crossref/OpenAIRE gefundene Geldgeber (z.B. DFG, BAFU) werden nur als Hinweiszeile angezeigt, nicht eingetragen.
*   **Förderer ohne Funder-DOI**: Crossref führt EU-Förderung oft als Freitext unter wechselnden Namen („Marie Skłodowska-Curie", „EU 7th Framework Program", „EU-H2020 Research and Innovation Program"). Diese Schreibweisen werden bei der Förderer-Erkennung mit abgedeckt. Eine Zuordnung allein über die Codegleichheit findet **nicht** statt – Projektnummern kollidieren zwischen Förderorganisationen (CNPq `#140439/2011-0` trifft z.B. auf SNSF 140439).
*   **Formatprüfung der Award-Angabe**: Übernommen wird nur, was tatsächlich eine SNSF-/EC-Projektnummer ist:
    *   erlaubt sind vorangestellte Beschriftungen ohne Ziffern („Grant agreement No 101002207"), nachgestellte Akronyme („654360 NFFA-Europe") und – bei SNSF üblich – das direkt angehängte **Instrumentenpräfix**: `200021E_203578`, `PZ00P2_174192`, `CRSII5_186422`, `CRSK-2_195953`, `IZSEZ0_180186`, `20FI21-189381`, `51NF40-205606`
    *   abgelehnt werden zusammengesetzte Kennungen fremder Förderer, bei denen **hinter** der Zahl eine weitere Zahl steht: `#140439/2011-0` (CNPq), `302760/2022-9`, `510228793 / C04-CRC1633` und `248198858/GRK 2032` (DFG)
    *   reine Akronyme ohne Nummer („PSIFELLOW") erzeugen keinen eigenen Eintrag
*   **Zwei gleichwertige Belege** – ohne einen davon wird weder ein Button angeboten noch ein Feld beschrieben:
    1.  **Treffer in DORAs Funding-Auswahlliste** (Autocomplete des Titelfelds) → Zeile zeigt „✓ In DORAs Funding-Auswahlliste"
    2.  **Die Nummer ist im DORA-Bestand bereits mit diesem Förderer in Gebrauch** (Solr) → „✓ In DORA bereits verwendet (n Datensätze)". Dieser zweite Beleg ist wichtig, weil der Autocomplete-Callback im eingeloggten Formular nicht immer dieselben Treffer liefert wie erwartet; die Werte stammen dann aus dem Produktivbestand.
*   **Abgleich mit der DORA-Auswahlliste**: Das Award-Title-Feld ist ein Autocomplete auf ein kontrolliertes Vokabular; ohne bestätigten Treffer wird kein einziges Feld beschrieben. Der Assistent fragt dessen Callback mit der **Award-Nummer** ab (die Suche greift auch auf Nummern) und liest den Eintrag im Format `nummer||titel||stream-index` (1 = Seventh Framework Programme, 2 = Horizon 2020, 3 = SNSF, 4 = Horizon Europe). Titel, Nummer und Stream werden daraus übernommen – dadurch steht exakt das im Formular, was auch die manuelle Auswahl erzeugt hätte. Die Liste wird direkt aus dem Seitenkontext geholt (Fallback: Hintergrunddienst), die Prüfung läuft vor dem Zeichnen des Panels, damit Zähler, Buttons und Sammelaktion von Anfang an stimmen; jede Zeile zeigt „✓ In DORA-Auswahlliste" bzw. den Hinweis, dass das Projekt dort fehlt und deshalb nicht erfasst wird.
*   **Hauskonvention gewinnt**: Ist die Award-Nummer bereits in DORA vergeben, werden Titel und Stream aus dem Bestand (Solr) übernommen, damit die Schreibweise über alle Datensätze identisch bleibt.
*   **Nummern-Abgleich**: SNSF-Nummern aus Crossref (`PZ00P2_174192`, `SNF 182124`, `200021E_203578`) werden auf den reinen Code normalisiert, damit Dubletten sicher erkannt werden. Dabei zählen immer **ganze Ziffernblöcke** – längere Nummern wie `10003256` bleiben unverändert und werden nicht auf die letzten Stellen gekürzt.

---

### 3. Supplements: Supporting Information & Datenpublikationen

Neben dem Volltext werden die **Zusatzmaterialien** eines Artikels gesucht und zum Download angeboten — als kompakte Schaltfläche `📎 n Supplements`, die bei Klick eine Liste ausklappt.

*   **Zwei Quellen**, deren Treffer zusammengeführt werden:
    *   **Verlagsseite**: Links, die als *Supporting Information*, *Supplementary material*, *Electronic Supplementary Material* o.ä. ausgewiesen sind — geprüft gegen die Schemata von ACS, Wiley, Elsevier, Springer, MDPI und Copernicus. Der Abruf läuft über die Sitzung des Nutzers, erreicht also auch Wiley und Elsevier. Erkannt werden auch Pfade **ohne Dateiendung** (ACS: `…/article-supplement/3756100/pdf/nn5c08710_si_001/`) und **Direktlinks ins Repositorium** — ACS verweist häufig nach figshare; solche Links werden über die figshare-/Zenodo-API in die einzelnen Dateien aufgelöst. Navigations-Links („supplement issue", Ausgaben-Archive) und das Artikel-PDF selbst bleiben draussen; nennt der Verlag dasselbe Supplement doppelt (als Datei und als blossen DOI-Link), bleibt die Datei.
    *   **Metadaten**: verknüpfte Datenpublikationen aus **OpenAIRE** (`IsSupplementedBy`, rund 11 % der Artikel) und **Crossref** (`is-supplemented-by`, `has-part`, rund 0.3 %).
    *   **Elsevier über die PII**: ScienceDirect sperrt automatisierte Abrufe, der Auslieferungs-CDN `ars.els-cdn.com` ist dagegen offen. Aus der PII (Crossref-Feld `alternative-id` bzw. die linkinghub-URL) werden die Dateien `1-s2.0-<PII>-mmc<N>.<endung>` per HEAD-Anfrage geprüft — Endungen in der Reihenfolge pdf, docx, xlsx, zip … , Abbruch beim ersten fehlenden Index. Beispiel `10.1016/j.fuel.2026.140882` → `mmc1.pdf` (1.6 MB).
    *   **figshare-Suche über die Artikel-DOI**: figshare führt die Artikel-DOI als `resource_doi`. ACS (und weitere Verlage) legen ihre Supporting Information dort ab — dieser Weg findet sie **ohne** die Verlagsseite, was bei ACS entscheidend ist, weil deren Seiten automatisierte Abrufe blockieren. Beispiel `10.1021/acsnano.5c08710` → SI-DOI `…s001` mit `nn5c08710_si_001.pdf`.
    *   Bei **Zenodo** und **figshare** werden zusätzlich die einzelnen Dateien samt Grösse und direkter Download-URL aufgelöst.
*   **Wo**: in der Result-Box neben den PDF-Aktionen und im **PDF-Upload-Dialog** direkt bei der Versionsauswahl, damit die Datei beim Hochladen greifbar ist.
*   **Lizenz**: Bei Zenodo und figshare wird die Lizenz der Datenpublikation als verlinktes Kürzel angezeigt (z.B. `CC BY-NC 4.0`).
*   **Formulierung** — die Aussage lautet immer `📎 Kein Supplement gefunden`, nie „es gibt keines": gefunden wurde keines, ausgeschlossen ist damit nichts. Der Unterschied steckt in der Kennzeichnung:
    *   `📎 Kein Supplement gefunden` (blass) — alle Quellen haben geantwortet und führen keines. Der Tooltip nennt die geprüften Quellen.
    *   `📎 Kein Supplement gefunden ⚠` (orange) — die Prüfung blieb unvollständig: die Verlagsseite war nicht lesbar (ACS antwortet mit HTTP 403 oder einer Cloudflare-Seite mit HTTP 200) oder eine Metadatenquelle hat geschwiegen. Der Tooltip sagt, welche Quelle fehlt, und verweist auf die Artikelseite.
    *   **Ein Klick prüft erneut** — sinnvoll, wenn ein Verlag beim ersten Versuch gesperrt hat.
    *   Werden Treffer gefunden, während die Verlagsseite blockiert war, steht über der Liste ein Hinweis, dass dort weitere Dateien liegen können.
*   **Konsistent über die Seiten hinweg**: Das Prüfergebnis wird je DOI 12 Stunden in `chrome.storage.local` gemerkt. Edit-Formular und PDF-Verwaltung zeigen dadurch dieselbe Aussage – vorher konnte derselbe Artikel hier „gefunden" und dort „nicht prüfbar" sein, weil der Verlagsabruf mal durchkam und mal nicht.

---

### 4. Advanced PDF Analysis & Extraction

#### PDF-Quellen aus Nachweisdiensten
Das Auslesen der Verlagsseite scheitert regelmässig an Bot-Sperren. Der Helper
fragt deshalb **parallel mehrere Nachweisdienste** nach direkten Volltext-Links
und **testet jeden Kandidaten mit einem kurzen Bereichsabruf an** – „geprüft ✓"
heisst, dass dahinter wirklich ein PDF liegt und keine Sperrseite:

| Quelle | Feld |
|---|---|
| Unpaywall | **alle** `oa_locations[].url_for_pdf` (bisher nur `best_oa_location`) – bringt Repositoriumskopien (ZORA, DORA, institutionelle Server) |
| Crossref | `link[]` mit `content-type: application/pdf` (die vom Verlag gemeldeten Volltext-Links) |
| OpenAlex | `best_oa_location.pdf_url`, `locations[].pdf_url`, `open_access.oa_url` |
| Europe PMC | `fullTextUrlList` (nur `availabilityCode: OA`) plus der Render-Endpunkt `europepmc.org/articles/<PMCID>?pdf=render` |
| Semantic Scholar | `openAccessPdf.url`, dazu `externalIds.ArXiv` → `arxiv.org/pdf/<id>` |
| Elsevier Article Retrieval | mit dem hinterlegten **Scopus-Schlüssel**: `api.elsevier.com/content/article/doi/<doi>?httpAccept=application/pdf` – umgeht die ScienceDirect-Sperre |

Messwerte aus der Praxis: `europepmc.org/…?pdf=render` liefert PDF,
`pmc.ncbi.nlm.nih.gov/…/pdf/…` und `link.springer.com/content/pdf/…` dagegen
HTML-Sperrseiten – genau deshalb wird angetestet statt vertraut.

*   **Bedienung**: In der Ergebnisbox steht **📚 n PDF-Quellen ✓**; die Liste
    zeigt jede Quelle mit Herkunft, Fassung, Lizenz und Prüfergebnis, jede
    einzeln zu öffnen. Der beste geprüfte Treffer wandert automatisch in den
    Haupt-PDF-Schalter und verdrängt den aus der Verlagsseite geratenen Link.
*   **Schlüssel bleibt geheim**: Die Elsevier-Adresse wird ohne `apiKey`
    angezeigt; geprüft und geladen wird im Hintergrundskript, das die Bytes an
    den Betrachter durchreicht (`fetchPdfBytes`).
*   **Elsevier-Volltext braucht eine Freigabe**: Ohne sie gibt die API nur die
    **Vorschauseite** heraus – ein gültiges PDF mit genau einer Seite. Der
    Helper misst deshalb bei dieser Quelle die **Seitenzahl** (der Kandidat
    wird ganz geladen und der Seitenbaum ausgewertet) und schreibt das
    Ergebnis an: `nur Vorschauseite – kein Volltext` bzw. `14 Seiten`. Eine
    Vorschauseite rutscht in der Rangfolge ganz nach hinten und wird nicht in
    den Haupt-Knopf übernommen, solange es eine andere geprüfte Quelle gibt;
    im Betrachter erscheint zusätzlich eine Hinweisleiste (die automatisch
    abgelegte Datei enthält dann ebenfalls nur diese Seite).
    Freigeschaltet wird der Volltext über die **Instituts-IP** oder einen
    **Insttoken**, der in den Einstellungen neben dem Scopus-Key hinterlegt
    werden kann (`elsevierInsttoken`, wird an Prüfung, Download und Vorschau
    angehängt). Läuft der Zugang rein über die IP und kommt trotzdem nur die
    Vorschau, fehlt der Lizenz die Volltext-Freigabe für die API – das ist
    eine Frage ans Elsevier-Konto, nicht am Helper zu lösen.
*   **Elsevier nur bei Elsevier**: Der API-Kandidat entsteht nur, wenn DOI-Präfix
    oder Crossref-Verlagsangabe auf Elsevier deuten – sonst stünde bei jedem
    fremden Verlag ein Kandidat in der Liste, der nie funktionieren kann.
*   **arXiv**: Kennung aus Semantic Scholar (mit einem Wiederholversuch, der
    offene Endpunkt drosselt oft), aus den Crossref-Relationen oder aus der
    Landing-Page eines OpenAlex-Standorts. Bei Physik-Artikeln ist das häufig
    die einzige frei zugängliche Fassung – Beispiel `10.1103/fjjf-xspp`:
    Verlagsseite gesperrt, `arxiv.org/pdf/2512.18831` ✓.
*   **Last**: Ergebnis je DOI 12 Stunden zwischengespeichert – **ohne
    geprüften Treffer nur 20 Minuten**, damit ein Aussetzer eines Dienstes
    nicht einen halben Tag als „nichts gefunden" stehen bleibt. Höchstens acht
    Kandidaten werden angetestet.
*   **Auch der Verlags-Scan wird angetestet**: Der aus der Verlagsseite
    gelesene Link bekommt ein ✓ oder ein ⚠ mit dem Grund – vorher wurde ein
    Angebot gemacht, das der Verlag gar nicht ausliefert.
*   **Abgeleitete Adressen**: Aus der Artikelseite (Crossref
    `resource.primary.URL`) wird der richtige Verlags-Host gezogen und das
    übliche Schema angehängt – **Wiley** `/doi/pdfdirect/<doi>` und
    `/doi/pdf/<doi>` (auch auf Zeitschriften-Subdomains wie
    `advanced.onlinelibrary.wiley.com`), dazu Springer, Frontiers, IOP und die
    Atypon-Plattformen. Geraten wird nur die Adresse – ob etwas dahinter
    liegt, entscheidet wie immer der Test.
*   **Blockiert ≠ nicht vorhanden**: Antwortet ein Verlag mit 403/401, wird der
    Kandidat als **blockiert** markiert; sein Knopf heisst dann **„im Tab"**
    und öffnet die Adresse in einem normalen Browser-Tab, wo Session und
    Cloudflare-Freigabe greifen. Der Helper versucht es vor dem Aufgeben ein
    zweites Mal ohne Bereichsanfrage und mit Referer der Artikelseite.

Der PDF-Schalter der Ergebnisbox (**📄 PDF ansehen (Unpaywall)** bzw.
**📄 PDF (Verlag)**, sobald der Verlags-Scan einen direkten Link findet)
öffnet das gefundene PDF im mitgelieferten Betrachter – eigenes Fenster,
Breite folgt dem Fenster, Marker für Lizenz, Förderung und Keywords.
**Strg-, Umschalt- oder Mittelklick** öffnet weiterhin den Originallink,
falls ein Verlag die Datei nicht direkt ausliefert.

Extract **Page Count** and **Keywords** directly from PDFs and discover missing full-texts.

![PDF Analysis Tool](./images/pdf_analysis_ui.png)


*   **Zotero-style Page Scanning**: If Unpaywall has no PDF, the assistant scans the publisher's page via meta-tags (`citation_pdf_url`) and JSON-LD to find direct links.
*   **Lightning Analysis (⚡)**: Click the lightning bolt next to any PDF link (even on publisher sites) to analyze it via our Hugging Face backend.
*   **Passive Monitor**: The assistant detects PDFs opened in other tabs or downloaded. The drop zone turns green ("⚡ PDF Detected") - click it to import immediately.
*   **Drag & Drop**: Analyze local files by dropping them into the result box.
*   **Smart Filling**: Automatically appends page counts (e.g., `(12 pp.)`) and populates the keyword manager.

#### PDF-Abgleich beim Upload

Wird auf der Upload-Seite (Ingest oder PDF-Verwaltung) ein PDF ausgewählt oder
in die Upload-Liste gezogen, prüft der Helper sofort, noch vor dem Hochladen, ob
die Datei zum Datensatz passt. Über dem Upload-Bereich erscheint eine Ampel
mit Begründung, in der Dateiliste zusätzlich ein Punkt neben dem Dateinamen
(Mauszeiger darauf zeigt die Begründung):

*   🟢 **Passt**: Die DOI des Datensatzes oder der Titel steht im PDF.
*   🟡 **Unsicher**: Der Titel ist nur teilweise zu finden. Bitte kurz ansehen.
*   🔴 **Passt wahrscheinlich nicht**: Der Titel fehlt (oft steht eine andere DOI im
    PDF), oder es kommt kein einziger Autorenname vor.
*   ⚪ **Nicht prüfbar**: Eingescanntes PDF ohne Text oder keine Vergleichsdaten.

Verglichen wird mit dem DORA-Datensatz (MODS) oder beim Neuerfassen mit Titel
und Autoren aus dem Formularschritt davor, ergänzt um Crossref (über die DOI).
Gelesen werden die ersten drei Seiten und die eingebetteten PDF-Metadaten. Die
Datei verlässt den Rechner dafür nicht. Die Ampel ist nur ein Hinweis, der
Upload wird nie blockiert.

---

#### Open Policy Finder: Embargo für das akzeptierte Manuskript

Steht in der PDF-Verwaltung (`lib4ridora_pdf_management`) oder im
Upload-Schritt beim Ingest eine Datei auf **accepted version**, erscheint
unter ihrem Lizenzfeld eine Zeile aus **Open Policy Finder** (Jisc, vormals
Sherpa Romeo):

*   **Online (Crossref)**: Online-Erscheinungsdatum. Fehlt es, steht das
    Print-/Issued-Datum mit Hinweis da, ohne DOI das Jahr aus DORA.
*   **Embargo** und **Embargo bis** (ab diesem Datum gerechnet; „ca.“, wenn
    kein Tagesdatum bekannt ist). Massgeblich ist die gebührenfreie
    Repositoriums-Regel ohne Förderer-Auflage mit dem kürzesten Embargo.
*   **Bedingungen** des Verlags (z. B. „Must link to publisher version with
    DOI“).

*   **In DORA: …** – steht die Datei auf *Embargo*, wird das Embargo-Datum
    (Felder `…-embargo-date-month/-day/-year`) mit dem OPF-Ende verglichen:
    **passt**, **zu früh** (rot, **übernehmen** setzt das OPF-Ende),
    **später als OPF** (zulässig) oder, wenn Crossref nur Jahr/Monat kennt,
    **evtl. zu früh** mit dem möglichen Zeitfenster. Bei *Public* gilt die
    Warnung „öffentlich, obwohl das Embargo läuft“; *Intranet*/*Private*
    werden nicht geprüft.
*   **Lizenz** (*Conditions for Reuse*) – nur wenn etwas nicht stimmt, mit
    der Beschriftung aus dem Formular: „Creative Commons:
    Attribution-NonCommercial-NoDerivs“ **ohne Version** (Wert `CC BY-NC-ND`),
    „Unspecified“, obwohl OPF eine CC-Lizenz verlangt, oder „CC BY 4.0“ ≠ OPF.
    **wählen** setzt die passende Option (bevorzugt 4.0, nie IGO/UK).
    IGO-/UK-Varianten mit Version gelten als korrekt. Gespeichert wird
    erst mit **Update properties**.
    Ist die Lizenz nur mit Förderer-Auflage zulässig, steht das gelb da.
    Nennt OPF nur eine Verlagslizenz (z. B. Springer Nature), bleibt eine
    leere Lizenz unbeanstandet.

Die Zeile wird rot (⛔), wenn die Lizenz fehlt oder abweicht, das
Embargo-Datum zu früh ist oder die Datei öffentlich ist, obwohl das Embargo
noch läuft; gelb (⚠️) bei fehlender
Versionsnummer oder Förderer-Auflage. „OPF“ verlinkt auf den Eintrag in Open Policy Finder, **↻**
fragt neu ab. OPF wird nur abgefragt, wenn es eine AAM-Datei gibt; die
Antworten werden je ISSN 14 Tage zwischengespeichert (`doraOpfCache`).
Benötigt den **Open Policy Finder API Key** in den Einstellungen. Code:
`opf_background.js` (Abfrage, Cache), `opf_pdf.js` (Anzeige).

#### Journal neu erfassen

Im Formular für ein neues Journal (`journals:collection` → Ingest) steht oben
ein Kasten **„DORA-Helper: Journal neu erfassen“**:

*   **Daten holen**: ISSN oder DOI eines Artikels aus dem Journal eingeben. Titel,
    Publisher, ISSN und E-ISSN kommen von Crossref, frühere Titel von OpenAlex.
    Leere Felder werden ausgefüllt, abweichende Werte erscheinen als Vorschlag mit
    **übernehmen**.
*   **Meldungen am Feld**: Fehler, Hinweise, Vorschläge, der Publisher-Hinweis, der
    ISO-4-Vorschlag und gefundene Dubletten stehen direkt unter dem betroffenen Feld
    (farbig hinterlegt). Der Kasten oben zeigt nur die Zusammenfassung
    („2 Fehler, 1 Hinweis – siehe Meldungen direkt an den Feldern“) und die Liste
    der Dubletten und ähnlichen Titel.
*   **Abkürzung nach ISO 4**: Unter *Abbreviated Title* steht laufend ein Vorschlag,
    berechnet aus der ISSN-Liste der Titelwort-Abkürzungen (LTWA). Die Berechnung
    läuft lokal im Add-on (`iso4.js`, `ltwa.json`). Liefert Crossref eine Abkürzung
    mit Punkten, hat diese Vorrang.
*   **Dubletten-Check**: Eine einzelne Solr-Abfrage auf die Journal-Objekte
    (`fq=PID:journals\:*`, höchstens 15 Treffer, feste Feldliste) nach ISSN, E-ISSN,
    Titel und früheren Titeln. Gleiche ISSN oder gleicher Titel gilt als Dublette,
    alles andere wird nur als ähnlicher Titel gezeigt. Jeder Treffer verlinkt auf das
    Journal-Objekt. Die Abfrage läuft bei „Daten holen“ und wenn Titel oder ISSN
    geändert werden. Sie braucht wie die übrigen Solr-Funktionen das interne Netz
    bzw. VPN.
*   **Prüfung**: ISSN-Form und -Prüfziffer, ISSN und E-ISSN identisch oder laut
    Crossref vertauscht, Titel in Grossbuchstaben oder mit Satzzeichen am Ende.
    Bei Fehlern fragt der Helper beim Speichern einmal nach.
*   **Publisher in DORA-Schreibweise**: Der Name aus Crossref/OpenAlex wird nie
    direkt übernommen. Gültig sind nur Namen, die DORA bei Journals schon verwendet
    (Liste per Solr-Facette, 7 Tage zwischengespeichert). Regeln bilden Varianten
    auf den Hausnamen ab (`PUBLISHER_REGELN` in `journal_neu.js`), z. B.
    „Springer Science and Business Media LLC“, „Nature Publishing Group“,
    „BioMed Central“ → **Springer Nature**; „Wiley-Blackwell“, „John Wiley & Sons“,
    „Hindawi“, „American Geophysical Union“, „Ecological Society of America“ →
    **Wiley**; „Pergamon“, „Cell Press“ → **Elsevier**. Danach folgt ein Vergleich
    ohne Rechtsform („Walter de Gruyter GmbH“ → „de Gruyter“). Ohne Treffer bleibt
    das Feld leer, mit Hinweis. Das Publisher-Feld bekommt eine Vorschlagsliste
    aller DORA-Namen, und die Prüfung meldet Namen, die es in DORA noch nicht gibt.
*   **Aus dem Artikel**: Neben *Journal Title* im Artikelformular zeigt der Helper
    je nach Lage:
    *   **✓ Journal in DORA: journals:…**, wenn das Journal schon verknüpft ist;
    *   **↪ Vorhandenes Journal übernehmen**, wenn Solr es über ISSN oder Titel
        findet (fehlt die ISSN im Formular, wird sie über die DOI bei Crossref
        nachgeschlagen). Der Knopf setzt den Titel in DORA-Schreibweise und stösst
        **⟳ Journal neu abfragen** an;
    *   **＋ Journal neu anlegen** nur, wenn es das Journal nicht gibt. Öffnet das
        Journal-Formular vorbefüllt in einem neuen Tab.

    Geprüft wird beim Laden und wenn Titel oder ISSN geändert und das Feld
    verlassen wird, nicht bei jedem Tastendruck.

Achtung: Im Journal-Formular sind die internen Feldnamen vertauscht, die
Beschriftungen stimmen. `identifiers[eissn]` heisst „ISSN“ und enthält die
Print-ISSN, `identifiers[issn]` heisst „E-ISSN“. Der Helper trägt nach Beschriftung
ein (Konstanten `FELD_PRINT`/`FELD_ONLINE` in `journal_neu.js`; geprüft an
`journals:2964`).

Die LTWA-Daten (Stand 2021-07, aus pyiso4) lassen sich mit
`node scripts/build-ltwa.js <LTWA.csv>` durch eine neuere Fassung von issn.org
ersetzen.

---

### 5. Autocomplete for Form Fields
The assistant provides intelligent autocomplete suggestions from the DORA Solr index.

**Supported Fields:**
*   **Conference Name**: Pulls existing conferences; selecting one triggers a lookup for related proceedings and editors.
*   **Proceedings Title**, **Series Title**, **Series ISSN**, and **Publisher** (for non-journal items).

**How it works:**
*   Suggestions appear after 3 characters.
*   Uses a custom dropdown with keyboard navigation (↑/↓ to navigate, Enter to select, Escape to close).
*   Automatically refreshes with native Drupal AJAX handling.

---

### 6. Integrated Keyword Manager
Replaces the standard keyword input with a sophisticated management tool.

![Integrated Keyword Manager](./images/keyword_manager_ui.png)


*   **Edit & Sort**: Click to load keywords into a draggable list.
*   **Drag & Drop**: Easily reorder keywords for the final record.
*   **Direct Sync**: Changes are instantly written back to the hidden DORA fields.

#### Listen einfügen direkt am Feld
Über den Feldern **Authors**, **Editors** (nur wenn das Formular sie hat) und
**Keywords** steht je ein Knopf **📋 … als Liste einfügen**. Er klappt
Eingabefeld, Trenner-Auswahl und Übernahme-Knopf auf; Autoren- und
Editorenlisten werden in Namen zerlegt und in die Zeilen geschrieben, Keywords
einzeln normalisiert. Früher lag das in einem schwebenden Kasten „Bulk Copy &
Paste“, erreichbar über das Logo der DOI-Box — den gibt es nicht mehr.

#### Schreibweise: DORAs eigener Bestand statt fester Liste
Früher entschied allein eine Ausnahmeliste, was gross geschrieben wird — neue
Schlagworte fielen durch und landeten klein. Jetzt greifen drei Stufen, in
dieser Reihenfolge:

1.  **Manuelle Ausnahmeliste** (Optionen) — behält Vorrang, wird aber nur noch
    für echte Sonderfälle gebraucht.
2.  **Hausschreibweise aus DORA** (Solr): Gesucht wird im analysierten Feld
    `mods_subject_topic_mt` (kleingeschrieben, tokenisiert), gezählt werden die
    Original-Schreibweisen der Treffer in `mods_subject_topic_ms`. Die
    Mehrheitsvariante gewinnt — verlangt werden mindestens **3 Belege** und
    **60 % Anteil**, sonst gilt der Befund als Zufall. Ergebnis 30 Tage
    zwischengespeichert (Fehlanzeigen 3 Tage), höchstens 800 Begriffe.
    Das wächst mit dem Bestand mit und trifft auch, was keine Regel wüsste:
    `lidar` → **LiDAR** (56 Belege), `edna` → **eDNA**, `qpcr` → **qPCR**.
3.  **Regeln** für alles, was DORA noch nicht kennt:
    *   **Chemische Formeln** über das Periodensystem: `nh4` → `NH4`,
        `tio2` → `TiO2`, `al2o3` → `Al2O3`, `h2so4` → `H2SO4`. Nur mit Ziffer
        im Token (sonst würde jedes „as" zu Arsen) und nur bei **eindeutiger**
        Zerlegung — `co2` (C+O oder Co) und `sio2` (Si+O oder S+I+O) sind
        mehrdeutig und bleiben dem Bestand überlassen, der sie kennt.
    *   **Abkürzungen** ohne Vokal, auch mit Ziffern: `nmr` → `NMR`,
        `hplc` → `HPLC`, `pm10` → `PM10`.
    *   **Bereits gewollte Schreibweisen bleiben stehen** — Binnenmajuskeln
        (`pH`, `mRNA`, `SARS-CoV-2`) und getippte Kürzel (`HPLC`, `ERA5`).
        Das war der eigentliche Bruch: vorher wurde alles erst kleingeschrieben.
    *   **Länder und Regionen** (ISO 3166 plus Grossräume), auch mehrwortig:
        `united kingdom` → `United Kingdom`, `south africa` → `South Africa`.
    *   Gebrüllte Exporte werden entschärft: `WATER QUALITY` → `water quality`.
    *   **Artnamen** behalten die grosse Gattung: `salmo trutta` →
        `Salmo trutta`. Das gilt nach allen anderen Stufen, auch gegen eine
        kleingeschriebene Mehrheit in DORA; bestätigt wird über GBIF (siehe
        Artnamen-Prüfung unter 8.).
    *   Alles andere bleibt klein — DORAs Konvention für Schlagworte.

Im Keyword-Manager erscheint die Regelform sofort, die DORA-Form zieht nach,
sobald der Lookup antwortet; das Feld blitzt kurz auf und der Tooltip nennt die
Herkunft samt Belegzahl. Wer selbst getippt hat, wird nicht überschrieben.
Beim Bulk-Einfügen wird schon der eingetragene Wert normalisiert (mit 2,5 s
Zeitfenster, damit der Lookup das Einfügen nicht aufhält).

---

### 7. Smart Tags for "Additional Information"
Commonly used tags can be inserted with a single click below the "Additional Information" field.

*   **Available Tags**: `#hybrid` (orange), `#other_journal_contribution`, `#present_address` (with name prompt), `#corporate`, `#green`, and `#CERC` (context-aware for WSL).
*   **`#hybrid`**: steht bei den übrigen Tags unter dem Feld (nicht mehr in der Result-Box). Im Normalfall sieht er aus wie die anderen Tags; meldet der DOI-Abgleich Hybrid OA, färbt er sich orange und bekommt einen weichen Schein — die Farbe ist also das Signal, nicht Dekoration. Der Tag wird ans Ende des Feldes gesetzt und nie doppelt eingefügt.
*   **Consistency**: Ensures tags are formatted correctly every time.

---

### 8. Real-time Validation & Error Summary
The assistant validates form fields as you type, highlighting issues with a **red border** (errors) or **dotted line** (warnings).

![Real-time Validation and Errors](./images/validation_errors_ui.png)


*   **Validation Rules**:
    *   **Volume**: Mandatory for published journal articles (with exceptions for Book Chapters).
    *   **Start Page**: Validates required status and `(pp.)` format.
    *   **Sentence Case Check**: Intelligence to detect unwanted Title Case in titles and names (English vs. German aware).
    *   **Author Validation**: Flags "nomatch" entries and missing affiliations.
    *   **Artnamen** (`artnamen.js`): Wissenschaftliche Artnamen müssen in
        **Titel und Abstract kursiv** stehen, auch abgekürzt („*P. abies*“), und
        das Artepitheton ist klein („Cenococcum Geophilum“ wird gemeldet). In den
        **Keywords** gilt Gattung gross, Artepitheton klein („salmo trutta“ →
        „Salmo trutta“). Ob ein Wortpaar ein Artname ist, entscheidet das
        GBIF-Artenverzeichnis (`api.gbif.org/v1/species/match`, exakter Treffer
        auf Rang Art oder darunter); kursiv gesetzte Paare gelten ohne Nachfrage
        als Artname. Antworten werden gespeichert (Arten 180 Tage, Fehlanzeigen
        30 Tage, höchstens 5000 Paare), je Durchgang höchstens 60 Nachfragen.
        Gesendet werden nur einzelne Wortpaare, nie ganze Titel oder Abstracts.
        Titel und Abstract bekommen eine gepunktete Markierung, die Meldung steht
        in der Fehlerliste.
        Im WYSIWYG-Editor werden die Fundstellen zusätzlich **hellrot hinterlegt** (CSS Custom Highlight API, Firefox ab 140). Die
        Markierung verändert den Feldinhalt nicht und wird nicht mitgespeichert;
        sie verschwindet, sobald der Name kursiv gesetzt ist. Jede Änderung im
        Editor (auch über den Kursiv-Knopf) löst nach 0,4 s Ruhe eine neue Prüfung aus. Ein nicht kursiver
        Punkt in einer Abkürzung („*P*. *abies*“) gilt nicht als Fehler. Nicht geprüft: Gattungsnamen allein, Trivialnamen.
*   **Formel-Platzhalter** (`formeln.js`): Beim Import aus Scopus fehlen
        Formeln oft; stattdessen steht „(Formula presented)“, „[Formula presented]“
        oder „(Equation presented)“ im Text, häufig am PSI in Titel und Abstract.
        Jedes Textfeld mit einem solchen Platzhalter bekommt einen **roten Rahmen**
        und eine Meldung in der Fehlerliste; im WYSIWYG-Editor wird die Stelle
        zusätzlich **hellrot hinterlegt** (wie die Artnamen). Erkannt wird nur die Form in Klammern,
        damit ein normaler Satz („the formula presented in Eq. 3“) nicht auffällt.
*   **Σ Formelzeichen** (`formeln.js`): Unter jedem Texteditor (Titel, Abstract
        usw.) öffnet der Knopf eine Tafel mit griechischen Buchstaben (klein und
        gross), Wurzel, ±, ×, ≈, ≤, ≥, ∞, ∂, ∫, ∑, Å, ‰ und Pfeilen (→, ⇌ …). Ein
        Klick setzt das Zeichen an der Schreibmarke ein bzw. ersetzt die Auswahl,
        z. B. einen markierten Platzhalter. Im WYSIWYG-Editor wird das Zeichen
        selbst eingefügt, im reinen Textmodus („Switch to plain text editor“) der
        HTML-Code (`&alpha;`, `&radic;`). Der Tooltip jedes Knopfs nennt den Code.
        **x̄ Überstrich** (z. B. tt̄): setzt den Strich auf das Zeichen vor der
        Schreibmarke oder auf die markierten Zeichen; ein zweiter Klick nimmt ihn
        wieder weg. Technisch ein kombinierendes Zeichen (ein Buchstabe: U+0304
        `&#772;`, mehrere: U+0305 `&#773;`, durchgehende Linie) – bleibt also
        reiner Text und braucht keine Formatierung.
*   **PSI Affiliation Check**: Validates Group, Lab, and Division against historical data for the publication year.
*   **Error Summary Panel**: A minimizable panel at the bottom right provides a "to-do list" of issues to fix before saving.

---

### 9. Batch QC Dashboard
Auf Suchergebnisseiten erscheint der Button **Batch QC** – entweder für die
angehakten Treffer oder für alle sichtbaren Ergebnisse. Das Dashboard legt sich
als Vollbild über die Seite und arbeitet die Liste ohne Seitenwechsel ab.

*   **Links** die Trefferliste; freigegebene PIDs bleiben pro Sitzung grün
    markiert (`sessionStorage`).
*   **Mitte** das MODS-Formular des Datensatzes im Iframe, kompakt gestylt.
    Drupal-Kopf, Fusszeile, Menü und Hilfstexte sind ausgeblendet.
    **Identifikatoren (DOI, ISBN/ISSN, PMID, WoS, Scopus …) bleiben an ihrer
    Stelle im Formular, werden aber immer aufgeklappt und sichtbar gehalten**
    (Schutzmarke `data-dora-keep`) – sie sind für die QC unverzichtbar und
    dürfen der Ausblend-Logik nicht zum Opfer fallen. Nach oben gezogen werden
    nur Titel und Autorenliste. Bewusst verborgen bleiben Felder wie
    *Corresponding author's e-mail* und die DUO-Notizfelder.
*   **Rechts** die **PDF-Verwaltung** des Objekts
    (`…/islandora/object/<pid>/lib4ridora_pdf_management`), damit sichtbar ist,
    welche Dateien mit welchen Rechten am Datensatz hängen.
*   **PDF-Vorschau ↗** öffnet das PDF im gebündelten PDF.js-Viewer in einem
    eigenen, frei skalierbaren Fenster (normales Browserfenster, also
    maximierbar und Snap-fähig). Der Viewer richtet die Seitenbreite am
    Fenster aus und rendert beim Ziehen neu; **🔎-/🔎+** schalten auf eine
    feste Stufe um, **↔ Fensterbreite** zurück auf automatisch.
    Es wird genau ein Fenster verwaltet:
    beim Blättern folgt es dem Datensatz, ohne den Fokus zu stehlen; wurde es
    geschlossen, bleibt es geschlossen, bis man erneut klickt.
*   **Adobe-Automatik**: Mit der Einstellung *PDFs direkt in Adobe Acrobat
    öffnen* (Optionen, oder Schalter **Immer Adobe** im Betrachter) wird der
    Knopf zu **📥 In Adobe öffnen** – der Helper lädt die Datei und übergibt
    sie an das System-Standardprogramm für PDFs. Heruntergeladen wird nur auf
    Klick – beim Blättern würde sonst jeder Datensatz einen Download auslösen.
    Ein bereits offenes Vorschaufenster folgt dem Datensatz trotzdem weiter.
    Welches Programm startet, entscheidet Firefox unter *Einstellungen →
    Allgemein → Anwendungen → Portable Document Format (PDF)*: steht dort
    „In Firefox öffnen", erscheint der eingebaute Betrachter statt Adobe.
    Lehnt Firefox das automatische Starten ab (`downloads.open()` ist nur aus
    einer Nutzeraktion erlaubt), wird der Knopf zu **📂 In Adobe starten** –
    ein Klick holt es nach.
*   **Institutsschild**: Links in der Betrachter-Leiste steht, zu welchem
    Institut der Datensatz gehört – **Eawag** (blau `#0069b4`), **Empa**
    (rot `#e2001a`), **WSL** (waldgrün `#2d6a4f`), **PSI** (dunkelblau
    `#002b5c`). Die Zuordnung kommt aus dem Pfad der DORA-Seite
    (`/eawag/islandora/…`), ersatzweise aus dem PID-Präfix (`wsl:44194`);
    ohne Anhaltspunkt bleibt das Schild verborgen.
*   **Marker im Betrachter**: **🖍 Marker** hebt im PDF hervor, worauf es in
    der QC ankommt, und sammelt die Fundstellen in einer Leiste am unteren
    Rand – je Kategorie ein Zähler zum Aus-/Einblenden, darunter die
    Fundstellen mit Seitenzahl. Ein Klick scrollt die Fundstelle selbst
    mittig ins Bild (nicht nur die Seite) und lässt sie aufblitzen;
    mehrfaches Klicken geht weitere Vorkommen der Reihe nach durch:
    *   🟩 **Lizenz** – Creative Commons in Lang- und Kurzform (CC BY, CC0,
        Lizenz-URLs, „distributed under the terms"). Die **Version gehört zum
        Tag**, sofern sie unmittelbar dabeisteht: `CC BY-NC-ND 4.0`,
        `Creative Commons Attribution 4.0 International`,
        `creativecommons.org/licenses/by-nc/4.0`, `CC0 1.0 Universal`.
    *   🟦 **SNF** – Swiss National Science Foundation / Nationalfonds, SNSF,
        NCCR sowie Vergabenummern (`200021_203578`, „grant 203578"). Nackte
        Sechsstellige zählen bewusst nicht, sonst leuchten Messtabellen auf.
    *   🟪 **EU/ERC** – ERC, Horizon 2020/Europe, FP7, Marie
        Skłodowska-Curie, „grant agreement No …", Horizon-Projektnummern.
    *   🟨 **Keywords** – Keyword-/Schlagwörter-Abschnitte.
    *   **Institute** in ihren Hausfarben – 🔵 **Eawag**, 🔴 **Empa**,
        🟢 **WSL**, 🔷 **PSI**: Kurzform, ausgeschriebener Name (deutsch und
        englisch) und Standorte (Kastanienbaum, Birmensdorf, Villigen), bei
        der WSL auch das SLF. Abkürzungen zählen nur in Grossschreibung, und
        `50 PSI` als Druckangabe wird nicht als Institut gewertet. Diese
        Kategorien erscheinen in der Leiste nur, wenn es im Text Treffer gibt.
    *   🟥 **Eigene** – frei eingetragene Begriffe (kommagetrennt, bleiben
        gespeichert). Deckt sich ein Begriff mit einer der Kategorien oben,
        gewinnt die Kategorie – „Eawag" bleibt also Eawag-blau.
*   **Schnell-Freigabe** setzt `Quality control = Yes` samt Kürzel aus den
    Einstellungen und speichert.

---

## Configuration

Customization via the **Options** page:
1.  **Einstellungsdatei** (`options_konfig.js`): Statt API-Keys und
    PSI-Daten auf jedem Rechner einzeln einzutragen, eine Datei
    **importieren**. Sie trägt Scopus-Key, Elsevier-Insttoken,
    Anthropic-Key (+ Haiku-Modell), OPF-Key und die PSI-Affiliationsdaten;
    Persönliches (QC-Initialen, PDF-Anzeige, Keyword-Ausnahmen) bleibt
    unberührt. Erstellt wird sie unter *Einstellungsdatei aus diesem Browser
    erstellen* in einem eingerichteten Browser, wahlweise **mit Passphrase
    versiegelt** (PBKDF2-SHA-256, 600 000 Runden → AES-GCM-256). Die Datei
    enthält Schlüssel und Personendaten: nur auf ein internes Laufwerk, die
    Passphrase getrennt weitergeben. `dora-helper-einstellungen*.json` steht
    in `.gitignore`, gelangt also weder ins Repository noch in die XPI.
1.  **Scopus API Key**: Required for Corresponding Author checks.
1.  **Open Policy Finder API Key** (`opfApiKey`): für Embargo und Lizenz des
    AAM in der PDF-Verwaltung. Kostenlos bei Jisc.
1.  **PDFs öffnen**: Eingebauter Betrachter (Standard) oder direkt Adobe
    Acrobat (`pdfOpenInAdobe`).
1.  **Geöffnete PDFs automatisch ablegen** (`autoDownloadPreview`, Standard
    **an**): Was in der Vorschau erscheint, landet zugleich im
    Download-Ordner – benannt nach DOI bzw. PID, ohne Speichern-Dialog, damit
    es für den Upload nach DORA bereitliegt. Im Betrachter erledigt das sonst
    der Knopf **⬇ Speichern**.
1.  **PDF-Analyse anzeigen** (`showPdfAnalysis`, Standard **aus**): Der
    ⚡-Knopf und das Ablagefeld sind derzeit aus der Ergebnisbox
    ausgeblendet. Die Analyse selbst ist unverändert vorhanden – die
    Schaltflächen werden nur verborgen und kommen mit dieser Option sofort
    zurück, ohne Neuladen.
2.  **Keyword Exceptions**: Nur noch Sonderfälle (`pattern -> replacement`) –
    die Schreibweise kommt jetzt aus DORAs Bestand und den Regeln (§6). Die
    Liste behält Vorrang, wenn beides daneben liegt.
3.  **PSI Affiliation Data**: Upload `psi_data.js` updates here.

---

## Technical Notes

### HTTP Internal Server Configuration
The extension accesses an internal Solr server at `http://lib-dora-prod1.emp-eaw.ch:8080`.
*   **Chrome/Edge**: Requires enabling "Insecure content" in Site Settings for DORA.
*   **Firefox**: Handled via standard mixed-content exceptions.

### Accessibility & Compatibility
*   Complies with Mozilla's secure DOM manipulation policies (`textContent`).
*   Compatible with Islandora/Drupal AJAX form updates.

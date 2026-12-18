// content_journal.js - Dora Lib4ri Helper: Journal neu abfragen, Stapellauf und stille Rahmen
// Teil des Inhaltsskripts; Reihenfolge siehe manifest.json (content.js zuerst).

// --- JOURNAL NEU ABFRAGEN --------------------------------------------------
// Die Journalangaben (Abkuerzung, Publisher, ISSN, E-ISSN, PID) stammen aus
// einem MADS-Objekt in der Sammlung journals: und werden ueber den Titel
// gefunden. Aendert sich dort etwas - etwa weil ein Verlag uebernommen wurde -
// bleibt der Datensatz auf dem alten Stand.
//
// Warum nicht per Solr nachschlagen: die Abfrage soll dieselbe sein wie im
// Formular. Darum steuern wir die Autovervollständigung der Seite fern,
// statt eine eigene zu bauen: derselbe Authority-Endpunkt, dieselbe Sitzung,
// derselbe Code-Pfad - und was die Seite beim Auswaehlen in die Nachbarfelder
// schreibt, schreibt sie genauso wie bei einer Eingabe von Hand.
//
// Die Feldnamen sind ueber alle Formularfassungen stabil, die IDs nicht: im
// Ingest-Formular sind sie zufaellig ("form-fGroc...--00000000668c..."), im
// Edit-Formular sprechend ("edit-host-titleinfo-title"). Darum ueber name.
//
// Alle Funktionen hier nehmen Dokument und Fenster entgegen, damit derselbe
// Ablauf im eigenen Formular und in einem fremden iframe laeuft - die
// Stapelpruefung der Batch-QC oeffnet jeden Datensatz in einem solchen.
const JOURNAL_FELDER = [
    { schluessel: 'title', name: 'host[titleInfo][title]', label: 'Journal Title' },
    { schluessel: 'abbr', name: 'host[titleInfo][abbr_title]', label: 'Abkürzung' },
    { schluessel: 'publisher', name: 'host[titleInfo][publisher]', label: 'Publisher' },
    { schluessel: 'issn', name: 'host[titleInfo][issn]', label: 'ISSN' },
    { schluessel: 'eissn', name: 'host[titleInfo][e-issn]', label: 'E-ISSN' },
    { schluessel: 'pid', name: 'host[titleInfo][pid]', label: 'PID' }
];

function journalFelder(doc) {
    const d = doc || document;
    const gefunden = {};
    JOURNAL_FELDER.forEach(f => {
        const el = d.querySelector('input[name="' + f.name + '"]');
        if (el) gefunden[f.schluessel] = el;
    });
    return gefunden;
}

function journalStand(felder) {
    const stand = {};
    Object.keys(felder).forEach(k => { stand[k] = felder[k].value; });
    return stand;
}

// Titel vergleichbar machen: Gross-/Kleinschreibung, "&"/"and", Satzzeichen
// und Mehrfachleerzeichen sollen keinen Unterschied machen.
function journalTitelSchluessel(text) {
    return String(text || '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9äöüàâçéèêëîïôûùüÿñæœ]+/gi, ' ')
        .trim()
        .replace(/\s+/g, ' ');
}

// Die Autovervollständigung der Seite anstossen und auf ihre Vorschlagsliste
// warten. Drupal haengt dazu <div id="autocomplete"> neben das Eingabefeld.
function journalVorschlaegeHolen(input, fenster, zeitlimit) {
    const f = fenster || window;
    const doc = f.document;
    const grenze = zeitlimit || 9000;

    return new Promise((fertig) => {
        // Drupal hoert auf keyup und ignoriert Steuertasten; ein Tastenereignis
        // ohne keyCode faellt in den Normalfall und loest die Suche aus. Die
        // Ereignisse muessen aus dem Fenster des Formulars stammen.
        try { input.focus(); } catch (e) { /* egal */ }
        ['keydown', 'keyup'].forEach(typ => {
            input.dispatchEvent(new f.KeyboardEvent(typ, { bubbles: true, key: 'a' }));
        });

        const start = Date.now();
        const schauen = () => {
            const popup = doc.getElementById('autocomplete');
            const posten = popup ? Array.from(popup.querySelectorAll('li')) : [];
            if (posten.length) { fertig(posten); return; }

            // "Keine Treffer" meldet Drupal mit einem leeren Popup
            if (popup && Date.now() - start > 2500) { fertig([]); return; }
            if (Date.now() - start > grenze) { fertig(null); return; }
            setTimeout(schauen, 120);
        };
        setTimeout(schauen, 150);
    });
}

// Einen Vorschlag auswaehlen wie ein Mausklick: Drupal haengt seinen Handler
// an mousedown des inneren <div>, und daran haengt auch, was die Seite in die
// Nachbarfelder schreibt.
function journalVorschlagWaehlen(li, input, fenster) {
    const f = fenster || window;
    const ziel = li.querySelector('div') || li;
    ['mouseover', 'mousedown'].forEach(typ => {
        ziel.dispatchEvent(new f.MouseEvent(typ, { bubbles: true, cancelable: true, view: f }));
    });
    // Nachklappern, damit auch Handler an change/blur greifen
    setTimeout(() => {
        input.dispatchEvent(new f.Event('change', { bubbles: true }));
        input.dispatchEvent(new f.Event('blur', { bubbles: true }));
    }, 50);
}

function journalPostenText(li) {
    return (li.textContent || '').replace(/\s+/g, ' ').trim();
}

function journalDiffText(geaendert, vorher, nachher) {
    return geaendert.map(f => {
        const alt = vorher[f.schluessel] || '(leer)';
        const neu = nachher[f.schluessel] || '(leer)';
        return f.label + ': ' + alt + ' → ' + neu;
    }).join('\n');
}

// Der gemeinsame Kern: im uebergebenen Formular den Titel nachschlagen und
// - wenn eindeutig - uebernehmen. Liefert, was dabei herauskam, ohne zu
// speichern. Einzelknopf und Stapellauf benutzen beide diesen Weg.
async function journalAbfrageAusfuehren(fenster) {
    const f = fenster || window;
    const doc = f.document;
    const felder = journalFelder(doc);

    if (!felder.title) return { art: 'keinjournal', text: 'Kein Journalfeld im Formular' };

    const suchtext = felder.title.value.trim();
    if (!suchtext) return { art: 'keinjournal', text: 'Journaltitel ist leer' };

    const vorher = journalStand(felder);
    const posten = await journalVorschlaegeHolen(felder.title, f);

    if (posten === null) {
        return { art: 'fehler', text: 'Autovervollständigung hat nicht geantwortet', vorher: vorher };
    }
    if (!posten.length) {
        return { art: 'keintreffer', text: 'Kein Journal mit diesem Titel gefunden', vorher: vorher };
    }

    const gesucht = journalTitelSchluessel(suchtext);
    const genau = posten.filter(li => journalTitelSchluessel(journalPostenText(li)) === gesucht);

    if (genau.length !== 1) {
        // Nicht raten: "Water Research" traefe sonst auch "Water Research X".
        return {
            art: 'mehrdeutig',
            text: genau.length > 1
                ? genau.length + ' Journals tragen genau diesen Titel'
                : 'Kein exakter Titeltreffer',
            kandidaten: posten.map(journalPostenText).slice(0, 25),
            posten: posten,
            felder: felder,
            vorher: vorher
        };
    }

    journalVorschlagWaehlen(genau[0], felder.title, f);
    // Warten, bis die Seite die Nachbarfelder gefuellt hat - aber nur so
    // lange wie noetig. Ein fester Puffer ist bei einem Stapel von
    // Datensaetzen schnell eine Minute Leerlauf.
    // 800 ms Obergrenze: aendert sich etwas, ist es meist nach ein paar
    // Dutzend Millisekunden da. Aendert sich nichts, wird die Grenze voll
    // ausgeschoepft - bei einem Stapel unveraenderter Datensaetze zaehlt
    // jede Zehntelsekunde.
    await journalAufAenderungWarten(felder, vorher, 800);

    const nachher = journalStand(felder);
    const geaendert = JOURNAL_FELDER.filter(x => felder[x.schluessel]
        && vorher[x.schluessel] !== nachher[x.schluessel]);

    if (!geaendert.length) {
        return { art: 'aktuell', text: 'Journal war bereits aktuell', vorher: vorher, felder: felder };
    }
    return {
        art: 'aenderung',
        text: journalDiffText(geaendert, vorher, nachher),
        geaendert: geaendert,
        vorher: vorher,
        nachher: nachher,
        felder: felder
    };
}

// Auf die Antwort der Seite warten, statt einen festen Puffer abzusitzen.
// Bricht ab, sobald sich ein Feld geruehrt hat; der Rest der Zeit ist nur
// noch Sicherheitsnetz fuer langsame Nachzuegler.
function journalAufAenderungWarten(felder, vorher, grenze) {
    const bis = Date.now() + (grenze || 1200);
    return new Promise((fertig) => {
        const schauen = () => {
            const jetzt = journalStand(felder);
            const geruehrt = Object.keys(vorher).some(k => vorher[k] !== jetzt[k]);
            if (geruehrt || Date.now() > bis) { fertig(geruehrt); return; }
            setTimeout(schauen, 60);
        };
        setTimeout(schauen, 60);
    });
}

// --- Einzelknopf am Formular -----------------------------------------------
async function journalNeuAbfragen(knopf, melde) {
    const felder = journalFelder(document);
    if (!felder.title) { melde('Kein Journal-Titelfeld im Formular gefunden.', 'fehler'); return; }
    if (!felder.title.value.trim()) { melde('Bitte zuerst einen Journaltitel eintragen.', 'fehler'); return; }

    knopf.disabled = true;
    melde('Frage «' + felder.title.value.trim() + '» ab …', 'laeuft');

    const ergebnis = await journalAbfrageAusfuehren(window);
    knopf.disabled = false;

    if (ergebnis.art === 'aenderung') {
        ergebnis.geaendert.forEach(x => journalFeldHervorheben(felder[x.schluessel]));
        melde(ergebnis.text, 'geaendert',
            () => journalZuruecknehmen(felder, ergebnis.vorher, melde));
        return;
    }
    if (ergebnis.art === 'aktuell') { melde('Journal war bereits aktuell – nichts geändert.', 'gleich'); return; }
    if (ergebnis.art === 'mehrdeutig') {
        journalAuswahlZeigen(ergebnis.posten, felder, ergebnis.vorher, knopf, melde,
            ergebnis.text + ' – bitte wählen:');
        return;
    }
    if (ergebnis.art === 'keintreffer') { melde('Kein Journal mit diesem Titel gefunden. Schreibweise prüfen.', 'fehler'); return; }
    melde(ergebnis.text + '. Steht der Cursor im Titelfeld und ist die Seite fertig geladen?', 'fehler');
}

function journalZuruecknehmen(felder, vorher, melde) {
    Object.keys(vorher).forEach(k => {
        if (felder[k]) {
            felder[k].value = vorher[k];
            felder[k].style.removeProperty('background-color');
        }
    });
    melde('Zurückgenommen – die alten Werte stehen wieder im Formular.', 'gleich');
}

function journalFeldHervorheben(el) {
    el.style.setProperty('background-color', '#fefcbf', 'important');
    setTimeout(() => el.style.removeProperty('background-color'), 6000);
}

// Auswahl, wenn der Titel nicht eindeutig trifft.
function journalAuswahlZeigen(posten, felder, vorher, knopf, melde, ueberschrift) {
    knopf.disabled = false;
    const kasten = createEl('div', 'dora-journal-auswahl');
    kasten.style.cssText = 'margin-top:6px; border:1px solid #cbd5e0; border-radius:4px; '
        + 'background:#fff; max-height:190px; overflow-y:auto; font-size:12px;';

    posten.slice(0, 25).forEach(li => {
        const zeile = createEl('div', '', journalPostenText(li));
        zeile.style.cssText = 'padding:6px 9px; cursor:pointer; border-bottom:1px solid #edf2f7;';
        zeile.addEventListener('mouseenter', () => zeile.style.background = '#ebf8ff');
        zeile.addEventListener('mouseleave', () => zeile.style.background = '#fff');
        zeile.addEventListener('click', () => {
            knopf.disabled = true;
            melde('Übernehme «' + journalPostenText(li) + '» …', 'laeuft');
            journalVorschlagWaehlen(li, felder.title, window);
            setTimeout(() => {
                const nachher = journalStand(felder);
                const geaendert = JOURNAL_FELDER.filter(x => felder[x.schluessel]
                    && vorher[x.schluessel] !== nachher[x.schluessel]);
                knopf.disabled = false;
                if (!geaendert.length) { melde('Journal war bereits aktuell – nichts geändert.', 'gleich'); return; }
                geaendert.forEach(x => journalFeldHervorheben(felder[x.schluessel]));
                melde(journalDiffText(geaendert, vorher, nachher), 'geaendert',
                    () => journalZuruecknehmen(felder, vorher, melde));
            }, 700);
        });
        kasten.appendChild(zeile);
    });

    melde(ueberschrift, 'auswahl', null, kasten);
}

// --- Knopf und Meldezeile am Formular --------------------------------------
function injectJournalReloadButton() {
    const felder = journalFelder(document);
    if (!felder.title) return;

    const huelle = felder.title.closest('.form-item') || felder.title.parentNode;
    if (!huelle || huelle.querySelector('.dora-journal-knopf')) return;

    // Nur bei echten Journalfeldern anbieten: bei Tagungsbaenden traegt
    // dasselbe Eingabefeld den Proceedings-Titel, dort gibt es kein MADS-Objekt.
    if (!feldIstJournalname(felder.title)) return;

    const leiste = createEl('div', 'dora-journal-leiste');
    leiste.style.cssText = 'margin-top:5px;';

    const knopf = createEl('button', 'dora-journal-knopf', '⟳ Journal neu abfragen');
    knopf.type = 'button';
    knopf.title = 'Fragt die Journalangaben über die Autovervollständigung des '
        + 'Formulars neu ab (Titel, Abkürzung, Publisher, ISSN, E-ISSN, PID)';
    knopf.style.cssText = 'padding:4px 9px; font-size:12px; font-weight:600; cursor:pointer; '
        + 'background:#f8fafc; color:#475569; border:1px solid #cbd5e0; border-radius:4px;';

    const meldung = createEl('div', 'dora-journal-meldung');
    meldung.style.cssText = 'display:none; margin-top:5px; padding:6px 9px; border-radius:4px; '
        + 'font-size:12px; line-height:1.45; white-space:pre-line;';

    const melde = (text, art, zuruecknehmen, anhang) => {
        meldung.replaceChildren();
        meldung.style.display = 'block';
        const farben = {
            laeuft: ['#edf2f7', '#2d3748', '#cbd5e0'],
            fehler: ['#fff5f5', '#9b2c2c', '#fc8181'],
            gleich: ['#f0fff4', '#276749', '#9ae6b4'],
            geaendert: ['#fffaf0', '#975a16', '#f6ad55'],
            auswahl: ['#ebf8ff', '#2a4365', '#90cdf4']
        }[art] || ['#edf2f7', '#2d3748', '#cbd5e0'];
        meldung.style.background = farben[0];
        meldung.style.color = farben[1];
        meldung.style.border = '1px solid ' + farben[2];

        meldung.appendChild(document.createTextNode(text));

        if (zuruecknehmen) {
            const rueck = createEl('span', '', '↩ Rückgängig');
            rueck.style.cssText = 'display:inline-block; margin-top:5px; cursor:pointer; '
                + 'text-decoration:underline; font-weight:600;';
            rueck.addEventListener('click', zuruecknehmen);
            meldung.appendChild(createEl('br'));
            meldung.appendChild(rueck);
        }
        if (anhang) meldung.appendChild(anhang);
    };

    knopf.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        journalNeuAbfragen(knopf, melde).catch(err => {
            console.error('DORA Helper: Journalabfrage abgebrochen.', err);
            melde('Abfrage fehlgeschlagen: ' + err.message, 'fehler');
            knopf.disabled = false;
        });
    });

    leiste.appendChild(knopf);
    leiste.appendChild(meldung);
    huelle.appendChild(leiste);
}

// --- Stapellauf fuer die Batch-QC ------------------------------------------
// Bewusst zweistufig. Erst wird nur geprueft - jeder Datensatz wird in einem
// verborgenen iframe geoeffnet, nachgeschlagen und wieder verworfen, ohne zu
// speichern. Erst danach entscheidet der Mensch, welche der gefundenen
// Aenderungen wirklich geschrieben werden. Ein Massenschreibzugriff auf echte
// Datensaetze soll nicht an einem einzigen Klick haengen.
//
// Der Lauf ist absichtlich seriell: der Server bekommt nicht 50 Formulare auf
// einmal, und der Fortschritt bleibt nachvollziehbar.
// Die Masse des Batch-QC-Knopfes inline mit "important" setzen.
//
// Ueber das Stylesheet ging es nicht: Regeln aus einem Content-Script werden
// VOR die Stylesheets der Seite gehaengt, und eine Theme-Regel wie
// "#content button { padding: 0 }" hat ohnehin die hoehere Spezifitaet als
// unsere Klasse. Dann faellt die Klickflaeche auf die Textbreite zusammen -
// und der Knopf reagiert nur noch ueber der Schrift. Inline mit "important"
// schlaegt jede Regel der Seite.
function setzeKnopfMasse(knopf) {
    const masse = {
        'display': 'inline-flex',
        'align-items': 'center',
        'justify-content': 'center',
        'box-sizing': 'border-box',
        'width': 'auto',
        'min-height': '38px',
        'padding': '8px 18px',
        'margin': '0',
        'line-height': '1.2',
        'background-image': 'none',
        // cursor bewusst NICHT hier: der gesperrte Zustand braucht
        // 'not-allowed', und inline mit important waere das nicht mehr
        // zu ueberschreiben. Das regelt styles.css je Zustand.
        'pointer-events': 'auto',
        'position': 'relative',
        'z-index': '1'
    };
    Object.keys(masse).forEach(eigenschaft => {
        knopf.style.setProperty(eigenschaft, masse[eigenschaft], 'important');
    });
}

// Nachsehen, ob die Klickflaeche wirklich der sichtbaren Flaeche entspricht.
// Weicht sie ab, liegt etwas darueber oder eine Regel hat doch gewonnen -
// dann steht es in der Konsole, statt dass man raten muss.
function pruefeKnopfFlaeche(knopf) {
    try {
        const kasten = knopf.getBoundingClientRect();
        if (!kasten.width || !kasten.height) return;
        const x = Math.round(kasten.left + kasten.width - 6);
        const y = Math.round(kasten.top + kasten.height / 2);
        const getroffen = document.elementFromPoint(x, y);
        if (getroffen && (getroffen === knopf || knopf.contains(getroffen))) return;
        console.warn('DORA Helper: Am Rand des Batch-QC-Knopfes liegt etwas anderes.',
            {
                knopf: Math.round(kasten.width) + '×' + Math.round(kasten.height),
                getroffen: getroffen ? (getroffen.tagName + '.' + getroffen.className) : '(nichts)',
                polsterung: window.getComputedStyle(knopf).padding,
                anzeige: window.getComputedStyle(knopf).display
            });
    } catch (e) { /* Diagnose darf nie stoeren */ }
}

// --- STILLE RAHMEN ---------------------------------------------------------
// Der Stapellauf oeffnet jeden Datensatz in einem verborgenen iframe. Weil
// das Content-Script mit "all_frames": true laeuft, startet es DORT NOCH
// EINMAL komplett: es holt die DOI, baut eine Ergebnisbox und kann ueber
// openPopupWindow sogar ein echtes Browserfenster aufziehen. Bei zwanzig
// Datensaetzen zwanzig Mal - das war der Grund fuer die uebereinander
// liegenden, grau bleibenden Fenster.
//
// Der Rahmen bekommt darum einen Namen, den seine eigene Instanz erkennt und
// daraufhin gar nichts tut. Gesteuert wird das Formular ohnehin von aussen.
const DORA_STILLER_RAHMEN = 'dora-journal-still';

function istStillerRahmen() {
    try {
        return window.name === DORA_STILLER_RAHMEN;
    } catch (e) {
        return false;
    }
}

// --- AUTORENZEILEN IN DER BATCH-QC KOMPAKT HALTEN --------------------------
// Die Zeilen tragen je nach DORA-Stand eine Tabelle, ein Raster oder Flexbox.
// Auf Klassennamen ist darum kein Verlass - wohl aber auf die Eingabefelder
// selbst. Gesucht wird der naechste gemeinsame Vorfahr von mindestens drei
// davon: das ist die Zeile eines Autors. Sie bekommt eine eigene Marke, und
// die Kompaktregeln greifen nur noch darin.
const AUTOR_FELDER = ['[valName]', '[family]', '[given]', '[affiliation]',
    '[section_name]', '[department_name]', '[division_name]'];

function autorFeldAnzahl(el) {
    if (!el || !el.querySelectorAll) return 0;
    let n = 0;
    AUTOR_FELDER.forEach(endung => {
        n += el.querySelectorAll('input[name$="' + endung + '"]').length;
    });
    return n;
}

function markiereAutorenzeilen(doc) {
    if (!doc) return 0;

    const anker = [];
    AUTOR_FELDER.forEach(endung => {
        doc.querySelectorAll('input[name$="' + endung + '"]').forEach(el => anker.push(el));
    });
    if (!anker.length) return 0;

    const zeilen = new Set();
    anker.forEach(feld => {
        // Hochsteigen, bis der Vorfahr die Felder eines ganzen Autors
        // umschliesst - aber nicht so weit, dass er mehrere Autoren fasst.
        let knoten = feld.parentElement;
        let zeile = null;
        let felderDerZeile = 0;
        for (let tiefe = 0; knoten && tiefe < 8; tiefe++) {
            const anzahl = autorFeldAnzahl(knoten);
            if (anzahl >= 3) { zeile = knoten; felderDerZeile = anzahl; break; }
            knoten = knoten.parentElement;
        }
        if (!zeile) return;

        // Weiter hoch, solange kein WEITERER Autor dazukommt: so landet die
        // Marke auf der ganzen Zeile (mitsamt Knopfleiste) statt auf einem
        // <tbody> tief darin - sonst bleibt deren Polsterung stehen.
        for (let tiefe = 0; tiefe < 6; tiefe++) {
            const eltern = zeile.parentElement;
            if (!eltern || eltern === doc.body) break;
            if (autorFeldAnzahl(eltern) !== felderDerZeile) break;
            zeile = eltern;
        }
        zeilen.add(zeile);
    });

    // Wenn ein gefundener Knoten einen anderen gefundenen enthaelt, ist er zu
    // weit oben (er fasst mehrere Autoren) - den lassen wir weg.
    const endgueltig = Array.from(zeilen).filter(a =>
        !Array.from(zeilen).some(b => b !== a && a.contains(b)));

    endgueltig.forEach(zeile => zeile.classList.add('dora-autorenzeile'));
    return endgueltig.length;
}

function journalFormularUrl(pid, instPfad) {
    return '/' + instPfad + '/islandora/object/' + encodeURIComponent(pid) + '/lib4ridora_edit_mods';
}

// Warten, bis das Formular im Rahmen wirklich steht.
//
// Beim Ladeereignis ist ein Drupal-Formular serverseitig schon fertig - kurz
// nachgefasst wird nur fuer Teile, die per AJAX nachkommen. Darum ein kleines
// Budget: es kostet im Normalfall nichts, weil das Journalfeld meist sofort
// da ist, und laesst einen Datensatz ohne Journalfeld nicht minutenlang
// haengen.
function journalAufFormularWarten(rahmen, grenze) {
    const bis = Date.now() + (grenze || 2500);
    return new Promise((fertig) => {
        const schauen = () => {
            let doc = null;
            try { doc = rahmen.contentDocument; } catch (e) { /* gleich behandelt */ }
            if (!doc) { fertig({ doc: null, grund: 'nicht lesbar' }); return; }

            if (doc.querySelector('input[name="host[titleInfo][title]"]')) {
                fertig({ doc: doc, grund: 'journal' }); return;
            }
            if (Date.now() > bis) {
                const formular = doc.getElementById('islandora-xml-form-builder-form')
                    || doc.getElementById('islandora-ingest-form')
                    || doc.querySelector('form.node-form');
                fertig({ doc: doc, grund: formular ? 'formular-ohne-journal' : 'kein-formular' });
                return;
            }
            setTimeout(schauen, 150);
        };
        schauen();
    });
}

// Beschreiben, was im Rahmen statt des Journalfeldes steht - sonst heisst es
// nur "kein Journalfeld" und man weiss nicht, ob es am Datensatz oder am
// Laden lag.
function journalLageBeschreiben(doc) {
    if (!doc) return 'Formular nicht lesbar';
    const titel = (doc.title || '').replace(/\s+/g, ' ').trim();
    if (/zugriff|access denied|anmelden|log in/i.test(titel)) {
        return 'Keine Berechtigung oder nicht angemeldet (Seite: ' + titel + ')';
    }
    const art = doc.getElementById('edit-publication-type');
    const artText = art ? (art.value || '') : '';
    if (artText) return 'Formular geladen, aber kein Journalfeld (Publication Type: ' + artText + ')';
    const formular = doc.getElementById('islandora-xml-form-builder-form')
        || doc.getElementById('islandora-ingest-form');
    if (!formular) return 'Kein Bearbeitungsformular auf der Seite (Seite: ' + (titel || '?') + ')';
    return 'Formular geladen, aber kein Journalfeld darin';
}

// Alles vom Stapellauf wegraeumen: das Fenster und jeden verborgenen Rahmen.
//
// Ein Rahmen ist eine voll gerenderte Drupal-Seite mit eigenem JS. Bleiben
// mehrere davon liegen - etwa weil die Batch-QC geschlossen wurde, waehrend
// ein Lauf noch lief - kostet das nicht nur Speicher, es bringt auch die
// Darstellung durcheinander.
function journalStapelAufraeumen() {
    document.querySelectorAll('iframe.dora-journal-rahmen').forEach(r => {
        try { r.src = 'about:blank'; } catch (e) { /* egal */ }
        try { r.remove(); } catch (e) { /* egal */ }
    });
    const fenster = document.getElementById('dora-journal-stapel');
    if (fenster) fenster.remove();
}

// Beim Verlassen der Seite sicher aufraeumen - ein haengender Rahmen haelt
// sonst eine ganze Seite am Leben.
window.addEventListener('pagehide', journalStapelAufraeumen);

// Einen Datensatz in einem verborgenen iframe oeffnen und dort etwas tun.
function journalImRahmen(pid, instPfad, arbeit, zeitlimit) {
    return new Promise((fertig) => {
        const rahmen = document.createElement('iframe');
        rahmen.className = 'dora-journal-rahmen';
        // Absolut statt fixiert: position:fixed zwingt den Browser zu einer
        // eigenen Zeichenebene, und das fuer ein Dokument, das nie zu sehen
        // ist. Klicks und Tabulator gehen ebenfalls daran vorbei.
        rahmen.style.cssText = 'position:absolute; left:-10000px; top:0; width:1100px; '
            + 'height:760px; border:0; visibility:hidden; pointer-events:none;';
        rahmen.setAttribute('aria-hidden', 'true');
        rahmen.setAttribute('tabindex', '-1');
        // VOR dem Setzen der Adresse: nur dann kennt die Instanz des
        // Content-Scripts im Rahmen ihren Namen schon beim Start.
        rahmen.name = DORA_STILLER_RAHMEN;
        let erledigt = false;

        const schliessen = (ergebnis) => {
            if (erledigt) return;
            erledigt = true;
            clearTimeout(wecker);
            if (ergebnis && ergebnis.behalten) {
                // Offen lassen: beim Speichern spart das ein komplettes
                // Neuladen samt zweiter Abfrage.
                ergebnis.rahmen = rahmen;
            } else {
                // Erst entladen, dann entfernen: sonst laeuft das Skript der
                // Seite im Rahmen unter Umstaenden noch weiter.
                try { rahmen.src = 'about:blank'; } catch (e) { /* egal */ }
                try { rahmen.remove(); } catch (e) { /* egal */ }
            }
            fertig(ergebnis);
        };

        const wecker = setTimeout(
            () => schliessen({ pid: pid, art: 'fehler', text: 'Zeitüberschreitung beim Laden' }),
            zeitlimit || 60000);

        rahmen.addEventListener('load', async () => {
            if (erledigt) return;

            // Das leere Startdokument meldet ebenfalls "load". Faellt der Lauf
            // darauf herein, sieht jeder Datensatz aus wie ein leeres Formular.
            let adresse = '';
            try { adresse = rahmen.contentWindow.location.href; } catch (e) { /* egal */ }
            if (!adresse || adresse === 'about:blank') return;

            const lage = await journalAufFormularWarten(rahmen);
            if (erledigt) return;

            if (lage.grund !== 'journal') {
                schliessen({
                    pid: pid,
                    art: lage.grund === 'nicht lesbar' ? 'fehler' : 'keinjournal',
                    text: journalLageBeschreiben(lage.doc)
                });
                return;
            }

            try {
                const erg = await arbeit(rahmen);
                schliessen(Object.assign({ pid: pid }, erg));
            } catch (err) {
                schliessen({ pid: pid, art: 'fehler', text: String(err && err.message || err) });
            }
        });

        // Erst die Adresse, dann einhaengen - so entsteht gar kein Ladeereignis
        // fuer das leere Startdokument.
        rahmen.src = journalFormularUrl(pid, instPfad);
        document.body.appendChild(rahmen);
    });
}

// Wie viele gepruefte Formulare offen bleiben duerfen.
//
// Zwanzig, weil die Trefferliste genau so viele Publikationen zeigt: mehr
// kann in einem Lauf gar nicht ausgewaehlt sein, und so landet kein
// Datensatz auf dem langsamen Weg (neu laden plus zweite Abfrage).
// Jedes offene Formular ist eine gerenderte Seite - wird der Browser bei
// zwanzig gleichzeitig geaenderten Datensaetzen zaeh, ist diese Zahl die
// einzige Stellschraube.
const JOURNAL_PARKPLAETZE = 20;

// Stufe 1: nachschlagen, nichts speichern.
//
// Datensaetze mit einer Aenderung bleiben offen stehen (bis zur Obergrenze).
// Beim Speichern ist dann nur noch ein Klick noetig statt Neuladen plus
// zweiter Abfrage - das halbiert die Wartezeit des ganzen Laufs.
async function journalStapelPruefen(pids, instPfad, fortschritt, abbruch) {
    const ergebnisse = [];
    let geparkt = 0;

    for (let i = 0; i < pids.length; i++) {
        if (abbruch && abbruch.abgebrochen) break;
        const pid = pids[i];
        fortschritt(i, pids.length, pid, null);

        const erg = await journalImRahmen(pid, instPfad, async (rahmen) => {
            const abfrage = await journalAbfrageAusfuehren(rahmen.contentWindow);
            if (abfrage.art === 'aenderung' && geparkt < JOURNAL_PARKPLAETZE) {
                abfrage.behalten = true;
                geparkt += 1;
            }
            return abfrage;
        });

        // Verweise auf Elemente im Rahmen nicht in der Liste festhalten -
        // ausser dem Rahmen selbst, den brauchen wir noch.
        delete erg.felder; delete erg.posten;
        ergebnisse.push(erg);
        fortschritt(i + 1, pids.length, pid, erg);
    }
    return ergebnisse;
}

// In einem offenen Formular speichern und die Navigation abwarten.
// In einem offenen Formular speichern.
//
// Nicht auf das "load" der Zielseite warten: das faellt erst, wenn auch noch
// jedes Bild und Skript der Objektansicht geladen ist - reine Wartezeit,
// nachdem laengst gespeichert wurde. Es genuegt, dass ein NEUES Dokument da
// ist; danach wird der Rahmen sofort leer geschaltet.
//
// Und wichtiger: "load" allein ist kein Beleg fuers Speichern. Lehnt Drupal
// das Formular ab, liefert es dasselbe Formular mit Fehlermeldungen erneut
// aus - das feuert ebenfalls "load".
//
// Woran es NICHT zu erkennen ist: daran, dass wieder ein Formular da steht.
// DORA fuehrt nach dem Speichern zur Bearbeitung zurueck, das Formular ist
// also auch im Erfolgsfall wieder da. Das verlaessliche Zeichen ist Drupals
// eigene Fehlermeldung.
function journalSpeichern(rahmen, grenze) {
    const vorher = rahmen.contentDocument;
    const knopf = vorher && (vorher.getElementById('edit-submit')
        || vorher.querySelector('input[type="submit"][value="Save"]')
        || vorher.querySelector('input[type="submit"][value="Speichern"]'));
    if (!knopf) return Promise.resolve({ art: 'fehler', text: 'Speichern-Knopf nicht gefunden' });

    return new Promise((fertig) => {
        const bis = Date.now() + (grenze || 90000);

        const schauen = () => {
            let jetzt = null;
            try { jetzt = rahmen.contentDocument; } catch (e) { /* mitten in der Navigation */ }

            // Erst reagieren, wenn die Antwort wirklich ein anderes Dokument ist
            if (jetzt && jetzt !== vorher && jetzt.readyState !== 'loading') {
                const meldung = jetzt.querySelector(
                    '.messages.error, .messages--error, .error.messages, div.error');

                if (meldung) {
                    const text = String(meldung.textContent || '')
                        .replace(/\s+/g, ' ').trim().slice(0, 200);
                    fertig({ art: 'fehler', text: 'Nicht gespeichert – ' + text });
                    return;
                }

                // Gespeichert. Den Rest der Zielseite gar nicht erst laden.
                try { rahmen.src = 'about:blank'; } catch (e) { /* egal */ }
                fertig({ art: 'gespeichert', text: '' });
                return;
            }

            if (Date.now() > bis) { fertig({ art: 'fehler', text: 'Speichern hat nicht geantwortet' }); return; }
            setTimeout(schauen, 120);
        };

        knopf.click();
        setTimeout(schauen, 120);
    });
}

// Stufe 2: speichern.
//
// Steht das Formular noch offen, wird nur gespeichert. Nur fuer Datensaetze
// ohne Parkplatz wird neu geladen - und dann nochmal nachgeschlagen, weil
// der alte Stand nicht mehr im Formular steht.
async function journalStapelSchreiben(eintraege, instPfad, fortschritt, abbruch) {
    const ergebnisse = [];

    for (let i = 0; i < eintraege.length; i++) {
        if (abbruch && abbruch.abgebrochen) break;
        const eintrag = eintraege[i];
        const pid = eintrag.pid;
        fortschritt(i, eintraege.length, pid, null);

        let erg;
        const rahmen = eintrag.rahmen;
        const nochDa = rahmen && rahmen.isConnected && rahmen.contentDocument
            && rahmen.contentDocument.querySelector('input[name="host[titleInfo][title]"]');

        if (nochDa) {
            const gespeichert = await journalSpeichern(rahmen);
            erg = {
                pid: pid,
                art: gespeichert.art,
                text: gespeichert.art === 'gespeichert' ? eintrag.text : gespeichert.text
            };
            try { rahmen.src = 'about:blank'; } catch (e) { /* egal */ }
            try { rahmen.remove(); } catch (e) { /* egal */ }
        } else {
            // Kein Parkplatz mehr gehabt: neu laden und nochmal nachschlagen.
            erg = await journalImRahmen(pid, instPfad, async (r) => {
                const abfrage = await journalAbfrageAusfuehren(r.contentWindow);
                if (abfrage.art !== 'aenderung') {
                    return { art: abfrage.art, text: abfrage.text };
                }
                const gespeichert = await journalSpeichern(r);
                return {
                    art: gespeichert.art,
                    text: gespeichert.art === 'gespeichert' ? abfrage.text : gespeichert.text
                };
            }, 90000);
        }

        ergebnisse.push(erg);
        fortschritt(i + 1, eintraege.length, pid, erg);
    }

    // Was nicht mehr drankam (Abbruch), nicht offen stehen lassen
    journalParkplaetzeRaeumen();
    return ergebnisse;
}

function journalParkplaetzeRaeumen() {
    document.querySelectorAll('iframe.dora-journal-rahmen').forEach(r => {
        try { r.src = 'about:blank'; } catch (e) { /* egal */ }
        try { r.remove(); } catch (e) { /* egal */ }
    });
}

// --- Fenster fuer den Stapellauf -------------------------------------------
const JOURNAL_ARTEN = {
    aenderung: { zeichen: '✱', farbe: '#975a16', hintergrund: '#fffaf0', wort: 'Änderung' },
    gespeichert: { zeichen: '✓', farbe: '#276749', hintergrund: '#f0fff4', wort: 'gespeichert' },
    aktuell: { zeichen: '=', farbe: '#4a5568', hintergrund: '#f7fafc', wort: 'aktuell' },
    mehrdeutig: { zeichen: '?', farbe: '#2a4365', hintergrund: '#ebf8ff', wort: 'mehrdeutig' },
    keintreffer: { zeichen: '–', farbe: '#9b2c2c', hintergrund: '#fff5f5', wort: 'kein Treffer' },
    keinjournal: { zeichen: '·', farbe: '#718096', hintergrund: '#f7fafc', wort: 'kein Journal' },
    fehler: { zeichen: '!', farbe: '#9b2c2c', hintergrund: '#fff5f5', wort: 'Fehler' }
};

function journalStapelFenster(pids, instPfad) {
    if (document.getElementById('dora-journal-stapel')) return;

    const schirm = createEl('div');
    schirm.id = 'dora-journal-stapel';
    schirm.style.cssText = 'position:fixed; inset:0; z-index:2147483000; background:rgba(15,23,42,.55); '
        + 'display:flex; align-items:center; justify-content:center; font-family:"Segoe UI",sans-serif;';

    const kasten = createEl('div');
    kasten.style.cssText = 'background:#fff; width:min(760px,92vw); max-height:86vh; border-radius:10px; '
        + 'display:flex; flex-direction:column; box-shadow:0 20px 50px rgba(0,0,0,.35); overflow:hidden;';

    const kopf = createEl('div');
    kopf.style.cssText = 'padding:14px 18px; border-bottom:1px solid #e2e8f0; display:flex; '
        + 'justify-content:space-between; align-items:center; background:#f8fafc;';
    const titel = createEl('div', '', '⟳ Journal für ' + pids.length + ' Datensätze prüfen');
    titel.style.cssText = 'font-weight:700; color:#1a202c;';
    const zu = createEl('span', '', '✕');
    zu.style.cssText = 'cursor:pointer; font-size:18px; color:#718096; padding:0 6px;';
    kopf.appendChild(titel);
    kopf.appendChild(zu);

    const hinweis = createEl('div');
    hinweis.style.cssText = 'padding:10px 18px; font-size:12px; color:#4a5568; background:#fffaf0; '
        + 'border-bottom:1px solid #f6e05e; line-height:1.5;';
    hinweis.textContent = 'Erst wird nur geprüft: jeder Datensatz wird kurz im Hintergrund geöffnet, '
        + 'das Journal über die Autovervollständigung des Formulars nachgeschlagen und wieder '
        + 'verworfen. Gespeichert wird nichts, bevor Sie es unten ausdrücklich auslösen.';

    const balkenHuelle = createEl('div');
    balkenHuelle.style.cssText = 'height:4px; background:#e2e8f0;';
    const balken = createEl('div');
    balken.style.cssText = 'height:100%; width:0%; background:#3182ce; transition:width .2s;';
    balkenHuelle.appendChild(balken);

    const stand = createEl('div');
    stand.style.cssText = 'padding:8px 18px; font-size:12px; color:#4a5568; border-bottom:1px solid #edf2f7;';
    stand.textContent = 'Bereit.';

    const liste = createEl('div');
    liste.style.cssText = 'flex:1; overflow-y:auto; padding:4px 0; font-size:12px;';

    const fuss = createEl('div');
    fuss.style.cssText = 'padding:12px 18px; border-top:1px solid #e2e8f0; display:flex; gap:8px; '
        + 'align-items:center; background:#f8fafc;';

    const knopfStil = (farbe) => 'padding:8px 16px; border:none; border-radius:6px; cursor:pointer; '
        + 'font-weight:600; font-size:13px; color:#fff; background:' + farbe + ';';

    const starten = createEl('button', '', 'Prüfung starten');
    starten.type = 'button';
    starten.style.cssText = knopfStil('#3182ce');

    const abbrechen = createEl('button', '', 'Abbrechen');
    abbrechen.type = 'button';
    abbrechen.style.cssText = knopfStil('#a0aec0');
    abbrechen.style.display = 'none';

    const schreiben = createEl('button', '', 'Ausgewählte speichern');
    schreiben.type = 'button';
    schreiben.style.cssText = knopfStil('#dd6b20');
    schreiben.style.display = 'none';

    const zusammen = createEl('div');
    zusammen.style.cssText = 'margin-left:auto; font-size:12px; color:#4a5568; text-align:right;';

    fuss.appendChild(starten);
    fuss.appendChild(abbrechen);
    fuss.appendChild(schreiben);
    fuss.appendChild(zusammen);

    kasten.appendChild(kopf);
    kasten.appendChild(hinweis);
    kasten.appendChild(balkenHuelle);
    kasten.appendChild(stand);
    kasten.appendChild(liste);
    kasten.appendChild(fuss);
    schirm.appendChild(kasten);
    document.body.appendChild(schirm);

    const abbruch = { abgebrochen: false };
    let ergebnisse = [];
    const haken = {};   // pid -> checkbox

    const schliessen = () => {
        abbruch.abgebrochen = true;
        journalStapelAufraeumen();
    };
    zu.addEventListener('click', schliessen);

    function zeileZeichen(erg, mitHaken) {
        const art = JOURNAL_ARTEN[erg.art] || JOURNAL_ARTEN.fehler;
        const zeile = createEl('div');
        zeile.style.cssText = 'display:flex; gap:9px; padding:7px 18px; border-bottom:1px solid #f7fafc; '
            + 'align-items:flex-start; background:' + art.hintergrund + ';';

        if (mitHaken) {
            const h = document.createElement('input');
            h.type = 'checkbox';
            h.checked = true;
            h.style.marginTop = '2px';
            haken[erg.pid] = h;
            zeile.appendChild(h);
        } else {
            const z = createEl('span', '', art.zeichen);
            z.style.cssText = 'width:13px; font-weight:700; color:' + art.farbe + ';';
            zeile.appendChild(z);
        }

        const rechts = createEl('div');
        rechts.style.cssText = 'min-width:0; flex:1;';
        const kopfzeile = createEl('div');
        kopfzeile.style.cssText = 'font-weight:600; color:#2d3748;';
        kopfzeile.textContent = erg.pid + ' · ' + art.wort;
        rechts.appendChild(kopfzeile);

        if (erg.text) {
            const detail = createEl('div', '', erg.text);
            detail.style.cssText = 'color:' + art.farbe + '; white-space:pre-line; margin-top:2px;';
            rechts.appendChild(detail);
        }
        if (erg.kandidaten && erg.kandidaten.length) {
            const k = createEl('div', '', 'Gefunden: ' + erg.kandidaten.slice(0, 5).join(' · ')
                + (erg.kandidaten.length > 5 ? ' …' : ''));
            k.style.cssText = 'color:#4a5568; margin-top:2px; font-style:italic;';
            rechts.appendChild(k);
        }

        zeile.appendChild(rechts);
        liste.appendChild(zeile);
    }

    function zaehlen(liste2) {
        const n = {};
        liste2.forEach(e => { n[e.art] = (n[e.art] || 0) + 1; });
        return Object.keys(n)
            .map(a => (JOURNAL_ARTEN[a] || JOURNAL_ARTEN.fehler).wort + ': ' + n[a])
            .join(' · ');
    }

    const fortschritt = (fertig, gesamt, pid, erg) => {
        balken.style.width = Math.round(fertig / gesamt * 100) + '%';
        stand.textContent = erg
            ? fertig + ' von ' + gesamt + ' geprüft'
            : fertig + 1 + ' von ' + gesamt + ': ' + pid + ' …';
    };

    starten.addEventListener('click', async () => {
        starten.style.display = 'none';
        abbrechen.style.display = '';
        liste.replaceChildren();
        abbruch.abgebrochen = false;
        // Ein zweiter Durchgang faengt bei null an: was vom ersten noch
        // offen steht, wird nicht mehr gebraucht.
        journalParkplaetzeRaeumen();

        ergebnisse = await journalStapelPruefen(pids, instPfad, (f, g, pid, erg) => {
            fortschritt(f, g, pid, erg);
            if (erg) zeileZeichen(erg, false);
        }, abbruch);

        abbrechen.style.display = 'none';
        const zuSchreiben = ergebnisse.filter(e => e.art === 'aenderung');
        zusammen.textContent = zaehlen(ergebnisse);
        stand.textContent = abbruch.abgebrochen
            ? 'Abgebrochen nach ' + ergebnisse.length + ' von ' + pids.length + '.'
            : 'Prüfung fertig.';

        if (!zuSchreiben.length) {
            starten.style.display = '';
            starten.textContent = 'Nochmal prüfen';
            return;
        }

        // Nur die Aenderungen erneut zeigen - diesmal zum Ankreuzen.
        liste.replaceChildren();
        const ueber = createEl('div', '', zuSchreiben.length
            + ' Datensätze würden geändert. Abwählen, was nicht geschrieben werden soll:');
        ueber.style.cssText = 'padding:9px 18px; font-weight:600; color:#975a16; background:#fffaf0;';
        liste.appendChild(ueber);
        zuSchreiben.forEach(e => zeileZeichen(e, true));

        schreiben.style.display = '';
        schreiben.textContent = 'Ausgewählte speichern (' + zuSchreiben.length + ')';
    });

    abbrechen.addEventListener('click', () => {
        abbruch.abgebrochen = true;
        abbrechen.textContent = 'Breche ab …';
    });

    schreiben.addEventListener('click', async () => {
        // Die ganzen Ergebnisse weiterreichen: darin steckt der offene
        // Rahmen, in dem nur noch gespeichert werden muss.
        const gewaehlt = ergebnisse
            .filter(e => e.art === 'aenderung' && haken[e.pid] && haken[e.pid].checked);
        if (!gewaehlt.length) { stand.textContent = 'Nichts ausgewählt.'; return; }

        schreiben.style.display = 'none';
        abbrechen.style.display = '';
        abbrechen.textContent = 'Abbrechen';
        liste.replaceChildren();
        hinweis.textContent = 'Es wird jetzt geschrieben. Die geprüften Formulare stehen '
            + 'noch offen – dort ist nur noch ein Klick nötig.';
        abbruch.abgebrochen = false;

        const geschrieben = await journalStapelSchreiben(gewaehlt, instPfad, (f, g, pid, erg) => {
            balken.style.width = Math.round(f / g * 100) + '%';
            stand.textContent = erg ? f + ' von ' + g + ' gespeichert' : (f + 1) + ' von ' + g + ': ' + pid + ' …';
            if (erg) zeileZeichen(erg, false);
        }, abbruch);

        abbrechen.style.display = 'none';
        starten.style.display = '';
        starten.textContent = 'Nochmal prüfen';
        zusammen.textContent = zaehlen(geschrieben);
        stand.textContent = abbruch.abgebrochen ? 'Abgebrochen.' : 'Fertig.';
    });
}

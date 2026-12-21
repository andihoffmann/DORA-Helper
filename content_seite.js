// content_seite.js - Dora Lib4ri Helper: Handbuch (Wiki) und Seitenbeobachter (startObserver, scanAndInject)
// Teil des Inhaltsskripts; Reihenfolge siehe manifest.json (content.js zuerst).

// --- HANDBUCH (WIKI) ------------------------------------------------------
// Die Hausregeln stehen im DORA-Handbuch (Confluence). Sie liegen hier als
// statischer, nach Formularfeldern geordneter Auszug (handbuch.json, erzeugt
// von scripts/handbuch/erzeuge_handbuch.js aus dem Wiki-Export des Projekts
// DORA-MCP-Checker).
//
// Warum als Auszug und nicht per Abfrage: Die Wissensbasis dort ist eine
// Chroma-SQLite mit lokalem Einbettungsmodell - eine Erweiterung kann weder
// SQLite lesen noch Vektoren rechnen, und es soll kein lokaler Dienst laufen
// muessen. So ist die Pruefung offline, ohne Kosten und ohne Infrastruktur;
// derselbe Auszug ist spaeter der Kontext fuer eine LLM-Beurteilung.
// ---------------------------------------------------------------------------

let handbuchDaten = null;
let handbuchLaedt = null;

// Beschriftungen der Validierung -> Themen im Handbuch-Auszug
const HANDBUCH_FELD_ALIASE = {
    'Start Page': 'Pages',
    'End Page': 'Pages',
    'Pages': 'Pages',
    'Article Title': 'Article Title',
    'Title': 'Title',
    'Conference Name': 'Conference Name',
    'Proceedings Title': 'Proceedings Title',
    'Journal Title': 'Journal Title',
    'Series Title': 'Series Title',
    'Book Title': 'Book Title',
    'Keywords': 'Keywords',
    'Abstract': 'Abstract',
    'Authors': 'Authors',
    'Author': 'Authors',
    'Editors': 'Editors',
    'Publisher': 'Publisher',
    'Publication Status': 'Publication Status',
    'Publication Type': 'Publication Type',
    'Volume': 'Volume',
    'Issue': 'Issue',
    'Language': 'Language',
    'Funding': 'Funding',
    'Quality Control': 'Quality Control',
    'Quality Control ID': 'Quality Control',
    'DOI': 'Identifiers',
    'ISBN': 'Identifiers',
    'ISSN': 'Identifiers',
    'Affiliation': 'Affiliation',
    'Document Availability': 'Document Availability',
    'Conditions of Reuse': 'Conditions of Reuse'
};

// Handbuch direkt am Feld: neben jeder bekannten Beschriftung sitzt ein
// kleines 📖. Das ist der Weg, der unabhaengig von Fehlern funktioniert -
// vorher hing das Handbuch nur unter Fehlermeldungen und war damit auf
// sauberen Datensaetzen unsichtbar.
function injectHandbuchButtons() {
    if (!isEditPage || typeof isEditPage !== 'function' || !isEditPage()) return;

    ladeHandbuch((daten) => {
        if (!daten || !daten.felder) return;

        document.querySelectorAll('label[for]').forEach(label => {
            if (label.dataset.doraHandbuch) return;

            const text = (label.innerText || label.textContent || '').trim();
            if (!text) return;

            const feld = handbuchFeldZuBeschriftung(text, daten);
            if (!feld) return;

            label.dataset.doraHandbuch = feld;
            label.appendChild(handbuchKnopf(label, feld, daten));
        });
    });
}

// Beschriftung im Formular -> Feld im Handbuch-Auszug. Erst die Aliase,
// dann der laengste passende Feldname (damit "Journal Title" nicht an
// "Title" haengen bleibt).
function handbuchFeldZuBeschriftung(beschriftung, daten) {
    const roh = beschriftung.replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ').trim();
    const klein = roh.toLowerCase();

    const direkt = Object.keys(HANDBUCH_FELD_ALIASE)
        .filter(k => klein === k.toLowerCase())
        .map(k => HANDBUCH_FELD_ALIASE[k])[0];
    if (direkt && daten.felder[direkt]) return direkt;

    const kandidaten = Object.keys(HANDBUCH_FELD_ALIASE)
        .filter(k => klein.indexOf(k.toLowerCase()) !== -1)
        .sort((a, b) => b.length - a.length);
    for (const k of kandidaten) {
        const feld = HANDBUCH_FELD_ALIASE[k];
        if (daten.felder[feld]) return feld;
    }
    return '';
}

function handbuchKnopf(label, feld, daten) {
    // Aussehen kommt aus styles.css - damit die Alarm-Klasse es überschreiben
    // kann, wenn die Prüfung das Feld beanstandet.
    const knopf = createEl('span', 'dora-handbuch-knopf', '📖');
    knopf.title = `DORA-Handbuch zu «${feld}» anzeigen`;

    knopf.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();

        // Zweiter Klick schliesst wieder
        if (schliesseHandbuchAmFeld(feld)) return;
        oeffneHandbuchAmFeld(feld, daten, false);
    });

    return knopf;
}

// Handbuch zu einem Feld im Formular oeffnen und dorthin springen. Wird vom
// Symbol an der Beschriftung und vom Eintrag in der Fehlerliste benutzt -
// dort ist ein aufklappbarer Kasten im schmalen Panel unpraktisch.
function oeffneHandbuchAmFeld(feld, daten, mitSprung) {
    const label = document.querySelector('label[data-dora-handbuch="' + feld + '"]');
    if (!label) return false;

    const huelle = label.closest('.form-item') || label.parentElement;
    if (!huelle) return false;

    let kasten = huelle.querySelector('.dora-handbuch-kasten');
    if (!kasten) {
        kasten = handbuchKasten(feld, daten);
        huelle.appendChild(kasten);
    }

    if (mitSprung) {
        macheFeldSichtbar(huelle);
        if (typeof huelle.scrollIntoView === 'function') {
            try {
                huelle.scrollIntoView({ behavior: 'instant', block: 'center' });
            } catch (e) {
                huelle.scrollIntoView(true);
            }
        }

        // Kurz hervorheben, damit klar ist, wohin gesprungen wurde
        kasten.classList.remove('dora-handbuch-kasten-blitz');
        void kasten.offsetWidth;
        kasten.classList.add('dora-handbuch-kasten-blitz');
        setTimeout(() => kasten.classList.remove('dora-handbuch-kasten-blitz'), 1400);
    }

    return true;
}

// Zugeklappte Fieldsets und nicht gewaehlte Reiter oberhalb des Feldes
// oeffnen. Ohne das springt der Browser zu etwas Unsichtbarem und der Sprung
// aus der Fehlerliste wirkt wie ein Aussetzer.
//
// Der Aufstieg endet bewusst am Formular: ein Walk bis zum body hat frueher
// den Seitenrahmen mit aufgedeckt (Menue, versteckte Kopfzeilen). Und
// display:none wird nur an den Huellen aufgehoben, die Drupal selbst zum
// Zuklappen benutzt - nirgends sonst.
function macheFeldSichtbar(el) {
    const grenze = el.closest('form') || document.body;
    let knoten = el;

    while (knoten && knoten !== grenze) {
        if (knoten.classList && knoten.classList.contains('collapsed')) {
            // Drupal 7: fieldset.collapsible.collapsed versteckt .fieldset-wrapper
            knoten.classList.remove('collapsed');
            const inhalt = knoten.querySelector(':scope > .fieldset-wrapper');
            if (inhalt && inhalt.style.display === 'none') inhalt.style.removeProperty('display');
        }

        // Islandora-Fieldpanels / vertikale Reiter: den zugehoerigen Reiter waehlen
        if (knoten.id && knoten.classList
            && (knoten.classList.contains('vertical-tabs-pane')
                || knoten.classList.contains('horizontal-tabs-pane'))) {
            const reiter = document.querySelector('a[href="#' + knoten.id + '"]');
            if (reiter) { try { reiter.click(); } catch (e) { /* egal */ } }
        }

        knoten = knoten.parentElement;
    }
}

function schliesseHandbuchAmFeld(feld) {
    const label = document.querySelector('label[data-dora-handbuch="' + feld + '"]');
    const huelle = label ? (label.closest('.form-item') || label.parentElement) : null;
    const kasten = huelle ? huelle.querySelector('.dora-handbuch-kasten') : null;
    if (kasten) { kasten.remove(); return true; }
    return false;
}

function handbuchKasten(feld, daten) {
    const kasten = createEl('div', 'dora-handbuch-kasten');
    kasten.style.cssText = 'margin:6px 0 10px 0; padding:8px 10px; background:#ebf8ff; '
        + 'border-left:4px solid #2b6cb0; border-radius:4px; font-size:12px; '
        + 'line-height:1.45; color:#2a4365; max-height:260px; overflow-y:auto;';

    const abschnitte = daten.felder[feld] || [];
    abschnitte.forEach((abschnitt, index) => {
        const kopf = createEl('div', '', abschnitt.thema);
        kopf.style.cssText = 'font-weight:700; margin:' + (index ? '8px' : '0') + ' 0 4px 0;';
        kasten.appendChild(kopf);

        (abschnitt.regeln || []).slice(0, 12).forEach(regel => {
            const zeile = createEl('div', '', '• ' + regel);
            zeile.style.marginBottom = '3px';
            kasten.appendChild(zeile);
        });

        if ((abschnitt.regeln || []).length > 12) {
            const rest = createEl('div', '', `… ${abschnitt.regeln.length - 12} weitere Punkte im Wiki`);
            rest.style.cssText = 'font-style:italic; color:#4a5568;';
            kasten.appendChild(rest);
        }

        const quelle = createEl('div', '', `Handbuch-Seite ${abschnitt.seitenId}`
            + (abschnitt.fassungen > 1 ? ` · ${abschnitt.fassungen} Fassungen im Export` : ''));
        quelle.style.cssText = 'margin-top:4px; font-size:0.9em; color:#4a5568; font-style:italic;';
        kasten.appendChild(quelle);
    });

    const fuss = createEl('div', '', `Auszug vom ${(daten.auszug && daten.auszug.erzeugt) || '?'} · Klick auf 📖 schliesst wieder`);
    fuss.style.cssText = 'margin-top:6px; padding-top:4px; border-top:1px solid #bee3f8; '
        + 'font-size:0.85em; color:#4a5568;';
    kasten.appendChild(fuss);

    return kasten;
}

function ladeHandbuch(callback) {
    if (handbuchDaten) { callback(handbuchDaten); return; }
    if (handbuchLaedt) { handbuchLaedt.push(callback); return; }

    handbuchLaedt = [callback];
    const fertig = (daten) => {
        handbuchDaten = daten || { felder: {} };
        const warteschlange = handbuchLaedt || [];
        handbuchLaedt = null;
        warteschlange.forEach(cb => cb(handbuchDaten));
    };

    try {
        fetch(chrome.runtime.getURL('handbuch.json'))
            .then(antwort => antwort.ok ? antwort.json() : null)
            .then(fertig)
            .catch(() => fertig(null));
    } catch (e) {
        fertig(null);
    }
}

// Die Regeln eines Feldes, die zur Meldung passen. Sortiert nach Wortueber-
// lappung mit der Meldung, damit bei "Sentence case" auch die Regel zur
// Schreibweise oben steht und nicht die zur Bedienung des Feldes.
function handbuchRegelnFuer(feldBeschriftung, meldung, daten) {
    const felder = (daten && daten.felder) || {};
    const schluessel = HANDBUCH_FELD_ALIASE[feldBeschriftung]
        || Object.keys(felder).find(f => f.toLowerCase() === String(feldBeschriftung).toLowerCase());
    const abschnitte = schluessel ? felder[schluessel] : null;
    if (!abschnitte || !abschnitte.length) return null;

    const stoppwoerter = ['bitte', 'sollte', 'muss', 'ist', 'und', 'oder', 'der', 'die', 'das',
        'ein', 'eine', 'von', 'mit', 'für', 'nicht', 'wird', 'werden', 'enthält', 'scheint'];
    // Meldungen und Handbuchtext benutzen andere Woerter fuer dieselbe
    // Sache - ohne Bruecke gewinnt sonst eine zufaellige Regel.
    const SYNONYME = [
        [/title case|sentence case|gross geschrieben|grossbuchstaben|kleinanfang|funktionsw/i,
         ['sentence', 'case', 'gross', 'klein', 'schreibweise', 'eigennamen', 'akronyme']],
        [/schreibweise|formatierung/i, ['schreibweise', 'gross', 'klein', 'formatierung']],
        [/fehlt|leer|erforderlich/i, ['muss', 'immer', 'pflicht', 'erfasst', 'eingeben']],
        [/seite|page/i, ['seite', 'seitenzahl', 'bis', 'von']],
        [/sprache|language/i, ['sprache', 'hauptsprache']]
    ];
    const zusatz = [];
    SYNONYME.forEach(([muster, woerter]) => {
        if (muster.test(String(meldung || ''))) zusatz.push(...woerter);
    });

    const begriffe = zusatz.concat(String(meldung || '').toLowerCase()
        .split(/[^a-zà-öø-ÿ]+/)
        .filter(w => w.length > 3 && stoppwoerter.indexOf(w) === -1));

    const bewertet = [];
    abschnitte.forEach(abschnitt => {
        (abschnitt.regeln || []).forEach(regel => {
            const klein = regel.toLowerCase();
            const punkte = begriffe.reduce((summe, b) => summe + (klein.indexOf(b) !== -1 ? 1 : 0), 0);
            bewertet.push({ regel: regel, punkte: punkte, thema: abschnitt.thema, seitenId: abschnitt.seitenId });
        });
    });

    bewertet.sort((a, b) => b.punkte - a.punkte);
    return {
        feld: schluessel,
        thema: abschnitte[0].thema,
        seitenId: abschnitte[0].seitenId,
        regeln: bewertet.slice(0, 3),
        anzahl: bewertet.length
    };
}

// Unter eine Fehlermeldung das passende Handbuch-Zitat haengen (aufklappbar).
// Unter eine Fehlermeldung einen Verweis haengen, der zum Feld im Formular
// springt und dort das Handbuch aufschlaegt. Ein Kasten im schmalen
// Fehlerpanel war unpraktisch - die Regel gehoert an das Feld.
function haengeHandbuchAn(li, feldBeschriftung, meldung) {
    if (!li || !feldBeschriftung) return;

    ladeHandbuch((daten) => {
        const treffer = handbuchRegelnFuer(feldBeschriftung, meldung, daten);
        if (!treffer || !treffer.regeln.length) return;
        if (!document.body.contains(li)) return;

        const amFeld = !!document.querySelector('label[data-dora-handbuch="' + treffer.feld + '"]');

        const verweis = createEl('span', '', amFeld ? '📖 Regel am Feld zeigen' : '📖 Handbuch');
        verweis.style.cssText = 'cursor:pointer; font-size:0.8em; color:#2b6cb0; '
            + 'text-decoration:underline; margin-left:4px; white-space:nowrap;';
        verweis.title = amFeld
            ? 'Springt zum Feld und schlägt dort das Handbuch auf'
            : 'Was das DORA-Handbuch zu «' + treffer.feld + '» sagt';

        // Rückfall, wenn das Feld gerade nicht im Formular steht: die Regeln
        // direkt hier aufklappen.
        const kasten = createEl('div');
        kasten.style.cssText = 'display:none; margin:4px 0 2px 0; padding:5px 7px; '
            + 'background:#ebf8ff; border-left:3px solid #2b6cb0; border-radius:3px; '
            + 'font-size:0.8em; color:#2a4365; line-height:1.35;';
        treffer.regeln.forEach(r => {
            const zeile = createEl('div', '', '• ' + r.regel);
            zeile.style.marginBottom = '3px';
            kasten.appendChild(zeile);
        });
        const quelle = createEl('div', '',
            'Handbuch: ' + treffer.thema + (treffer.seitenId ? ' (Seite ' + treffer.seitenId + ')' : ''));
        quelle.style.cssText = 'margin-top:4px; font-size:0.92em; color:#4a5568; font-style:italic;';
        kasten.appendChild(quelle);

        verweis.onclick = (e) => {
            e.stopPropagation();
            e.preventDefault();
            if (oeffneHandbuchAmFeld(treffer.feld, daten, true)) return;
            kasten.style.display = kasten.style.display === 'none' ? 'block' : 'none';
        };

        li.appendChild(document.createTextNode(' '));
        li.appendChild(verweis);
        li.appendChild(kasten);
    });
}


function startObserver() {
    // In einem stillen Rahmen des Stapellaufs bleibt alles aus: dort wird das
    // Formular von aussen gesteuert. Ohne das baut jede Kopie hier eine
    // Ergebnisbox, holt die DOI und zieht womoeglich ein Fenster auf.
    if (istStillerRahmen()) {
        dhLog('DORA Helper: stiller Rahmen des Stapellaufs - keine Oberflaeche.');
        return;
    }

    // Initialize PSI Data (async)
    if (typeof initPsiData === 'function') {
        initPsiData().then(() => {
            // Re-validate once data is loaded
            validateForm();
        }).catch(e => console.warn("DORA Helper: PSI Data Init failed", e));
    }

    scanAndInjectGemessen();
    const observer = new MutationObserver((mutations) => {
        if (observerTimeout) clearTimeout(observerTimeout);
        observerTimeout = setTimeout(() => { scanAndInjectGemessen(); }, 500);
    });
    observer.observe(document.body, { childList: true, subtree: true });
}

// Laufzeitmessung fuer scanAndInject (nur mit eingeschalteten Debug-Ausgaben
// sichtbar): jeder Durchlauf ueber 50 ms wird gemeldet, dazu alle 20
// Durchlaeufe eine Zusammenfassung. So laesst sich im Alltag sehen, ob die
// Pruefung nach Formularaenderungen spuerbar bremst.
const scanMessung = { anzahl: 0, summe: 0, max: 0 };

function scanAndInjectGemessen() {
    const t0 = performance.now();
    try {
        scanAndInject();
    } finally {
        const ms = performance.now() - t0;
        scanMessung.anzahl++;
        scanMessung.summe += ms;
        scanMessung.max = Math.max(scanMessung.max, ms);
        if (ms > 50) dhLog(`DORA Helper: scanAndInject dauerte ${ms.toFixed(0)} ms`);
        if (scanMessung.anzahl % 20 === 0) {
            dhLog(`DORA Helper: scanAndInject ${scanMessung.anzahl}x, Mittel `
                + `${(scanMessung.summe / scanMessung.anzahl).toFixed(1)} ms, Maximum ${scanMessung.max.toFixed(0)} ms`);
        }
    }
}

function scanAndInject() {
    // NEW: Check for Search Page for Batch QC feature
    if (isSearchPage()) {
        chrome.storage.local.get({ enableBatchQc: true }, function (result) {
            if (result.enableBatchQc) {
                injectBatchQcButton();
            } else {
                const btn = document.getElementById('dora-batch-qc-btn');
                if (btn) btn.remove();
            }
        });
        return;
    }

    // SECURITY / PERFORMANCE: Only run on Edit or Ingest Forms
    if (!isEditPage()) return;

    // Handbuch-Knöpfe an den Feldbeschriftungen - unabhängig davon, ob die
    // Prüfung etwas beanstandet.
    injectHandbuchButtons();

    // 1. Check URL parameters for DOI (Ingest workflow)
    let urlParams = new URLSearchParams(window.location.search);
    let urlDoi = urlParams.get('doi');

    // Fallback: Check inline scripts (Drupal POSTs might hide URL params from the address bar)
    if (!urlDoi) {
        const scripts = document.querySelectorAll('script');
        for (let script of scripts) {
            if (script.textContent.includes('Drupal.settings') && script.textContent.includes('doi=')) {
                const match = script.textContent.match(/[?&]doi=(10\.\d{4,9}\/[^&_"'\\]+)/i);
                if (match) {
                    urlDoi = decodeURIComponent(match[1]);
                    break;
                }
            }
        }
    }

    const currentPidForStorage = window.location.href.match(/islandora\/object\/([^/]+)/) ? decodeURIComponent(window.location.href.match(/islandora\/object\/([^/]+)/)[1]) : 'ingest';

    if (urlDoi) {
        sessionStorage.setItem('dora_helper_current_doi_' + currentPidForStorage, urlDoi);
    }

    const doiInput = document.getElementById('edit-identifiers-doi');
    if (doiInput) {
        if (!document.getElementById('dora-helper-btn')) {
            injectDOIButton(doiInput);
            doiInput.addEventListener('input', (e) => {
                const val = e.target.value.trim();
                if (val) sessionStorage.setItem('dora_helper_current_doi_' + currentPidForStorage, val);
            });
        }
        const currentDoi = doiInput.value.trim();
        if (currentDoi) {
            sessionStorage.setItem('dora_helper_current_doi_' + currentPidForStorage, currentDoi);
        }
    }

    if (doiInput && doiInput.value.trim() && doiInput.value.trim() !== lastAutoFetchedDoi) {
        const currentDoi = doiInput.value.trim();
        lastAutoFetchedDoi = currentDoi;
        showLoadingBox();
        performFetch(currentDoi);
    }

    const topicContainer = findKeywordContainer();
    if (topicContainer && !document.getElementById('dora-keyword-manager')) {
        injectKeywordManager(topicContainer);
    }
    injectTagButtons();
    injectBulkDataTool();
    injectScopusEidImportButton();
    injectCaseChanger();
    injectFormelzeichen();
    injectDoraAutocompletes();
    injectJournalReloadButton();
    injectFundingFormPanel();

    validateForm();
    try { pluploadNamenMerken(); } catch (e) { console.warn('DORA Helper: Upload-Namen', e); }
    initPdfLicenseChecker();
}

function findKeywordContainer() {
    let el = document.querySelector('.form-item-topics');
    if (el) return el;
    const labels = document.querySelectorAll('label');
    for (const label of labels) {
        if (((label.innerText || label.textContent || '').toLowerCase()).includes('keywords') || ((label.innerText || label.textContent || '').toLowerCase()).includes('topics')) {
            return label.closest('.form-item') || label.parentNode;
        }
    }
    const inputByName = document.querySelector('input[name^="topics"]');
    if (inputByName) return inputByName.closest('.form-item') || inputByName.parentNode.parentNode;
    return null;
}

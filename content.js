// content.js - Dora Lib4ri Helper
// Version: 2.89

// Debug-Ausgaben: console.log nur, wenn in den Einstellungen "Debug-Ausgaben"
// eingeschaltet ist (Abschnitt "Fehlersuche"). Warnungen und Fehler bleiben.
// var statt let: dhLog darf schon vor dieser Zeile aufgerufen werden.
var dhDebug = false;
try {
    chrome.storage.local.get({ debugLogs: false }, r => { dhDebug = Boolean(r && r.debugLogs); });
    if (chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((aenderungen, bereich) => {
            if (bereich === 'local' && aenderungen.debugLogs) dhDebug = Boolean(aenderungen.debugLogs.newValue);
        });
    }
} catch (e) { /* ohne Speicherzugriff bleibt Debug aus */ }
function dhLog(...args) {
    if (dhDebug) console.log(...args);
}

let observerTimeout = null;
let dragSrcEl = null;
let lastAutoFetchedDoi = "";
let cachedExceptions = [];
let isMouseOverHandle = false;
let isSummaryMinimized = false; // Status für das Fehler-Panel
let lastErrorsHash = "";      // Zum Vergleichen der Fehlerliste
let lastMinimizedState = null; // Zum Vergleichen des Status
let cachedCrossrefLicenseUrl = null;
let cachedCrossrefMapped = null;
let cachedCrossrefDoi = null;
let isKeywordManagerOpen = false;

// Erkennt Eingabefelder des Funding-Bereichs (Drupal/Islandora-Formular)
const FUNDING_FIELD_HINT = /fund|award|grant|f(oe|ö)rder|atitle|anumber|fstream/i;

// Der Funding-Bereich in DORA: "Funding (only EC and SNSF Projects)"
// funder_name/funding_stream sind <select>, funder_identifier ist hidden,
// award_number ist readonly und wird sonst vom Autocomplete gefuellt.
const FUNDING_CONTAINER_SELECTORS = [
    '.form-item-extension-funding-references',
    '[class*="funding-references"]',
    '[class*="form-item-extension-funding"]'
];

// Rollen-Erkennung pro Zeile: spezifische Muster zuerst
const FUNDING_ROLE_PATTERNS = {
    awardNumber: [/\banumber\b/i, /award[\s_-]?number/i, /grant[\s_-]?number/i, /project[\s_-]?number/i, /\[number\]/i, /\bcode\b/i],
    funderIdentifier: [/\bfid\b/i, /funder[\s_-]?identifier/i, /funder[\s_-]?id\b/i, /\bidentifier\b/i],
    fundingStream: [/\bfstream\b/i, /funding[\s_-]?stream/i, /\bstream\b/i, /programme?\b/i],
    funderName: [/\bfname\b/i, /funder[\s_-]?name/i, /\bfunder\b/i, /\bagency\b/i, /f(oe|ö)rder(er|organisation)/i],
    awardTitle: [/\batitle\b/i, /award[\s_-]?title/i, /project[\s_-]?title/i, /\btitle\b/i]
};

let cachedFundingSuggestions = null;
let fundingPanelRender = null;   // Re-Render des Formular-Panels (Sammel-Eintrag)
let fundingPanelLastState = null; // Diagnose: nur bei Zustandswechsel loggen
let lastOaIsHybrid = null;       // Ergebnis des OA-Abgleichs für den #hybrid-Tag

const SUPPLEMENT_TEXT_RE = /supplement|supporting[\s_-]?information|electronic[\s_-]?supplementary|zusatzmaterial|\besm\b|supp?[\s_-]?mat|_si_\d|\bsi[_-]\d{3}/i;
// Nur echte Navigationsziele ausschliessen - "/journal" darf nicht auf
// figshares Pfad "/journal_contribution/..." zutreffen.
const SUPPLEMENT_SKIP_RE = /supplement(ary)?[\s_-]?(issue|series)|\/journals?(\/|$)|\/issues?(\/|$)/i;
const SUPPLEMENT_EXT_RE = /\.(pdf|docx?|xlsx?|csv|zip|txt|pptx?|tif{1,2}|mp4|xml)(\?|$)/i;
// Verlage verlinken Zusatzmaterial oft direkt ins Repositorium (ACS z.B. nach
// figshare). Solche Links tragen das Wort "supplement" nicht im Pfad.
const SUPPLEMENT_REPO_RE = /(figshare\.com|zenodo\.org|datadryad\.org|dryad|osf\.io|pangaea\.de|dataverse\.|researchdata\.|opendata\.eawag|eric\.eawag|envidat\.ch)/i;

// Verlage antworten auf automatisierte Abrufe teils mit einer Sperrseite
// (HTTP 403 oder eine Challenge mit HTTP 200) - das ist etwas anderes als
// "es gibt kein Supplement".
const SUPPLEMENT_BLOCK_RE = /just a moment|attention required|access denied|are you a robot|captcha|cf-browser-verification|cloudflare|request unsuccessful|403 forbidden/i;

let supplementCacheByDoi = new Map();   // doi -> { items, quellen }

// Die PDF-Analyse ist vorerst aus der Ergebnisbox ausgeblendet. Der Code
// bleibt vollstaendig erhalten - die Schaltflaechen werden nur verborgen und
// lassen sich in den Einstellungen wieder einblenden.
let pdfAnalyseSichtbar = false;

function markierePdfAnalyse(el) {
    if (!el) return el;
    el.classList.add('dora-pdf-analyse');
    el.style.display = pdfAnalyseSichtbar ? '' : 'none';
    return el;
}

function pdfAnalyseSichtbarkeitAnwenden() {
    document.querySelectorAll('.dora-pdf-analyse').forEach(el => {
        el.style.display = pdfAnalyseSichtbar ? '' : 'none';
    });
}

try {
    chrome.storage.local.get({ showPdfAnalysis: false }, (e) => {
        pdfAnalyseSichtbar = !!e.showPdfAnalysis;
        pdfAnalyseSichtbarkeitAnwenden();
    });
    if (chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((aenderungen, bereich) => {
            if (bereich !== 'local' || !aenderungen.showPdfAnalysis) return;
            pdfAnalyseSichtbar = !!aenderungen.showPdfAnalysis.newValue;
            pdfAnalyseSichtbarkeitAnwenden();
        });
    }
} catch (e) { /* ausserhalb der Erweiterung: bleibt ausgeblendet */ }

// Damit Edit-Formular und PDF-Verwaltung dieselbe Aussage zeigen, wird das
// Prüfergebnis seitenübergreifend gemerkt (der Verlagsabruf gelingt nicht
// jedes Mal gleich). Ein Klick auf die Schaltfläche prüft trotzdem neu.
const SUPPLEMENT_CACHE_KEY = 'doraSupplementBefunde';
const SUPPLEMENT_CACHE_TTL = 12 * 60 * 60 * 1000; // 12 Stunden
const SUPPLEMENT_CACHE_MAX = 200;

function supplementCacheLesen(doi, callback) {
    if (supplementCacheByDoi.has(doi)) { callback(supplementCacheByDoi.get(doi)); return; }
    try {
        chrome.storage.local.get({ [SUPPLEMENT_CACHE_KEY]: {} }, (gespeichert) => {
            const alle = gespeichert[SUPPLEMENT_CACHE_KEY] || {};
            const eintrag = alle[doi];
            if (eintrag && eintrag.zeit && (Date.now() - eintrag.zeit) < SUPPLEMENT_CACHE_TTL) {
                supplementCacheByDoi.set(doi, eintrag.ergebnis);
                callback(eintrag.ergebnis);
            } else {
                callback(null);
            }
        });
    } catch (e) {
        callback(null);
    }
}

function supplementCacheSchreiben(doi, ergebnis) {
    supplementCacheByDoi.set(doi, ergebnis);
    try {
        chrome.storage.local.get({ [SUPPLEMENT_CACHE_KEY]: {} }, (gespeichert) => {
            const alle = gespeichert[SUPPLEMENT_CACHE_KEY] || {};
            alle[doi] = { zeit: Date.now(), ergebnis: ergebnis };

            // Abgelaufenes verwerfen und die Ablage begrenzt halten
            const schluessel = Object.keys(alle)
                .filter(k => alle[k] && alle[k].zeit && (Date.now() - alle[k].zeit) < SUPPLEMENT_CACHE_TTL)
                .sort((a, b) => alle[b].zeit - alle[a].zeit)
                .slice(0, SUPPLEMENT_CACHE_MAX);
            const neu = {};
            schluessel.forEach(k => { neu[k] = alle[k]; });
            chrome.storage.local.set({ [SUPPLEMENT_CACHE_KEY]: neu });
        });
    } catch (e) { /* Ablage nicht verfügbar - der Speicher im Tab genügt */ }
}

function supplementCacheEntfernen(doi) {
    supplementCacheByDoi.delete(doi);
    try {
        chrome.storage.local.get({ [SUPPLEMENT_CACHE_KEY]: {} }, (gespeichert) => {
            const alle = gespeichert[SUPPLEMENT_CACHE_KEY] || {};
            delete alle[doi];
            chrome.storage.local.set({ [SUPPLEMENT_CACHE_KEY]: alle });
        });
    } catch (e) { }
}

// Schont die DORA-Instanz: die einmal erfolgreiche Basis-URL wird gemerkt,
// Vokabular-Antworten werden sitzungsübergreifend zwischengespeichert.
let fundingAutocompleteBaseWorking = null;
const VOCAB_STORE_KEY = 'doraVocabCache';
const VOCAB_STORE_TTL = 7 * 24 * 60 * 60 * 1000;        // Treffer: eine Woche
// Fehlanzeigen kürzer halten: DORAs Auswahlliste wächst, ein heute unbekanntes
// Projekt kann morgen darin stehen.
const VOCAB_STORE_TTL_NEGATIV = 24 * 60 * 60 * 1000;
const VOCAB_STORE_MAX = 400;
let vocabStoreMemory = null;

function vocabStoreLaden() {
    if (vocabStoreMemory) return Promise.resolve(vocabStoreMemory);
    return new Promise(resolve => {
        try {
            chrome.storage.local.get({ [VOCAB_STORE_KEY]: {} }, (items) => {
                vocabStoreMemory = (items && items[VOCAB_STORE_KEY]) || {};
                resolve(vocabStoreMemory);
            });
        } catch (e) {
            vocabStoreMemory = {};
            resolve(vocabStoreMemory);
        }
    });
}

function vocabStoreSchreiben(schluessel, wert) {
    if (!vocabStoreMemory) vocabStoreMemory = {};
    vocabStoreMemory[schluessel] = { wert: wert, zeit: Date.now() };

    // Älteste Einträge verwerfen, damit der Speicher nicht wächst
    const schluesselListe = Object.keys(vocabStoreMemory);
    if (schluesselListe.length > VOCAB_STORE_MAX) {
        schluesselListe
            .sort((a, b) => (vocabStoreMemory[a].zeit || 0) - (vocabStoreMemory[b].zeit || 0))
            .slice(0, schluesselListe.length - VOCAB_STORE_MAX)
            .forEach(k => delete vocabStoreMemory[k]);
    }

    try {
        chrome.storage.local.set({ [VOCAB_STORE_KEY]: vocabStoreMemory });
    } catch (e) { /* ohne Speicher weiterarbeiten */ }
}
// #hybrid-Tag: neutral wie die übrigen Tags, orange mit Schein nur dann,
// wenn der DOI-Abgleich Hybrid Open Access gemeldet hat.
const HYBRID_STYLE_NEUTRAL = 'background: #e2e8f0; border: 1px solid #cbd5e0; border-radius: 3px; color: #2d3748; font-weight: 400; box-shadow: none;';
const HYBRID_STYLE_AKTIV = 'background: #f97316; border: 1px solid transparent; border-radius: 3px; color: #ffffff; font-weight: 600; '
    + 'box-shadow: 0 0 0 5px rgba(249, 115, 22, .30), 0 2px 6px rgba(124, 45, 18, .5);';

// Drupals Autocomplete-Callback des Award-Title-Feldes liefert Schluessel im
// Format "641939||HypoTRAIN - Hyporheic Zone Processes …||2" und findet auch
// ueber die Award-Nummer. Der dritte Teil ist der Funding-Stream (Reihenfolge
// der Select-Optionen). Damit laesst sich exakt der DORA-Eintrag uebernehmen.
const DORA_FUNDING_STREAM_BY_INDEX = {
    '1': 'Seventh Framework Programme',
    '2': 'Horizon 2020 Framework Programme',
    '3': 'SNSF',
    '4': 'Horizon Europe Framework Programme'
};

// Das Inhaltsskript ist auf mehrere Dateien verteilt (content.js zuerst,
// content_start.js zuletzt, Reihenfolge in manifest.json). Alle Dateien teilen
// sich einen Gueltigkeitsbereich. Gestartet wird erst in content_start.js,
// wenn alle const/let angelegt sind - sonst ReferenceError: can't access
// lexical declaration. Code, der schon beim Laden laeuft, darf nur Dinge aus
// derselben oder einer frueheren Datei benutzen.

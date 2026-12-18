// content_schreibweise.js - Dora Lib4ri Helper: Schreibweise von Schlagworten, Sentence case, Case changer
// Teil des Inhaltsskripts; Reihenfolge siehe manifest.json (content.js zuerst).

// --- SCHREIBWEISE VON SCHLAGWORTEN ----------------------------------------
// Frueher entschied allein eine feste Ausnahmeliste, was gross geschrieben
// wird - neue Schlagworte fielen durch und wurden klein geschrieben. Jetzt
// greifen drei Stufen:
//   1. die manuelle Ausnahmeliste (hat Vorrang, fuer echte Sonderfaelle)
//   2. die Hausschreibweise aus DORA selbst (Solr: welche Variante desselben
//      Begriffs im Bestand ueberwiegt) - das waechst mit dem Bestand mit
//   3. Regeln: chemische Formeln, Abkuerzungen, Laendernamen
// ---------------------------------------------------------------------------

// Fuer das Zerlegen von Formeln zaehlen nur Elemente, die in Umwelt- und
// Materialforschung wirklich vorkommen. Sonst waere "nh4" mehrdeutig, weil
// es auch als Nihonium (Nh) gelesen werden koennte.
const FORMEL_ELEMENTE = ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne',
    'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca', 'Sc', 'Ti', 'V',
    'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br',
    'Kr', 'Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd',
    'In', 'Sn', 'Sb', 'Te', 'I', 'Xe', 'Cs', 'Ba', 'La', 'Ce', 'Nd', 'Sm',
    'Eu', 'Gd', 'Tb', 'Dy', 'Er', 'Yb', 'Lu', 'Hf', 'Ta', 'W', 'Re', 'Os',
    'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Th', 'U'];
const ELEMENT_NACH_KLEIN = new Map(FORMEL_ELEMENTE.map(e => [e.toLowerCase(), e]));

// Laender- und Regionennamen (ISO 3166 plus gaengige Grossraeume). Anders als
// die Ausnahmeliste ist das eine feststehende Groesse, die nicht mit jedem
// neuen Schlagwort waechst.
const GEO_NAMEN = ['Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola',
    'Argentina', 'Armenia', 'Australia', 'Austria', 'Azerbaijan', 'Bahrain',
    'Bangladesh', 'Belarus', 'Belgium', 'Belize', 'Benin', 'Bhutan', 'Bolivia',
    'Bosnia and Herzegovina', 'Botswana', 'Brazil', 'Brunei', 'Bulgaria',
    'Burkina Faso', 'Burundi', 'Cambodia', 'Cameroon', 'Canada', 'Chad',
    'Chile', 'China', 'Colombia', 'Congo', 'Costa Rica', 'Croatia', 'Cuba',
    'Cyprus', 'Czech Republic', 'Czechia', 'Denmark', 'Djibouti',
    'Dominican Republic', 'Ecuador', 'Egypt', 'El Salvador', 'Eritrea',
    'Estonia', 'Eswatini', 'Ethiopia', 'Fiji', 'Finland', 'France', 'Gabon',
    'Gambia', 'Georgia', 'Germany', 'Ghana', 'Greece', 'Greenland',
    'Guatemala', 'Guinea', 'Guyana', 'Haiti', 'Honduras', 'Hungary',
    'Iceland', 'India', 'Indonesia', 'Iran', 'Iraq', 'Ireland', 'Israel',
    'Italy', 'Ivory Coast', 'Jamaica', 'Japan', 'Jordan', 'Kazakhstan',
    'Kenya', 'Kosovo', 'Kuwait', 'Kyrgyzstan', 'Laos', 'Latvia', 'Lebanon',
    'Lesotho', 'Liberia', 'Libya', 'Liechtenstein', 'Lithuania', 'Luxembourg',
    'Madagascar', 'Malawi', 'Malaysia', 'Maldives', 'Mali', 'Malta',
    'Mauritania', 'Mauritius', 'Mexico', 'Moldova', 'Monaco', 'Mongolia',
    'Montenegro', 'Morocco', 'Mozambique', 'Myanmar', 'Namibia', 'Nepal',
    'Netherlands', 'New Zealand', 'Nicaragua', 'Niger', 'Nigeria',
    'North Macedonia', 'Norway', 'Oman', 'Pakistan', 'Palestine', 'Panama',
    'Papua New Guinea', 'Paraguay', 'Peru', 'Philippines', 'Poland',
    'Portugal', 'Qatar', 'Romania', 'Russia', 'Rwanda', 'Saudi Arabia',
    'Senegal', 'Serbia', 'Sierra Leone', 'Singapore', 'Slovakia', 'Slovenia',
    'Somalia', 'South Africa', 'South Korea', 'South Sudan', 'Spain',
    'Sri Lanka', 'Sudan', 'Suriname', 'Sweden', 'Switzerland', 'Syria',
    'Taiwan', 'Tajikistan', 'Tanzania', 'Thailand', 'Togo', 'Tunisia',
    'Turkey', 'Turkmenistan', 'Uganda', 'Ukraine', 'United Arab Emirates',
    'United Kingdom', 'United States', 'Uruguay', 'Uzbekistan', 'Venezuela',
    'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe',
    // Grossraeume, Meere und Gebirge
    'Africa', 'Antarctica', 'Arctic', 'Asia', 'Atlantic', 'Alps', 'Amazon',
    'Baltic', 'Caribbean', 'Europe', 'Himalaya', 'Mediterranean',
    'North America', 'Pacific', 'Sahara', 'Scandinavia', 'South America',
    'Southeast Asia', 'Siberia', 'Tibet',
    // Schweizer Bezuege, die haeufig als Schlagwort auftauchen
    'Basel', 'Bern', 'Geneva', 'Graubünden', 'Jura', 'Lausanne', 'Lucerne',
    'Ticino', 'Valais', 'Zurich',
    // Deutsche, franzoesische und italienische Formen - DORA fuehrt vier Sprachen
    'Schweiz', 'Suisse', 'Svizzera', 'Alpen', 'Alpes', 'Alpi', 'Deutschland',
    'Allemagne', 'Germania', 'Italia', 'Italie', 'Italien', 'Frankreich',
    'Österreich', 'Autriche', 'Europa', 'Afrika', 'Afrique', 'Asien', 'Asie',
    'Tessin', 'Wallis', 'Grisons', 'Grigioni', 'Genf', 'Genève', 'Ginevra',
    'Zürich', 'Berna', 'Basilea', 'Lugano', 'Locarno', 'Davos', 'Engadin',
    'Karpaten', 'Carpathians', 'Pyrenees', 'Pyrenäen', 'Vosges', 'Balkan'];
const GEO_NACH_KLEIN = new Map(GEO_NAMEN.map(n => [n.toLowerCase(), n]));

const VOKAL_RE = /[aeiouyäöüàáâãéèêíìóôõúùü]/i;

// Alle moeglichen Zerlegungen eines Buchstabenlaufs in Elementsymbole.
// Nur wenn alle Zerlegungen dieselbe Schreibweise ergeben, ist die Formel
// eindeutig - "co2" waere sonst Co2 (Cobalt) oder CO2 (Kohlendioxid).
function elementZerlegungen(lauf) {
    if (!lauf) return [''];
    const ergebnisse = [];

    [2, 1].forEach(laenge => {
        if (lauf.length < laenge) return;
        const symbol = ELEMENT_NACH_KLEIN.get(lauf.slice(0, laenge).toLowerCase());
        if (!symbol) return;
        elementZerlegungen(lauf.slice(laenge)).forEach(rest => {
            if (rest !== null) ergebnisse.push(symbol + rest);
        });
    });

    return ergebnisse;
}

// Chemische Formel in kanonische Schreibweise bringen - nur bei Ziffern oder
// Ladungsangaben, sonst waere jedes "as" plötzlich Arsen.
function chemischeFormel(token) {
    if (!token || !/\d/.test(token)) return '';
    if (!/^[A-Za-z0-9().·+\-\u2212]+$/.test(token)) return '';
    if (!/[A-Za-z]/.test(token)) return '';

    let ergebnis = '';
    let position = 0;
    while (position < token.length) {
        const lauf = (/^[A-Za-z]+/.exec(token.slice(position)) || [''])[0];
        if (!lauf) {
            ergebnis += token[position];
            position += 1;
            continue;
        }

        const varianten = new Set(elementZerlegungen(lauf));
        if (varianten.size !== 1) return ''; // mehrdeutig - DORA entscheidet
        ergebnis += Array.from(varianten)[0];
        position += lauf.length;
    }
    return ergebnis;
}

// Schreibweise, die der Nutzer offensichtlich absichtlich gewaehlt hat:
// Binnenmajuskel (pH, TiO2, mRNA) oder eine Abkuerzung in Grossbuchstaben.
function istGewollteSchreibweise(token) {
    const kern = token.replace(/[^A-Za-zÄÖÜäöü0-9]/g, '');
    if (kern.length < 2) return false;
    if (/[a-zäöü][A-ZÄÖÜ]/.test(kern)) return true;              // pH, TiO2, mRNA
    if (/^[A-ZÄÖÜ]{2,8}[0-9]*$/.test(kern)) return true;         // DNA, HPLC, ERA5
    return false;
}

// Schreit die ganze Eingabe in Grossbuchstaben (typisch fuer Scopus-Exporte),
// zaehlt das nicht als gewollte Schreibweise.
function istGeschrien(text) {
    if (text !== text.toUpperCase()) return false;
    return text.split(/[\s\-\/,]+/).some(w => w.length > 4 && VOKAL_RE.test(w));
}

function tokenSchreibweise(token, geschrien) {
    // Satzzeichen am Rand unangetastet lassen
    const rand = /^([^A-Za-z0-9ÄÖÜäöü]*)(.*?)([^A-Za-z0-9ÄÖÜäöü]*)$/.exec(token);
    const vorn = rand[1], kern = rand[2], hinten = rand[3];
    if (!kern) return token;

    if (!geschrien && istGewollteSchreibweise(kern)) return vorn + kern + hinten;

    const geo = GEO_NACH_KLEIN.get(kern.toLowerCase());
    if (geo) return vorn + geo + hinten;

    const formel = chemischeFormel(kern);
    if (formel) return vorn + formel + hinten;

    // Abkuerzung ohne Vokal - auch mit Ziffern dahinter (nmr, hplc, pm10)
    const buchstaben = kern.replace(/[^A-Za-zÄÖÜäöü]/g, '');
    if (buchstaben.length >= 2 && buchstaben.length <= 6 && !VOKAL_RE.test(buchstaben)) {
        return vorn + kern.toUpperCase() + hinten;
    }

    return vorn + kern.toLowerCase() + hinten;
}

// Regelbasierte Schreibweise - laeuft sofort, ohne Netz.
function keywordRegeln(text) {
    const sauber = (text || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!sauber) return '';

    const geschrien = istGeschrien(sauber);

    // Mehrwortige Namen zuerst: "united kingdom", "south africa",
    // "north america" wuerden Wort fuer Wort auseinanderfallen.
    const alsGanzes = GEO_NACH_KLEIN.get(sauber.toLowerCase());
    if (alsGanzes) return alsGanzes;

    const nachRegeln = sauber.split(' ').map(wort =>
        // Bindestrich-Verbindungen Teil fuer Teil (x-ray, SARS-CoV-2)
        wort.split(/(-|\/)/).map(teil =>
            (teil === '-' || teil === '/') ? teil : tokenSchreibweise(teil, geschrien)
        ).join('')
    ).join(' ');
    // Artnamen: Gattung gross ("Salmo trutta") - soweit schon bei GBIF bestaetigt
    return typeof artnamenImKeywordKorrigieren === 'function' ? artnamenImKeywordKorrigieren(nachRegeln) : nachRegeln;
}

// --- Hausschreibweise aus DORA (Solr) --------------------------------------
const KEYWORD_CACHE_KEY = 'doraKeywordSchreibweisen';
const KEYWORD_CACHE_TTL = 30 * 24 * 60 * 60 * 1000;      // gefundene Formen
const KEYWORD_CACHE_TTL_LEER = 3 * 24 * 60 * 60 * 1000;  // Fehlanzeigen
const KEYWORD_CACHE_MAX = 800;
const KEYWORD_MIN_BELEGE = 3;      // darunter ist die Mehrheit Zufall
const KEYWORD_MIN_ANTEIL = 0.6;    // klare Mehrheit verlangt
const keywordSpeicher = new Map(); // Zwischenspeicher im Tab

function keywordCacheLesen(begriff, callback) {
    const schluessel = begriff.toLowerCase();
    if (keywordSpeicher.has(schluessel)) { callback(keywordSpeicher.get(schluessel)); return; }
    try {
        chrome.storage.local.get({ [KEYWORD_CACHE_KEY]: {} }, (gespeichert) => {
            const eintrag = (gespeichert[KEYWORD_CACHE_KEY] || {})[schluessel];
            const frist = eintrag && eintrag.form ? KEYWORD_CACHE_TTL : KEYWORD_CACHE_TTL_LEER;
            if (eintrag && eintrag.zeit && (Date.now() - eintrag.zeit) < frist) {
                keywordSpeicher.set(schluessel, eintrag);
                callback(eintrag);
            } else {
                callback(null);
            }
        });
    } catch (e) {
        callback(null);
    }
}

function keywordCacheSchreiben(begriff, eintrag) {
    const schluessel = begriff.toLowerCase();
    keywordSpeicher.set(schluessel, eintrag);
    try {
        chrome.storage.local.get({ [KEYWORD_CACHE_KEY]: {} }, (gespeichert) => {
            const alle = gespeichert[KEYWORD_CACHE_KEY] || {};
            alle[schluessel] = eintrag;
            const behalten = Object.keys(alle)
                .sort((a, b) => (alle[b].zeit || 0) - (alle[a].zeit || 0))
                .slice(0, KEYWORD_CACHE_MAX);
            const neu = {};
            behalten.forEach(k => { neu[k] = alle[k]; });
            chrome.storage.local.set({ [KEYWORD_CACHE_KEY]: neu });
        });
    } catch (e) { /* ohne Ablage genuegt der Tab-Speicher */ }
}

// Wie schreibt DORA diesen Begriff? Gesucht wird im analysierten Feld
// (kleingeschrieben, tokenisiert), gezaehlt werden die Original-Schreibweisen
// der Treffer. Das alte Solr kennt weder facet.contains noch ignoreCase.
function keywordSchreibweiseAusDora(begriff, callback) {
    const gesucht = (begriff || '').trim();
    if (gesucht.length < 2 || !/[A-Za-zÄÖÜäöü]/.test(gesucht)) { callback(null); return; }

    keywordCacheLesen(gesucht, (gespeichert) => {
        if (gespeichert) { callback(gespeichert.form ? gespeichert : null); return; }

        const phrase = gesucht.replace(/["\\]/g, ' ');
        const url = 'http://lib-dora-prod1.emp-eaw.ch:8080/solr/collection1/select'
            + '?q=' + encodeURIComponent('mods_subject_topic_mt:"' + phrase + '"')
            + '&rows=120&wt=json&fl=mods_subject_topic_ms';

        chrome.runtime.sendMessage({ action: 'searchAutocomplete', url: url }, (antwort) => {
            if (!antwort || !antwort.success || !antwort.data || !antwort.data.response) {
                callback(null);
                return;
            }

            const zaehler = new Map();
            (antwort.data.response.docs || []).forEach(doc => {
                (doc.mods_subject_topic_ms || []).forEach(wert => {
                    if (String(wert).toLowerCase().trim() !== gesucht.toLowerCase()) return;
                    zaehler.set(wert, (zaehler.get(wert) || 0) + 1);
                });
            });

            const sortiert = Array.from(zaehler.entries()).sort((a, b) => b[1] - a[1]);
            const gesamt = sortiert.reduce((summe, e) => summe + e[1], 0);
            const bester = sortiert[0];

            const belastbar = !!bester
                && bester[1] >= KEYWORD_MIN_BELEGE
                && (bester[1] / gesamt) >= KEYWORD_MIN_ANTEIL;

            const eintrag = {
                zeit: Date.now(),
                form: belastbar ? bester[0] : '',
                belege: belastbar ? bester[1] : 0,
                gesamt: gesamt
            };
            keywordCacheSchreiben(gesucht, eintrag);
            callback(belastbar ? eintrag : null);
        });
    });
}

// Regeln jetzt, Hausschreibweise sobald sie da ist. Der Rueckruf bekommt
// { text, quelle, belege } - quelle ist 'liste', 'dora' oder 'regel'.
function formatKeywordSmart(text, callback) {
    const ausListe = keywordAusAusnahmeliste(text);
    if (ausListe) {
        if (callback) callback({ text: ausListe, quelle: 'liste' });
        return ausListe;
    }

    const nachRegeln = keywordRegeln(text);
    if (!callback) return nachRegeln;

    const roh = (text || '').replace(/\s+/g, ' ').trim();
    // Artnamen zuletzt: auch die DORA-Mehrheit schreibt sie oft klein ("salmo trutta")
    const melde = (befund) => {
        if (typeof artnamenImKeywordKorrigierenVersprochen !== 'function') { callback(befund); return; }
        artnamenImKeywordKorrigierenVersprochen(befund.text, 1500).then(t => {
            callback(t === befund.text ? befund : Object.assign({}, befund, { text: t, quelle: 'artname' }));
        });
    };
    keywordSchreibweiseAusDora(roh, (befund) => {
        if (befund && befund.form && befund.form !== nachRegeln) {
            melde({ text: befund.form, quelle: 'dora', belege: befund.belege });
        } else {
            melde({ text: nachRegeln, quelle: befund ? 'dora' : 'regel', belege: befund ? befund.belege : 0 });
        }
    });
    return nachRegeln;
}

// Manuelle Ausnahmeliste: gilt nur, wenn sie den ganzen Begriff trifft oder
// einzelne Woerter darin ersetzt. Sie behaelt Vorrang vor allem anderen.
function keywordAusAusnahmeliste(text) {
    if (!cachedExceptions.length) return '';
    const sauber = (text || '').replace(/\s+/g, ' ').trim();
    if (!sauber) return '';

    let out = sauber;
    let getroffen = false;
    cachedExceptions.forEach(ex => {
        ex.regex.lastIndex = 0;
        if (ex.regex.test(out)) {
            ex.regex.lastIndex = 0;
            out = out.replace(ex.regex, ex.replacement);
            getroffen = true;
        }
    });
    return getroffen ? out : '';
}

function formatKeyword(text) {
    const ausListe = keywordAusAusnahmeliste(text);
    if (ausListe) return ausListe;
    return keywordRegeln(text);
}
// Dasselbe als Versprechen - fuer Abläufe, die ohnehin warten (Bulk-Einfügen).
function keywordSchreibweiseVersprochen(text) {
    return new Promise(erfuellen => {
        let erledigt = false;
        const antwort = (befund) => {
            if (erledigt) return;
            erledigt = true;
            erfuellen((befund && befund.text) || formatKeyword(text));
        };
        formatKeywordSmart(text, antwort);
        // Der Lookup darf das Einfügen nicht aufhalten
        setTimeout(() => antwort(null), 2500);
    });
}

// Schreibweise eines Eingabefelds an DORA ausrichten, sobald der Lookup
// antwortet. Der Nutzer soll dabei nicht ueberfahren werden: hat er das Feld
// schon selbst angefasst, bleibt seine Fassung stehen.
function keywordSchreibweiseNachziehen(feld, rohwert) {
    if (!feld || !rohwert) return;
    const vorher = feld.value;

    formatKeywordSmart(rohwert, (befund) => {
        if (!befund || !befund.text) return;
        if (feld.value !== vorher) return;          // inzwischen selbst bearbeitet
        if (befund.text === feld.value) {
            if (befund.quelle === 'dora') {
                feld.title = `Schreibweise wie in DORA (${befund.belege} Belege)`;
            }
            return;
        }

        feld.value = befund.text;
        feld.title = befund.quelle === 'dora'
            ? `Schreibweise aus DORA übernommen (${befund.belege} Belege)`
            : 'Schreibweise automatisch angepasst';

        // Kurz aufblitzen, damit die Änderung nicht unbemerkt bleibt
        const vorherigerGrund = feld.style.backgroundColor;
        feld.style.backgroundColor = befund.quelle === 'dora' ? '#e6f7ff' : '#f0fdf4';
        setTimeout(() => { feld.style.backgroundColor = vorherigerGrund; }, 1200);

        feld.dispatchEvent(new Event('input', { bubbles: true }));
    });
}



// --- SENTENCE CASE ---------------------------------------------------------
// Die alte Pruefung nahm eine feste Stoppwortliste, ignorierte Satzgrenzen und
// kannte nur Englisch/Deutsch. Sie schlug deshalb bei deutschen und
// franzoesischen Titeln Alarm ("Der Schneehase in den Alpen. Ein
// Ueberlebenskuenstler" - "Ein" steht nach einem Punkt und ist korrekt) und
// pruefte sogar Journaltitel, die als Eigennamen in Title Case gehoeren.
//
// Neu wird sprachbewusst geprueft:
//   - Text von HTML befreien (die Felder enthalten <em>, <u>, <sub>)
//   - in Segmente schneiden (Punkt, Doppelpunkt, Frage-/Ausrufezeichen,
//     Gedankenstrich, Klammer, Anfuehrung) - jedes Segment darf gross anfangen
//   - Sprache aus Funktionswoertern und Diakritika bestimmen
//   - gross geschriebene Funktionswoerter mitten im Segment sind der
//     verlaessliche Hinweis auf Title Case, in jeder Sprache
//   - die Quote gross geschriebener Woerter zaehlt nur in Sprachen, die
//     Substantive klein schreiben (also nicht im Deutschen)
// ---------------------------------------------------------------------------

const FUNKTIONSWOERTER = {
    de: ['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einer', 'eines', 'einem', 'einen',
        'und', 'oder', 'aber', 'sondern', 'auch', 'wie', 'als', 'wenn', 'weil', 'dass', 'ob',
        'in', 'im', 'am', 'an', 'auf', 'aus', 'bei', 'bis', 'durch', 'für', 'gegen', 'mit', 'nach',
        'ohne', 'seit', 'über', 'um', 'unter', 'von', 'vom', 'vor', 'während', 'wegen', 'zu', 'zum',
        'zur', 'zwischen', 'sowie', 'nicht', 'kein', 'keine', 'ist', 'sind', 'war', 'waren', 'wird',
        'werden', 'wurde', 'wurden', 'sich', 'ihre', 'ihr', 'sein', 'seine', 'dieser', 'diese', 'dieses'],
    fr: ['le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'au', 'aux', 'et', 'ou', 'mais', 'donc',
        'car', 'que', 'qui', 'dont', 'dans', 'sur', 'sous', 'pour', 'par', 'avec', 'sans', 'entre',
        'chez', 'vers', 'depuis', 'pendant', 'selon', 'comme', 'en', 'à', 'ne', 'pas', 'plus',
        'est', 'sont', 'était', 'étaient', 'ses', 'son', 'sa', 'leur', 'leurs', 'ce', 'cet', 'cette', 'ces'],
    it: ['il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'del', 'della', 'dei', 'delle',
        'di', 'da', 'dal', 'dalla', 'e', 'ed', 'o', 'ma', 'che', 'chi', 'in', 'nel', 'nella',
        'con', 'per', 'su', 'sul', 'tra', 'fra', 'come', 'non', 'è', 'sono', 'era', 'erano', 'suo', 'sua'],
    es: ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'del', 'de', 'al', 'y', 'o', 'pero',
        'que', 'quien', 'en', 'con', 'por', 'para', 'sobre', 'entre', 'desde', 'hasta', 'sin',
        'como', 'no', 'es', 'son', 'era', 'eran', 'su', 'sus', 'este', 'esta', 'estos'],
    en: ['the', 'a', 'an', 'and', 'or', 'but', 'nor', 'so', 'yet', 'of', 'in', 'on', 'at', 'to',
        'for', 'from', 'by', 'with', 'without', 'into', 'onto', 'over', 'under', 'above', 'below',
        'between', 'among', 'during', 'after', 'before', 'through', 'across', 'against', 'about',
        'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'its', 'their', 'his', 'her',
        'this', 'that', 'these', 'those', 'not', 'than', 'then', 'when', 'while', 'where', 'which',
        'who', 'whose', 'how', 'why', 'if', 'per', 'via', 'up', 'out', 'off', 'do', 'does', 'did']
};

// Nur Artikel bilden mit einem folgenden Namen einen Eigennamen
// ("Le Havre", "Die Grüne Reihe", "The Hague"). Praepositionen tun das nicht -
// "Of Nitrogen" ist immer Title Case.
const ARTIKEL = new Set([
    'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einer', 'eines',
    'le', 'la', 'les', 'un', 'une', 'l', 'il', 'lo', 'gli', 'i', 'el', 'los', 'las',
    'the', 'a', 'an'
]);

// Sprachen, die Substantive klein schreiben - nur dort sagt eine hohe Quote
// gross geschriebener Woerter etwas aus.
const KLEINSCHREIBENDE_SPRACHEN = ['en', 'fr', 'it', 'es'];

// Typische Wortendungen je Sprache - sie brechen Gleichstaende, wenn die
// Funktionswoerter in mehreren Sprachen vorkommen.
const MORPHOLOGIE = {
    de: /(ung|ungen|heit|keit|schaft|tum|nis|ische|ischen|lichen|liche|ischer|stellung|forschung)$/,
    fr: /(tion|tions|ment|ments|ité|eux|euse|aire|ance|ence)$/,
    it: /(zione|zioni|mento|menti|ità|ezza|aggio|ale|ali)$/,
    es: /(ción|ciones|miento|dad|mente|ales)$/,
    en: /(tion|tions|ment|ing|ness|ity|ship|ology|ical)$/
};
const DIAKRITIKA = {
    de: /[äöüßÄÖÜ]/,
    fr: /[àâçéèêëîïôùûüœÀÂÇÉÈÊËÎÏÔÙÛÜŒ]/,
    it: /[àèéìíòóùú]/,
    es: /[áéíóúñ¿¡]/
};

// Roemische Zahlen und typische Abkuerzungen, die gross bleiben duerfen
const ROEMISCH_RE = /^[IVXLCDM]+$/;
const ABKUERZUNG_RE = /^[A-ZÄÖÜ][a-zäöü]{0,3}\.$/;   // Abb., Nr., Bd., Vol.

function satzTextBereinigen(roh) {
    return (roh || '')
        // Kursives markiert in DORA Artnamen und fremdsprachige Begriffe
        // (<em>Armillaria tabescens</em>) - das ist von der Schreibweisen-
        // Pruefung ausgenommen und fliegt komplett heraus.
        .replace(/<(em|i)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')              // restliche Auszeichnung
        .replace(/&[a-z]+;|&#\d+;/gi, ' ')     // Entities
        .replace(/\s+/g, ' ')
        .trim();
}

function satzSpracheErkennen(text) {
    const woerter = text.toLowerCase().split(/[^a-zà-öø-ÿ']+/).filter(Boolean);
    const punkte = {};

    Object.keys(FUNKTIONSWOERTER).forEach(sprache => {
        const liste = FUNKTIONSWOERTER[sprache];
        punkte[sprache] = woerter.filter(w => liste.indexOf(w) !== -1).length;
    });

    // Diakritika sind ein starker Hinweis, aber kein Beweis
    Object.keys(DIAKRITIKA).forEach(sprache => {
        if (DIAKRITIKA[sprache].test(text)) punkte[sprache] += 2;
    });

    // Endungen entscheiden Gleichstaende: "in" zaehlt fuer Deutsch wie fuer
    // Englisch, "Genetische" und "Samenmischungen" nur fuer Deutsch.
    Object.keys(MORPHOLOGIE).forEach(sprache => {
        const treffer = woerter.filter(w => MORPHOLOGIE[sprache].test(w)).length;
        if (treffer) punkte[sprache] += Math.min(treffer, 3);
    });

    let beste = 'en';
    Object.keys(punkte).forEach(sprache => {
        if (punkte[sprache] > punkte[beste]) beste = sprache;
    });
    // Ohne jeden Beleg bleibt es bei Englisch - aber das wird vermerkt,
    // damit der Quotentest nicht auf Vermutungen losgeht.
    return { sprache: punkte[beste] > 0 ? beste : 'en', belege: punkte[beste] };
}

// Satzgrenzen: nach jedem davon darf gross weitergehen.
function satzSegmente(text) {
    return text
        .split(/(?:[.:;?!|\/]|\s[–—-]\s|\(|\)|"|«|»|„|“|”)+/)
        .map(s => s.trim())
        .filter(Boolean);
}

function satzWortKern(wort) {
    return wort.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}.]+$/u, '');
}

function istGrossGeschrieben(kern) {
    return /^[A-ZÄÖÜÀ-ÖØ-Þ]/.test(kern);
}

// Woerter, die als Bestandteil geografischer und institutioneller Eigennamen
// gross geschrieben werden - mehrsprachig, weil DORA vier Sprachen fuehrt.
const EIGENNAME_TEILE = new Set([
    'canton', 'kanton', 'cantone', 'national', 'nationale', 'nazionale',
    'park', 'parc', 'parco', 'reserve', 'réserve', 'riserva', 'reservat',
    'mountains', 'mountain', 'berge', 'monti', 'monte', 'montagne', 'montagnes',
    'lake', 'see', 'lac', 'lago', 'river', 'fluss', 'rivière', 'fiume',
    'valley', 'tal', 'vallée', 'vallee', 'valle', 'vallata', 'forest', 'wald',
    'forêt', 'foresta', 'university', 'universität', 'université', 'università',
    'institute', 'institut', 'istituto', 'station', 'sottostazione', 'stazione',
    'island', 'islands', 'insel', 'île', 'isola', 'sea', 'meer', 'mer', 'mare',
    'nord', 'süd', 'sud', 'ost', 'est', 'west', 'ovest', 'north', 'south',
    'eastern', 'western', 'northern', 'southern', 'central', 'zentral', 'centrale',
    'basin', 'becken', 'bassin', 'bacino', 'plateau', 'massif', 'massiv',
    'glacier', 'glaciers', 'gletscher', 'ghiacciaio', 'mount', 'mont', 'pass', 'piz', 'pizzo'
]);

// Woerter, ueber die nichts auszusagen ist: Abkuerzungen, Formeln, Zahlen,
// Eigennamen aus der Geo-Liste, Binnenmajuskeln.
function satzWortUebergehen(kern) {
    if (!kern || kern.length < 2) return true;
    if (/\d/.test(kern)) return true;                       // Sentinel-2, 1935
    if (kern === kern.toUpperCase()) return true;           // Akronyme
    if (/[a-zäöü][A-ZÄÖÜ]/.test(kern)) return true;         // McDonald, pH, TiO2
    if (ROEMISCH_RE.test(kern)) return true;
    if (ABKUERZUNG_RE.test(kern)) return true;
    if (typeof GEO_NACH_KLEIN !== 'undefined' && GEO_NACH_KLEIN.has(kern.toLowerCase())) return true;

    // Taxonomische Raenge sind gross geschrieben: Tingidae, Poaceae, Rosales
    if (/(?:idae|aceae|ales|inae|eae|opsida|phyta|mycota|viridae|bacteria|archaea)$/i.test(kern)) return true;
    return false;
}

// Ein generisches Wort wie "Mountains" oder "Park" gehoert zu einem
// Eigennamen, wenn daneben ein weiteres grosses Wort steht, das selbst kein
// solches Allerweltswort ist ("Rodnei Mountains National Park"). Alleine
// stehend ist es ein gewoehnliches Substantiv ("Forest Ecosystems").
// Ein Allerweltswort wie "Mountains" oder "Park" gehoert zu einem Eigennamen,
// wenn es in einer Kette grossgeschriebener Woerter steht, in der auch ein
// eigener Name vorkommt ("Rodnei Mountains National Park"). Alleine oder nur
// mit anderen Allerweltswoertern ist es ein gewoehnliches Substantiv
// ("Forest Ecosystems" ist Title Case, kein Ortsname).
function istTeilEinesOrtsnamens(woerter, index) {
    const kern = satzWortKern(woerter[index] || '');
    if (!EIGENNAME_TEILE.has(kern.toLowerCase())) return false;

    // Kette grossgeschriebener Woerter um diese Stelle herum abschreiten
    let von = index, bis = index;
    const grossAn = (i) => {
        const k = satzWortKern(woerter[i] || '');
        return k && istGrossGeschrieben(k) ? k : null;
    };
    while (von - 1 >= 0 && grossAn(von - 1)) von -= 1;
    while (bis + 1 < woerter.length && grossAn(bis + 1)) bis += 1;

    // Enthaelt die Kette einen echten Namen (kein Allerweltswort, keine
    // Abkuerzung)? Dann ist sie ein Eigenname.
    for (let i = von; i <= bis; i++) {
        const k = grossAn(i);
        if (!k) continue;
        if (EIGENNAME_TEILE.has(k.toLowerCase())) continue;
        if (satzWortUebergehen(k)) continue;   // Akronyme, Zahlen, Geo-Namen
        return true;
    }
    return false;
}

// Hausregeln (Andre, 2026-12): nach Doppelpunkt/Semikolon klein, ausser es
// folgt ein vollstaendiger Satz; nach Bindestrich klein. Ausnahmen wie beim
// Umwandler (zuSentenceCase): Akronyme, Formeln, Orte, Namen mit Nummer
// (Sentinel-2), Ortsnamen mit Vorsatz (Lake Geneva). Im Deutschen bleiben
// Substantive gross - dort zaehlen nach dem Doppelpunkt nur Funktionswoerter,
// und Bindestrich-Komposita (CO2-Emissionen, Nord-Süd-Gefälle) gar nicht.
function pruefeDoppelpunktUndBindestrich(text, sprache) {
    const funde = { doppelpunkt: [], bindestrich: [] };

    const ausnahme = (kern, naechster) => {
        const klein = kern.toLowerCase();
        // Einzelbuchstaben: "A", "Un" usw. zaehlen - nur das englische "I" nicht
        if (kern.length === 1) return kern === 'I';
        if (satzWortUebergehen(kern)) return true;              // Akronyme, Zahlen, Orte, Taxa
        if (SATZ_GROSS_BLEIBEN.has(klein)) return true;
        if (sprache === 'en' && /[À-ÖØ-öø-ÿ]/.test(kern)) return true; // Rhône, Zürich
        const n = satzWortKern(naechster || '');
        if (SATZ_ORT_VORSATZ.has(klein) && n && istGrossGeschrieben(n)) return true; // Lake Geneva
        return false;
    };

    // 1. Nach Doppelpunkt/Semikolon
    text.split(/[:;]/).slice(1).forEach(teil => {
        const rest = teil.trim();
        if (!rest) return;
        const woerter = rest.split(' ').filter(Boolean);
        const kern = satzWortKern(woerter[0]);
        if (!kern || !istGrossGeschrieben(kern)) return;
        if (ausnahme(kern, woerter[1])) return;
        if (sprache === 'de' && FUNKTIONSWOERTER.de.indexOf(kern.toLowerCase()) === -1) return;
        const satz = rest.split(/[.!](?=\s|$)/)[0];
        if (istVollstaendigerSatz(satz, sprache)) return;
        funde.doppelpunkt.push(kern);
    });

    // 2. Nach Bindestrich (nicht im Deutschen)
    if (sprache !== 'de') {
        text.split(' ').forEach(wort => {
            if (!/[\p{L}][-–][\p{Lu}]/u.test(wort)) return;
            if (/\d/.test(wort)) return;                         // Sentinel-2, COVID-19
            const teile = wort.split(/[-–]/);
            const falsch = teile.slice(1).some(teil => {
                const kern = satzWortKern(teil);
                return kern && istGrossGeschrieben(kern) && !satzWortUebergehen(kern);
            });
            if (falsch) funde.bindestrich.push(satzWortKern(wort));
        });
    }
    return funde;
}

function pruefeSatzschreibung(rohtext, optionen) {
    const opt = optionen || {};
    const text = satzTextBereinigen(rohtext);
    const leer = { ok: true, sprache: '', art: null, woerter: [], meldung: '' };
    if (!text) return leer;

    const alleWoerter = text.split(' ').filter(Boolean);
    if (alleWoerter.length < 2) return leer;

    // 1. Durchgehende Grossschreibung - gilt fuer jedes Feld, auch Eigennamen
    const buchstaben = text.replace(/[^\p{L}]/gu, '');
    const grossAnteil = buchstaben ? (buchstaben.replace(/[^A-ZÄÖÜÀ-ÖØ-Þ]/g, '').length / buchstaben.length) : 0;
    if (alleWoerter.length >= 3 && grossAnteil > 0.9) {
        return {
            ok: false, sprache: '', art: 'grossbuchstaben', woerter: [],
            meldung: 'steht ganz in Grossbuchstaben (bitte Sentence case verwenden).'
        };
    }

    // Eigennamen-Felder (Journaltitel) werden nicht weiter geprueft
    if (opt.eigenname) return { ok: true, sprache: '', art: null, woerter: [], meldung: '' };

    // 2. Fehlender Grossbuchstabe am Anfang. Beginnt der Titel mit einer Zahl
    // ("21st conference of the parties"), gibt es keinen Anfangsbuchstaben.
    const anfangsZeichen = /[\p{L}\p{N}]/u.exec(text);
    const beginntMitZahl = !!anfangsZeichen && /\p{N}/u.test(anfangsZeichen[0]);
    if (!beginntMitZahl && !/[A-ZÄÖÜÀ-ÖØ-Þ]/.test(text) && alleWoerter.length >= 3) {
        return {
            ok: false, sprache: '', art: 'kleinanfang', woerter: [],
            meldung: 'beginnt klein - der erste Buchstabe gehört gross.'
        };
    }

    // Ordnungszahl mit grosser Endung ("21St", "33RD") - Fehler des Case Changers
    const ordinale = alleWoerter.map(satzWortKern).filter(k => /^\d+(st|nd|rd|th)$/i.test(k) && !/^\d+(st|nd|rd|th)$/.test(k));
    if (ordinale.length) {
        const liste = Array.from(new Set(ordinale)).slice(0, 3).map(w => '«' + w + '»').join(', ');
        return {
            ok: false, sprache: '', art: 'ordinal', woerter: ordinale,
            meldung: `Ordnungszahl mit grosser Endung (${liste}) – klein schreiben (21st, 33rd).`
        };
    }

    const erkannt = satzSpracheErkennen(text);
    const sprache = erkannt.sprache;
    const funktionswoerter = FUNKTIONSWOERTER[sprache] || FUNKTIONSWOERTER.en;

    const verdaechtig = [];   // gross geschriebene Funktionswoerter
    let inFrage = 0;          // bewertbare Woerter (fuer die Quote)
    let grossGeschrieben = 0;

    satzSegmente(text).forEach(segment => {
        const woerter = segment.split(' ').filter(Boolean);

        woerter.forEach((wort, index) => {
            if (index === 0) return;             // Segmentanfang darf gross sein
            const kern = satzWortKern(wort);
            if (satzWortUebergehen(kern)) return;

            const gross = istGrossGeschrieben(kern);
            const istFunktionswort = funktionswoerter.indexOf(kern.toLowerCase()) !== -1;

            if (gross && istFunktionswort) {
                // "Le Havre", "Die Grüne Reihe", "The Hague": folgt ein weiteres
                // grosses Wort, ist es eher ein Eigenname als Title Case.
                const naechster = satzWortKern(woerter[index + 1] || '');
                const naechsterGross = naechster && istGrossGeschrieben(naechster)
                    && funktionswoerter.indexOf(naechster.toLowerCase()) === -1;
                const istArtikel = ARTIKEL.has(kern.toLowerCase());
                if (!(istArtikel && naechsterGross)) verdaechtig.push(kern);
                return;
            }

            if (istFunktionswort) return;        // klein und Funktionswort: korrekt
            if (istTeilEinesOrtsnamens(woerter, index)) return;
            inFrage += 1;
            if (gross) grossGeschrieben += 1;
        });
    });

    if (verdaechtig.length) {
        const liste = Array.from(new Set(verdaechtig)).slice(0, 4).map(w => '«' + w + '»').join(', ');
        return {
            ok: false, sprache: sprache, art: 'funktionswort', woerter: verdaechtig,
            meldung: `enthält gross geschriebene Funktionswörter (${liste}) – bitte Sentence case verwenden.`
        };
    }

    // 3. Quote gross geschriebener Woerter - nur wo Substantive klein sind
    // Nur wo Substantive klein geschrieben werden - und nur wenn die Sprache
    // wirklich belegt ist, sonst wuerde jeder titelartige Nominalsatz ohne
    // Funktionswoerter ("Bergsport Sommer. Technik, Taktik") aufschlagen.
    if (KLEINSCHREIBENDE_SPRACHEN.indexOf(sprache) !== -1
        && erkannt.belege >= 1 && !opt.nurFunktionswoerter) {
        const quote = inFrage ? grossGeschrieben / inFrage : 0;
        // Sind alle inhaltstragenden Woerter gross, ist es Title Case - auch
        // bei drei Woertern ("Water Quality Assessment"). Diese scharfe
        // Variante gilt nur fuer Englisch/Spanisch; im Franzoesischen und
        // Italienischen sind kurze Namensketten ("Grand Tetras") zu haeufig.
        const scharf = (sprache === 'en' || sprache === 'es')
            && quote === 1 && grossGeschrieben >= 2 && inFrage >= 2;
        if (scharf || (grossGeschrieben >= 3 && inFrage >= 4 && quote >= 0.6)) {
            return {
                ok: false, sprache: sprache, art: 'titlecase', woerter: [],
                meldung: `scheint Title Case zu sein (${grossGeschrieben} von ${inFrage} Wörtern gross) – bitte Sentence case verwenden.`
            };
        }
    }

    // Doppelpunkt- und Bindestrich-Regel (gilt auch fuer Serientitel)
    const regeln = pruefeDoppelpunktUndBindestrich(text, sprache);
    if (regeln.doppelpunkt.length || regeln.bindestrich.length) {
        const teile = [];
        const liste = (w) => Array.from(new Set(w)).slice(0, 3).map(x => '«' + x + '»').join(', ');
        if (regeln.doppelpunkt.length) teile.push(`nach Doppelpunkt gross (${liste(regeln.doppelpunkt)}) – klein, ausser es folgt ein vollständiger Satz`);
        if (regeln.bindestrich.length) teile.push(`nach Bindestrich gross (${liste(regeln.bindestrich)}) – klein schreiben`);
        return {
            ok: false, sprache: sprache,
            art: regeln.doppelpunkt.length ? 'doppelpunkt' : 'bindestrich',
            woerter: [...regeln.doppelpunkt, ...regeln.bindestrich],
            meldung: teile.join('; ') + '.'
        };
    }

    return { ok: true, sprache: sprache, art: null, woerter: [], meldung: '' };
}

// ---------------------------------------------------------------------------
// CASE CHANGER: Titel in Sentence case umwandeln
//
// Nutzt dieselben Bausteine wie die Pruefung (Spracherkennung, Satzgrenzen,
// Ortsnamen, Formeln, Abkuerzungen), damit Umwandlung und Pruefung sich
// einig sind. Gearbeitet wird auf den Textknoten: <sub>, <sup>, <u> bleiben
// erhalten, Kursives (<em>/<i> = Artnamen, fremdsprachige Begriffe) bleibt
// unangetastet.
//
// Grenzen: Eigennamen ausserhalb der Ortsliste (Personen, Firmen, Projekte)
// erkennt keine Regel - die werden klein und muessen von Hand zurueck.
// Im Deutschen werden nur Funktionswoerter klein geschrieben, Substantive
// bleiben gross; ganz in Grossbuchstaben geschriebenes Deutsch braucht daher
// eine Nachkontrolle.
// ---------------------------------------------------------------------------

// Woerter, die in Sentence case gross bleiben, obwohl sie keine Ortsnamen sind
const SATZ_GROSS_BLEIBEN = new Set([
    'i', 'swiss', 'european', 'alpine', 'african', 'american', 'asian', 'arctic', 'antarctic',
    'atlantic', 'pacific', 'mediterranean', 'english', 'german', 'french', 'italian', 'spanish',
    'chinese', 'japanese', 'indian', 'russian', 'british', 'canadian', 'australian', 'brazilian',
    'bayesian', 'gaussian', 'newtonian', 'darwinian', 'fourier', 'markov', 'monte', 'carlo',
    'raman', 'schottky', 'kelvin', 'boltzmann', 'arrhenius', 'langmuir', 'weibull', 'poisson',
    'pleistocene', 'holocene', 'miocene', 'pliocene', 'eocene', 'jurassic', 'cretaceous',
    'triassic', 'permian', 'devonian', 'cambrian', 'quaternary', 'neolithic', 'anthropocene',
    'covid', 'internet', 'earth'
]);

// Taxonomische Endungen (Familie, Unterfamilie, Abteilung) - gross lassen
const SATZ_TAXON_RE = /(?:idae|aceae|inae|opsida|phyta|mycota|viridae)$/i;

// Endet das Wort einen Satzteil? Danach darf das naechste Wort gross bleiben.
function satzEndeNach(wort) {
    return /[.:;?!]["'»”)]*$/.test(wort) || /^[–—-]$/.test(wort);
}

// Was beginnt nach diesem Wort? 'satz' nach Punkt/Frage-/Ausrufezeichen,
// 'doppelpunkt' nach Doppelpunkt oder Semikolon, sonst nichts (auch nach
// Gedankenstrich geht der Satz klein weiter).
function satzAnfangNach(wort) {
    if (/[.?!]["'»”)]*$/.test(wort) && !ABKUERZUNG_RE.test(satzWortKern(wort) + '.')) return 'satz';
    if (/[:;]["'»”)]*$/.test(wort)) return 'doppelpunkt';
    return null;
}

// Nach dem Doppelpunkt gross nur, wenn ein vollstaendiger Satz folgt. Erkannt
// an einem finiten Hilfs-/Modalverb (bzw. einem eindeutigen Vollverb) oder am
// Fragezeichen am Ende. "Climate change: A review" ist kein Satz,
// "Forests: Why drought is the new normal" auch nicht - "Drought is the new
// normal" schon.
const SATZ_FINITE_VERBEN = {
    en: ['is', 'are', 'was', 'were', 'has', 'have', 'had', 'does', 'do', 'did', 'can', 'could',
        'will', 'would', 'may', 'might', 'must', 'shall', 'should', 'matters', 'remains', 'becomes',
        'reveals', 'explains', 'needs', 'works'],
    de: ['ist', 'sind', 'war', 'waren', 'hat', 'haben', 'hatte', 'wird', 'werden', 'wurde', 'wurden',
        'kann', 'können', 'muss', 'müssen', 'soll', 'sollen', 'gibt', 'bleibt', 'braucht'],
    fr: ['est', 'sont', 'était', 'a', 'ont', 'peut', 'peuvent', 'faut', 'doit', 'doivent'],
    it: ['è', 'sono', 'era', 'ha', 'hanno', 'può', 'possono', 'deve', 'devono'],
    es: ['es', 'son', 'está', 'están', 'ha', 'han', 'puede', 'pueden', 'debe']
};
const SATZ_EINLEITER = ['why', 'how', 'what', 'when', 'where', 'whether', 'which', 'who', 'that', 'if',
    'warum', 'wie', 'was', 'wann', 'wo', 'ob', 'dass', 'pourquoi', 'comment', 'quand', 'perché', 'come'];

function istVollstaendigerSatz(text, sprache) {
    const t = (text || '').trim();
    if (!t) return false;
    if (/\?["'»”)]*$/.test(t)) return true;
    const woerter = t.toLowerCase().split(/[^\p{L}']+/u).filter(Boolean);
    if (woerter.length < 3) return false;
    // Beginnt mit einem Fragewort/einer Konjunktion -> Nebensatz, kein Satz
    if (SATZ_EINLEITER.indexOf(woerter[0]) !== -1) return false;
    const verben = SATZ_FINITE_VERBEN[sprache] || SATZ_FINITE_VERBEN.en;
    return woerter.some(w => verben.indexOf(w) !== -1);
}

// Einzelnes Wortteil (ohne Bindestrich) umwandeln
function satzTeilUmwandeln(teil, kontext) {
    const rand = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u.exec(teil);
    const vorn = rand[1], kern = rand[2], hinten = rand[3];
    if (!kern) return teil;

    const ordinal = SATZ_ORDINAL_RE.exec(kern);
    if (ordinal) return vorn + ordinal[1] + ordinal[2].toLowerCase() + hinten;

    if (kontext.geschrien) {
        // Alles gross: Abkuerzungen ohne Vokal, Formeln und Orte erkennt
        // tokenSchreibweise; der Rest wird klein
        if (kontext.sprache === 'de') return vorn + kern.toLowerCase() + hinten;
        return tokenSchreibweise(teil, true);
    }

    const klein = kern.toLowerCase();
    // Was gewollt gross ist, bleibt: Akronyme, Binnenmajuskeln, Zahlen
    if (/\d/.test(kern)) return teil;
    if (kern.length >= 2 && kern === kern.toUpperCase()) return teil;
    if (/[\p{Ll}][\p{Lu}]/u.test(kern)) return teil;          // pH, McDonald, TiO2
    if (ROEMISCH_RE.test(kern) && kern.length > 1) return teil;
    if (ABKUERZUNG_RE.test(kern + (hinten.startsWith('.') ? '.' : ''))) return teil;
    if (GEO_NACH_KLEIN.has(klein)) return vorn + GEO_NACH_KLEIN.get(klein) + hinten;
    // Namen mit Nummer (Sentinel-2, Landsat-8) bleiben, wie sie sind
    if (kontext.wortMitZiffer && istGrossGeschrieben(kern)) return teil;
    // Nach einem Bindestrich klein ("off-earth", "self-assembled") - nur
    // Akronyme, Formeln und Orte (oben) bleiben gross
    if (kontext.nachBindestrich) return vorn + (kontext.sprache === 'de' ? kern : klein) + hinten;
    if (SATZ_GROSS_BLEIBEN.has(klein)) return klein === 'i' ? teil : vorn + kern.charAt(0).toUpperCase() + kern.slice(1) + hinten;
    if (SATZ_TAXON_RE.test(kern) && istGrossGeschrieben(kern)) return teil;
    if (kontext.ortsname) return teil;

    if (kontext.sprache === 'de') {
        // Deutsch: Substantive bleiben gross - nur Funktionswoerter werden klein
        return FUNKTIONSWOERTER.de.indexOf(klein) !== -1 ? vorn + klein + hinten : teil;
    }
    return vorn + klein + hinten;
}

// Ordnungszahlen ("21st", "33rd", "2nd", "4th"): die Endung bleibt immer klein
const SATZ_ORDINAL_RE = /^(\d+)(st|nd|rd|th)$/i;

function grossAnfang(wort) {
    // Beginnt das Wort mit einer Ziffer ("21st", "3D", "2nd"), gibt es keinen
    // Anfangsbuchstaben, der gross werden muesste
    const erstes = /[\p{L}\p{N}]/u.exec(wort);
    if (erstes && /\p{N}/u.test(erstes[0])) return wort;
    return wort.replace(/[\p{L}]/u, b => b.toUpperCase());
}

// Vorsatzwoerter, auf die ein Name folgt ("Lake Constance", "Mount Everest")
const SATZ_ORT_VORSATZ = new Set(['lake', 'lac', 'lago', 'mount', 'mont', 'monte', 'piz', 'pizzo',
    'canton', 'kanton', 'cantone', 'river', 'isle', 'cape', 'gulf', 'bay']);

// Welche Woerter gehoeren zu einem Ortsnamen und bleiben gross?
//  - Titel schon in Sentence case: Grossschreibung mitten im Satz ist Absicht,
//    die Kettenlogik der Pruefung (istTeilEinesOrtsnamens) plus direkter
//    grosser Nachbar ("Rhône Glacier") ist verlaesslich.
//  - Titel in Title Case: dort ist jede Kette gross, also nur eindeutige
//    Faelle - Vorsatzwort + Name, oder Allerweltswoerter neben einem
//    bekannten Ort/Adjektiv ("Swiss National Park"), kettenweise weitergereicht.
function satzOrtsnamenBehalten(woerter, kontext) {
    const n = woerter.length;
    const behalten = new Array(n).fill(false);
    if (kontext.geschrien) return behalten;

    const kern = (i) => satzWortKern(woerter[i] || '');
    const gross = (i) => { const k = kern(i); return !!k && istGrossGeschrieben(k); };
    const funktionswort = (i) => (FUNKTIONSWOERTER[kontext.sprache] || FUNKTIONSWOERTER.en).indexOf(kern(i).toLowerCase()) !== -1;
    const allerwelt = (i) => EIGENNAME_TEILE.has(kern(i).toLowerCase());
    // In englischen Titeln sind Woerter mit Akzent (Rhône, Zürich) fast immer Namen
    const fremdName = (i) => kontext.sprache === 'en' && gross(i) && /[À-ÖØ-öø-ÿ]/.test(kern(i));
    const bekannt = (i) => { const k = kern(i).toLowerCase(); return GEO_NACH_KLEIN.has(k) || SATZ_GROSS_BLEIBEN.has(k) || fremdName(i); };
    const grenzeZwischen = (i, j) => satzEndeNach(woerter[Math.min(i, j)]);

    if (!kontext.titleCase) {
        const ort = woerter.map((w, i) => istTeilEinesOrtsnamens(woerter, i));
        for (let i = 0; i < n; i++) {
            if (ort[i]) { behalten[i] = true; continue; }
            const nachbar = (j) => j >= 0 && j < n && ort[j] && !grenzeZwischen(i, j);
            if (gross(i) && !funktionswort(i) && (nachbar(i - 1) || nachbar(i + 1))) behalten[i] = true;
        }
        return behalten;
    }

    for (let i = 0; i < n; i++) {
        if (SATZ_ORT_VORSATZ.has(kern(i).toLowerCase()) && i + 1 < n && gross(i + 1) && !funktionswort(i + 1) && !grenzeZwischen(i, i + 1)) {
            behalten[i] = true;
            behalten[i + 1] = true;
        }
        if (bekannt(i)) behalten[i] = true;
    }
    // Allerweltswoerter neben schon behaltenen Woertern mitnehmen (in beide Richtungen)
    let weiter = true;
    while (weiter) {
        weiter = false;
        for (let i = 0; i < n; i++) {
            if (behalten[i] || !allerwelt(i) || !gross(i)) continue;
            const links = i > 0 && behalten[i - 1] && !grenzeZwischen(i - 1, i);
            const rechts = i + 1 < n && behalten[i + 1] && !grenzeZwischen(i, i + 1);
            if (links || rechts) { behalten[i] = true; weiter = true; }
        }
    }
    return behalten;
}

// Wandelt den Text eines Elements (Eingabefeld-Wert als HTML oder DOM-Knoten)
// in Sentence case um. Gibt die Anzahl geaenderter Woerter zurueck.
function satzschreibungAufKnoten(wurzel, kontext) {
    const zustand = { erstes: true, anfang: null, doppelpunkte: 0, geaendert: 0 };
    const doppelpunktSaetze = kontext.doppelpunktSaetze || [];

    const textKnoten = [];
    const sammeln = (knoten) => {
        knoten.childNodes.forEach(k => {
            if (k.nodeType === 3) textKnoten.push(k);
            else if (k.nodeType === 1) {
                if (/^(EM|I|CODE|SCRIPT|STYLE)$/.test(k.tagName)) {
                    // Kursives ueberspringen, zaehlt aber als Wort
                    if ((k.textContent || '').trim()) textKnoten.push(k);
                    return;
                }
                sammeln(k);
            }
        });
    };
    sammeln(wurzel);

    textKnoten.forEach(knoten => {
        if (knoten.nodeType === 1) {
            // Kursives: unveraendert, danach ist der Titelanfang vorbei
            zustand.erstes = false;
            zustand.anfang = satzAnfangNach((knoten.textContent || '').trim());
            if (zustand.anfang === 'doppelpunkt') zustand.doppelpunkte += 1;
            return;
        }
        const stuecke = knoten.textContent.split(/(\s+)/);
        const woerter = stuecke.filter(s => s && !/^\s+$/.test(s));
        const behalten = satzOrtsnamenBehalten(woerter, kontext);
        let wortIndex = -1;
        const neu = stuecke.map(stueck => {
            if (!stueck || /^\s+$/.test(stueck)) return stueck;
            wortIndex += 1;
            const istErstes = zustand.erstes;
            const anfang = zustand.anfang;
            const ortsname = behalten[wortIndex];

            // Bindestrich- und Schraegstrich-Verbindungen Teil fuer Teil;
            // Teile nach einem Bindestrich werden klein
            let teilNr = 0;
            let ergebnis = stueck.split(/(-|\/|–)/).map(teil => {
                if (teil === '-' || teil === '/' || teil === '–') return teil;
                const nachBindestrich = teilNr++ > 0 && /[\p{L}]/u.test(teil);
                const wortMitZiffer = /[\p{L}][-–]\d|\d[-–][\p{L}]/u.test(stueck);
                return satzTeilUmwandeln(teil, { ...kontext, ortsname, nachBindestrich, wortMitZiffer });
            }).join('');

            if (istErstes) ergebnis = grossAnfang(ergebnis);
            else if (anfang === 'satz') {
                // Nach Punkt/Frage-/Ausrufezeichen: neuer Satz, gross
                ergebnis = grossAnfang(ergebnis);
            } else if (anfang === 'doppelpunkt') {
                // Nach Doppelpunkt klein - ausser es folgt ein vollstaendiger Satz
                if (doppelpunktSaetze[zustand.doppelpunkte - 1]) ergebnis = grossAnfang(ergebnis);
            }

            if (/[\p{L}]/u.test(stueck)) zustand.erstes = false;
            if (!/^[(\["'«„“]+$/.test(stueck)) {
                zustand.anfang = satzAnfangNach(stueck);
                if (zustand.anfang === 'doppelpunkt') zustand.doppelpunkte += 1;
            }
            if (ergebnis !== stueck) zustand.geaendert += 1;
            return ergebnis;
        }).join('');
        if (neu !== knoten.textContent) knoten.textContent = neu;
    });
    return zustand.geaendert;
}

// Reiner Text oder HTML -> Sentence case. Liefert { html, sprache, geaendert, warnung }
function zuSentenceCase(html) {
    const doc = new DOMParser().parseFromString('<body>' + (html || '') + '</body>', 'text/html');
    const ergebnis = satzschreibungFuerWurzel(doc.body);
    return { ...ergebnis, html: doc.body.innerHTML };
}

function satzschreibungFuerWurzel(wurzel) {
    const reinerText = satzTextBereinigen(wurzel.innerHTML);
    const sprache = satzSpracheErkennen(reinerText).sprache;
    const geschrien = istGeschrien(reinerText);
    const befund = pruefeSatzschreibung(wurzel.innerHTML, {});
    const titleCase = !befund.ok && (befund.art === 'titlecase' || befund.art === 'funktionswort');
    const doppelpunktSaetze = reinerText.split(/[:;]/).slice(1)
        .map(teil => istVollstaendigerSatz(teil.split(/[.?!](?=\s|$)/)[0] + (/^[^.!]*\?/.test(teil) ? '?' : ''), sprache));
    const geaendert = satzschreibungAufKnoten(wurzel, { sprache, geschrien, titleCase, doppelpunktSaetze });
    let warnung = '';
    if (geschrien && sprache === 'de') warnung = 'Deutscher Titel war ganz gross geschrieben – Substantive bitte wieder gross schreiben.';
    else if (sprache === 'de') warnung = 'Deutsch erkannt: nur Funktionswörter angepasst.';
    else if (geaendert) warnung = 'Eigennamen (Personen, Institutionen, Projekte) bitte prüfen.';
    return { sprache, geaendert, warnung };
}

// --- Knopf an den Titelfeldern ------------------------------------------------
// Mehrere IDs je Feld: die Formulare der Institute heissen teils anders
const CASE_FELDER = [
    { ids: ['edit-titleinfo-title-text-format-value'], name: 'Article Title' },
    { ids: ['edit-host-booktitle'], name: 'Book Title' },
    // Bei Zeitschriftenaufsaetzen traegt dasselbe Feld den Journalnamen (Eigenname)
    { ids: ['edit-host-titleinfo-title'], name: 'Title of the Conference Proceedings', nichtJournal: true },
    { ids: ['edit-confinfo-confname', 'edit-conference-name'], name: 'Conference Name' },
    { ids: ['edit-host-series-titleinfo-title', 'edit-series-titleinfo-title'], name: 'Series Title' }
];

function injectCaseChanger() {
    if (/journals(%3A|:)/i.test(window.location.pathname)) return;   // Journal-Objekte: Eigennamen
    CASE_FELDER.forEach(eintrag => {
        const gefundeneId = eintrag.ids.find(id => document.getElementById(id));
        if (!gefundeneId) return;
        const spec = { ...eintrag, id: gefundeneId };
        const feld = document.getElementById(spec.id);
        if (!feld || feld.dataset.doraCaseChanger) return;
        if (spec.nichtJournal && feldIstJournalname(feld)) return;
        feld.dataset.doraCaseChanger = '1';

        const leiste = createEl('span', 'dora-case-leiste');
        leiste.style.cssText = 'display:inline-flex; gap:6px; align-items:center; margin:2px 0 2px 6px; font-size:11px; vertical-align:middle;';
        const knopf = createEl('button', 'dora-helper-button', 'Aa → Sentence case');
        knopf.type = 'button';
        knopf.title = `${spec.name} in Sentence case umwandeln (nur der erste Buchstabe und Eigennamen gross)`;
        knopf.style.cssText = 'padding:1px 6px; font-size:11px;';
        const zurueck = createEl('a', '', '↶ Rückgängig');
        zurueck.href = '#';
        zurueck.style.display = 'none';
        const meldung = createEl('span', '');
        meldung.style.color = '#8a6d3b';
        leiste.append(knopf, zurueck, meldung);

        // Platz: beim CKEditor vor dem Editor (hinter dem Label), sonst hinter dem Feld
        const cke = document.getElementById('cke_' + spec.id);
        const label = document.querySelector(`label[for="${spec.id}"]`);
        if (cke && label) label.insertAdjacentElement('beforeend', leiste);
        else if (cke) cke.insertAdjacentElement('beforebegin', leiste);
        else feld.insertAdjacentElement('afterend', leiste);

        let vorher = null;
        const editorBody = () => {
            const c = document.getElementById('cke_' + spec.id);
            const iframe = c && c.querySelector('iframe');
            return iframe && iframe.contentDocument && iframe.contentDocument.body;
        };

        knopf.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const body = editorBody();
            let ergebnis;
            if (body) {
                vorher = { html: body.innerHTML };
                ergebnis = satzschreibungFuerWurzel(body);
                body.dispatchEvent(new Event('input', { bubbles: true }));
            } else {
                vorher = { wert: feld.value };
                ergebnis = zuSentenceCase(feld.value);
                // Einfache Textfelder: kein HTML zurueckschreiben, nur den Text
                const doc = new DOMParser().parseFromString('<body>' + ergebnis.html + '</body>', 'text/html');
                setzeFeldWert(feld, doc.body.textContent);
            }
            if (!ergebnis.geaendert) {
                meldung.textContent = 'Bereits in Sentence case.';
                zurueck.style.display = 'none';
            } else {
                meldung.textContent = `${ergebnis.geaendert} Wort/Wörter geändert. ${ergebnis.warnung}`;
                zurueck.style.display = '';
            }
            if (typeof validateForm === 'function') validateForm();
        });

        zurueck.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!vorher) return;
            const body = editorBody();
            if (body && vorher.html !== undefined) {
                body.innerHTML = vorher.html;
                body.dispatchEvent(new Event('input', { bubbles: true }));
            } else if (vorher.wert !== undefined) {
                setzeFeldWert(feld, vorher.wert);
            }
            vorher = null;
            zurueck.style.display = 'none';
            meldung.textContent = 'Rückgängig gemacht.';
            if (typeof validateForm === 'function') validateForm();
        });
    });
}

// Traegt das Feld einen Journalnamen? Entscheidend ist die Beschriftung im
// Formular - dasselbe Eingabefeld heisst bei Aufsaetzen "Journal Title" und
// bei Tagungsbaenden "Title of the Conference Proceedings".

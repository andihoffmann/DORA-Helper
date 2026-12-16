// --- ARTNAMEN ----------------------------------------------------------------
// Wissenschaftliche Artnamen (Gattung + Art, "Picea abies", auch "P. abies")
// gehören in Titel und Abstract kursiv; in den Keywords steht die Gattung gross,
// das Artepitheton klein ("Salmo trutta").
//
// Ob ein Wortpaar ein Artname ist, entscheidet das GBIF-Artenverzeichnis
// (api.gbif.org, exakter Treffer auf Rang Art oder darunter). Die Antworten
// werden gespeichert, jedes Wortpaar wird also nur einmal nachgeschlagen.
// Kursiv gesetzte Paare gelten ohne Nachfrage als Artname - das ist die
// Schreibweise, die geprüft wird.
// -----------------------------------------------------------------------------

const ARTNAMEN_CACHE_KEY = 'doraArtnamenGbif';
const ARTNAMEN_TTL = 180 * 24 * 60 * 60 * 1000;        // bestätigte Namen
const ARTNAMEN_TTL_LEER = 30 * 24 * 60 * 60 * 1000;    // kein Artname
const ARTNAMEN_CACHE_MAX = 5000;
const ARTNAMEN_MAX_ANFRAGEN = 150;                     // je Seite insgesamt
const ARTNAMEN_GLEICHZEITIG = 3;                       // parallele Nachfragen

const artnamenSpeicher = new Map();   // "Salmo trutta" -> true | false
const artnamenOffen = new Set();      // laufende Nachfragen
let artnamenAblageGeladen = false;
let artnamenAblageLaedt = null;
let artnamenNeuPruefen = null;
let artnamenGestellt = 0;
const artnamenWarteschlange = [];
let artnamenLaufend = 0;
const artnamenUngespeichert = {};
let artnamenSpeicherUhr = null;

// Gross geschriebene Wörter, die praktisch nie eine Gattung sind - spart Nachfragen
const ARTNAMEN_KEINE_GATTUNG = new Set(('The This These Those We Our Here There Their Its It In Of For With '
    + 'From To At On By As An And But Both Each All Most Many Some Such No Not Using Based Results However '
    + 'Although While When Where Which Who What How Why After Before During Among Between Despite Under Over '
    + 'Into Within Without Since Because Thus Therefore Moreover Furthermore Overall Finally First Second '
    + 'Third Further Recent New Our Main Key Data Study Studies Model Models Climate Water Soil Forest '
    + 'Der Die Das Den Dem Des Ein Eine Einer Im Am Zum Zur Bei Mit Von Vom Auf Aus Nach Durch Für Und Oder '
    + 'Diese Dieser Dieses Wir Unsere Es Sie Le La Les Un Une Des Du Il Lo Gli El Los Las Del Della Dans Pour '
    + 'Avec Sur Nous Ces Cette').split(' '));
const ARTNAMEN_KEIN_EPITHETON = new Set(('and are was were the for with from that this these those has have had '
    + 'can may not but its into over under than then their there which while within without between among '
    + 'across during after before about based using used use show shows shown also such more most other only '
    + 'und der die das den dem des ein eine mit von zu im in auf für ist sind wird werden wurde als auch bei '
    + 'nach aus über unter durch sowie oder nicht sich sp spp ssp subsp var cf aff sect agg').split(' '));

const ARTNAME_RE = /\b([A-Z][a-z]{2,})\s+([a-z][a-z-]{2,})\b/g;
const ARTNAME_KURZ_RE = /\b([A-Z])\.\s?([a-z][a-z-]{2,})\b/g;

function artnamenAblageLaden() {
    if (artnamenAblageGeladen) return Promise.resolve();
    if (artnamenAblageLaedt) return artnamenAblageLaedt;
    artnamenAblageLaedt = new Promise(fertig => {
        try {
            chrome.storage.local.get({ [ARTNAMEN_CACHE_KEY]: {} }, (gespeichert) => {
                const jetzt = Date.now();
                Object.entries(gespeichert[ARTNAMEN_CACHE_KEY] || {}).forEach(([name, e]) => {
                    const frist = e.art ? ARTNAMEN_TTL : ARTNAMEN_TTL_LEER;
                    if (e && e.zeit && (jetzt - e.zeit) < frist) artnamenSpeicher.set(name, !!e.art);
                });
                artnamenAblageGeladen = true;
                fertig();
            });
        } catch (e) {
            artnamenAblageGeladen = true;
            fertig();
        }
    });
    return artnamenAblageLaedt;
}

// Gesammelt schreiben: ein Speichervorgang je paar Sekunden statt je Antwort
function artnamenAblageSchreiben(name, istArt) {
    artnamenSpeicher.set(name, istArt);
    artnamenUngespeichert[name] = { art: istArt, zeit: Date.now() };
    if (artnamenSpeicherUhr) return;
    artnamenSpeicherUhr = setTimeout(artnamenAblageSichern, 3000);
}

function artnamenAblageSichern() {
    artnamenSpeicherUhr = null;
    const neuDazu = Object.assign({}, artnamenUngespeichert);
    Object.keys(artnamenUngespeichert).forEach(k => delete artnamenUngespeichert[k]);
    if (!Object.keys(neuDazu).length) return;
    try {
        chrome.storage.local.get({ [ARTNAMEN_CACHE_KEY]: {} }, (gespeichert) => {
            const alle = Object.assign(gespeichert[ARTNAMEN_CACHE_KEY] || {}, neuDazu);
            const behalten = Object.keys(alle)
                .sort((a, b) => (alle[b].zeit || 0) - (alle[a].zeit || 0))
                .slice(0, ARTNAMEN_CACHE_MAX);
            const neu = {};
            behalten.forEach(k => { neu[k] = alle[k]; });
            chrome.storage.local.set({ [ARTNAMEN_CACHE_KEY]: neu });
        });
    } catch (e) { /* der Tab-Speicher genügt */ }
}

// true / false, oder undefined solange GBIF noch nicht geantwortet hat
function artnameBekannt(name) {
    return artnamenSpeicher.get(name);
}

// Nachfragen laufen über eine kleine Warteschlange (höchstens drei zugleich,
// höchstens 150 je Seite) - sie dürfen den Metadaten-Abruf nicht bremsen.
function artnameNachfragen(name) {
    if (artnamenSpeicher.has(name) || artnamenOffen.has(name)) return;
    if (artnamenGestellt >= ARTNAMEN_MAX_ANFRAGEN) return;
    artnamenGestellt++;
    artnamenOffen.add(name);
    artnamenWarteschlange.push(name);
    artnamenSchlangeAbarbeiten();
}

function artnamenSchlangeAbarbeiten() {
    while (artnamenLaufend < ARTNAMEN_GLEICHZEITIG && artnamenWarteschlange.length) {
        const name = artnamenWarteschlange.shift();
        artnamenLaufend++;
        const fertig = (antwort) => {
            artnamenLaufend--;
            artnamenOffen.delete(name);
            if (antwort && antwort.success) artnamenAblageSchreiben(name, !!antwort.istArt);
            else artnamenSpeicher.set(name, false);   // Fehler: auf dieser Seite nicht nochmals
            artnamenSchlangeAbarbeiten();
            // Sobald alle Antworten da sind, die Prüfung einmal neu laufen lassen
            if (artnamenOffen.size === 0 && artnamenNeuPruefen) {
                const nochmals = artnamenNeuPruefen;
                artnamenNeuPruefen = null;
                setTimeout(nochmals, 50);
            }
        };
        try {
            chrome.runtime.sendMessage({ action: 'gbifArtname', name: name }, (antwort) => {
                if (chrome.runtime.lastError) { fertig(null); return; }
                fertig(antwort);
            });
        } catch (e) { fertig(null); }
    }
}

function artnamenKandidat(gattung, epitheton) {
    return !ARTNAMEN_KEINE_GATTUNG.has(gattung) && !ARTNAMEN_KEIN_EPITHETON.has(epitheton);
}

// HTML-Feldinhalt in Text und Kursiv-Maske (je Zeichen) zerlegen
function artnamenTextUndKursiv(html) {
    const doc = new DOMParser().parseFromString('<body>' + (html || '') + '</body>', 'text/html');
    let text = '';
    const kursiv = [];
    const laufen = (knoten, istKursiv) => {
        knoten.childNodes.forEach(k => {
            if (k.nodeType === 3) {
                text += k.textContent;
                for (let i = 0; i < k.textContent.length; i++) kursiv.push(istKursiv);
            } else if (k.nodeType === 1) {
                const tag = k.tagName;
                const style = (k.getAttribute('style') || '').toLowerCase();
                const neu = istKursiv || tag === 'EM' || tag === 'I' || /font-style\s*:\s*italic/.test(style);
                if (tag === 'BR' || tag === 'P' || tag === 'DIV') { text += ' '; kursiv.push(false); }
                laufen(k, neu);
            }
        });
    };
    laufen(doc.body, false);
    return { text, kursiv };
}

function artnamenKursivStatus(kursiv, text, von, bis) {
    let alle = true, einige = false;
    for (let i = von; i < bis; i++) {
        if (/\s/.test(text[i])) continue;
        if (kursiv[i]) einige = true; else alle = false;
    }
    return alle ? 'ganz' : (einige ? 'teilweise' : 'nicht');
}

// Befunde für ein HTML-Feld (Titel, Abstract): [{ fund, art, problem }]
function artnamenInHtml(html) {
    const { text, kursiv } = artnamenTextUndKursiv(html);
    const befunde = [];
    const bestaetigt = new Set();
    let m;

    ARTNAME_RE.lastIndex = 0;
    while ((m = ARTNAME_RE.exec(text))) {
        const [fund, gattung, epitheton] = m;
        const status = artnamenKursivStatus(kursiv, text, m.index, m.index + fund.length);
        const name = gattung + ' ' + epitheton;
        if (status === 'ganz') { bestaetigt.add(name); continue; }
        if (!artnamenKandidat(gattung, epitheton)) continue;
        const istArt = artnameBekannt(name);
        if (istArt === undefined) { artnameNachfragen(name); continue; }
        if (!istArt) continue;
        bestaetigt.add(name);
        befunde.push({ fund, art: name, problem: status === 'teilweise' ? 'nur teilweise kursiv' : 'nicht kursiv' });
    }

    // Gross geschriebenes Artepitheton ("Cenococcum Geophilum")
    const gross = /\b([A-Z][a-z]{2,})\s+([A-Z][a-z]{2,})\b/g;
    while ((m = gross.exec(text))) {
        const name = m[1] + ' ' + m[2].toLowerCase();
        if (!artnamenKandidat(m[1], m[2].toLowerCase())) continue;
        const istArt = artnameBekannt(name);
        if (istArt === undefined) { artnameNachfragen(name); continue; }
        if (istArt) befunde.push({ fund: m[0], art: name, problem: 'Artepitheton klein schreiben' });
    }

    // Abgekürzte Formen ("P. abies") - nur wenn der volle Name im selben Feld steht
    ARTNAME_KURZ_RE.lastIndex = 0;
    while ((m = ARTNAME_KURZ_RE.exec(text))) {
        const passend = Array.from(bestaetigt).find(n => n[0] === m[1] && n.split(' ')[1] === m[2]);
        if (!passend) continue;
        const status = artnamenKursivStatus(kursiv, text, m.index, m.index + m[0].length);
        if (status !== 'ganz') {
            befunde.push({ fund: m[0], art: passend, problem: status === 'teilweise' ? 'nur teilweise kursiv' : 'nicht kursiv' });
        }
    }
    return befunde;
}

// Befunde für ein Keyword: Gattung gross, Artepitheton klein
function artnamenInKeyword(keyword) {
    const befunde = [];
    const re = /\b([A-Za-z][a-z]{2,})\s+([A-Za-z][a-z-]{2,})\b/g;
    let m;
    while ((m = re.exec(keyword || ''))) {
        const gattung = m[1][0].toUpperCase() + m[1].slice(1);
        const epitheton = m[2].toLowerCase();
        if (m[1] === gattung && m[2] === epitheton) continue;        // schon richtig
        if (!artnamenKandidat(gattung, epitheton)) continue;
        const name = gattung + ' ' + epitheton;
        const istArt = artnameBekannt(name);
        if (istArt === undefined) { artnameNachfragen(name); continue; }
        if (istArt) befunde.push({ fund: m[0], art: name });
    }
    return befunde;
}

// Keyword-Schreibweise: bekannte Artnamen mit grosser Gattung zurückgeben.
// Läuft nach den Keyword-Regeln, die jedes Wort klein schreiben.
function artnamenImKeywordKorrigieren(keyword) {
    return (keyword || '').replace(/\b([a-z][a-z]{2,})\s+([a-z][a-z-]{2,})\b/g, (ganz, g, e) => {
        const name = g[0].toUpperCase() + g.slice(1) + ' ' + e;
        return artnameBekannt(name) === true ? name : ganz;
    });
}

// Dasselbe mit Nachfrage bei GBIF (für das Bulk-Einfügen, das ohnehin wartet)
function artnamenImKeywordKorrigierenVersprochen(keyword, zeitlimit = 2500) {
    return artnamenAblageLaden().then(() => new Promise(erfuellen => {
        const namen = [];
        const re = /\b([a-z][a-z]{2,})\s+([a-z][a-z-]{2,})\b/g;
        let m;
        while ((m = re.exec(keyword || ''))) {
            const name = m[1][0].toUpperCase() + m[1].slice(1) + ' ' + m[2];
            if (artnamenKandidat(name.split(' ')[0], m[2]) && artnameBekannt(name) === undefined) namen.push(name);
        }
        if (!namen.length) { erfuellen(artnamenImKeywordKorrigieren(keyword)); return; }
        namen.forEach(artnameNachfragen);
        const start = Date.now();
        const warten = () => {
            if (namen.every(n => artnameBekannt(n) !== undefined) || Date.now() - start > zeitlimit) {
                erfuellen(artnamenImKeywordKorrigieren(keyword));
            } else setTimeout(warten, 100);
        };
        warten();
    }));
}

function artnamenFeldHtml(feldId) {
    const feld = document.getElementById(feldId);
    if (!feld) return null;
    const cke = document.getElementById('cke_' + feldId);
    const iframe = cke && cke.querySelector('iframe');
    if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
        return iframe.contentDocument.body.innerHTML || '';
    }
    return feld.value || '';
}

// Teil von validateForm: hängt Meldungen an errors an und markiert die Felder.
// neuPruefen wird aufgerufen, sobald GBIF auf offene Nachfragen geantwortet hat.
function pruefeArtnamen(errors, optionen) {
    const { titelId, abstractId, keywordContainer, markieren, neuPruefen } = optionen;
    if (!artnamenAblageGeladen) {
        artnamenAblageLaden().then(() => neuPruefen && neuPruefen());
        return;
    }
    artnamenNeuPruefen = neuPruefen || null;
    const zeigen = (befunde) => befunde.map(b => '„' + b.fund + '“ (' + b.problem + ')').join(', ');

    const titelHtml = artnamenFeldHtml(titelId);
    if (titelHtml) {
        const befunde = artnamenInHtml(titelHtml);
        if (befunde.length) {
            errors.push('<b>Title</b>: Artname kursiv setzen: ' + zeigen(befunde));
            markieren(document.getElementById(titelId), true, 'Artname kursiv setzen: ' + befunde.map(b => b.fund).join(', '));
        }
    }

    const abstractEl = document.getElementById(abstractId);
    const abstractHtml = artnamenFeldHtml(abstractId);
    if (abstractEl && abstractHtml !== null) {
        const befunde = artnamenInHtml(abstractHtml);
        if (befunde.length) {
            errors.push('<b>Abstract</b>: Artname kursiv setzen: ' + zeigen(befunde));
            markieren(abstractEl, true, 'Artname kursiv setzen: ' + befunde.map(b => b.fund).join(', '));
        } else {
            markieren(abstractEl, false);
        }
    }

    if (keywordContainer) {
        const keywords = Array.from(keywordContainer.querySelectorAll(
            'input[type="hidden"].form-tag, input[name^="topics"].form-tag')).map(i => i.value).filter(Boolean);
        const befunde = keywords.flatMap(artnamenInKeyword);
        if (befunde.length) {
            errors.push('<b>Keywords</b>: Artname mit grosser Gattung und kleinem Artepitheton schreiben: '
                + befunde.map(b => '„' + b.fund + '“ → „' + b.art + '“').join(', '));
        }
    }
}

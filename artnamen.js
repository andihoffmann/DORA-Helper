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

// Alle Wortpaare, auch überlappende: nach einem Treffer beginnt die Suche beim
// zweiten Wort neu. Sonst verschluckt ein vorangestelltes Wort die Gattung
// ("invasive salmo trutta" -> nur "invasive salmo" geprüft, "trutta" allein).
function artnamenPaare(muster, text) {
    const re = new RegExp(muster.source, muster.flags.includes('g') ? muster.flags : muster.flags + 'g');
    const treffer = [];
    let m;
    while ((m = re.exec(text || ''))) {
        treffer.push(m);
        const zweites = m[0].lastIndexOf(m[2]);
        re.lastIndex = m.index + (zweites > 0 ? zweites : m[0].length);
    }
    return treffer;
}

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
// Nimmt einen HTML-String oder direkt den Body des Editors. Für den Body wird
// zusätzlich festgehalten, aus welchem Textknoten jedes Zeichen stammt - damit
// lassen sich die Fundstellen im Editor einfärben.
function artnamenTextUndKursiv(quelle) {
    const wurzel = (typeof quelle === 'string' || quelle == null)
        ? new DOMParser().parseFromString('<body>' + (quelle || '') + '</body>', 'text/html').body
        : quelle;
    let text = '';
    const kursiv = [];
    const pos = [];
    const laufen = (knoten, istKursiv) => {
        knoten.childNodes.forEach(k => {
            if (k.nodeType === 3) {
                const t = k.textContent;
                text += t;
                for (let i = 0; i < t.length; i++) { kursiv.push(istKursiv); pos.push([k, i]); }
            } else if (k.nodeType === 1) {
                const tag = k.tagName.toUpperCase();
                const style = (k.getAttribute('style') || '').toLowerCase();
                const neu = istKursiv || tag === 'EM' || tag === 'I' || /font-style\s*:\s*italic/.test(style);
                if (tag === 'BR' || tag === 'P' || tag === 'DIV') { text += ' '; kursiv.push(false); pos.push(null); }
                laufen(k, neu);
            }
        });
    };
    laufen(wurzel, false);
    return { text, kursiv, pos };
}

function artnamenKursivStatus(kursiv, text, von, bis) {
    let alle = true, einige = false;
    for (let i = von; i < bis; i++) {
        if (!/[A-Za-z]/.test(text[i])) continue;   // Leerzeichen, Punkt: egal
        if (kursiv[i]) einige = true; else alle = false;
    }
    return alle ? 'ganz' : (einige ? 'teilweise' : 'nicht');
}

// Befunde für ein HTML-Feld (Titel, Abstract): [{ fund, art, problem, von, bis }]
// Mit dem Editor-Body als Quelle trägt das Ergebnis zusätzlich .pos.
function artnamenInHtml(quelle) {
    const { text, kursiv, pos } = artnamenTextUndKursiv(quelle);
    const befunde = [];
    const bestaetigt = new Set();
    let m;

    for (m of artnamenPaare(ARTNAME_RE, text)) {
        const [fund, gattung, epitheton] = m;
        const status = artnamenKursivStatus(kursiv, text, m.index, m.index + fund.length);
        const name = gattung + ' ' + epitheton;
        if (status === 'ganz') { bestaetigt.add(name); continue; }
        if (!artnamenKandidat(gattung, epitheton)) continue;
        const istArt = artnameBekannt(name);
        if (istArt === undefined) { artnameNachfragen(name); continue; }
        if (!istArt) continue;
        bestaetigt.add(name);
        befunde.push({ fund, art: name, problem: status === 'teilweise' ? 'nur teilweise kursiv' : 'nicht kursiv',
            von: m.index, bis: m.index + fund.length });
    }

    // Gross geschriebenes Artepitheton ("Cenococcum Geophilum")
    const gross = /\b([A-Z][a-z]{2,})\s+([A-Z][a-z]{2,})\b/g;
    for (m of artnamenPaare(gross, text)) {
        const name = m[1] + ' ' + m[2].toLowerCase();
        if (!artnamenKandidat(m[1], m[2].toLowerCase())) continue;
        const istArt = artnameBekannt(name);
        if (istArt === undefined) { artnameNachfragen(name); continue; }
        if (istArt) befunde.push({ fund: m[0], art: name, problem: 'Artepitheton klein schreiben',
            von: m.index, bis: m.index + m[0].length });
    }

    // Abgekürzte Formen ("P. abies") - nur wenn der volle Name im selben Feld steht
    ARTNAME_KURZ_RE.lastIndex = 0;
    while ((m = ARTNAME_KURZ_RE.exec(text))) {
        const passend = Array.from(bestaetigt).find(n => n[0] === m[1] && n.split(' ')[1] === m[2]);
        if (!passend) continue;
        const status = artnamenKursivStatus(kursiv, text, m.index, m.index + m[0].length);
        if (status !== 'ganz') {
            befunde.push({ fund: m[0], art: passend, problem: status === 'teilweise' ? 'nur teilweise kursiv' : 'nicht kursiv',
                von: m.index, bis: m.index + m[0].length });
        }
    }
    befunde.pos = pos;
    return befunde;
}

// Befunde für ein Keyword: Gattung gross, Artepitheton klein
function artnamenInKeyword(keyword) {
    const befunde = [];
    const re = /\b([A-Za-z][a-z]{2,})\s+([A-Za-z][a-z-]{2,})\b/g;
    for (const m of artnamenPaare(re, keyword)) {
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
    let text = keyword || '';
    let bisher = -1;
    // von hinten ersetzen, damit die Positionen davor stimmen; überlappende
    // Paare: das jeweils zuerst bestätigte gewinnt
    const treffer = artnamenPaare(/\b([a-z][a-z]{2,})\s+([a-z][a-z-]{2,})\b/g, text).filter(m => {
        const name = m[1][0].toUpperCase() + m[1].slice(1) + ' ' + m[2];
        if (m.index <= bisher || artnameBekannt(name) !== true) return false;
        bisher = m.index + m[0].length - 1;
        return true;
    });
    treffer.reverse().forEach(m => {
        text = text.slice(0, m.index) + m[1][0].toUpperCase() + m[0].slice(1) + text.slice(m.index + m[0].length);
    });
    return text;
}

// Dasselbe mit Nachfrage bei GBIF (für das Bulk-Einfügen, das ohnehin wartet)
function artnamenImKeywordKorrigierenVersprochen(keyword, zeitlimit = 2500) {
    return artnamenAblageLaden().then(() => new Promise(erfuellen => {
        const namen = [];
        const re = /\b([a-z][a-z]{2,})\s+([a-z][a-z-]{2,})\b/g;
        for (const m of artnamenPaare(re, keyword)) {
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

// Inhalt eines Feldes: der lebende Body des WYSIWYG-Editors, sonst der Text
// des Textfeldes. null, wenn es das Feld nicht gibt.
function artnamenFeldQuelle(feldId) {
    const feld = document.getElementById(feldId);
    if (!feld) return null;
    const cke = document.getElementById('cke_' + feldId);
    const iframe = cke && cke.querySelector('iframe');
    if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
        return iframe.contentDocument.body;
    }
    return feld.value || '';
}

// Jede Änderung im Editor (Tippen, Kursiv-Knopf, Einfügen) löst nach kurzer
// Ruhe eine neue Prüfung aus. Beobachtet wird der aktuelle Body: baut der
// Editor ihn neu auf, bekommt der neue beim nächsten Durchgang einen eigenen
// Beobachter.
const ARTNAMEN_RUHE_MS = 400;
const artnamenBeobachtet = new WeakSet();

function artnamenBeobachten(body, neuPruefen) {
    if (!body || !neuPruefen || artnamenBeobachtet.has(body)) return;
    const Beobachter = (body.ownerDocument.defaultView && body.ownerDocument.defaultView.MutationObserver) || MutationObserver;
    let uhr = null;
    const beobachter = new Beobachter(() => {
        clearTimeout(uhr);
        uhr = setTimeout(neuPruefen, ARTNAMEN_RUHE_MS);
    });
    beobachter.observe(body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style'] });
    artnamenBeobachtet.add(body);
}

// --- Fundstellen im Editor einfärben ------------------------------------------
// Über die Highlight-Schnittstelle des Browsers (CSS Custom Highlight API,
// Firefox ab 140): sie färbt Textbereiche, ohne den Inhalt anzufassen. Der
// Editor speichert also nichts davon mit. Ältere Browser: keine Färbung, die
// Meldung in der Fehlerliste bleibt.
const ARTNAMEN_HIGHLIGHT = 'dora-artname';
const ARTNAMEN_HIGHLIGHT_CSS = '::highlight(' + ARTNAMEN_HIGHLIGHT + ') '
    + '{ background-color: #ffcdd2; color: #000; }';

function artnamenEinfaerben(body, befunde) {
    try {
        const doc = body && body.ownerDocument;
        const win = doc && doc.defaultView;
        if (!win || !win.CSS || !win.CSS.highlights) return false;
        const pos = befunde.pos || [];

        let st = doc.getElementById('dora-artname-style');
        if (!st) {
            st = doc.createElement('style');
            st.id = 'dora-artname-style';
            (doc.head || doc.documentElement).appendChild(st);
        }
        if (st.textContent !== ARTNAMEN_HIGHLIGHT_CSS) st.textContent = ARTNAMEN_HIGHLIGHT_CSS;

        const bereiche = [];
        befunde.forEach(b => {
            if (b.von === undefined) return;
            let a = b.von, e = b.bis - 1;
            while (a <= e && !pos[a]) a++;
            while (e >= a && !pos[e]) e--;
            if (a > e) return;
            const r = doc.createRange();
            r.setStart(pos[a][0], pos[a][1]);
            r.setEnd(pos[e][0], pos[e][1] + 1);
            bereiche.push(r);
        });

        if (!bereiche.length) { win.CSS.highlights.delete(ARTNAMEN_HIGHLIGHT); return true; }
        let h;
        try { h = new win.Highlight(...bereiche); } catch (e) { h = new Highlight(...bereiche); }
        win.CSS.highlights.set(ARTNAMEN_HIGHLIGHT, h);
        return true;
    } catch (e) {
        console.warn('DORA Helper: Artnamen konnten nicht eingefärbt werden', e);
        return false;
    }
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

    const titelQuelle = artnamenFeldQuelle(titelId);
    if (titelQuelle) {
        const befunde = artnamenInHtml(titelQuelle);
        if (typeof titelQuelle !== 'string') {
            artnamenEinfaerben(titelQuelle, befunde);
            artnamenBeobachten(titelQuelle, neuPruefen);
        }
        if (befunde.length) {
            errors.push('<b>Title</b>: Artname kursiv setzen: ' + zeigen(befunde));
            markieren(document.getElementById(titelId), true, 'Artname kursiv setzen: ' + befunde.map(b => b.fund).join(', '));
        }
    }

    const abstractEl = document.getElementById(abstractId);
    const abstractQuelle = artnamenFeldQuelle(abstractId);
    if (abstractEl && abstractQuelle !== null) {
        const befunde = artnamenInHtml(abstractQuelle);
        if (typeof abstractQuelle !== 'string') {
            artnamenEinfaerben(abstractQuelle, befunde);
            artnamenBeobachten(abstractQuelle, neuPruefen);
        }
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

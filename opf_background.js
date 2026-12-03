// opf_background.js
//
// Open Policy Finder (Jisc, vormals Sherpa Romeo): Was der Verlag für das
// akzeptierte Manuskript (AAM) erlaubt - Lizenz, Embargo, Ablageort,
// Bedingungen. Abgefragt wird je ISSN; das Ergebnis wird gekürzt im
// chrome.storage.local zwischengespeichert. Der API-Key steht in den
// Einstellungen (opfApiKey), wie die anderen Keys auch.
//
// Angezeigt wird das in der PDF-Verwaltung (opf_pdf.js).

const OPF_API = 'https://api.openpolicyfinder.jisc.ac.uk/retrieve';
const OPF_WEB = 'https://openpolicyfinder.jisc.ac.uk/id/publication/';
const OPF_CACHE_KEY = 'doraOpfCache';
const OPF_TTL = 14 * 24 * 60 * 60 * 1000;
const OPF_TTL_LEER = 24 * 60 * 60 * 1000; // ISSN nicht gefunden: bald erneut fragen
const OPF_CACHE_MAX = 300;

// Ablageorte, die für DORA zählen (institutionelles Repositorium oder weiter).
const OPF_REPO_ORTE = new Set([
    'institutional_repository', 'any_repository', 'any_website',
    'non_commercial_repository', 'non_commercial_institutional_repository', 'non_commercial_website'
]);

function opfIssnNorm(s) {
    const t = (s || '').toString().trim().toUpperCase().replace(/[^0-9X]/g, '');
    return /^\d{7}[\dX]$/.test(t) ? t.slice(0, 4) + '-' + t.slice(4) : null;
}

function opfName(liste) {
    const n = Array.isArray(liste) ? liste.find(x => x && x.name) : null;
    return n ? n.name : '';
}

// Gekürzte Fassung eines OPF-Eintrags: nur die AAM-Optionen.
function opfAuswerten(item) {
    if (!item) return null;
    const titel = Array.isArray(item.title) && item.title[0] ? item.title[0].title : '';
    const verlag = Array.isArray(item.publishers) && item.publishers[0] && item.publishers[0].publisher
        ? opfName(item.publishers[0].publisher.name) : '';
    const links = [];
    const optionen = [];
    let verboten = false;
    for (const p of item.publisher_policy || []) {
        if (p.open_access_prohibited === 'yes') { verboten = true; continue; }
        for (const u of p.urls || []) {
            if (u && /^https?:\/\//i.test(u.url || '') && !links.some(l => l.url === u.url)) {
                links.push({ url: u.url, text: u.description || u.url });
            }
        }
        for (const o of p.permitted_oa || []) {
            if (!(o.article_version || []).includes('accepted')) continue;
            const loc = o.location || {};
            const pre = o.prerequisites || {};
            const foerderer = (pre.prerequisite_funders || [])
                .map(f => opfName(f.funder_metadata && f.funder_metadata.name))
                .filter(Boolean);
            const voraussetzungen = []
                .concat(pre.prerequisites_phrases ? pre.prerequisites_phrases.map(x => x.phrase) : (pre.prerequisites || []))
                .concat((pre.prerequisite_subjects || []).map(s => 'Fach: ' + s))
                .filter(Boolean);
            const emb = o.embargo && Number(o.embargo.amount) > 0
                ? { anzahl: Number(o.embargo.amount), einheit: o.embargo.units || 'months' } : null;
            optionen.push({
                lizenzen: (o.license || []).map(l => l.license).filter(Boolean),
                embargo: emb,
                orte: loc.location || [],
                benannt: loc.named_repository || [],
                gebuehr: String(o.additional_oa_fee || '').toLowerCase() === 'yes',
                bedingungen: o.conditions || [],
                foerderer,
                voraussetzungen,
                notizen: o.public_notes || []
            });
        }
    }
    return { id: item.id, url: item.id ? OPF_WEB + item.id : '', titel, verlag, optionen, verboten, links: links.slice(0, 4) };
}

// Die Optionen, nach denen DORA sich richtet: AAM ohne Gebühr in einem
// Repositorium. "allgemein" = ohne Förderer-/Fach-Auflage.
function opfRepoOptionen(auswertung) {
    const repo = (auswertung && auswertung.optionen || [])
        .filter(o => !o.gebuehr && o.orte.some(x => OPF_REPO_ORTE.has(x)));
    const allgemein = repo.filter(o => !o.foerderer.length && !o.voraussetzungen.length);
    const mitAuflage = repo.filter(o => o.foerderer.length || o.voraussetzungen.length);
    return { allgemein, mitAuflage };
}

async function opfCacheLesen() {
    const r = await chrome.storage.local.get(OPF_CACHE_KEY);
    return r[OPF_CACHE_KEY] || {};
}

async function opfCacheSchreiben(cache) {
    const eintraege = Object.entries(cache).sort((a, b) => b[1].t - a[1].t).slice(0, OPF_CACHE_MAX);
    await chrome.storage.local.set({ [OPF_CACHE_KEY]: Object.fromEntries(eintraege) });
}

async function opfIssnAbfragen(issn, key) {
    const filter = JSON.stringify([['issn', 'equals', issn]]);
    const url = `${OPF_API}?item-type=publication&format=Json&filter=${encodeURIComponent(filter)}`;
    const res = await fetch(url, { headers: { 'x-api-key': key, 'Accept': 'application/json' } });
    if (res.status === 401 || res.status === 403) throw new Error('API-Key ungültig oder gesperrt (HTTP ' + res.status + ')');
    if (!res.ok) throw new Error('Open Policy Finder antwortet mit HTTP ' + res.status);
    const daten = await res.json();
    const items = Array.isArray(daten) ? daten : (daten.items || []);
    return items.length ? opfAuswerten(items[0]) : null;
}

// Crossref: ISSN (falls DORA keine hat) und das Erscheinungsdatum, ab dem
// das Embargo läuft (online vor print vor issued).
async function opfCrossref(doi) {
    try {
        const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}?mailto=dora@lib4ri.ch`);
        if (!res.ok) return {};
        const m = (await res.json()).message || {};
        const datum = feld => {
            const t = m[feld] && m[feld]['date-parts'] && m[feld]['date-parts'][0];
            return t && t[0] ? { teile: t, quelle: feld } : null;
        };
        const d = datum('published-online') || datum('published-print') || datum('issued');
        return { issns: m.ISSN || [], datum: d };
    } catch (e) {
        return {};
    }
}

async function opfFuerArtikel({ issns, doi, frisch }) {
    const { opfApiKey } = await chrome.storage.local.get('opfApiKey');
    let liste = (issns || []).map(opfIssnNorm).filter(Boolean);
    const cr = doi ? await opfCrossref(doi) : {};
    if (!liste.length && cr.issns) liste = cr.issns.map(opfIssnNorm).filter(Boolean);
    liste = [...new Set(liste)];
    const basis = { issns: liste, datum: cr.datum || null };
    if (!opfApiKey) return { ...basis, fehler: 'kein-key' };
    if (!liste.length) return { ...basis, fehler: 'keine-issn' };

    const cache = await opfCacheLesen();
    const jetzt = Date.now();
    for (const issn of liste) {
        const c = cache[issn];
        if (c && !frisch && jetzt - c.t < (c.d ? OPF_TTL : OPF_TTL_LEER)) {
            if (c.d) return { ...basis, issn, opf: c.d, ...opfRepoOptionen(c.d) };
            continue;
        }
        const d = await opfIssnAbfragen(issn, opfApiKey);
        cache[issn] = { t: jetzt, d };
        await opfCacheSchreiben(cache);
        if (d) return { ...basis, issn, opf: d, ...opfRepoOptionen(d) };
    }
    return { ...basis, fehler: 'nicht-gefunden' };
}

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action !== 'opfAkzeptiert') return; // andere Nachrichten: background.js
        opfFuerArtikel(request)
            .then(data => sendResponse({ success: true, data }))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true;
    });
}

if (typeof module !== 'undefined') {
    module.exports = { opfAuswerten, opfRepoOptionen, opfIssnNorm };
}

// opf_pdf.js
//
// PDF-Verwaltung (lib4ridora_pdf_management) und Upload-Schritt beim Ingest:
// Steht eine Datei auf "accepted version", erscheint darunter ein kurzer
// Hinweis aus Open Policy Finder: Online-Datum (Crossref), Embargo,
// Embargo bis und die Bedingungen des Verlags für das akzeptierte Manuskript.
// OPF wird erst abgefragt, wenn es eine solche Datei gibt.
// Abfrage und Cache: opf_background.js.

// --- Reine Hilfsfunktionen (auch für Tests) --------------------------------

// Embargo-Ende aus Erscheinungsdatum [J, M, T] und OPF-Embargo.
// genau=false, wenn nur das Jahr (oder Jahr+Monat) bekannt ist.
function opfEmbargoEnde(teile, embargo) {
    if (!teile || !teile[0] || !embargo) return null;
    const [j, m, t] = teile;
    const d = new Date(Date.UTC(j, (m || 1) - 1, t || 1));
    const n = embargo.anzahl;
    switch (embargo.einheit) {
        case 'years': d.setUTCFullYear(d.getUTCFullYear() + n); break;
        case 'weeks': d.setUTCDate(d.getUTCDate() + 7 * n); break;
        case 'days': d.setUTCDate(d.getUTCDate() + n); break;
        default: d.setUTCMonth(d.getUTCMonth() + n);
    }
    return { datum: d, genau: Boolean(m && t) };
}

// Embargo-Datum aus DORA gegen das OPF-Ende. Ist nur Jahr oder Monat der
// Veröffentlichung bekannt, gibt es ein Zeitfenster (frühestes bis spätestes Ende).
// -> { stufe: 'ok'|'gelb'|'rot'|'info', text, uebernehmen: Date|null } oder null
function opfEmbargoVergleich(gesetzt, teile, embargo) {
    if (!gesetzt) return null;
    if (!embargo) return { stufe: 'info', text: 'OPF verlangt kein Embargo' };
    if (!teile || !teile[0]) return { stufe: 'info', text: 'nicht prüfbar, Erscheinungsdatum fehlt' };
    const frueh = opfEmbargoEnde(teile, embargo);
    const tag = d => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    if (frueh.genau) {
        if (tag(gesetzt) < tag(frueh.datum)) return { stufe: 'rot', text: 'zu früh', uebernehmen: frueh.datum };
        if (tag(gesetzt) === tag(frueh.datum)) return { stufe: 'ok', text: 'passt' };
        return { stufe: 'info', text: 'später als OPF' };
    }
    const [j, m] = teile;
    const letzter = m ? [j, m, new Date(Date.UTC(j, m, 0)).getUTCDate()] : [j, 12, 31];
    const spaet = opfEmbargoEnde(letzter, embargo);
    if (tag(gesetzt) < tag(frueh.datum)) return { stufe: 'rot', text: 'zu früh' };
    if (tag(gesetzt) < tag(spaet.datum)) return { stufe: 'gelb', text: `evtl. zu früh, Ende liegt zwischen ${opfDatumText(frueh.datum)} und ${opfDatumText(spaet.datum)}` };
    return { stufe: tag(gesetzt) === tag(spaet.datum) ? 'ok' : 'info', text: tag(gesetzt) === tag(spaet.datum) ? 'passt' : 'später als OPF' };
}

function opfDatumText(d) {
    const z = n => String(n).padStart(2, '0');
    return `${z(d.getUTCDate())}.${z(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}

function opfTeileText(t) {
    if (!t || !t[0]) return '';
    if (t.length >= 3) return opfDatumText(new Date(Date.UTC(t[0], t[1] - 1, t[2])));
    return t.length === 2 ? `${String(t[1]).padStart(2, '0')}.${t[0]}` : String(t[0]);
}

function opfEmbargoText(e) {
    if (!e) return 'keins';
    const namen = { months: ['Monat', 'Monate'], years: ['Jahr', 'Jahre'], weeks: ['Woche', 'Wochen'], days: ['Tag', 'Tage'] };
    const n = namen[e.einheit] || [e.einheit, e.einheit];
    return `${e.anzahl} ${e.anzahl === 1 ? n[0] : n[1]}`;
}

function opfMonate(e) {
    if (!e) return 0;
    if (e.einheit === 'years') return e.anzahl * 12;
    if (e.einheit === 'weeks') return e.anzahl / 4.345;
    if (e.einheit === 'days') return e.anzahl / 30.44;
    return e.anzahl;
}

// Massgebliche AAM-Option: die allgemeine Repositoriums-Option mit dem
// kürzesten Embargo; gibt es nur Optionen mit Förderer-Auflage, die erste davon.
function opfMassgeblich(allgemein, mitAuflage) {
    const sortiert = (allgemein || []).slice().sort((a, b) => opfMonate(a.embargo) - opfMonate(b.embargo));
    if (sortiert.length) return { option: sortiert[0], nurMitAuflage: false };
    if ((mitAuflage || []).length) return { option: mitAuflage[0], nurMitAuflage: true };
    return null;
}

const OPF_LIZENZ_NAMEN = {
    cc_by: 'CC BY', cc_by_sa: 'CC BY-SA', cc_by_nd: 'CC BY-ND', cc_by_nc: 'CC BY-NC',
    cc_by_nc_sa: 'CC BY-NC-SA', cc_by_nc_nd: 'CC BY-NC-ND', cc0: 'CC0',
    cc_public_domain: 'Public Domain', bespoke_license: 'Verlagslizenz',
    all_rights_reserved: 'All rights reserved'
};

function opfLizenzName(code) { return OPF_LIZENZ_NAMEN[code] || code; }

// Lizenzwert der PDF-Verwaltung ("Conditions for Reuse"): Die Werte heissen
// "CC BY-NC-ND 4.0", "CC BY-NC-ND 4.0 IGO", "CC BY-NC-ND 4.0 UK", "CC0 1.0";
// ohne Version "CC BY-NC-ND" (im Formular beschriftet als "Creative Commons:
// Attribution-NonCommercial-NoDerivs"), leer = "Unspecified".
// -> { typ: 'cc_by_nc_nd', version: '4.0', variante: 'IGO'|'UK'|'' } oder null.
function opfDoraLizenz(text) {
    const t = (text || '').trim();
    if (!t || /^(_none|none|- ?none ?-|unspecified|- ?select|select)/i.test(t)) return null;
    let m = t.match(/^CC[ -]?(BY(?:-(?:NC|ND|SA))*|0)(?![A-Z-])\s*(\d+(?:\.\d+)?)?\s*(IGO|UK)?\s*$/i);
    if (m) {
        const typ = m[1].toUpperCase() === '0' ? 'cc0' : 'cc_' + m[1].toLowerCase().replace(/-/g, '_');
        return { typ, version: m[2] || '', variante: (m[3] || '').toUpperCase() };
    }
    m = t.match(/^Creative Commons:\s*(.+)$/i);
    if (m) {
        const teile = m[1].toLowerCase();
        if (/zero|cc0/.test(teile)) return { typ: 'cc0', version: '', variante: '' };
        const typ = 'cc_by' + (/noncommercial/.test(teile) ? '_nc' : '') + (/noderiv/.test(teile) ? '_nd' : '') + (/sharealike/.test(teile) ? '_sa' : '');
        return { typ, version: '', variante: '' };
    }
    if (/public domain/i.test(t)) return { typ: 'cc_public_domain', version: '', variante: '' };
    return { typ: 'andere', version: '', variante: '' };
}

// Lizenz einer AAM-Datei gegen OPF. Liefert nur bei Problemen etwas:
// { stufe: 'gelb'|'rot', art: 'version'|'fehlt'|'abweichend'|'auflage', opf, vorschlag, wer }
// vorschlag = OPF-Lizenzcode (nur CC), der ins Feld gesetzt werden kann.
function opfLizenzPruefen(doraLizenz, allgemein, mitAuflage) {
    if (!(allgemein || []).length) return null; // ohne allgemeine Regel: keine Aussage
    const erlaubt = [...new Set(allgemein.flatMap(o => o.lizenzen))];
    const ohneVorgabe = allgemein.some(o => !o.lizenzen.length);
    const cc = erlaubt.filter(l => l.startsWith('cc'));
    const namen = erlaubt.map(opfLizenzName).join(' oder ');
    if (!doraLizenz) {
        if (cc.length && !ohneVorgabe) return { stufe: 'rot', art: 'fehlt', opf: namen, vorschlag: cc[0] };
        return null;
    }
    if (erlaubt.includes(doraLizenz.typ)) {
        if (/^cc(0|_by)/.test(doraLizenz.typ) && !doraLizenz.version) {
            return { stufe: 'gelb', art: 'version', opf: namen, vorschlag: doraLizenz.typ };
        }
        return null;
    }
    if (ohneVorgabe || !erlaubt.length) return null; // OPF schreibt nichts vor
    const auflage = (mitAuflage || []).filter(o => o.lizenzen.includes(doraLizenz.typ));
    if (auflage.length) {
        const wer = [...new Set(auflage.flatMap(o => o.foerderer.concat(o.voraussetzungen)))];
        return { stufe: 'gelb', art: 'auflage', opf: namen, wer };
    }
    return { stufe: 'rot', art: 'abweichend', opf: namen, vorschlag: cc[0] };
}

if (typeof module !== 'undefined') {
    module.exports = { opfEmbargoVergleich, opfEmbargoEnde, opfDatumText, opfTeileText, opfEmbargoText, opfMassgeblich, opfDoraLizenz, opfLizenzPruefen };
}

// --- Anbindung an die DORA-Seite -------------------------------------------

if (typeof document !== 'undefined' && typeof chrome !== 'undefined' && chrome.runtime) {
    (function () {
        const VERSION_SEL = 'select[id*="-document-version"]';
        let stand = null; // null = noch nicht abgefragt

        function el(tag, css, text) {
            const e = document.createElement(tag);
            if (css) e.style.cssText = css;
            if (text != null) e.textContent = text;
            return e;
        }

        function auswahlText(sel) {
            if (!sel) return '';
            const opt = sel.options && sel.options[sel.selectedIndex];
            return (sel.value || (opt && opt.text) || '').toString();
        }

        // "Conditions for Reuse": Das Originalfeld <baseId>-use-permission hält
        // den vollständigen Wert ("CC BY-NC-ND 4.0"). DORA zeigt stattdessen ein
        // Typ-Menü (<baseId>-use-perm-manual, z. B. "CC BY-NC-ND") und ein
        // eigenes Versions-Menü. Gelesen wird wie beim Crossref-Abgleich für
        // Published Versions (content.js): erst das Originalfeld, dann das Typ-Menü.
        function lizenzFelder(baseId) {
            const sel = id => { const f = document.getElementById(id); return f && f.tagName === 'SELECT' ? f : null; };
            const original = sel(baseId + '-use-permission');
            const typ = sel(baseId + '-use-perm-manual');
            if (!original && !typ) return null;
            const quelle = original && original.value ? original : (typ || original);
            return { original, typ, quelle };
        }

        // Ziel setzen: im sichtbaren Typ- und Versions-Menü (damit DORAs eigene
        // Logik mitläuft) und im Originalfeld, das gespeichert wird.
        function lizenzSetzen(felder, ziel) {
            const l = opfDoraLizenz(ziel);
            const aendern = (sel, wert) => { sel.value = wert; sel.dispatchEvent(new Event('change', { bubbles: true })); };
            if (felder.typ && l) {
                const typOpt = Array.from(felder.typ.options).find(o => {
                    const x = opfDoraLizenz(o.value);
                    return x && x.typ === l.typ && !x.version && !x.variante;
                });
                if (typOpt) aendern(felder.typ, typOpt.value);
                // Versions-Menü: das andere Auswahlfeld neben dem Typ-Menü mit einer Option "<Version>"
                const bereich = felder.typ.closest('fieldset') || felder.typ.closest('.form-item').parentNode;
                const versionSel = Array.from(bereich.querySelectorAll('select')).find(x =>
                    x !== felder.typ && x !== felder.original && !/-(document-version|availability|embargo-date)/.test(x.id)
                    && Array.from(x.options).some(o => o.value.trim() === l.version || o.text.trim() === l.version));
                if (versionSel) {
                    const vOpt = Array.from(versionSel.options).find(o => o.value.trim() === l.version || o.text.trim() === l.version);
                    aendern(versionSel, vOpt.value);
                }
            }
            if (felder.original && felder.original.value !== ziel) aendern(felder.original, ziel);
        }

        // Passende Option im Lizenzfeld: bevorzugt Version 4.0, sonst die
        // höchste vorhandene Version dieser Lizenz.
        function lizenzOption(sel, typ) {
            const kandidaten = Array.from(sel.options).filter(o => {
                const l = opfDoraLizenz(o.value);
                return l && l.typ === typ && l.version && !l.variante;
            });
            if (!kandidaten.length) return null;
            const v = o => parseFloat(opfDoraLizenz(o.value).version) || 0;
            return kandidaten.find(o => v(o) === 4) || kandidaten.sort((a, b) => v(b) - v(a))[0];
        }

        function optionText(sel) {
            const o = sel && sel.options[sel.selectedIndex];
            return o ? o.text.trim() : '';
        }

        // Embargo-Datum der Datei: drei Auswahlfelder <baseId>-embargo-date-{month,day,year}.
        function embargoFelder(baseId) {
            const f = n => document.getElementById(`${baseId}-embargo-date-${n}`);
            const j = f('year'), mo = f('month'), t = f('day');
            return j && mo && t ? { j, mo, t } : null;
        }

        function embargoDatumLesen(felder) {
            if (!felder || !felder.j.value || !felder.mo.value || !felder.t.value) return null;
            return new Date(Date.UTC(+felder.j.value, +felder.mo.value - 1, +felder.t.value));
        }

        function embargoDatumSetzen(felder, d) {
            [[felder.j, d.getUTCFullYear()], [felder.mo, d.getUTCMonth() + 1], [felder.t, d.getUTCDate()]].forEach(([sel, wert]) => {
                sel.value = String(wert);
                sel.dispatchEvent(new Event('change', { bubbles: true }));
            });
        }

        function pidAusUrl() {
            const m = window.location.pathname.match(/islandora\/object\/([^/]+)/);
            return m ? decodeURIComponent(m[1]) : null;
        }

        // DOI, ISSN und Jahr aus dem MODS; beim Ingest nur die gemerkte DOI.
        async function artikelDaten() {
            const pid = pidAusUrl();
            let doi = sessionStorage.getItem('dora_helper_current_doi_' + (pid || 'ingest')) || '';
            const issns = [];
            let jahr = '';
            if (pid && /^(psi|empa|eawag|wsl):/i.test(pid)) {
                try {
                    const inst = window.location.pathname.split('/')[1] || 'psi';
                    const res = await fetch(`/${inst}/islandora/object/${encodeURIComponent(pid)}/datastream/MODS`);
                    if (res.ok) {
                        const x = new DOMParser().parseFromString(await res.text(), 'text/xml');
                        const d = x.querySelector('identifier[type="doi"]');
                        if (!doi && d) doi = d.textContent.trim();
                        x.querySelectorAll('relatedItem[type="host"] > identifier').forEach(e => {
                            if (/^e?-?issn$/i.test(e.getAttribute('type') || '')) issns.push(e.textContent.trim());
                        });
                        const di = x.querySelector('originInfo > dateIssued');
                        if (di) jahr = di.textContent.trim().slice(0, 4);
                    }
                } catch (e) { console.warn('DORA-Helper OPF: MODS nicht lesbar', e); }
            }
            return { doi, issns, jahr };
        }

        function laden(frisch) {
            stand = { laden: true };
            artikelDaten().then(a => {
                chrome.runtime.sendMessage({ action: 'opfAkzeptiert', issns: a.issns, doi: a.doi, frisch: Boolean(frisch) }, resp => {
                    if (chrome.runtime.lastError) stand = { fehler: 'intern', text: chrome.runtime.lastError.message };
                    else if (!resp || !resp.success) stand = { fehler: 'api', text: resp && resp.error };
                    else stand = resp.data;
                    if (stand && !stand.datum && /^\d{4}$/.test(a.jahr || '')) stand.datum = { teile: [Number(a.jahr)], quelle: 'DORA' };
                    pruefen();
                });
            });
        }

        function knopf(text, titel, beiKlick) {
            const k = el('button', 'margin-left:6px; font-size:11px; padding:1px 7px; border:1px solid #2b6cb0; background:#ebf8ff; color:#2b6cb0; border-radius:4px; cursor:pointer;', text);
            k.type = 'button';
            k.title = titel;
            k.addEventListener('click', beiKlick);
            return k;
        }

        function teil(beschriftung, wert, farbe) {
            const s = el('span', 'white-space:nowrap;');
            s.appendChild(el('span', 'color:#4a5568;', beschriftung + ' '));
            s.appendChild(el('b', farbe ? `color:${farbe};` : '', wert));
            return s;
        }

        // Inhalt des Hinweises; Schlüssel, damit nur bei Änderungen neu gezeichnet wird.
        function inhalt(baseId) {
            if (!stand || stand.laden) return { schluessel: 'laden', zeichnen: z => z.appendChild(el('span', 'color:#4a5568;', '⏳ Open Policy Finder …')) };
            if (stand.fehler) {
                const texte = {
                    'kein-key': 'kein API-Key (Einstellungen des DORA-Helpers)',
                    'keine-issn': 'keine ISSN gefunden',
                    'nicht-gefunden': `Zeitschrift nicht in OPF (ISSN ${(stand.issns || []).join(', ')})`,
                    api: 'nicht erreichbar: ' + (stand.text || 'Fehler'),
                    intern: stand.text || 'interner Fehler'
                };
                const t = texte[stand.fehler] || stand.fehler;
                return { schluessel: 'f' + t, zeichen: '⚠️', zeichnen: z => z.appendChild(el('span', 'color:#975a16;', t)) };
            }
            const m = opfMassgeblich(stand.allgemein, stand.mitAuflage);
            const datum = stand.datum;
            const datumText = datum ? opfTeileText(datum.teile) : '–';
            const datumLabel = !datum || datum.quelle === 'published-online' ? 'Online (Crossref):'
                : datum.quelle === 'DORA' ? 'Jahr (DORA, kein Crossref-Datum):'
                    : `Erschienen (Crossref ${datum.quelle === 'published-print' ? 'print' : 'issued'}, kein Online-Datum):`;

            if (!m) {
                const t = (stand.opf && stand.opf.optionen && stand.opf.optionen.length)
                    ? 'OPF erlaubt das AAM nicht gebührenfrei im Repositorium.'
                    : 'OPF führt keine AAM-Regel (oft reine OA-Zeitschrift).';
                return { schluessel: 'k' + t + datumText, zeichen: '⚠️', zeichnen: z => {
                    z.appendChild(teil(datumLabel, datumText));
                    z.appendChild(el('span', 'color:#975a16;', t));
                } };
            }
            const o = m.option;
            const ende = datum ? opfEmbargoEnde(datum.teile, o.embargo) : null;
            const verf = auswahlText(document.getElementById(baseId + '-availability')).toLowerCase();
            const warnen = Boolean(ende && new Date() < ende.datum && verf === 'public');
            // Verfügbarkeit "Embargo" (Wert "date"): gesetztes Datum gegen das OPF-Ende
            const felder = verf === 'date' ? embargoFelder(baseId) : null;
            const gesetzt = embargoDatumLesen(felder);
            const vergleich = opfEmbargoVergleich(gesetzt, datum && datum.teile, o.embargo);
            const bisText = !o.embargo ? '–' : ende ? (ende.genau ? '' : 'ca. ') + opfDatumText(ende.datum) : 'unbekannt';
            const lf = lizenzFelder(baseId);
            const ls = lf ? lf.quelle : null;
            const lizenz = ls ? opfLizenzPruefen(opfDoraLizenz(ls.value), stand.allgemein, stand.mitAuflage) : null;
            const zielOption = lizenz && lizenz.vorschlag ? lizenzOption(lf.original || ls, lizenz.vorschlag) : null;
            const gewaehlt = optionText(ls);
            const rot = warnen || (vergleich && vergleich.stufe === 'rot') || (lizenz && lizenz.stufe === 'rot');
            const zeichen = rot ? '⛔' : lizenz || (vergleich && vergleich.stufe === 'gelb') ? '⚠️' : '📘';
            const schluessel = JSON.stringify([datumText, datumLabel, o.embargo, bisText, o.bedingungen, m.nurMitAuflage, warnen,
                gesetzt && gesetzt.getTime(), vergleich, lizenz, gewaehlt, zielOption && zielOption.value]);
            return { schluessel, zeichen, zeichnen: z => {
                z.appendChild(teil(datumLabel, datumText));
                z.appendChild(teil('Embargo:', opfEmbargoText(o.embargo)));
                const bis = teil('Embargo bis:', bisText, warnen ? '#c53030' : '');
                if (warnen) bis.title = 'Die Datei ist öffentlich, das Embargo läuft aber noch.';
                z.appendChild(bis);
                if (vergleich) {
                    const farbe = { rot: '#c53030', gelb: '#975a16', ok: '#2f855a', info: '#4a5568' }[vergleich.stufe];
                    const e = el('span', 'white-space:nowrap;');
                    e.appendChild(el('span', 'color:#4a5568;', 'In DORA: '));
                    e.appendChild(el('b', `color:${farbe};`, `${opfDatumText(gesetzt)} (${vergleich.text})`));
                    if (vergleich.uebernehmen) {
                        e.appendChild(knopf('übernehmen', `Embargo-Datum auf ${opfDatumText(vergleich.uebernehmen)} setzen (gespeichert wird erst mit „Update properties“)`,
                            () => embargoDatumSetzen(felder, vergleich.uebernehmen)));
                    }
                    z.appendChild(e);
                }
                if (m.nurMitAuflage) {
                    const s = el('span', 'color:#975a16;', 'nur mit Förderer-Auflage');
                    s.title = o.foerderer.concat(o.voraussetzungen).join('\n');
                    z.appendChild(s);
                }
                if (lizenz) {
                    const farbe = lizenz.stufe === 'rot' ? '#c53030' : '#975a16';
                    const l = el('span', 'white-space:nowrap;');
                    l.appendChild(el('span', 'color:#4a5568;', 'Lizenz: '));
                    const texte = {
                        fehlt: `„${gewaehlt || 'Unspecified'}“, OPF verlangt ${lizenz.opf}`,
                        version: `„${gewaehlt}“ ohne Version`,
                        abweichend: `„${gewaehlt}“ ≠ OPF (${lizenz.opf})`,
                        auflage: `„${gewaehlt}“ nur mit Förderer-Auflage`
                    };
                    const t = el('b', `color:${farbe};`, texte[lizenz.art] + (zielOption ? ` → ${zielOption.text.trim()}` : ''));
                    if (lizenz.wer) t.title = lizenz.wer.join('\n');
                    l.appendChild(t);
                    if (zielOption) {
                        l.appendChild(knopf('wählen', `${zielOption.text.trim()} ins Lizenzfeld setzen (gespeichert wird erst mit „Update properties“)`, () => {
                            lizenzSetzen(lf, zielOption.value);
                        }));
                    }
                    z.appendChild(l);
                }
                if (o.bedingungen.length) {
                    const b = el('div', 'flex-basis:100%;');
                    b.appendChild(el('span', 'color:#4a5568;', 'Bedingungen: '));
                    b.appendChild(document.createTextNode(o.bedingungen.join('; ')));
                    z.appendChild(b);
                }
            } };
        }

        function pruefen() {
            const aamSelects = Array.from(document.querySelectorAll(VERSION_SEL))
                .filter(vs => /accepted/i.test(auswahlText(vs)));
            // Hinweise bei Dateien entfernen, die nicht (mehr) AAM sind
            document.querySelectorAll('.dora-opf-hinweis').forEach(h => {
                if (!aamSelects.some(vs => vs.id === h.dataset.for + '-document-version')) h.remove();
            });
            if (!aamSelects.length) return;
            if (stand === null) laden(false);

            aamSelects.forEach(vs => {
                const m = vs.id.match(/^(.*?)-document-version/);
                if (!m) return;
                const baseId = m[1];
                const lf = lizenzFelder(baseId);
                const anker = lf ? (lf.original || lf.typ) : vs;
                const hinterFeld = anker.closest('.form-item') || anker;
                const i = inhalt(baseId);
                let h = document.querySelector(`.dora-opf-hinweis[data-for="${baseId}"]`);
                if (!h) {
                    h = el('div', 'margin:6px 0; padding:5px 10px; border:1px solid #90cdf4; background:#f7fbff; border-radius:4px; font-size:12px; display:flex; flex-wrap:wrap; gap:4px 14px; align-items:baseline; width:fit-content; max-width:800px;');
                    h.className = 'dora-opf-hinweis';
                    h.dataset.for = baseId;
                }
                if (h.previousSibling !== hinterFeld) hinterFeld.parentNode.insertBefore(h, hinterFeld.nextSibling);
                if (h.dataset.schluessel === i.schluessel) return;
                h.dataset.schluessel = i.schluessel;
                h.style.borderColor = i.zeichen === '⛔' ? '#c53030' : i.zeichen === '⚠️' ? '#b7791f' : '#90cdf4';
                h.textContent = '';
                const kopf = el('a', 'font-weight:700; color:#2b6cb0; text-decoration:none;', `${i.zeichen || '📘'} OPF`);
                if (stand && stand.opf && /^https?:\/\//.test(stand.opf.url || '')) {
                    kopf.href = stand.opf.url; kopf.target = '_blank'; kopf.rel = 'noopener noreferrer';
                    kopf.title = `${stand.opf.titel || ''}: in Open Policy Finder öffnen`;
                }
                const kopfHalter = el('span', 'white-space:nowrap;');
                kopfHalter.appendChild(kopf);
                if (stand && !stand.laden) {
                    const neu = el('a', 'font-size:11px; color:#0073e6; margin-left:4px; text-decoration:none;', '↻');
                    neu.href = '#';
                    neu.title = 'Open Policy Finder neu abfragen';
                    neu.addEventListener('click', e => { e.preventDefault(); laden(true); pruefen(); });
                    kopfHalter.appendChild(neu);
                }
                h.appendChild(kopfHalter);
                i.zeichnen(h);
            });
        }

        // Drupal ersetzt Teile der Seite per AJAX: danach neu prüfen.
        let uhr = null;
        new MutationObserver(muts => {
            if (muts.every(m => m.target && m.target.closest && m.target.closest('.dora-opf-hinweis'))) return;
            clearTimeout(uhr);
            uhr = setTimeout(pruefen, 300);
        }).observe(document.documentElement, { childList: true, subtree: true });

        document.addEventListener('change', e => {
            if (e.target && e.target.id && /-(document-version|availability|use-perm|embargo-date)/.test(e.target.id)) {
                clearTimeout(uhr);
                uhr = setTimeout(pruefen, 150);
            }
        }, true);

        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pruefen);
        else pruefen();
    })();
}

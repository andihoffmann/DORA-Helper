// content_abruf.js - Dora Lib4ri Helper: DOM-Helfer, Ergebnisbox, DOI-Abruf, KI-Check und Haiku-Vorschlag
// Teil des Inhaltsskripts; Reihenfolge siehe manifest.json (content.js zuerst).

// --- DOM HELPER (Sicherer als innerHTML) ---
function createEl(tag, className, text = null) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
}

function createFloatingBox() {
    let box = document.getElementById('dora-result-box');
    if (!box) {
        box = createEl('div', '');
        box.id = 'dora-result-box';
        document.body.appendChild(box);
    }
    // Styles
    Object.assign(box.style, {
        position: 'fixed', top: '110px', right: '20px', width: '320px', zIndex: '10000',
        backgroundColor: '#ffffff', border: '1px solid #ccc', borderLeft: '5px solid #0073e6',
        borderRadius: '5px', padding: '10px', boxShadow: '0 5px 20px rgba(0,0,0,0.15)'
    });
    return box;
}

// --- ERGEBNISBOX: MINIMIEREN STATT SCHLIESSEN ---
// Wer die Box schliesst, muss sie ueber einen neuen Abruf zurueckholen.
// Eingeklappt bleibt sie als schmale Leiste stehen; der Zustand ueberlebt
// weitere Abfragen, damit die Box beim Durcharbeiten nicht staendig
// aufspringt.
let ergebnisBoxMinimiert = false;

function erzeugeBoxSteuerung(box, beimSchliessen, kurzText) {
    const leiste = createEl('div', '');
    leiste.dataset.doraSteuerung = 'ja';
    // Eigener heller Grund und Innenabstand: die Symbole bleiben lesbar,
    // auch wenn ein langer Titel bis dicht heranreicht.
    leiste.style.cssText = 'position: absolute; top: 2px; right: 4px; display: flex; gap: 10px; '
        + 'align-items: center; padding: 2px 6px; border-radius: 4px; '
        + 'background: rgba(255,255,255,.92); z-index: 2;';

    const minBtn = createEl('div', 'dora-min-btn', '–');
    minBtn.id = 'dora-box-minimize';
    minBtn.title = 'Box einklappen (bleibt als Leiste erreichbar)';
    minBtn.style.cssText = 'cursor: pointer; font-size: 1.2em; line-height: 1; color: #666; user-select: none;';
    minBtn.addEventListener('click', () => {
        if (box.dataset.doraMinimiert === 'ja') stelleBoxWiederHer(box);
        else minimiereBox(box, kurzText);
    });

    const closeBtn = createEl('div', 'dora-close-btn', '×');
    closeBtn.id = 'dora-box-close';
    closeBtn.title = 'Box schließen';
    closeBtn.style.cssText = 'cursor: pointer; font-size: 1.2em; line-height: 1; color: #666; user-select: none;';
    closeBtn.addEventListener('click', () => {
        ergebnisBoxMinimiert = false;
        if (typeof beimSchliessen === 'function') beimSchliessen();
        box.remove();
    });

    leiste.appendChild(minBtn);
    leiste.appendChild(closeBtn);
    return leiste;
}

// Mehrfach aufrufbar: bereits verborgene Kinder werden uebersprungen. Das
// ist wichtig, weil die Box nach jedem Abruf neu aufgebaut wird.
function minimiereBox(box, kurzText) {
    if (!box) return;
    box.dataset.doraMinimiert = 'ja';
    ergebnisBoxMinimiert = true;

    Array.from(box.children).forEach(kind => {
        if (!kind.dataset || kind.dataset.doraSteuerung === 'ja') return;
        if (kind.id === 'dora-box-min-label') return;
        if (kind.style.display === 'none') return; // war schon verborgen
        kind.dataset.doraEingeklappt = 'ja';
        kind.style.display = 'none';
    });

    let anzeige = box.querySelector('#dora-box-min-label');
    if (!anzeige) {
        anzeige = createEl('div', '');
        anzeige.id = 'dora-box-min-label';
        anzeige.style.cssText = 'display:flex; align-items:center; gap:6px; cursor:pointer; font-family:sans-serif; font-size:12px; font-weight:600; color:#0073e6; padding-right:52px; white-space:nowrap;';
        anzeige.title = 'Klicken, um die Box wieder zu öffnen';
        anzeige.addEventListener('click', () => stelleBoxWiederHer(box));
        box.appendChild(anzeige);
    }
    anzeige.replaceChildren();
    const logo = createEl('img');
    logo.src = chrome.runtime.getURL('icons/logo-48.png');
    logo.style.cssText = 'width:18px; height:18px;';
    anzeige.appendChild(logo);
    anzeige.appendChild(document.createTextNode(kurzText || 'DORA Helper – Ergebnis'));
    anzeige.style.display = 'flex';

    box.style.width = 'auto';
    box.style.padding = '6px 10px';
    const minBtn = box.querySelector('#dora-box-minimize');
    if (minBtn) {
        minBtn.textContent = '▢';
        minBtn.title = 'Box wieder aufklappen';
    }
}

function stelleBoxWiederHer(box) {
    if (!box) return;
    box.dataset.doraMinimiert = 'nein';
    ergebnisBoxMinimiert = false;

    const anzeige = box.querySelector('#dora-box-min-label');
    if (anzeige) anzeige.style.display = 'none';

    Array.from(box.children).forEach(kind => {
        if (kind.dataset && kind.dataset.doraEingeklappt === 'ja') {
            kind.style.display = '';
            delete kind.dataset.doraEingeklappt;
        }
    });

    box.style.width = '320px';
    box.style.padding = '10px';
    const minBtn = box.querySelector('#dora-box-minimize');
    if (minBtn) {
        minBtn.textContent = '–';
        minBtn.title = 'Box einklappen (bleibt als Leiste erreichbar)';
    }
}

// --- FETCHING ---
function performFetch(doi) {
    // Kommt keine Antwort (Erweiterung neu geladen, Hintergrund haengt),
    // soll die Box das sagen statt endlos "wird abgerufen" zu zeigen.
    let beantwortet = false;
    const wachhund = setTimeout(() => {
        if (beantwortet) return;
        renderErrorBox('Keine Antwort nach 45 s. Bitte die Seite neu laden (F5); '
            + 'nach einem Update der Erweiterung ist das nötig.');
    }, 45000);
    try {
        chrome.runtime.sendMessage({ action: "fetchData", doi: doi }, (response) => {
            beantwortet = true;
            clearTimeout(wachhund);
            if (chrome.runtime.lastError) {
                renderErrorBox('Erweiterung nicht erreichbar – Seite neu laden (F5).');
                return;
            }
            try {
                if (response && response.success) {
                    kiDoiDaten.set(doi.toLowerCase(), response.data);
                    renderResultBox(response.data);
                }
                else renderErrorBox(response ? response.error : "Verbindungsfehler");
            } catch (e) {
                console.error('DORA Helper: Ergebnisbox konnte nicht aufgebaut werden', e);
                renderErrorBox('Ergebnisbox fehlgeschlagen: ' + e.message);
            }
        });
    } catch (e) {
        beantwortet = true;
        clearTimeout(wachhund);
        renderErrorBox('Erweiterung nicht erreichbar – Seite neu laden (F5).');
    }
}

// ---------------------------------------------------------------------------
// KI-Check (nur per Knopf). Das Formular wird als nummerierte Liste
// Feld/Wert erfasst, dazu kommen die Handbuchregeln der befuellten Felder und
// eine Belegquelle (Crossref, ggf. das schon ausgewertete PDF). Haiku meldet
// Abweichungen mit Verweis auf die Nummer; die Seite markiert das Feld und
// listet die Befunde in einem Panel. Es wird nichts ins Formular geschrieben.
// ---------------------------------------------------------------------------
const kiDoiDaten = new Map();        // doi (klein) -> Antwort von fetchData
const kiPdfErgebnisse = new Map();   // doi (klein) -> von Haiku gelesene PDF-Angaben
let kiElemente = {};                 // "f12" -> Formularelement des letzten Laufs

// Handbuch-Seiten, die Bedienung statt Pruefregeln beschreiben
const KI_THEMEN_AUSSCHLUSS = /neu erfassen|autorenobjekte/i;
const KI_REGELN_MAX_ZEICHEN = 20000;   // je Feld, begrenzt Prompt und Kosten
const KI_WERT_MAX_ZEICHEN = 3000;
const KI_HILFSBEREICHE = '#dora-keyword-manager, #dora-funding-panel, .dora-bulk-inline, '
    + '.dora-handbuch-kasten, .dora-action-container, #dora-haiku-popup, #dora-ki-panel';

function kiSaubererText(text) {
    return (text || '').replace(/📖/g, '').replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ').trim();
}

function kiFeldBeschriftung(el, form) {
    let label = el.id ? form.querySelector('label[for="' + el.id.replace(/"/g, '\\"') + '"]') : null;
    let text = label ? kiSaubererText(label.innerText || label.textContent) : '';
    if (!text) text = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.name || el.id || 'Feld';
    // Fieldset-Ueberschrift als Kontext (z.B. "Host" vor "Volume")
    const set = el.closest('fieldset');
    const legende = set ? set.querySelector(':scope > legend') : null;
    const kontext = legende ? kiSaubererText(legende.innerText || legende.textContent).slice(0, 60) : '';
    return { label: kontext && kontext !== text ? kontext + ' / ' + text : text, nurLabel: text };
}

function kiAutorenPanes(form) {
    const gesehen = new Set();
    return Array.from(form.querySelectorAll('.islandora-form-fieldpanel-pane, table tbody tr')).filter(pane => {
        // Betreuer und Herausgeber haben teils denselben Lookup, sind aber keine Autoren
        if (pane.closest('.form-item-supervisor, .form-item-host-editor')) return false;
        const name = pane.querySelector('input[type="text"][name$="[valName]"]');
        if (!name || gesehen.has(name)) return false;
        gesehen.add(name);
        return true;
    });
}

// Formular -> {formular:[{ref,label,wert}], felder:Set(Handbuchfelder)}
function kiFormularErfassen(form, daten) {
    const formular = [];
    const felder = new Set();
    kiElemente = {};
    let nr = 0;
    const neu = (el, label, wert, feld) => {
        const text = (wert || '').toString().replace(/\s+/g, ' ').trim();
        if (!text) return;
        const ref = 'f' + (++nr);
        kiElemente[ref] = el;
        formular.push({ ref: ref, label: label, wert: text.slice(0, KI_WERT_MAX_ZEICHEN) });
        if (feld) felder.add(feld);
    };

    const autorenPanes = kiAutorenPanes(form);
    const inAutorenPane = (el) => autorenPanes.some(p => p.contains(el));

    form.querySelectorAll('input, select, textarea').forEach(el => {
        const typ = (el.type || '').toLowerCase();
        if (['hidden', 'submit', 'button', 'file', 'image', 'password'].indexOf(typ) !== -1) return;
        if (el.closest(KI_HILFSBEREICHE) || inAutorenPane(el)) return;
        if ((typ === 'checkbox' || typ === 'radio') && !el.checked) return;

        const { label, nurLabel } = kiFeldBeschriftung(el, form);
        let wert;
        if (el.id === ABSTRACT_FELD_ID) wert = leseAbstractImFormular();
        else if (el.tagName === 'SELECT') {
            const opt = el.options[el.selectedIndex];
            wert = (opt && el.value && el.value !== '_none') ? opt.textContent : '';
        } else if (typ === 'checkbox' || typ === 'radio') wert = 'ja';
        else wert = el.value;

        neu(el.id === ABSTRACT_FELD_ID ? (document.getElementById('cke_' + el.id) || el) : el,
            label, wert, handbuchFeldZuBeschriftung(nurLabel, daten));
    });

    autorenPanes.forEach((pane, i) => {
        const wert = (sel) => { const e = pane.querySelector(sel); return e ? e.value.trim() : ''; };
        const familie = wert('input[name$="[family]"]'), vorname = wert('input[name$="[given]"]');
        const name = wert('input[type="text"][name$="[valName]"]') || [familie, vorname].filter(Boolean).join(', ');
        const teile = [name];
        [['Group', '[affiliation]'], ['Section', '[section_name]'], ['Laboratory', '[department_name]'], ['Division', '[division_name]']]
            .forEach(([titel, suffix]) => {
                const v = wert('input[type="text"][name$="' + suffix + '"]');
                if (v) teile.push(titel + ': ' + v);
            });
        neu(pane.querySelector('input[type="text"][name$="[valName]"]'), 'Autor ' + (i + 1), teile.join(' | '), 'Authors');
    });

    return { formular: formular, felder: felder };
}

// Handbuchregeln der betroffenen Felder als Text; gleiche Wiki-Seiten nur einmal
function kiRegelnSammeln(felder, daten) {
    const gesehen = new Set();
    const regeln = [];
    felder.forEach(feld => {
        const eintraege = (daten.felder && daten.felder[feld]) || [];
        const teile = [];
        eintraege.forEach(e => {
            if (KI_THEMEN_AUSSCHLUSS.test(e.thema || '') || gesehen.has(e.seitenId)) return;
            gesehen.add(e.seitenId);
            teile.push('[Seite: ' + e.thema + ']\n- ' + (e.regeln || []).join('\n- '));
        });
        const text = teile.join('\n').slice(0, KI_REGELN_MAX_ZEICHEN);
        if (text) regeln.push({ feld: feld, text: text });
    });
    return regeln;
}

// Crossref auf das reduzieren, was als Vorlage taugt
function kiReferenzAusCrossref(cr) {
    if (!cr) return null;
    const erster = (v) => Array.isArray(v) ? v[0] : v;
    const datum = cr.issued && cr.issued['date-parts'] && cr.issued['date-parts'][0];
    return {
        titel: erster(cr.title) || null,
        zeitschrift_oder_buch: erster(cr['container-title']) || null,
        band: cr.volume || null, heft: cr.issue || null, seiten: cr.page || null,
        jahr_monat_tag: datum ? datum.filter(Boolean).join('-') : null,
        verlag: cr.publisher || null, issn: cr.ISSN || null, typ: cr.type || null,
        sprache: cr.language || null, doi: cr.DOI || null,
        autoren: (cr.author || []).slice(0, 60).map(a => ({
            nachname: a.family || a.name || '', vorname: a.given || '',
            affiliation: (a.affiliation || []).map(x => x.name).filter(Boolean).join('; ') || undefined
        }))
    };
}

function kiMarkierungenEntfernen() {
    document.querySelectorAll('.dora-ki-fehler, .dora-ki-hinweis').forEach(el => {
        el.classList.remove('dora-ki-fehler', 'dora-ki-hinweis');
    });
}

function kiPanelOeffnen() {
    let panel = document.getElementById('dora-ki-panel');
    if (panel) panel.remove();
    panel = createEl('div');
    panel.id = 'dora-ki-panel';
    panel.style.cssText = 'position:fixed; top:70px; right:20px; z-index:9998; width:370px; max-height:72vh; '
        + 'display:flex; flex-direction:column; background:#fff; border:1px solid #cbd5e0; '
        + 'border-left:5px solid #6b46c1; border-radius:5px; box-shadow:0 4px 16px rgba(0,0,0,.2); '
        + 'font:13px sans-serif; color:#333;';

    const kopf = createEl('div');
    kopf.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:8px 12px; border-bottom:1px solid #e2e8f0;';
    const titel = createEl('b', '', '🤖 KI-Check');
    kopf.appendChild(titel);
    const zu = createEl('span', '', '✕');
    zu.title = 'Schließen und Markierungen entfernen';
    zu.style.cssText = 'cursor:pointer; padding:0 4px; color:#718096;';
    zu.onclick = () => { panel.remove(); kiMarkierungenEntfernen(); };
    kopf.appendChild(zu);
    panel.appendChild(kopf);

    const koerper = createEl('div');
    koerper.style.cssText = 'padding:8px 12px; overflow:auto;';
    panel.appendChild(koerper);
    document.body.appendChild(panel);
    return { panel: panel, koerper: koerper, titel: titel };
}

function kiZeigeBefunde(ergebnis, quellen) {
    const { koerper, titel } = kiPanelOeffnen();
    kiMarkierungenEntfernen();
    const befunde = ergebnis.findings || [];
    titel.textContent = befunde.length ? `🤖 KI-Check: ${befunde.length} Befund${befunde.length > 1 ? 'e' : ''}` : '🤖 KI-Check';

    if (!befunde.length) {
        const ok = createEl('div', '', '✅ Keine Abweichungen von Handbuch und Belegquelle gefunden.');
        ok.style.cssText = 'padding:6px 0;';
        koerper.appendChild(ok);
    }

    befunde.forEach(b => {
        const el = b.ref ? kiElemente[b.ref] : null;
        const istFehler = b.severity === 'fehler';
        if (el) el.classList.add(istFehler ? 'dora-ki-fehler' : 'dora-ki-hinweis');

        const zeile = createEl('div');
        zeile.style.cssText = 'padding:7px 0; border-bottom:1px solid #edf2f7;' + (el ? ' cursor:pointer;' : '');

        const feldName = b.ref ? (kiFeldNamen[b.ref] || '') : '';
        const kopfzeile = createEl('div');
        kopfzeile.style.cssText = 'font-weight:600;';
        kopfzeile.appendChild(document.createTextNode((istFehler ? '❌ ' : '⚠️ ') + (feldName || 'Datensatz')));
        zeile.appendChild(kopfzeile);

        zeile.appendChild(createEl('div', '', b.problem || ''));

        if (b.suggestion) {
            const v = createEl('div', '', 'Vorschlag: ' + b.suggestion);
            v.style.cssText = 'margin-top:3px; padding:3px 6px; background:#f0fff4; border-radius:3px; white-space:pre-wrap;';
            zeile.appendChild(v);
        }
        if (b.rule) {
            const r = createEl('div', '', '📖 ' + b.rule);
            r.style.cssText = 'margin-top:3px; font-size:11px; color:#718096;';
            zeile.appendChild(r);
        }
        if (el) {
            zeile.title = 'Klicken, um zum Feld zu springen';
            zeile.onclick = () => {
                macheFeldSichtbar(el.closest('.form-item') || el);
                try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { el.scrollIntoView(true); }
            };
        }
        koerper.appendChild(zeile);
    });

    const fuss = createEl('div', '', 'Modell ' + (ergebnis.model || 'Haiku') + ' · Beleg: ' + quellen
        + ' · Vorschläge der KI bitte prüfen.');
    fuss.style.cssText = 'margin-top:8px; font-size:11px; color:#a0aec0;';
    koerper.appendChild(fuss);
}

function kiZeigeFehler(text) {
    const { koerper } = kiPanelOeffnen();
    const f = createEl('div', '', '❌ ' + text);
    f.style.cssText = 'color:#c53030; white-space:pre-wrap;';
    koerper.appendChild(f);
}

let kiFeldNamen = {};   // "f12" -> Beschriftung, fuer die Anzeige der Befunde

function erzeugeKiCheckKnopf(doiInput) {
    const knopf = createEl('button', 'dora-helper-button', '🤖 KI-Check');
    knopf.type = 'button';
    knopf.title = 'Prüft den Datensatz mit Claude Haiku gegen die Handbuchregeln und die Vorlage (kostet API-Guthaben)';

    knopf.addEventListener('click', () => {
        const doi = doiInput.value.trim();
        const form = doiInput.closest('form') || document.querySelector('form');
        if (!form) { kiZeigeFehler('Kein Formular gefunden.'); return; }

        const alterText = knopf.textContent;
        knopf.disabled = true;
        knopf.textContent = '⏳ prüft …';
        const fertig = () => { knopf.disabled = false; knopf.textContent = alterText; };

        ladeHandbuch((daten) => {
            const erfasst = kiFormularErfassen(form, daten);
            kiFeldNamen = {};
            erfasst.formular.forEach(f => { kiFeldNamen[f.ref] = f.label; });

            const senden = (crossref) => {
                const referenz = {};
                const quellen = [];
                const kr = kiReferenzAusCrossref(crossref);
                if (kr) { referenz.crossref = kr; quellen.push('Crossref'); }
                const pdf = doi && kiPdfErgebnisse.get(doi.toLowerCase());
                if (pdf) {
                    referenz.pdf = {
                        titel: pdf.title, abstract: pdf.abstract, keywords: pdf.keywords, seitenzahl: pdf.page_count,
                        autoren: (pdf.authors || []).map(a => ({ nachname: a.family, vorname: a.given, institut: a.institute, affiliationen: a.affiliations, corresponding: a.corresponding || undefined }))
                    };
                    quellen.push('PDF');
                }
                const regeln = kiRegelnSammeln(erfasst.felder, daten);
                if (!regeln.length) {
                    fertig();
                    kiZeigeFehler('Das Handbuch (handbuch.json) ließ sich nicht laden oder enthält keine Regeln zu den befüllten Feldern.');
                    return;
                }
                if (!quellen.length) referenz.hinweis = 'Keine Belegquelle verfügbar - nur interne Konsistenz und Regelform prüfen.';

                chrome.runtime.sendMessage({
                    action: 'kiCheckDatensatz',
                    formular: erfasst.formular,
                    institut: aktuellesInstitut(doi),
                    regeln: regeln,
                    referenz: referenz
                }, (antwort) => {
                    fertig();
                    if (chrome.runtime.lastError || !antwort || !antwort.success) {
                        kiZeigeFehler('KI-Check fehlgeschlagen: '
                            + ((antwort && antwort.error) || (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'keine Antwort'));
                        return;
                    }
                    kiZeigeBefunde(antwort.data, quellen.length ? quellen.join(' + ') : 'keiner');
                });
            };

            const bekannt = doi ? kiDoiDaten.get(doi.toLowerCase()) : null;
            if (bekannt || !doi) { senden(bekannt && bekannt.crossref); return; }
            chrome.runtime.sendMessage({ action: 'fetchData', doi: doi }, (r) => {
                if (r && r.success) kiDoiDaten.set(doi.toLowerCase(), r.data);
                senden(r && r.success ? r.data.crossref : null);
            });
        });
    });

    return knopf;
}

function injectDOIButton(doiInput) {
    const container = createEl('div', 'dora-action-container');
    container.style.display = 'flex';
    container.style.alignItems = 'center';
    container.style.gap = '10px';
    container.id = 'dora-helper-btn'; // Keep ID for check

    const btn = createEl('button', 'dora-helper-button', '↻ Neu prüfen');
    btn.type = 'button';
    btn.addEventListener('click', () => {
        const currentDoi = doiInput.value.trim();
        if (!currentDoi) { renderErrorBox("Keine DOI im Feld gefunden."); return; }
        lastAutoFetchedDoi = currentDoi;
        showLoadingBox();
        performFetch(currentDoi);
    });

    container.appendChild(btn);
    container.appendChild(erzeugeKiCheckKnopf(doiInput));

    doiInput.parentNode.appendChild(container);
}

// Fehler der PDF-Auswertung: eigene Meldung unten rechts. renderErrorBox
// wuerde die Ergebnisbox leeren und die DOI-Ergebnisse darin verdraengen.
function zeigePdfFehler(text) {
    const el = zeigeHaikuHinweis('');
    el.replaceChildren();
    el.style.background = '#fff5f5';
    el.style.borderColor = '#e53e3e';
    el.style.whiteSpace = 'pre-wrap';
    el.style.paddingRight = '28px';
    el.style.maxHeight = '50vh';
    el.style.overflow = 'auto';
    el.appendChild(document.createTextNode('❌ ' + text));
    const zu = createEl('span', '', '✕');
    zu.title = 'Schließen';
    zu.style.cssText = 'position:absolute; top:4px; right:8px; cursor:pointer; color:#718096;';
    zu.onclick = () => el.remove();
    el.appendChild(zu);
    clearTimeout(el._doraTimer);
    el._doraTimer = setTimeout(() => el.remove(), 15000);
    return el;
}

async function handlePdfFile(file) {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        zeigePdfFehler("Bitte eine PDF-Datei auswählen.");
        return;
    }

    // Show loading state in the dropzone
    const dropZone = document.querySelector('.dora-pdf-drop');
    if (dropZone) {
        dropZone.textContent = '⏳ Analysiere...';
        dropZone.style.backgroundColor = '#fff3cd';
    }

    try {
        const dataUrl = await new Promise((resolve, reject) => {
            const leser = new FileReader();
            leser.onload = () => resolve(leser.result);
            leser.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
            leser.readAsDataURL(file);
        });

        const antwort = await new Promise(resolve =>
            chrome.runtime.sendMessage({ action: 'analyzePdf', fileData: dataUrl, institut: aktuellesInstitut('') }, resolve));
        if (!antwort || !antwort.success) {
            throw new Error((antwort && antwort.error) || 'Keine Antwort vom Hintergrundskript');
        }

        if (dropZone) {
            dropZone.textContent = '📄 PDF hier ablegen'; // Reset
            dropZone.style.backgroundColor = '#f9f9f9';
        }
        confirmAndFillPdfData(antwort.data, 'file');
    } catch (error) {
        if (dropZone) {
            dropZone.textContent = '📄 PDF hier ablegen';
            dropZone.style.backgroundColor = '#f9f9f9';
        }
        zeigePdfFehler("PDF Analyse fehlgeschlagen: " + error.message);
        console.error("PDF Analyse fehlgeschlagen:", error);
    }
}

async function handlePdfUrl(url, triggerBtn = null, localPath = null) {
    // Fallback: Try to find the standard "PDF von URL" button if no button passed
    if (!triggerBtn) {
        const buttons = document.querySelectorAll('button');
        for (const btn of buttons) {
            if (((btn.innerText || btn.textContent || '')).includes('PDF von URL')) {
                triggerBtn = btn;
                break;
            }
        }
    }

    let originalText = '';
    if (triggerBtn) {
        originalText = triggerBtn.textContent;
        triggerBtn.textContent = '⏳ Lade...';
        triggerBtn.disabled = true;
    }

    try {
        // Strategy: Use new tab-based method for all URLs (including blob:)
        if (url && !localPath) {
            dhLog('Requesting background script to fetch PDF via tab:', url);

            chrome.runtime.sendMessage({
                action: "analyzePdfViaTab",
                pdfUrl: url,
                institut: aktuellesInstitut('')
            }, (response) => {
                if (triggerBtn) triggerBtn.disabled = false;
                if (response && response.success) {
                    if (triggerBtn) triggerBtn.textContent = originalText;
                    confirmAndFillPdfData(response.data, url.startsWith('blob:') ? 'monitor' : 'url');
                } else {
                    if (triggerBtn) {
                        triggerBtn.textContent = '❌ Fehler';
                        triggerBtn.title = response ? response.error : "Unbekannter Fehler";
                        setTimeout(() => {
                            triggerBtn.textContent = originalText;
                            triggerBtn.title = '';
                        }, 3000);
                    }
                    zeigePdfFehler("PDF Analyse fehlgeschlagen: " + (response ? response.error : "Unbekannter Fehler"));
                }
            });
            return;
        }

        // FALLBACK: Use old method only for localPath (downloaded files)
        chrome.runtime.sendMessage({ action: "analyzePdfUrl", pdfUrl: url, localPath: localPath, institut: aktuellesInstitut('') }, (response) => {
            if (triggerBtn) triggerBtn.disabled = false;
            if (response && response.success) {
                if (triggerBtn) triggerBtn.textContent = originalText;
                confirmAndFillPdfData(response.data, 'monitor');
            } else {
                if (triggerBtn) {
                    triggerBtn.textContent = '❌ Fehler';
                    triggerBtn.title = response ? response.error : "Unbekannter Fehler";
                    setTimeout(() => {
                        triggerBtn.textContent = originalText;
                        triggerBtn.title = '';
                    }, 3000);
                }
                zeigePdfFehler("PDF URL Analyse fehlgeschlagen: " + (response ? response.error : "Unbekannter Fehler"));
            }
        });
    } catch (error) {
        if (triggerBtn) {
            triggerBtn.disabled = false;
            triggerBtn.textContent = '❌ Fehler';
            setTimeout(() => {
                triggerBtn.textContent = originalText;
            }, 3000);
        }
        zeigePdfFehler("PDF Analyse fehlgeschlagen: " + error.message);
    }
}

function confirmAndFillPdfData(data, sourceType = 'url') {
    const hasChanges = !!(data.page_count || data.abstract || (data.keywords && data.keywords.length));
    if (!hasChanges) {
        let errorMsg = "Analyse lieferte keine Daten.\n\n";

        if (sourceType === 'file') {
            errorMsg += "Ursache: Das PDF enthält keinen extrahierbaren Text (z.B. reiner Bild-Scan) oder ist leer.";
        } else if (sourceType === 'monitor') {
            errorMsg += "Ursache: Der Zugriff auf die heruntergeladene Datei ist fehlgeschlagen.\n";
            errorMsg += "Mögliche Gründe:\n";
            errorMsg += "1. 'Zugriff auf Datei-URLs zulassen' ist in den Erweiterungs-Einstellungen deaktiviert (Chrome).\n";
            errorMsg += "2. Der Fallback-Download wurde durch Login/Redirect blockiert.";
        } else {
            errorMsg += "Ursache: Wahrscheinlich konnte das PDF nicht direkt abgerufen werden (Login/Redirect).";
        }
        errorMsg += "\n\nLösung: Bitte PDF manuell herunterladen und per Drag & Drop analysieren.";
        zeigePdfFehler(errorMsg);
        return;
    }

    zeigeHaikuVorschlag(data, sourceType);
}

// ---------------------------------------------------------------------------
// Haiku-Vorschlag: Popup mit den aus dem PDF gelesenen Angaben. Jede Angabe
// laesst sich einzeln abwaehlen; uebernommen wird nur, was angehakt ist.
// Funding und Strahllinien stehen nur zur Ansicht da - Foerderung hat ihre
// eigene Pruefung (Panel "Funding"), und fuer Strahllinien gibt es kein Feld.
// ---------------------------------------------------------------------------
function zeigeHaikuVorschlag(data, sourceType) {
    const alt = document.getElementById('dora-haiku-popup');
    if (alt) alt.remove();

    const overlay = createEl('div');
    overlay.id = 'dora-haiku-popup';
    overlay.style.cssText = 'position:fixed; inset:0; z-index:2147483000; background:rgba(0,0,0,.35); '
        + 'display:flex; align-items:center; justify-content:center; font-family:sans-serif;';

    const dialog = createEl('div');
    dialog.style.cssText = 'background:#fff; border-radius:6px; box-shadow:0 8px 30px rgba(0,0,0,.3); '
        + 'width:min(680px, 94vw); max-height:88vh; display:flex; flex-direction:column; color:#222;';

    const kopf = createEl('div');
    kopf.style.cssText = 'padding:12px 16px; border-bottom:1px solid #e2e8f0; display:flex; align-items:baseline; gap:10px;';
    kopf.appendChild(createEl('b', '', '📄 Metadaten aus dem PDF'));
    const modell = createEl('span', '', 'Vorschlag von ' + (data.model || 'Haiku') + ' – bitte prüfen');
    modell.style.cssText = 'font-size:12px; color:#718096;';
    kopf.appendChild(modell);
    dialog.appendChild(kopf);

    const koerper = createEl('div');
    koerper.style.cssText = 'padding:10px 16px; overflow:auto; flex:1;';
    dialog.appendChild(koerper);

    const auswahl = {};   // feld -> Checkbox

    const abschnitt = (feld, titel, inhaltEl, vorgewaehlt, hinweis) => {
        const zeile = createEl('div');
        zeile.style.cssText = 'padding:8px 0; border-bottom:1px solid #edf2f7;';
        const label = createEl('label');
        label.style.cssText = 'display:flex; gap:8px; align-items:baseline; font-weight:600; cursor:pointer;';
        if (feld) {
            const cb = createEl('input');
            cb.type = 'checkbox';
            cb.checked = vorgewaehlt;
            auswahl[feld] = cb;
            label.appendChild(cb);
        }
        label.appendChild(document.createTextNode(titel));
        if (hinweis) {
            const h = createEl('span', '', hinweis);
            h.style.cssText = 'font-weight:400; font-size:11px; color:#b7791f;';
            label.appendChild(h);
        }
        zeile.appendChild(label);
        inhaltEl.style.margin = '4px 0 0 ' + (feld ? '24px' : '0');
        zeile.appendChild(inhaltEl);
        koerper.appendChild(zeile);
    };

    const textBlock = (text, hoehe) => {
        const el = createEl('div', '', text);
        el.style.cssText = 'font-size:13px; line-height:1.4; white-space:pre-wrap;'
            + (hoehe ? ` max-height:${hoehe}px; overflow:auto;` : '');
        return el;
    };

    if (data.title) {
        abschnitt(null, 'Titel im PDF', textBlock(data.title));
    }
    if (data.title_dora) {
        const vorhanden = leseTitelImFormular();
        const feldDa = vorhanden !== null;
        const leer = feldDa && !vorhanden;
        abschnitt(leer ? 'title_dora' : null,
            'Titel in Sentence case (DORA)' + (feldDa && !leer ? ' – Formular hat schon einen Titel, wird nicht überschrieben' : ''),
            textBlock(data.title_dora), true);
    } else if (data.title && data.title_language && data.title_language !== 'eng') {
        abschnitt(null, 'Titel nicht übernommen', textBlock('Der Artikel ist nicht englisch (' + data.title_language + ') – ein Titel in Sentence case wird nur für englische Artikel vorgeschlagen.'));
    }
    // Einfache Felder: leer -> vorangehakt; weicht ab -> nicht vorangehakt mit Hinweis; gleich -> nur Anzeige
    const feldAbschnitt = (schluessel, titel, vorschlag, aktuell, hinweisExtra) => {
        if (aktuell && pdfVergleichText(aktuell) === pdfVergleichText(vorschlag)) {
            abschnitt(null, titel + ' ✅', textBlock(vorschlag + '   (steht schon so im Formular)'));
            return;
        }
        const leer = !aktuell;
        abschnitt(schluessel, titel, textBlock(vorschlag + (hinweisExtra ? '\n' + hinweisExtra : '')), leer,
            leer ? '' : 'Formular: ' + aktuell);
    };

    const startEl = pdfSeitenElement('start');
    const endEl = pdfSeitenElement('end');
    const seiten = startEl ? seitenVorschlag(data) : null;
    if (seiten) {
        data.pages = { start: seiten.start, end: seiten.end };
        const aktuell = [pdfFeldAnzeige(startEl), pdfFeldAnzeige(endEl)].filter(Boolean).join(' – ');
        const gleich = pdfVergleichText(pdfFeldAnzeige(startEl)) === pdfVergleichText(seiten.start)
            && pdfVergleichText(pdfFeldAnzeige(endEl)) === pdfVergleichText(seiten.end);
        if (gleich) abschnitt(null, 'Seiten ✅', textBlock(seiten.anzeige + '   (steht schon so im Formular)'));
        else {
            const leer = !pdfFeldAnzeige(startEl) && !pdfFeldAnzeige(endEl);
            abschnitt('pages', 'Seiten (Start Page' + (seiten.end ? ' / End Page' : '') + ')',
                textBlock(seiten.anzeige + (seiten.nurAnzahl
                    ? '\nnur die Seitenzahl des PDFs – stimmt nur, wenn das PDF die publizierte Version ist' : '')),
                leer, leer ? '' : 'Formular: ' + aktuell);
        }
    }
    // Personenlisten (Herausgeber, Betreuer): nur Formulare mit dem jeweiligen Panel
    Object.keys(PDF_PERSONEN_PANELS).forEach(art => {
        const cfg = PDF_PERSONEN_PANELS[art];
        if (!findePersonenPanel(art) || !data[art] || !data[art].length) return;
        const vorschlag = data[art].map(x => [x.family, x.given].filter(Boolean).join(', '));
        const aktuell = lesePersonenImFormular(art);
        const gleich = aktuell.length === vorschlag.length && aktuell.every((a, i) => pdfVergleichText(a) === pdfVergleichText(vorschlag[i]));
        if (gleich) abschnitt(null, cfg.titel + ' ✅', textBlock(vorschlag.join('\n') + '\n(stehen schon so im Formular)'));
        else abschnitt(art, `${cfg.titel} (${vorschlag.length})`, textBlock(vorschlag.join('\n')), aktuell.length === 0,
            aktuell.length ? 'Formular: ' + aktuell.length + ' Eintrag/Einträge, werden überschrieben' : '');
    });
    // Berichte und Abschlussarbeiten haben nur ein Pages-Feld (Gesamtzahl der Seiten)
    const seitenGesamt = pdfGesamtSeitenElement();
    if (!startEl && seitenGesamt && data.page_count) {
        data.pages_total = String(data.page_count);   // Report/Thesis: nur die Zahl (Gesamtseitenzahl)
        feldAbschnitt('pages_total', 'Pages', data.pages_total, pdfFeldAnzeige(seitenGesamt),
            'Seitenzahl des PDFs – stimmt nur, wenn das PDF die publizierte Version ist');
    }
    if (data.language && pdfFeldElement('language')) {
        const sel = pdfFeldElement('language');
        const opt = Array.from(sel.options).find(o => o.value === data.language);
        if (opt) feldAbschnitt('language', 'Language', opt.textContent.trim(), pdfFeldAnzeige(sel));
    }
    PDF_FELD_REIHENFOLGE.filter(k => k !== 'language').forEach(k => {
        const el = pdfFeldElement(k);
        if (data[k] && el) feldAbschnitt(k, PDF_FELDER[k].titel, data[k], pdfFeldAnzeige(el));
    });
    if (data.abstract) {
        const vorhanden = leseAbstractImFormular();
        abschnitt('abstract', 'Abstract', textBlock(data.abstract, 220), !vorhanden,
            vorhanden ? 'ersetzt den vorhandenen Abstract' : '');
    }
    if (data.keywords && data.keywords.length) {
        const liste = textBlock(data.keywords.join(' · '));
        abschnitt('keywords', `Keywords (${data.keywords.length})`, liste, true);
    }
    if (data.authors && data.authors.length) {
        const ziel = data.institut || '';
        const eigene = data.authors.filter(a => ziel && a.institute === ziel).length;
        const liste = createEl('div');
        liste.style.cssText = 'max-height:220px; overflow:auto; font-size:13px; line-height:1.35;';
        data.authors.forEach(a => {
            const zeile = createEl('div');
            zeile.style.cssText = 'padding:2px 4px; border-radius:3px;'
                + (ziel && a.institute === ziel ? ' background:#e6fffa; border-left:3px solid #38b2ac;' : '');
            const name = [a.family, a.given].filter(Boolean).join(', ');
            const kopfTeile = [name];
            if (a.institute) kopfTeile.push('[' + a.institute.toUpperCase() + ']');
            if (a.corresponding) kopfTeile.push('✉');
            zeile.appendChild(createEl('b', '', kopfTeile.join(' ')));
            if (a.affiliations && a.affiliations.length) {
                const aff = createEl('div', '', a.affiliations.join(' · ') + (a.department ? '  ➜ Abteilung: ' + a.department : ''));
                aff.style.cssText = 'font-size:11px; color:#4a5568;';
                zeile.appendChild(aff);
            }
            liste.appendChild(zeile);
        });
        const titel = `Autoren und Affiliationen (${data.authors.length}${ziel ? ', davon ' + eigene + ' ' + ziel.toUpperCase() : ''}; nur Ansicht)`;
        abschnitt(null, titel, liste);

        // Uebernahme ins Formular: nur Autoren des bearbeiteten Instituts werden
        // ueber den Lookup verknuepft; das Corresponding-Tag gilt fuer alle vier
        if (ziel && eigene) {
            abschnitt('authors', `${eigene} ${ziel.toUpperCase()}-Autor${eigene > 1 ? 'en' : ''} verknüpfen (Lookup „Standardized Form of Name“)`,
                textBlock('Der Lookup liefert die Autorenobjekte zum Namen; du wählst je Autor aus. Die Einheit (Group/Department) setzt DORA bei der Auswahl.'), true);
        }
        // Nicht jedes Formular hat das Tag (z.B. das PSI-Buchkapitel): dann kein Angebot
        if (data.authors.some(a => a.corresponding) && findeCorrespondingFeld()) {
            const korrAutoren = data.authors.filter(a => a.corresponding);
            const wert = ziel && korrAutoren.some(a => a.institute === ziel) ? 'Yes' : 'No';
            const korr = korrAutoren.map(a => a.family + (a.institute ? ' [' + a.institute.toUpperCase() + ']' : ' [extern]')).join(', ');
            abschnitt('corresponding', ziel ? `Feld „${ziel.toUpperCase()} Corresponding Author“ auf ${wert} setzen` : 'Corresponding-Author-Tag setzen',
                textBlock('Corresponding Author laut PDF: ' + korr), !!ziel);
        }
    }
    const fp = data.funding_projects || { items: [], unsupported: [] };
    if (fp.items.length || fp.unsupported.length) {
        const vorhandene = new Set(readExistingFunding().filter(r => !r.isEmpty).map(r => fundingKey(r.funderName, r.awardNumber)));
        const feldDa = !!findFundingContainer();
        const neue = fp.items.filter(i => !vorhandene.has(fundingKey(i.funderName, i.awardNumber)));
        const liste = createEl('div');
        liste.style.cssText = 'font-size:13px; line-height:1.4;';
        fp.items.forEach(i => {
            const da = vorhandene.has(fundingKey(i.funderName, i.awardNumber));
            const z = createEl('div', '', (da ? '✅ ' : '➕ ') + (i.fundingStream || i.funderKey) + ' ' + i.awardNumber
                + (i.awardTitle ? ' – ' + i.awardTitle : '') + (da ? '  (steht schon im Formular)' : ''));
            liste.appendChild(z);
        });
        fp.unsupported.forEach(u => {
            const z = createEl('div', '', '🚫 ' + u.name + ' ' + u.awards.join(', ') + '  (nur SNSF und EC sind in DORA eintragbar)');
            z.style.color = '#718096';
            liste.appendChild(z);
        });
        abschnitt(feldDa && neue.length ? 'funding_projects' : null,
            `Funding-Projekte (${fp.items.length})` + (feldDa && neue.length ? ' eintragen' : ''),
            liste, true);
        if (feldDa && neue.length) {
            const h = createEl('div', '', 'Eingetragen wird nur, was DORAs Funding-Auswahlliste (Lookup) kennt; Titel und Stream kommen von dort.');
            h.style.cssText = 'font-size:11px; color:#718096; margin:2px 0 0 24px;';
            koerper.lastChild.appendChild(h);
        }
    }
    if (data.funding) {
        abschnitt(null, 'Funding / Acknowledgements (nur Ansicht)', textBlock(data.funding, 140));
    }
    if (data.research_facilities && data.research_facilities.length) {
        const feldDa = !!document.querySelector('select[name$="[facility]"]');
        const zeilen = data.research_facilities.map(r => r.facility + (r.beamline ? ' – ' + r.beamline : ''));
        abschnitt(feldDa ? 'facilities' : null,
            'Facilities & Beamlines' + (feldDa ? ` (${zeilen.length})` : ' (nur Ansicht – das Formular hat kein Panel dafür)'),
            textBlock(zeilen.join('\n')), true);
    }
    if (!Object.keys(auswahl).length) {
        koerper.appendChild(textBlock('Aus dem PDF ließ sich nichts zum Übernehmen lesen.'));
    }

    const fuss = createEl('div');
    fuss.style.cssText = 'padding:10px 16px; border-top:1px solid #e2e8f0; display:flex; gap:8px; justify-content:flex-end;';

    const schliessen = createEl('button', 'dora-box-btn btn-secondary', 'Schließen');
    schliessen.type = 'button';
    schliessen.style.width = 'auto';
    schliessen.onclick = () => overlay.remove();

    const uebernehmen = createEl('button', 'dora-box-btn', 'Ausgewählte übernehmen');
    uebernehmen.type = 'button';
    uebernehmen.style.width = 'auto';
    uebernehmen.disabled = !Object.keys(auswahl).length;
    uebernehmen.onclick = async () => {
        const gewaehlt = {};
        Object.keys(auswahl).forEach(feld => {
            if (auswahl[feld].checked && ['authors', 'corresponding', 'facilities', 'funding_projects', 'editors', 'supervisors'].indexOf(feld) === -1) gewaehlt[feld] = data[feld];
        });
        fillFormFromPdfData(gewaehlt);

        const autorenWahl = {
            autoren: !!(auswahl.authors && auswahl.authors.checked),
            corresponding: !!(auswahl.corresponding && auswahl.corresponding.checked),
            facilities: !!(auswahl.facilities && auswahl.facilities.checked),
            funding: !!(auswahl.funding_projects && auswahl.funding_projects.checked),
            editors: !!(auswahl.editors && auswahl.editors.checked),
            supervisors: !!(auswahl.supervisors && auswahl.supervisors.checked)
        };
        if (!autorenWahl.autoren && !autorenWahl.corresponding && !autorenWahl.facilities && !autorenWahl.funding && !autorenWahl.editors && !autorenWahl.supervisors) { overlay.remove(); return; }

        // Der Lookup braucht einige Sekunden: Popup bleibt offen und zeigt Fortschritt, dann den Bericht
        uebernehmen.disabled = true;
        schliessen.disabled = true;
        const status = createEl('div', '', '⏳ Übernahme läuft …');
        status.style.cssText = 'padding:8px 0;';
        koerper.replaceChildren(status);
        try {
            const bericht = await uebernehmeAutorenAusPdf(data, autorenWahl, (t) => { status.textContent = '⏳ ' + t; },
                (plan) => zeigeAutorAuswahl(koerper, plan, uebernehmen, schliessen, status));
            zeigeUebernahmeBericht(koerper, bericht);
        } catch (e) {
            koerper.replaceChildren(createEl('div', '', '❌ Übernahme abgebrochen: ' + e.message));
        }
        uebernehmen.style.display = 'none';
        schliessen.disabled = false;
        schliessen.textContent = 'Fertig';
    };

    fuss.appendChild(schliessen);
    fuss.appendChild(uebernehmen);
    dialog.appendChild(fuss);

    overlay.appendChild(dialog);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
    document.addEventListener('keydown', function esc(e) {
        if (e.key !== 'Escape') return;
        overlay.remove();
        document.removeEventListener('keydown', esc);
    });
    document.body.appendChild(overlay);
}

// ---------------------------------------------------------------------------
// Autoren aus dem PDF ins Formular uebernehmen.
//
// Handbuch: jeder Autor des bearbeiteten Instituts muss ueber "Standardized
// Form of Name" mit seinem DORA-Autorenobjekt verknuepft sein; "Department"
// verlinkt auf die Abteilung. Darum wird nichts frei eingetippt, sondern der
// Lookup des Feldes benutzt (wie ein Klick auf einen Vorschlag der
// Autovervollstaendigung). Findet er den Autor nicht, bleibt das Feld leer und
// der Autor steht im Bericht - angelegt oder geraten wird nichts. Die
// Verknuepfung setzt DORA selbst: die Auswahl fuellt den pid-Wert und meist
// auch das Department.
// ---------------------------------------------------------------------------
function autorNormalisieren(text) {
    return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
        .toLowerCase().replace(/[^a-z\s-]/g, ' ').replace(/[-\s]+/g, ' ').trim();
}

// Zahlenfolgen (z.B. Kennungen) gehoeren nicht in Berichte
function ohneNummern(text) {
    return String(text || '').replace(/\d{5,}/g, '********');
}

function autorPaneFelder(pane) {
    const q = (suffix) => pane.querySelector('input[type="text"][name$="' + suffix + '"]');
    const name = q('[valName]');
    const abteilung = q('[affiliation]');
    const pidVon = (el, suffix) => el ? pane.querySelector('input[name="' + el.name.replace(suffix, '[pid]') + '"]') : null;
    return {
        pane: pane,
        family: pane.querySelector('input[name$="[family]"]'),
        given: pane.querySelector('input[name$="[given]"]'),
        name: name, namePid: pidVon(name, '[valName]'),
        abteilung: abteilung, abteilungPid: pidVon(abteilung, '[affiliation]')
    };
}

// Zum PDF-Autor die Zeile im Formular suchen: Nachname (ohne Akzente, "von"
// u.ae. egal) und - falls beide da sind - der Anfangsbuchstabe des Vornamens
function findeAutorPane(autor, felder) {
    const fam = autorNormalisieren(autor.family);
    const vor = autorNormalisieren(autor.given).charAt(0);
    const passend = felder.filter(f => {
        const ff = autorNormalisieren(f.family && f.family.value);
        if (!ff || !fam) return false;
        const famGleich = ff === fam || ff.endsWith(' ' + fam) || fam.endsWith(' ' + ff);
        if (!famGleich) return false;
        const fv = autorNormalisieren(f.given && f.given.value).charAt(0);
        return !vor || !fv || vor === fv;
    });
    return passend.length === 1 ? passend[0] : (passend.length ? passend[0] : null);
}

function warteBis(bedingung, ms) {
    return new Promise(fertig => {
        const bis = Date.now() + ms;
        const pruefen = () => {
            let ok = false;
            try { ok = !!bedingung(); } catch (e) { /* weiter warten */ }
            if (ok) { fertig(true); return; }
            if (Date.now() > bis) { fertig(false); return; }
            setTimeout(pruefen, 100);
        };
        pruefen();
    });
}

// Suche im Autovervollstaendigungs-Feld; liefert die Vorschlagsliste
// ({li, text}) oder null, wenn das Feld nicht antwortet. Das Popup ist das
// gemeinsame Drupal-Element #autocomplete (wie bei der Journal-Abfrage).
async function autoLookup(input, suchtext) {
    const alt = document.getElementById('autocomplete');
    if (alt) alt.remove();
    input.value = suchtext;
    const posten = await journalVorschlaegeHolen(input, window, 7000);
    if (posten === null) return null;
    return posten.map(li => ({ li: li, text: journalPostenText(li) }));
}

// Passt ein Vorschlag zum Autor? Alle Nachnamen-Woerter und der Vornamen-
// Anfangsbuchstabe muessen im Text vorkommen.
function vorschlagPasstZuAutor(text, autor) {
    const t = ' ' + autorNormalisieren(text) + ' ';
    const famWoerter = autorNormalisieren(autor.family).split(' ').filter(w => w.length > 1 || autorNormalisieren(autor.family).length === 1);
    if (!famWoerter.every(w => t.indexOf(' ' + w) !== -1)) return false;
    const vor = autorNormalisieren(autor.given).split(' ').filter(Boolean);
    if (!vor.length) return true;
    return vor.some(w => t.indexOf(' ' + w.charAt(0)) !== -1);
}

// Phase 1: den Lookup des Feldes "Standardized Form of Name" befragen. Der
// Lookup liefert die Autorenobjekte zu einem Namen; welches das richtige ist,
// entscheidet der Benutzer. Vorbelegt wird nur, wenn genau ein Vorschlag zum
// Namen passt. Das Feld wird danach wieder auf seinen Ausgangswert gesetzt.
async function sucheAutorKandidaten(autor, f) {
    const eintrag = { autor: autor, felder: f, kandidaten: [], vorauswahl: -1, suchtext: '', status: 'kandidaten', hinweis: '' };
    if (!f.name) { eintrag.status = 'fehler'; eintrag.hinweis = 'Feld „Standardized Form of Name“ nicht gefunden'; return eintrag; }

    // Gespeichert ist die Form "Vorname Nachname"; je nach Suchindex trifft
    // aber auch "Nachname, Vorname" oder der Nachname allein
    const versuche = autor.given
        ? [autor.given + ' ' + autor.family, autor.family + ', ' + autor.given, autor.family]
        : [autor.family];

    const ausgang = f.name.value;
    let angetwortet = false;
    let roh = [];
    for (const suche of versuche) {
        const liste = await autoLookup(f.name, suche);
        if (liste === null) continue;
        angetwortet = true;
        const passend = liste.filter(p => vorschlagPasstZuAutor(p.text, autor));
        if (passend.length) {
            eintrag.kandidaten = passend.map(p => p.text);
            eintrag.suchtext = suche;
            eintrag.vorauswahl = passend.length === 1 ? 0 : -1;
            break;
        }
        if (!roh.length && liste.length) { roh = liste.map(p => p.text); eintrag.suchtext = suche; }
    }
    f.name.value = ausgang;
    const popup = document.getElementById('autocomplete');
    if (popup) popup.remove();

    if (!angetwortet) { eintrag.status = 'fehler'; eintrag.hinweis = 'Lookup hat nicht geantwortet'; return eintrag; }
    if (!eintrag.kandidaten.length) {
        // Nichts passt zum Namen: die Rohliste nur zur Ansicht, nicht zur Auswahl
        eintrag.status = 'keintreffer';
        eintrag.hinweis = roh.length
            ? 'kein Vorschlag passt zum Namen (Lookup lieferte: ' + roh.slice(0, 4).map(ohneNummern).join(' | ') + ') – Autor in DORA nicht angelegt?'
            : 'kein Treffer im Lookup – Autor in DORA nicht angelegt?';
    }
    return eintrag;
}

// Phase 2: den gewaehlten Vorschlag auswaehlen wie einen Klick in der Liste.
// Die Liste verschwindet beim Verlassen des Feldes, darum wird die Suche
// wiederholt und der Eintrag mit demselben Text gewaehlt.
async function uebernehmeAutorWahl(eintrag, gewaehlterText) {
    const { autor, felder: f } = eintrag;
    const bericht = { autor: [autor.family, autor.given].filter(Boolean).join(', '), schritte: [], status: 'ok' };
    const ausgang = f.name.value;

    const liste = await autoLookup(f.name, eintrag.suchtext);
    const treffer = (liste || []).find(p => p.text === gewaehlterText);
    if (!treffer) {
        f.name.value = ausgang;
        bericht.status = 'fehler';
        bericht.schritte.push('Der gewählte Vorschlag war bei der Wiederholung der Suche nicht mehr in der Liste');
        return bericht;
    }

    journalVorschlagWaehlen(treffer.li, f.name, window);
    const verknuepft = await warteBis(() => f.namePid && f.namePid.value.trim(), 3000);
    const popup = document.getElementById('autocomplete');
    if (popup) popup.remove();
    if (!verknuepft) {
        bericht.status = 'offen';
        bericht.schritte.push('ausgewählt, aber keine Verknüpfung entstanden: ' + ohneNummern(gewaehlterText));
        return bericht;
    }
    bericht.schritte.push('verknüpft: ' + ohneNummern(gewaehlterText));

    // Group/Department: DORA fuellt es bei der Auswahl meist selbst
    if (f.abteilung) {
        await warteBis(() => f.abteilung.value.trim() && f.abteilungPid && f.abteilungPid.value.trim(), 2500);
        const hat = f.abteilung.value.trim() && f.abteilungPid && f.abteilungPid.value.trim();
        if (hat) {
            bericht.schritte.push('Einheit: ' + ohneNummern(f.abteilung.value.trim()));
            if (autor.department) bericht.schritte.push('im PDF genannt: „' + autor.department + '“ (Handbuch: Angabe der Vorlage gilt – bitte vergleichen)');
        } else {
            bericht.status = 'offen';
            bericht.schritte.push('Einheit (Group/Department) nicht automatisch gefüllt'
                + (autor.department ? '; im PDF genannt: „' + autor.department + '“' : '') + ' – bitte im Feld selbst auswählen');
        }
    }
    return bericht;
}

// Das Corresponding-Author-Feld des Formulars: Beschriftung mit "corresponding",
// aber nicht die E-Mail-Adresse. Die Form des Feldes (Auswahl, Haken, Text)
// ist nicht fest - alle drei werden bedient.
function findeCorrespondingFeld() {
    // Bekanntes Feld: Select correspAuthor4RI ("<Institut> Corresponding Author", Yes/No)
    const bekannt = document.querySelector('select[name="correspAuthor4RI"]');
    if (bekannt) return { huelle: bekannt.closest('.form-item') || bekannt.parentElement, feld: bekannt, alle: [] };

    const labels = Array.from(document.querySelectorAll('label, legend'));
    for (const label of labels) {
        const text = (label.textContent || '').toLowerCase();
        if (!/corresponding/.test(text) || /mail/.test(text)) continue;
        const huelle = label.closest('.form-item') || label.closest('fieldset') || label.parentElement;
        const feld = huelle && huelle.querySelector('select, input[type="checkbox"], input[type="radio"], input[type="text"]');
        if (feld) return { huelle: huelle, feld: feld, alle: huelle.querySelectorAll('input[type="radio"]') };
    }
    return null;
}

function setzeCorrespondingFeld(ziel, ja) {
    const f = ziel.feld;
    const gewuenscht = ja ? /^(yes|ja|true|1)$/i : /^(no|nein|false|0)$/i;
    if (f.tagName === 'SELECT') {
        const opt = Array.from(f.options).find(o => gewuenscht.test((o.textContent || '').trim()) || gewuenscht.test(o.value));
        if (!opt) return false;
        f.value = opt.value;
    } else if (f.type === 'checkbox') {
        f.checked = ja;
    } else if (f.type === 'radio') {
        const r = Array.from(ziel.alle).find(x => {
            const l = ziel.huelle.querySelector('label[for="' + x.id + '"]');
            return gewuenscht.test(x.value) || (l && gewuenscht.test((l.textContent || '').trim()));
        });
        if (!r) return false;
        r.checked = true;
        r.dispatchEvent(new Event('input', { bubbles: true }));
        r.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
    } else {
        f.value = ja ? 'Yes' : 'No';
    }
    f.dispatchEvent(new Event('input', { bubbles: true }));
    f.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
}

// Ziel und Ablauf: optionen = {autoren: bool, corresponding: bool}
// Facilities & Beamlines (PSI): je Eintrag eine Zeile im Fieldpanel. Haiku
// waehlt aus denselben Listen wie das Formular; geschrieben wird trotzdem nur,
// was das Select kennt, und danach wird nachgelesen (writeFundingField).
async function uebernehmeFacilities(items, bericht) {
    const behaelter = () => {
        const huelle = document.querySelector('.form-item-extension-research-facilities');
        return huelle ? (huelle.closest('.islandora-form-fieldpanel-container') || huelle.parentElement) : null;
    };
    if (!behaelter()) {
        bericht.push({ autor: 'Facilities & Beamlines', status: 'fehler', schritte: ['Panel im Formular nicht gefunden'] });
        return;
    }
    const zeilen = () => Array.from(behaelter().querySelectorAll('.islandora-form-fieldpanel-pane')).map(pane => ({
        pane: pane,
        facility: pane.querySelector('select[name$="[facility]"]'),
        beamline: pane.querySelector('select[name$="[beamline]"]')
    }));

    for (const item of items) {
        const name = item.facility + (item.beamline ? ' – ' + item.beamline : '');
        let rows = zeilen();
        if (rows.some(r => r.facility && r.facility.value === item.facility && (r.beamline ? r.beamline.value : '') === (item.beamline || ''))) {
            bericht.push({ autor: name, status: 'ok', schritte: ['steht bereits im Formular'] });
            continue;
        }

        let ziel = rows.find(r => r.facility && !r.facility.value && r.beamline && !r.beamline.value);
        if (!ziel) {
            await addMissingRows(behaelter, rows.length + 1);
            rows = zeilen();
            ziel = rows.find(r => r.facility && !r.facility.value && r.beamline && !r.beamline.value);
        }
        if (!ziel) {
            bericht.push({ autor: name, status: 'fehler', schritte: ['keine freie Zeile gefunden und keine neue angelegt'] });
            continue;
        }

        const fs = await writeFundingField(ziel.facility, item.facility);
        if (!/^(ok|repaired)/.test(fs)) {
            bericht.push({ autor: name, status: 'fehler', schritte: ['Facility „' + item.facility + '“ nicht setzbar (' + fs + ')'] });
            continue;
        }
        const schritte = ['Facility gesetzt'];
        let status = 'ok';
        if (item.beamline) {
            // Die Facility kann die Beamline-Liste neu laden
            await new Promise(r => setTimeout(r, 400));
            const bs = await writeFundingField(ziel.beamline, item.beamline);
            if (/^(ok|repaired)/.test(bs)) schritte.push('Beamline gesetzt');
            else { status = 'offen'; schritte.push('Beamline „' + item.beamline + '“ nicht setzbar (' + bs + ') – bitte selbst wählen'); }
        }
        bericht.push({ autor: name, status: status, schritte: schritte });
        await new Promise(r => setTimeout(r, 250));
    }
}

// Funding aus dem PDF: je Projekt derselbe Weg wie im Funding-Panel
// (applyFundingItem). Der Lookup in DORAs Auswahlliste entscheidet; ohne Beleg
// wird nichts geschrieben.
async function uebernehmeFundingAusPdf(items, bericht, meldung) {
    if (!findFundingContainer()) {
        bericht.push({ autor: 'Funding', status: 'fehler', schritte: ['Funding-Bereich im Formular nicht gefunden'] });
        return;
    }
    let nr = 0;
    for (const item of items) {
        const name = (item.fundingStream || item.funderKey) + ' ' + item.awardNumber;
        const vorhandene = new Set(readExistingFunding().filter(r => !r.isEmpty).map(r => fundingKey(r.funderName, r.awardNumber)));
        if (vorhandene.has(fundingKey(item.funderName, item.awardNumber))) {
            bericht.push({ autor: name, status: 'ok', schritte: ['steht bereits im Formular'] });
            continue;
        }
        meldung(`Funding ${++nr}: ${name} …`);
        try {
            item.doraEntry = await lookupDoraFundingEntry(item);
            const res = await applyFundingItem(item);
            if (res.blocked) {
                const e = item.doraEntry;
                bericht.push({
                    autor: name, status: 'offen',
                    schritte: [res.blocked === 'not-in-vocabulary'
                        ? (e && e.wrongFunder ? 'in DORAs Liste gehört die Nummer zu einem Projekt von ' + e.otherStream : 'nicht in DORAs Funding-Auswahlliste – nicht eintragbar')
                        : 'Abgleich mit DORAs Auswahlliste fehlgeschlagen – nichts geschrieben']
                });
                continue;
            }
            const sc = res.skipped && res.skipped.length ? 'nicht gesetzt: ' + res.skipped.join(', ') : '';
            bericht.push({
                autor: name, status: sc ? 'offen' : 'ok',
                schritte: ['eingetragen' + (item.awardTitle ? ': ' + item.awardTitle : '')].concat(sc ? [sc] : [])
            });
        } catch (e) {
            bericht.push({ autor: name, status: 'fehler', schritte: [e.message] });
        }
        await new Promise(r => setTimeout(r, 250));
    }
}

// Personenlisten ohne Lookup (Herausgeber, Betreuer): Fieldpanel mit je einer
// Zeile aus Nachname und Vorname. Die Formulare nennen die Felder verschieden.
const PDF_PERSONEN_PANELS = {
    editors: { selector: '.form-item-host-editor', family: ['[familyEditor]', '[family]'], given: ['[givenEditor]', '[given]'], titel: 'Editors', label: /^editor/i },
    supervisors: { selector: '.form-item-supervisor', family: ['[family]'], given: ['[given]'], titel: 'Supervisors', label: /^supervisor/i }
};

// Panel einer Personenliste: erst die bekannte Klasse, sonst ueber die Beschriftung
// ("Editor(s)", "Supervisor(s)") bei abweichenden Formularen
function findePersonenPanel(art) {
    const cfg = PDF_PERSONEN_PANELS[art];
    const direkt = document.querySelector(cfg.selector);
    if (direkt) return direkt;
    for (const label of document.querySelectorAll('label')) {
        if (cfg.label.test(pdfLabelText(label)) && label.closest('.form-item-fieldpanel, .form-type-fieldpanel')) {
            return label.closest('.form-item');
        }
    }
    return null;
}

function personenFeld(pane, namen) {
    for (const n of namen) {
        const el = pane.querySelector('input[name$="' + n + '"]');
        if (el) return el;
    }
    return null;
}

function lesePersonenImFormular(art) {
    const cfg = PDF_PERSONEN_PANELS[art];
    const huelle = cfg && findePersonenPanel(art);
    if (!huelle) return [];
    return Array.from(huelle.querySelectorAll('.islandora-form-fieldpanel-pane')).map(pane => {
        const f = personenFeld(pane, cfg.family);
        const g = personenFeld(pane, cfg.given);
        return [f ? f.value.trim() : '', g ? g.value.trim() : ''].filter(Boolean).join(', ');
    }).filter(Boolean);
}

async function uebernehmePersonen(art, personen, bericht) {
    const cfg = PDF_PERSONEN_PANELS[art];
    if (!findePersonenPanel(art)) {
        bericht.push({ autor: cfg.titel, status: 'fehler', schritte: ['Panel im Formular nicht gefunden'] });
        return;
    }
    await addMissingRows(() => findePersonenPanel(art), personen.length);
    const panes = Array.from(findePersonenPanel(art).querySelectorAll('.islandora-form-fieldpanel-pane'));
    let gesetzt = 0;
    personen.forEach((p, i) => {
        const pane = panes[i];
        if (!pane) return;
        const f = personenFeld(pane, cfg.family);
        const g = personenFeld(pane, cfg.given);
        if (!f) return;
        setzePdfFeld(f, p.family);
        if (g) { g.value = p.given || ''; g.dispatchEvent(new Event('input', { bubbles: true })); g.dispatchEvent(new Event('change', { bubbles: true })); }
        gesetzt++;
    });
    bericht.push({
        autor: cfg.titel, status: gesetzt === personen.length ? 'ok' : 'offen',
        schritte: [gesetzt + ' von ' + personen.length + ' eingetragen' + (gesetzt < personen.length ? ' – Zeilen fehlen, bitte „Add" prüfen' : '')]
    });
}

async function uebernehmeAutorenAusPdf(data, optionen, meldung, waehlen) {
    const bericht = [];
    const ziel = data.institut || '';
    const autoren = data.authors || [];

    if (optionen.autoren) {
        if (!ziel) {
            bericht.push({ autor: 'Autoren', status: 'fehler', schritte: ['Institut der Seite unbekannt (Pfad /eawag/, /empa/, /wsl/ oder /psi/ fehlt)'] });
        } else {
            const felder = kiAutorenPanes(document).map(autorPaneFelder);
            const eigene = autoren.filter(a => a.institute === ziel);
            const plan = [];
            let nr = 0;
            for (const autor of eigene) {
                meldung(`Lookup ${++nr} von ${eigene.length}: ${autor.family} …`);
                const name = [autor.family, autor.given].filter(Boolean).join(', ');
                const pane = findeAutorPane(autor, felder);
                if (!pane) {
                    bericht.push({ autor: name, status: 'offen', schritte: ['steht nicht im Formular (Autorenzeile fehlt)'] });
                    continue;
                }
                if (pane.namePid && pane.namePid.value.trim() && pane.name && pane.name.value.trim()) {
                    bericht.push({ autor: name, status: 'ok', schritte: ['bereits verknüpft: ' + ohneNummern(pane.name.value.trim())] });
                    continue;
                }
                const eintrag = await sucheAutorKandidaten(autor, pane);
                if (eintrag.status === 'kandidaten') plan.push(eintrag);
                else bericht.push({ autor: name, status: eintrag.status === 'fehler' ? 'fehler' : 'offen', schritte: [eintrag.hinweis] });
                await new Promise(r => setTimeout(r, 250));   // Server schonen
            }

            // Der Benutzer waehlt je Autor aus der Liste des Lookups
            if (plan.length) {
                const wahl = await waehlen(plan);
                if (plan.abgebrochen) return bericht;   // Abbruch: auch das Corresponding-Tag bleibt unberuehrt
                let n = 0;
                for (let i = 0; i < plan.length; i++) {
                    const name = [plan[i].autor.family, plan[i].autor.given].filter(Boolean).join(', ');
                    if (wahl[i] === null || wahl[i] === undefined) {
                        bericht.push({ autor: name, status: 'info', schritte: ['nicht verknüpft (keine Auswahl getroffen)'] });
                        continue;
                    }
                    meldung(`Verknüpfe ${++n}: ${plan[i].autor.family} …`);
                    bericht.push(await uebernehmeAutorWahl(plan[i], plan[i].kandidaten[wahl[i]]));
                    await new Promise(r => setTimeout(r, 250));
                }
            }

            autoren.filter(a => a.institute && a.institute !== ziel).forEach(a => {
                bericht.push({ autor: [a.family, a.given].filter(Boolean).join(', '), status: 'info', schritte: ['gehört laut PDF zur ' + a.institute.toUpperCase() + ' – nicht verknüpft'] });
            });
        }
    }

    if (optionen.corresponding) {
        const korr = autoren.filter(a => a.corresponding);
        const feld = findeCorrespondingFeld();
        if (!ziel) {
            bericht.push({ autor: 'Corresponding Author', status: 'fehler', schritte: ['Institut der Seite unbekannt – Tag nicht gesetzt'] });
        } else if (!korr.length) {
            bericht.push({ autor: 'Corresponding Author', status: 'info', schritte: ['im PDF nicht gekennzeichnet – Tag nicht gesetzt'] });
        } else if (!feld) {
            bericht.push({ autor: 'Corresponding Author', status: 'fehler', schritte: ['Feld im Formular nicht gefunden (Select correspAuthor4RI bzw. Beschriftung mit „corresponding“)'] });
        } else {
            // Das Feld sagt: "Der Corresponding Author ist ein Autor des Instituts" - nicht irgendeines der vier
            const ja = korr.some(a => a.institute === ziel);
            const vorher = feld.feld.tagName === 'SELECT' && feld.feld.selectedIndex >= 0
                ? (feld.feld.options[feld.feld.selectedIndex].textContent || '').trim() : '';
            const gewollt = ja ? 'Yes' : 'No';
            const namen = korr.map(a => a.family + (a.institute ? ' [' + a.institute.toUpperCase() + ']' : ' [extern]')).join(', ');
            if (vorher === gewollt) {
                bericht.push({ autor: 'Corresponding Author', status: 'ok', schritte: ['steht bereits auf ' + gewollt + ' (' + namen + ')'] });
            } else {
                const ok = setzeCorrespondingFeld(feld, ja);
                bericht.push({
                    autor: 'Corresponding Author', status: ok ? 'ok' : 'fehler',
                    schritte: [ok ? 'auf ' + gewollt + ' gesetzt' + (vorher && vorher !== '---' ? ' (vorher: ' + vorher + ')' : '') + ' – ' + namen
                        : 'Feld gefunden, aber Wert Yes/No nicht setzbar']
                });
            }
        }
    }

    if (optionen.facilities) {
        meldung('Facilities & Beamlines …');
        await uebernehmeFacilities(data.research_facilities || [], bericht);
    }

    for (const art of Object.keys(PDF_PERSONEN_PANELS)) {
        if (!optionen[art]) continue;
        meldung(PDF_PERSONEN_PANELS[art].titel + ' …');
        await uebernehmePersonen(art, data[art] || [], bericht);
    }

    if (optionen.funding) {
        const fp = data.funding_projects || { items: [] };
        await uebernehmeFundingAusPdf(fp.items, bericht, meldung);
    }

    try { validateForm(); } catch (e) { /* nur Auffrischen der Pruefung */ }
    return bericht;
}

// Auswahl der Autorenobjekte: je Autor die Vorschlaege des Lookups. Liefert ein
// Array mit dem gewaehlten Index je Plan-Eintrag (null = nicht verknuepfen).
function zeigeAutorAuswahl(koerper, plan, uebernehmen, schliessen, status) {
    return new Promise(fertig => {
        koerper.replaceChildren();
        const kopf = createEl('div', '', 'Der Lookup hat zu diesen Autoren Autorenobjekte gefunden – bitte auswählen:');
        kopf.style.cssText = 'padding:4px 0 8px; font-weight:600;';
        koerper.appendChild(kopf);

        const selects = plan.map(eintrag => {
            const zeile = createEl('div');
            zeile.style.cssText = 'padding:6px 0; border-bottom:1px solid #edf2f7;';
            const a = eintrag.autor;
            zeile.appendChild(createEl('div', '', [a.family, a.given].filter(Boolean).join(', ')
                + (a.affiliations && a.affiliations.length ? '  –  ' + a.affiliations.join(' · ') : '')));
            zeile.firstChild.style.cssText = 'font-weight:600; font-size:13px;';

            const sel = createEl('select');
            sel.style.cssText = 'margin-top:3px; max-width:100%; font-size:13px;';
            const leer = createEl('option', '', eintrag.vorauswahl < 0 ? '— bitte wählen / nicht verknüpfen —' : '— nicht verknüpfen —');
            leer.value = '';
            sel.appendChild(leer);
            eintrag.kandidaten.forEach((text, i) => {
                const o = createEl('option', '', ohneNummern(text));
                o.value = String(i);
                sel.appendChild(o);
            });
            if (eintrag.vorauswahl >= 0) sel.value = String(eintrag.vorauswahl);
            zeile.appendChild(sel);
            koerper.appendChild(zeile);
            return sel;
        });

        const los = createEl('button', 'dora-box-btn', 'Auswahl verknüpfen');
        los.type = 'button';
        los.style.cssText = 'width:auto; margin-top:10px;';
        koerper.appendChild(los);

        schliessen.disabled = false;
        schliessen.textContent = 'Abbrechen';
        const abbrechen = () => { plan.abgebrochen = true; fertig(plan.map(() => null)); };
        schliessen.addEventListener('click', abbrechen, { once: true });

        los.onclick = () => {
            schliessen.removeEventListener('click', abbrechen);
            schliessen.disabled = true;
            const wahl = selects.map(sel => sel.value === '' ? null : parseInt(sel.value, 10));
            koerper.replaceChildren(status);
            status.textContent = '⏳ Autoren werden verknüpft …';
            fertig(wahl);
        };
    });
}

function zeigeUebernahmeBericht(koerper, bericht) {
    koerper.replaceChildren();
    const farbe = { ok: '#2f855a', offen: '#b7791f', fehler: '#c53030', info: '#718096' };
    const symbol = { ok: '✅', offen: '⚠️', fehler: '❌', info: 'ℹ️' };
    if (!bericht.length) koerper.appendChild(createEl('div', '', 'Nichts zu übernehmen.'));
    bericht.forEach(b => {
        const zeile = createEl('div');
        zeile.style.cssText = 'padding:5px 0; border-bottom:1px solid #edf2f7; font-size:13px;';
        const kopf = createEl('b', '', (symbol[b.status] || '') + ' ' + b.autor);
        kopf.style.color = farbe[b.status] || '#333';
        zeile.appendChild(kopf);
        b.schritte.forEach(t => {
            const d = createEl('div', '', t);
            d.style.cssText = 'font-size:12px; color:#4a5568; margin-left:22px;';
            zeile.appendChild(d);
        });
        koerper.appendChild(zeile);
    });
}

// Nach der PDF-Suche: der beste geprueft erreichbare Volltext geht ohne
// weiteres Zutun an Haiku. Je DOI nur einmal pro Seitenaufruf (jede
// Auswertung kostet), nur mit hinterlegtem Schluessel und abschaltbar.
const haikuAutoGestartet = new Set();

// Kleine Statusmeldung unten rechts; die Dropzone ist standardmaessig verborgen
function zeigeHaikuHinweis(text) {
    let el = document.getElementById('dora-haiku-hinweis');
    if (!el) {
        el = createEl('div');
        el.id = 'dora-haiku-hinweis';
        el.style.cssText = 'position:fixed; left:16px; bottom:16px; z-index:2147482000; max-width:360px; '
            + 'padding:8px 12px; background:#fffbea; border:1px solid #d69e2e; border-radius:4px; '
            + 'font:13px sans-serif; color:#333; box-shadow:0 2px 8px rgba(0,0,0,.2);';
        document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.background = '#fffbea';
    el.style.borderColor = '#d69e2e';
    el.style.paddingRight = '12px';
    clearTimeout(el._doraTimer);
    return el;
}

function starteHaikuAuswertung(doi, kandidat) {
    if (!doi || !kandidat || haikuAutoGestartet.has(doi)) return;
    // Einseitige Vorschau-PDFs enthalten keinen Abstract
    if (kandidat.nurVorschau) return;
    chrome.storage.local.get({ anthropicApiKey: '', haikuAutoAnalyse: true }, (e) => {
        if (chrome.runtime.lastError || !e.anthropicApiKey || !e.haikuAutoAnalyse) return;
        if (haikuAutoGestartet.has(doi)) return;
        haikuAutoGestartet.add(doi);

        const hinweis = zeigeHaikuHinweis('⏳ Haiku liest das PDF …');

        const auftrag = { action: 'analyzePdfHaiku', institut: aktuellesInstitut(doi) };
        if (kandidat.elsevierApi) auftrag.elsevierDoi = doi; else auftrag.url = kandidat.url;
        chrome.runtime.sendMessage(auftrag, (antwort) => {
            if (chrome.runtime.lastError || !antwort || !antwort.success) {
                // Fehlschlag darf wiederholt werden (z.B. nach neuer Suche)
                haikuAutoGestartet.delete(doi);
                const grund = (antwort && antwort.error) || (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'keine Antwort';
                console.warn('Haiku-Auswertung fehlgeschlagen:', grund);
                hinweis.remove();
                zeigePdfFehler('PDF-Auswertung fehlgeschlagen: ' + grund);
                return;
            }
            hinweis.remove();
            kiPdfErgebnisse.set(doi.toLowerCase(), antwort.data);
            confirmAndFillPdfData(antwort.data, 'url');
        });
    });
}

// Einfache Bibliografiefelder, die Haiku aus dem PDF liest. Ein Abschnitt im
// Popup erscheint nur, wenn das aktuelle Formular das Feld hat - so zeigt jede
// Publikationsart nur ihre eigenen Felder (Buchtitel, Konferenz, Serie ...).
const PDF_FELDER = {
    language: { ids: ['edit-language-languageterm'], titel: 'Language', labels: ['Language'] },
    volume: { ids: ['edit-host-part-volume'], titel: 'Volume', labels: ['Volume'], nichtIn: /series/i },
    issue: { ids: ['edit-host-part-issue'], titel: 'Issue', labels: ['Issue'] },
    container_title: { ids: ['edit-host-booktitle', 'edit-host-titleinfo-title'], titel: 'Buch-/Proceedings-Titel', labels: ['Book Title', 'Title of the Conference Proceedings', 'Proceedings Title'] },
    conference_name: { ids: ['edit-confinfo-confname', 'edit-conference-name'], titel: 'Conference Name', labels: ['Conference Name'] },
    conference_place: { ids: ['edit-confinfo-confplace'], titel: 'Conference Place', labels: ['Conference Place'] },
    conference_date: { ids: ['edit-confinfo-start'], titel: 'Conference Date', labels: ['Conference Date'] },
    series_title: { ids: ['edit-host-series-titleinfo-title', 'edit-series-titleinfo-title'], titel: 'Series Title', labels: ['Title'], nurIn: /series/i },
    series_volume: { ids: ['edit-host-series-titleinfo-volume'], titel: 'Series Volume', labels: ['Volume'], nurIn: /series/i },
    series_issn: { ids: ['edit-host-series-issn', 'edit-host-series-titleinfo-issn', 'edit-series-issn'], titel: 'Series ISSN', labels: ['ISSN'], nurIn: /series/i },
    publisher: { ids: ['edit-host-origininfo1-0-publisher', 'edit-host-origininfo-0-publisher', 'edit-origininfo-publisher'], titel: 'Publisher', labels: ['Publisher'] },
    publication_place: { ids: ['edit-host-origininfo1-0-place', 'edit-host-origininfo-0-place', 'edit-origininfo-place'], titel: 'Publication Place', labels: ['Publication Place'] },
    edition: { ids: ['edit-host-origininfo1-0-edition'], titel: 'Edition', labels: ['Edition'] },
    isbn: { ids: ['edit-identifiers-isbn'], titel: 'ISBN', labels: ['ISBN'] },
    report_number: { ids: ['edit-identifiers-reportnbr'], titel: 'Report Number', labels: ['Report Number'] },
    sponsor: { ids: ['edit-sponsor'], titel: 'Sponsoring Organization', labels: ['Sponsoring Organization'] },
    academic_title: { ids: ['edit-acatitle'], titel: 'Academic Title', labels: ['Academic title'] },
    degree_granting_institution: { ids: ['edit-deggraninst'], titel: 'Degree Granting Institution', labels: ['Degree Granting Institution'] },
    year: { ids: ['edit-origininfodate-0-dateissued', 'edit-origininfo-dateissued', 'edit-dateissued'], titel: 'Publication Year', labels: ['Publication Year'] }
};
// Reihenfolge im Popup und beim Eintragen (Language wird dabei gesondert angezeigt)
const PDF_FELD_REIHENFOLGE = ['language', 'volume', 'issue', 'container_title', 'conference_name', 'conference_place', 'conference_date', 'series_title',
    'series_volume', 'series_issn', 'publisher', 'publication_place', 'edition', 'isbn', 'report_number', 'sponsor', 'academic_title', 'degree_granting_institution', 'year'];
const PDF_SEITEN_IDS = { start: 'edit-host-part-pages-start', end: 'edit-host-part-pages-end' };

// Beschriftungstext eines Labels ohne Pflichtstern, Tooltips und Unterelemente
function pdfLabelText(label) {
    const eigener = Array.from(label.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent).join(' ');
    return eigener.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
}

// Rueckfall, wenn die bekannten IDs im Formular fehlen (z.B. PSI nutzt teils
// andere Namen): ein Feld ueber die Beschriftung finden. Der Treffer muss
// eindeutig sein; mit nurIn/nichtIn laesst sich nach der Fieldset-Ueberschrift
// unterscheiden ("Volume" der Zeitschrift gegen "Volume" der Serie).
function pdfFeldPerBeschriftung(spec) {
    const treffer = [];
    document.querySelectorAll('label').forEach(label => {
        if (label.closest('#dora-haiku-popup, #dora-ki-panel, .dora-handbuch-kasten')) return;
        const text = pdfLabelText(label);
        if (!spec.labels.some(l => l.toLowerCase() === text.toLowerCase())) return;

        let el = label.htmlFor ? document.getElementById(label.htmlFor) : null;
        if (!el) {
            const huelle = label.closest('.form-item');
            el = huelle && huelle.querySelector('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea, select');
        }
        if (!el || el.disabled || el.type === 'hidden') return;

        const set = el.closest('fieldset');
        const legende = set && set.querySelector(':scope > legend');
        const kontext = legende ? legende.textContent : '';
        if (spec.nurIn && !spec.nurIn.test(kontext)) return;
        if (spec.nichtIn && spec.nichtIn.test(kontext)) return;
        if (treffer.indexOf(el) === -1) treffer.push(el);
    });
    return treffer.length === 1 ? treffer[0] : null;
}

function pdfFeldElement(schluessel) {
    const spec = PDF_FELDER[schluessel];
    if (!spec) return null;
    for (const id of spec.ids) {
        const el = document.getElementById(id);
        if (el) return el;
    }
    return spec.labels ? pdfFeldPerBeschriftung(spec) : null;
}

// Start-/End-Page und das einzelne Pages-Feld (Berichte, Abschlussarbeiten)
function pdfSeitenElement(art) {
    const el = document.getElementById(PDF_SEITEN_IDS[art]);
    if (el) return el;
    return pdfFeldPerBeschriftung({ labels: [art === 'start' ? 'Start Page' : 'End Page'] });
}

function pdfGesamtSeitenElement() {
    const el = document.getElementById('edit-pages');
    if (el) return el;
    const kandidat = pdfFeldPerBeschriftung({ labels: ['Pages'] });
    return kandidat && kandidat.tagName !== 'SELECT' ? kandidat : null;
}

function pdfVergleichText(t) {
    return String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

// Aktueller Wert eines Feldes als Anzeigetext (bei Auswahlfeldern der Optionstext)
function pdfFeldAnzeige(el) {
    if (!el) return '';
    if (el.tagName === 'SELECT') {
        const opt = el.options[el.selectedIndex];
        return el.value ? (opt ? opt.textContent.trim() : el.value) : '';
    }
    return (el.value || '').trim();
}

function setzePdfFeld(el, wert) {
    if (!el || wert === null || wert === undefined || wert === '') return false;
    if (el.tagName === 'SELECT') {
        const opt = Array.from(el.options).find(o => o.value === wert || o.textContent.trim() === wert);
        if (!opt) return false;
        el.value = opt.value;
    } else {
        el.value = wert;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
}

// Seitenangabe nach den DORA-Regeln: Start und End Page laut gedruckter Zaehlung,
// sonst "Artikelnummer (N pp.)", sonst nur die Seitenzahl "(N pp.)".
function seitenVorschlag(data) {
    const n = data.page_count;
    const von = data.first_page, bis = data.last_page, an = data.article_number;
    if (von && bis && von !== bis) return { start: von, end: bis, anzeige: `${von}–${bis}` };
    if (an) {
        const start = n ? `${an} (${n} pp.)` : an;
        return { start: start, end: '', anzeige: start };
    }
    if (von && von === bis) return { start: von, end: '', anzeige: von + ' (eine Seite)' };
    if (n) return { start: `(${n} pp.)`, end: '', anzeige: `(${n} pp.)`, nurAnzahl: true };
    return null;
}

const TITEL_FELD_ID = 'edit-titleinfo-title-text-format-value';
const TITEL_ERLAUBTE_TAGS = ['SUB', 'SUP', 'EM', 'U', 'BR'];

// Aktueller Titel im Formular als reiner Text (leer, wenn keiner eingetragen ist)
function leseTitelImFormular() {
    const feld = document.getElementById(TITEL_FELD_ID);
    if (!feld) return null;
    const cke = document.getElementById('cke_' + TITEL_FELD_ID);
    const iframe = cke && cke.querySelector('iframe');
    if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
        return (iframe.contentDocument.body.textContent || '').trim();
    }
    const doc = new DOMParser().parseFromString(feld.value || '', 'text/html');
    return (doc.body.textContent || '').trim();
}

// Titel mit den im DORA-Titelfeld erlaubten Auszeichnungen (Tief-/Hochstellung,
// Kursiv, Unterstrichen) ins Formular schreiben. Alles andere wird auf den Text
// reduziert; der Titel kommt vom Modell und wird nicht ungeprueft als HTML gesetzt.
function setzeTitelImFormular(html) {
    const feld = document.getElementById(TITEL_FELD_ID);
    if (!feld || !html) return false;

    const quelle = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html').body;
    const bauen = (von, ziel, ziel_doc) => {
        von.childNodes.forEach(k => {
            if (k.nodeType === 3) ziel.appendChild(ziel_doc.createTextNode(k.textContent));
            else if (k.nodeType === 1) {
                if (k.tagName === 'SCRIPT' || k.tagName === 'STYLE') return;
                if (TITEL_ERLAUBTE_TAGS.indexOf(k.tagName) !== -1) {
                    const el = ziel_doc.createElement(k.tagName.toLowerCase());
                    bauen(k, el, ziel_doc);
                    ziel.appendChild(el);
                } else bauen(k, ziel, ziel_doc);
            }
        });
    };

    const cke = document.getElementById('cke_' + TITEL_FELD_ID);
    const iframe = cke && cke.querySelector('iframe');
    if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
        const body = iframe.contentDocument.body;
        body.replaceChildren();
        bauen(quelle, body, iframe.contentDocument);
        return true;
    }
    const huelle = document.createElement('div');
    bauen(quelle, huelle, document);
    feld.value = huelle.innerHTML;
    feld.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
}

const ABSTRACT_FELD_ID = 'edit-abstract0-abstract-text-format-value';

// Abstract ins Formular schreiben - mit CKEditor oder als einfaches Textfeld
function setzeAbstractImFormular(text) {
    const abstractEl = document.getElementById(ABSTRACT_FELD_ID);
    if (!abstractEl || !text) return false;
    const sauber = text.trim();

    // Check if CKEditor is active
    const cke = document.getElementById('cke_' + ABSTRACT_FELD_ID);
    if (cke) {
        const iframe = cke.querySelector('iframe');
        if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
            // Use DOM manipulation for safe paragraph insertion
            const body = iframe.contentDocument.body;
            body.replaceChildren();
            sauber.split(/\n\n+/).forEach((para, idx) => {
                if (idx > 0) body.appendChild(iframe.contentDocument.createElement('br'));
                body.appendChild(iframe.contentDocument.createTextNode(para));
            });
            return true;
        }
        return false;
    }
    abstractEl.value = sauber;
    abstractEl.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
}

// Aktueller Abstract-Text im Formular (leer, wenn keiner eingetragen ist)
function leseAbstractImFormular() {
    const abstractEl = document.getElementById(ABSTRACT_FELD_ID);
    if (!abstractEl) return null;
    const cke = document.getElementById('cke_' + ABSTRACT_FELD_ID);
    const iframe = cke && cke.querySelector('iframe');
    if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
        return (iframe.contentDocument.body.textContent || '').trim();
    }
    return (abstractEl.value || '').trim();
}

function fillFormFromPdfData(data) {
    let msg = "Daten wurden übernommen.\n";

    // 1. Page Count
    if (data.page_count) {
        const startPageEl = document.getElementById('edit-host-part-pages-start') || document.querySelector('input[name$="[pages][start]"]');
        const endPageEl = document.getElementById('edit-host-part-pages-end') || document.querySelector('input[name$="[pages][end]"]');

        if (startPageEl && endPageEl) {
            const startVal = startPageEl.value.trim();
            const endVal = endPageEl.value.trim();

            // Only if End Page is empty
            if (!endVal) {
                // Check if already has (XX pp.)
                if (!startVal.includes('(')) {
                    const newVal = startVal ? `${startVal} (${data.page_count} pp.)` : `(${data.page_count} pp.)`;
                    startPageEl.value = newVal;
                    startPageEl.dispatchEvent(new Event('input', { bubbles: true }));
                    msg += `- Start Page aktualisiert: ${newVal}\n`;
                }
            }
        }
    }

    // 0. Einfache Felder aus dem Popup (nur die angehakten kommen hier an)
    if (data.pages) {
        const st = pdfSeitenElement('start');
        const en = pdfSeitenElement('end');
        if (st && setzePdfFeld(st, data.pages.start)) msg += '- Start Page: ' + data.pages.start + '\n';
        if (en) {
            if (data.pages.end) setzePdfFeld(en, data.pages.end);
            else if (en.value) { en.value = ''; en.dispatchEvent(new Event('input', { bubbles: true })); }
        }
    }
    if (data.pages_total && setzePdfFeld(pdfGesamtSeitenElement(), data.pages_total)) msg += '- Pages: ' + data.pages_total + '\n';
    PDF_FELD_REIHENFOLGE.forEach(k => {
        if (data[k] && setzePdfFeld(pdfFeldElement(k), data[k])) msg += '- ' + PDF_FELDER[k].titel + ' übernommen.\n';
    });

    // 1a. Titel: nur wenn das Formular noch keinen hat
    if (data.title_dora && !leseTitelImFormular() && setzeTitelImFormular(data.title_dora)) {
        msg += '- Titel übernommen.\n';
    }

    // 1b. Abstract
    if (data.abstract && setzeAbstractImFormular(data.abstract)) {
        msg += '- Abstract übernommen.\n';
    }

    // 2. Keywords
    if (data.keywords && data.keywords.length > 0) {
        // Add to Keyword Manager if available
        const list = document.getElementById('dora-keyword-list');
        if (list) {
            data.keywords.forEach(kw => {
                // Clean up newlines/spaces from PDF extraction
                const cleanKw = kw.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
                // Check if already exists
                const exists = Array.from(list.querySelectorAll('input')).some(i => i.value.toLowerCase() === cleanKw.toLowerCase());
                if (!exists) {
                    const li = createEl('li', 'dora-keyword-item');
                    li.setAttribute('draggable', 'true');

                    const inputField = createEl('input', 'dora-keyword-input');
                    inputField.type = 'text';
                    inputField.value = formatKeyword(cleanKw);
                    // Hausschreibweise aus DORA nachziehen, sobald sie da ist
                    keywordSchreibweiseNachziehen(inputField, cleanKw);

                    const handle = createEl('span', 'dora-drag-handle', '☰');

                    li.appendChild(inputField);
                    li.appendChild(handle);

                    // Bind events
                    const topicContainer = findKeywordContainer();
                    if (topicContainer) bindItemEvents(li, topicContainer);

                    list.appendChild(li);
                }
            });
            // Sync back
            const topicContainer = findKeywordContainer();
            if (topicContainer) {
                syncKeywordsBackToDora(topicContainer);
                msg += `- ${data.keywords.length} Keywords hinzugefügt.\n`;
            }
        } else {
            dhLog("Keywords found but Manager not ready:", data.keywords);
        }
    }

    // Optional: Show success message or just rely on visual update
    // alert(msg);
}

function showLoadingBox() {
    let box = createFloatingBox();
    box.replaceChildren(); // Clear old content
    const msg = createEl('div', '', '⏳ Metadaten werden abgerufen...');
    msg.style.cssText = 'text-align:center; color:#666; padding:20px; font-family:sans-serif;';
    box.appendChild(msg);
}

function renderErrorBox(msgText) {
    let box = createFloatingBox();
    box.replaceChildren();
    box.dataset.doraMinimiert = 'nein'; // Inhalt ist neu, Zustand kommt unten
    box.style.borderLeft = '5px solid #e53e3e';

    const msgDiv = createEl('div', '', `❌ Fehler: ${msgText}`);
    msgDiv.style.cssText = 'color:#e53e3e; padding:10px 46px 10px 10px; font-weight:bold; '
        + 'font-family:sans-serif; white-space: pre-wrap;';

    box.appendChild(erzeugeBoxSteuerung(box, null, 'DORA Helper – Fehler'));
    box.appendChild(msgDiv);

    if (ergebnisBoxMinimiert) minimiereBox(box, 'DORA Helper – Fehler');
}

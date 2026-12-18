// content_funding.js - Dora Lib4ri Helper: Funding-Verknuepfung und Supplements
// Teil des Inhaltsskripts; Reihenfolge siehe manifest.json (content.js zuerst).

// =====================================================================
// PROJEKT- / FUNDING-VERKNUEPFUNG (Crossref + OpenAIRE -> DORA-Formular)
// ---------------------------------------------------------------------
// Scopus liefert Foerderangaben nur so gut, wie das Acknowledgement
// formuliert ist. Crossref (Verlagsangabe) und OpenAIRE (Projektregister
// von SNSF/EU) sind deutlich verlaesslicher und werden hier ueber die DOI
// abgefragt, mit dem Formularinhalt abgeglichen und auf Klick eingetragen.
// =====================================================================


// DOI aus dem Formular, sonst aus dem laufenden Abruf bzw. der Session
function getCurrentDoiForFunding() {
    const doiInput = document.getElementById('edit-identifiers-doi') || findField('DOI');
    const fromForm = doiInput && doiInput.value ? doiInput.value.trim() : '';
    if (fromForm) return fromForm;

    if (lastAutoFetchedDoi) return lastAutoFetchedDoi;

    const pidMatch = window.location.href.match(/islandora\/object\/([^/]+)/);
    const pid = pidMatch ? decodeURIComponent(pidMatch[1]) : 'ingest';
    return sessionStorage.getItem('dora_helper_current_doi_' + pid) || '';
}

function fundingLabelText(el) {
    let label = (el.labels && el.labels.length) ? el.labels[0] : null;
    if (!label) {
        const item = el.closest('.form-item');
        if (item) label = item.querySelector('label');
    }
    return label ? (label.textContent || '') : '';
}

// Container des Funding-Bereichs finden (ID/Klassen sind je nach Institut
// und Formularversion unterschiedlich, daher heuristisch statt hart kodiert)
function findFundingContainer() {
    const cached = document.querySelector('[data-dora-funding-container]');
    if (cached && document.body.contains(cached)) return cached;

    let container = null;

    // 1. Bekannte DORA-Struktur
    for (const selector of FUNDING_CONTAINER_SELECTORS) {
        const hit = document.querySelector(selector);
        if (hit) { container = hit; break; }
    }

    // 2. Ueber die Feldnamen des Funding-Bereichs zum umschliessenden Fieldpanel
    if (!container) {
        const anyField = document.querySelector('[name^="extension[funding_references]"], [id^="edit-extension-funding-references-"]');
        if (anyField) {
            let node = anyField.parentElement;
            while (node && node !== document.body) {
                if (node.querySelector('.islandora-form-fieldpanel-panel')) { container = node; break; }
                node = node.parentElement;
            }
            if (!container) container = anyField.closest('.form-item') || anyField.parentElement;
        }
    }

    // 3. Heuristik fuer abweichende Formularversionen
    const candidates = container ? [] : Array.from(document.querySelectorAll('input:not([type="hidden"]), select, textarea'))
        .filter(el => FUNDING_FIELD_HINT.test(`${el.name || ''} ${el.id || ''}`));

    if (!container && candidates.length) {
        let node = candidates[0].parentElement;
        while (node && node !== document.body) {
            const covered = candidates.filter(c => node.contains(c)).length;
            // Der Wrapper muss das gesamte Fieldpanel umfassen, nicht nur eine
            // einzelne Zeile - sonst fehlt der "Add"-Button beim Anlegen.
            const isWrapper = !!node.querySelector('.islandora-form-fieldpanel-panel')
                || node.matches('fieldset')
                || (node.matches('.form-item') && !!node.querySelector('table'));
            if (covered === candidates.length && isWrapper) { container = node; break; }
            node = node.parentElement;
        }
        if (!container) container = candidates[0].closest('.form-item, fieldset') || candidates[0].parentElement;
    }

    if (!container) {
        // Fallback: ueber Beschriftungen
        const labels = Array.from(document.querySelectorAll('label, legend, .fieldset-legend, summary'));
        const hit = labels.find(l => /funding|f(ö|oe)rder|grant|award/i.test(l.textContent || ''));
        if (hit) container = hit.closest('.form-item, fieldset, .islandora-form-fieldpanel') || hit.parentElement;
    }

    if (container) container.setAttribute('data-dora-funding-container', '1');
    return container;
}

function getFundingPanes(container) {
    if (!container) return [];
    let panes = Array.from(container.querySelectorAll('.islandora-form-fieldpanel-pane'));
    if (panes.length === 0) panes = Array.from(container.querySelectorAll('table tbody tr:not(.tabledrag-hide)'));
    if (panes.length === 0) panes = [container]; // Einzelzeiliges Formular
    return panes;
}

// Ordnet die Felder einer Zeile den MODS-Rollen zu (greedy, spezifisch zuerst)
function resolveFundingInputs(pane) {
    const inputs = Array.from(pane.querySelectorAll('input:not([type="submit"]):not([type="checkbox"]):not([disabled]), select, textarea'))
        .filter(el => !el.classList.contains('autocomplete')); // Drupals Hilfsfeld mit der Autocomplete-URL
    const scored = [];

    inputs.forEach(el => {
        const haystack = `${el.name || ''} ${el.id || ''} ${fundingLabelText(el)}`;
        Object.keys(FUNDING_ROLE_PATTERNS).forEach(role => {
            // Versteckte Felder nur fuer den Funder Identifier zulassen
            if (el.type === 'hidden' && role !== 'funderIdentifier') return;
            FUNDING_ROLE_PATTERNS[role].forEach((re, rank) => {
                if (re.test(haystack)) scored.push({ el, role, rank });
            });
        });
    });

    scored.sort((a, b) => a.rank - b.rank);

    const result = {};
    const usedEls = new Set();
    scored.forEach(s => {
        if (result[s.role] || usedEls.has(s.el)) return;
        result[s.role] = s.el;
        usedEls.add(s.el);
    });
    return result;
}

function setFundingValue(el, value) {
    if (!el || value === null || value === undefined || value === '') return false;
    if (el.tagName === 'SELECT') {
        const option = Array.from(el.options).find(o =>
            o.value === value || (o.textContent || '').trim() === value);
        if (!option) return false;
        el.value = option.value;
    } else {
        el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
}

// Bereits im Formular erfasste Foerderungen auslesen
function readExistingFunding() {
    const container = findFundingContainer();
    if (!container) return [];

    return getFundingPanes(container).map(pane => {
        const fields = resolveFundingInputs(pane);
        const value = role => (fields[role] && fields[role].value ? fields[role].value.trim() : '');
        return {
            pane: pane,
            fields: fields,
            awardNumber: value('awardNumber'),
            awardTitle: value('awardTitle'),
            funderName: value('funderName'),
            fundingStream: value('fundingStream'),
            isEmpty: !value('awardNumber') && !value('awardTitle') && !value('funderName')
        };
    });
}

// Vergleichsschluessel: im Formular steht die Nummer teils in Rohform
// ("200021E_203578"), in DORA/OpenAIRE aber immer als nackter Code ("203578").
function normalizeAwardNumberForKey(awardNumber) {
    const raw = String(awardNumber || '');
    const groups = raw.match(/\d+/g) || [];
    const long = groups.filter(g => g.length >= 5);
    if (long.length) return long[long.length - 1];
    return groups.join('');
}

function fundingKey(funderName, awardNumber) {
    return `${(funderName || '').toLowerCase().slice(0, 12)}::${normalizeAwardNumberForKey(awardNumber)}`;
}

// Traegt einen Vorschlag ins Formular ein (leere Zeile nutzen, sonst anlegen)
// Schreibt ein Feld und prueft nach, ob der Wert stehen geblieben ist.
// Das Award-Title-Feld haengt an einem Autocomplete-Widget, das Werte
// ausserhalb seines Vokabulars beim change-Event wieder verwirft.
async function writeFundingField(el, value) {
    if (!el) return 'missing';
    if (value === null || value === undefined || value === '') return 'empty';

    const matches = () => {
        if (el.tagName === 'SELECT') {
            const option = Array.from(el.options).find(o => o.value === el.value);
            return !!option && (el.value === value || (option.textContent || '').trim() === value);
        }
        return el.value === value;
    };

    if (!setFundingValue(el, value)) return 'no-option';
    await new Promise(r => setTimeout(r, 120));
    if (matches()) return 'ok';

    // Zweiter Versuch ohne change-Event
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 120));
    if (matches()) return 'repaired';

    // Letzter Versuch ganz ohne Events
    el.value = value;
    await new Promise(r => setTimeout(r, 120));
    return matches() ? 'repaired-silent' : 'rejected';
}

async function applyFundingItem(item) {
    let container = findFundingContainer();
    if (!container) throw new Error('Funding-Bereich im Formular nicht gefunden.');

    // Beleg holen, dass DORA das Projekt kennt (Auswahlliste oder Bestand).
    const vocabulary = item.doraEntry !== undefined ? item.doraEntry : await lookupDoraFundingEntry(item);
    item.doraEntry = vocabulary;

    const canonical = fundingCanonicalValues(item);
    if (!canonical) {
        // Ohne Beleg wird nichts geschrieben - das Titelfeld akzeptiert nur
        // bekannte Projekte, Teilzeilen waeren unbrauchbar.
        return {
            blocked: vocabulary ? 'not-in-vocabulary' : 'check-failed',
            vocabulary: vocabulary, written: [], skipped: [], results: {}
        };
    }

    let rows = readExistingFunding();
    let target = rows.find(r => r.isEmpty);

    if (!target) {
        await addMissingRows(() => findFundingContainer(), rows.length + 1);
        rows = readExistingFunding();
        target = rows.find(r => r.isEmpty) || rows[rows.length - 1];
    }
    if (!target) throw new Error('Keine Zeile zum Befuellen gefunden.');

    const results = {};
    const write = async (role, value) => {
        results[role] = target.fields[role]
            ? await writeFundingField(target.fields[role], value)
            : 'missing';
    };

    // Reihenfolge: Der Funder steuert Stream-Auswahl und Autocomplete-Liste
    await write('funderName', item.funderName);
    await new Promise(r => setTimeout(r, 120));

    await write('fundingStream', (canonical && canonical.stream) || item.fundingStream);
    await write('awardTitle', (canonical && canonical.title) || item.awardTitle);

    // award_number ist readonly (wird sonst durch die Autocomplete-Auswahl
    // gefuellt); per Skript gesetzte Werte werden trotzdem mit abgeschickt.
    await write('awardNumber', (canonical && canonical.number) || item.awardNumber);
    await write('funderIdentifier', item.funderIdentifier);

    // Nachkontrolle: Formular-JS kann Felder verzoegert zuruecksetzen
    await new Promise(r => setTimeout(r, 350));
    const recheck = {
        funderName: item.funderName,
        fundingStream: (canonical && canonical.stream) || item.fundingStream,
        awardTitle: (canonical && canonical.title) || item.awardTitle,
        awardNumber: (canonical && canonical.number) || item.awardNumber,
        funderIdentifier: item.funderIdentifier
    };
    for (const role of Object.keys(recheck)) {
        const el = target.fields[role];
        const value = recheck[role];
        if (!el || !value || results[role] === 'missing' || results[role] === 'empty') continue;
        if (el.value !== value && !(el.tagName === 'SELECT' && el.value === value)) {
            const status = await writeFundingField(el, value);
            results[role] = status === 'ok' ? 'repaired' : status;
        }
    }

    const written = Object.keys(results).filter(r => /^(ok|repaired)/.test(results[r]));
    const skipped = Object.keys(results).filter(r => results[r] === 'missing' || results[r] === 'no-option' || results[r] === 'rejected');

    dhLog('DORA Helper: Funding eingetragen', item.awardNumber, results);

    return { written, skipped, results, vocabulary: vocabulary };
}
// Mögliche Basis-URLs des Autocomplete-Callbacks, in der Reihenfolge des
// Vertrauens: die URL aus dem Formular, danach die aus dem Seitenpfad
// abgeleitete. Beide werden probiert, falls die erste nichts liefert.
function fundingAutocompleteBaseUrls() {
    const urls = [];
    // Was schon einmal funktioniert hat, zuerst - spart die Fehlversuche
    if (fundingAutocompleteBaseWorking) urls.push(fundingAutocompleteBaseWorking);

    const helper = document.querySelector('input.autocomplete[id*="award-title-autocomplete"]');
    if (helper && helper.value) {
        const ausFormular = helper.value.replace(/\/\d+\/?$/, '/0');
        if (!urls.includes(ausFormular)) urls.push(ausFormular);
    }

    const derived = `${getDoraBaseUrl()}/islandora/funding/autocomplete/atitle/0`;
    if (!urls.includes(derived)) urls.push(derived);

    return urls;
}

// null  = Abfrage nicht moeglich/fehlgeschlagen
// found:false = Vokabular kennt die Nummer nicht
// Holt die Autocomplete-Antwort: zuerst direkt aus dem Seitenkontext (gleiche
// Origin und Session wie das Formular selbst), danach ueber den Hintergrund-
// dienst. Gibt null zurueck, wenn beide Wege scheitern.
async function fetchFundingAutocomplete(url) {
    try {
        const res = await fetch(url, { credentials: 'same-origin', cache: 'no-cache' });
        if (res.ok) {
            const text = await res.text();
            try {
                return JSON.parse(text);
            } catch (e) {
                console.warn('DORA Helper: Funding-Autocomplete lieferte kein JSON', url, text.slice(0, 120));
            }
        } else {
            console.warn('DORA Helper: Funding-Autocomplete HTTP ' + res.status, url);
        }
    } catch (e) {
        console.warn('DORA Helper: Funding-Autocomplete direkt fehlgeschlagen', e.message, url);
    }

    return new Promise(resolve => {
        const timeout = setTimeout(() => {
            console.warn('DORA Helper: Funding-Autocomplete Timeout (Hintergrunddienst)', url);
            resolve(null);
        }, 8000);
        chrome.runtime.sendMessage({ action: 'searchAutocomplete', url: url }, (response) => {
            clearTimeout(timeout);
            if (!response || !response.success) {
                console.warn('DORA Helper: Funding-Autocomplete über Hintergrunddienst fehlgeschlagen',
                    (response && response.error) || 'keine Antwort', url);
                return resolve(null);
            }
            resolve(response.data);
        });
    });
}

async function lookupDoraFundingEntry(item) {
    const number = String(item.awardNumber || '').trim();
    if (!number) return null;

    // 1. Zwischenspeicher: dieselbe Projektnummer taucht über viele Datensätze
    //    hinweg auf (NCCR, CMS-Publikationen ...). Das spart DORA die Anfrage.
    const speicherSchluessel = `${item.funderKey || '?'}::${number}`;
    const speicher = await vocabStoreLaden();
    const gemerkt = speicher[speicherSchluessel];
    if (gemerkt) {
        const gueltigkeit = (gemerkt.wert && gemerkt.wert.found) ? VOCAB_STORE_TTL : VOCAB_STORE_TTL_NEGATIV;
        if ((Date.now() - (gemerkt.zeit || 0)) < gueltigkeit) return gemerkt.wert;
    }

    // 2. Abfrage: Nummer zuerst; das Akronym nur, wenn die Liste leer blieb
    const terms = [number];
    if (item.acronym) terms.push(item.acronym);

    let keys = null;
    let url = '';
    let reachable = false;

    outer:
    for (const base of fundingAutocompleteBaseUrls()) {
        for (const term of terms) {
            url = `${base.replace(/\/$/, '')}/${encodeURIComponent(term)}`;
            const data = await fetchFundingAutocomplete(url);
            if (data === null || data === undefined || typeof data !== 'object') continue;

            reachable = true;
            const found = Array.isArray(data) ? data.map(String) : Object.keys(data);
            if (found.some(k => String(k).split('||')[0].trim() === number)) {
                keys = found;
                fundingAutocompleteBaseWorking = base;   // diese URL liefert
                break outer;
            }
            if (keys === null) keys = found;
            // Antwortete der Endpunkt mit Einträgen, ist die Nummer dort schlicht
            // nicht enthalten - dann bringt ein zweiter Suchbegriff nichts.
            if (found.length) break;
        }
    }

    // Diagnose fuer die Anzeige: was wurde abgefragt, was kam zurueck
    const debug = { url: url, count: keys ? keys.length : 0, sample: (keys || []).slice(0, 3).map(k => String(k).slice(0, 80)) };

    if (!reachable) return null;
    if (keys === null) keys = [];

    // Leere Antwort = Nummer ist im Vokabular nicht vorhanden
    if (keys.length === 0) {
        console.warn('DORA Helper: Funding-Autocomplete lieferte keine Treffer für ' + number, url);
        const ergebnis = { found: false, candidates: 0, debug: debug };
        vocabStoreSchreiben(speicherSchluessel, ergebnis);
        return ergebnis;
    }

    const parsed = keys.map(k => k.split('||')).filter(p => p.length >= 2);
    if (parsed.length === 0) {
        console.warn('DORA Helper: Funding-Autocomplete in unbekanntem Format', keys.slice(0, 3));
        return null;
    }

    const sameNumber = parsed.filter(p => p[0].trim() === number);
    if (!sameNumber.length) {
        console.warn(`DORA Helper: ${number} nicht in der Autocomplete-Antwort`, url,
            keys.slice(0, 3).map(k => k.slice(0, 60)));
        const ergebnis = { found: false, candidates: keys.length, debug: debug };
        vocabStoreSchreiben(speicherSchluessel, ergebnis);
        return ergebnis;
    }

    // Nummernkreise von SNSF und FP7 überlappen (SNSF 236711 vs. FP7-Projekt
    // 236711). Der Eintrag muss deshalb auch zum Foerderer passen.
    const expected = item.funderKey === 'SNSF' ? ['3'] : ['1', '2', '4'];
    const hit = sameNumber.find(p => expected.includes((p[2] || '').trim()));

    if (!hit) {
        const other = sameNumber[0];
        const otherStream = DORA_FUNDING_STREAM_BY_INDEX[(other[2] || '').trim()] || 'unbekanntes Programm';
        console.warn(`DORA Helper: ${number} steht in DORAs Liste als ${otherStream}, gesucht war ${item.funderName}`);
        return { found: false, wrongFunder: true, otherStream: otherStream, otherTitle: other[1].trim(), debug: debug };
    }

    const streamIndex = (hit[2] || '').trim();
    const ergebnis = {
        found: true,
        number: hit[0].trim(),
        title: hit[1].trim(),
        stream: DORA_FUNDING_STREAM_BY_INDEX[streamIndex] || null,
        streamIndex: streamIndex
    };
    vocabStoreSchreiben(speicherSchluessel, ergebnis);
    return ergebnis;
}

// Debug-Hilfe: Struktur des Funding-Bereichs in die Zwischenablage kopieren
function copyFundingStructure() {
    const container = findFundingContainer();
    if (!container) {
        const fieldsets = Array.from(document.querySelectorAll('fieldset legend, .form-item > label'))
            .map(l => (l.textContent || '').trim()).filter(Boolean).slice(0, 60);
        navigator.clipboard.writeText('KEIN FUNDING-CONTAINER GEFUNDEN\nVorhandene Beschriftungen:\n' + fieldsets.join('\n'));
        return false;
    }
    const skeleton = Array.from(container.querySelectorAll('input, select, textarea'))
        .map(el => `${el.tagName.toLowerCase()} name="${el.name || ''}" id="${el.id || ''}" type="${el.type || ''}" label="${fundingLabelText(el).trim()}"`)
        .join('\n');
    navigator.clipboard.writeText(`Container: ${container.id || container.className}\n${skeleton}`);
    return true;
}

// --- UI direkt am Funding-Feld des Formulars ---
// Das Panel haengt unter dem Funding-Fieldpanel, nicht in der Result-Box:
// dort steht es im Arbeitskontext und nimmt keinen Platz in der Box weg.
function injectFundingFormPanel() {
    const container = findFundingContainer();
    const doi = getCurrentDoiForFunding();

    // Diagnose: einmal pro Zustandswechsel melden, warum nichts erscheint
    const state = `${!!container}|${!!doi}`;
    if (fundingPanelLastState !== state) {
        fundingPanelLastState = state;
        if (!container) console.warn('DORA Helper: Funding-Panel - Funding-Bereich nicht gefunden (Selektoren: '
            + FUNDING_CONTAINER_SELECTORS.join(', ') + ')');
        else if (!doi) console.warn('DORA Helper: Funding-Panel - keine DOI im Formular gefunden.');
        else dhLog('DORA Helper: Funding-Panel wird eingehängt an', container);
    }

    if (!container || !doi) return;

    // Ausserhalb des einklappbaren Fieldpanels einhaengen, damit das Panel
    // auch bei zugeklapptem Funding-Bereich sichtbar bleibt.
    const anchor = container.closest('.islandora-form-fieldpanel-container') || container;
    const parent = anchor.parentNode;
    if (!parent) return;

    let panel = document.getElementById('dora-funding-panel');

    // Drupal-AJAX ersetzt den Funding-Bereich - dann neu einhaengen
    if (panel && panel.dataset.doi === doi && document.body.contains(panel)) {
        if (panel.previousElementSibling !== anchor) {
            parent.insertBefore(panel, anchor.nextSibling);
        }
        return;
    }
    if (panel) panel.remove();

    panel = createEl('div');
    panel.id = 'dora-funding-panel';
    panel.dataset.doi = doi;
    panel.style.cssText = 'margin:4px 0 10px 0; padding:4px 8px; border:1px solid #dee2e6; '
        + 'border-left:3px solid #0073e6; border-radius:3px; background:#f8f9fa; font-size:12px; line-height:1.3;';

    const header = createEl('div');
    header.style.cssText = 'display:flex; align-items:center; gap:6px; cursor:pointer;';

    const caret = createEl('span', '', '▾');
    caret.style.color = '#6c757d';
    const title = createEl('span', '', '🔗 Projekte aus Crossref & OpenAIRE');
    title.style.cssText = 'font-weight:bold; color:#495057;';
    const summary = createEl('span', '', 'wird abgefragt …');
    summary.style.color = '#6c757d';

    header.appendChild(caret);
    header.appendChild(title);
    header.appendChild(summary);
    panel.appendChild(header);

    const body = createEl('div');
    body.style.cssText = 'margin-top:4px;';
    panel.appendChild(body);

    header.addEventListener('click', () => {
        const hidden = body.style.display === 'none';
        body.style.display = hidden ? '' : 'none';
        caret.textContent = hidden ? '▾' : '▸';
    });

    // Direkt unter den Funding-Bereich haengen
    parent.insertBefore(panel, anchor.nextSibling);

    const draw = (data) => {
        const items = data.items || [];
        const total = items.length;
        const existingKeys = new Set(readExistingFunding().filter(r => !r.isEmpty)
            .map(r => fundingKey(r.funderName, r.awardNumber)));
        const notRecordable = items.filter(i => !isFundingItemRecordable(i)).length;
        const missing = items.filter(i => !existingKeys.has(fundingKey(i.funderName, i.awardNumber))
            && isFundingItemRecordable(i));

        if (total === 0) summary.textContent = 'keine SNSF-/EU-Projekte gefunden';
        else if (missing.length === 0) summary.textContent = notRecordable
            ? `${total} Projekt(e) – ${notRecordable} nicht eintragbar`
            : `${total} Projekt(e), alle bereits erfasst`;
        else summary.textContent = `${missing.length} von ${total} fehlen`
            + (notRecordable ? ` · ${notRecordable} nicht eintragbar` : '');
        summary.style.color = missing.length ? '#d69e2e' : '#28a745';

        // Fehlende Projekte deutlich hervorheben
        panel.style.background = missing.length ? '#fffbea' : '#f8f9fa';
        panel.style.borderLeftColor = missing.length ? '#d69e2e' : '#0073e6';

        // Ohne fehlende Projekte eingeklappt starten
        if (missing.length === 0) {
            body.style.display = 'none';
            caret.textContent = '▸';
        }

        renderFundingSuggestions(body, data);
    };

    // Erst DORAs Auswahlliste prüfen, dann zeichnen - sonst stimmen Zähler,
    // Buttons und Sammelaktion für die ersten Sekunden nicht.
    const render = (data) => {
        const items = data.items || [];
        const pending = items.filter(i => i.doraEntry === undefined);
        if (pending.length === 0) return draw(data);

        summary.textContent = 'DORA-Auswahlliste wird geprüft …';
        summary.style.color = '#6c757d';

        // Nacheinander abfragen: gleichzeitige Requests auf dieselbe
        // Drupal-Session behindern sich gegenseitig.
        (async () => {
            for (const item of pending) {
                item.doraEntry = await lookupDoraFundingEntry(item);
            }
            draw(data);
        })();
    };
    fundingPanelRender = render;

    if (cachedFundingSuggestions && cachedFundingSuggestions.doi === doi) {
        render(cachedFundingSuggestions.data);
        return;
    }

    body.textContent = 'Crossref & OpenAIRE werden abgefragt …';
    body.style.color = '#6c757d';

    chrome.runtime.sendMessage({ action: 'fetchFunding', doi: doi }, (response) => {
        body.style.color = '';
        if (!response || !response.success) {
            summary.textContent = 'Abfrage fehlgeschlagen';
            summary.style.color = '#e53e3e';
            body.textContent = (response && response.error) || 'keine Antwort vom Hintergrunddienst';
            return;
        }
        cachedFundingSuggestions = { doi: doi, data: response.data };
        render(response.data);
    });
}

// Werte, die tatsaechlich ins Formular geschrieben werden - und zugleich der
// Nachweis, dass DORA das Projekt kennt. Zwei gleichwertige Belege:
//   1. Treffer in der Funding-Auswahlliste (Autocomplete des Titelfelds)
//   2. Die Nummer ist im DORA-Bestand bereits mit diesem Foerderer in Gebrauch
// Ohne einen der beiden Belege wird nichts angeboten und nichts geschrieben.
function fundingCanonicalValues(item) {
    const entry = item.doraEntry;
    if (entry && entry.found) {
        return {
            source: 'vocabulary',
            number: entry.number,
            title: entry.title,
            stream: entry.stream || item.fundingStream
        };
    }
    if (item.doraOccurrences > 0 && item.awardTitle && item.fundingStream) {
        // Aus dem Produktivindex uebernommen (Hauskonvention der bestehenden Datensaetze)
        return {
            source: 'index',
            number: item.awardNumber,
            title: item.awardTitle,
            stream: item.fundingStream,
            occurrences: item.doraOccurrences
        };
    }
    return null;
}

// Zeigt auf Wunsch, was tatsaechlich abgefragt wurde und was zurueckkam -
// damit sich ein unerwartetes "nicht gefunden" ohne Konsole klaeren laesst.
function appendLookupDetails(container, debug) {
    const toggle = createEl('a', '', ' Details');
    toggle.href = '#';
    toggle.style.cssText = 'color:#0073e6; margin-left:4px;';

    const box = createEl('div');
    box.style.cssText = 'display:none; margin-top:3px; padding:4px 6px; background:#fff; '
        + 'border:1px solid #dee2e6; border-radius:3px; font-family:monospace; font-size:11px; '
        + 'white-space:pre-wrap; word-break:break-all; color:#495057;';
    const zeilen = ['Abfrage: ' + debug.url, 'Treffer in der Antwort: ' + debug.count];
    if (debug.sample && debug.sample.length) zeilen.push(...debug.sample);
    box.textContent = zeilen.join('\n');

    toggle.addEventListener('click', (e) => {
        e.preventDefault();
        const hidden = box.style.display === 'none';
        box.style.display = hidden ? 'block' : 'none';
        toggle.textContent = hidden ? ' Details ausblenden' : ' Details';
    });

    container.appendChild(toggle);
    container.appendChild(box);
}

function isFundingItemRecordable(item) {
    return !!fundingCanonicalValues(item);
}

function renderFundingSuggestions(body, data) {
    body.replaceChildren();
    body.style.color = '';

    const existing = readExistingFunding().filter(r => !r.isEmpty);
    const existingKeys = new Set(existing.map(r => fundingKey(r.funderName, r.awardNumber)));
    const containerFound = !!findFundingContainer();

    const items = data.items || [];
    const missing = items.filter(i => !existingKeys.has(fundingKey(i.funderName, i.awardNumber)) && isFundingItemRecordable(i));

    if (items.length === 0) {
        const none = createEl('div', '', existing.length
            ? `Keine Projekte in Crossref/OpenAIRE gefunden (${existing.length} im Datensatz).`
            : 'Keine verknüpften SNSF-/EU-Projekte in Crossref oder OpenAIRE gefunden.');
        none.style.color = '#6c757d';
        body.appendChild(none);
    }

    const rowsWrap = createEl('div');
    rowsWrap.style.cssText = 'display:flex; flex-direction:column; gap:3px;';

    items.forEach(item => {
        const isPresent = existingKeys.has(fundingKey(item.funderName, item.awardNumber));
        const entry = item.doraEntry;                 // undefined = noch nicht geprüft
        const canonical = fundingCanonicalValues(item);
        const recordable = !!canonical;
        const notInVocabulary = !recordable && !!(entry && entry.found === false);
        const checkFailed = !recordable && entry === null;

        const row = createEl('div');
        row.style.cssText = 'display:flex; align-items:flex-start; gap:4px; line-height:1.25;';

        const icon = createEl('span', '', isPresent ? '✅' : (recordable ? (item.confidence === 'high' ? '➕' : '❓') : '🚫'));
        row.appendChild(icon);

        const textWrap = createEl('div');
        textWrap.style.flex = '1';

        const stream = (canonical && canonical.stream) || item.fundingStream || (item.funderKey === 'SNSF' ? 'SNSF' : 'EC');
        const head = createEl('div', '', `${stream} ${item.awardNumber}`);
        head.style.fontWeight = 'bold';
        head.style.color = (isPresent || notInVocabulary) ? '#6c757d' : '#212529';
        textWrap.appendChild(head);

        const titleText = (canonical && canonical.title) || item.awardTitle;
        const titleLine = createEl('div', '', titleText || '(kein Projekttitel ermittelbar)');
        titleLine.style.color = notInVocabulary ? '#6c757d' : '#495057';
        if (!titleText) titleLine.style.color = '#d69e2e';
        textWrap.appendChild(titleLine);

        const meta = createEl('div', '', '');
        meta.style.cssText = 'color:#6c757d; font-size:0.95em;';
        const parts = [item.sources.join(' + ')];
        if (item.textMined) parts.push('nur Text-Mining');
        if (item.rawAwardNumbers && item.rawAwardNumbers.some(r => r !== item.awardNumber)) {
            parts.push('Crossref: ' + item.rawAwardNumbers.join(', '));
        }
        if (item.promotedFrom) parts.push(`Crossref nennt: „${item.promotedFrom}"`);
        if (item.doraOccurrences) parts.push(`${item.doraOccurrences}× in DORA`);
        meta.textContent = parts.join(' · ');
        textWrap.appendChild(meta);

        // Status gegenüber DORAs Funding-Auswahlliste
        const vocabLine = createEl('div', '');
        vocabLine.style.cssText = 'font-size:0.95em;';
        if (canonical && canonical.source === 'vocabulary') {
            vocabLine.textContent = '✓ In DORAs Funding-Auswahlliste';
            vocabLine.style.color = '#28a745';
        } else if (canonical) {
            // Beleg aus dem Produktivindex statt aus der Auswahlliste
            vocabLine.textContent = `✓ In DORA bereits verwendet (${canonical.occurrences} Datensätze)`
                + (entry && entry.found === false ? ' – nicht in der Auswahlliste, Werte aus dem Bestand' : '');
            vocabLine.style.color = '#28a745';
        } else if (notInVocabulary) {
            vocabLine.textContent = (entry && entry.wrongFunder)
                ? `🚫 In DORAs Auswahlliste gehört ${item.awardNumber} zu einem Projekt von ${entry.otherStream} – nicht eintragbar`
                : '🚫 Nicht in DORAs Funding-Auswahlliste – kann nicht eingetragen werden';
            vocabLine.style.color = '#6c757d';
            if (entry && entry.wrongFunder) vocabLine.title = entry.otherTitle;
            if (entry && entry.debug) appendLookupDetails(vocabLine, entry.debug);
        } else if (checkFailed) {
            vocabLine.style.color = '#d69e2e';
            vocabLine.appendChild(document.createTextNode('🚫 Abgleich mit DORAs Auswahlliste fehlgeschlagen – kein Eintrag möglich. '));
            const retry = createEl('a', '', 'erneut prüfen');
            retry.href = '#';
            retry.style.color = '#0073e6';
            retry.addEventListener('click', async (e) => {
                e.preventDefault();
                retry.textContent = 'prüfe …';
                item.doraEntry = await lookupDoraFundingEntry(item);
                const cached = cachedFundingSuggestions && cachedFundingSuggestions.data;
                if (fundingPanelRender && cached) fundingPanelRender(cached);
                else renderFundingSuggestions(body, { items: items, unsupported: data.unsupported, errors: data.errors });
            });
            vocabLine.appendChild(retry);
        }
        if (vocabLine.textContent) textWrap.appendChild(vocabLine);

        if (item.projectUrl) {
            const link = createEl('a', '', 'OpenAIRE ↗');
            link.href = item.projectUrl;
            link.target = '_blank';
            link.style.cssText = 'color:#0073e6; font-size:0.95em;';
            textWrap.appendChild(link);
        }

        row.appendChild(textWrap);

        if (!isPresent && recordable && containerFound) {
            const btn = createEl('button', 'dora-box-btn btn-secondary', 'Eintragen');
            btn.style.cssText = 'width:auto; padding:2px 6px; font-size:11px; flex:0 0 auto;';
            btn.addEventListener('click', async () => {
                btn.disabled = true;
                btn.textContent = '…';
                try {
                    const res = await applyFundingItem(item);

                    if (res.blocked) {
                        btn.remove();
                        icon.textContent = '🚫';
                        vocabLine.textContent = res.blocked === 'not-in-vocabulary'
                            ? '🚫 Nicht in DORAs Funding-Auswahlliste – kann nicht eingetragen werden'
                            : '🚫 Abgleich mit DORAs Auswahlliste fehlgeschlagen – kein Eintrag möglich';
                        vocabLine.style.color = '#d69e2e';
                        return;
                    }

                    btn.textContent = '✔';
                    icon.textContent = '✅';
                    head.style.color = '#6c757d';

                    // Felder, die das Formular verworfen oder nicht angeboten hat
                    const problems = Object.keys(res.results || {})
                        .filter(r => ['rejected', 'missing', 'no-option'].includes(res.results[r]));
                    if (problems.length) {
                        const warn = createEl('div', '', 'Vom Formular nicht übernommen: '
                            + problems.map(r => `${r} (${res.results[r]})`).join(', '));
                        warn.style.cssText = 'color:#d69e2e;';
                        textWrap.appendChild(warn);
                    }
                    if (!res.vocabulary) {
                        const warn = createEl('div', '', '⚠️ DORA-Auswahlliste nicht erreichbar – Titel aus OpenAIRE/Crossref eingetragen.');
                        warn.style.cssText = 'color:#d69e2e;';
                        textWrap.appendChild(warn);
                    }
                } catch (e) {
                    btn.disabled = false;
                    btn.textContent = 'Eintragen';
                    alert('Eintragen fehlgeschlagen: ' + e.message);
                }
            });
            row.appendChild(btn);
        }

        rowsWrap.appendChild(row);
    });

    body.appendChild(rowsWrap);

    // Sammel-Button nur fuer sichere, eintragbare Treffer
    const bulk = missing.filter(i => i.confidence === 'high' && i.complete);
    if (bulk.length > 1 && containerFound) {
        const allBtn = createEl('button', 'dora-box-btn btn-secondary', `Alle ${bulk.length} fehlenden eintragen`);
        allBtn.style.cssText = 'margin-top:4px; font-size:11px; padding:3px 6px;';
        allBtn.addEventListener('click', async () => {
            allBtn.disabled = true;
            allBtn.textContent = 'Wird eingetragen …';
            let ok = 0;
            for (const item of bulk) {
                try {
                    const res = await applyFundingItem(item);
                    if (!res.blocked) ok++;
                } catch (e) { console.warn('Funding-Eintrag fehlgeschlagen', e); }
            }
            allBtn.textContent = `${ok}/${bulk.length} eingetragen`;
            const cached = cachedFundingSuggestions && cachedFundingSuggestions.data;
            if (cached) {
                if (fundingPanelRender) fundingPanelRender(cached);
                else renderFundingSuggestions(body, cached);
            }
        });
        body.appendChild(allBtn);
    }

    if (!containerFound && missing.length) {
        const hint = createEl('div', '', '⚠️ Funding-Felder im Formular nicht erkannt – Eintragen nicht möglich.');
        hint.style.cssText = 'color:#d69e2e; margin-top:4px;';
        const dbg = createEl('button', 'dora-box-btn btn-secondary', 'Formularstruktur kopieren');
        dbg.style.cssText = 'margin-top:3px; font-size:11px; padding:2px 6px;';
        dbg.addEventListener('click', () => {
            dbg.textContent = copyFundingStructure() ? 'In Zwischenablage ✔' : 'Nichts gefunden – Labels kopiert';
        });
        body.appendChild(hint);
        body.appendChild(dbg);
    }

    if (data.unsupported && data.unsupported.length) {
        const note = createEl('div', '', 'Weitere Förderer (in DORA nicht erfasst): '
            + data.unsupported.map(u => u.name + (u.awards.length ? ` [${u.awards.join(', ')}]` : '')).join('; '));
        note.style.cssText = 'color:#6c757d; margin-top:4px; font-size:0.95em;';
        body.appendChild(note);
    }

    if (data.errors && data.errors.length) {
        const err = createEl('div', '', data.errors.join(' | '));
        err.style.cssText = 'color:#d69e2e; margin-top:3px;';
        body.appendChild(err);
    }
}


// =====================================================================
// SUPPLEMENTS: DATENPUBLIKATIONEN UND SUPPORTING INFORMATION
// ---------------------------------------------------------------------
// Zwei Quellen: die Metadaten (OpenAIRE/Crossref, via Hintergrunddienst)
// und die Verlagsseite, die im Browser des Nutzers mit dessen Sitzung
// gelesen wird - dort liegt die eigentliche Supporting Information.
// =====================================================================


function formatFileSize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
}

// Supplement-Links aus dem HTML der Verlagsseite lesen
function extractSupplementsFromHtml(html, baseUrl) {
    const gefunden = [];
    const gesehen = new Set();

    let doc;
    try {
        doc = new DOMParser().parseFromString(html, 'text/html');
    } catch (e) {
        return gefunden;
    }

    doc.querySelectorAll('a[href]').forEach(a => {
        const href = a.getAttribute('href') || '';
        const text = (a.textContent || '').replace(/\s+/g, ' ').trim();
        if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

        const trefferHref = SUPPLEMENT_TEXT_RE.test(href);
        const trefferText = SUPPLEMENT_TEXT_RE.test(text);
        const istRepo = SUPPLEMENT_REPO_RE.test(href);
        if ((!trefferHref && !trefferText && !istRepo) || SUPPLEMENT_SKIP_RE.test(href + ' ' + text)) return;

        // Supplements kommen auch ohne Dateiendung, etwa ACS mit
        // ".../article-supplement/3756100/pdf/nn5c08710_si_001/".
        const istDatei = SUPPLEMENT_EXT_RE.test(href) || SUPPLEMENT_EXT_RE.test(text)
            || /\/(pdf|download|file)s?\//i.test(href);

        let absolut;
        try {
            absolut = new URL(href, baseUrl).href;
        } catch (e) {
            return;
        }
        if (gesehen.has(absolut)) return;
        gesehen.add(absolut);

        // Endet der Pfad auf einen Schrägstrich, steckt der Name im letzten Segment
        const segmente = absolut.split('?')[0].split('/').filter(Boolean);
        const dateiname = decodeURIComponent(segmente[segmente.length - 1] || '');

        gefunden.push({
            source: 'Verlag',
            type: istRepo ? 'dataset' : 'file',
            title: (text && text.length > 2) ? text : (dateiname || 'Supplement'),
            url: absolut,
            fileName: istDatei ? dateiname : '',
            isFile: istDatei,
            istRepo: istRepo
        });
    });

    // Dateien zuerst
    gefunden.sort((a, b) => (b.isFile ? 1 : 0) - (a.isFile ? 1 : 0));

    // Verlage nennen dasselbe Supplement oft zweimal: als Datei und als
    // blossen DOI-Link (Beschriftung = die URL selbst). Dann genügt die Datei.
    const hatDatei = gefunden.some(g => g.isFile);
    const gefiltert = gefunden.filter(g =>
        g.isFile || !(hatDatei && /doi\.org/.test(g.url) && g.title.replace(/\s/g, '') === g.url));

    return gefiltert.slice(0, 12);
}

// Metadaten und Verlagsseite zusammenführen (pro DOI nur einmal)
function loadSupplements(doi, callback, erneutPruefen) {
    if (!doi) { callback({ items: [], geprueft: true }); return; }

    if (erneutPruefen) {
        supplementCacheEntfernen(doi);
        pruefeSupplements(doi, callback);
        return;
    }

    supplementCacheLesen(doi, (gespeichert) => {
        if (gespeichert) callback(gespeichert);
        else pruefeSupplements(doi, callback);
    });
}

function pruefeSupplements(doi, callback) {
    const ergebnis = { items: [], geprueft: false, quellen: { meta: false, verlag: 'offen' } };
    let offen = 2;

    const fertig = () => {
        if (--offen > 0) return;
        ergebnis.geprueft = true;
        supplementCacheSchreiben(doi, ergebnis);
        callback(ergebnis);
    };

    // 1. Datenpublikationen aus den Metadaten
    chrome.runtime.sendMessage({ action: 'fetchSupplements', doi: doi }, (response) => {
        if (response && response.success && response.data) {
            ergebnis.quellen.meta = true;
            (response.data.items || []).forEach(i => ergebnis.items.push(i));
        }
        fertig();
    });

    // 2. Supporting Information von der Verlagsseite
    chrome.runtime.sendMessage({ action: 'fetchHtml', url: `https://doi.org/${doi}` }, (response) => {
        const html = (response && response.data) || '';
        const gesperrt = !!response && response.success
            && (response.ok === false || SUPPLEMENT_BLOCK_RE.test(html.slice(0, 4000)));

        if (!response || !response.success) {
            ergebnis.quellen.verlag = 'fehler';
            console.warn('DORA Helper: Verlagsseite nicht abrufbar', (response && response.error) || 'keine Antwort');
        } else if (gesperrt) {
            ergebnis.quellen.verlag = 'gesperrt';
            console.warn(`DORA Helper: Verlagsseite blockiert den Abruf (HTTP ${response.status || '?'}) – Supporting Information kann nicht gelesen werden.`);
        } else {
            ergebnis.quellen.verlag = 'ok';
        }

        if (response && response.success && html && !gesperrt) {
            const basis = response.finalUrl || `https://doi.org/${doi}`;
            const gefunden = extractSupplementsFromHtml(response.data, basis)
                .filter(i => !ergebnis.items.some(x => x.url === i.url));
            gefunden.forEach(i => ergebnis.items.push(i));

            // Verlinkte Repositorien (figshare, Zenodo …) in Dateilisten auflösen
            const repoLinks = gefunden.filter(i => i.istRepo).slice(0, 4);
            if (!repoLinks.length) { fertig(); return; }

            let offeneRepos = repoLinks.length;
            repoLinks.forEach(item => {
                chrome.runtime.sendMessage({ action: 'resolveRepository', url: item.url }, (antwort) => {
                    if (antwort && antwort.success && antwort.data) {
                        if (antwort.data.repository) item.repository = antwort.data.repository;
                        if (antwort.data.title && item.title.length < 4) item.title = antwort.data.title;
                        if (antwort.data.license) item.license = antwort.data.license;
                        if ((antwort.data.files || []).length) item.files = antwort.data.files;
                    }
                    if (--offeneRepos === 0) fertig();
                });
            });
            return;
        }
        fertig();
    });
}

// --- Kompakte Schaltfläche mit ausklappbarer Liste ---
function createSupplementButton(doi, optionen) {
    const opt = optionen || {};
    const wrap = createEl('div');
    wrap.className = 'dora-supplement-wrap dora-aktion-zeile';
    wrap.style.position = 'relative';

    const btn = createEl('button', 'dora-box-btn btn-secondary');
    btn.type = 'button';
    btn.appendChild(createEl('span', '', '📎'));
    knopfBeschriftung(btn, 'Supplement …');
    btn.disabled = true;
    btn.title = 'Sucht Supporting Information und verknüpfte Datenpublikationen';
    wrap.appendChild(btn);

    const liste = createEl('div');
    liste.style.cssText = 'display:none; margin-top:4px; padding:6px 8px; background:#ffffff; '
        + 'border:1px solid #cbd5e0; border-radius:4px; box-shadow:0 4px 12px rgba(0,0,0,.12); '
        + 'font-size:12px; max-width:420px; max-height:260px; overflow:auto;';
    if (opt.floating) {
        liste.style.position = 'absolute';
        liste.style.zIndex = '10001';
        liste.style.right = '0';
        liste.style.minWidth = '320px';
    }
    wrap.appendChild(liste);

    btn.addEventListener('click', () => {
        if (btn.dataset.zustand === 'leer') { erneutPruefen(); return; }
        if (btn.dataset.zustand !== 'treffer') return;
        const zu = liste.style.display === 'none';
        liste.style.display = zu ? 'block' : 'none';
    });

    // Die Aussage lautet immer "Kein Supplement gefunden" - gefunden wurde
    // nämlich keines, aber ausgeschlossen ist damit nichts. Blieb die Prüfung
    // unvollständig (Verlagsseite gesperrt, Quelle stumm), sagt das ⚠ das
    // ausdrücklich. Beides ist im Formular und in der PDF-Verwaltung gleich.
    const zeigeErgebnis = (ergebnis) => {
        const items = (ergebnis && ergebnis.items) || [];
        const verlag = (ergebnis && ergebnis.quellen && ergebnis.quellen.verlag) || 'offen';
        const metaOk = !!(ergebnis && ergebnis.quellen && ergebnis.quellen.meta);

        btn.style.opacity = '';
        btn.style.borderColor = '';
        btn.style.color = '';

        if (!items.length) {
            btn.dataset.zustand = 'leer';
            btn.disabled = false;

            let grund = '';
            if (verlag === 'gesperrt') {
                grund = 'Crossref, OpenAIRE und figshare führen keines — und die Verlagsseite hat den Abruf blockiert. '
                    + 'Ob es Supporting Information gibt, ist damit offen: bitte auf der Artikelseite selbst nachsehen.';
            } else if (verlag === 'fehler') {
                grund = 'Crossref, OpenAIRE und figshare führen keines, und die Verlagsseite war nicht erreichbar. '
                    + 'Ob es Supporting Information gibt, ist damit offen.';
            } else if (!metaOk) {
                grund = 'Die Metadatenquellen haben nicht geantwortet; nur die Verlagsseite konnte geprüft werden.';
            }

            if (grund) {
                knopfBeschriftung(btn, 'Kein Supplement gefunden ⚠');
                btn.style.borderColor = '#d69e2e';
                btn.style.color = '#8a5a10';
                btn.title = 'Prüfung unvollständig. ' + grund + '\nKlicken für eine erneute Prüfung.';
            } else {
                knopfBeschriftung(btn, 'Kein Supplement gefunden');
                btn.style.opacity = '.6';
                btn.title = 'Geprüft: Crossref, OpenAIRE, figshare und die Verlagsseite verzeichnen keines. '
                    + 'Ein Blick auf die Artikelseite kann sich trotzdem lohnen.\nKlicken für eine erneute Prüfung.';
            }
            return;
        }

        btn.dataset.zustand = 'treffer';
        btn.disabled = false;
        knopfBeschriftung(btn, `${items.length} Supplement${items.length > 1 ? 's' : ''}`);
        btn.title = 'Anzeigen und herunterladen';
        btn.style.borderColor = '#2b6cb0';
        btn.style.color = '#2b6cb0';

        renderSupplementList(liste, items, verlag);
    };

    const erneutPruefen = () => {
        btn.dataset.zustand = 'laeuft';
        btn.disabled = true;
        knopfBeschriftung(btn, 'prüft erneut …');
        btn.title = 'Die Quellen werden noch einmal abgefragt';
        loadSupplements(doi, zeigeErgebnis, true);
    };

    loadSupplements(doi, zeigeErgebnis);

    return wrap;
}

function renderSupplementList(container, items, verlagStatus) {
    container.replaceChildren();

    if (verlagStatus === 'gesperrt' || verlagStatus === 'fehler') {
        const hinweis = createEl('div', '', verlagStatus === 'gesperrt'
            ? '⚠️ Die Verlagsseite hat den Abruf blockiert — dort kann weitere Supporting Information liegen.'
            : '⚠️ Die Verlagsseite war nicht erreichbar — dort kann weitere Supporting Information liegen.');
        hinweis.style.cssText = 'margin-bottom:5px; padding:4px 6px; background:#fdf3e3; color:#8a5a10; '
            + 'border-radius:3px; font-size:11px;';
        container.appendChild(hinweis);
    }

    items.forEach((item, index) => {
        const block = createEl('div');
        block.style.cssText = 'padding:5px 0;' + (index ? ' border-top:1px solid #edf2f7;' : '');

        const kopf = createEl('div');
        kopf.style.cssText = 'display:flex; gap:6px; align-items:baseline;';

        const herkunft = createEl('span', '', item.source === 'Verlag' ? 'Verlag' : (item.repository || item.source));
        herkunft.style.cssText = 'font-size:10px; text-transform:uppercase; letter-spacing:.04em; '
            + 'color:#4a5568; background:#edf2f7; border-radius:3px; padding:1px 5px; white-space:nowrap;';
        kopf.appendChild(herkunft);

        // Repositorien liefern Titel teils mit Zeilenumbruechen
        const beschriftung = String(item.title || item.fileName || item.url).replace(/\s+/g, ' ').trim();
        const link = createEl('a', '', beschriftung);
        link.href = item.url;
        link.target = '_blank';
        link.rel = 'noopener';
        link.style.cssText = 'color:#2b6cb0; text-decoration:none; word-break:break-word;';
        kopf.appendChild(link);
        block.appendChild(kopf);

        if (item.doi || item.license) {
            const zeile = createEl('div');
            zeile.style.cssText = 'display:flex; gap:6px; align-items:baseline; margin-left:2px;';

            if (item.doi) {
                const doiText = createEl('span', '', item.doi);
                doiText.style.cssText = 'font-family:monospace; font-size:10.5px; color:#718096;';
                zeile.appendChild(doiText);
            }

            if (item.license && item.license.name) {
                const lizenz = item.license.url ? createEl('a', '', item.license.name) : createEl('span', '', item.license.name);
                if (item.license.url) {
                    lizenz.href = item.license.url;
                    lizenz.target = '_blank';
                    lizenz.rel = 'noopener';
                }
                lizenz.title = 'Lizenz der Datenpublikation';
                lizenz.style.cssText = 'font-size:10px; padding:1px 5px; border-radius:3px; white-space:nowrap; '
                    + 'text-decoration:none; background:#e6fffa; color:#234e52; border:1px solid #b2f5ea;';
                zeile.appendChild(lizenz);
            }

            block.appendChild(zeile);
        }

        // Einzeldateien eines Repositoriums mit direktem Download
        (item.files || []).slice(0, 8).forEach(f => {
            const zeile = createEl('div');
            zeile.style.cssText = 'margin:2px 0 0 10px; display:flex; gap:5px; align-items:baseline;';
            const dl = createEl('a', '', '⬇ ' + f.name);
            dl.href = f.url;
            dl.target = '_blank';
            dl.rel = 'noopener';
            dl.setAttribute('download', f.name);
            dl.style.cssText = 'color:#2b6cb0; text-decoration:none; word-break:break-all;';
            zeile.appendChild(dl);
            if (f.size) {
                const groesse = createEl('span', '', formatFileSize(f.size));
                groesse.style.cssText = 'color:#a0aec0; font-size:10.5px; white-space:nowrap;';
                zeile.appendChild(groesse);
            }
            block.appendChild(zeile);
        });

        if ((item.files || []).length > 8) {
            const rest = createEl('div', '', `… und ${item.files.length - 8} weitere Dateien`);
            rest.style.cssText = 'margin-left:10px; color:#a0aec0; font-size:10.5px;';
            block.appendChild(rest);
        }

        container.appendChild(block);
    });
}

// --- Supplements am Dateinamen erkennen --------------------------------------
// Neu hochgeladene Dateien stehen in DORA immer auf "Published version". Fuer
// Zusatzmaterial ist das falsch und verwirrt, weil dann auch der
// Crossref-Lizenzabgleich erscheint. Verlage benennen Supplements nach festen
// Mustern; passt der Dateiname, stellt der Helper die Version einmalig auf
// "Supplemental material". Wer es danach von Hand aendert, behaelt seine Wahl.
const SUPPLEMENT_DATEINAMEN = [
    /[-_.]mmc\d*\.[a-z0-9]+$/i,                  // Elsevier, Cell Press: ...-mmc1.pdf
    /[-_]sup[-_]?\d+/i,                           // Wiley, AGU: ...-sup-0001-...
    /_si_\d+/i,                                   // ACS: es3c01234_si_001.pdf
    /moesm\d+|_esm\.[a-z0-9]+$/i,                 // Springer, Nature: ..._MOESM1_ESM.pdf
    /[-_.]s\d{3}\.[a-z0-9]+$/i,                   // MDPI, PLOS: ...-s001.pdf, .s001.pdf
    /\.sapp\.[a-z0-9]+$/i,                        // PNAS: ...sapp.pdf
    /_sm\d*\.[a-z0-9]+$/i,                        // Science, Taylor & Francis: ..._sm.pdf
    /^(data_sheet|supplementary_material|table|image|presentation|video)_\d+\./i, // Frontiers
    /supp(?:l(?:ement(?:ary|al)?)?)?(?:[-_ .]|\d|info|mat)/i, // ...-supplement.pdf, supp1, SuppMat
    /support(?:ing)?[-_ ]?info/i,                // Supporting Information
    /(?:^|[-_ .])esi(?:[-_ .]|\d|$)/i               // RSC: Electronic Supplementary Information
];

function istSupplementDateiname(name) {
    const n = String(name || '').trim().replace(/^.*[\\/]/, '');
    if (!n) return false;
    // Drupal haengt bei schon vorhandenem Dateinamen "_1", "_2" ... an
    // (...-mmc1_1.pdf); geprueft wird mit und ohne diesen Zusatz.
    const ohneZaehler = n.replace(/_\d+(\.[a-z0-9]+)$/i, '$1');
    return SUPPLEMENT_DATEINAMEN.some(re => re.test(n) || re.test(ohneZaehler));
}

// Dateiname zur Versionsauswahl: Legende des Datei-Fieldsets, sonst die
// Tabellenzeile, wenn sie genau eine Versionsauswahl und einen Dateinamen hat.
function dateinameZuVersion(vs) {
    const satz = vs.closest('fieldset[id^="edit-files-"]');
    const legende = satz && satz.querySelector(':scope > legend');
    if (legende) {
        const t = legendenName(legende);
        const original = ingestOriginalnamen.get(t);
        if (original) {
            if (!legende.querySelector('.dora-originalname')) {
                const o = createEl('span', 'dora-originalname', ' – Original: ' + original);
                o.style.cssText = 'font-weight:normal; color:#4a5568;';
                legende.appendChild(o);
            }
            return original;
        }
        if (/\.[a-z0-9]{2,5}\b/i.test(t)) return t;
    }
    const zeile = vs.closest('tr');
    if (zeile && zeile.querySelectorAll('select[id*="-document-version"]').length === 1) {
        const treffer = (zeile.textContent || '').match(/[^\s\\/]+\.(?:pdf|docx?|xlsx?|csv|zip|txt|pptx?|mp4|png|jpe?g|tiff?)\b/i);
        if (treffer) return treffer[0];
    }
    return '';
}

// Im Ingest (plupload) benennt DORA hochgeladene Dateien auf dem Server um
// (z.B. "76700fd0...b20da9.pdf"); der Originalname kommt im Formular nicht mehr
// an. Deshalb merkt sich der Helper die Namen aus der Upload-Liste, solange sie
// zu sehen ist, und ordnet sie nach dem Hochladen den neuen Datei-Kaesten in
// derselben Reihenfolge zu. Nur wenn die Anzahl genau passt - sonst wird nicht
// geraten.
const ingestOriginalnamen = new Map();   // Servername -> Originalname
let ingestWarteschlange = null;          // { namen: [...], vorher: Set }

// Dateiname aus der Legende eines Datei-Kastens, ohne Zusaetze des Helpers
// (Originalname, Ampel des PDF-Abgleichs): nur der erste Textknoten zaehlt.
function legendenName(legende) {
    if (!legende) return '';
    // erster nicht-leerer Textknoten, der nicht in einem Zusatz des Helpers steht
    const gang = document.createTreeWalker(legende, NodeFilter.SHOW_TEXT, {
        acceptNode: k => (k.nodeValue.trim() && !(k.parentElement && k.parentElement.closest('[class^="dora-"], [class*=" dora-"]')))
            ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
    });
    const erster = gang.nextNode();
    return (erster ? erster.nodeValue : '').trim();
}

function dateiKastenNamen() {
    return Array.from(document.querySelectorAll('fieldset[id^="edit-files-"] > legend'))
        .map(legendenName).filter(Boolean);
}

function pluploadNamenMerken() {
    const namen = Array.from(document.querySelectorAll('.plupload_filelist .plupload_file_name span'))
        .map(el => (el.textContent || '').trim()).filter(Boolean);
    if (namen.length) {
        // Upload-Liste sichtbar: Namen und die schon vorhandenen Kaesten merken
        if (!ingestWarteschlange || ingestWarteschlange.namen.join('\n') !== namen.join('\n')) {
            ingestWarteschlange = { namen, vorher: new Set(dateiKastenNamen()) };
        }
        return;
    }
    if (!ingestWarteschlange) return;
    const neu = dateiKastenNamen().filter(n => !ingestWarteschlange.vorher.has(n));
    if (!neu.length) return;   // Upload laeuft noch
    if (neu.length === ingestWarteschlange.namen.length) {
        neu.forEach((servername, i) => ingestOriginalnamen.set(servername, ingestWarteschlange.namen[i]));
    } else {
        dhLog('DORA Helper: Upload-Namen nicht zuordenbar', ingestWarteschlange.namen, neu);
    }
    ingestWarteschlange = null;
}

// Waehrend des Uploads aendert sich die Fortschrittsanzeige laufend, der
// verzoegerte Scan kommt dann womoeglich erst nach dem Upload. Deshalb die
// Namen zusaetzlich direkt beim Klick auf "Start upload" bzw. beim Hinzufuegen
// merken (Capture-Phase, bevor plupload reagiert).
if (!window.doraPluploadNamenGebunden) {
    window.doraPluploadNamenGebunden = true;
    document.addEventListener('mousedown', e => {
        if (e.target && e.target.closest && e.target.closest('.plupload_start, .plupload_button')) {
            try { pluploadNamenMerken(); } catch (err) { /* naechster Scan versucht es erneut */ }
        }
    }, true);
}

function supplementVersionNachDateiname() {
    document.querySelectorAll('select[id*="-document-version"]').forEach(vs => {
        const name = dateinameZuVersion(vs);
        if (!name || vs.dataset.doraSupplementName === name) return;
        vs.dataset.doraSupplementName = name;   // je Datei nur einmal
        if (!istSupplementDateiname(name)) return;
        if ((vs.value || '').trim().toLowerCase() !== 'published version') return;
        const ziel = Array.from(vs.options).find(o => /supplement/i.test(o.textContent || '') || /supplement/i.test(o.value));
        if (!ziel) return;
        vs.value = ziel.value;
        vs.dispatchEvent(new Event('change', { bubbles: true }));
        // Supplements sind in der Regel oeffentlich: Verfuegbarkeit mitsetzen,
        // aber nur vom DORA-Vorgabewert "Intranet" (bzw. leer) aus - eine
        // bewusst gewaehlte Sperrfrist oder "Private" bleibt.
        const basis = vs.id.replace(/-document-version$/, '');
        const verfuegbar = document.getElementById(basis + '-availability');
        let auchPublic = false;
        if (verfuegbar && ['intranet', ''].includes((verfuegbar.value || '').trim().toLowerCase())
            && Array.from(verfuegbar.options).some(o => o.value === 'public')) {
            verfuegbar.value = 'public';
            verfuegbar.dispatchEvent(new Event('change', { bubbles: true }));
            auchPublic = true;
        }
        vs.title = `Vom DORA Helper gesetzt: Der Dateiname «${name}» deutet auf Zusatzmaterial`
            + (auchPublic ? ' (Version und Verfügbarkeit «Public»).' : '.');
        const hinweis = createEl('span', 'dora-supplement-version-hinweis',
            '📎 vom Helper gesetzt (Dateiname)' + (auchPublic ? ' · Public' : ''));
        hinweis.title = vs.title;
        hinweis.style.cssText = 'margin-left:6px; font-size:11px; color:#2b6cb0;';
        vs.insertAdjacentElement('afterend', hinweis);
    });
}

// Schaltfläche neben den PDF-Upload-Feldern
function injectSupplementButtonsIntoUploadForm(doi) {
    if (!doi) return;
    const selects = document.querySelectorAll('select[id*="-document-version"]');
    if (!selects.length) return;

    const ersteZeile = selects[0].closest('tr, .islandora-form-fieldpanel-pane, .form-item') || selects[0].parentNode;
    // Die Schaltfläche sitzt als Geschwister hinter der Zeile, deshalb wird die
    // Zeile selbst markiert - sonst käme bei jedem Scan eine weitere dazu.
    if (!ersteZeile || ersteZeile.dataset.doraSupplement) return;
    ersteZeile.dataset.doraSupplement = '1';

    const halter = createEl('div');
    halter.style.cssText = 'margin:6px 0; display:flex; align-items:center; gap:6px;';
    const hinweis = createEl('span', '', 'Zum Artikel:');
    hinweis.style.cssText = 'font-size:11px; color:#718096;';
    halter.appendChild(hinweis);
    halter.appendChild(createSupplementButton(doi, { fontSize: '11px' }));

    ersteZeile.parentNode.insertBefore(halter, ersteZeile.nextSibling);
}

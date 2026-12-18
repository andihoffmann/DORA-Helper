// content_formular.js - Dora Lib4ri Helper: Ergebnisbox-Inhalt, Personen, Buchkapitel, Scopus-EID, Keywords, Tags, Liste einfuegen
// Teil des Inhaltsskripts; Reihenfolge siehe manifest.json (content.js zuerst).

// --- RESULT BOX (Secure Render) ---
function renderResultBox(data) {
    const oa = data.unpaywall;
    const meta = data.crossref;

    let box = createFloatingBox();
    box.replaceChildren(); // Reset
    box.dataset.doraMinimiert = 'nein'; // Inhalt ist neu, Zustand kommt unten

    // 1. Steuerung: einklappen oder schliessen
    const kurzText = meta && meta.DOI ? `DORA Helper – ${meta.DOI}` : 'DORA Helper – Ergebnis';
    box.appendChild(erzeugeBoxSteuerung(box, () => {}, kurzText));

    // 2. Header
    const header = createEl('div', 'dora-meta-header');
    // Platz fuer die Knoepfe oben rechts freihalten - lange Titel liefen
    // sonst unter das Minus- und Schliessen-Symbol.
    header.style.paddingRight = '46px';

    // Logo
    const logo = createEl('img');
    logo.id = 'dora-robot-logo';
    logo.src = chrome.runtime.getURL('icons/logo-48.png');
    logo.style.cssText = 'float:left; width:24px; height:24px; margin-right:8px;';
    header.appendChild(logo);

    // Title (Restored, smaller, stripped HTML)
    let titleText = meta.title ? meta.title[0] : 'Kein Titel';

    const title = createEl('div', 'dora-meta-title');
    // Safe decoding of HTML entities without executing scripts
    const parser = new DOMParser();
    const doc = parser.parseFromString(titleText, 'text/html');
    title.textContent = doc.body.textContent || "";

    title.style.fontSize = '0.85em';
    title.style.fontWeight = 'bold';
    title.style.marginBottom = '2px';
    title.style.lineHeight = '1.2';

    const containerTitle = meta['container-title'] ? meta['container-title'][0] : '';
    const pubDate = meta.created && meta.created['date-parts'] ? meta.created['date-parts'][0][0] : '-';
    const journalInfo = `${containerTitle} (${pubDate})`;
    const journal = createEl('div', 'dora-meta-journal', journalInfo);
    journal.style.fontSize = '0.75em';
    journal.style.color = '#666';

    header.appendChild(title);
    header.appendChild(journal);
    box.appendChild(header);

    // 3. Status Logic
    let statusText = 'Closed Access';
    let statusClass = 'badge-red';
    let isHybrid = false;

    if (oa.is_oa) {
        switch (oa.oa_status) {
            case 'hybrid': statusText = 'Hybrid OA'; statusClass = 'badge-hybrid'; isHybrid = true; break;
            case 'gold': statusText = 'Gold OA'; statusClass = 'badge-gold'; break;
            case 'green': statusText = 'Green OA'; statusClass = 'badge-green'; break;
            case 'bronze': statusText = 'Bronze'; statusClass = 'badge-gold'; break;
            default: statusText = 'Open Access'; statusClass = 'badge-green';
        }
    }

    // 4. Badges Container
    const badgesDiv = createEl('div');
    badgesDiv.style.margin = '6px 0';

    const statusBadge = createEl('span', `dora-badge ${statusClass}`, statusText);
    badgesDiv.appendChild(statusBadge);

    const bestLoc = oa.best_oa_location || {};
    if (bestLoc.license) {
        const licBadge = createEl('span', 'dora-badge badge-blue', bestLoc.license.toUpperCase());
        badgesDiv.appendChild(licBadge);
    }

    let versionText = '';
    if (bestLoc.version === 'publishedVersion') versionText = 'Verlags-PDF (VoR)';
    if (bestLoc.version === 'acceptedVersion') versionText = 'Manuskript (AAM)';
    if (versionText) {
        const verBadge = createEl('span', 'dora-badge badge-gray', versionText);
        badgesDiv.appendChild(verBadge);
    }
    box.appendChild(badgesDiv);

    // 5c. Data Quality Checker (Scopus / DOAJ / Crossref)
    if (data.scopus || data.doaj || data.crossrefLicense) {
        const checkerDiv = createEl('div', 'dora-checker-box');
        checkerDiv.style.cssText = 'margin-top:6px; padding:5px; background:#f8f9fa; border:1px solid #dee2e6; border-radius:4px; font-size:0.75em;';

        const headerRow = createEl('div', '', '🔍 Data Cross-Check');
        headerRow.style.fontWeight = 'bold';
        headerRow.style.marginBottom = '3px';
        headerRow.style.color = '#495057';
        checkerDiv.appendChild(headerRow);

        // --- SCOPUS CHECK ---
        if (data.scopus) {
            const scopus = data.scopus;
            if (scopus.error) {
                const err = createEl('div', '', `Scopus: Fehler (${scopus.error})`);
                err.style.color = '#e53e3e';
                checkerDiv.appendChild(err);
            } else {
                // A. Affiliation Check
                const affRow = createEl('div', '', '');
                const affInd = createEl('span', '', scopus.isLib4Ri ? '✅ ' : '⚠️ ');
                const affText = createEl('span', '');
                if (scopus.isLib4Ri) {
                    affText.appendChild(document.createTextNode('Corr. Author: '));
                    affText.appendChild(createEl('b', '', '4RI'));
                } else {
                    affText.textContent = 'Corr. Author: Extern/Möglicherweise nicht gefunden';
                }
                if (!scopus.isLib4Ri) affText.title = scopus.affiliation || "Keine Info";
                affRow.appendChild(affInd);
                affRow.appendChild(affText);
                checkerDiv.appendChild(affRow);

                // B. OA Status Check (Refined)
                const oaRow = createEl('div', '', '');
                const scpIsHyrbid = scopus.oaType && scopus.oaType.toLowerCase().includes('hybrid');
                const scpIsOA = scopus.oaFlag === true; // OA=1

                // Conflict if: Unpaywall=Hybrid, Scopus=Closed (NOT OA)
                // Conflict if: Unpaywall=Closed, Scopus=OA
                // Note: Unpaywall=Hybrid & Scopus=OA is MATCH (Hybrid is a type of OA)

                let oaIcon = '✅ ';
                let oaMsg = `Scopus: ${scopus.oaType || (scpIsOA ? 'OA' : 'Closed')}`;
                let oaColor = '#28a745'; // Green

                if (isHybrid && !scpIsOA) { // Hybrid but Scopus says Closed
                    oaIcon = '⚠️ ';
                    oaMsg += ' (Unpaywall: Hybrid)';
                    oaColor = '#d69e2e'; // Orange
                } else if (!isHybrid && !oa.is_oa && scpIsOA) { // Closed but Scopus says OA
                    oaIcon = '⚠️ ';
                    oaMsg += ' (Unpaywall: Closed)';
                    oaColor = '#d69e2e';
                }

                const oaInd = createEl('span', '', oaIcon);
                const oaSpan = createEl('span', '', oaMsg);
                oaSpan.style.color = oaColor;

                oaRow.appendChild(oaInd);
                oaRow.appendChild(oaSpan);
                checkerDiv.appendChild(oaRow);
            }
        }

        // --- DOAJ CHECK ---
        if (data.doaj) {
            const doajRow = createEl('div', '', '');
            const inDoaj = data.doaj.in_doaj;

            // Logic:
            // Gold OA + Not in DOAJ -> Warning (Quality? New journal?)
            // Hybrid + In DOAJ -> Conflict (DOAJ journals are usually full OA, not Hybrid)

            let doajIcon = inDoaj ? '✅ ' : 'ℹ️ '; // Info icon for not in DOAJ (neutral usually)
            let doajMsg = inDoaj ? 'DOAJ: Gelistet' : 'DOAJ: Nicht gelistet';
            let doajColor = inDoaj ? '#28a745' : '#6c757d';

            if (oa.oa_status === 'gold' && !inDoaj) {
                doajIcon = '⚠️ ';
                doajMsg += ' (Gold OA aber nicht in DOAJ)';
                doajColor = '#d69e2e';
            } else if (isHybrid && inDoaj) {
                doajIcon = '⚠️ ';
                doajMsg += ' (Hybrid aber in DOAJ?)';
                doajColor = '#d69e2e';
            }

            const doajInd = createEl('span', '', doajIcon);
            const doajSpan = createEl('span', '', doajMsg);
            doajSpan.style.color = doajColor;
            doajRow.appendChild(doajInd);
            doajRow.appendChild(doajSpan);
            checkerDiv.appendChild(doajRow);
        }

        // --- LICENSE CHECK (Crossref) ---
        if (data.crossrefLicense) {
            const licRow = createEl('div', '', '');
            // Simple helper to clean URL to short code like "CC-BY"
            const getLicCode = (url) => {
                if (!url) return '';
                const parts = url.split('/');
                // e.g. creativecommons.org/licenses/by/4.0/ -> by 4.0
                if (url.includes('creativecommons.org')) {
                    const idx = parts.indexOf('licenses');
                    if (idx > -1 && parts[idx + 1]) return 'CC-' + parts[idx + 1].toUpperCase();
                }
                return 'License';
            };

            const crLic = getLicCode(data.crossrefLicense);
            const upLic = bestLoc.license ? bestLoc.license.toUpperCase() : null;

            let licIcon = '✅ ';
            let licMsg = `Crossref Lic: ${crLic}`;
            let licColor = '#28a745';

            // Conflict if Unpaywall has license but Crossref doesn't? Or types differ?
            // Usually Crossref is master.
            // If Unpaywall says CC-BY but Crossref has nothing -> Warning?
            // If Crossref says CC-BY but Unpaywall says CC-BY-NC -> Warning.

            if (upLic && crLic !== 'License' && !crLic.includes(upLic.replace('CC-', '').replace('-4.0', ''))) {
                // Very rough check. 'CC-BY' vs 'CC-BY-NC'. 
                // Allow partial match?
                if (upLic !== crLic) {
                    licIcon = '⚠️ ';
                    licMsg += ` (Unpaywall: ${upLic})`;
                    licColor = '#d69e2e';
                }
            }

            const licInd = createEl('span', '', licIcon);

            // Generate Link instead of Span
            const licSpan = createEl('a', '', licMsg);
            licSpan.href = data.crossrefLicense;
            licSpan.target = '_blank';
            licSpan.style.color = licColor;
            licSpan.style.textDecoration = 'none'; // Optional: keep it looking clean or add underline
            licSpan.style.borderBottom = '1px dotted ' + licColor; // Dotted underline to indicate interaction
            licSpan.title = data.crossrefLicense; // Tooltip with full URL

            licRow.appendChild(licInd);
            licRow.appendChild(licSpan);
            checkerDiv.appendChild(licRow);
        }

        box.appendChild(checkerDiv);
    } else {
        // Optional: Hint if Scopus Key missing
        // const hint = createEl('div', '', 'Scopus Check inaktiv (Kein API Key)');
        // hint.style.fontSize = '0.8em'; hint.style.color='#999';
        // box.appendChild(hint);
    }

    // 5. Buttons Container
    const btnContainer = createEl('div', 'dora-btn-container');
    btnContainer.style.display = 'flex';
    btnContainer.style.flexDirection = 'column';
    btnContainer.style.gap = '5px';
    btnContainer.style.marginTop = '8px';

    // Check if it is a Book Chapter
    const pubTypeEl = document.getElementById('edit-publication-type');
    const pubTypeVal = pubTypeEl ? pubTypeEl.value.toLowerCase() : '';
    const isHostType = pubTypeVal.includes('book chapter') || pubTypeVal.includes('proceedings paper') || pubTypeVal.includes('conference item');

    if (isHostType) {
        const importBtn = createEl('button', 'dora-box-btn btn-hybrid-action');
        importBtn.id = 'dora-import-book-chapter';

        const icon = createEl('span', '', '📚');
        icon.style.marginRight = '5px';
        importBtn.appendChild(icon);
        importBtn.appendChild(document.createTextNode(' Metadaten importieren'));

        importBtn.title = "Importiert Titel, Host-Titel (Buch/Proceedings), Seiten, Jahr, Verlag, Autoren, Editoren und Abstract";
        importBtn.addEventListener('click', async () => {
            importBtn.disabled = true;
            importBtn.textContent = '⏳ Import läuft...';
            try {
                const ergebnis = await fillBookChapterMetadata(meta);
                importBtn.textContent = `✅ Importiert (${ergebnis.quelle})`;
                importBtn.title = ergebnis.hinweis || `Quelle: ${ergebnis.quelle}`;
                if (ergebnis.hinweis) zeigeImportHinweis(btnContainer, ergebnis.hinweis);
                setTimeout(() => {
                    importBtn.disabled = false;
                    importBtn.replaceChildren(); // Clear
                    importBtn.appendChild(icon.cloneNode(true));
                    importBtn.appendChild(document.createTextNode(' Metadaten importieren'));
                }, 2000);
            } catch (e) {
                renderErrorBox(e.message);
                importBtn.disabled = false;
                importBtn.replaceChildren();
                importBtn.appendChild(icon.cloneNode(true));
                importBtn.appendChild(document.createTextNode(' Metadaten importieren'));
            }
        });
        btnContainer.appendChild(importBtn);
    }

    // Der #hybrid-Button sitzt bei den übrigen Tags unter "Additional
    // Information"; hier wird er nur als erkannt markiert.
    markHybridTagButton(isHybrid);

    // PDF-Zeile mit festen Plaetzen: oben der Haupt-Knopf ueber die ganze
    // Breite, darunter Quellen und Supplements je zur Haelfte. Die Knoepfe
    // aendern beim Nachladen nur ihre Beschriftung, nicht mehr Groesse oder
    // Position - vorher sprang die Zeile bei jedem Ergebnis um.
    const pdfActionRow = createEl('div', 'dora-pdf-aktionen');

    // Haupt-Knopf gibt es immer, auch bevor eine Quelle bekannt ist
    const pdfUrl = bestLoc.url_for_pdf;
    const pdfBtn = createEl('a', 'dora-box-btn btn-secondary dora-aktion-zeile');
    pdfBtn.id = 'dora-main-pdf-btn';
    const pdfIcon = createEl('span', '', '📄');
    pdfBtn.appendChild(pdfIcon);
    knopfBeschriftung(pdfBtn, pdfUrl ? 'PDF ansehen (Unpaywall)' : 'PDF wird gesucht …');
    pdfActionRow.appendChild(pdfBtn);

    // Vorschau und Zielfenster gelten von Anfang an - auch wenn die Adresse
    // erst später aus den Nachweisdiensten kommt. Sonst wäre der Knopf ein
    // gewöhnlicher Link und würde im selben Tab navigieren.
    pdfBtn.target = '_blank';
    verknuepfePdfVorschau(pdfBtn, 'Open-Access-PDF', meta.DOI);

    if (pdfUrl) {
        pdfBtn.href = pdfUrl;

        // Kleiner Knopf rechts neben dem PDF-Knopf, kein eigener Platz in der Zeile
        const analyzeBtn = createEl('button', 'dora-box-btn btn-secondary dora-blitz');
        analyzeBtn.type = 'button';
        analyzeBtn.textContent = '⚡';
        analyzeBtn.title = "Dieses PDF mit Haiku auswerten";
        analyzeBtn.onclick = () => handlePdfUrl(pdfUrl, analyzeBtn);
        pdfActionRow.classList.add('dora-mit-blitz');
        pdfActionRow.appendChild(markierePdfAnalyse(analyzeBtn));
    } else {
        pdfBtn.style.opacity = '.7';
        pdfBtn.title = 'Unpaywall kennt keinen freien Volltext – die Nachweisdienste werden noch abgefragt';
    }

    btnContainer.appendChild(pdfActionRow);

    // DOI Link - als Schaltfläche wie der Policy-Knopf und vor diesem, weil
    // der Sprung zum Artikel beim Prüfen häufiger gebraucht wird.
    const doiLink = createEl('a', 'dora-box-btn btn-secondary');
    doiLink.href = `https://doi.org/${meta.DOI}`;
    doiLink.target = '_blank';
    doiLink.title = 'Öffnet die Artikelseite beim Verlag';
    const doiIcon = createEl('span', '', '🔗');
    doiIcon.style.marginRight = '5px';
    doiLink.appendChild(doiIcon);
    doiLink.appendChild(document.createTextNode(' Zum Artikel (Verlagsseite)'));
    doiLink.style.fontSize = '12px';
    doiLink.style.padding = '6px 10px';
    doiLink.style.marginTop = '5px';
    btnContainer.appendChild(doiLink);

    // Policy Button
    const issn = meta.ISSN ? meta.ISSN[0] : null;
    if (issn) {
        const policyBtn = createEl('a', 'dora-box-btn btn-secondary');
        policyBtn.href = `https://openpolicyfinder.jisc.ac.uk/search?search=${issn}`;
        policyBtn.target = '_blank';
        policyBtn.title = 'Open Policy Finder (JISC): Selbstarchivierungs-Regeln der Zeitschrift';
        const icon = createEl('span', '', '🛡️');
        icon.style.marginRight = '5px';
        policyBtn.appendChild(icon);
        policyBtn.appendChild(document.createTextNode(' OA Policy Finder'));
        policyBtn.style.fontSize = '12px'; // Reduced
        policyBtn.style.padding = '4px 10px'; // flacher als der Artikel-Knopf
        policyBtn.style.marginTop = '4px';
        btnContainer.appendChild(policyBtn);
    }

    box.appendChild(btnContainer);

    // 5b. Parallel: Deep Scan on Publisher Site (Zotero/Meta-Tags)
    if (meta.DOI) {
        // Direkte Volltext-Links aus den Nachweisdiensten - zuverlässiger als
        // das Auslesen der Verlagsseite, das meist an Sperren scheitert.
        pdfActionRow.appendChild(createPdfSourceButton(meta.DOI, document.getElementById('dora-main-pdf-btn')));
        findPublisherPdf(meta.DOI, pdfActionRow, pdfUrl);
        // Supplements: Datenpublikationen und Supporting Information
        pdfActionRow.appendChild(createSupplementButton(meta.DOI, { fontSize: '12px' }));
    }

    // 6. PDF Drop Zone (Moved to bottom of result box)
    const dropZone = createEl('div', 'dora-pdf-drop', '📄 PDF hier ablegen oder öffnen');
    dropZone.style.cssText = 'border: 2px dashed #ccc; padding: 6px; border-radius: 4px; cursor: pointer; color: #666; font-size: 0.85em; background: #f9f9f9; margin-top: 8px; text-align: center; transition: all 0.2s;';

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.style.borderColor = '#0073e6';
        dropZone.style.backgroundColor = '#e6f7ff';
    });

    dropZone.addEventListener('dragleave', (e) => {
        e.preventDefault();
        dropZone.style.borderColor = '#ccc';
        dropZone.style.backgroundColor = '#f9f9f9';
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.style.borderColor = '#ccc';
        dropZone.style.backgroundColor = '#f9f9f9';

        if (e.dataTransfer.files.length > 0) {
            handlePdfFile(e.dataTransfer.files[0]);
        }
    });

    dropZone.addEventListener('click', () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.pdf';
        input.onchange = (e) => {
            if (e.target.files.length > 0) handlePdfFile(e.target.files[0]);
        };
        input.click();
    });

    // Register for passive monitoring
    chrome.runtime.sendMessage({ action: "registerDoraTab" });

    box.appendChild(markierePdfAnalyse(dropZone));

    // War die Box eingeklappt, bleibt sie es auch beim naechsten Abruf -
    // sonst springt sie beim Durcharbeiten staendig wieder auf.
    if (ergebnisBoxMinimiert) minimiereBox(box, kurzText);
}

async function addMissingRows(containerRef, requiredCount) {
    // Loop to ensure we reach the required count
    // We use a safe limit (requiredCount + 2) to prevent infinite loops if something breaks
    let safetyLimit = requiredCount + 5;

    // containerRef is either a CSS selector or a resolver function (needed where
    // the wrapper itself has no stable selector, e.g. the funding fieldpanel).
    const resolveWrapper = () => typeof containerRef === 'function'
        ? containerRef()
        : document.querySelector(containerRef);

    while (safetyLimit > 0) {
        safetyLimit--;

        // 1. FRESH QUERY: Always re-query the container because Drupal AJAX replaces it
        const wrapperEl = resolveWrapper();
        if (!wrapperEl) {
            console.warn('DORA Helper: Container not found ' + containerRef);
            return;
        }

        let container = wrapperEl.querySelector('.islandora-form-fieldpanel-panel');
        let rowSelector = '.islandora-form-fieldpanel-pane';

        // Fallback for standard Drupal multi-value tables
        if (!container) {
            container = wrapperEl.querySelector('table');
            if (container) {
                rowSelector = 'tbody tr:not(.tabledrag-hide)';
            } else {
                console.warn('DORA Helper: No fieldpanel/table inside container', wrapperEl);
                return;
            }
        }

        // 2. CHECK COUNT
        const currentRows = container.querySelectorAll(rowSelector).length;
        if (currentRows >= requiredCount) {
            dhLog("DORA Helper: All rows present (" + currentRows + ")");
            return; // Done!
        }

        // 3. FIND BUTTON
        // Look in the parent/wrapper since table add buttons are usually outside the table itself
        let addButton = container.querySelector('.fieldpanel-add.form-submit');
        if (!addButton) {
            addButton = wrapperEl.querySelector('.fieldpanel-add.form-submit, input[type="submit"][value="Add"], input[type="submit"][name$="[add]"]');
        }

        if (!addButton) {
            console.warn('DORA Helper: "Add" button missing in', wrapperEl);
            return;
        }

        dhLog(`DORA Helper: Adding row... (${currentRows} -> ${requiredCount})`);

        // 4. CLICK (Mousedown for Drupal)
        addButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));

        // 5. WAIT FOR AJAX
        await new Promise(resolve => {
            const observer = new MutationObserver((mutations, obs) => {
                const currentWrapper = resolveWrapper();
                let checkContainer = currentWrapper && currentWrapper.querySelector('.islandora-form-fieldpanel-panel');
                if (!checkContainer && currentWrapper) checkContainer = currentWrapper.querySelector('table');

                if (checkContainer) {
                    const newCount = checkContainer.querySelectorAll(rowSelector).length;
                    if (newCount > currentRows) {
                        obs.disconnect();
                        resolve();
                    }
                }
            });
            // Observer on the specific container (which might be replaced, but we observe the parent if possible or the container itself)
            // Ideally we'd observe the parent of the container, but the container itself usually mutates children.
            // If the container ITSELF is replaced, the observer might die. 
            // Better: Observe the wrapper if possible, or just accept the timeout fallback.
            const observeTarget = wrapperEl.parentNode || document.body;
            observer.observe(observeTarget, { childList: true, subtree: true });

            // Timeout: 2.5 seconds (AJAX should be faster)
            // If timeout occurs, loop continues and re-checks count.
            setTimeout(() => {
                observer.disconnect();
                resolve();
            }, 2500);
        });

        // Small delay to let JS event handlers finish binding to new elements
        await new Promise(r => setTimeout(r, 100));
    }
}

// --- Personen (Autoren/Editoren) in die Zeilen eines Fieldpanels schreiben ---
// Fehlende Zeilen werden zuerst ueber den "Add"-Knopf angelegt. Autoren und
// Editoren unterscheiden sich nur in Container und Feldnamen.
const PERSONEN_FELDER = {
    autoren: { container: '.form-item-authors', family: '[family]', given: '[given]' },
    editoren: { container: '.form-item-host-editor', family: '[familyEditor]', given: '[givenEditor]' }
};

function setzeFeldWert(el, wert) {
    if (!el) return;
    el.value = wert || '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
}

async function fuellePersonenZeilen(art, personen, optionen = {}) {
    const spec = PERSONEN_FELDER[art];
    if (!spec || !personen || personen.length === 0) return 0;
    if (!document.querySelector(spec.container)) return 0;

    await addMissingRows(spec.container, personen.length);

    const container = document.querySelector(spec.container);
    if (!container) return 0;
    let panes = container.querySelectorAll('.islandora-form-fieldpanel-pane');
    if (panes.length === 0) panes = container.querySelectorAll('table tbody tr:not(.tabledrag-hide)');

    let gefuellt = 0;
    personen.forEach((p, idx) => {
        const pane = panes[idx];
        if (!pane) return;
        // Editorfelder heissen familyEditor/givenEditor; als Rueckfall die Autorennamen
        const familyEl = pane.querySelector(`input[name$="${spec.family}"]`) || pane.querySelector('input[name$="[family]"]');
        const givenEl = pane.querySelector(`input[name$="${spec.given}"]`) || pane.querySelector('input[name$="[given]"]');
        setzeFeldWert(familyEl, p.family);
        setzeFeldWert(givenEl, p.given);
        if (familyEl || givenEl) gefuellt++;
        // Der Affiliations-Knopf trifft nur mit dem Namen oft das falsche
        // interne Autorenobjekt - deshalb nur auf ausdruecklichen Wunsch
        if (optionen.affiliationKlick) {
            const affilBtn = pane.querySelector('.lib4ri-author-fill');
            if (affilBtn) affilBtn.click();
        }
    });
    return gefuellt;
}

// --- Buchkapitel-Import -----------------------------------------------------
// Hauptquelle ist Scopus (ueber die EID im Formular, sonst die DOI), weil
// Crossref bei Buchkapiteln Buch- und Serientitel oft vertauscht oder
// unvollstaendig liefert. Crossref fuellt nur noch Luecken; ohne Scopus-
// Schluessel oder -Treffer bleibt Crossref allein (mit Serien-Heuristik).

function scopusEidAusFormular() {
    const kandidaten = ['edit-identifiers-scopuseid', 'edit-identifiers-scopus', 'edit-identifiers-scopusid', 'edit-identifiers-eid'];
    let el = null;
    for (const id of kandidaten) {
        el = document.getElementById(id);
        if (el) break;
    }
    if (!el) el = document.querySelector('input[name="identifiers[ScopusEID]"]');
    if (!el) el = pdfFeldPerBeschriftung({ labels: ['Scopus EID', 'Scopus', 'Scopus ID', 'EID'] });
    const wert = el ? (el.value || '').trim() : '';
    const treffer = wert.match(/2-s2\.0-\d+|^\d{8,}$/);
    return treffer ? treffer[0] : '';
}

function scopusBuchkapitelHolen(eid, doi) {
    return new Promise(resolve => {
        chrome.runtime.sendMessage({ action: 'scopusBuchkapitel', eid, doi }, (antwort) => {
            if (chrome.runtime.lastError || !antwort) {
                resolve({ fehler: (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'keine Antwort' });
            } else if (!antwort.success) {
                resolve({ fehler: antwort.error });
            } else {
                resolve({ daten: antwort.data });
            }
        });
    });
}

// Crossref legt Buch- und Serientitel ungeordnet in container-title ab.
// Erkennbar ist die Serie meist am Namen; sonst gilt die Reihenfolge, die
// Crossref fuer book-chapter ueblicherweise nutzt: [Serie, Buch], wenn eine
// ISSN da ist (die gehoert zur Serie), sonst [Buch, Serie].
const SERIEN_MUSTER = /\b(series|lecture notes|notes in|studies in|methods in|progress in|topics in|reihe|schriftenreihe|book series)\b/i;

function crossrefBuchUndSerie(meta) {
    const titel = (meta['container-title'] || []).map(t => (t || '').trim()).filter(Boolean);
    if (titel.length === 0) return { buch: '', serie: '' };
    if (titel.length === 1) return { buch: titel[0], serie: '' };
    const serienIdx = titel.findIndex(t => SERIEN_MUSTER.test(t));
    if (serienIdx !== -1) {
        const buch = titel.find((t, i) => i !== serienIdx) || '';
        return { buch, serie: titel[serienIdx] };
    }
    if (meta.ISSN && meta.ISSN.length) return { buch: titel[1], serie: titel[0], unsicher: true };
    return { buch: titel[0], serie: titel[1], unsicher: true };
}

// Fehlen die Editoren, beim Buch-Datensatz (Crossref ueber ISBN) nachsehen.
// Ergaenzt daten.editoren und daten.editorQuelle direkt.
function buchEditorenHolen(isbns, doi) {
    return new Promise(resolve => {
        chrome.runtime.sendMessage({ action: 'buchEditoren', isbns, doi }, (antwort) => {
            if (chrome.runtime.lastError || !antwort || !antwort.success) resolve({ editoren: [], quelle: '' });
            else resolve(antwort.data);
        });
    });
}

// Ergaenzt fehlende Editoren und einen fehlenden Buchtitel aus dem Crossref-
// Buch-Datensatz. Scopus nennt bei Buchreihen oft nur die Serie (ohne
// issuetitle, z.B. in der Sicht META_ABS) - dann kommt der Buchtitel von hier.
async function ergaenzeBuchEditoren(daten, doi) {
    const hatEditoren = daten.editoren && daten.editoren.length > 0;
    if (hatEditoren && !daten.editorQuelle) {
        daten.editorQuelle = daten.quelle && daten.quelle.startsWith('Scopus') && !(daten.ergaenzt || []).includes('editoren') ? 'Scopus' : 'Crossref (Kapitel)';
    }
    if (hatEditoren && daten.buchTitel) return;

    const isbns = [...(daten.isbns || []), daten.isbn].filter(Boolean);
    const treffer = await buchEditorenHolen(isbns, doi || daten.doi || '');

    if (!hatEditoren) {
        daten.editoren = treffer.editoren || [];
        daten.editorQuelle = treffer.quelle || '';
    }
    const gleich = (x, y) => (x || '').trim().toLowerCase() === (y || '').trim().toLowerCase();
    if (!daten.buchTitel && treffer.buchTitel && !gleich(treffer.buchTitel, daten.serienTitel)) {
        daten.buchTitel = treffer.buchTitel;
        daten.buchTitelQuelle = 'Crossref (Buch ' + treffer.buchDoi + ')';
    }
}

function crossrefAlsBuchkapitel(meta) {
    const { buch, serie, unsicher } = crossrefBuchUndSerie(meta || {});
    const seiten = (meta.page || '').split('-');
    const jahr = meta.published && meta.published['date-parts'] ? meta.published['date-parts'][0][0] : '';
    const abstract = meta.abstract
        ? meta.abstract.replace(/<jats:p>/g, '').replace(/<\/jats:p>/g, '\n\n').replace(/<[^>]+>/g, '').trim()
        : '';
    return {
        quelle: 'Crossref',
        kapitelTitel: meta.title && meta.title[0] ? meta.title[0] : '',
        buchTitel: buch,
        serienTitel: serie,
        serienUnsicher: !!unsicher,
        serienBand: '',
        band: meta.volume || '',
        serienIssn: serie && meta.ISSN && meta.ISSN.length ? meta.ISSN[0] : '',
        ersteSeite: seiten[0] || '',
        letzteSeite: seiten[1] || '',
        isbn: meta.ISBN && meta.ISBN.length ? meta.ISBN[0] : '',
        verlag: meta.publisher || '',
        ort: meta['publisher-location'] || '',
        jahr: jahr ? String(jahr) : '',
        autoren: (meta.author || []).map(a => ({ family: a.family || a.name || '', given: a.given || '' })).filter(a => a.family),
        editoren: (meta.editor || []).map(a => ({ family: a.family || a.name || '', given: a.given || '' })).filter(a => a.family),
        abstract
    };
}

// Scopus zuerst, leere Felder aus Crossref. Buch-/Serientitel werden nie
// gemischt: kennt Scopus die Quelle, gilt seine Zuordnung allein.
function buchkapitelZusammenfuehren(scopus, crossref) {
    if (!scopus) return crossref;
    const ergebnis = { ...crossref, ...scopus, quelle: 'Scopus' };
    const ergaenzt = [];
    for (const feld of ['kapitelTitel', 'ersteSeite', 'letzteSeite', 'isbn', 'verlag', 'ort', 'jahr', 'abstract']) {
        if (!scopus[feld] && crossref[feld]) { ergebnis[feld] = crossref[feld]; ergaenzt.push(feld); }
    }
    if (!scopus.buchTitel && !scopus.serienTitel) {
        ergebnis.buchTitel = crossref.buchTitel;
        ergebnis.serienTitel = crossref.serienTitel;
        ergebnis.serienUnsicher = crossref.serienUnsicher;
        ergaenzt.push('buchTitel');
    } else {
        ergebnis.serienUnsicher = false;
        if (!scopus.buchTitel) {
            const serie = (scopus.serienTitel || '').trim().toLowerCase();
            const kandidat = [crossref.buchTitel, crossref.serienTitel].find(t => t && t.trim().toLowerCase() !== serie);
            if (kandidat) { ergebnis.buchTitel = kandidat; ergaenzt.push('buchTitel'); }
        }
    }
    if (!scopus.autoren || scopus.autoren.length === 0) { ergebnis.autoren = crossref.autoren; ergaenzt.push('autoren'); }
    if (!scopus.editoren || scopus.editoren.length === 0) {
        ergebnis.editoren = crossref.editoren;
        if (crossref.editoren.length) ergaenzt.push('editoren');
    }
    if (ergaenzt.length) ergebnis.quelle = 'Scopus + Crossref';
    ergebnis.ergaenzt = ergaenzt;
    return ergebnis;
}

function zeigeImportHinweis(ziel, text) {
    let el = document.getElementById('dora-import-hinweis');
    if (!el) {
        el = createEl('div', '');
        el.id = 'dora-import-hinweis';
        el.style.cssText = 'font-size:11px; color:#8a6d3b; background:#fcf8e3; border:1px solid #faebcc; border-radius:3px; padding:4px 6px;';
        const knopf = document.getElementById('dora-import-book-chapter');
        if (knopf) knopf.insertAdjacentElement('afterend', el); else ziel.appendChild(el);
    }
    el.textContent = '⚠️ ' + text;
}

async function fillBookChapterMetadata(meta) {
    if (!meta) throw new Error("Keine Metadaten verfügbar.");

    const eid = scopusEidAusFormular();
    const scopusAntwort = await scopusBuchkapitelHolen(eid, meta.DOI || '');
    if (scopusAntwort.fehler) console.warn('DORA Helper: Scopus-Buchkapitel nicht verfügbar:', scopusAntwort.fehler);
    const daten = buchkapitelZusammenfuehren(scopusAntwort.daten || null, crossrefAlsBuchkapitel(meta));
    await ergaenzeBuchEditoren(daten, meta.DOI || '');
    dhLog('DORA Helper: Buchkapitel-Import', { eid, quelle: daten.quelle, daten });

    await trageBuchkapitelEin(daten);

    let hinweis = '';
    if (scopusAntwort.fehler) hinweis = `Scopus nicht verfügbar (${scopusAntwort.fehler}) – nur Crossref verwendet.`;
    if (daten.serienUnsicher) hinweis += (hinweis ? ' ' : '') + 'Buch- und Serientitel aus Crossref nicht sicher zuordenbar – bitte prüfen.';
    if (daten.buchTitel === '' && daten.serienTitel) hinweis += (hinweis ? ' ' : '') + 'Scopus nennt nur den Serientitel; Buchtitel bitte ergänzen.';
    if (!daten.editoren.length) hinweis += (hinweis ? ' ' : '') + 'Keine Editoren gefunden (weder Scopus noch Crossref) – bitte von der Verlagsseite ergänzen.';

    return { quelle: daten.quelle + (daten.editorQuelle ? `; Editoren: ${daten.editorQuelle}` : ''), hinweis };
}

// Schreibt ein zusammengefuehrtes Buchkapitel (Scopus/Crossref) ins Formular
async function trageBuchkapitelEin(daten) {
    // Personen zuerst (legt per AJAX Zeilen an)
    await fuellePersonenZeilen('autoren', daten.autoren);
    await fuellePersonenZeilen('editoren', daten.editoren, { affiliationKlick: true });

    // 1. Kapiteltitel (CKEditor)
    const titleEl = document.getElementById('edit-titleinfo-title-text-format-value');
    if (titleEl && daten.kapitelTitel) {
        const cke = document.getElementById('cke_edit-titleinfo-title-text-format-value');
        if (cke) {
            const iframe = cke.querySelector('iframe');
            if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
                iframe.contentDocument.body.textContent = daten.kapitelTitel;
            }
        } else {
            setzeFeldWert(titleEl, daten.kapitelTitel);
        }
    }

    // 2. Buch-/Proceedings-Titel und Serie
    const setze = (schluessel, wert) => { if (wert) setzeFeldWert(pdfFeldElement(schluessel), wert); };
    setze('container_title', daten.buchTitel);
    setze('series_title', daten.serienTitel);
    setze('series_volume', daten.serienBand);
    setze('series_issn', daten.serienIssn);
    setze('volume', daten.band);

    // 3. Seiten
    if (daten.ersteSeite) setzeFeldWert(pdfSeitenElement('start'), daten.ersteSeite);
    if (daten.letzteSeite) setzeFeldWert(pdfSeitenElement('end'), daten.letzteSeite);

    // 4.-6. Jahr, Verlag, Ort, ISBN
    setze('year', daten.jahr);
    setze('publisher', daten.verlag);
    setze('publication_place', daten.ort);
    setze('isbn', daten.isbn);

    // 7. Abstract
    if (daten.abstract) setzeAbstractImFormular(daten.abstract);
}

// --- Import-Knopf direkt am Feld "Scopus EID" --------------------------------
// Funktioniert ohne DOI: holt den Datensatz allein ueber die EID aus Scopus.
// Ist das DOI-Feld leer und kennt Scopus eine DOI, wird sie eingetragen -
// danach springt der Helper mit der DOI-Box wie gewohnt an.
function scopusEidFeld() {
    return document.getElementById('edit-identifiers-scopuseid')
        || document.querySelector('input[name="identifiers[ScopusEID]"]');
}

function injectScopusEidImportButton() {
    const feld = scopusEidFeld();
    if (!feld || document.getElementById('dora-scopus-eid-import')) return;
    // Nur bei Publikationsarten mit Host-Buch (wie der Import-Knopf in der
    // DOI-Box) - bei Artikeln waere das Host-Titel-Feld die Zeitschrift
    const pubTypeEl = document.getElementById('edit-publication-type');
    const pubTypeVal = pubTypeEl ? pubTypeEl.value.toLowerCase() : '';
    if (!/book chapter|proceedings paper|conference item/.test(pubTypeVal)) return;

    const knopf = createEl('button', 'dora-helper-button');
    knopf.id = 'dora-scopus-eid-import';
    knopf.type = 'button';
    knopf.style.cssText = 'margin-left:6px; padding:2px 8px; font-size:0.85em;';
    const standardText = '📚 Aus Scopus importieren';
    knopf.textContent = standardText;
    knopf.title = 'Importiert Titel, Buch-/Serientitel, Seiten, Jahr, Verlag, ISBN, Autoren, Editoren und Abstract aus Scopus (nur über die EID, ohne DOI)';
    feld.insertAdjacentElement('afterend', knopf);

    const meldung = createEl('div', '');
    meldung.id = 'dora-scopus-eid-meldung';
    meldung.style.cssText = 'font-size:11px; margin-top:3px; display:none;';
    knopf.insertAdjacentElement('afterend', meldung);
    const zeige = (text, art) => {
        meldung.textContent = text;
        meldung.style.color = art === 'fehler' ? '#a94442' : (art === 'warnung' ? '#8a6d3b' : '#3c763d');
        meldung.style.display = text ? 'block' : 'none';
    };

    knopf.addEventListener('click', async (e) => {
        e.preventDefault();
        const eid = scopusEidAusFormular();
        if (!eid) { zeige('Keine gültige Scopus EID im Feld (z.B. 2-s2.0-85100000000).', 'fehler'); return; }

        knopf.disabled = true;
        knopf.textContent = '⏳ Import läuft …';
        zeige('', '');
        try {
            const antwort = await scopusBuchkapitelHolen(eid, '');
            if (antwort.fehler) throw new Error(antwort.fehler);
            const daten = { ...antwort.daten, serienUnsicher: false };
            await ergaenzeBuchEditoren(daten, '');
            dhLog('DORA Helper: Buchkapitel-Import über EID', { eid, daten });
            await trageBuchkapitelEin(daten);

            const hinweise = [];
            if (!daten.buchTitel && daten.serienTitel) hinweise.push('Scopus nennt nur den Serientitel; Buchtitel bitte ergänzen.');
            else if (daten.buchTitelQuelle) hinweise.push(`Buchtitel aus ${daten.buchTitelQuelle}.`);
            if (!daten.editoren || daten.editoren.length === 0) hinweise.push('Keine Editoren gefunden (weder Scopus noch Crossref) – bitte von der Verlagsseite ergänzen.');
            else if (daten.editorQuelle && daten.editorQuelle !== 'Scopus') hinweise.push(`Editoren aus ${daten.editorQuelle}.`);
            if (daten.sicht && daten.sicht !== 'FULL') hinweise.push('Scopus-Vollansicht nicht freigeschaltet (nur META_ABS).');

            const doiFeld = document.getElementById('edit-identifiers-doi');
            if (doiFeld && !doiFeld.value.trim() && daten.doi) {
                setzeFeldWert(doiFeld, daten.doi);
                hinweise.push(`DOI ${daten.doi} eingetragen.`);
            }

            knopf.textContent = '✅ Importiert (Scopus)';
            zeige(hinweise.join(' '), hinweise.some(h => /bitte|keine|nicht/i.test(h)) ? 'warnung' : 'ok');
        } catch (err) {
            knopf.textContent = standardText;
            zeige('Scopus-Import fehlgeschlagen: ' + err.message, 'fehler');
        } finally {
            knopf.disabled = false;
            setTimeout(() => { if (!knopf.disabled) knopf.textContent = standardText; }, 2500);
        }
    });
}

function insertHybridTag() {
    let noteField = document.getElementById('edit-notes');
    if (!noteField) {
        const labels = document.querySelectorAll('label');
        for (const label of labels) {
            if (((label.innerText || label.textContent || '')).includes('Additional Information')) {
                const id = label.getAttribute('for');
                if (id) noteField = document.getElementById(id); break;
            }
        }
    }
    if (noteField) {
        const currentVal = noteField.value;
        if (!currentVal.includes('#hybrid')) {
            const newVal = currentVal ? currentVal.trim() + " #hybrid" : "#hybrid";
            noteField.value = newVal;
            noteField.dispatchEvent(new Event('input', { bubbles: true }));
            noteField.dispatchEvent(new Event('change', { bubbles: true }));
        }
        noteField.focus();
        noteField.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else { alert("Feld 'Additional Information' nicht gefunden."); }
}

// --- KEYWORD MANAGER (Secure) ---
function injectKeywordManager(topicContainer) {
    const toolHeader = createEl('div');
    toolHeader.id = 'dora-keyword-manager';
    toolHeader.style.maxWidth = 'max-content';
    toolHeader.style.minWidth = '300px';

    // Header Row
    const headRow = createEl('div');
    headRow.style.cssText = "display:flex; justify-content:space-between; align-items:center;";

    const title = createEl('strong', '', '⚡ Keyword Manager');
    const sortBtn = createEl('button', 'dora-helper-button', 'Edit & Sort');
    sortBtn.id = 'dora-enable-sort';
    sortBtn.type = 'button';
    sortBtn.style.cssText = "padding:2px 8px; font-size:0.8em;";

    headRow.appendChild(title);
    headRow.appendChild(sortBtn);
    toolHeader.appendChild(headRow);

    // List
    const ul = createEl('ul');
    ul.id = 'dora-keyword-list';
    toolHeader.appendChild(ul);

    // Hint
    const hint = createEl('div', '', '');
    hint.id = 'dora-drag-hint';
    hint.style.cssText = "display:none; font-size:0.8em; color:#666; margin-top:5px;";
    hint.appendChild(document.createTextNode('📝 Bearbeiten möglich. '));
    const b = createEl('b', '', '☰ Griff ziehen');
    hint.appendChild(b);
    hint.appendChild(document.createTextNode(' zum Sortieren.'));
    toolHeader.appendChild(hint);

    const tagList = topicContainer.querySelector('.tag-list') || topicContainer.querySelector('.xml-form-elements-tags') || topicContainer.querySelector('div[class*="tags"]');
    if (tagList) tagList.insertAdjacentElement('beforebegin', toolHeader);
    else topicContainer.appendChild(toolHeader);

    sortBtn.addEventListener('click', () => {
        isKeywordManagerOpen = true;
        loadKeywordsIntoManager(topicContainer);
    });

    if (isKeywordManagerOpen) {
        loadKeywordsIntoManager(topicContainer);
    }
}

function loadKeywordsIntoManager(topicContainer) {
    const list = document.getElementById('dora-keyword-list');
    list.replaceChildren();
    const loading = createEl('li', '', 'Lade Einstellungen...');
    loading.style.cssText = 'padding:10px; color:#666;';
    list.appendChild(loading);

    document.getElementById('dora-drag-hint').style.display = 'block';

    loadExceptionsFromStorage(() => {
        list.replaceChildren();
        const hiddenInputs = topicContainer.querySelectorAll('input[type="hidden"].form-tag, input[name^="topics"].form-tag');

        hiddenInputs.forEach((input) => {
            if (!input.value) return;
            const formattedValue = formatKeyword(input.value);
            const li = createEl('li', 'dora-keyword-item');

            // Input
            const inputField = createEl('input', 'dora-keyword-input');
            inputField.type = 'text';
            inputField.value = formattedValue;

            // Hausschreibweise aus DORA nachziehen, sobald sie vorliegt
            keywordSchreibweiseNachziehen(inputField, input.value);

            // Handle
            const handle = createEl('span', 'dora-drag-handle', '☰');
            handle.title = "Ziehen zum Sortieren";

            handle.setAttribute('draggable', 'true');

            li.appendChild(inputField);
            li.appendChild(handle);

            bindItemEvents(li, topicContainer);
            list.appendChild(li);
        });
        topicContainer.classList.add('original-keywords-hidden');
        syncKeywordsBackToDora(topicContainer);
    });
}

function bindItemEvents(liItem, topicContainer) {
    const handle = liItem.querySelector('.dora-drag-handle');
    const input = liItem.querySelector('input');

    handle.addEventListener('mouseenter', () => { isMouseOverHandle = true; });
    handle.addEventListener('mouseleave', () => { isMouseOverHandle = false; });
    input.addEventListener('mouseenter', () => { isMouseOverHandle = false; });
    input.addEventListener('input', () => syncKeywordsBackToDora(topicContainer));
    input.addEventListener('mousedown', (e) => e.stopPropagation());

    handle.addEventListener('dragstart', function (e) {
        dragSrcEl = liItem;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', '');
        liItem.classList.add('is-dragging');
    });

    handle.addEventListener('dragend', function () {
        liItem.classList.remove('is-dragging');
        document.querySelectorAll('.dora-keyword-item').forEach(col => {
            col.classList.remove('drop-target-top', 'drop-target-bottom');
        });
    });

    liItem.addEventListener('dragover', function (e) {
        if (e.preventDefault) e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (this === dragSrcEl) return;

        const rect = this.getBoundingClientRect();
        const relY = (e.clientY - rect.top) / rect.height;

        document.querySelectorAll('.dora-keyword-item').forEach(el => {
            if (el !== this) el.classList.remove('drop-target-top', 'drop-target-bottom');
        });

        if (relY < 0.5) {
            this.classList.add('drop-target-top');
            this.classList.remove('drop-target-bottom');
        } else {
            this.classList.add('drop-target-bottom');
            this.classList.remove('drop-target-top');
        }
        return false;
    });

    liItem.addEventListener('dragleave', function (e) {
        if (this.contains(e.relatedTarget)) return;
        this.classList.remove('drop-target-top', 'drop-target-bottom');
    });

    liItem.addEventListener('drop', function (e) {
        if (e.stopPropagation) e.stopPropagation();
        this.classList.remove('drop-target-top', 'drop-target-bottom');

        if (dragSrcEl !== this) {
            const rect = this.getBoundingClientRect();
            const relY = (e.clientY - rect.top) / rect.height;
            if (relY < 0.5) this.parentNode.insertBefore(dragSrcEl, this);
            else this.parentNode.insertBefore(dragSrcEl, this.nextSibling);
            syncKeywordsBackToDora(topicContainer);
        }
        return false;
    });
}

function syncKeywordsBackToDora(topicContainer) {
    const newValues = [];
    document.querySelectorAll('#dora-keyword-list li input').forEach(input => {
        newValues.push(input.value);
    });
    const hiddenInputs = topicContainer.querySelectorAll('input[type="hidden"].form-tag');
    const visibleSpans = topicContainer.querySelectorAll('.tag-list > span, .xml-form-elements-tags > span');
    for (let i = 0; i < hiddenInputs.length; i++) {
        if (newValues[i] !== undefined) {
            hiddenInputs[i].value = newValues[i];
            if (visibleSpans[i]) {
                visibleSpans[i].title = newValues[i];
                const textSpan = visibleSpans[i].querySelector('.edit-tag');
                if (textSpan) textSpan.innerText = newValues[i];
            }
        }
    }
}

// --- TAG BUTTONS FOR ADDITIONAL INFORMATION ---
function injectTagButtons() {
    // Suche nach dem Additional Information Textarea
    let addInfoArea = document.querySelector('textarea[name*="additional_information"]');

    // Fallback: Suche über Label
    if (!addInfoArea) {
        const labels = Array.from(document.querySelectorAll('label'));
        const targetLabel = labels.find(l => ((l.innerText || l.textContent || '')).includes('Additional Information') || ((l.innerText || l.textContent || '')).includes('Additional information'));
        if (targetLabel) {
            const id = targetLabel.getAttribute('for');
            if (id) addInfoArea = document.getElementById(id);
        }
    }

    if (!addInfoArea || addInfoArea.dataset.hasTagButtons) return;
    addInfoArea.dataset.hasTagButtons = "true";

    const container = createEl('div');
    container.style.cssText = 'display:flex; gap:5px; flex-wrap:wrap; margin-top:5px;';

    // Check context (WSL only for #CERC)
    const isWSL = window.location.href.toLowerCase().includes('/wsl');

    const tags = [
        {
            label: '#hybrid', id: 'dora-tag-hybrid',
            title: 'Hybrid Open Access: Artikel in einem Subskriptionsjournal, der einzeln OA gestellt wurde.',
            // Aussehen steuert markHybridTagButton (neutral bzw. orange)
            insert: insertHybridTag
        },
        { label: '#other_journal_contribution', title: 'Editorials, Letters, Introductions, Commentary, Book Reviews, etc. (nur Journal Articles). Bei Unsicherheiten lieber taggen! Short communication nicht taggen.' },
        { label: '#present_address', title: 'Keine 4RI-Affiliation, aber "Present address" vorhanden. Bitte mit Initialen und Nachnamen angeben.', prompt: true },
        { label: '#corporate', title: 'Unter den Autoren befindet sich eine Körperschaft.' },
        { label: '#green', title: 'Artikel darf gemäss Policy des Verlags in der Published Version Open Access gemacht werden; ggfs. ist ein Embargo einzuhalten; Tag wird nur von JHB verwendet.', customStyle: 'background-color: #f0fff4; border-color: #c6f6d5; color: #22543d;' },
        { label: '#CERC', title: 'CERC-Publikationen (ab 2021). Journal Articles (ab 2022) nur wenn Affiliation auf Paper. Auch bei Meldung durch Autor/Admin (Notiz in Lib4RI-Notes).', show: isWSL }
    ];

    tags.forEach(tag => {
        if (tag.hasOwnProperty('show') && !tag.show) return;

        const btn = createEl('button', 'dora-box-btn btn-secondary');
        btn.innerText = tag.label;
        btn.title = tag.title;
        if (tag.id) btn.id = tag.id;
        let baseStyle = 'padding: 2px 8px; font-size: 0.85em; background: #e2e8f0; border: 1px solid #cbd5e0; border-radius: 3px; cursor: pointer; color: #2d3748; width: auto;';
        if (tag.customStyle) baseStyle += tag.customStyle;
        btn.style.cssText = baseStyle;

        btn.onclick = (e) => {
            e.preventDefault();

            // Eigene Einfüge-Logik (z.B. #hybrid: ans Ende, ohne Dublette)
            if (tag.insert) { tag.insert(); return; }

            let valueToInsert = tag.label;

            if (tag.prompt) {
                const name = prompt('Bitte Initialen und Nachnamen eingeben (z.B. A.B. Dennis):');
                if (!name) return;
                valueToInsert = `${tag.label}: ${name}`;
            }

            insertAtCursor(addInfoArea, valueToInsert);
            addInfoArea.dispatchEvent(new Event('input', { bubbles: true }));
            addInfoArea.dispatchEvent(new Event('change', { bubbles: true }));
        };
        container.appendChild(btn);
    });

    addInfoArea.parentNode.appendChild(container);

    // Falls der DOI-Abgleich schon gelaufen ist, Markierung nachziehen
    if (lastOaIsHybrid !== null) markHybridTagButton(lastOaIsHybrid);
}

// Markiert den #hybrid-Tag, wenn der Abgleich Hybrid-OA erkannt hat
function markHybridTagButton(isHybrid) {
    lastOaIsHybrid = !!isHybrid;
    const btn = document.getElementById('dora-tag-hybrid');
    if (!btn) return;

    // Grundstil beibehalten, nur Farbgebung und Schein austauschen
    btn.style.cssText = btn.style.cssText.replace(/(background|border|color|font-weight|box-shadow)[^;]*;\s*/g, '')
        + (isHybrid ? HYBRID_STYLE_AKTIV : HYBRID_STYLE_NEUTRAL);

    btn.title = isHybrid
        ? 'Hybrid Open Access laut Abgleich (Unpaywall) – Tag setzen.'
        : 'Hybrid Open Access: Artikel in einem Subskriptionsjournal, der einzeln OA gestellt wurde.';
}

function insertAtCursor(myField, myValue) {
    if (myField.selectionStart || myField.selectionStart == '0') {
        var startPos = myField.selectionStart;
        var endPos = myField.selectionEnd;

        let prefix = "";
        if (startPos > 0 && myField.value[startPos - 1] !== ' ' && myField.value[startPos - 1] !== '\n') {
            prefix = " ";
        }

        myField.value = myField.value.substring(0, startPos)
            + prefix + myValue
            + myField.value.substring(endPos, myField.value.length);

        myField.selectionStart = startPos + myValue.length + prefix.length;
        myField.selectionEnd = startPos + myValue.length + prefix.length;
        myField.focus();
    } else {
        myField.value += (myField.value.length > 0 ? " " : "") + myValue;
    }
}

// --- BULK DATA ENTRY TOOL ---
// --- Bulk Copy & Paste direkt an den Feldern ---
// Autoren, Editoren und Keywords bekommen je einen Knopf "Liste einfügen" über
// dem Feld; er klappt Eingabefeld, Trenner-Auswahl und Übernahme-Knopf auf.
// (Früher ein schwebender Kasten, erreichbar über das Logo der DOI-Box.)
const BULK_TRENNER = {
    personen: [
        ['auto', 'Automatisch (Erraten)'], [';', 'Semikolon (;)'], [',', 'Komma (,)'],
        ['\\n', 'Zeilenumbruch (Enter)'], ['and', 'And / &']
    ],
    keywords: [
        ['auto', 'Automatisch (Erraten)'], [',', 'Komma (,)'], [';', 'Semikolon (;)'],
        ['\\n', 'Zeilenumbruch (Enter)'], ['-', 'Strich (-)'], ['punkt', 'Punkt (·, •, cdot)']
    ]
};

const BULK_FELDER = [
    {
        art: 'author', container: () => document.querySelector('.form-item-authors'),
        titel: '👥 Autoren als Liste einfügen', knopf: 'Autoren einfügen', trenner: 'personen',
        beispiel: 'Beispiel: Müller, Thomas; Meier, Beat, Dr.; John Doe...',
        ausfuehren: (text, sep) => processBulkAuthors(text, sep),
        meldung: () => 'Erledigt!'
    },
    {
        art: 'editor', container: () => document.querySelector('.form-item-host-editor'),
        titel: '✍️ Editoren als Liste einfügen', knopf: 'Editoren einfügen', trenner: 'personen',
        beispiel: 'Beispiel: Müller, Thomas; Meier, Beat (Eds.)',
        ausfuehren: (text, sep) => processBulkEditors(text, sep),
        meldung: (anzahl) => anzahl ? `${anzahl} eingefügt` : 'Keine Editorfelder gefunden'
    },
    {
        art: 'keyword', container: () => findKeywordContainer(),
        titel: '🏷️ Keywords als Liste einfügen', knopf: 'Keywords einfügen', trenner: 'keywords',
        beispiel: 'Beispiel: Climate change, hydrology, water quality...',
        ausfuehren: (text, sep) => processBulkKeywords(text, sep),
        meldung: () => 'Erledigt!'
    }
];

// Knopf und Kasten je Feld werden einmal gebaut und hier gehalten. Drupal baut das
// Feld bei "Add another" per AJAX neu auf und wirft sie dabei aus dem DOM;
// scanAndInject (MutationObserver) haengt dieselben Elemente danach wieder ein,
// so bleiben eingetippter Text und Statusmeldung erhalten.
const bulkElemente = {};

function injectBulkDataTool() {
    BULK_FELDER.forEach(feld => {
        const container = feld.container();
        if (!container) return;
        const teile = bulkElemente[feld.art] || (bulkElemente[feld.art] = bulkBlockBauen(feld));
        if (teile.umschalter.isConnected && container.contains(teile.umschalter)) return;
        // Feldtitel: direktes <label> des Drupal-Formularelements
        const label = container.querySelector(':scope > label');
        if (label) {
            // Knopf direkt hinter den Titeltext (nicht ins <label>, dessen Text
            // anderswo als Feldname gelesen wird), Kasten darunter
            label.style.display = 'inline';
            // Abstand nach unten: das <label> ist jetzt inline und bringt keinen
            // eigenen Abstand mehr mit, sonst klebt der Knopf an der Panel-Umrandung
            teile.umschalter.style.margin = '2px 0 8px 8px';
            label.insertAdjacentElement('afterend', teile.umschalter);
            teile.umschalter.insertAdjacentElement('afterend', teile.koerper);
        } else {
            // Unbekannter Aufbau: wie bisher als eigene Zeile vor das Feld
            teile.umschalter.style.margin = '0';
            container.insertAdjacentElement('beforebegin', teile.umschalter);
            teile.umschalter.insertAdjacentElement('afterend', teile.koerper);
        }
    });
}

function bulkBlockBauen(feld) {
    const umschalter = createEl('button', 'dora-helper-button dora-bulk-inline', '📋 ' + feld.titel.replace(/^\S+\s/, '') + ' ▾');
    umschalter.id = 'dora-bulk-' + feld.art;
    umschalter.type = 'button';
    umschalter.style.cssText = 'padding: 2px 8px; font-size: 0.85em; font-family: sans-serif; vertical-align: baseline;';

    const koerper = createEl('div', 'dora-bulk-inline');
    koerper.id = 'dora-bulk-' + feld.art + '-kasten';
    koerper.style.cssText = 'display: none; margin: 6px 0; padding: 10px; font-size: 13px; font-family: sans-serif; border: 1px solid #17a2b8; border-radius: 4px; background: #f8f9fa; max-width: 560px;';

    const zeile = createEl('div');
    zeile.style.cssText = 'display: flex; gap: 10px; margin-bottom: 5px; align-items: center;';
    const lab = createEl('label', '', 'Trennen durch:');
    lab.style.fontSize = '11px';
    const auswahl = createEl('select');
    auswahl.id = 'dora-bulk-' + feld.art + '-sep';
    auswahl.style.cssText = 'font-size: 11px; padding: 2px;';
    BULK_TRENNER[feld.trenner].forEach(([wert, text]) => {
        const o = createEl('option', '', text); o.value = wert; auswahl.appendChild(o);
    });
    zeile.appendChild(lab); zeile.appendChild(auswahl);

    const eingabe = createEl('textarea');
    eingabe.id = 'dora-bulk-' + feld.art + '-text';
    eingabe.placeholder = feld.beispiel;
    eingabe.style.cssText = 'width: 100%; height: 60px; margin-bottom: 5px; padding: 5px; box-sizing: border-box;';

    const fuss = createEl('div');
    const los = createEl('button', 'form-submit', feld.knopf);
    los.id = 'dora-bulk-' + feld.art + '-btn';
    los.type = 'button';
    los.style.cssText = 'padding: 4px 10px; background: #28a745; border-color: #28a745; color: white;';
    const status = createEl('span');
    status.id = 'dora-bulk-' + feld.art + '-status';
    status.style.cssText = 'margin-left: 10px; color: green; font-weight: bold;';
    fuss.appendChild(los); fuss.appendChild(status);

    koerper.appendChild(zeile); koerper.appendChild(eingabe); koerper.appendChild(fuss);

    umschalter.addEventListener('click', (e) => {
        e.preventDefault();
        const offen = koerper.style.display !== 'none';
        koerper.style.display = offen ? 'none' : 'block';
        umschalter.textContent = '📋 ' + feld.titel.replace(/^\S+\s/, '') + (offen ? ' ▾' : ' ▴');
        if (!offen) eingabe.focus();
    });

    los.addEventListener('click', async (e) => {
        e.preventDefault();
        const text = eingabe.value.trim();
        if (!text) return;
        const alt = los.textContent;
        los.textContent = 'Verarbeite...';
        los.disabled = true;
        let ergebnis;
        try {
            ergebnis = await feld.ausfuehren(text, auswahl.value);
        } finally {
            los.textContent = alt;
            los.disabled = false;
        }
        status.textContent = feld.meldung(ergebnis);
        eingabe.value = '';
        setTimeout(() => { status.textContent = ''; }, 3000);
    });
    return { umschalter, koerper };
}

// Namensliste zerlegen ("Mueller, Thomas; John Doe ...") - fuer Autoren und Editoren
function parseNamensliste(text, separatorMode) {
    let sep = separatorMode;
    if (sep === 'auto') {
        const counts = {
            ';': (text.match(/;/g) || []).length,
            '\\n': (text.match(/\n/g) || []).length,
            'and': (text.match(/\s+and\s+|\s+&\s+/gi) || []).length,
            ',': (text.match(/,/g) || []).length
        };

        // Prioritized detection: Semicolons and Newlines are stronger indicators of author separation than commas.
        if (counts[';'] > 0) sep = ';';
        else if (counts['\\n'] > 0) sep = '\\n';
        else if (counts['and'] > 0) sep = 'and';
        else if (counts[','] > 0) sep = ',';
        else sep = ';';
    }

    let rawList = [];
    if (sep === '\\n') {
        rawList = text.split(/\n/);
    } else if (sep === 'and') {
        rawList = text.split(/\s+and\s+|\s+&\s+/i);
    } else {
        rawList = text.split(sep);
    }

    const parsedAuthors = [];
    rawList.forEach(item => {
        let clean = item.trim();
        if (!clean) return;

        // Remove trailing affiliation markers (e.g., "a 1", "b,c", "*", "†", superscripts)
        // Matches trailing spaces/commas followed by single lowercase letters, digits, or common symbols
        clean = clean.replace(/(?:[\s,]*\b(?:[a-z]|\d+)\b|[\s,]*[*†‡¹²³⁴⁵⁶⁷⁸⁹⁰ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖ]+)+$/, '').trim();

        let family = '';
        let given = '';

        if (clean.includes(',')) {
            const parts = clean.split(',');
            family = parts.shift().trim();
            given = parts.join(',').trim();
        } else {
            const parts = clean.split(/\s+/);
            if (parts.length > 1) {
                family = parts.pop();
                given = parts.join(' ');
            } else {
                family = clean;
            }
        }
        parsedAuthors.push({ family, given });
    });

    return parsedAuthors;
}

async function processBulkAuthors(text, separatorMode) {
    // Den Affiliations-Knopf bewusst nicht ausloesen: nur mit dem Namen
    // trifft er oft das falsche interne Autorenobjekt.
    return fuellePersonenZeilen('autoren', parseNamensliste(text, separatorMode));
}

async function processBulkEditors(text, separatorMode) {
    // Optionale Herausgeber-Zusaetze wie "(Eds.)", "(ed.)", "Hrsg." entfernen
    const bereinigt = text.replace(/\(\s*(eds?|hrsg|editors?)\.?\s*\)|\b(eds?|hrsg)\.(?=\s|$)/gi, '');
    return fuellePersonenZeilen('editoren', parseNamensliste(bereinigt, separatorMode));
}

// Punkte, die Verlage zwischen Keywords setzen: Mittelpunkt, Aufzaehlungs-
// zeichen, Operator-Punkte, Katakana-Punkt und die Symbol-Schrift-Bullets
// (Private Use Area), die beim Kopieren aus Word-PDFs entstehen; dazu das
// Ersatzzeichen, wenn ein solcher Punkt beim Kopieren verloren ging.
const KEYWORD_PUNKT_RE = /[\u00B7\u2022\u2027\u2219\u22C5\u25CF\u25AA\u25E6\u30FB\uF0A7\uF0B7\uFFFD]/g;
// "\cdot" bzw. "cdot" aus LaTeX-PDFs, oft ohne Leerzeichen am naechsten Wort
// ("impact cdotSnow"), auch in $...$
const KEYWORD_CDOT_RE = /\$?\s*\\?cdot\s*\$?(?=\s|\p{Lu}|\p{N}|$)/gu;
const KEYWORD_PUNKT_MARKE = '\u0001';

// Text aus dem Bulk-Feld in einzelne Keywords zerlegen. Punkte und "cdot"
// trennen immer; im Modus "auto" gewinnen sie vor Komma & Co., weil Verlage
// sie nur als Trenner verwenden.
function keywordsZerlegen(text, separatorMode) {
    let t = (text || '')
        // Ueberschrift mitkopiert ("Keywords:", "Key words", "Schlüsselwörter:")
        .replace(/^\s*(key\s*-?\s*words?|index terms|schlagw(ö|oe)rter|schl(ü|ue)sselw(ö|oe)rter|mots[- ]cl(é|e)s|parole chiave)\s*[:：.—–-]?\s*/i, '')
        .replace(KEYWORD_CDOT_RE, KEYWORD_PUNKT_MARKE)
        .replace(KEYWORD_PUNKT_RE, KEYWORD_PUNKT_MARKE);
    const hatPunkte = t.includes(KEYWORD_PUNKT_MARKE);

    let sep = separatorMode;
    if (sep === 'auto') {
        if (hatPunkte) {
            sep = 'punkt';
        } else {
            const counts = {
                ',': (t.match(/,/g) || []).length,
                ';': (t.match(/;/g) || []).length,
                '\\n': (t.match(/\n/g) || []).length,
                '-': (t.match(/-/g) || []).length
            };
            let maxCount = 0;
            sep = ',';
            for (const [key, count] of Object.entries(counts)) {
                if (count > maxCount) {
                    maxCount = count;
                    sep = key;
                }
            }
        }
    }

    let rawList = t.split(KEYWORD_PUNKT_MARKE);
    if (sep === '\\n') rawList = rawList.flatMap(k => k.split(/\n/));
    else if (sep !== 'punkt') rawList = rawList.flatMap(k => k.split(sep));

    return rawList
        .map(k => k.replace(/\s+/g, ' ').trim().replace(/^[,;.\s]+|[,;\s]+$/g, ''))
        // Schlusspunkt der Liste weg, Abkuerzungen mit mehreren Punkten ("U.S.") bleiben
        .map(k => (k.match(/\./g) || []).length === 1 && k.endsWith('.') ? k.slice(0, -1).trim() : k)
        .filter(k => k.length > 0);
}

async function processBulkKeywords(text, separatorMode) {
    const keywords = keywordsZerlegen(text, separatorMode);
    if (keywords.length === 0) return;

    // We use an async loop and re-fetch elements because Drupal AJAX replaces the DOM!
    for (const kw of keywords) {
        const container = findKeywordContainer();
        if (!container) {
            console.warn("Keyword-Feld konnte nicht gefunden werden.");
            break;
        }

        const tagInput = container.querySelector('input[type="text"].form-text, input.tag-input');
        const addBtn = container.querySelector('input[type="image"][src*="add.png"]');

        if (tagInput && addBtn) {
            // Schon beim Einfügen in DORAs Hausschreibweise bringen
            tagInput.value = await keywordSchreibweiseVersprochen(kw);
            tagInput.dispatchEvent(new Event('input', { bubbles: true }));
            tagInput.dispatchEvent(new Event('change', { bubbles: true }));

            await new Promise(r => setTimeout(r, 100));

            // Trigger the Add button
            addBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));

            // Wait for the AJAX call to replace the DOM (tagInput will be detached)
            let waitLimit = 40; // max 2000ms
            while (waitLimit > 0 && document.body.contains(tagInput)) {
                await new Promise(r => setTimeout(r, 50));
                waitLimit--;
            }

            await new Promise(r => setTimeout(r, 200)); // Let the new DOM settle

        } else if (tagInput) {
            // Fallback for simple textareas or standard text inputs without an Add button
            let current = tagInput.value.trim();
            if (current && !current.endsWith(',')) current += ', ';
            tagInput.value = current + kw;
            tagInput.dispatchEvent(new Event('input', { bubbles: true }));
            tagInput.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
            const textarea = container.querySelector('textarea');
            if (textarea) {
                let current = textarea.value.trim();
                if (current && !current.endsWith(',')) current += ', ';
                textarea.value = current + kw;
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
                textarea.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }
    }
}

function injectDoraAutocompletes() {
    const fields = [
        { id: 'edit-confinfo-confname', solrField: 'mods_name_conference_ms' },
        { id: 'edit-host-titleinfo-title', solrField: 'mods_relatedItem_host_titleInfo_title_ms' },
        { id: 'edit-host-series-titleinfo-title', solrField: 'mods_relatedItem_host_relatedItem_series_titleInfo_title_ms' },
        { id: 'edit-host-series-issn', solrField: 'mods_relatedItem_host_relatedItem_series_identifier_issn_ms' }
    ];

    // Conditionally add Publisher autocomplete if NOT a Journal Article
    const pubTypeEl = document.getElementById('edit-publication-type');
    const isJournalArticle = pubTypeEl && pubTypeEl.value === 'Journal Article';

    if (!isJournalArticle) {
        fields.push({ id: 'edit-host-origininfo1-0-publisher', solrField: 'mods_originInfo_publisher_ms' });
        fields.push({ id: 'edit-origininfo1-0-publisher', solrField: 'mods_originInfo_publisher_ms' });
        fields.push({ id: 'edit-host-origininfo-0-publisher', solrField: 'mods_originInfo_publisher_ms' });
        fields.push({ id: 'edit-origininfo-0-publisher', solrField: 'mods_originInfo_publisher_ms' });
    }

    fields.forEach(field => {
        let input = document.getElementById(field.id);

        // Fallback for Series ISSN or if the ID is not an input
        if (!input || (input.tagName !== 'INPUT' && input.tagName !== 'TEXTAREA')) {
            if (field.id.includes('issn')) input = findField('ISSN') || findField('Series ISSN') || input;
            else if (field.id.includes('confname')) input = findField('Conference Name') || input;
        }

        if (!input || input.dataset.doraAutocompleteAttached) return;
        if (input.tagName !== 'INPUT' && input.tagName !== 'TEXTAREA') return;

        dhLog('DORA Helper: Attaching custom autocomplete to', field.id);
        input.dataset.doraAutocompleteAttached = "true";
        attachCustomAutocomplete(input, field);
    });
}


// Custom dropdown autocomplete for <input> and <textarea> elements
function attachCustomAutocomplete(inputEl, field) {
    const wrapper = inputEl.closest('.form-item') || inputEl.parentNode;
    wrapper.style.position = 'relative';

    const dropdownId = `dora-dropdown-${field.id}`;
    let dropdown = document.getElementById(dropdownId);
    if (!dropdown) {
        dropdown = createEl('div', 'dora-autocomplete-dropdown');
        dropdown.id = dropdownId;
        Object.assign(dropdown.style, {
            position: 'absolute',
            top: '100%',
            left: '0',
            minWidth: '100%',
            width: 'max-content',
            maxWidth: '1200px',
            maxHeight: '200px',
            overflowY: 'auto',
            overflowX: 'auto',
            backgroundColor: '#fff',
            border: '1px solid #ccc',
            borderTop: 'none',
            borderRadius: '0 0 4px 4px',
            boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
            zIndex: '9999',
            display: 'none'
        });
        inputEl.insertAdjacentElement('afterend', dropdown);
    }

    inputEl.setAttribute('autocomplete', 'off');

    let debounceTimer;
    let selectedIndex = -1;

    inputEl.addEventListener('input', () => {
        const query = inputEl.value.trim();
        dhLog('DORA Helper: Autocomplete input event', { fieldId: field.id, query, queryLength: query.length });
        if (query.length < 3) {
            dropdown.style.display = 'none';
            dropdown.replaceChildren();
            return;
        }

        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            dhLog('DORA Helper: Triggering fetch for', field.id);
            fetchSolrSuggestions(field.solrField, query, (results) => {
                dhLog('DORA Helper: Got results for', field.id, ':', results.length, 'items');
                dropdown.replaceChildren();
                selectedIndex = -1;

                if (results.length === 0) {
                    dropdown.style.display = 'none';
                    return;
                }

                results.forEach((name, idx) => {
                    const item = createEl('div', 'dora-autocomplete-item', name.trim());
                    Object.assign(item.style, {
                        padding: '8px 12px',
                        cursor: 'pointer',
                        borderBottom: '1px solid #eee',
                        fontSize: '13px',
                        whiteSpace: 'nowrap'
                    });
                    item.addEventListener('mouseenter', () => {
                        item.style.backgroundColor = '#f0f0f0';
                    });
                    item.addEventListener('mouseleave', () => {
                        item.style.backgroundColor = '#fff';
                    });
                    item.addEventListener('click', () => {
                        inputEl.value = name.trim();
                        dropdown.style.display = 'none';
                        inputEl.focus();
                        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                        inputEl.dispatchEvent(new Event('change', { bubbles: true }));

                        // Trigger fetching if this is the conference field
                        if (field.id === 'edit-confinfo-confname') {
                            fetchConferenceDetails(name.trim());
                        }
                    });
                    dropdown.appendChild(item);
                });

                dropdown.style.display = 'block';
            });
        }, 400);
    });

    // Keyboard navigation
    inputEl.addEventListener('keydown', (e) => {
        const items = dropdown.querySelectorAll('.dora-autocomplete-item');
        if (items.length === 0 || dropdown.style.display === 'none') return;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            selectedIndex = Math.min(selectedIndex + 1, items.length - 1);
            updateSelection(items, selectedIndex);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            selectedIndex = Math.max(selectedIndex - 1, 0);
            updateSelection(items, selectedIndex);
        } else if (e.key === 'Enter' && selectedIndex >= 0) {
            e.preventDefault();
            inputEl.value = items[selectedIndex].textContent;
            dropdown.style.display = 'none';
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            inputEl.dispatchEvent(new Event('change', { bubbles: true }));

            // Trigger fetching if this is the conference field
            if (field.id === 'edit-confinfo-confname') {
                fetchConferenceDetails(inputEl.value.trim());
            }
        } else if (e.key === 'Escape') {
            dropdown.style.display = 'none';
        }
    });

    // Close on outside click
    document.addEventListener('click', (e) => {
        if (!inputEl.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.style.display = 'none';
        }
    });
}

function updateSelection(items, index) {
    items.forEach((item, i) => {
        item.style.backgroundColor = i === index ? '#e6f3ff' : '#fff';
    });
    if (items[index]) {
        items[index].scrollIntoView({ block: 'nearest' });
    }
}

// Shared Solr fetch function
function fetchSolrSuggestions(solrField, query, callback) {
    const solrUrl = `http://lib-dora-prod1.emp-eaw.ch:8080/solr/collection1/select?q=*:*&rows=0&facet=true&facet.limit=15&wt=json&facet.field=${solrField}&facet.prefix=${encodeURIComponent(query)}&_=${Date.now()}`;

    dhLog('DORA Helper: Fetching Solr suggestions', { solrField, query, solrUrl });

    chrome.runtime.sendMessage({
        action: "searchAutocomplete",
        url: solrUrl
    }, (response) => {
        dhLog('DORA Helper: Solr response', response);
        if (response && response.success && response.data) {
            const facetFields = response.data.facet_counts?.facet_fields;
            const facetData = facetFields ? facetFields[solrField] : null;
            dhLog('DORA Helper: facetData for', solrField, ':', facetData);

            if (facetData && Array.isArray(facetData)) {
                // Solr returns [Value1, Count1, Value2, Count2, ...]
                const results = facetData.filter((_, i) => i % 2 === 0).filter(Boolean);
                callback(results);
                return;
            }
        }
        callback([]);
    });
}

function getDoraBaseUrl() {
    const path = window.location.pathname;
    const segments = path.split('/').filter(s => s.length > 0);
    // Erkennt psi, eawag, empa oder wsl aus der URL
    if (segments.length > 0 && ['psi', 'eawag', 'empa', 'wsl'].includes(segments[0].toLowerCase())) {
        return `${window.location.origin}/${segments[0]}`;
    }
    return window.location.origin;
}

function loadExceptionsFromStorage(callback) {
    chrome.storage.sync.get({
        exceptionList: `x-ray -> X-ray\nx-rays -> X-rays\ndna -> DNA\nrna -> RNA\nph -> pH\nnmr -> NMR\nhplc -> HPLC\nuv -> UV\nir -> IR\npcr -> PCR\ntem -> TEM\nsem -> SEM\nafm -> AFM\nxps -> XPS\nswitzerland -> Switzerland\nzurich -> Zurich`
    }, function (items) {
        cachedExceptions = [];
        const lines = items.exceptionList.split('\n');
        lines.forEach(line => {
            if (!line.includes('->')) return;
            const parts = line.split('->');
            const pat = parts[0].trim();
            const rep = parts[1].trim();
            if (pat && rep) {
                const esc = pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                try { cachedExceptions.push({ regex: new RegExp('\\b' + esc + '\\b', 'gi'), replacement: rep }); } catch (e) { }
            }
        });
        if (callback) callback();
    });
}

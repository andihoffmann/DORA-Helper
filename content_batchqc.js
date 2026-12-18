// content_batchqc.js - Dora Lib4ri Helper: Batch-QC-Dashboard
// Teil des Inhaltsskripts; Reihenfolge siehe manifest.json (content.js zuerst).

// --- BATCH QC DASHBOARD ---

function isSearchPage() {
    const loc = window.location.href.toLowerCase();
    const path = window.location.pathname.toLowerCase();
    return loc.includes('/islandora/search') || loc.includes('/solr/search') || path.includes('/search');
}

function injectBatchQcButton() {
    try {
        // Collect all visible PIDs on the page safely (with try-catch for URI components)
        const getPagePids = () => {
            const pids = new Set();
            document.querySelectorAll('a[href*="/islandora/object/"]').forEach(a => {
                try {
                    const hrefAttr = a.getAttribute('href');
                    if (!hrefAttr) return;
                    const href = decodeURIComponent(hrefAttr);
                    const match = href.match(/islandora\/object\/([a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+)/);
                    if (match) {
                        pids.add(match[1]);
                    }
                } catch (err) {
                    // Fallback to raw non-decoded match if decoding fails
                    const hrefAttr = a.getAttribute('href');
                    if (hrefAttr) {
                        const match = hrefAttr.match(/islandora\/object\/([a-zA-Z0-9_%-]+:[a-zA-Z0-9_%-]+)/);
                        if (match) {
                            try {
                                pids.add(decodeURIComponent(match[1]));
                            } catch (e) {
                                pids.add(match[1].replace(/%3A/gi, ':'));
                            }
                        }
                    }
                }
            });
            return Array.from(pids);
        };

        const allPids = getPagePids();
        const bookmarkTable = document.querySelector('table.islandora-bookmark-solr-results');

        // Check if button already exists
        let btn = document.getElementById('dora-batch-qc-btn');
        if (btn) {
            // Update counts for existing button
            if (bookmarkTable) {
                const checked = document.querySelectorAll('input.islandora-bookmark-solr-results:checked');
                btn.textContent = `Batch QC Dashboard (${checked.length} selected)`;
                btn.disabled = checked.length === 0;
                btn.style.opacity = checked.length === 0 ? '0.5' : '1';
                if (checked.length === 0) {
                    btn.style.background = '#94a3b8';
                    btn.style.borderColor = '#cbd5e1';
                    btn.style.boxShadow = 'none';
                } else {
                    btn.style.background = '#22c55e';
                    btn.style.borderColor = '#16a34a';
                    btn.style.boxShadow = '0 2px 4px rgba(34, 197, 94, 0.2)';
                }
            } else {
                btn.textContent = `Batch QC visible results (${allPids.length} items)`;
                btn.disabled = allPids.length === 0;
                btn.style.opacity = allPids.length === 0 ? '0.5' : '1';
                if (allPids.length === 0) {
                    btn.style.background = '#94a3b8';
                    btn.style.borderColor = '#cbd5e1';
                    btn.style.boxShadow = 'none';
                } else {
                    btn.style.background = '#22c55e';
                    btn.style.borderColor = '#16a34a';
                    btn.style.boxShadow = '0 2px 4px rgba(34, 197, 94, 0.2)';
                }
            }
            return; // Done updating existing button!
        }

        // Find insertion container
        const targetElement = document.querySelector('table.islandora-bookmark-solr-results') ||
            document.querySelector('div.islandora-solr-search-results') ||
            document.querySelector('.islandora-solr-search') ||
            document.querySelector('.block-islandora-solr') ||
            document.querySelector('div.islandora');

        const fallbackElement = document.querySelector('#content') ||
            document.querySelector('.region-content') ||
            document.querySelector('#main');

        if (!targetElement && !fallbackElement) return;

        const container = document.createElement('div');
        container.style.cssText = 'margin: 15px 0; display: flex; align-items: center; justify-content: flex-end; gap: 10px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;';

        btn = document.createElement('button');
        btn.id = 'dora-batch-qc-btn';
        // Bewusst NICHT die Theme-Klasse 'form-submit': der Knopf hat sich
        // damit die Regeln des Admin-Themas geborgt.
        btn.className = 'dora-batch-qc-button';
        btn.type = 'button';
        btn.style.cssText = 'background-color: #22c55e; color: #fff; border: 1px solid #16a34a; font-size: 13px; font-weight: bold; border-radius: 6px; box-shadow: 0 2px 4px rgba(34, 197, 94, 0.2); transition: background 0.15s ease-in-out, box-shadow 0.15s ease-in-out;';
        setzeKnopfMasse(btn);

        const updateCount = () => {
            const currentPids = getPagePids();
            if (bookmarkTable) {
                const checked = document.querySelectorAll('input.islandora-bookmark-solr-results:checked');
                btn.textContent = `Batch QC Dashboard (${checked.length} selected)`;
                btn.disabled = checked.length === 0;
                btn.style.opacity = checked.length === 0 ? '0.5' : '1';
                if (checked.length === 0) {
                    btn.style.background = '#94a3b8';
                    btn.style.borderColor = '#cbd5e1';
                    btn.style.boxShadow = 'none';
                } else {
                    btn.style.background = '#22c55e';
                    btn.style.borderColor = '#16a34a';
                    btn.style.boxShadow = '0 2px 4px rgba(34, 197, 94, 0.2)';
                }
            } else {
                btn.textContent = `Batch QC visible results (${currentPids.length} items)`;
                btn.disabled = currentPids.length === 0;
                btn.style.opacity = currentPids.length === 0 ? '0.5' : '1';
                if (currentPids.length === 0) {
                    btn.style.background = '#94a3b8';
                    btn.style.borderColor = '#cbd5e1';
                    btn.style.boxShadow = 'none';
                } else {
                    btn.style.background = '#22c55e';
                    btn.style.borderColor = '#16a34a';
                    btn.style.boxShadow = '0 2px 4px rgba(34, 197, 94, 0.2)';
                }
            }
        };

        // Hover steckt in styles.css (.dora-batch-qc-button:hover). Per JS
        // gesetzt hinge er an onmouseenter - das feuert nur ueber der
        // Elementflaeche und faerbte per Inline-Stil, der jede Regel schlaegt.

        // Attach listener if bookmark table is present
        if (bookmarkTable) {
            bookmarkTable.addEventListener('change', (e) => {
                if (e.target.classList.contains('islandora-bookmark-solr-results') || e.target.closest('.select-all')) {
                    updateCount();
                }
            });
        }

        btn.addEventListener('click', (e) => {
            e.preventDefault();
            if (bookmarkTable) {
                const checked = document.querySelectorAll('input.islandora-bookmark-solr-results:checked');
                const pids = Array.from(checked).map(cb => cb.value);
                if (pids.length > 0) {
                    initBatchQcDashboard(pids);
                }
            } else {
                const currentPids = getPagePids();
                if (currentPids.length > 0) {
                    initBatchQcDashboard(currentPids);
                }
            }
        });

        updateCount();
        container.appendChild(btn);
        setTimeout(() => pruefeKnopfFlaeche(btn), 400);
        if (targetElement && targetElement.parentNode) {
            targetElement.parentNode.insertBefore(container, targetElement);
        } else if (fallbackElement) {
            fallbackElement.prepend(container);
        }
    } catch (e) {
        console.error("DORA Helper: Error injecting Batch QC button:", e);
    }
}

function initBatchQcDashboard(pids) {
    if (document.getElementById('dora-batch-qc-overlay')) return;

    // Session-basiertes Tracking bereits freigegebener PIDs
    let savedApproved = [];
    try {
        savedApproved = JSON.parse(sessionStorage.getItem('dora_approved_pids') || '[]');
    } catch (e) { }
    const approvedPids = new Set(savedApproved);

    const markPidAsApproved = (pid) => {
        approvedPids.add(pid);
        try {
            sessionStorage.setItem('dora_approved_pids', JSON.stringify(Array.from(approvedPids)));
        } catch (e) { }

        const item = document.getElementById(`batch-qc-item-${pid.replace(':', '-')}`);
        if (item) {
            item.classList.add('dora-approved-pid');
            item.style.borderRight = '5px solid #22c55e';
            if (currentPid !== pid) {
                item.style.background = '#f0fdf4';
                item.style.color = '#16a34a';
            }
            if (!item.querySelector('.dora-qc-yes-icon')) {
                const icon = document.createElement('span');
                icon.className = 'dora-qc-yes-icon';
                icon.textContent = ' (QC: Yes)';
                icon.style.cssText = 'color: #16a34a; font-size: 10px; font-weight: bold; margin-left: 4px;';
                item.appendChild(icon);
            }
        }
    };

    const getInstitutionPath = () => {
        const path = window.location.pathname;
        const segments = path.split('/').filter(s => s.length > 0);
        if (segments.length > 0 && ['psi', 'eawag', 'empa', 'wsl'].includes(segments[0].toLowerCase())) {
            return segments[0].toLowerCase();
        }
        return 'psi';
    };

    const overlay = document.createElement('div');
    overlay.id = 'dora-batch-qc-overlay';
    overlay.style.cssText = `
        position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
        background: #f8fafc; z-index: 100000;
        display: flex; flex-direction: column;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    `;

    // Header
    const header = document.createElement('div');
    header.style.cssText = 'padding: 12px 20px; background: #0f172a; color: #fff; display: flex; justify-content: space-between; align-items: center; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -1px rgba(0,0,0,0.06); z-index: 10;';

    const title = document.createElement('h2');
    title.textContent = 'DORA Batch QC Dashboard';
    title.style.cssText = 'margin: 0; font-size: 16px; font-weight: 700; letter-spacing: 0.5px;';
    header.appendChild(title);

    const closeBtn = document.createElement('button');
    closeBtn.textContent = 'Schließen';
    closeBtn.style.cssText = 'background: #ef4444; color: white; border: none; padding: 6px 16px; border-radius: 6px; font-weight: bold; cursor: pointer; transition: background 0.15s; font-size: 13px;';
    closeBtn.onmouseenter = () => closeBtn.style.background = '#dc2626';
    closeBtn.onmouseleave = () => closeBtn.style.background = '#ef4444';
    closeBtn.onclick = () => {
        // Ein laufender Stapellauf haengt nicht am Ueberlagerungsfenster:
        // ohne das hier blieben seine verborgenen Rahmen im Hintergrund
        // stehen und rendern weiter.
        journalStapelAufraeumen();
        overlay.remove();
    };
    header.appendChild(closeBtn);

    overlay.appendChild(header);

    // Body Grid
    const body = document.createElement('div');
    body.style.cssText = 'display: flex; flex: 1; overflow: hidden;';

    // Sidebar
    const sidebar = document.createElement('div');
    sidebar.style.cssText = 'width: 100px; background: #f1f5f9; border-right: 1px solid #e2e8f0; overflow-y: auto; padding: 6px; display: flex; flex-direction: column; gap: 6px; font-size: 11px;';

    // Middle (Form)
    const middle = document.createElement('div');
    middle.style.cssText = 'flex: 2.8; border-right: 1px solid #e2e8f0; display: flex; flex-direction: column; background: #fff; position: relative;';

    const middleToolbar = document.createElement('div');
    middleToolbar.style.cssText = 'padding: 10px 16px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: flex-end; align-items: center;';

    const approveBtn = document.createElement('button');
    approveBtn.textContent = '✅ Schnell-Freigabe (QC = Yes)';
    approveBtn.style.cssText = 'background: #22c55e; color: white; border: none; padding: 10px 24px; border-radius: 8px; cursor: pointer; font-weight: bold; font-size: 14px; box-shadow: 0 4px 6px rgba(34, 197, 94, 0.25); transition: background 0.15s, transform 0.1s;';
    approveBtn.onmouseenter = () => approveBtn.style.background = '#16a34a';
    approveBtn.onmouseleave = () => approveBtn.style.background = '#22c55e';
    approveBtn.onmousedown = () => approveBtn.style.transform = 'scale(0.97)';
    approveBtn.onmouseup = () => approveBtn.style.transform = 'scale(1)';
    approveBtn.onclick = () => approveCurrentForm();

    // Fetch actual initials for approveBtn label dynamically
    chrome.storage.local.get({ qcInitials: '' }, function (result) {
        const initials = result.qcInitials.trim();
        if (initials) {
            approveBtn.textContent = `✅ Schnell-Freigabe (QC = Yes, User = ${initials})`;
        }
    });

    const reloadBtn = document.createElement('button');
    reloadBtn.textContent = '↻ Neu laden';
    reloadBtn.style.cssText = 'background: #64748b; color: white; border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 11px; font-weight: 600; transition: background 0.15s;';
    reloadBtn.onmouseenter = () => reloadBtn.style.background = '#475569';
    reloadBtn.onmouseleave = () => reloadBtn.style.background = '#64748b';
    reloadBtn.onclick = () => { if (currentPid) loadRecord(currentPid); };

    // Journal fuer alle ausgewaehlten Datensaetze nachschlagen. Oeffnet jeden
    // Datensatz kurz in einem verborgenen iframe - erst pruefend, nach
    // ausdruecklicher Freigabe schreibend.
    const journalBtn = document.createElement('button');
    journalBtn.textContent = `⟳ Journal für alle ${pids.length} prüfen`;
    journalBtn.title = 'Schlägt für jeden ausgewählten Datensatz das Journal neu nach. '
        + 'Zeigt erst, was sich ändern würde; gespeichert wird nur nach Freigabe.';
    journalBtn.style.cssText = 'background: #3182ce; color: white; border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 11px; font-weight: 600; margin-right: 8px; transition: background 0.15s;';
    journalBtn.onmouseenter = () => journalBtn.style.background = '#2c5282';
    journalBtn.onmouseleave = () => journalBtn.style.background = '#3182ce';
    journalBtn.onclick = () => journalStapelFenster(pids, getInstitutionPath());

    middleToolbar.appendChild(journalBtn);
    middleToolbar.appendChild(reloadBtn);

    const middleIframe = document.createElement('iframe');
    middleIframe.style.cssText = 'flex: 1; border: none; width: 100%;';

    const middleBottomToolbar = document.createElement('div');
    middleBottomToolbar.style.cssText = 'padding: 12px 16px; background: #ffffff; border-top: 1px solid #e2e8f0; display: flex; justify-content: center; align-items: center; box-shadow: 0 -2px 10px rgba(0,0,0,0.05); z-index: 10;';
    middleBottomToolbar.appendChild(approveBtn);

    middle.appendChild(middleToolbar);
    middle.appendChild(middleIframe);
    middle.appendChild(middleBottomToolbar);

    // Rechte Spalte: PDF-Verwaltung des Datensatzes.
    // Die eingebettete PDF-Vorschau war hier zu starr (feste Breite, kein
    // Zoom, kein Blaettern nebenher). Die Vorschau laeuft deshalb in einem
    // eigenen Fenster; die Spalte zeigt stattdessen, welche PDFs am Objekt
    // haengen (lib4ridora_pdf_management).
    const right = document.createElement('div');
    right.style.cssText = 'flex: 1.2; display: flex; flex-direction: column; background: #f8fafc; border-left: 1px solid #e2e8f0; min-width: 320px;';

    const rightToolbar = document.createElement('div');
    rightToolbar.style.cssText = 'padding: 8px 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;';

    const rightTitle = document.createElement('span');
    rightTitle.textContent = '📎 PDF-Verwaltung';
    rightTitle.style.cssText = 'font-weight: 600; font-size: 12px; color: #475569;';
    rightToolbar.appendChild(rightTitle);

    const rightButtons = document.createElement('div');
    rightButtons.style.cssText = 'display: flex; gap: 6px; align-items: center;';

    const kleinerButton = (text, farbe, hoverFarbe, titel) => {
        const b = document.createElement('button');
        b.textContent = text;
        b.title = titel || '';
        b.style.cssText = `background: ${farbe}; color: white; border: none; padding: 6px 10px; border-radius: 6px; cursor: pointer; font-size: 11px; font-weight: 600; transition: background 0.15s;`;
        b.onmouseenter = () => b.style.background = hoverFarbe;
        b.onmouseleave = () => b.style.background = farbe;
        return b;
    };

    const pdfWindowBtn = kleinerButton('📄 PDF-Vorschau ↗', '#3b82f6', '#2563eb',
        'Oeffnet das PDF in einem eigenen, frei skalierbaren Fenster');
    const pdfTabBtn = kleinerButton('🗂 Verwaltung ↗', '#64748b', '#475569',
        'Oeffnet die PDF-Verwaltung in einem neuen Tab');
    const rightReloadBtn = kleinerButton('↻', '#64748b', '#475569', 'PDF-Verwaltung neu laden');

    rightButtons.appendChild(pdfWindowBtn);
    rightButtons.appendChild(pdfTabBtn);
    rightButtons.appendChild(rightReloadBtn);
    rightToolbar.appendChild(rightButtons);

    pdfWindowBtn.onclick = () => openPdfPreviewWindow(currentPid, false);
    pdfTabBtn.onclick = () => {
        if (currentPid) window.open(pdfManagementUrl(currentPid), '_blank');
    };
    rightReloadBtn.onclick = () => {
        if (currentPid) rightIframe.src = pdfManagementUrl(currentPid);
    };

    const rightIframe = document.createElement('iframe');
    rightIframe.style.cssText = 'flex: 1; border: none; width: 100%; background: #fff;';

    right.appendChild(rightToolbar);
    right.appendChild(rightIframe);

    // Ziehbare Trennlinie: die Breitenaufteilung war fest verdrahtet, je nach
    // Datensatz braucht man mal mehr Formular, mal mehr Dateiliste.
    const splitter = document.createElement('div');
    splitter.title = 'Breite der PDF-Spalte ziehen';
    splitter.style.cssText = 'width: 6px; cursor: col-resize; background: #e2e8f0; flex: 0 0 6px;';
    splitter.onmouseenter = () => splitter.style.background = '#94a3b8';
    splitter.onmouseleave = () => splitter.style.background = '#e2e8f0';
    splitter.onmousedown = (ev) => {
        ev.preventDefault();
        const ziehen = (e) => {
            const breite = Math.min(Math.max(window.innerWidth - e.clientX, 280), window.innerWidth * 0.7);
            right.style.flex = `0 0 ${Math.round(breite)}px`;
        };
        const beenden = () => {
            document.removeEventListener('mousemove', ziehen);
            document.removeEventListener('mouseup', beenden);
            // Iframes wieder klickbar machen
            middleIframe.style.pointerEvents = '';
            rightIframe.style.pointerEvents = '';
        };
        // Waehrend des Ziehens duerfen die Iframes die Maus nicht schlucken
        middleIframe.style.pointerEvents = 'none';
        rightIframe.style.pointerEvents = 'none';
        document.addEventListener('mousemove', ziehen);
        document.addEventListener('mouseup', beenden);
    };

    body.appendChild(sidebar);
    body.appendChild(middle);
    body.appendChild(splitter);
    body.appendChild(right);
    overlay.appendChild(body);

    let currentPid = null;

    // Load PIDs into sidebar
    pids.forEach((pid, idx) => {
        const item = document.createElement('div');
        item.style.cssText = 'padding: 10px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; cursor: pointer; user-select: none; transition: all 0.15s ease-in-out; word-break: break-all; font-weight: 500; color: #475569; box-shadow: 0 1px 2px rgba(0,0,0,0.02);';
        item.appendChild(createEl('strong', '', pid));
        item.id = `batch-qc-item-${pid.replace(':', '-')}`;

        // Falls bereits freigegeben, optischen Akzent setzen
        if (approvedPids.has(pid)) {
            item.classList.add('dora-approved-pid');
            item.style.borderRight = '5px solid #22c55e';
            item.style.background = '#f0fdf4';
            item.style.color = '#16a34a';
            const icon = document.createElement('span');
            icon.className = 'dora-qc-yes-icon';
            icon.textContent = ' (QC: Yes)';
            icon.style.cssText = 'color: #16a34a; font-size: 10px; font-weight: bold; margin-left: 4px;';
            item.appendChild(icon);
        }

        item.onmouseenter = () => {
            if (currentPid !== pid) {
                item.style.background = item.classList.contains('dora-approved-pid') ? '#e8f5e9' : '#f1f5f9';
                item.style.color = '#0f172a';
            }
        };
        item.onmouseleave = () => {
            if (currentPid !== pid) {
                item.style.background = item.classList.contains('dora-approved-pid') ? '#f0fdf4' : '#ffffff';
                item.style.color = item.classList.contains('dora-approved-pid') ? '#16a34a' : '#475569';
            }
        };

        item.onclick = () => {
            // Unhighlight all
            Array.from(sidebar.children).forEach(child => {
                const isApproved = child.classList.contains('dora-approved-pid');
                child.style.background = isApproved ? '#f0fdf4' : '#ffffff';
                child.style.borderLeft = '1px solid #e2e8f0';
                child.style.color = isApproved ? '#16a34a' : '#475569';
                child.style.boxShadow = '0 1px 2px rgba(0,0,0,0.02)';
            });
            // Highlight current
            item.style.background = '#eff6ff';
            item.style.borderLeft = '4px solid #3b82f6';
            item.style.color = '#1e3a8a';
            item.style.boxShadow = '0 2px 4px rgba(59, 130, 246, 0.05)';
            currentPid = pid;
            loadRecord(pid);
        };
        sidebar.appendChild(item);
    });

    document.body.appendChild(overlay);

    function pdfManagementUrl(pid) {
        return `/${getInstitutionPath()}/islandora/object/${encodeURIComponent(pid)}/lib4ridora_pdf_management`;
    }

    function pdfDatastreamUrl(pid) {
        return `${window.location.origin}/${getInstitutionPath()}/islandora/object/${encodeURIComponent(pid)}/datastream/PDF/view`;
    }

    // Vorschau öffnen. Je nach Einstellung entweder im mitgelieferten
    // PDF.js-Fenster oder direkt in Adobe Acrobat (Einstellung
    // "pdfOpenInAdobe"). nurWennOffen = still folgen, nicht neu oeffnen -
    // im Adobe-Modus passiert dabei bewusst nichts, sonst würde beim
    // Blättern jeder Datensatz einen Download auslösen.
    function openPdfPreviewWindow(pid, nurWennOffen) {
        if (!pid) return;

        // Ein offenes Vorschaufenster folgt dem Datensatz immer - auch im
        // Adobe-Modus. Nur der ausdrueckliche Klick entscheidet anhand der
        // Einstellung, ob Adobe geladen wird; automatische Downloads beim
        // Blaettern soll es weiterhin nicht geben.
        if (nurWennOffen) {
            oeffneInViewer(pid, true);
            return;
        }

        chrome.storage.local.get({ pdfOpenInAdobe: false }, (einstellung) => {
            if (einstellung.pdfOpenInAdobe) oeffneInAdobe(pid);
            else oeffneInViewer(pid, false);
        });
    }

    function oeffneInAdobe(pid) {
        const url = pdfDatastreamUrl(pid);
        pdfWindowBtn.textContent = '📥 lädt für Adobe …';
        chrome.runtime.sendMessage({ action: 'openPdfExternally', url: url }, (antwort) => {
            const daten = antwort && antwort.success ? antwort.data : null;
            if (daten && daten.opened) {
                pdfButtonBeschriftungSetzen(true);
                return;
            }
            if (daten && daten.downloaded) {
                // Firefox hat das Starten abgelehnt (nur aus einem Klick
                // erlaubt) - der naechste Klick holt es nach.
                pdfWindowBtn.textContent = '📂 In Adobe starten';
                pdfWindowBtn.onclick = () => {
                    chrome.runtime.sendMessage(
                        { action: 'openDownloadedFile', downloadId: daten.downloadId },
                        () => {
                            pdfWindowBtn.onclick = () => openPdfPreviewWindow(currentPid, false);
                            pdfButtonBeschriftungSetzen(true);
                        });
                };
                return;
            }
            pdfWindowBtn.textContent = '⚠ Adobe-Start fehlgeschlagen';
            dhLog('DORA Helper: Adobe-Öffnen fehlgeschlagen:',
                (antwort && antwort.error) || (daten && daten.note) || 'unbekannt');
            setTimeout(() => pdfButtonBeschriftungSetzen(true), 4000);
        });
    }

    function oeffneInViewer(pid, nurWennOffen) {
        openPdfPreviewFenster(pdfDatastreamUrl(pid), nurWennOffen, pid);
    }

    // Der Button sagt, was passiert - Vorschaufenster oder Adobe
    function pdfButtonBeschriftungSetzen(adobeModus) {
        pdfWindowBtn.textContent = adobeModus ? '📥 In Adobe öffnen' : '📄 PDF-Vorschau ↗';
        pdfWindowBtn.title = adobeModus
            ? 'Öffnet das PDF in Adobe Acrobat (Einstellung: PDFs in Adobe öffnen)'
            : 'Öffnet das PDF in einem eigenen, frei skalierbaren Fenster';
    }

    chrome.storage.local.get({ pdfOpenInAdobe: false }, (e) => pdfButtonBeschriftungSetzen(!!e.pdfOpenInAdobe));
    if (chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((aenderungen, bereich) => {
            if (!document.body.contains(pdfWindowBtn)) return; // Dashboard geschlossen
            if (bereich === 'local' && aenderungen.pdfOpenInAdobe) {
                pdfButtonBeschriftungSetzen(!!aenderungen.pdfOpenInAdobe.newValue);
            }
        });
    }

    // Die PDF-Verwaltung ist eine vollstaendige Drupal-Seite; in der
    // schmalen Spalte bleibt nur die Dateiliste interessant.
    function slimPdfManagementFrame() {
        try {
            const doc = rightIframe.contentDocument || rightIframe.contentWindow.document;
            if (!doc) return;

            ['header', 'footer', 'toolbar', 'branding', 'navigation', 'nav', 'breadcrumb',
                'sidebar-first', 'sidebar-second', 'admin-menu'].forEach(id => {
                    const el = doc.getElementById(id);
                    if (el) el.style.display = 'none';
                });
            const frameTabs = doc.querySelector('ul.tabs');
            if (frameTabs) frameTabs.style.display = 'none';

            if (doc.getElementById('dora-pdfmgmt-style')) return;
            const style = doc.createElement('style');
            style.id = 'dora-pdfmgmt-style';
            style.textContent = `
                body {
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
                    background: #ffffff !important; padding: 10px !important; font-size: 12px !important;
                }
                #sidebar-first, #sidebar-second, .region-sidebar-first, .region-sidebar-second,
                #navigation, #nav, .sidebar, #breadcrumb, .breadcrumb, #admin-menu {
                    display: none !important; width: 0 !important;
                }
                #main, #content, #main-wrapper, #content-wrapper, .main-content, .content, #center {
                    width: 100% !important; max-width: 100% !important; margin: 0 !important;
                    padding: 0 !important; float: none !important;
                }
                table { width: 100% !important; border-collapse: collapse !important; font-size: 11px !important; }
                table td, table th { padding: 4px 6px !important; vertical-align: middle !important; }
                input[type="text"], select { max-width: 100% !important; box-sizing: border-box !important; }
                fieldset { margin: 8px 0 !important; padding: 8px !important; border: 1px solid #e2e8f0 !important; border-radius: 6px !important; }
                legend { font-size: 11px !important; font-weight: 700 !important; text-transform: uppercase !important; }
            `;
            doc.head.appendChild(style);
        } catch (e) {
            dhLog('DORA Helper: PDF-Verwaltung nicht anpassbar:', e);
        }
    }

    // Automatically load first
    if (pids.length > 0) {
        sidebar.children[0].click();
    }

    function loadRecord(pid) {
        // Reset des Freigabe-Buttons auf den Standard-Zustand für den neuen Datensatz
        chrome.storage.local.get({ qcInitials: '' }, function (result) {
            const initials = result.qcInitials.trim();
            if (initials) {
                approveBtn.textContent = `✅ Schnell-Freigabe (QC = Yes, User = ${initials})`;
            } else {
                approveBtn.textContent = '✅ Schnell-Freigabe (QC = Yes)';
            }
            approveBtn.style.background = '#22c55e';
            approveBtn.style.boxShadow = '0 2px 4px rgba(34, 197, 94, 0.2)';
        });

        const inst = getInstitutionPath();

        // Rechts die PDF-Verwaltung des Objekts laden: sie zeigt alle
        // angehaengten Dateien mitsamt Zugriffsrechten und Versionen.
        rightIframe.onload = () => slimPdfManagementFrame();
        rightIframe.src = pdfManagementUrl(pid);

        // Ein bereits geoeffnetes Vorschaufenster folgt dem Datensatz,
        // ohne dass beim Blaettern ein neues Fenster aufgeht.
        openPdfPreviewWindow(pid, true);


        // Inject script into iframe to hide header/footer (Bound BEFORE setting src to avoid race conditions!)
        middleIframe.onload = () => {
            try {
                const doc = middleIframe.contentDocument || middleIframe.contentWindow.document;
                if (!doc) return;

                // Zyklischer Abgleich fuer die gespiegelten QC-Felder. Der Timer laeuft
                // im Hauptfenster; er stoppt, sobald der Rahmen eine andere Seite zeigt
                // (naechster Datensatz), statt mit jedem Datensatz weitere Timer
                // anzuhaeufen und die alte Seite im Speicher zu halten.
                const qcSpiegelTimer = (abgleich) => {
                    const id = setInterval(() => {
                        let aktuell = null;
                        try { aktuell = middleIframe.contentDocument; } catch (e) { /* mitten in der Navigation */ }
                        if (!doc.defaultView || aktuell !== doc) { clearInterval(id); return; }
                        abgleich();
                    }, 250);
                };

                // Hide Drupal header/footer to save space
                const header = doc.getElementById('header');
                const footer = doc.getElementById('footer');
                const tabs = doc.querySelector('ul.tabs');
                const toolbar = doc.getElementById('toolbar');
                const branding = doc.getElementById('branding');
                const pageTitle = doc.getElementById('page-title');
                if (header) header.style.display = 'none';
                if (footer) footer.style.display = 'none';
                if (tabs) tabs.style.display = 'none';
                if (toolbar) toolbar.style.display = 'none';
                if (branding) branding.style.display = 'none';
                if (pageTitle) pageTitle.style.display = 'none';

                // Hide sidebars, navigation, breadcrumbs
                const sidebarFirst = doc.getElementById('sidebar-first') || doc.querySelector('.sidebar') || doc.querySelector('.region-sidebar-first');
                const sidebarSecond = doc.getElementById('sidebar-second') || doc.querySelector('.region-sidebar-second');
                const navigation = doc.getElementById('navigation') || doc.getElementById('nav');
                const breadcrumb = doc.getElementById('breadcrumb') || doc.querySelector('.breadcrumb');
                if (sidebarFirst) sidebarFirst.style.display = 'none';
                if (sidebarSecond) sidebarSecond.style.display = 'none';
                if (navigation) navigation.style.display = 'none';
                if (breadcrumb) breadcrumb.style.display = 'none';

                // Autorenzeilen markieren, bevor das Kompakt-CSS greift -
                // ohne die Marke ziehen die generischen Abstaende sie
                // auseinander. Nach kurzer Pause nochmal, falls Drupal Zeilen
                // per AJAX nachlaedt.
                markiereAutorenzeilen(doc);
                setTimeout(() => { try { markiereAutorenzeilen(doc); } catch (e) { /* egal */ } }, 1200);

                // Inject Compact & Modernized CSS
                const style = doc.createElement('style');
                style.textContent = `
                    /* Kompakte, moderne Darstellung des Formulars */
                    body { 
                        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important; 
                        background-color: #f8fafc !important; 
                        color: #1e293b !important;
                        padding: 12px !important;
                    }
                    body, label, input, select, textarea { font-size: 12px !important; line-height: 1.4 !important; }
                    
                    .form-item { margin: 8px 0 !important; padding: 0 !important; display: block !important; }
                    
                    .form-item label { 
                        display: block !important; 
                        margin: 0 0 3px 0 !important; 
                        font-weight: 600 !important; 
                        font-size: 11px !important; 
                        color: #475569 !important; 
                        text-transform: uppercase !important;
                        letter-spacing: 0.3px !important;
                    }
                    
                    input[type="text"], select, textarea { 
                        width: 100% !important; 
                        max-width: 100% !important; 
                        padding: 6px 10px !important; 
                        margin: 0 !important; 
                        box-sizing: border-box !important; 
                        border: 1px solid #cbd5e1 !important;
                        border-radius: 6px !important;
                        background-color: #ffffff !important;
                        color: #0f172a !important;
                        transition: all 0.15s ease-in-out !important;
                    }
                    
                    input[type="text"]:focus, select:focus, textarea:focus {
                        border-color: #3b82f6 !important;
                        box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15) !important;
                        outline: none !important;
                    }
                    
                    textarea { min-height: 50px !important; resize: vertical !important; }
                    
                    fieldset { 
                        margin: 12px 0 !important; 
                        padding: 12px !important; 
                        border: 1px solid #e2e8f0 !important; 
                        border-radius: 8px !important;
                        background: #ffffff !important; 
                        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02) !important;
                    }
                    
                    legend { 
                        font-weight: 700 !important; 
                        font-size: 11px !important; 
                        text-transform: uppercase !important;
                        letter-spacing: 0.3px !important;
                        margin: 0 !important; 
                        padding: 3px 8px !important; 
                        background: #f1f5f9 !important; 
                        color: #475569 !important;
                        border: 1px solid #cbd5e1 !important; 
                        border-radius: 4px !important; 
                    }
                    
                    .fieldset-wrapper { margin-top: 2px !important; }
                    
                    /* Hilfstexte konsequenter ausblenden */
                    .description, .help-block, div.description, p.help, .form-item .description, .form-desc, div[class*="description"] { display: none !important; }
                    
                    .islandora-xml-form-builder-form { margin-top: 0 !important; }
                    
                    /* Generelle Tabellen-Anpassung */
                    table { width: 100% !important; border-collapse: collapse !important; margin: 8px 0 !important; }
                    table, tr, td { padding: 4px !important; margin: 0 !important; }
                    
                    /* Breitenkontrolle für die verschachtelten Tabellen (Autoren, Affiliationen) */
                    fieldset { overflow-x: auto !important; }
                    table td input[type="text"], table td select { max-width: 250px !important; }
                    
                    /* Autorenzeilen: innerhalb der Marke wird jede vertikale
                       Luft weggenommen. Die Regeln nennen keine Klassennamen
                       von DORA - nur Elementarten - und ueberstehen darum
                       einen Umbau des Formulars. */
                    .dora-autorenzeile div,
                    .dora-autorenzeile p,
                    .dora-autorenzeile span,
                    .dora-autorenzeile td,
                    .dora-autorenzeile th,
                    .dora-autorenzeile fieldset {
                        margin-top: 0 !important;
                        margin-bottom: 0 !important;
                    }
                    .dora-autorenzeile .form-item {
                        margin: 0 0 3px 0 !important;
                        padding: 0 !important;
                    }
                    .dora-autorenzeile label {
                        margin: 0 0 1px 0 !important;
                        padding: 0 !important;
                        font-size: 10px !important;
                        line-height: 1.1 !important;
                        letter-spacing: 0 !important;
                    }
                    .dora-autorenzeile input[type="text"],
                    .dora-autorenzeile select {
                        height: 24px !important;
                        padding: 2px 6px !important;
                        margin: 0 !important;
                        font-size: 11px !important;
                    }
                    .dora-autorenzeile td,
                    .dora-autorenzeile th {
                        padding: 1px 6px !important;
                        vertical-align: top !important;
                    }
                    .dora-autorenzeile tr { height: auto !important; }
                    /* Drupal setzt gern <br> als Abstandshalter zwischen die
                       Felder - in einer Autorenzeile ist das reine Luft. */
                    .dora-autorenzeile br { display: none !important; }
                    /* Abstaende eines Raster-/Flexlayouts einfangen */
                    .dora-autorenzeile,
                    .dora-autorenzeile > div {
                        gap: 2px 10px !important;
                        row-gap: 2px !important;
                        margin: 0 !important;
                        padding: 2px 0 !important;
                    }
                    /* Leere Zellen und Huellen sollen keine Hoehe halten */
                    .dora-autorenzeile td:empty,
                    .dora-autorenzeile div:empty { display: none !important; }

                    /* Ultra-Kompression für die Autorenliste.
                       Bewusst nicht an <table> gebunden: die Zeilen liegen je
                       nach DORA-Stand in einer Tabelle, in Flexbox oder in
                       einem Raster. Was hier zaehlt, sind die Felder. */
                    .dora-authors-fieldset .form-item,
                    .islandora-form-fieldpanel-pane .form-item {
                        margin: 0 !important;
                        padding: 0 !important;
                    }
                    .dora-authors-fieldset .form-item label,
                    .islandora-form-fieldpanel-pane .form-item label {
                        margin: 0 0 1px 0 !important;
                        font-size: 10px !important;
                        letter-spacing: 0 !important;
                    }
                    /* Abstaende eines Flex-/Rasterlayouts einfangen */
                    .dora-authors-fieldset .islandora-form-fieldpanel-pane,
                    .dora-authors-fieldset .islandora-form-fieldpanel,
                    .dora-authors-fieldset .form-wrapper,
                    .islandora-form-fieldpanel-pane {
                        gap: 4px !important;
                        row-gap: 4px !important;
                        column-gap: 6px !important;
                        margin: 0 !important;
                        padding: 2px 4px !important;
                    }
                    .dora-authors-fieldset table {
                        margin: 2px 0 !important;
                    }
                    .dora-authors-fieldset table td {
                        padding: 2px 4px !important;
                        vertical-align: middle !important;
                    }
                    .dora-authors-fieldset .form-item {
                        margin: 0 !important;
                        padding: 0 !important;
                    }
                    .dora-authors-fieldset input[type="text"], 
                    .dora-authors-fieldset select {
                        padding: 3px 6px !important;
                        height: 24px !important;
                        font-size: 11px !important;
                    }
                    .dora-authors-fieldset input[type="image"], 
                    .dora-authors-fieldset input[type="submit"] {
                        padding: 2px !important;
                        margin: 0 !important;
                        height: 20px !important;
                        width: auto !important;
                    }
                    
                    .messages { padding: 8px !important; margin: 8px 0 !important; border-radius: 6px !important; }
                    
                    /* Hide Drupal Theme Sidebars, Navigation, Breadcrumbs */
                    #sidebar-first, #sidebar-second, .region-sidebar-first, .region-sidebar-second, 
                    #navigation, #nav, .sidebar, #breadcrumb, .breadcrumb, #admin-menu, #page-title {
                        display: none !important;
                        width: 0 !important;
                    }
                    
                    /* Force Main Content to 100% Width */
                    #main, #content, #main-wrapper, #content-wrapper, .main-content, .content, #center, #main-content {
                        width: 100% !important;
                        max-width: 100% !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        float: none !important;
                    }
                    
                    /* Hilfsklasse zum erzwungenen Ausblenden (überschreibt display: block !important) */
                    .dora-hidden { display: none !important; }

                    /* IDs müssen in der QC immer sichtbar sein: Drupal klappt das
                       Identifier-Fieldset per Voreinstellung zu, und die
                       Ausblend-Logik darf es nicht mehr erwischen. */
                    fieldset[data-dora-keep] { display: block !important; }
                    fieldset[data-dora-keep] > .fieldset-wrapper,
                    [data-dora-keep] > .fieldset-wrapper { display: block !important; }
                    [data-dora-keep] { display: block !important; }
                    [data-dora-keep].dora-hidden { display: block !important; }
                    td[data-dora-keep], th[data-dora-keep] { display: table-cell !important; }


                    /* Validierungsfehler-Hervorhebung */
                    .dora-error, input.dora-error, select.dora-error, textarea.dora-error {
                        border: 2px solid #e53e3e !important;
                        background-color: #fff5f5 !important;
                    }
                    
                    /* Neue QC-Highlight-Box am Formularanfang */
                    .dora-qc-highlight-box {
                        background: #f0fdf4 !important;
                        border: 1px solid #bbf7d0 !important;
                        border-left: 5px solid #22c55e !important;
                        border-radius: 8px !important;
                        padding: 12px !important;
                        margin-bottom: 16px !important;
                        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05) !important;
                    }
                    
                    .dora-qc-highlight-box h3 {
                        margin: 0 0 8px 0 !important;
                        font-size: 13px !important;
                        color: #15803d !important;
                        display: flex !important;
                        align-items: center !important;
                        gap: 6px !important;
                        text-transform: uppercase !important;
                        letter-spacing: 0.5px !important;
                    }
                `;
                doc.head.appendChild(style);

                // DOI, ISBN, PMID & Co. sind für die Qualitätskontrolle
                // unverzichtbar. Sie waren aus zwei Gründen nicht zu sehen:
                // Drupal liefert das Identifier-Fieldset eingeklappt aus, und
                // die Ausblend-Logik unten hat Wrapper mitgenommen. Deshalb
                // werden diese Felder markiert (data-dora-keep), zwangsweise
                // aufgeklappt und von der Ausblendung ausgenommen.
                const ID_TEXT_RE = /(\bdoi\b|\bisbn\b|\bissn\b|\bpmid\b|pubmed|web of science|\bwos\b|\bisi\b|scopus|\beid\b|arxiv|\bhandle\b|\burn\b|accession|patent number|report number|identifier|identifikator)/;

                const istIdFeld = (el) => {
                    const attrs = `${el.id || ''} ${el.name || ''}`.toLowerCase();
                    if (/edit-identifiers|identifiers\[|identifier/.test(attrs)) return true;
                    if (/\b(doi|isbn|issn|pmid|wos|isi|scopus|eid|arxiv)\b/.test(attrs.replace(/[-_[\]]/g, ' '))) return true;
                    if (el.id) {
                        const label = doc.querySelector(`label[for="${el.id}"]`);
                        if (label && ID_TEXT_RE.test(label.textContent.toLowerCase())) return true;
                    }
                    return false;
                };

                // Drupal-Rahmen (Menü, Tabs, Kopf-/Fusszeile) bleibt verborgen -
                // der Aufwärts-Durchlauf unten darf ihn nicht wieder einschalten.
                const CHROME_IDS = ['header', 'footer', 'toolbar', 'branding', 'page-title',
                    'navigation', 'nav', 'breadcrumb', 'sidebar-first', 'sidebar-second', 'admin-menu'];
                const istSeitenrahmen = (el) => {
                    if (!el || el.nodeType !== 1) return false;
                    if (el.id && CHROME_IDS.includes(el.id)) return true;
                    if (el.classList && (el.classList.contains('tabs') || el.classList.contains('sidebar') ||
                        el.classList.contains('breadcrumb'))) return true;
                    return false;
                };

                // Vom Feld aufwärts alles wieder sichtbar machen und
                // eingeklappte Fieldsets öffnen - aber nur innerhalb des
                // Formulars, damit die Seitennavigation verborgen bleibt.
                const idFeldFreilegen = (el) => {
                    const grenze = doc.getElementById('islandora-xml-form-builder-form') || doc.querySelector('form');
                    let knoten = el;
                    while (knoten && knoten !== doc.body && knoten.nodeType === 1) {
                        if (istSeitenrahmen(knoten)) break;

                        knoten.classList.remove('dora-hidden');
                        if (knoten.style && knoten.style.display === 'none') knoten.style.display = '';

                        if (knoten.tagName === 'FIELDSET') {
                            knoten.classList.remove('collapsed');
                            knoten.setAttribute('data-dora-keep', 'true');
                            const wrapper = knoten.querySelector('.fieldset-wrapper');
                            if (wrapper) {
                                wrapper.style.display = 'block';
                                wrapper.classList.remove('dora-hidden');
                            }
                        } else if (knoten.tagName === 'DETAILS') {
                            knoten.open = true;
                        } else if (knoten.classList.contains('form-item') ||
                            knoten.classList.contains('form-wrapper') ||
                            knoten.tagName === 'TD' || knoten.tagName === 'TH') {
                            knoten.setAttribute('data-dora-keep', 'true');
                        }

                        if (knoten === grenze) break; // nicht über das Formular hinaus
                        knoten = knoten.parentElement;
                    }
                };

                const keepIdFieldsVisible = () => {
                    doc.querySelectorAll('input, textarea, select').forEach(el => {
                        if (el.type === 'hidden') return;
                        if (istIdFeld(el)) idFeldFreilegen(el);
                    });

                    // Legenden wie "Identifiers" zusätzlich aufklappen, auch
                    // wenn die Felder darin anders benannt sind.
                    doc.querySelectorAll('legend, .fieldset-legend').forEach(legend => {
                        if (!ID_TEXT_RE.test(legend.textContent.toLowerCase())) return;
                        const fieldset = legend.closest('fieldset') || legend.closest('.form-wrapper');
                        if (fieldset) idFeldFreilegen(fieldset.querySelector('input, select, textarea') || fieldset);
                    });
                };

                // Schutzprüfung für die Ausblend-Durchläufe unten
                const istGeschuetzt = (el) => {
                    if (!el || el.nodeType !== 1) return false;
                    if (el.hasAttribute('data-dora-keep')) return true;
                    if (el.closest && el.closest('[data-dora-keep]')) return true;
                    return !!(el.querySelector && el.querySelector('[data-dora-keep]'));
                };

                // Spezifische Felder anhand ihrer Beschriftung & Element-Attribute ausblenden (Dual-Strategie für maximale Zuverlässigkeit)
                const hideSpecificFields = () => {
                    // IDs zuerst freilegen, damit die Durchläufe sie erkennen
                    keepIdFieldsVisible();

                    // Strategie 1: Text-basierte Übereinstimmung für Labels, Legenden und Tabellenköpfe
                    const textTargets = [
                        "corresponding author's e-mail",
                        "corresponding author e-mail",
                        "department descriptor",
                        "duo group info",
                        "duo laboratory info",
                        "duo division info"
                    ];

                    const matchesText = (text) => {
                        const cleanText = text.toLowerCase().trim().replace(/\s+/g, ' ');
                        return textTargets.some(t => cleanText === t || cleanText.startsWith(t) || cleanText.endsWith(t) || (cleanText.includes(t) && cleanText.length < 50));
                    };

                    // Strategie 2: Attribut-basierte Übereinstimmung (id, name, class) für Inputs/Textareas
                    const attributeTargets = [
                        "notes_group", "notes-group", "notes_lab", "notes-lab", "notes_div", "notes-div",
                        "dept_descriptor", "dept-descriptor",
                        "department_descriptor", "department-descriptor",
                        "corresponding_author_email", "corresponding-author-email", "corresponding_email", "corresponding-email"
                    ];

                    const matchesAttribute = (attr) => {
                        if (!attr) return false;
                        const cleanAttr = attr.toLowerCase();
                        return attributeTargets.some(t => cleanAttr.includes(t));
                    };

                    // A: Zuerst alle Formularfelder (input, textarea, select) nach ID/Name/Klasse durchsuchen
                    doc.querySelectorAll('input, textarea, select').forEach(el => {
                        if (istGeschuetzt(el)) return;
                        if (matchesAttribute(el.id) || matchesAttribute(el.name) || matchesAttribute(el.className)) {
                            // Wrapper des Formularfelds ausblenden
                            const wrapper = el.closest('.form-item') || el.closest('.form-wrapper') || el.closest('td') || el.parentElement;
                            if (wrapper && !istGeschuetzt(wrapper) && !wrapper.classList.contains('dora-hidden')) {
                                wrapper.classList.add('dora-hidden');
                            }
                            // Dazugehörige Labels ebenfalls ausblenden (über das 'for'-Attribut)
                            if (el.id) {
                                doc.querySelectorAll(`label[for="${el.id}"]`).forEach(lbl => {
                                    lbl.classList.add('dora-hidden');
                                    const lblWrapper = lbl.closest('.form-item') || lbl.closest('.form-wrapper') || lbl.parentElement;
                                    if (lblWrapper && !lblWrapper.classList.contains('dora-hidden')) {
                                        lblWrapper.classList.add('dora-hidden');
                                    }
                                });
                            }
                        }
                    });

                    // B: Alle Labels nach Textinhalt oder 'for'-Attribut durchsuchen
                    doc.querySelectorAll('label').forEach(label => {
                        if (matchesText(label.textContent) || matchesAttribute(label.getAttribute('for'))) {
                            const wrapper = label.closest('.form-item') || label.closest('.form-wrapper') || label.closest('td') || label.parentElement;
                            if (wrapper && !istGeschuetzt(wrapper) && !wrapper.classList.contains('dora-hidden')) {
                                wrapper.classList.add('dora-hidden');
                            }
                        }
                    });

                    // C: Alle Fieldset-Legenden nach Textinhalt durchsuchen
                    doc.querySelectorAll('legend, .fieldset-legend').forEach(legend => {
                        if (matchesText(legend.textContent)) {
                            const fieldset = legend.closest('fieldset') || legend.closest('.form-wrapper');
                            if (fieldset && !istGeschuetzt(fieldset) && !fieldset.classList.contains('dora-hidden')) {
                                fieldset.classList.add('dora-hidden');
                            }
                        }
                    });

                    // D: Tabellenköpfe nach Textinhalt durchsuchen (für ganze Spalten wie in Autorentabellen)
                    doc.querySelectorAll('th').forEach(th => {
                        if (istGeschuetzt(th)) return;
                        if (matchesText(th.textContent)) {
                            const index = Array.from(th.parentElement.children).indexOf(th);
                            const table = th.closest('table');
                            if (table && index !== -1) {
                                th.classList.add('dora-hidden');
                                table.querySelectorAll(`tr`).forEach(tr => {
                                    const cells = tr.children;
                                    if (cells[index] && !istGeschuetzt(cells[index])) {
                                        cells[index].classList.add('dora-hidden');
                                    }
                                });
                            }
                        }
                    });

                    // E: Hilfstexte und Beschreibungen extrem aggressiv ausblenden
                    doc.querySelectorAll('.description, .help-block, div.description, p.help, .form-desc, .fieldset-description, [class*="description"]').forEach(el => {
                        // Nie etwas ausblenden, das selbst ein Eingabefeld trägt -
                        // sonst verschwinden Felder mit "description" im Klassennamen.
                        if (el.querySelector('input, select, textarea')) return;
                        el.style.display = 'none';
                        el.classList.add('dora-hidden');
                    });

                    // F: Formular restrukturieren (QC-Felder an den Anfang)
                    restructureFormForQc();

                    // Nach dem Umsortieren erneut sicherstellen, dass die IDs
                    // offen und sichtbar sind (Drupal klappt beim Verschieben
                    // gelegentlich wieder zu).
                    keepIdFieldsVisible();
                };

                const restructureFormForQc = () => {
                    const form = doc.getElementById('islandora-xml-form-builder-form') || doc.querySelector('form');
                    if (!form) return;

                    let qcFieldWrapper = null;
                    let initialsFieldWrapper = null;

                    const isValidQcWrapper = (el) => {
                        if (!el) return false;
                        const tag = el.tagName;
                        if (tag === 'FORM' || tag === 'FIELDSET' || tag === 'TABLE' || tag === 'BODY' || tag === 'HTML') return false;
                        if (el.querySelector('fieldset, table, input[type="submit"], button[type="submit"]')) return false;
                        return true;
                    };

                    // Robust alle Text-Träger durchsuchen um QC-Felder sprachunabhängig zu extrahieren
                    doc.querySelectorAll('label, legend, .fieldset-legend, span, div, th, td').forEach(el => {
                        if (el.children.length > 0 && el.tagName !== 'LABEL' && el.tagName !== 'LEGEND' && !el.classList.contains('fieldset-legend')) return;

                        const text = el.textContent.toLowerCase();
                        // Quality Control Status Feld (Yes/No Dropdown)
                        const isQcStatus = text.includes('quality control') || text.includes('qualitätskontrolle') || text.includes('freigabe') || (text.includes('qc') && !text.includes('id') && !text.includes('by') && !text.includes('kürzel'));
                        if (isQcStatus && !text.includes('id') && !text.includes('by') && !text.includes('kürzel') && !text.includes('reviewer')) {
                            const candidate = el.closest('.form-item') || el.closest('.form-wrapper') || el.parentElement;
                            if (isValidQcWrapper(candidate)) {
                                qcFieldWrapper = candidate;
                            }
                        }
                        // Reviewer / Initials / QC ID Feld
                        const isInitials = text.includes('quality control id') || text.includes('kürzel') || text.includes('reviewer') || text.includes('user') || text.includes('quality control by') || text.includes('qc id') || text.includes('qc-id') || text.includes('qc_id');
                        if (isInitials) {
                            const candidate = el.closest('.form-item') || el.closest('.form-wrapper') || el.parentElement;
                            if (isValidQcWrapper(candidate)) {
                                initialsFieldWrapper = candidate;
                            }
                        }
                    });

                    // Manage die grüne QC-Card (einmalig erzeugen, falls Felder vorhanden sind)
                    let qcCard = doc.getElementById('dora-qc-header-card');
                    try {
                        if (qcFieldWrapper || initialsFieldWrapper) {
                            if (!qcCard) {
                                qcCard = doc.createElement('div');
                                qcCard.id = 'dora-qc-header-card';
                                qcCard.className = 'dora-qc-highlight-box';
                                qcCard.style.cssText = 'margin-top: 24px !important; margin-bottom: 24px !important;';

                                const qcH3 = doc.createElement('h3');
                                qcH3.innerHTML = '⚡ QC Status &amp; Freigabe (Quality Control)';
                                qcCard.appendChild(qcH3);

                                const fieldsContainer = doc.createElement('div');
                                fieldsContainer.id = 'dora-qc-fields-container';
                                fieldsContainer.style.cssText = 'display: flex; gap: 15px;';
                                qcCard.appendChild(fieldsContainer);

                                // Positionieren am Formularende (neben den Aktionen)
                                const formSubmitBtn = doc.querySelector('input[type="submit"], button[type="submit"], .form-submit');
                                const actionsContainer = doc.getElementById('edit-actions') || doc.querySelector('.form-actions') || (formSubmitBtn ? formSubmitBtn.closest('.form-actions') || formSubmitBtn.parentElement : null);

                                if (actionsContainer && actionsContainer.parentElement) {
                                    actionsContainer.parentElement.insertBefore(qcCard, actionsContainer);
                                } else {
                                    form.appendChild(qcCard);
                                }
                            }

                            const fieldsContainer = doc.getElementById('dora-qc-fields-container');

                            // Spiegelungs-Klon für QC Status (falls noch nicht erzeugt)
                            if (qcFieldWrapper && !doc.getElementById('dora-mirrored-qc-status')) {
                                const originalSelect = qcFieldWrapper.querySelector('select');
                                const originalInput = qcFieldWrapper.querySelector('input');

                                const wrapper = doc.createElement('div');
                                wrapper.id = 'dora-mirrored-qc-status';
                                wrapper.style.cssText = 'flex: 1; display: flex; flex-direction: column; gap: 4px;';

                                const label = doc.createElement('label');
                                label.textContent = 'Quality Control';
                                label.style.cssText = 'font-weight: 600; font-size: 11px; color: #475569; text-transform: uppercase; margin-bottom: 2px !important;';
                                wrapper.appendChild(label);

                                let myInput;
                                if (originalSelect) {
                                    myInput = doc.createElement('select');
                                    Array.from(originalSelect.options).forEach(opt => {
                                        const myOpt = doc.createElement('option');
                                        myOpt.value = opt.value;
                                        myOpt.textContent = opt.textContent;
                                        myOpt.selected = opt.selected;
                                        myInput.appendChild(myOpt);
                                    });
                                } else {
                                    myInput = doc.createElement('input');
                                    myInput.type = originalInput ? originalInput.type : 'text';
                                    myInput.value = originalInput ? originalInput.value : '';
                                }
                                myInput.style.cssText = 'width: 100% !important; padding: 6px 10px !important; border: 1px solid #cbd5e1 !important; border-radius: 6px !important; box-sizing: border-box !important; background: white !important;';
                                wrapper.appendChild(myInput);
                                fieldsContainer.appendChild(wrapper);

                                // Sync Gespiegelt -> Original
                                const syncToOriginal = () => {
                                    const target = originalSelect || originalInput;
                                    if (target) {
                                        target.value = myInput.value;
                                        target.dispatchEvent(new Event('change', { bubbles: true }));
                                        target.dispatchEvent(new Event('input', { bubbles: true }));
                                    }
                                };
                                myInput.addEventListener('change', syncToOriginal);
                                if (!originalSelect) {
                                    myInput.addEventListener('input', syncToOriginal);
                                }

                                // Periodischer Sync Original -> Gespiegelt
                                qcSpiegelTimer(() => {
                                    const target = originalSelect || originalInput;
                                    if (target && myInput && doc.activeElement !== myInput) {
                                        if (myInput.value !== target.value) {
                                            myInput.value = target.value;
                                        }
                                    }
                                });
                            }

                            // Original-Feld sichtbar lassen und highlighten
                            if (qcFieldWrapper) {
                                qcFieldWrapper.style.borderLeft = '3px solid #22c55e';
                                qcFieldWrapper.style.paddingLeft = '8px';
                            }

                            // Spiegelungs-Klon für QC ID (falls noch nicht erzeugt)
                            if (initialsFieldWrapper && !doc.getElementById('dora-mirrored-qc-id')) {
                                const originalInitialsInput = initialsFieldWrapper.querySelector('input');

                                const wrapper = doc.createElement('div');
                                wrapper.id = 'dora-mirrored-qc-id';
                                wrapper.style.cssText = 'flex: 1; display: flex; flex-direction: column; gap: 4px;';

                                const label = doc.createElement('label');
                                label.textContent = 'Quality Control ID (Kürzel)';
                                label.style.cssText = 'font-weight: 600; font-size: 11px; color: #475569; text-transform: uppercase; margin-bottom: 2px !important;';
                                wrapper.appendChild(label);

                                const myInitialsInput = doc.createElement('input');
                                myInitialsInput.type = 'text';
                                myInitialsInput.value = originalInitialsInput ? originalInitialsInput.value : '';
                                myInitialsInput.placeholder = 'z.B. cro';
                                myInitialsInput.style.cssText = 'width: 100% !important; padding: 6px 10px !important; border: 1px solid #cbd5e1 !important; border-radius: 6px !important; box-sizing: border-box !important; background: white !important;';
                                wrapper.appendChild(myInitialsInput);
                                fieldsContainer.appendChild(wrapper);

                                // Sync Gespiegelt -> Original
                                myInitialsInput.addEventListener('input', () => {
                                    if (originalInitialsInput) {
                                        originalInitialsInput.value = myInitialsInput.value;
                                        originalInitialsInput.dispatchEvent(new Event('input', { bubbles: true }));
                                        originalInitialsInput.dispatchEvent(new Event('change', { bubbles: true }));
                                    }
                                });

                                // Periodischer Sync Original -> Gespiegelt
                                qcSpiegelTimer(() => {
                                    if (originalInitialsInput && myInitialsInput && doc.activeElement !== myInitialsInput) {
                                        if (myInitialsInput.value !== originalInitialsInput.value) {
                                            myInitialsInput.value = originalInitialsInput.value;
                                        }
                                    }
                                });
                            }

                            // Original-Feld sichtbar lassen und highlighten
                            if (initialsFieldWrapper) {
                                initialsFieldWrapper.style.borderLeft = '3px solid #22c55e';
                                initialsFieldWrapper.style.paddingLeft = '8px';
                            }
                        }
                    } catch (cardError) {
                        console.error('Error rendering DORA QC Card at bottom:', cardError);
                    }

                    // Wichtige Abschnitte suchen. Die ID-Abschnitte werden
                    // ausdrücklich NICHT verschoben: sie stecken im Formular
                    // teils in denselben Fieldsets wie die QC-Felder, das Ganze
                    // nach oben zu ziehen hat das Formular durcheinander
                    // gebracht. Sie bleiben unten und werden nur sichtbar
                    // gehalten (keepIdFieldsVisible).
                    let titleFieldset = null;
                    let authorFieldset = null;

                    doc.querySelectorAll('legend, .fieldset-legend').forEach(legend => {
                        const text = legend.textContent.toLowerCase();
                        if (text.includes('title') || text.includes('titel')) {
                            titleFieldset = legend.closest('fieldset') || legend.closest('.form-wrapper');
                        } else if (text.includes('author') || text.includes('autoren')) {
                            authorFieldset = legend.closest('fieldset') || legend.closest('.form-wrapper');
                        }
                    });

                    // Physisches Umsortieren am Anfang des Formulars (einmalig markiert per Attribut)
                    const next = form.firstChild;

                    if (titleFieldset && titleFieldset.getAttribute('data-dora-moved') !== 'true') {
                        form.insertBefore(titleFieldset, next);
                        titleFieldset.style.borderLeft = '4px solid #3b82f6';
                        titleFieldset.style.paddingLeft = '12px';
                        titleFieldset.setAttribute('data-dora-moved', 'true');
                    }
                    // Rueckfall: die Autorenzeilen sind an ihren Eingabefeldern
                    // zu erkennen (name endet auf [valName]). Das haelt auch,
                    // wenn die Legende anders heisst oder das Panel kein
                    // Fieldset mehr ist.
                    if (!authorFieldset) {
                        const namensfeld = doc.querySelector('input[name$="[valName]"]');
                        if (namensfeld) {
                            authorFieldset = namensfeld.closest('fieldset')
                                || namensfeld.closest('.form-wrapper')
                                || namensfeld.closest('.islandora-form-fieldpanel');
                        }
                    }

                    if (authorFieldset) {
                        // Die Kennzeichnung haengt NICHT am Verschieben: sonst
                        // bleibt das Panel unkompakt, sobald das Umsortieren
                        // einmal ausfaellt.
                        authorFieldset.classList.add('dora-authors-fieldset');
                    }

                    if (authorFieldset && authorFieldset.getAttribute('data-dora-moved') !== 'true') {
                        form.insertBefore(authorFieldset, titleFieldset ? titleFieldset.nextSibling : next);
                        authorFieldset.style.borderLeft = '4px solid #3b82f6';
                        authorFieldset.style.paddingLeft = '12px';
                        authorFieldset.setAttribute('data-dora-moved', 'true');
                    }

                    // Highlight specific QC-critical micro-fields (Corresponding Author, Start Page, Peer Review, Publication Status)
                    const highlightField = (el, isFieldset = false) => {
                        if (!el || el.getAttribute('data-dora-highlighted') === 'true') return;
                        el.style.borderLeft = '3px solid #f59e0b'; // Amber Accent
                        el.style.background = '#fffbeb';          // Soft warm amber background
                        el.style.padding = isFieldset ? '10px 15px' : '6px 12px';
                        el.style.margin = isFieldset ? '12px 0 !important' : '8px 0 !important';
                        el.style.borderRadius = '0 6px 6px 0';
                        el.style.boxShadow = '0 1px 2px rgba(245, 158, 11, 0.05)';
                        el.setAttribute('data-dora-highlighted', 'true');
                    };

                    doc.querySelectorAll('label').forEach(label => {
                        const text = label.textContent.toLowerCase();
                        const isCorrespondingAuthor = text.includes('corresponding') && (text.includes('author') || text.includes('autor'));
                        const isStartPage = (text.includes('start') || text.includes('anfangs') || text.includes('erste')) && (text.includes('page') || text.includes('seite')) && !text.includes('range');
                        const isPeerReview = text.includes('peer') && (text.includes('review') || text.includes('reviewed') || text.includes('begutachtet'));
                        const isPubStatus = (text.includes('publication') || text.includes('publikation') || text.includes('publishing')) && text.includes('status');

                        if (isCorrespondingAuthor || isStartPage || isPeerReview || isPubStatus) {
                            const item = label.closest('.form-item') || label.parentElement;
                            if (item) highlightField(item, false);
                        }
                    });

                    doc.querySelectorAll('legend, .fieldset-legend').forEach(legend => {
                        const text = legend.textContent.toLowerCase();
                        const isCorrespondingAuthor = text.includes('corresponding') && (text.includes('author') || text.includes('autor'));
                        const isStartPage = (text.includes('start') || text.includes('anfangs') || text.includes('erste')) && (text.includes('page') || text.includes('seite')) && !text.includes('range');
                        const isPeerReview = text.includes('peer') && (text.includes('review') || text.includes('reviewed') || text.includes('begutachtet'));
                        const isPubStatus = (text.includes('publication') || text.includes('publikation') || text.includes('publishing')) && text.includes('status');

                        if (isCorrespondingAuthor || isStartPage || isPeerReview || isPubStatus) {
                            const fieldset = legend.closest('fieldset') || legend.closest('.form-wrapper');
                            if (fieldset) highlightField(fieldset, true);
                        }
                    });

                    // Speichern-Button stylen
                    const submitBtn = doc.getElementById('edit-submit') || doc.querySelector('input[type="submit"][value="Save"]') || doc.querySelector('input[type="submit"][value="Speichern"]');
                    if (submitBtn) {
                        submitBtn.style.cssText = 'background: #22c55e !important; color: white !important; border: 1px solid #16a34a !important; padding: 10px 20px !important; border-radius: 6px !important; font-weight: bold !important; font-size: 13px !important; cursor: pointer !important; margin-top: 15px !important; width: 100% !important; transition: background 0.15s !important;';
                    }
                };
                hideSpecificFields();
                const hideInterval = setInterval(hideSpecificFields, 500);
                setTimeout(() => clearInterval(hideInterval), 15000);

                // Prüfen, ob bereits freigegeben (QC = Yes) und ggf. in der Sidebar markieren
                try {
                    let isAlreadyApproved = false;
                    const docLabels = doc.querySelectorAll('label');
                    docLabels.forEach(l => {
                        const text = l.textContent.toLowerCase();
                        if (text.includes('quality control') && !text.includes('id') && !text.includes('by') && !text.includes('kürzel')) {
                            const inputId = l.getAttribute('for');
                            if (inputId) {
                                const el = doc.getElementById(inputId);
                                if (el) {
                                    if (el.tagName === 'SELECT' && el.value === 'Yes') {
                                        isAlreadyApproved = true;
                                    } else if (el.tagName === 'INPUT' && el.value.toLowerCase().includes('yes')) {
                                        isAlreadyApproved = true;
                                    }
                                }
                            }
                        }
                    });

                    if (!isAlreadyApproved) {
                        const select = doc.querySelector('select[name*="quality_control"]') || doc.querySelector('select[id*="quality_control"]');
                        if (select && select.value === 'Yes') {
                            isAlreadyApproved = true;
                        }
                    }

                    if (isAlreadyApproved) {
                        markPidAsApproved(pid);
                    }
                } catch (err) {
                    console.warn("Error scanning for pre-existing QC status:", err);
                }

                // We add a listener to the form inside the iframe to catch successful submits
                const form = doc.getElementById('islandora-ingest-form') || doc.querySelector('.node-form') || doc.getElementById('islandora-xml-form-builder-form');
                if (form) {
                    form.addEventListener('submit', () => {
                        // Optimistically mark as done
                        const item = document.getElementById(`batch-qc-item-${currentPid.replace(':', '-')}`);
                        if (item && !item.textContent.includes('✅')) {
                            item.textContent = '✅ ';
                            item.appendChild(createEl('strong', '', currentPid));
                        }
                    });
                }

            } catch (e) {
                dhLog("Iframe cross-origin restriction or not ready:", e);
            }
        };
        // Form Iframe src set AFTER onload to ensure event triggers reliably!
        middleIframe.src = `/${inst}/islandora/object/${pid}/lib4ridora_edit_mods`;
    }

    function approveCurrentForm() {
        if (!currentPid) return;

        chrome.storage.local.get({ qcInitials: '' }, function (result) {
            const initials = result.qcInitials.trim();
            if (!initials) {
                alert("Bitte legen Sie zuerst Ihr Kürzel für die Qualitätskontrolle in den DORA Helper Einstellungen fest!");
                return;
            }

            // Sofortiges visuelles Feedback auf dem QC-Button
            approveBtn.textContent = '✓ QC auf Yes gesetzt!';
            approveBtn.style.background = '#15803d';
            approveBtn.style.boxShadow = '0 2px 4px rgba(21, 128, 61, 0.4)';

            // PID sofort in der Sidebar als freigegeben markieren
            markPidAsApproved(currentPid);

            try {
                const doc = middleIframe.contentDocument;
                if (!doc) {
                    alert("Kann nicht auf das Formular zugreifen. Möglicherweise noch nicht geladen.");
                    return;
                }

                let qcField = null;
                let initialsField = null;

                // 1. Suche nach Labels
                const labels = doc.querySelectorAll('label');
                labels.forEach(l => {
                    const text = l.textContent.toLowerCase();

                    // Quality Control Feld finden (Dropdown bevorzugt)
                    if (text.includes('quality control') && !text.includes('id') && !text.includes('by') && !text.includes('kürzel')) {
                        const inputId = l.getAttribute('for');
                        if (inputId) {
                            const el = doc.getElementById(inputId);
                            if (el && el.tagName === 'SELECT') {
                                qcField = el;
                            } else if (!qcField && el) {
                                qcField = el;
                            }
                        }
                    }

                    // Kürzel / User Feld finden (Quality Control ID Textfeld)
                    if (text.includes('quality control id') || text.includes('kürzel') || text.includes('reviewer') || text.includes('user') || text.includes('quality control by') || text.includes('qc id')) {
                        const inputId = l.getAttribute('for');
                        if (inputId) initialsField = doc.getElementById(inputId);
                    }
                });

                // Fallbacks für Quality Control (bevorzuge Dropdown!)
                if (!qcField) {
                    const select = doc.querySelector('select[name*="quality_control"]') || doc.querySelector('select[id*="quality_control"]');
                    if (select) qcField = select;
                }

                if (qcField) {
                    qcField.value = 'Yes';
                    qcField.dispatchEvent(new Event('change', { bubbles: true }));
                    qcField.dispatchEvent(new Event('input', { bubbles: true }));
                    qcField.style.backgroundColor = '#d4edda'; // Highlight
                } else {
                    console.warn("DORA Helper: Quality Control dropdown not found automatically.");
                }

                // Fallbacks für Kürzel
                if (!initialsField) {
                    // Das Textfeld für ID / Reviewer
                    initialsField = doc.querySelector('input[type="text"][name*="quality_control"]') || doc.querySelector('input[name*="reviewer"]') || doc.querySelector('input[name*="kuerzel"]') || doc.querySelector('input[name*="qc_id"]');
                }

                if (initialsField) {
                    let currentVal = initialsField.value || '';
                    if (currentVal && !currentVal.includes(initials)) {
                        // Append if not already there
                        initialsField.value = currentVal.trim() + ' ' + initials;
                    } else if (!currentVal) {
                        initialsField.value = initials;
                    }
                    initialsField.dispatchEvent(new Event('input', { bubbles: true }));
                    initialsField.style.backgroundColor = '#d4edda';
                } else {
                    console.warn("DORA Helper: Initials field not found automatically.");
                }

                if (!qcField && !initialsField) {
                    alert("Die Felder 'Quality control' und 'Kürzel' konnten im Formular nicht automatisch gefunden werden. Bitte füllen Sie sie manuell aus und teilen Sie dem Entwickler die exakten Feld-Namen mit.");
                }

                // Find submit button
                const submitBtn = doc.getElementById('edit-submit') || doc.querySelector('input[type="submit"][value="Save"]') || doc.querySelector('input[type="submit"][value="Speichern"]');

                if (submitBtn) {
                    // Opt-in Auto-Submit (hier scrollen wir nur hin, damit der User nochmal prüfen kann)
                    submitBtn.scrollIntoView({ behavior: "smooth", block: "center" });
                    submitBtn.style.border = "3px solid #28a745";
                    
                    // Automatisch absenden nach kurzem Feedback
                    setTimeout(() => {
                        submitBtn.click();
                    }, 300);
                } else {
                    alert("Speichern-Button nicht gefunden!");
                }

            } catch (e) {
                console.error(e);
                alert("Fehler beim Approve-Vorgang. " + e.message);
            }
        });
    }
}


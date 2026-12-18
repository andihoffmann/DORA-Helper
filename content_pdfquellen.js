// content_pdfquellen.js - Dora Lib4ri Helper: Verlagsseiten-Scanner, PDF-Quellen, Nachrichten vom Hintergrund
// Teil des Inhaltsskripts; Reihenfolge siehe manifest.json (content.js zuerst).

// --- PUBLISHER PAGE SCANNER (Zotero-style) ---
// PDF im mitgelieferten Betrachter oeffnen (eigenes Fenster, Marker fuer
// Lizenz/Foerderung/Keywords). Genutzt vom Batch-QC-Dashboard und von den
// PDF-Schaltern in der Ergebnisbox.
// Institut des aktuellen Datensatzes: erst der Pfad der DORA-Seite
// (/eawag/islandora/...), sonst das Praefix der PID (wsl:44194).
function aktuellesInstitut(kennung) {
    const bekannt = ['eawag', 'empa', 'wsl', 'psi'];

    const segmente = window.location.pathname.split('/').filter(Boolean);
    if (segmente.length && bekannt.indexOf(segmente[0].toLowerCase()) !== -1) {
        return segmente[0].toLowerCase();
    }

    const praefix = (kennung || '').split(':')[0].toLowerCase();
    if (bekannt.indexOf(praefix) !== -1) return praefix;

    return '';
}

// Beschriftung eines Knopfes setzen, ohne Symbol und Layout anzutasten.
// Der Text sitzt in einem eigenen Feld und wird bei Bedarf abgeschnitten,
// damit der Knopf seine Breite behaelt.
function knopfBeschriftung(btn, text) {
    if (!btn) return;
    let feld = btn.querySelector('.dora-knopf-text');
    if (!feld) {
        feld = createEl('span', 'dora-knopf-text');
        btn.appendChild(feld);
    }
    feld.textContent = text;
}

// Aus einer DOI oder PID einen brauchbaren Dateinamen machen - sonst heisst
// die abgelegte Datei "view" oder "pdf".
function pdfDateiname(kennung) {
    const roh = (kennung || '').trim();
    if (!roh) return '';
    return roh.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/[\\/:*?"<>|%]+/g, '_') + '.pdf';
}

function openPdfPreviewFenster(pdfUrl, nurWennOffen, kennung) {
    if (!pdfUrl) return;
    const name = pdfDateiname(kennung);
    const institut = aktuellesInstitut(kennung);
    const viewerUrl = `${chrome.runtime.getURL('pdf_viewer.html')}?file=${encodeURIComponent(pdfUrl)}`
        + (name ? `&name=${encodeURIComponent(name)}` : '')
        + (institut ? `&inst=${institut}` : '');
    try {
        chrome.runtime.sendMessage({
            action: 'openPopupWindow', url: viewerUrl,
            onlyIfOpen: !!nurWennOffen, width: 900, height: 1050
        }, (antwort) => {
            // Rückfall nur beim ausdruecklichen Klick, nicht beim Mitziehen
            if (nurWennOffen) return;
            if (!antwort || !antwort.success) window.open(viewerUrl, 'dora-qc-pdf');
        });
    } catch (e) {
        if (!nurWennOffen) window.open(viewerUrl, 'dora-qc-pdf');
    }
}

// Elsevier-Volltexte laufen über das Hintergrundskript, damit der
// Scopus-Schlüssel nicht in einer sichtbaren Adresse steht.
function openPdfPreviewElsevier(doi) {
    if (!doi) return;
    const institut = aktuellesInstitut(doi);
    const viewerUrl = `${chrome.runtime.getURL('pdf_viewer.html')}?elsevier=${encodeURIComponent(doi)}`
        + `&name=${encodeURIComponent(pdfDateiname(doi))}`
        + (institut ? `&inst=${institut}` : '');
    try {
        chrome.runtime.sendMessage({
            action: 'openPopupWindow', url: viewerUrl, onlyIfOpen: false, width: 900, height: 1050
        }, (antwort) => {
            if (!antwort || !antwort.success) window.open(viewerUrl, 'dora-qc-pdf');
        });
    } catch (e) {
        window.open(viewerUrl, 'dora-qc-pdf');
    }
}

// --- PDF-Quellen aus Nachweisdiensten ---
// Verlagsseiten sperren automatisierte Abrufe; Unpaywall, Crossref, OpenAlex,
// Europe PMC, Semantic Scholar und (mit Schlüssel) die Elsevier-API führen
// dagegen direkte Volltext-Links. Jeder Kandidat wird angetestet, damit
// "geprüft" auch wirklich heisst, dass ein PDF dahinter liegt.
function createPdfSourceButton(doi, hauptBtn) {
    const wrap = createEl('div', 'dora-aktion-zeile');
    wrap.style.position = 'relative';

    const btn = createEl('button', 'dora-box-btn btn-secondary');
    btn.type = 'button';
    btn.appendChild(createEl('span', '', '📚'));
    knopfBeschriftung(btn, 'Quellen …');
    btn.disabled = true;
    btn.title = 'Sucht direkte PDF-Links in Unpaywall, Crossref, OpenAlex, Europe PMC und Semantic Scholar';
    wrap.appendChild(btn);

    const liste = createEl('div');
    liste.style.cssText = 'display:none; position:absolute; right:0; z-index:10001; margin-top:4px; '
        + 'padding:6px 8px; background:#fff; border:1px solid #cbd5e0; border-radius:4px; '
        + 'box-shadow:0 4px 12px rgba(0,0,0,.12); font-size:12px; min-width:320px; max-width:440px; '
        + 'max-height:280px; overflow:auto;';
    wrap.appendChild(liste);

    btn.addEventListener('click', () => {
        if (btn.dataset.zustand === 'leer') { hole(true); return; }
        liste.style.display = liste.style.display === 'none' ? 'block' : 'none';
    });

    const oeffne = (kandidat) => {
        if (kandidat.elsevierApi) { openPdfPreviewElsevier(doi); return; }
        // Sperrt der Verlag den Helper aus, hilft der eigene Betrachter nicht -
        // im normalen Tab greifen Cookies und Cloudflare-Freigabe.
        if (!kandidat.geprueft && kandidat.blockiert) { window.open(kandidat.url, '_blank'); return; }
        openPdfPreviewFenster(kandidat.url, false, doi);
    };

    const zeige = (kandidaten) => {
        const geprueft = kandidaten.filter(k => k.geprueft);
        liste.replaceChildren();

        if (!kandidaten.length) {
            btn.dataset.zustand = 'leer';
            btn.disabled = false;
            knopfBeschriftung(btn, 'Keine PDF-Quelle gefunden');
            btn.style.opacity = '.6';
            btn.title = 'Unpaywall, Crossref, OpenAlex, Europe PMC und Semantic Scholar führen keinen Volltext-Link.'
                + '\nKlicken für eine erneute Suche.';
            return;
        }

        btn.dataset.zustand = geprueft.length ? 'treffer' : 'leer';
        btn.disabled = false;
        btn.style.opacity = '';
        if (geprueft.length) {
            knopfBeschriftung(btn, `${geprueft.length} PDF-Quelle${geprueft.length > 1 ? 'n' : ''} ✓`);
            btn.style.borderColor = '#2b6cb0';
            btn.style.color = '#2b6cb0';
            btn.title = 'Geprüfte direkte Links — anzeigen und öffnen';
        } else {
            knopfBeschriftung(btn, `${kandidaten.length} Quelle${kandidaten.length > 1 ? 'n' : ''}, keine geprüft ⚠`);
            btn.style.borderColor = '#d69e2e';
            btn.style.color = '#8a5a10';
            btn.title = 'Links gefunden, aber keiner lieferte ein PDF (Sperrseite oder Zugangsschranke).'
                + '\nKlicken für eine erneute Suche.';
        }

        // Bester geprüfter Treffer wandert in den Haupt-Button
        if (geprueft.length && hauptBtn) {
            const bester = geprueft[0];
            hauptBtn.dataset.doraGeprueft = 'ja';
            if (bester.elsevierApi) {
                hauptBtn.dataset.doraElsevier = doi;
                hauptBtn.removeAttribute('href');
                hauptBtn.style.cursor = 'pointer';
                hauptBtn.onclick = (e) => { e.preventDefault(); openPdfPreviewElsevier(doi); };
            } else {
                hauptBtn.href = bester.url;
            }
            hauptBtn.style.opacity = '';
            knopfBeschriftung(hauptBtn, `PDF (${bester.quellen[0]}) ✓`);
            starteHaikuAuswertung(doi, bester);
            hauptBtn.title = `Geprüfter Volltext über ${bester.quellen.join(', ')}`
                + (bester.version ? ` — ${bester.version}` : '')
                + (bester.nurVorschau
                    ? '\nAchtung: diese Quelle liefert nur die Vorschauseite, nicht den Volltext.'
                    : '')
                + '\nÖffnet die Helper-Vorschau (Strg-/Mittelklick: Originallink).';
        }

        kandidaten.forEach((k, i) => {
            const zeile = createEl('div');
            zeile.style.cssText = 'padding:5px 0; display:flex; gap:6px; align-items:baseline;'
                + (i ? ' border-top:1px solid #edf2f7;' : '');

            const marke = createEl('span', '', k.geprueft ? '✓' : '✗');
            marke.style.cssText = 'font-weight:bold; color:' + (k.geprueft ? '#2f855a' : '#a0aec0') + ';';
            zeile.appendChild(marke);

            const text = createEl('div');
            text.style.cssText = 'flex:1; min-width:0;';

            const kopf = createEl('div', '', k.quellenName || k.quellen[0]);
            kopf.style.cssText = 'font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
            text.appendChild(kopf);

            const teile = [k.quellen.join(', ')];
            if (k.version) teile.push(k.version);
            if (k.license) teile.push(k.license);
            if (!k.geprueft && k.grund) teile.push(k.grund);
            if (!k.geprueft && k.blockiert) teile.push('im Browser meist erreichbar');
            if (k.nurVorschau) {
                teile.push(k.seiten === 1
                    ? 'nur Vorschauseite – kein Volltext'
                    : 'liefert oft nur die erste Seite');
            } else if (k.seiten > 1) {
                teile.push(`${k.seiten} Seiten`);
            }
            const unten = createEl('div', '', teile.join(' · '));
            unten.style.cssText = 'font-size:10px; color:#718096; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
            unten.title = k.elsevierApi ? 'Elsevier Article Retrieval API (Schlüssel bleibt im Hintergrund)' : k.url;
            text.appendChild(unten);
            zeile.appendChild(text);

            const oeffnen = createEl('button', 'dora-box-btn btn-secondary');
            oeffnen.type = 'button';
            oeffnen.textContent = (!k.geprueft && k.blockiert) ? 'im Tab' : 'öffnen';
            oeffnen.title = (!k.geprueft && k.blockiert)
                ? 'Der Verlag blockiert den Helper – öffnet die Adresse in einem normalen Tab'
                : 'In der Helper-Vorschau öffnen';
            oeffnen.style.cssText = 'width:auto; padding:2px 8px; font-size:10px;';
            oeffnen.onclick = () => oeffne(k);
            zeile.appendChild(oeffnen);

            liste.appendChild(zeile);
        });
    };

    const hole = (erneut) => {
        btn.dataset.zustand = 'laeuft';
        btn.disabled = true;
        knopfBeschriftung(btn, erneut ? 'sucht erneut …' : 'PDF-Quellen …');
        chrome.runtime.sendMessage({ action: 'findPdfLinks', doi: doi, erneut: !!erneut }, (antwort) => {
            if (!antwort || !antwort.success) {
                btn.dataset.zustand = 'leer';
                btn.disabled = false;
                knopfBeschriftung(btn, 'PDF-Suche fehlgeschlagen');
                btn.title = ((antwort && antwort.error) || 'Keine Antwort') + '\nKlicken für einen neuen Versuch.';
                return;
            }
            zeige((antwort.data && antwort.data.kandidaten) || []);
        });
    };

    hole(false);
    return wrap;
}

// Einen PDF-Link der Ergebnisbox auf die Vorschau umbiegen. Der href bleibt
// erhalten: Strg-, Umschalt- und Mittelklick oeffnen weiterhin den Rohlink -
// wichtig, wenn ein Verlag die Datei nicht ausliefert.
function verknuepfePdfVorschau(anker, beschreibung, kennung) {
    if (!anker || anker.dataset.doraVorschau === 'ja') return;
    anker.dataset.doraVorschau = 'ja';
    anker.title = `${beschreibung || 'PDF'} in der Helper-Vorschau öffnen (mit Markern für Lizenz, Förderung, Keywords). Strg- oder Mittelklick öffnet den Originallink.`;
    anker.addEventListener('click', (e) => {
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        // Solange keine Adresse feststeht, passiert bewusst nichts
        if (!anker.getAttribute('href')) return;
        openPdfPreviewFenster(anker.href, false, kennung || anker.dataset.doraKennung || '');
    });
}

// Einen aus der Verlagsseite gelesenen PDF-Link antesten. Verlage liefern
// darauf oft nur eine Sperrseite; dann sagt der Knopf das, statt ein Angebot
// zu machen, das ins Leere läuft.
function pruefeVerlagsLink(btn, url) {
    if (!btn || !url) return;
    chrome.runtime.sendMessage({ action: 'verifyPdfUrl', url: url }, (antwort) => {
        const ergebnis = antwort && antwort.success ? antwort.data : null;
        const feld = btn.querySelector('.dora-knopf-text');
        const grundText = feld ? feld.textContent.replace(/ [✓⚠]$/, '') : '';
        if (ergebnis && ergebnis.ok) {
            btn.dataset.doraGeprueft = 'ja';
            if (feld) knopfBeschriftung(btn, grundText + ' ✓');
            btn.title = 'Geprüfter Verlags-Link – öffnet die Helper-Vorschau (Strg-/Mittelklick: Originallink)';
            return;
        }
        btn.dataset.doraGeprueft = 'nein';
        btn.style.borderColor = '#d69e2e';
        btn.style.color = '#8a5a10';
        if (feld) knopfBeschriftung(btn, grundText + ' ⚠');
        btn.title = 'Der Verlag liefert die Datei nicht an den Helper aus'
            + (ergebnis && ergebnis.grund ? ` (${ergebnis.grund})` : '')
            + '. Im normalen Tab (Strg- oder Mittelklick) klappt es meist trotzdem.';
    });
}

function findPublisherPdf(doi, rowContainer, existingPdfUrl) {
    const url = `https://doi.org/${doi}`;

    // Wir senden eine Nachricht an den Background-Worker, um HTML zu fetchen (CORS-Bypass)
    // Hinweis: Ihr Background-Script muss auf { action: "fetchHtml", url: ... } reagieren
    // und { success: true, data: "<html>..." } zurückgeben.
    chrome.runtime.sendMessage({ action: "fetchHtml", url: url }, (response) => {
        if (chrome.runtime.lastError || !response || !response.success) {
            // Still fail silently, as this is an enhancement
            return;
        }

        const htmlContent = response.data;
        const finalUrl = response.finalUrl || url; // URL nach Redirects (wichtig für relative Links)
        const foundPdfUrl = extractPdfFromHtml(htmlContent, finalUrl);

        if (foundPdfUrl && foundPdfUrl !== existingPdfUrl) {
            // Wir haben einen besseren/anderen Link gefunden!

            // Prüfen ob wir schon einen Haupt-Button haben
            const mainBtn = document.getElementById('dora-main-pdf-btn');

            // Ein bereits geprüfter Link aus den Nachweisdiensten ist besser
            // belegt als ein aus der Seite gelesener - der bleibt stehen.
            if (mainBtn && mainBtn.dataset.doraGeprueft === 'ja') return;

            if (mainBtn) {
                // Update existing button
                mainBtn.href = foundPdfUrl;
                mainBtn.style.opacity = '';
                knopfBeschriftung(mainBtn, 'PDF (Verlag)');
                mainBtn.title = "Direkter Link via Verlags-Metadaten gefunden – öffnet die Helper-Vorschau (Strg-/Mittelklick: Originallink)";
                // Aus der Seite geratene Links liefern oft nur eine Sperrseite -
                // deshalb antesten und das Ergebnis anschreiben.
                pruefeVerlagsLink(mainBtn, foundPdfUrl);
                mainBtn.style.border = "1px solid #2b6cb0";
                mainBtn.style.color = "#2b6cb0";

                // Update the analyze action next to it
                const analyzeBtn = rowContainer.querySelector('button.dora-blitz');
                if (analyzeBtn) {
                    analyzeBtn.onclick = () => handlePdfUrl(foundPdfUrl, analyzeBtn, null);
                }
            } else {
                // Create new if none existed
                const pubPdfBtn = createEl('a', 'dora-box-btn btn-secondary dora-aktion-zeile');
                pubPdfBtn.id = 'dora-main-pdf-btn';
                pubPdfBtn.href = foundPdfUrl;
                pubPdfBtn.target = '_blank';
                pubPdfBtn.appendChild(createEl('span', '', '📄'));
                knopfBeschriftung(pubPdfBtn, 'PDF (Verlag)');
                verknuepfePdfVorschau(pubPdfBtn, 'Verlags-PDF', doi);
                pruefeVerlagsLink(pubPdfBtn, foundPdfUrl);

                const analyzeBtn = createEl('button', 'dora-box-btn btn-secondary dora-blitz');
                analyzeBtn.type = 'button';
                analyzeBtn.textContent = '⚡';
                analyzeBtn.title = "Dieses Verlags-PDF mit Haiku auswerten";
                analyzeBtn.onclick = () => handlePdfUrl(foundPdfUrl, analyzeBtn, null);
                rowContainer.classList.add('dora-mit-blitz');

                rowContainer.appendChild(pubPdfBtn);
                rowContainer.appendChild(markierePdfAnalyse(analyzeBtn));
            }
        }
    });
}

function extractPdfFromHtml(html, baseUrl) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

    // Helper um relative URLs aufzulösen
    const resolveUrl = (href) => {
        try { return new URL(href, baseUrl).href; } catch (e) { return href; }
    };

    // --- STRATEGIE 1: Highwire Press Tags (Der "Gold Standard" für Zotero) ---
    // Wird von fast allen großen Verlagen genutzt (Elsevier, Springer, Wiley, Taylor&Francis)
    const citationPdf = doc.querySelector('meta[name="citation_pdf_url"]');
    if (citationPdf && citationPdf.content) {
        return resolveUrl(citationPdf.content);
    }

    // --- STRATEGIE 2: JSON-LD (Schema.org) ---
    // Modernes Format, das oft versteckte PDF-Links in "encoding" oder "distribution" enthält
    const jsonLdScripts = doc.querySelectorAll('script[type="application/ld+json"]');
    for (const script of jsonLdScripts) {
        try {
            const json = JSON.parse(script.textContent);
            // Wir suchen nach Objekten, die ScholarlyArticle sind oder encoding haben
            const objects = Array.isArray(json) ? json : [json];

            for (const obj of objects) {
                // Suche nach "encoding" (oft bei Springer/Nature)
                if (obj.encoding) {
                    const encodings = Array.isArray(obj.encoding) ? obj.encoding : [obj.encoding];
                    for (const enc of encodings) {
                        if (enc.encodingFormat === 'application/pdf' && enc.contentUrl) {
                            return resolveUrl(enc.contentUrl);
                        }
                    }
                }
                // Suche nach "distribution"
                if (obj.distribution) {
                    const dists = Array.isArray(obj.distribution) ? obj.distribution : [obj.distribution];
                    for (const dist of dists) {
                        if ((dist.encodingFormat === 'application/pdf' || dist.fileFormat === 'application/pdf') && dist.contentUrl) {
                            return resolveUrl(dist.contentUrl);
                        }
                    }
                }
            }
        } catch (e) { /* Ignore JSON parse errors */ }
    }

    // --- STRATEGIE 3: Eprints & Bepress Tags (Repositories) ---
    const eprintsPdf = doc.querySelector('meta[name="eprints.document_url"]');
    if (eprintsPdf && eprintsPdf.content) {
        return resolveUrl(eprintsPdf.content);
    }

    const bepressPdf = doc.querySelector('meta[name="bepress_citation_pdf_url"]');
    if (bepressPdf && bepressPdf.content) {
        return resolveUrl(bepressPdf.content);
    }

    // --- STRATEGIE 4: Dublin Core (Fallback) ---
    const dcId = doc.querySelector('meta[name="DC.identifier"]');
    if (dcId && dcId.content && dcId.content.toLowerCase().endsWith('.pdf')) {
        return resolveUrl(dcId.content);
    }

    // --- STRATEGIE 5: COinS (ContextObjects in Spans) ---
    // Zotero nutzt dies oft als Fallback. Wir suchen im title-Attribut nach rft_id, die auf pdf endet.
    const coins = doc.querySelectorAll('span.Z3988');
    for (const coin of coins) {
        const title = coin.getAttribute('title');
        if (title && title.includes('rft_id=')) {
            const matches = title.match(/rft_id=([^&]+)/);
            if (matches && matches[1]) {
                const decoded = decodeURIComponent(matches[1]);
                if (decoded.toLowerCase().endsWith('.pdf')) return resolveUrl(decoded);
            }
        }
    }

    // --- STRATEGIE 6: Heuristik (Intelligente Link-Suche) ---
    // Wenn alles andere fehlschlägt, suchen wir nach echten Links im DOM
    const anchorTags = Array.from(doc.querySelectorAll('a'));
    for (const a of anchorTags) {
        const href = a.getAttribute('href');
        if (!href) continue;

        const hrefLower = href.toLowerCase();
        const textLower = ((a.innerText || a.textContent || '').toLowerCase());
        const titleLower = (a.getAttribute('title') || '').toLowerCase();
        const classLower = (a.getAttribute('class') || '').toLowerCase();

        // Muss auf .pdf enden ODER explizit "pdf" im Text/Klasse haben UND "download" oder "view" implizieren
        const looksLikePdf = hrefLower.endsWith('.pdf') || hrefLower.includes('/pdf/');
        const isPdfButton = textLower.includes('pdf') || classLower.includes('pdf') || titleLower.includes('pdf');

        // Filter: Vermeide "Help with PDF" oder "About PDF" Links
        const isHelpLink = textLower.includes('help') || textLower.includes('reader');

        if (looksLikePdf && isPdfButton && !isHelpLink) {
            return resolveUrl(href);
        }
    }

    return null;
}

// --- LISTENERS ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "pdfDetected") {
        // Statt Button zu ändern, nutzen wir die Dropzone als Benachrichtigungsfläche
        const dropZone = document.querySelector('.dora-pdf-drop');
        if (dropZone) {
            dropZone.replaceChildren();
            dropZone.appendChild(document.createTextNode('⚡ '));
            const b = createEl('b', '', 'PDF Erkannt!');
            dropZone.appendChild(b);
            dropZone.appendChild(document.createElement('br'));
            const small = createEl('small', '', request.filename.substring(0, 25) + '...');
            dropZone.appendChild(small);

            dropZone.style.backgroundColor = '#e6fffa';
            dropZone.style.borderColor = '#38b2ac';
            dropZone.style.color = '#2c7a7b';

            // Klick auf Dropzone startet nun den Import dieses PDFs
            dropZone.onclick = (e) => {
                e.preventDefault(); // Kein File-Dialog
                dropZone.textContent = '⏳ Analysiere...';
                handlePdfUrl(request.url, null, request.localPath);
            };
        }
    }
});

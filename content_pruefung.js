// content_pruefung.js - Dora Lib4ri Helper: Formularpruefung, Konferenzdaten, Lizenzcheck
// Teil des Inhaltsskripts; Reihenfolge siehe manifest.json (content.js zuerst).

// --- VALIDATION ---
function validateForm() {
    const errors = []; // Collect errors for summary

    const getField = (labelPart) => {
        const labels = document.querySelectorAll('label');
        for (const l of labels) {
            const beschriftung = (l.innerText || l.textContent || '');
            if (beschriftung.toLowerCase().includes(labelPart.toLowerCase())) {
                const id = l.getAttribute('for');
                if (id) {
                    const el = document.getElementById(id);
                    if (el) return el;
                }
                // Try finding input in the same form-item container
                const container = l.closest('.form-item') || l.parentNode;
                if (container) {
                    const input = container.querySelector('input:not([type="hidden"]), select, textarea');
                    if (input) return input;
                }
            }
        }
        return null;
    };

    const statusEl = getField('Publication Status');
    const volumeEl = getField('Volume');
    const startPageEl = getField('Start Page');
    const endPageEl = getField('End Page');
    const titleEl = getField('Article Title') || getField('Title');
    const confNameEl = document.getElementById('edit-confinfo-confname') || document.getElementById('edit-conference-name') || getField('Conference Name');
    const procTitleEl = document.getElementById('edit-host-titleinfo-title') || getField('Title of the Conference Proceedings');
    const seriesTitleEl = document.getElementById('edit-host-series-titleinfo-title');
    const pubTypeEl = document.getElementById('edit-publication-type');
    const bookTitleEl = document.getElementById('edit-host-booktitle'); // Book Title
    const docAvailabilityEl = getField('Document Availability');
    const conditionsReuseEl = getField('Conditions of Reuse');

    // Improved Year Selector: Try multiple IDs
    let pubYearEl = document.getElementById('edit-origininfodate-0-dateissued') ||
        document.getElementById('edit-dateissued');
    if (!pubYearEl) {
        pubYearEl = document.querySelector('input[name*="dateIssued"]');
    }
    if (!pubYearEl) {
        pubYearEl = getField('Publication Year');
    }

    // Attach listeners for real-time validation
    const attachListener = (el) => {
        if (!el) return;
        if (!el.dataset.doraValidatorAttached) {
            el.addEventListener('input', validateForm);
            el.addEventListener('change', validateForm);
            el.dataset.doraValidatorAttached = "true";
        }
        // Special handling for CKEditor
        if (el.classList.contains('ckeditor-processed')) {
            const ckeId = 'cke_' + el.id;
            const cke = document.getElementById(ckeId);
            if (cke) {
                const iframe = cke.querySelector('iframe');
                if (iframe && iframe.contentDocument) {
                    if (!iframe.dataset.doraValidatorAttached) {
                        const body = iframe.contentDocument.body;
                        if (body) {
                            body.addEventListener('input', validateForm);
                            body.addEventListener('keyup', validateForm);
                            body.addEventListener('blur', validateForm);
                            iframe.dataset.doraValidatorAttached = "true";
                        }
                    }
                }
            }
        }
    };

    [statusEl, volumeEl, startPageEl, endPageEl, titleEl, confNameEl, procTitleEl, seriesTitleEl, bookTitleEl, pubYearEl, docAvailabilityEl, conditionsReuseEl].forEach(el => attachListener(el));

    // Rule 1: Volume required if Published (BUT NOT for Book Chapter or Conference Item)
    const pubTypeVal = pubTypeEl ? pubTypeEl.value.toLowerCase() : '';
    const isVolumeOptional = pubTypeVal.includes('book chapter') || pubTypeVal.includes('conference item');

    if (statusEl && volumeEl && !isVolumeOptional) {
        let statusText = statusEl.value;
        if (statusEl.tagName === 'SELECT') {
            statusText = statusEl.options[statusEl.selectedIndex]?.text || '';
        }

        if (statusText.toLowerCase().includes('published')) {
            if (!volumeEl.value.trim()) {
                markError(volumeEl, true, 'Volume ist bei Status "Published" Pflicht.');
                errors.push('<b>Volume</b>: Pflichtfeld bei Status "Published".');
            } else {
                markError(volumeEl, false);
            }
        } else {
            markError(volumeEl, false);
        }
    } else if (volumeEl) {
        // Clear error if it was previously set but now ignored
        markError(volumeEl, false);
    }

    // Start Page Validation
    if (startPageEl) {
        const startVal = startPageEl.value.trim();
        let startPageError = null;

        // 1. Required if Published
        if (statusEl) {
            let statusText = statusEl.value;
            if (statusEl.tagName === 'SELECT') statusText = statusEl.options[statusEl.selectedIndex]?.text || '';

            if (statusText.toLowerCase().includes('published') && !startVal) {
                startPageError = 'Start Page ist bei Status "Published" Pflicht.';
                errors.push('<b>Start Page</b>: Pflichtfeld bei Status "Published".');
            }
        }

        // 2. Format check if End Page is empty
        if (!startPageError && startVal && endPageEl) {
            const endVal = endPageEl.value.trim();
            if (!endVal) {
                const ppPattern = /\(\d+\s*pp\.?\)/i;
                if (!ppPattern.test(startVal)) {
                    startPageError = 'Wenn End Page leer ist, muss hier die Seitenzahl stehen (z.B. "12 (5 pp.)").';
                    errors.push('<b>Start Page</b>: Format "X (Y pp.)" erforderlich wenn End Page leer.');
                }
            }
        }

        markError(startPageEl, !!startPageError, startPageError || '');
    }

    // Rule: Document Availability & Conditions of Reuse (Metadata Form)
    if (docAvailabilityEl && conditionsReuseEl) {
        let availText = docAvailabilityEl.value;
        if (docAvailabilityEl.tagName === 'SELECT') {
            availText = docAvailabilityEl.options[docAvailabilityEl.selectedIndex]?.text || '';
        }
        availText = availText.toLowerCase();

        let reuseText = '';
        if (conditionsReuseEl.tagName === 'SELECT') {
            reuseText = conditionsReuseEl.options[conditionsReuseEl.selectedIndex]?.text || '';
        } else {
            reuseText = conditionsReuseEl.value;
        }
        
        const reuseVal = conditionsReuseEl.value;
        const cleanReuseText = reuseText.trim().toLowerCase();
        
        const isLicenseSelected = reuseVal !== '' && 
                                  reuseVal !== '_none' && 
                                  reuseVal !== 'none' && 
                                  cleanReuseText !== '' && 
                                  !cleanReuseText.includes('- none -') && 
                                  !cleanReuseText.includes('select') &&
                                  !cleanReuseText.includes('unspecified');

        if (isLicenseSelected && (availText.includes('intranet') || availText.includes('private'))) {
            markError(docAvailabilityEl, true, 'Wenn eine Lizenz (Conditions of Reuse) ausgewählt ist, darf Document Availability nicht "Intranet" oder "Private" sein.');
            errors.push('<b>Document Availability</b>: Darf nicht "Intranet" oder "Private" sein, wenn eine Lizenz ausgewählt ist.');
        } else {
            markError(docAvailabilityEl, false);
        }
    } else if (docAvailabilityEl) {
        markError(docAvailabilityEl, false);
    }

    // Rule: Document Availability & Conditions of Reuse (PDF Upload Screen / Ingest)
    const pdfAvailSelects = document.querySelectorAll('select[id*="-availability"]');
    pdfAvailSelects.forEach(availSelect => {
        const match = availSelect.id.match(/^(.*?)-availability/);
        if (match) {
            const baseId = match[1];
            const licenseSelect = document.getElementById(baseId + '-use-perm-manual') || document.getElementById(baseId + '-use-permission');
            if (licenseSelect) {
                attachListener(availSelect);
                attachListener(licenseSelect);

                let availText = availSelect.options[availSelect.selectedIndex]?.text.toLowerCase() || '';
                
                let reuseText = licenseSelect.options[licenseSelect.selectedIndex]?.text || '';
                const reuseVal = licenseSelect.value;
                const cleanReuseText = reuseText.trim().toLowerCase();
                
                const isLicenseSelected = reuseVal !== '' && 
                                          reuseVal !== '_none' && 
                                          reuseVal !== 'none' && 
                                          cleanReuseText !== '' && 
                                          !cleanReuseText.includes('- none -') && 
                                          !cleanReuseText.includes('select') &&
                                          !cleanReuseText.includes('unspecified');

                if (isLicenseSelected && (availText.includes('intranet') || availText.includes('private'))) {
                    markError(availSelect, true, 'Wenn eine Lizenz ausgewählt ist, darf Document Availability nicht "Intranet" oder "Private" sein.');
                    errors.push(`<b>Document Availability (PDF)</b>: Darf nicht "Intranet" oder "Private" sein, wenn eine Lizenz ausgewählt ist.`);
                } else {
                    markError(availSelect, false);
                }
            }
        }
    });

    // Rule 3: Sentence Case Checks
    // Das Feld edit-host-titleinfo-title fuehrt bei Zeitschriftenaufsaetzen den
    // Journalnamen - der ist ein Eigenname und in DORA korrekt in Title Case
    // ("Physical Review B"). Nur bei Proceedings/Buechern gilt Sentence case.
    const hostIstJournal = feldIstJournalname(procTitleEl);

    // Jede Regelgruppe fuer sich: stolpert eine, werden die uebrigen Felder
    // trotzdem geprueft und die Zusammenfassung stimmt weiterhin.
    const regel = (name, fn) => {
        try { fn(); }
        catch (e) { console.error('DORA Helper: Regel «' + name + '» abgebrochen.', e); }
    };

    // Journal-Objekte (MADS in journals:collection, Neuerfassung und Bearbeitung):
    // der Titel ist der Journalname, ein Eigenname in Title Case - keine
    // Sentence-case-Pruefung. Die Journal-Pruefung macht journal_neu.js.
    const istJournalObjekt = /journals(%3A|:)/i.test(window.location.pathname);
    if (!istJournalObjekt) {
        regel('Article Title', () => checkSentenceCase(titleEl, 'Article Title', errors));
    }
    regel('Conference Name', () => checkSentenceCase(confNameEl, 'Conference Name', errors));
    regel('Host Title', () => checkSentenceCase(procTitleEl,
        hostIstJournal ? 'Journal Title' : 'Proceedings Title', errors,
        { eigenname: hostIstJournal }));
    // Serientitel sind haeufig Reihennamen ("WSL Berichte", "Proceedings of
    // SPIE") - dort zaehlt nur der harte Hinweis auf Title Case.
    regel('Series Title', () => checkSentenceCase(seriesTitleEl, 'Series Title', errors,
        { nurFunktionswoerter: true }));
    regel('Book Title', () => checkSentenceCase(bookTitleEl, 'Book Title', errors));

    // Journaltitel ohne Verknuepfung zum Journal-Objekt (PID journals:…):
    // dann fehlen Abkuerzung, ISSN und Publisher aus dem MADS-Objekt, und der
    // Artikel haengt nicht am Journal. Laeuft nach der Sentence-case-Pruefung,
    // weil die das Feld zuruecksetzt; hier wird nur markiert, nie entmarkiert.
    regel('Journal-Verknüpfung', () => {
        if (istJournalObjekt || !hostIstJournal || !procTitleEl) return;
        const pidEl = document.querySelector('input[name="host[titleInfo][pid]"]');
        if (!pidEl) return;
        attachListener(pidEl);
        if (!procTitleEl.value.trim() || /^journals:/i.test(pidEl.value.trim())) return;
        markError(procTitleEl, true, 'Journal ist nicht mit dem Journal-Objekt in DORA verknüpft. Bitte aus der Liste auswählen oder „Vorhandenes Journal übernehmen“.');
        errors.push('<b>Journal Title</b>: Nicht mit dem Journal-Objekt verknüpft (PID fehlt). Bitte aus der Liste auswählen oder „Vorhandenes Journal übernehmen“ / „Journal neu anlegen“.');
    });

    // Rule 4: Author Table Validation (including PSI Affiliation check)
    const pubYear = pubYearEl ? pubYearEl.value.trim() : null;
    regel('Autorenzeilen', () => validateAuthorRows(errors, pubYear));

    // Rule 5: Artnamen kursiv (Titel, Abstract) und richtig geschrieben (Keywords).
    // Laeuft nach der Sentence-case-Pruefung, die das Titelfeld zuruecksetzt;
    // beim Titel wird deshalb nur markiert, nie entmarkiert.
    if (!istJournalObjekt && typeof pruefeArtnamen === 'function') {
        regel('Artnamen', () => {
            attachListener(document.getElementById(ABSTRACT_FELD_ID));
            pruefeArtnamen(errors, {
                titelId: TITEL_FELD_ID,
                abstractId: ABSTRACT_FELD_ID,
                keywordContainer: findKeywordContainer(),
                markieren: (el, fehler, text) => { if (el) markError(el, fehler, text || '', true); },
                neuPruefen: validateForm
            });
        });
    }

    // Rule 6: Platzhalter fuer fehlende Formeln ("(Formula presented)" aus
    // dem Scopus-Import) in allen Textfeldern. Laeuft zuletzt und markiert nur.
    if (typeof pruefeFormelPlatzhalter === 'function') {
        regel('Formel-Platzhalter', () => {
            attachListener(document.getElementById(ABSTRACT_FELD_ID));
            pruefeFormelPlatzhalter(errors, {
                markieren: (el, fehler, text) => { if (el) markError(el, fehler, text || ''); }
            });
        });
    }

    // Render Summary - immer, damit nie ein veralteter Stand stehen bleibt
    renderErrorSummary(errors);
}

function feldIstJournalname(el) {
    if (!el) return false;

    let beschriftung = '';
    if (el.id) {
        const label = document.querySelector('label[for="' + el.id + '"]');
        if (label) beschriftung = label.innerText || label.textContent || '';
    }
    if (!beschriftung) {
        const huelle = el.closest('.form-item') || el.parentElement;
        const label = huelle ? huelle.querySelector('label') : null;
        if (label) beschriftung = label.innerText || label.textContent || '';
    }

    const text = beschriftung.toLowerCase();
    if (/proceeding|conference|book/.test(text)) return false;
    return /journal|periodical|zeitschrift/.test(text);
}

function checkSentenceCase(el, label, errors, optionen) {
    if (!el) return;

    let val = el.value.trim();

    // CKEditor handling
    if (el.classList.contains('ckeditor-processed')) {
        const cke = document.getElementById('cke_' + el.id);
        if (cke) {
            const iframe = cke.querySelector('iframe');
            if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
                const editorText = iframe.contentDocument.body.innerHTML.trim();
                if (editorText) val = editorText;
            }
        }
    }

    const befund = pruefeSatzschreibung(val, optionen || {});
    if (!befund.ok) {
        markError(el, true, label + ' ' + befund.meldung);
        errors.push('<b>' + label + '</b>: ' + befund.meldung);
    } else {
        markError(el, false);
    }
}

function validateAuthorRows(errors, pubYear) {
    const pYearInt = parseInt(pubYear, 10);
    // Check if we are in PSI context (URL contains /psi/)
    const isPsiContext = window.location.href.includes('/psi/');
    const isOldPsiPub = isPsiContext && !isNaN(pYearInt) && pYearInt < 2006;

    // 1. Specific Islandora Fieldpanel Logic
    // Find all author panes/rows anywhere on the page to support alternate forms like lib4ridora_pdf_upload
    let allPanes = document.querySelectorAll('.islandora-form-fieldpanel-pane, table tbody tr:not(.tabledrag-hide)');
    let processedNameInputs = new Set();
    let authorPanes = Array.from(allPanes).filter(pane => {
        const nameInput = pane.querySelector('input[type="text"][name$="[valName]"]');
        if (nameInput && !processedNameInputs.has(nameInput)) {
            processedNameInputs.add(nameInput);
            return true;
        }
        return false;
    });

    if (authorPanes.length > 0) {
        authorPanes.forEach((pane, idx) => {
            const nameInput = pane.querySelector('input[type="text"][name$="[valName]"]');

            // Corrected selectors based on HTML structure
            const groupInput = pane.querySelector('input[type="text"][name$="[affiliation]"]'); // "Group" field
            const sectionInput = pane.querySelector('input[type="text"][name$="[section_name]"]');
            const labInput = pane.querySelector('input[type="text"][name$="[department_name]"]'); // "Laboratory" field
            const divisionInput = pane.querySelector('input[type="text"][name$="[division_name]"]');

            // Get First and Last Name for lookup
            const familyInput = pane.querySelector('input[name$="[family]"]');
            const givenInput = pane.querySelector('input[name$="[given]"]');

            const authorDisplay = familyInput && familyInput.value.trim() ? familyInput.value.trim() : `Author ${idx + 1}`;

            if (nameInput) {
                // Attach listeners
                const inputs = [nameInput, groupInput, sectionInput, labInput, divisionInput, familyInput, givenInput];
                inputs.forEach(inp => {
                    if (inp && !inp.dataset.doraValidatorAttached) {
                        inp.addEventListener('input', validateForm);
                        inp.addEventListener('change', validateForm);
                        inp.dataset.doraValidatorAttached = "true";
                    }
                });

                const nameVal = nameInput.value.trim();

                // Rule 4a: Check Name content
                if (/nomatch/i.test(nameVal) || /4ri/i.test(nameVal)) {
                    markError(nameInput, true, 'Darf nicht "nomatch" oder "4RI" enthalten.');
                    errors.push(`<b>${authorDisplay} (Name)</b>: Darf nicht "nomatch" oder "4RI" enthalten.`);
                } else {
                    markError(nameInput, false);
                }
                    // Rule 4b: Dependency (If name is present, at least Group or Lab should be present)
                    if (nameVal) {
                        const hasAffiliation = (groupInput && groupInput.value.trim()) || (labInput && labInput.value.trim());
                        if (!hasAffiliation) {
                            // Check if author valName is linked. If so, autofill probably failed to resolve the unit.
                            let autofillFailed = false;
                            if (nameInput) {
                                const authorPidName = nameInput.name.replace('[valName]', '[pid]');
                                const authorPidInput = pane.querySelector(`input[name="${authorPidName}"]`);
                                if (authorPidInput && authorPidInput.value.trim()) {
                                    autofillFailed = true;
                                }
                            }

                            // Mark Group as the primary missing field
                            if (groupInput) {
                                if (autofillFailed) {
                                    markError(groupInput, true, '🦄 Affiliation Autofill fehlgeschlagen. Bitte Einheit manuell in das Feld eingeben und aus der Liste auswählen.');
                                    errors.push(`<b>${authorDisplay}</b>: 🦄 Affiliation Autofill fehlgeschlagen. Bitte Einheit manuell in das Feld eingeben und aus der Liste auswählen.`);
                                } else {
                                    markError(groupInput, true, 'Affiliation (Group/Lab) ist erforderlich.');
                                    errors.push(`<b>${authorDisplay}</b>: Affiliation fehlt.`);
                                }
                            } else {
                                errors.push(`<b>${authorDisplay}</b>: Affiliation fehlt.`);
                            }
                        } else {
                            if (groupInput) markError(groupInput, false);
                        }

                        // Rule 4b2: Check if unit inputs are properly linked (must have a pid)
                        const unlinkedFields = new Set();
                        [
                            { el: groupInput, name: 'Group', suffix: '[affiliation]' },
                            { el: sectionInput, name: 'Section', suffix: '[section_name]' },
                            { el: labInput, name: 'Laboratory', suffix: '[department_name]' },
                            { el: divisionInput, name: 'Division', suffix: '[division_name]' }
                        ].forEach(item => {
                            if (item.el && item.el.value.trim()) {
                                // Find corresponding hidden pid field
                                const pidName = item.el.name.replace(item.suffix, '[pid]');
                                // The pid field might be anywhere in the pane (usually in a preceding td)
                                const pidInput = pane.querySelector(`input[name="${pidName}"]`);
                                
                                if (pidInput && !pidInput.value.trim()) {
                                    markError(item.el, true, 'Eintrag ist nicht verlinkt. Bitte aus der Liste auswählen.', true);
                                    errors.push(`<b>${authorDisplay} (${item.name})</b>: "${item.el.value}" ist nicht verlinkt. Bitte aus der Liste auswählen.`);
                                    unlinkedFields.add(item.el);
                                }
                            }
                        });

                        // Rule 4c: Historical Affiliation Check (Only for PSI)
                        const clearStammdatenError = (el) => {
                            if (el && (!el.classList.contains('dora-error') || el.title.includes('Stammdaten'))) {
                                markError(el, false);
                            }
                        };

                        // Check if URL contains /psi/
                        if (window.location.href.includes('/psi/') && typeof findPersonAffiliation === 'function' && familyInput) {
                            const lastname = familyInput.value.trim();
                            const firstname = givenInput ? givenInput.value.trim() : "";

                            dhLog(`Checking affiliation for: ${lastname}, ${firstname} (${pubYear})`);

                        const personData = findPersonAffiliation(lastname, firstname, pubYear, nameVal);
                        dhLog("Person Data:", personData);

                        if (personData) {
                            if (personData.year) {
                                // Check if current deptVal matches any of the valid units
                                // Use looser matching: check if validName is contained in deptVal OR deptVal is contained in validName

                                // Check Group
                                if (groupInput && !unlinkedFields.has(groupInput)) {
                                    const groupVal = groupInput.value.trim();
                                    if (groupVal && !personData.units.some(u => groupVal.includes(u) || u.includes(groupVal))) {
                                        markError(groupInput, true, `Warnung: "${groupVal}" stimmt nicht mit den Stammdaten für ${pubYear} überein.`);
                                        errors.push(`<b>${authorDisplay} (Group)</b>: "${groupVal}" stimmt nicht mit den Stammdaten für ${pubYear} überein. <br>Erwartet: ${personData.expectedGroup || 'N/A'}`);
                                    } else {
                                        clearStammdatenError(groupInput);
                                    }
                                }

                                // Check Laboratory
                                if (labInput && !unlinkedFields.has(labInput)) {
                                    const labVal = labInput.value.trim();
                                    if (labVal && !personData.units.some(u => labVal.includes(u) || u.includes(labVal))) {
                                        markError(labInput, true, `Warnung: "${labVal}" stimmt nicht mit den Stammdaten für ${pubYear} überein.`);
                                        errors.push(`<b>${authorDisplay} (Lab)</b>: "${labVal}" stimmt nicht mit den Stammdaten für ${pubYear} überein. <br>Erwartet: ${personData.expectedLab || 'N/A'}`);
                                    } else {
                                        clearStammdatenError(labInput);
                                    }
                                }

                                // Check Division
                                if (divisionInput && !unlinkedFields.has(divisionInput)) {
                                    const divVal = divisionInput.value.trim();

                                    // Special Exception: If Group is "0000 PSI", do not flag Division errors
                                    const is0000PSI = groupInput && groupInput.value.includes('0000 PSI');

                                    if (!is0000PSI && divVal && !personData.units.some(u => divVal.includes(u) || u.includes(divVal))) {
                                        markError(divisionInput, true, `Warnung: "${divVal}" stimmt nicht mit den Stammdaten für ${pubYear} überein.`, true);
                                        errors.push(`<b>${authorDisplay} (Division)</b>: Die Division wurde mittlerweile umbenannt, hat aber Gültigkeit für den Eintrag.`);
                                    } else {
                                        clearStammdatenError(divisionInput);
                                    }
                                }

                            } else {
                                // Person found but not for this year
                                dhLog("Person found but not for year " + pubYear);
                                if (groupInput && !unlinkedFields.has(groupInput)) clearStammdatenError(groupInput);
                                if (labInput && !unlinkedFields.has(labInput)) clearStammdatenError(labInput);
                                if (divisionInput && !unlinkedFields.has(divisionInput)) clearStammdatenError(divisionInput);
                            }
                        } else {
                            // Person not found in DB
                            dhLog("Person not found in DB");

                            const currentYear = new Date().getFullYear();
                            const pYear = parseInt(pubYear, 10);

                            if (!isNaN(pYear) && pYear >= 2006 && (currentYear - pYear >= 3)) {
                                errors.push(`<b>${authorDisplay}</b>: Person "${lastname}, ${firstname}" nicht in den Stammdaten gefunden.`);
                            }
                            if (groupInput && !unlinkedFields.has(groupInput)) clearStammdatenError(groupInput);
                            if (labInput && !unlinkedFields.has(labInput)) clearStammdatenError(labInput);
                            if (divisionInput && !unlinkedFields.has(divisionInput)) clearStammdatenError(divisionInput);
                        }
                    } else {
                        if (groupInput && !unlinkedFields.has(groupInput)) clearStammdatenError(groupInput);
                        if (labInput && !unlinkedFields.has(labInput)) clearStammdatenError(labInput);
                        if (divisionInput && !unlinkedFields.has(divisionInput)) clearStammdatenError(divisionInput);
                    }

                    // Rule 4d: Completeness (If Group is set, Lab and Division should be set)
                    if (groupInput && groupInput.value.trim()) {
                        if (isOldPsiPub) {
                            const groupVal = groupInput.value.trim();
                            if (!groupVal.includes('0000 PSI') && !unlinkedFields.has(groupInput)) {
                                markError(groupInput, true, 'Für Publikationen vor 2006 wird "0000 PSI" erwartet.');
                                errors.push(`<b>${authorDisplay} (Group)</b>: Für Publikationen vor 2006 wird "0000 PSI" erwartet.`);
                            }
                        } else {
                            const groupVal = groupInput.value.trim();
                            // Special Rule: Division Heads (e.g. 1000-9000) or '0000 PSI' don't need a Lab
                            const isSpecialGroup = /^[1-9]000/.test(groupVal) || groupVal.includes('0000 PSI');

                            if (labInput) {
                                if (!labInput.value.trim() && !isSpecialGroup) {
                                    markError(labInput, true, 'Laboratory sollte ausgefüllt sein, wenn Group vorhanden ist.');
                                    errors.push(`<b>${authorDisplay} (Lab)</b>: Laboratory fehlt (Group ist gesetzt).`);
                                } else if (!labInput.title.includes('Stammdaten') && !unlinkedFields.has(labInput)) {
                                    markError(labInput, false);
                                }
                            }

                            if (divisionInput) {
                                if (!divisionInput.value.trim() && !isSpecialGroup) {
                                    markError(divisionInput, true, 'Division sollte ausgefüllt sein, wenn Group vorhanden ist.');
                                    errors.push(`<b>${authorDisplay} (Division)</b>: Division fehlt (Group ist gesetzt).`);
                                } else if (!divisionInput.title.includes('Stammdaten') && !divisionInput.title.includes('umbenannt') && !unlinkedFields.has(divisionInput)) {
                                    markError(divisionInput, false);
                                }
                            }
                        }
                    }
                } else {
                    // Reset if no name
                    if (groupInput) markError(groupInput, false);
                }

                // Highlight the entire pane if it contains any errors
                if (pane.querySelector('.dora-error')) {
                    pane.style.setProperty('outline', '2px solid #e53e3e', 'important');
                    pane.style.setProperty('background-color', '#fff5f5', 'important');
                } else {
                    pane.style.removeProperty('outline');
                    pane.style.removeProperty('background-color');
                }
            }
        });
    }

    // 2. Fallback / Generic Table Logic (for other forms)
    const tables = document.querySelectorAll('table');
    tables.forEach(table => {
        // Find headers
        const headers = Array.from(table.querySelectorAll('thead th, tr th')).map(th => ((th.innerText || th.textContent || '').trim()).toLowerCase());

        // Locate columns
        const nameIdx = headers.findIndex(h => h.includes('standardized form of name'));
        const deptIdx = headers.findIndex(h => h.includes('department') || h.includes('affiliation'));

        if (nameIdx !== -1 && deptIdx !== -1) {
            const rows = table.querySelectorAll('tbody tr');
            rows.forEach((row, idx) => {
                const cells = row.querySelectorAll('td');
                if (cells.length > Math.max(nameIdx, deptIdx)) {
                    const nameInput = cells[nameIdx].querySelector('input[type="text"]');
                    const deptInput = cells[deptIdx].querySelector('input, select');

                    if (nameInput && deptInput) {
                        if (!nameInput.dataset.doraValidatorAttached) {
                            nameInput.addEventListener('input', validateForm);
                            nameInput.dataset.doraValidatorAttached = "true";
                        }
                        if (!deptInput.dataset.doraValidatorAttached) {
                            deptInput.addEventListener('input', validateForm);
                            deptInput.addEventListener('change', validateForm);
                            deptInput.dataset.doraValidatorAttached = "true";
                        }

                        const nameVal = nameInput.value.trim();
                        const deptVal = deptInput.value.trim();

                        if (/nomatch/i.test(nameVal) || /4ri/i.test(nameVal)) {
                            markError(nameInput, true, 'Darf nicht "nomatch" oder "4RI" enthalten.');
                            errors.push(`<b>Author Row ${idx + 1} (Name)</b>: Invalid content.`);
                        } else {
                            markError(nameInput, false);
                        }

                        if (nameVal) {
                            if (!deptVal || deptVal === '_none' || deptVal === '- Select -') {
                                markError(deptInput, true, 'Affiliation/Department ist erforderlich.');
                                errors.push(`<b>Author Row ${idx + 1} (Dept)</b>: Missing Department.`);
                            } else {
                                markError(deptInput, false);
                            }
                        } else {
                            markError(deptInput, false);
                        }
                    }

                    // Highlight the entire row if it contains any errors
                    if (row.querySelector('.dora-error')) {
                        row.style.setProperty('outline', '2px solid #e53e3e', 'important');
                        row.style.setProperty('background-color', '#fff5f5', 'important');
                    } else {
                        row.style.removeProperty('outline');
                        row.style.removeProperty('background-color');
                    }
                }
            });
        }
    });
}

function renderErrorSummary(errors) {
    let panel = document.getElementById('dora-error-summary');

    // Generate a simple hash of the errors to detect changes
    const currentErrorsHash = JSON.stringify(errors);

    // Skip re-render if nothing changed (unless panel was removed)
    if (panel && currentErrorsHash === lastErrorsHash && isSummaryMinimized === lastMinimizedState) {
        return;
    }

    lastErrorsHash = currentErrorsHash;
    lastMinimizedState = isSummaryMinimized;

    if (errors.length === 0) {
        if (panel) panel.remove();
        return;
    }

    // Capture current scroll position before re-rendering
    let savedScrollTop = 0;
    if (panel) {
        const oldList = panel.querySelector('ul');
        if (oldList) savedScrollTop = oldList.scrollTop;
    }

    if (!panel) {
        panel = createEl('div', 'dora-error-summary');
        panel.id = 'dora-error-summary';
        // Basis-Styling (Position & Z-Index)
        panel.style.cssText = 'position: fixed; bottom: 20px; right: 20px; z-index: 9999; font-family: sans-serif; font-size: 13px; color: #333; transition: all 0.2s ease; box-shadow: 0 0 10px rgba(0,0,0,0.1); border-radius: 5px; background: white; border: 1px solid #ccc;';
        document.body.appendChild(panel);
    }

    panel.replaceChildren();

    if (isSummaryMinimized) {
        // --- MINIMIERTE ANSICHT ---
        panel.style.width = 'auto';
        panel.style.height = 'auto';
        panel.style.padding = '8px 12px';
        panel.style.cursor = 'pointer';
        panel.style.backgroundColor = '#fff5f5';
        panel.style.borderColor = '#fc8181';
        panel.style.borderLeft = '1px solid #fc8181';
        panel.title = "Klicken, um Fehlerdetails anzuzeigen";

        const icon = createEl('span', '', '⚠️');
        icon.style.fontSize = '1.2em';
        icon.style.marginRight = '5px';
        panel.appendChild(icon);
        const b = createEl('b', '', errors.length.toString());
        panel.appendChild(b);

        panel.onclick = () => {
            isSummaryMinimized = false;
            renderErrorSummary(errors); // Neu rendern (maximiert)
        };

    } else {
        // --- MAXIMIERTE ANSICHT ---
        panel.style.width = '256px';
        panel.style.maxHeight = '320px';
        panel.style.padding = '12px';
        panel.style.cursor = 'default';
        panel.style.backgroundColor = '#fff5f5';
        panel.style.borderColor = '#e53e3e';
        panel.style.borderLeft = '5px solid #e53e3e';
        panel.onclick = null;

        const header = createEl('div');
        header.style.cssText = 'display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; border-bottom:1px solid #e53e3e; padding-bottom:5px;';

        const title = createEl('span');
        const b = createEl('b', '', `${errors.length} Probleme:`);
        b.style.color = '#c53030';
        b.style.fontSize = '0.85em';
        title.appendChild(b);

        const minBtn = createEl('span', '', '➖');
        minBtn.title = "Minimieren";
        minBtn.style.cssText = 'cursor:pointer; font-weight:bold; color:#c53030; padding: 0 5px; font-size: 1.2em;';
        minBtn.onclick = (e) => {
            e.stopPropagation();
            isSummaryMinimized = true;
            renderErrorSummary(errors); // Neu rendern (minimiert)
        };

        header.appendChild(title);
        header.appendChild(minBtn);
        panel.appendChild(header);

        const list = createEl('ul');
        list.id = 'dora-error-list';
        list.style.cssText = 'padding-left:20px; margin:0; overflow-y:auto; max-height:300px;';

        errors.forEach(err => {
            const li = createEl('li');
            li.style.marginBottom = '5px';

            // Safe rendering of error message (allows <b> and <br> but escapes user input)
            // Error string format: "<b>Label</b>: Message" or similar
            const parts = err.split(/(<br\s*\/?>|<b>|<\/b>)/i);
            let isBold = false;
            parts.forEach(part => {
                if (part.toLowerCase() === '<b>') { isBold = true; return; }
                if (part.toLowerCase() === '</b>') { isBold = false; return; }
                if (part.toLowerCase().startsWith('<br')) { li.appendChild(document.createElement('br')); return; }

                if (part) {
                    const node = isBold ? createEl('b', '', part) : document.createTextNode(part);
                    li.appendChild(node);
                }
            });

            // Was sagt das DORA-Handbuch zu diesem Feld? Der Auszug haengt
            // aufklappbar unter der Meldung, damit die Regel dort steht, wo
            // sie gebraucht wird - statt "falsch" nur zu behaupten.
            const feldTreffer = /^<b>(.+?)<\/b>/i.exec(err);
            if (feldTreffer) {
                haengeHandbuchAn(li, feldTreffer[1].trim(), err.replace(/<[^>]*>/g, ' '));
            }

            // Scroll-Logik
            li.style.cursor = 'pointer';
            li.title = "Klicken, um zum ersten Fehler zu springen";
            li.onclick = () => {
                const firstError = document.querySelector('.dora-error');
                if (firstError) firstError.scrollIntoView({ behavior: "smooth", block: "center" });
            };

            list.appendChild(li);
        });

        panel.appendChild(list);

        // Restore scroll position
        if (savedScrollTop > 0) {
            list.scrollTop = savedScrollTop;
        }
    }
}

function markError(el, isError, msg = '', isWarning = false) {
    let target = el;
    // Handle CKEditor visual target
    if (el.classList.contains('ckeditor-processed')) {
        const cke = document.getElementById('cke_' + el.id);
        if (cke) target = cke;
    }

    if (isError) {
        target.classList.add('dora-error');
        if (isWarning) {
            target.style.setProperty('border', '2px dotted #e53e3e', 'important');
        } else {
            target.style.setProperty('border', '2px solid #e53e3e', 'important');
        }
        if (target === el) target.style.setProperty('background-color', '#fff5f5', 'important'); // Only color bg if it's the input
        target.title = msg;
    } else {
        target.classList.remove('dora-error');
        target.style.removeProperty('border');
        if (target === el) target.style.removeProperty('background-color');
        target.title = '';
    }

    // Das Handbuch-Symbol an der Beschriftung mitziehen: bei einer
    // Beanstandung leuchtet es auf, weil dann meist genau dort die Regel steht.
    // Nur Schmuck - ein Fehler darin darf die Pruefung der uebrigen Felder
    // nicht abbrechen, denn markError laeuft mitten in validateForm.
    try {
        handbuchSymbolAlarm(el, isError, msg);
    } catch (e) {
        console.warn('DORA Helper: Handbuch-Symbol konnte nicht mitgezogen werden.', e);
    }
}

// Das 📖 an der Beschriftung des Feldes hervorheben (oder beruhigen).
function handbuchSymbolAlarm(el, istFehler, meldung) {
    if (!el || !el.id) return;

    let label = document.querySelector('label[for="' + el.id + '"]');
    if (!label) {
        const huelle = el.closest ? (el.closest('.form-item') || el.parentElement) : null;
        label = huelle ? huelle.querySelector('label[data-dora-handbuch]') : null;
    }
    const knopf = label ? label.querySelector('.dora-handbuch-knopf') : null;
    if (!knopf) return;

    const feld = label.dataset.doraHandbuch || '';

    if (istFehler) {
        if (knopf.classList.contains('dora-handbuch-alarm')) return; // schon aktiv
        knopf.classList.add('dora-handbuch-alarm');
        knopf.title = `Beanstandet – im DORA-Handbuch zu «${feld}» nachlesen`
            + (meldung ? '\n' + String(meldung).replace(/<[^>]*>/g, '') : '');

        // Einmal kurz aufblitzen, damit der Wechsel auffällt
        knopf.classList.remove('dora-handbuch-blitz');
        void knopf.offsetWidth;
        knopf.classList.add('dora-handbuch-blitz');
        setTimeout(() => knopf.classList.remove('dora-handbuch-blitz'), 1500);
        return;
    }

    if (!knopf.classList.contains('dora-handbuch-alarm')) return;
    knopf.classList.remove('dora-handbuch-alarm', 'dora-handbuch-blitz');
    knopf.title = `DORA-Handbuch zu «${feld}» anzeigen`;
}

// --- CONFERENCE AUTO-FILL ---
// --- CONFERENCE AUTO-FILL ---
function fetchConferenceDetails(confName) {
    dhLog("DORA Helper: Fetching details for conference:", confName);
    // Escape quotes in Solr query
    const safeName = confName.replace(/"/g, '\\"');

    // Optimisation: Limit to only necessary fields (fl)
    // We request title, series, editors, PLACE, and DATE
    const fl = [
        'mods_relatedItem_host_titleInfo_title_ms',
        'mods_relatedItem_host_relatedItem_series_titleInfo_title_ms',
        'mods_relatedItem_host_relatedItem_series_identifier_issn_ms',
        'mods_relatedItem_host_name_personal_namePart_family_ms', // Editor Family Name (Specific)
        'mods_relatedItem_host_name_personal_namePart_given_ms',  // Editor Given Name (Specific)
        'mods_name_personal_editor_ms',
        'mods_name_personal_editor_mt',
        'mods_name_editor_ms',
        'mods_relatedItem_host_name_personal_editor_ms',
        '*editor*',
        'mods_originInfo_place_placeTerm_text_ms', // Place
        'mods_originInfo_dateOther_ms',            // Conference Date
        '*place*',                                 // Fuzzy fallback
        '*date*'                                   // Fuzzy fallback
    ].join(',');

    // Eine Konferenz kann in DORA mehrere Tagungsbaende haben (verschiedene
    // Proceedings-Titel, Serien, Editoren). Darum mehrere Datensaetze holen und
    // die unterschiedlichen Varianten zur Auswahl anbieten.
    const solrUrl = `http://lib-dora-prod1.emp-eaw.ch:8080/solr/collection1/select?q=mods_name_conference_ms:"${encodeURIComponent(safeName)}"&fl=${encodeURIComponent(fl)}&rows=50&wt=json&_=${Date.now()}`;

    chrome.runtime.sendMessage({
        action: "searchAutocomplete",
        url: solrUrl
    }, (response) => {
        if (!(response && response.success && response.data)) return;
        const docs = response.data.response?.docs || [];
        const varianten = gruppiereKonferenzVarianten(docs.map(prepareConferenceData));
        if (varianten.length === 0) {
            dhLog("DORA Helper: No conference details found for", confName);
            return;
        }
        showConferenceConfirmation(varianten, (selectedData) => {
            applyConferenceData(selectedData);
        });
    });
}

// Fasst gleiche Datensaetze zusammen und sortiert nach Haeufigkeit.
// Rueckgabe: [{ data, anzahl }]
function gruppiereKonferenzVarianten(liste) {
    const gruppen = new Map();
    liste.forEach(data => {
        const hatDaten = Object.values(data).some(v => v !== null && (Array.isArray(v) ? v.length > 0 : true));
        if (!hatDaten) return;
        const schluessel = JSON.stringify([data.procTitle, data.seriesTitle, data.seriesIssn, data.place, data.date,
            data.editors.map(e => `${e.family}|${e.given}`)]);
        const g = gruppen.get(schluessel);
        if (g) g.anzahl++;
        else gruppen.set(schluessel, { data, anzahl: 1 });
    });
    return [...gruppen.values()].sort((a, b) => b.anzahl - a.anzahl);
}

function prepareConferenceData(doc) {
    const data = {
        procTitle: null,
        seriesTitle: null,
        seriesIssn: null,
        editors: [],
        place: null,
        date: null
    };
    const allKeys = Object.keys(doc);

    // 1. Proceedings Title
    if (doc.mods_relatedItem_host_titleInfo_title_ms && doc.mods_relatedItem_host_titleInfo_title_ms[0]) {
        data.procTitle = doc.mods_relatedItem_host_titleInfo_title_ms[0];
    }

    // 2. Series Title
    if (doc.mods_relatedItem_host_relatedItem_series_titleInfo_title_ms && doc.mods_relatedItem_host_relatedItem_series_titleInfo_title_ms[0]) {
        data.seriesTitle = doc.mods_relatedItem_host_relatedItem_series_titleInfo_title_ms[0];
    }
    if (doc.mods_relatedItem_host_relatedItem_series_identifier_issn_ms && doc.mods_relatedItem_host_relatedItem_series_identifier_issn_ms[0]) {
        data.seriesIssn = doc.mods_relatedItem_host_relatedItem_series_identifier_issn_ms[0];
    }

    // 3. Editors
    // 3. Editors
    // Priority: Specific Family/Given fields
    if (doc.mods_relatedItem_host_name_personal_namePart_family_ms &&
        doc.mods_relatedItem_host_name_personal_namePart_given_ms) {

        const families = doc.mods_relatedItem_host_name_personal_namePart_family_ms;
        const givens = doc.mods_relatedItem_host_name_personal_namePart_given_ms;

        // Pair them up if lengths match (assumption: Solr maintains order)
        if (families.length === givens.length) {
            data.editors = families.map((fam, idx) => ({
                family: fam,
                given: givens[idx]
            }));
        } else {
            // Fallback: If lengths mismatch, try to use just family names or fallback to other fields
            // For now, let's treat them as individual components if possible, or fallback
            console.warn("DORA Helper: Editor Family/Given count mismatch. Falling back to simple fields.");
        }
    }

    if (data.editors.length === 0) {
        // Fallback to previous logic
        let editorField = null;
        const candidates = [
            'mods_name_personal_editor_ms',
            'mods_name_personal_editor_mt',
            'mods_name_editor_ms',
            'mods_relatedItem_host_name_personal_editor_ms'
        ];

        for (const c of candidates) {
            if (doc[c]) { editorField = c; break; }
        }
        if (!editorField) {
            const fuzzy = allKeys.find(k => k.includes('editor') && Array.isArray(doc[k]) && k !== 'score');
            if (fuzzy) editorField = fuzzy;
        }

        if (editorField && doc[editorField]) {
            data.editors = doc[editorField].map(name => {
                if (name.includes(',')) {
                    const parts = name.split(',');
                    if (parts.length >= 2) {
                        return { family: parts[0].trim(), given: parts.slice(1).join(',').trim() };
                    }
                }
                return { family: name, given: '' };
            });
        }
    }

    // 4. Place
    let place = doc.mods_originInfo_place_placeTerm_text_ms ? doc.mods_originInfo_place_placeTerm_text_ms[0] : null;
    if (!place) {
        const placeKey = allKeys.find(k => k.includes('place') && k.includes('Term') && Array.isArray(doc[k]));
        if (placeKey) place = doc[placeKey][0];
    }
    data.place = place;

    // 5. Conference Date
    let confDate = doc.mods_originInfo_dateOther_ms ? doc.mods_originInfo_dateOther_ms[0] : null;
    if (!confDate) {
        const dateKey = allKeys.find(k => k.includes('dateOther') && Array.isArray(doc[k]));
        if (dateKey) confDate = doc[dateKey][0];
    }
    data.date = confDate;

    return data;
}

async function applyConferenceData(data) {
    dhLog("DORA Helper: Applying conference data", data);
    let msg = "Konferenz-Daten übernommen:\n";
    let hasChanges = false;

    // 1. Proceedings Title
    if (data.procTitle) {
        const procTitleEl = document.getElementById('edit-host-titleinfo-title') || findField('Conference Proceedings') || findField('Proceedings Title');
        if (procTitleEl) {
            procTitleEl.value = data.procTitle;
            procTitleEl.dispatchEvent(new Event('input', { bubbles: true }));
            msg += "- Proceedings Title\n";
            hasChanges = true;
        }
    }

    // 2. Series Title
    if (data.seriesTitle) {
        const seriesTitleEl = document.getElementById('edit-host-series-titleinfo-title') || findField('Series Title');
        if (seriesTitleEl) {
            seriesTitleEl.value = data.seriesTitle;
            seriesTitleEl.dispatchEvent(new Event('input', { bubbles: true }));
            msg += "- Series Title\n";
            hasChanges = true;
        }
    }

    // 2b. Series ISSN
    if (data.seriesIssn) {
        const seriesIssnEl = document.getElementById('edit-host-series-issn') || findField('ISSN') || findField('Series ISSN');
        if (seriesIssnEl) {
            seriesIssnEl.value = data.seriesIssn;
            seriesIssnEl.dispatchEvent(new Event('input', { bubbles: true }));
            seriesIssnEl.dispatchEvent(new Event('change', { bubbles: true }));
            msg += "- Series ISSN\n";
            hasChanges = true;
        }
    }

    // 3. Editors
    // Gleiche Routine wie beim PDF-Import: findet das Editor-Panel auch ueber die
    // Beschriftung, kennt [familyEditor] und [family] und meldet fehlende Zeilen.
    if (data.editors && data.editors.length > 0) {
        const bericht = [];
        await uebernehmePersonen('editors', data.editors, bericht);
        const b = bericht[0];
        if (b && b.status === 'ok') {
            msg += `- ${data.editors.length} Editor(s)\n`;
            hasChanges = true;
        } else {
            console.warn('DORA Helper: Editoren nicht vollständig übernommen', bericht);
            alert('Editoren: ' + (b ? b.schritte.join('; ') : 'nicht übernommen'));
            if (b && b.status === 'offen') hasChanges = true;
        }
    }

    // 4. Place
    if (data.place) {
        const placeEl = document.getElementById('edit-confinfo-place') || document.getElementById('edit-origin-info-place') || findField('Place');
        if (placeEl) {
            placeEl.value = data.place;
            placeEl.dispatchEvent(new Event('input', { bubbles: true }));
            msg += `- Ort: ${data.place}\n`;
            hasChanges = true;
        }
    }

    // 5. Date
    if (data.date) {
        const dateEl = document.getElementById('edit-confinfo-dates') || document.getElementById('edit-origin-info-date-other') || findField('Date');
        if (dateEl) {
            dateEl.value = data.date;
            dateEl.dispatchEvent(new Event('input', { bubbles: true }));
            msg += `- Datum: ${data.date}\n`;
            hasChanges = true;
        }
    }

    if (hasChanges) {
        const toast = createEl('div', '', '✓ Daten eingefügt');
        toast.style.cssText = 'position:fixed; bottom:20px; right:20px; background:#48bb78; color:white; padding:10px 20px; border-radius:4px; z-index:10000; box-shadow:0 2px 5px rgba(0,0,0,0.2); animation: fadeOut 3s forwards; pointer-events:none;';

        if (!document.getElementById('dora-toast-style')) {
            const style = document.createElement('style');
            style.id = 'dora-toast-style';
            style.textContent = '@keyframes fadeOut { 0% { opacity: 1; } 70% { opacity: 1; } 100% { opacity: 0; } }';
            document.head.appendChild(style);
        }

        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }
}


// --- UTILS ---
function findField(labelPart) {
    const labels = document.querySelectorAll('label');
    for (const l of labels) {
        if (((l.innerText || l.textContent || '').toLowerCase()).includes(labelPart.toLowerCase())) {
            const id = l.getAttribute('for');
            if (id) {
                const el = document.getElementById(id);
                if (el) return el;
            }
            // Try finding input in the same form-item container
            const container = l.closest('.form-item') || l.parentNode;
            if (container) {
                const input = container.querySelector('input:not([type="hidden"]), select, textarea');
                if (input) return input; // Return the input element, not container
            }
        }
    }
    return null;
}

// --- CONFERENCE CONFIRMATION DIALOG ---
function showConferenceConfirmation(varianten, onConfirm) {
    let data = varianten[0].data;
    // 0. Deduplication: Check if modal already exists
    if (document.querySelector('.dora-modal-overlay')) {
        dhLog("DORA Helper: Modal already open, skipping.");
        return;
    }

    // 1. Create Overlay
    const overlay = createEl('div', 'dora-modal-overlay');
    overlay.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); z-index:10001; display:flex; justify-content:center; align-items:center;';

    // 2. Create Modal Box on top of overlay
    const box = createEl('div', 'dora-modal-box');
    box.style.cssText = 'background:white; padding:20px; border-radius:8px; width:500px; max-width:90%; box-shadow:0 4px 6px rgba(0,0,0,0.1); display:flex; flex-direction:column; gap:15px; animation: popIn 0.3s ease-out;';

    // Animation for pop-in
    if (!document.getElementById('dora-modal-anim')) {
        const style = createEl('style', '', '@keyframes popIn { 0% { opacity: 0; transform: scale(0.9); } 100% { opacity: 1; transform: scale(1); } }');
        style.id = 'dora-modal-anim';
        document.head.appendChild(style);
    }

    // Header
    const header = createEl('div', '', '📋 Konferenz-Daten übernehmen?');
    header.style.cssText = 'font-weight:bold; font-size:1.2em; border-bottom:1px solid #eee; padding-bottom:10px; color:#2d3748;';
    box.appendChild(header);

    // Form Content
    const form = createEl('div');
    form.style.cssText = 'display:flex; flex-direction:column; gap:10px; max-height:60vh; overflow-y:auto; padding-right:5px;';

    const createCheckbox = (label, value, key, isChecked = true) => {
        if (!value) return null;

        const row = createEl('label');
        row.style.cssText = 'display:flex; align-items:start; gap:10px; cursor:pointer; padding:5px; border-radius:4px; transition:background 0.2s;';
        row.onmouseover = () => row.style.background = '#f7fafc';
        row.onmouseleave = () => row.style.background = 'transparent';

        const cb = createEl('input');
        cb.type = 'checkbox';
        cb.checked = isChecked;
        cb.dataset.key = key;
        cb.style.marginTop = '4px';

        const textDiv = createEl('div');
        textDiv.style.flex = '1';
        const b = createEl('b', '', label);
        b.style.display = 'block';
        b.style.marginBottom = '2px';
        b.style.color = '#4a5568';

        const span = createEl('div', '', value);
        span.style.color = '#718096';
        span.style.fontSize = '0.95em';
        span.style.wordBreak = 'break-word';

        textDiv.appendChild(b);
        textDiv.appendChild(span);

        row.appendChild(cb);
        row.appendChild(textDiv);
        return row;
    };

    const renderFelder = () => {
    form.replaceChildren();
    if (data.procTitle) {
        const item = createCheckbox('Proceedings Title', data.procTitle, 'procTitle');
        if (item) form.appendChild(item);
    }
    if (data.seriesTitle) {
        const item = createCheckbox('Series Title', data.seriesTitle, 'seriesTitle');
        if (item) form.appendChild(item);
    }
    if (data.seriesIssn) {
        const item = createCheckbox('Series ISSN', data.seriesIssn, 'seriesIssn');
        if (item) form.appendChild(item);
    }
    if (data.place) {
        const item = createCheckbox('Ort', data.place, 'place');
        if (item) form.appendChild(item);
    }
    if (data.date) {
        const item = createCheckbox('Datum', data.date, 'date');
        if (item) form.appendChild(item);
    }
    if (data.editors && data.editors.length > 0) {
        const editorNames = data.editors.map(e => (e.family || '') + (e.given ? ', ' + e.given : '')).join('; ');
        const item = createCheckbox(`Editoren (${data.editors.length})`, editorNames, 'editors');
        if (item) form.appendChild(item);
    }

    if (form.children.length === 0) {
        const noData = createEl('div', '', 'Keine relevanten Daten gefunden.');
        noData.style.color = '#718096';
        form.appendChild(noData);
    }
    };
    renderFelder();

    // Mehrere Tagungsbaende zur selben Konferenz: Auswahl anbieten
    if (varianten.length > 1) {
        const auswahl = createEl('div');
        auswahl.style.cssText = 'display:flex; flex-direction:column; gap:4px; max-height:30vh; overflow-y:auto; border:1px solid #e2e8f0; border-radius:6px; padding:6px;';
        const titel = createEl('div', '', `${varianten.length} verschiedene Einträge in DORA – bitte wählen:`);
        titel.style.cssText = 'font-size:0.9em; color:#4a5568; font-weight:600; margin-bottom:2px;';
        auswahl.appendChild(titel);
        const gruppe = `dora-konf-variante-${Date.now()}`;
        varianten.forEach((v, idx) => {
            const zeile = createEl('label');
            zeile.style.cssText = 'display:flex; align-items:start; gap:8px; cursor:pointer; padding:4px; border-radius:4px; font-size:0.9em;';
            const rb = createEl('input');
            rb.type = 'radio';
            rb.name = gruppe;
            rb.checked = idx === 0;
            rb.style.marginTop = '3px';
            rb.addEventListener('change', () => { data = v.data; renderFelder(); });
            const d = v.data;
            const teile = [d.procTitle || d.seriesTitle || '(ohne Proceedings-Titel)'];
            const zusatz = [d.place, d.date, d.editors.length ? `${d.editors.length} Editor(en)` : null].filter(Boolean).join(' · ');
            const text = createEl('div', '', teile[0]);
            text.style.cssText = 'flex:1; word-break:break-word; color:#2d3748;';
            const info = createEl('div', '', `${zusatz ? zusatz + ' · ' : ''}${v.anzahl} Datensatz/-sätze`);
            info.style.cssText = 'color:#718096; font-size:0.9em;';
            text.appendChild(info);
            zeile.appendChild(rb);
            zeile.appendChild(text);
            auswahl.appendChild(zeile);
        });
        box.appendChild(auswahl);
    }

    box.appendChild(form);

    // Actions
    const btnRow = createEl('div');
    btnRow.style.cssText = 'display:flex; justify-content:flex-end; gap:12px; margin-top:5px; padding-top:15px; border-top:1px solid #eee;';

    const closeAll = () => {
        overlay.remove();
    };

    const cancelBtn = createEl('button', '', 'Abbrechen');
    cancelBtn.style.cssText = 'background:white; border:1px solid #cbd5e0; color:#4a5568; padding:8px 16px; border-radius:6px; cursor:pointer; font-weight:500; transition:all 0.2s;';
    cancelBtn.onmouseover = () => cancelBtn.style.background = '#f7fafc';
    cancelBtn.onmouseleave = () => cancelBtn.style.background = 'white';
    cancelBtn.onclick = closeAll;

    const confirmBtn = createEl('button', '', 'Daten übernehmen');
    confirmBtn.style.cssText = 'background:#3182ce; border:none; color:white; padding:8px 16px; border-radius:6px; cursor:pointer; font-weight:600; box-shadow:0 2px 4px rgba(49,130,206,0.3); transition:all 0.2s;';
    confirmBtn.onmouseover = () => { confirmBtn.style.background = '#2b6cb0'; confirmBtn.style.transform = 'translateY(-1px)'; };
    confirmBtn.onmouseleave = () => { confirmBtn.style.background = '#3182ce'; confirmBtn.style.transform = 'translateY(0)'; };

    // Prevent default to avoid blur issues causing weird states
    const handleConfirm = (e) => {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }

        const selectedKeys = [];
        form.querySelectorAll('input[type="checkbox"]:checked').forEach(cb => {
            selectedKeys.push(cb.dataset.key);
        });

        const filteredData = {};
        selectedKeys.forEach(key => {
            if (data[key]) filteredData[key] = data[key];
        });

        if (onConfirm) onConfirm(filteredData);
        closeAll();
    };

    // Use mousedown to trigger before blur events might interfere
    confirmBtn.addEventListener('mousedown', handleConfirm);
    // keep click just in case
    confirmBtn.onclick = handleConfirm;

    btnRow.appendChild(cancelBtn);
    btnRow.appendChild(confirmBtn);
    box.appendChild(btnRow);

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    // Close on click outside box
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeAll();
    });
}

// --- PDF LICENSE CHECKER (CROSSREF) ---

function initPdfLicenseChecker() {
    // Only run if there are PDF document-version selects
    const versionSelects = document.querySelectorAll('select[id*="-document-version"]');
    if (versionSelects.length === 0) {
        dhLog("DORA-Helper: No PDF document-version dropdowns found on this page.");
        return;
    }
    dhLog(`DORA-Helper: Found ${versionSelects.length} PDF(s).`);

    // Supplements am Dateinamen erkennen und auf "Supplemental material" stellen
    try { supplementVersionNachDateiname(); } catch (e) { console.warn('DORA Helper: Supplement-Erkennung', e); }

    // Check if we are on the pdf management screen or ingest screen
    let objectIdMatch = window.location.href.match(/islandora\/object\/([^/]+)/);
    let pid = objectIdMatch ? objectIdMatch[1] : null;
    let decodedPidForStorage = pid ? decodeURIComponent(pid) : 'ingest';

    let doi = sessionStorage.getItem('dora_helper_current_doi_' + decodedPidForStorage);

    dhLog(`DORA-Helper: initPdfLicenseChecker - Initial DOI: ${doi}, PID: ${pid}`);

    const checkLicenses = (resolvedDoi) => {
        if (!resolvedDoi) {
            dhLog("DORA-Helper: checkLicenses called with empty DOI.");
            return;
        }

        dhLog(`DORA-Helper: checkLicenses running for DOI: ${resolvedDoi}`);

        if (cachedCrossrefMapped && cachedCrossrefDoi === resolvedDoi) {
            dhLog(`DORA-Helper: Using cached Crossref license: ${cachedCrossrefMapped}`);
            applyLicenseChecks(cachedCrossrefMapped, cachedCrossrefLicenseUrl);
            return;
        }

        cachedCrossrefDoi = resolvedDoi;
        dhLog(`DORA-Helper: Fetching Crossref data from background for DOI: ${resolvedDoi}`);
        chrome.runtime.sendMessage({ action: "fetchData", doi: resolvedDoi }, (response) => {
            dhLog("DORA-Helper: Crossref background response:", response);
            if (response && response.success && response.data.crossrefLicense) {
                cachedCrossrefLicenseUrl = response.data.crossrefLicense;
                cachedCrossrefMapped = mapCrossrefLicenseToDora(cachedCrossrefLicenseUrl);
                dhLog(`DORA-Helper: Mapped Crossref License: ${cachedCrossrefMapped}`);
                applyLicenseChecks(cachedCrossrefMapped, cachedCrossrefLicenseUrl);
            } else {
                dhLog("DORA-Helper: No valid license found in Crossref response.");
            }
        });
    };

    const decodedPid = pid ? decodeURIComponent(pid).toLowerCase() : '';
    const isPubPid = decodedPid &&
        (decodedPid.startsWith('psi:') || decodedPid.startsWith('empa:') || decodedPid.startsWith('eawag:') || decodedPid.startsWith('wsl:')) &&
        !decodedPid.includes('publications') &&
        !decodedPid.includes('external');

    if (doi) {
        dhLog(`DORA-Helper: Using DOI from sessionStorage: ${doi}`);
        checkLicenses(doi);
        injectSupplementButtonsIntoUploadForm(doi);
    } else if (isPubPid) {
        // Fetch MODS to find DOI if not in sessionStorage
        const inst = window.location.pathname.split('/')[1] || 'psi';
        const modsUrl = `/${inst}/islandora/object/${pid}/datastream/MODS`;
        dhLog(`DORA-Helper: Fetching MODS XML from: ${modsUrl}`);
        fetch(modsUrl)
            .then(res => {
                dhLog(`DORA-Helper: MODS fetch status: ${res.status}`);
                return res.ok ? res.text() : null;
            })
            .then(xmlStr => {
                if (!xmlStr) {
                    dhLog("DORA-Helper: MODS fetch returned empty string.");
                    return;
                }
                const parser = new DOMParser();
                const xmlDoc = parser.parseFromString(xmlStr, "text/xml");
                const doiNodes = xmlDoc.querySelectorAll('identifier[type="doi"]');
                if (doiNodes.length > 0) {
                    doi = doiNodes[0].textContent.trim();
                    dhLog(`DORA-Helper: Extracted DOI from MODS: ${doi}`);
                    sessionStorage.setItem('dora_helper_current_doi_' + decodedPidForStorage, doi);
                    checkLicenses(doi);
                    injectSupplementButtonsIntoUploadForm(doi);
                } else {
                    dhLog("DORA-Helper: No DOI identifier found in MODS XML.");
                }
            })
            .catch(e => console.error("DORA-Helper: Failed to fetch MODS for DOI.", e));
    } else {
        dhLog("DORA-Helper: No DOI available and PID conditions not met for MODS fetch.");
    }

    function evaluateLicenseForVersionSelect(vs, mappedCrossref, fullUrl) {
        if (!vs) return;

        // Use regex to extract the base ID, since we now use *= which could match edit-files-0-document-version-xyz
        const match = vs.id.match(/^(.*?)-document-version/);
        if (!match) return;
        const baseId = match[1];

        const ls = document.getElementById(baseId + '-use-perm-manual') || document.getElementById(baseId + '-use-permission');
        const os = document.getElementById(baseId + '-use-permission');

        if (!ls) return;

        dhLog(`[DORA-Helper] Checking PDF ${baseId}. Version: ${vs.value}`);

        const targetWrapper = (os || ls).closest('.form-item');
        if (!targetWrapper || !targetWrapper.parentNode) return;

        let warningDiv = targetWrapper.parentNode.querySelector('.dora-license-warning[data-for="' + baseId + '"]');

        if (vs.value.toLowerCase() === 'published version') {
            const selectedVal = (os && os.value) ? os.value : ls.value;
            dhLog(`[DORA-Helper] Selected License: ${selectedVal}, Crossref: ${mappedCrossref}`);

            if (mappedCrossref && selectedVal !== mappedCrossref && !selectedVal.startsWith(mappedCrossref)) {
                // Verlage mit bekannt veralteter Lizenzversion in Crossref (z.B. RSC: 3.0 statt 4.0):
                // weicht nur die Versionsnummer ab, gibt es einen Hinweis statt eines Fehlers.
                const nurHinweis = istVeralteteCrossrefLizenzversion(cachedCrossrefDoi, mappedCrossref, selectedVal);
                const modus = nurHinweis ? 'hinweis' : 'fehler';
                const farbe = nurHinweis
                    ? { text: '#8a5a00', rand: '#f6d58b', grund: '#fffbeb', icon: '#d69e2e' }
                    : { text: '#9b1c1c', rand: '#f8b4b4', grund: '#fdf2f2', icon: '#e02424' };
                if (!warningDiv || warningDiv.dataset.mapped !== mappedCrossref || warningDiv.dataset.modus !== modus) {
                    if (!warningDiv) {
                        warningDiv = createEl('div', 'dora-license-warning');
                        warningDiv.dataset.for = baseId;
                        targetWrapper.parentNode.insertBefore(warningDiv, targetWrapper.nextSibling);
                    }
                    warningDiv.style.cssText = `color: ${farbe.text}; font-size: 0.95em; font-weight: 500; margin-top: 10px; padding: 12px 16px; background-color: ${farbe.grund}; border: 1px solid ${farbe.rand}; border-radius: 6px; display: flex; width: fit-content; max-width: 800px; align-items: center; gap: 10px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); line-height: 1.4;`;
                    warningDiv.dataset.mapped = mappedCrossref;
                    warningDiv.dataset.modus = modus;
                    // Lizenz-URL und -Name kommen von Crossref (Verlagsangaben),
                    // deshalb per DOM statt innerHTML.
                    warningDiv.textContent = '';
                    const svgNs = 'http://www.w3.org/2000/svg';
                    const svg = document.createElementNS(svgNs, 'svg');
                    [['width', '20'], ['height', '20'], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'],
                     ['stroke-width', '2'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['style', `flex-shrink: 0; color: ${farbe.icon};`]]
                        .forEach(([k, v]) => svg.setAttribute(k, v));
                    const pfad = document.createElementNS(svgNs, 'path');
                    pfad.setAttribute('d', 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z');
                    svg.appendChild(pfad);
                    [['12', '9', '12', '13'], ['12', '17', '12.01', '17']].forEach(([x1, y1, x2, y2]) => {
                        const linie = document.createElementNS(svgNs, 'line');
                        linie.setAttribute('x1', x1); linie.setAttribute('y1', y1);
                        linie.setAttribute('x2', x2); linie.setAttribute('y2', y2);
                        svg.appendChild(linie);
                    });
                    warningDiv.appendChild(svg);

                    const textDiv = createEl('div', '', nurHinweis
                        ? 'Crossref meldet '
                        : 'Crossref gibt für diese Publikation abweichend die folgende Lizenz an: ');
                    const lizenzLink = createEl('a', '', mappedCrossref);
                    // Nur http(s)-Links übernehmen, sonst bleibt es reiner Text
                    if (/^https?:\/\//i.test(fullUrl || '')) {
                        lizenzLink.href = fullUrl;
                        lizenzLink.target = '_blank';
                        lizenzLink.rel = 'noopener noreferrer';
                    }
                    lizenzLink.style.cssText = `color: ${farbe.text}; text-decoration: underline; font-weight: 700; margin-left: 4px;`;
                    textDiv.appendChild(lizenzLink);
                    if (nurHinweis) {
                        textDiv.appendChild(document.createTextNode(
                            '. Dieser Verlag liefert über Crossref oft noch die alte Lizenzversion aus. Bitte die Version im PDF prüfen.'));
                    }
                    warningDiv.appendChild(textDiv);
                }
                if (warningDiv.style.display !== 'flex') {
                    warningDiv.style.display = 'flex';
                }
                dhLog(`[DORA-Helper] Warning shown for ${baseId}`);
            } else if (warningDiv) {
                warningDiv.style.display = 'none';
                dhLog(`[DORA-Helper] Warning hidden (matched) for ${baseId}`);
            }
        } else if (warningDiv) {
            warningDiv.style.display = 'none';
            dhLog(`[DORA-Helper] Warning hidden (not published version) for ${baseId}`);
        }
    }

    function applyLicenseChecks(mappedCrossref, fullUrl) {
        const selects = document.querySelectorAll('select[id*="-document-version"]');
        selects.forEach(vs => {
            setTimeout(() => evaluateLicenseForVersionSelect(vs, mappedCrossref, fullUrl), 500);
        });
    }

    // Bind a global capture-phase listener ONE TIME to catch all changes
    if (!window.doraLicenseCheckerGlobalBound) {
        window.doraLicenseCheckerGlobalBound = true;
        document.body.addEventListener('change', (e) => {
            if (cachedCrossrefMapped) {
                clearTimeout(window.doraLicenseCheckerThrottle);
                window.doraLicenseCheckerThrottle = setTimeout(() => {
                    applyLicenseChecks(cachedCrossrefMapped, cachedCrossrefLicenseUrl);
                }, 150);
            }
        }, true); // TRUE = Capture Phase
    }
}

// DOI-Präfixe von Verlagen, deren Crossref-Lizenz-URL eine veraltete CC-Version trägt.
// RSC (10.1039) meldet z.B. "by/3.0", obwohl die Artikel unter CC BY 4.0 stehen.
const CROSSREF_LIZENZVERSION_VERALTET = ['10.1039/'];

// true, wenn der DOI zu einem solchen Verlag gehört und sich Crossref-Lizenz und
// gewählte DORA-Lizenz nur in der Versionsnummer unterscheiden (gleiche Lizenzart).
function istVeralteteCrossrefLizenzversion(doi, crossrefLizenz, doraLizenz) {
    const d = (doi || '').toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '');
    if (!CROSSREF_LIZENZVERSION_VERALTET.some(p => d.startsWith(p))) return false;
    const zerlege = (wert) => {
        const m = (wert || '').trim().match(/^(CC [A-Z-]+)(?:\s+(\d+(?:\.\d+)?))?/i);
        return m ? { art: m[1].toUpperCase(), version: m[2] || '' } : null;
    };
    const cr = zerlege(crossrefLizenz);
    const dora = zerlege(doraLizenz);
    return !!(cr && dora && cr.art === dora.art && cr.version !== dora.version);
}

function mapCrossrefLicenseToDora(url) {
    if (!url) return null;
    const lowerUrl = url.toLowerCase();

    if (lowerUrl.includes('creativecommons.org/licenses/by/4.0')) return 'CC BY 4.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by/3.0')) return 'CC BY 3.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by/2.5')) return 'CC BY 2.5';
    if (lowerUrl.includes('creativecommons.org/licenses/by/2.0')) return 'CC BY 2.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by/1.0')) return 'CC BY 1.0';

    if (lowerUrl.includes('creativecommons.org/licenses/by-sa/4.0')) return 'CC BY-SA 4.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by-sa/3.0')) return 'CC BY-SA 3.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by-sa/2.5')) return 'CC BY-SA 2.5';

    if (lowerUrl.includes('creativecommons.org/licenses/by-nc/4.0')) return 'CC BY-NC 4.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nc/3.0')) return 'CC BY-NC 3.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nc/2.5')) return 'CC BY-NC 2.5';

    if (lowerUrl.includes('creativecommons.org/licenses/by-nc-nd/4.0')) return 'CC BY-NC-ND 4.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nc-nd/3.0')) return 'CC BY-NC-ND 3.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nc-nd/2.5')) return 'CC BY-NC-ND 2.5';

    if (lowerUrl.includes('creativecommons.org/licenses/by-nc-sa/4.0')) return 'CC BY-NC-SA 4.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nc-sa/3.0')) return 'CC BY-NC-SA 3.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nc-sa/2.5')) return 'CC BY-NC-SA 2.5';

    if (lowerUrl.includes('creativecommons.org/licenses/by-nd/4.0')) return 'CC BY-ND 4.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nd/3.0')) return 'CC BY-ND 3.0';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nd/2.5')) return 'CC BY-ND 2.5';

    if (lowerUrl.includes('creativecommons.org/publicdomain/zero/1.0')) return 'CC0';

    // Generic fallback for older/other versions
    if (lowerUrl.includes('creativecommons.org/licenses/by/')) return 'CC BY';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nc/')) return 'CC BY-NC';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nc-nd/')) return 'CC BY-NC-ND';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nc-sa/')) return 'CC BY-NC-SA';
    if (lowerUrl.includes('creativecommons.org/licenses/by-nd/')) return 'CC BY-ND';
    if (lowerUrl.includes('creativecommons.org/licenses/by-sa/')) return 'CC BY-SA';

    return null;
}
function isEditPage() {
    // Check for specific form IDs or Classes typical for DORA/Islandora Edit Forms
    if (document.getElementById('islandora-ingest-form')) return true;
    if (document.querySelector('.node-form')) return true;
    if (document.getElementById('edit-identifiers-doi')) return true; // Strong indicator

    // Check URL patterns
    const loc = window.location.href;
    if (loc.includes('/ingest') || loc.includes('/edit') || loc.includes('/manage') || loc.includes('lib4ridora_pdf_management') || loc.includes('lib4ridora_pdf_upload')) return true;

    return false;
}

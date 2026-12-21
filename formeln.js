// --- FORMELN -------------------------------------------------------------------
// 1. Platzhalter: Beim Import aus Scopus fehlen Formeln oft; an ihrer Stelle
//    steht "(Formula presented)", "[Formula presented]" oder "(Equation
//    presented)". Das ist immer ein Fehler im Datensatz (haeufig am PSI, in
//    Titel und Abstract). validateForm meldet ihn und hinterlegt die Stelle
//    im Editor hellrot (wie die Artnamen).
// 2. Formelzeichen: Unter den Texteditoren (CKEditor, z.B. Titel und Abstract)
//    oeffnet "Σ Formelzeichen" eine Auswahl der haeufigsten Zeichen. Ein Klick
//    setzt das Zeichen an der Schreibmarke ein. Im Editor wird das Zeichen
//    selbst eingefuegt (der Editor speichert es als HTML-Entity, z.B. &alpha;),
//    im reinen Textfeld ("Switch to plain text editor") direkt der HTML-Code.
// -----------------------------------------------------------------------------

const FORMEL_PLATZHALTER = /[([]\s*(?:formula|equation|math(?:ematical)?\s+formula|chemical\s+formula)\s+(?:is\s+)?presented\s*\.?\s*[)\]]/gi;
const FORMEL_HIGHLIGHT = 'dora-formel';
const FORMEL_HIGHLIGHT_CSS = '::highlight(' + FORMEL_HIGHLIGHT + ') { background-color: #ffcdd2; color: #000; }';

function formelPlatzhalterIn(text) {
    FORMEL_PLATZHALTER.lastIndex = 0;
    return String(text || '').match(FORMEL_PLATZHALTER) || [];
}

// Text eines Feldes: beim CKEditor der Inhalt des Editors, sonst der Feldwert
function formelEditorBody(feld) {
    const cke = feld && feld.id ? document.getElementById('cke_' + feld.id) : null;
    const iframe = cke && cke.querySelector('iframe');
    try {
        if (iframe && iframe.contentDocument && iframe.contentDocument.body) return iframe.contentDocument.body;
    } catch (e) { /* fremder Rahmen */ }
    return null;
}

function formelFeldBeschriftung(feld) {
    let text = '';
    if (feld.id) {
        const label = document.querySelector('label[for="' + feld.id.replace(/"/g, '\\"') + '"]');
        if (label) text = label.innerText || label.textContent || '';
    }
    if (!text) {
        const huelle = feld.closest('.form-item');
        const label = huelle && huelle.querySelector('label');
        if (label) text = label.innerText || label.textContent || '';
    }
    // Manche Labels tragen DORAs Hinweistext davor ("The title should not
    // end with ..."); der Feldname steht in der letzten Zeile.
    const zeilen = text.replace(/📖|Aa → Sentence case|↶ Rückgängig|Σ Formelzeichen[^\n]*/g, '')
        .split('\n').map(z => z.replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    text = zeilen.length ? zeilen[zeilen.length - 1] : '';
    return text || feld.name || feld.id || 'Feld';
}

function formelFundstellenEinfaerben(body, aktiv) {
    try {
        const doc = body.ownerDocument;
        const win = doc && doc.defaultView;
        if (!win || !win.CSS || !win.CSS.highlights) return;
        if (!aktiv) { win.CSS.highlights.delete(FORMEL_HIGHLIGHT); return; }

        let st = doc.getElementById('dora-formel-style');
        if (!st) {
            st = doc.createElement('style');
            st.id = 'dora-formel-style';
            (doc.head || doc.documentElement).appendChild(st);
        }
        if (st.textContent !== FORMEL_HIGHLIGHT_CSS) st.textContent = FORMEL_HIGHLIGHT_CSS;

        const bereiche = [];
        const gang = doc.createTreeWalker(body, 4 /* NodeFilter.SHOW_TEXT */);
        let knoten;
        while ((knoten = gang.nextNode())) {
            FORMEL_PLATZHALTER.lastIndex = 0;
            let m;
            while ((m = FORMEL_PLATZHALTER.exec(knoten.data))) {
                const r = doc.createRange();
                r.setStart(knoten, m.index);
                r.setEnd(knoten, m.index + m[0].length);
                bereiche.push(r);
            }
        }
        if (!bereiche.length) { win.CSS.highlights.delete(FORMEL_HIGHLIGHT); return; }
        let h;
        try { h = new win.Highlight(...bereiche); } catch (e) { h = new Highlight(...bereiche); }
        win.CSS.highlights.set(FORMEL_HIGHLIGHT, h);
    } catch (e) {
        console.warn('DORA Helper: Formel-Platzhalter konnten nicht eingefärbt werden', e);
    }
}

// Teil von validateForm. Laeuft nach den anderen Regeln und markiert nur,
// entmarkiert nie (sonst wuerde ein anderer Befund am selben Feld geloescht).
function pruefeFormelPlatzhalter(errors, optionen) {
    const { markieren } = optionen;
    const felder = document.querySelectorAll('textarea, input[type="text"]');
    felder.forEach(feld => {
        if (feld.closest('[id^="dora-"], [class^="dora-"], [class*=" dora-"]')) return;
        const body = formelEditorBody(feld);
        const text = body ? (body.textContent || '') : (feld.value || '');
        const funde = formelPlatzhalterIn(text);
        if (body) formelFundstellenEinfaerben(body, funde.length > 0);
        if (!funde.length) return;

        const label = formelFeldBeschriftung(feld);
        const beispiel = funde[0].trim();
        const anzahl = funde.length > 1 ? ` (${funde.length}×)` : '';
        const meldung = `Platzhalter «${beispiel}»${anzahl}: Beim Import fehlte hier eine Formel. `
            + 'Bitte die Formel aus der Vorlage (PDF oder Verlagsseite) eintragen.';
        errors.push(`<b>${label}</b>: ${meldung}`
            + (body ? ' Zeichen gibt es unter «Σ Formelzeichen».' : ''));
        markieren(feld, true, meldung);
    });
}

// --- Formelzeichen-Leiste ---------------------------------------------------
// [Zeichen, HTML-Code, Name]. Named Entities, wo HTML4 sie kennt, sonst numerisch.
const FORMELZEICHEN_GRUPPEN = [
    { titel: 'Griechisch', zeichen: [
        ['α', '&alpha;', 'alpha'], ['β', '&beta;', 'beta'], ['γ', '&gamma;', 'gamma'], ['δ', '&delta;', 'delta'],
        ['ε', '&epsilon;', 'epsilon'], ['ζ', '&zeta;', 'zeta'], ['η', '&eta;', 'eta'], ['θ', '&theta;', 'theta'],
        ['ι', '&iota;', 'iota'], ['κ', '&kappa;', 'kappa'], ['λ', '&lambda;', 'lambda'], ['μ', '&mu;', 'my'],
        ['ν', '&nu;', 'ny'], ['ξ', '&xi;', 'xi'], ['π', '&pi;', 'pi'], ['ρ', '&rho;', 'rho'],
        ['σ', '&sigma;', 'sigma'], ['τ', '&tau;', 'tau'], ['υ', '&upsilon;', 'ypsilon'], ['φ', '&phi;', 'phi'],
        ['χ', '&chi;', 'chi'], ['ψ', '&psi;', 'psi'], ['ω', '&omega;', 'omega']
    ] },
    { titel: 'Griechisch gross', zeichen: [
        ['Γ', '&Gamma;', 'Gamma'], ['Δ', '&Delta;', 'Delta'], ['Θ', '&Theta;', 'Theta'], ['Λ', '&Lambda;', 'Lambda'],
        ['Ξ', '&Xi;', 'Xi'], ['Π', '&Pi;', 'Pi'], ['Σ', '&Sigma;', 'Sigma'], ['Φ', '&Phi;', 'Phi'],
        ['Ψ', '&Psi;', 'Psi'], ['Ω', '&Omega;', 'Omega']
    ] },
    { titel: 'Mathematik', zeichen: [
        ['√', '&radic;', 'Wurzel'], ['∛', '&#8731;', 'Kubikwurzel'], ['±', '&plusmn;', 'plus-minus'], ['∓', '&#8723;', 'minus-plus'],
        ['×', '&times;', 'mal'], ['·', '&middot;', 'Malpunkt'], ['÷', '&divide;', 'geteilt'], ['−', '&minus;', 'Minuszeichen'],
        ['≈', '&asymp;', 'ungefähr'], ['∼', '&sim;', 'Tilde (ca.)'], ['≠', '&ne;', 'ungleich'], ['≡', '&equiv;', 'identisch'],
        ['≤', '&le;', 'kleiner gleich'], ['≥', '&ge;', 'grösser gleich'], ['≪', '&#8810;', 'viel kleiner'], ['≫', '&#8811;', 'viel grösser'],
        ['∝', '&prop;', 'proportional'], ['∞', '&infin;', 'unendlich'], ['∂', '&part;', 'partielle Ableitung'], ['∇', '&nabla;', 'Nabla'],
        ['∫', '&int;', 'Integral'], ['∑', '&sum;', 'Summe'], ['∏', '&prod;', 'Produkt'], ['ℏ', '&#8463;', 'h quer'],
        ['°', '&deg;', 'Grad'], ['′', '&prime;', 'Minute/Strich'], ['″', '&Prime;', 'Sekunde/Doppelstrich'], ['‰', '&permil;', 'Promille'],
        ['Å', '&Aring;', 'Ångström'], ['⊥', '&perp;', 'senkrecht'], ['∥', '&#8741;', 'parallel'], ['∈', '&isin;', 'Element von'],
        ['∅', '&empty;', 'leere Menge'], ['∩', '&cap;', 'Schnitt'], ['∪', '&cup;', 'Vereinigung'], ['⟨', '&#10216;', 'spitze Klammer auf'],
        ['⟩', '&#10217;', 'spitze Klammer zu']
    ] },
    { titel: 'Überstrich (auf das Zeichen vor der Schreibmarke oder die markierten Zeichen)', zeichen: [
        ['x̄', '&#772; / &#773;', 'Überstrich, z.B. t → t̄', 'ueberstrich']
    ] },
    { titel: 'Pfeile', zeichen: [
        ['→', '&rarr;', 'Pfeil rechts'], ['←', '&larr;', 'Pfeil links'], ['↔', '&harr;', 'Doppelpfeil'], ['⇌', '&#8652;', 'Gleichgewicht'],
        ['⇒', '&rArr;', 'folgt'], ['⇔', '&hArr;', 'äquivalent'], ['↑', '&uarr;', 'Pfeil hoch'], ['↓', '&darr;', 'Pfeil runter']
    ] }
];

// Textareas mit Editor (Drupal text_format): Titel, Abstract und weitere
function formelzeichenFelder() {
    return Array.from(document.querySelectorAll('textarea[id$="-text-format-value"], textarea.ckeditor-mod'))
        .filter(t => !t.closest('[id^="dora-"]'));
}

function formelzeichenEinfuegen(feld, eintrag) {
    const [zeichen, code] = eintrag;
    const cke = document.getElementById('cke_' + feld.id);
    const body = cke && cke.offsetParent !== null ? formelEditorBody(feld) : null;

    if (body) {
        const doc = body.ownerDocument;
        const win = doc.defaultView;
        const auswahl = win.getSelection();
        // Noch keine Schreibmarke im Editor: ans Ende setzen
        if (!auswahl.rangeCount || !body.contains(auswahl.anchorNode)) {
            const r = doc.createRange();
            r.selectNodeContents(body);
            r.collapse(false);
            auswahl.removeAllRanges();
            auswahl.addRange(r);
        }
        try { win.focus(); body.focus(); } catch (e) { /* egal */ }
        let ok = false;
        try { ok = doc.execCommand('insertText', false, zeichen); } catch (e) { ok = false; }
        if (!ok) {
            const r = auswahl.getRangeAt(0);
            r.deleteContents();
            const t = doc.createTextNode(zeichen);
            r.insertNode(t);
            r.setStartAfter(t);
            r.collapse(true);
            auswahl.removeAllRanges();
            auswahl.addRange(r);
        }
        body.dispatchEvent(new Event('input', { bubbles: true }));
        return;
    }

    // Reines Textfeld: HTML-Code an der Schreibmarke
    const von = typeof feld.selectionStart === 'number' ? feld.selectionStart : feld.value.length;
    const bis = typeof feld.selectionEnd === 'number' ? feld.selectionEnd : von;
    feld.focus();
    feld.setRangeText(code, von, bis, 'end');
    feld.dispatchEvent(new Event('input', { bubbles: true }));
    feld.dispatchEvent(new Event('change', { bubbles: true }));
}

// Ueberstrich (t → t̄, z.B. tt̄): kombinierendes Zeichen hinter jeden Buchstaben
// der Auswahl, ohne Auswahl hinter das Zeichen vor der Schreibmarke. Ein
// Buchstabe bekommt den Makron U+0304, mehrere den Ueberstrich U+0305, der
// ueber die Zeichen hinweg durchlaeuft. Bleibt reiner Text, also auch ohne
// Formatierung im Editor erhalten.
const UEBERSTRICH_EINZELN = '\u0304';
const UEBERSTRICH_DURCHGEHEND = '\u0305';
const KOMBINIERENDES_ZEICHEN = /\p{M}/u;

const UEBERSTRICHE = /[\u0304\u0305]/gu;

// Laenge (UTF-16) des letzten Zeichens samt kombinierender Zeichen dahinter
function letztesZeichenLaenge(text) {
    const zeichen = Array.from(text);
    let laenge = 0;
    while (zeichen.length) {
        const z = zeichen.pop();
        laenge += z.length;
        if (!KOMBINIERENDES_ZEICHEN.test(z)) break;
    }
    return laenge;
}

// Zweiter Klick auf ein Zeichen mit Strich nimmt den Strich wieder weg
function ueberstrichSetzen(text) {
    if (UEBERSTRICHE.test(text)) {
        UEBERSTRICHE.lastIndex = 0;
        const ohne = text.replace(UEBERSTRICHE, '');
        return { text: ohne, code: ohne };
    }
    const zeichen = Array.from(text);
    const basis = zeichen.filter(z => !KOMBINIERENDES_ZEICHEN.test(z) && /\S/.test(z)).length;
    if (!basis) return null;
    const strich = basis === 1 ? UEBERSTRICH_EINZELN : UEBERSTRICH_DURCHGEHEND;
    return {
        text: zeichen.map(z => KOMBINIERENDES_ZEICHEN.test(z) || !/\S/.test(z) ? z : z + strich).join(''),
        code: zeichen.map(z => KOMBINIERENDES_ZEICHEN.test(z) || !/\S/.test(z) ? z : z + '&#' + strich.codePointAt(0) + ';').join('')
    };
}

function formelUeberstrich(feld) {
    const cke = document.getElementById('cke_' + feld.id);
    const body = cke && cke.offsetParent !== null ? formelEditorBody(feld) : null;

    if (body) {
        const doc = body.ownerDocument;
        const win = doc.defaultView;
        const auswahl = win.getSelection();
        if (!auswahl.rangeCount || !body.contains(auswahl.anchorNode)) return;
        const r = auswahl.getRangeAt(0);
        if (r.collapsed) {
            const n = r.startContainer;
            if (n.nodeType !== 3 || r.startOffset === 0) return;
            // ein ganzes Zeichen zurueck, samt eines vorhandenen Strichs
            r.setStart(n, r.startOffset - letztesZeichenLaenge(n.data.slice(0, r.startOffset)));
        }
        const neu = ueberstrichSetzen(r.toString());
        if (!neu) return;
        auswahl.removeAllRanges();
        auswahl.addRange(r);
        try { win.focus(); body.focus(); } catch (e) { /* egal */ }
        let ok = false;
        try { ok = doc.execCommand('insertText', false, neu.text); } catch (e) { ok = false; }
        if (!ok) {
            r.deleteContents();
            const t = doc.createTextNode(neu.text);
            r.insertNode(t);
            r.setStartAfter(t);
            r.collapse(true);
            auswahl.removeAllRanges();
            auswahl.addRange(r);
        }
        body.dispatchEvent(new Event('input', { bubbles: true }));
        return;
    }

    // Reines Textfeld: HTML-Code des kombinierenden Zeichens anhaengen
    let von = typeof feld.selectionStart === 'number' ? feld.selectionStart : feld.value.length;
    const bis = typeof feld.selectionEnd === 'number' ? feld.selectionEnd : von;
    if (von === bis) {
        if (von === 0) return;
        // Im Textfeld kann der Strich schon als Code dastehen: t&#772;
        const vorher = feld.value.slice(0, von);
        const alsCode = vorher.match(/(.)&#(?:772|773);$/u);
        von -= alsCode ? alsCode[0].length : letztesZeichenLaenge(vorher);
    }
    const neu = ueberstrichSetzen(feld.value.slice(von, bis).replace(/&#(772|773);/g, (m, n) => String.fromCodePoint(+n)));
    if (!neu) return;
    feld.focus();
    feld.setRangeText(neu.code, von, bis, 'end');
    feld.dispatchEvent(new Event('input', { bubbles: true }));
    feld.dispatchEvent(new Event('change', { bubbles: true }));
}

function formelzeichenLeiste(feld) {
    const leiste = document.createElement('div');
    leiste.className = 'dora-formelzeichen';
    leiste.dataset.feld = feld.id;
    leiste.style.cssText = 'margin:4px 0 6px; font-size:12px;';

    const knopf = document.createElement('button');
    knopf.type = 'button';
    knopf.className = 'dora-helper-button';
    knopf.textContent = 'Σ Formelzeichen ▾';
    knopf.title = 'Griechische Buchstaben, Wurzel und andere Formelzeichen einfügen';
    knopf.style.cssText = 'padding:1px 8px; font-size:12px; cursor:pointer;';

    const tafel = document.createElement('div');
    tafel.style.cssText = 'display:none; margin-top:4px; padding:6px 8px; max-width:780px; background:#f7fbff; '
        + 'border:1px solid #90cdf4; border-radius:4px;';

    FORMELZEICHEN_GRUPPEN.forEach(gruppe => {
        const zeile = document.createElement('div');
        zeile.style.cssText = 'display:flex; flex-wrap:wrap; gap:3px; align-items:center; margin:2px 0;';
        const titel = document.createElement('span');
        titel.textContent = gruppe.titel;
        titel.style.cssText = 'width:100%; font-size:11px; color:#4a5568; margin-top:2px;';
        zeile.appendChild(titel);
        gruppe.zeichen.forEach(eintrag => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = eintrag[0];
            b.title = `${eintrag[2]} – ${eintrag[1]}`;
            b.style.cssText = 'min-width:26px; height:26px; padding:0 4px; font-size:15px; line-height:1; cursor:pointer; '
                + 'background:#fff; border:1px solid #cbd5e0; border-radius:3px; font-family:"Times New Roman",serif;';
            // mousedown verhindern: sonst verliert der Editor die Schreibmarke
            b.addEventListener('mousedown', e => e.preventDefault());
            b.addEventListener('click', e => {
                e.preventDefault();
                const feld = document.getElementById(leiste.dataset.feld);
                if (eintrag[3] === 'ueberstrich') formelUeberstrich(feld);
                else formelzeichenEinfuegen(feld, eintrag);
            });
            zeile.appendChild(b);
        });
        tafel.appendChild(zeile);
    });
    const hinweis = document.createElement('div');
    hinweis.textContent = 'Klick setzt das Zeichen an der Schreibmarke ein. Überstrich: erst das Zeichen tippen (oder markieren), dann x̄ klicken. Hoch- und Tiefstellen: x² und x₂ in der Editorleiste.';
    hinweis.style.cssText = 'font-size:11px; color:#718096; margin-top:4px;';
    tafel.appendChild(hinweis);

    knopf.addEventListener('mousedown', e => e.preventDefault());
    knopf.addEventListener('click', e => {
        e.preventDefault();
        const offen = tafel.style.display !== 'none';
        tafel.style.display = offen ? 'none' : 'block';
        knopf.textContent = offen ? 'Σ Formelzeichen ▾' : 'Σ Formelzeichen ▴';
    });

    leiste.append(knopf, tafel);
    return leiste;
}

// Idempotent; wird bei jedem Durchlauf von scanAndInject aufgerufen. Die
// Leiste steht direkt unter dem Editor bzw. dem Textfeld und wandert mit,
// wenn der Editor erst spaeter erscheint oder abgeschaltet wird.
function injectFormelzeichen() {
    if (/journals(%3A|:)/i.test(window.location.pathname)) return;
    formelzeichenFelder().forEach(feld => {
        if (!feld.id) return;
        const cke = document.getElementById('cke_' + feld.id);
        const anker = cke && cke.offsetParent !== null ? cke : feld;
        let leiste = document.querySelector('.dora-formelzeichen[data-feld="' + feld.id + '"]');
        if (!leiste) leiste = formelzeichenLeiste(feld);
        if (anker.nextElementSibling !== leiste) anker.insertAdjacentElement('afterend', leiste);
    });
}

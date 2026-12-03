// options_konfig.js
//
// Einstellungsdatei: API-Keys und PSI-Affiliationsdaten in einer Datei, damit
// nicht jeder Rechner alles von Hand eintragen muss. Ein eingerichteter
// Browser exportiert, die anderen importieren.
//
// Die Datei enthält Schlüssel und Personendaten (PSI). Sie gehört auf ein
// internes Laufwerk, nie ins Repository, in die XPI oder ins GitHub-Release
// (.gitignore: dora-helper-einstellungen*.json). Optional wird sie mit einer
// Passphrase versiegelt (PBKDF2-SHA-256 -> AES-GCM-256, WebCrypto).
//
// Persönliche Einstellungen (QC-Initialen, PDF-Anzeige, Keyword-Ausnahmen)
// gehören nicht in die Datei.

const KONFIG_FORMAT = 'dora-helper-einstellungen';
const KONFIG_VERSION = 1;
const KONFIG_PBKDF2_RUNDEN = 600000;

// Schlüssel in chrome.storage.local, die die Datei tragen darf.
const KONFIG_KEYS = {
    scopusApiKey: 'Scopus API Key',
    elsevierInsttoken: 'Elsevier Insttoken',
    anthropicApiKey: 'Anthropic API Key',
    haikuModel: 'Haiku-Modell',
    opfApiKey: 'Open Policy Finder API Key'
};

// --- Base64 und Verschlüsselung ---------------------------------------------

function konfigB64(bytes) {
    let s = '';
    const b = new Uint8Array(bytes);
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
}

function konfigAusB64(text) {
    const s = atob(text);
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
}

async function konfigSchluessel(passphrase, salz, runden) {
    const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
        { name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: runden },
        basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function konfigVersiegeln(inhalt, passphrase) {
    const salz = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const schluessel = await konfigSchluessel(passphrase, salz, KONFIG_PBKDF2_RUNDEN);
    const daten = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, schluessel, new TextEncoder().encode(JSON.stringify(inhalt)));
    return {
        format: KONFIG_FORMAT, version: KONFIG_VERSION, erstellt: new Date().toISOString(),
        versiegelt: { kdf: 'PBKDF2-SHA-256', runden: KONFIG_PBKDF2_RUNDEN, salz: konfigB64(salz), iv: konfigB64(iv), daten: konfigB64(daten) }
    };
}

async function konfigOeffnen(datei, passphrase) {
    const v = datei.versiegelt;
    const schluessel = await konfigSchluessel(passphrase, konfigAusB64(v.salz), v.runden || KONFIG_PBKDF2_RUNDEN);
    try {
        const klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: konfigAusB64(v.iv) }, schluessel, konfigAusB64(v.daten));
        return JSON.parse(new TextDecoder().decode(klar));
    } catch (e) {
        throw new Error('Passphrase falsch oder Datei beschädigt.');
    }
}

// --- PSI-Daten lesen (Export) ----------------------------------------------

async function konfigPsiLesen() {
    const { psiData_meta: meta } = await chrome.storage.local.get('psiData_meta');
    if (!meta || !meta.totalChunks) return null;
    const keys = Array.from({ length: meta.totalChunks }, (_, i) => `psiData_chunk_${i}`);
    const teile = await chrome.storage.local.get(keys);
    return { dateiname: meta.fileName || 'psi_data.js', stand: meta.timestamp || '', inhalt: keys.map(k => teile[k] || '').join('') };
}

// --- Export -----------------------------------------------------------------

async function konfigExportieren() {
    const status = document.getElementById('konfigExportStatus');
    const mitKeys = document.getElementById('konfigExportKeys').checked;
    const mitPsi = document.getElementById('konfigExportPsi').checked;
    const pass = document.getElementById('konfigExportPass').value;
    const pass2 = document.getElementById('konfigExportPass2').value;
    const melden = (text, farbe) => { status.textContent = text; status.style.color = farbe; };

    if (!mitKeys && !mitPsi) return melden('Nichts ausgewählt.', '#c53030');
    if (pass !== pass2) return melden('Die Passphrasen stimmen nicht überein.', '#c53030');
    if (pass && pass.length < 10) return melden('Passphrase bitte mindestens 10 Zeichen.', '#c53030');

    melden('Erstelle Datei …', '#0073e6');
    const inhalt = { format: KONFIG_FORMAT, version: KONFIG_VERSION, erstellt: new Date().toISOString() };
    const teile = [];
    if (mitKeys) {
        const gespeichert = await chrome.storage.local.get(Object.keys(KONFIG_KEYS));
        inhalt.einstellungen = {};
        for (const k of Object.keys(KONFIG_KEYS)) {
            if (gespeichert[k]) { inhalt.einstellungen[k] = gespeichert[k]; teile.push(KONFIG_KEYS[k]); }
        }
    }
    if (mitPsi) {
        const psi = await konfigPsiLesen();
        if (psi) { inhalt.psiDaten = psi; teile.push('PSI-Daten'); }
    }
    if (!teile.length) return melden('In diesem Browser ist nichts davon eingetragen.', '#c53030');

    const datei = pass ? await konfigVersiegeln(inhalt, pass) : inhalt;
    const blob = new Blob([JSON.stringify(datei, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const name = `dora-helper-einstellungen${pass ? '-versiegelt' : ''}.json`;
    try {
        // Speichern-Dialog über die vorhandene downloads-Berechtigung
        await chrome.downloads.download({ url, filename: name, saveAs: true });
    } catch (e) {
        if (/cancel/i.test(e && e.message || '')) { URL.revokeObjectURL(url); return melden('Abgebrochen.', '#4a5568'); }
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    document.getElementById('konfigExportPass').value = '';
    document.getElementById('konfigExportPass2').value = '';
    melden(`Exportiert${pass ? ' (versiegelt)' : ' (unverschlüsselt!)'}: ${teile.join(', ')}.`, pass ? 'green' : '#b7791f');
}

// --- Import -----------------------------------------------------------------

let konfigGelesen = null; // geparste Datei, bis importiert wird

function konfigDateiGewaehlt() {
    const eingabe = document.getElementById('konfigDatei');
    const status = document.getElementById('konfigImportStatus');
    const passZeile = document.getElementById('konfigImportPassZeile');
    konfigGelesen = null;
    status.textContent = '';
    passZeile.style.display = 'none';
    if (!eingabe.files.length) return;
    const leser = new FileReader();
    leser.onload = () => {
        try {
            const daten = JSON.parse(leser.result);
            if (daten.format !== KONFIG_FORMAT) throw new Error('Keine Einstellungsdatei des DORA-Helpers.');
            if (daten.version > KONFIG_VERSION) throw new Error('Die Datei ist neuer als dieser DORA-Helper. Bitte zuerst aktualisieren.');
            konfigGelesen = daten;
            passZeile.style.display = daten.versiegelt ? 'block' : 'none';
            status.style.color = '#4a5568';
            status.textContent = daten.versiegelt ? 'Versiegelte Datei: bitte Passphrase eingeben.' : 'Datei gelesen.';
        } catch (e) {
            status.style.color = '#c53030';
            status.textContent = e instanceof SyntaxError ? 'Datei ist kein gültiges JSON.' : e.message;
        }
    };
    leser.readAsText(eingabe.files[0]);
}

async function konfigImportieren() {
    const status = document.getElementById('konfigImportStatus');
    const melden = (text, farbe) => { status.textContent = text; status.style.color = farbe; };
    if (!konfigGelesen) return melden('Bitte zuerst eine Einstellungsdatei wählen.', '#c53030');

    try {
        let inhalt = konfigGelesen;
        if (inhalt.versiegelt) {
            const pass = document.getElementById('konfigImportPass').value;
            if (!pass) return melden('Bitte die Passphrase eingeben.', '#c53030');
            melden('Entsiegle …', '#0073e6');
            inhalt = await konfigOeffnen(inhalt, pass);
        }
        const uebernommen = [];
        const einstellungen = {};
        for (const [k, name] of Object.entries(KONFIG_KEYS)) {
            const wert = inhalt.einstellungen && inhalt.einstellungen[k];
            if (typeof wert === 'string' && wert.trim()) { einstellungen[k] = wert.trim(); uebernommen.push(name); }
        }
        if (Object.keys(einstellungen).length) await chrome.storage.local.set(einstellungen);
        if (inhalt.psiDaten && typeof inhalt.psiDaten.inhalt === 'string' && inhalt.psiDaten.inhalt.length) {
            melden('Speichere PSI-Daten …', '#0073e6');
            await psiDatenSpeichern(inhalt.psiDaten.inhalt, inhalt.psiDaten.dateiname || 'psi_data.js');
            uebernommen.push(`PSI-Daten (${inhalt.psiDaten.dateiname || 'psi_data.js'}${inhalt.psiDaten.stand ? ', Stand ' + inhalt.psiDaten.stand : ''})`);
        }
        document.getElementById('konfigImportPass').value = '';
        if (!uebernommen.length) return melden('Die Datei enthält keine Einstellungen.', '#b7791f');
        restoreOptions();
        melden('Importiert: ' + uebernommen.join(', ') + '.', 'green');
    } catch (e) {
        melden(e.message || String(e), '#c53030');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const an = (id, ereignis, fn) => { const e = document.getElementById(id); if (e) e.addEventListener(ereignis, fn); };
    an('konfigDatei', 'change', konfigDateiGewaehlt);
    an('konfigImport', 'click', konfigImportieren);
    an('konfigExport', 'click', konfigExportieren);
});

if (typeof module !== 'undefined') {
    module.exports = { konfigVersiegeln, konfigOeffnen, KONFIG_FORMAT };
}

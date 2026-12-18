// content_start.js - Dora Lib4ri Helper: Start des Inhaltsskripts (muss als letzte Datei geladen werden)
// Teil des Inhaltsskripts; Reihenfolge siehe manifest.json (content.js zuerst).

// --- START ------------------------------------------------------------------
// Erst starten, wenn alle Teile des Inhaltsskripts geladen sind (dieser Block
// steht deshalb ganz am Schluss): weiter oben stehen Konstanten (BULK_FELDER,
// kiDoiDaten ...), die der Start schon braucht. Ein frueherer Aufruf liefe in
// deren "noch nicht initialisiert"-Fehler und braeche das ganze Skript ab.
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver);
} else {
    setTimeout(startObserver, 0);
}

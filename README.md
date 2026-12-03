# KOVOSFX — CEP prototype for Premiere Pro

KOVOSFX is a local-only CEP panel prototype for browsing sound effects in a folder, searching, filtering by subfolder category, previewing audio, favoriting sounds, and attempting to insert a sound at the current playhead.

## Files
- `manifest.xml` — CEP extension manifest
- `index.html` — panel UI
- `css/styles.css` — dark UI with lime accent
- `js/main.js` — folder scan, search, favorites, preview, and host bridge calls
- `jsx/host.jsx` — Premiere ExtendScript functions for folder selection and timeline insertion

## Install for testing
1. Close Premiere Pro.
2. Copy the whole `KOVOSFX` folder to the CEP extensions directory for the current user:
   `%APPDATA%\Adobe\CEP\extensions\KOVOSFX`
3. Enable unsigned CEP extensions for the CEP runtime version supported by your Premiere installation. This normally involves a `PlayerDebugMode` string value set to `1` under the matching `CSXS.<version>` key in `HKEY_CURRENT_USER\Software\Adobe`. Use only a runtime version your Premiere installation actually includes.
4. Start Premiere and open **Window > Extensions (Legacy) > KOVOSFX** (the exact menu wording depends on Premiere version).

## Important notes
- CEP is a legacy platform. Adobe's current direction for Premiere extensibility is UXP; CEP remains supported in some releases but is being phased out. Check the support status for your exact Premiere version before relying on this extension.
- The folder scan and search are local; this prototype does not upload sound files.
- Folder selection and timeline insertion depend on Premiere's ExtendScript bridge. Timeline insertion uses the current playhead and targets audio track A1. If A1 does not exist or the active sequence is missing, the panel reports an error.
- CEP/Chromium versions differ. Local audio preview via `file://` and Node access need testing in the target installation.
- The panel source has not yet been validated inside the user's Premiere installation. Treat insertion as a prototype until tested.
- Use an authorized Premiere installation for testing; this project does not bypass licensing or host restrictions.

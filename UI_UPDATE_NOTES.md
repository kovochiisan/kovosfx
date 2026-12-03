# KOVOSFX — UI & workflow refinement

Overlay patch for the latest folder-picker update, not a standalone extension. Close Premiere and back up your existing extension. Extract at the KOVOSFX root, replacing matching files. No package.json, lockfile, manifest, host script, bridge, existing test, or compiled bundle is replaced. Your current dependency fixes remain in place.

## Changes

- Folder picker: scrollable clickable breadcrumbs, live folder-name filtering, six recent library shortcuts, direct audio/subfolder counts, improved scrollbars and compact layout. The optional Windows dialog was removed to eliminate that focus problem from the panel.
- Library: 96-card pagination with top and bottom navigation, token-based search, category totals, one-column layout up to 400px and three columns from 850px.
- Auditioning: saved preview volume (80% initial value) and hover preference, footer stop control, seek within the currently playing waveform, and a dedicated + insertion button. The existing double-click insertion and host safety checks are retained.
- README documents the new features. New tests cover helper logic.

## Build and test

From PowerShell:

```powershell
cd "$env:APPDATA\Adobe\CEP\extensions\KOVOSFX"
npm --prefix frontend run build
node tests/smoke.cjs
node tests/ui-helpers.cjs
```

Restart Premiere only after a successful build. Test Change at both wide and narrow panel sizes, breadcrumbs, folder search, recent library paths, Cancel and Use folder, paging, volume, hover toggle and seeking. Test + and double-click on a duplicate sequence. The folder count refers only to direct children; the selected library is still indexed recursively. Existing favorite and folder preferences are preserved. No new npm packages required.

## Validation and limitations

JSX transpilation, CSS stylesheet parsing, the existing smoke tests (including real FFmpeg and mocked host behavior), and new helper tests passed in the review environment. The Vite production build and visual/runtime testing inside Premiere Pro are not verified here. This is pagination, not full virtualization; disk cache limits and further host compatibility checks remain future work. The native Windows picker is no longer exposed in the React UI. The updated README replaces the earlier one; preserve any custom local documentation before applying.

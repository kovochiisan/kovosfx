# KOVOSFX source update

This is an overlay patch for the uploaded KOVOSFX project, not a standalone extension or a rebuilt production bundle. Close Premiere and back up the extension folder before applying. Extract the ZIP directly over your existing KOVOSFX root (the same folder containing CSXS, frontend and host). Replace matching files. It does not contain node_modules or client/dist; the existing production build must be regenerated.

## Build on Windows

Use Node.js 22.13+ or newer supported by the existing dependency lockfile. In PowerShell:

```powershell
cd "$env:APPDATA\Adobe\CEP\extensions\KOVOSFX\frontend"
npm ci
npm run build
```

If npm ci fails, do not launch the partially updated extension until you resolve the failure or restore your backup. After a successful build, run `node ..\tests\smoke.cjs` and restart Premiere. Select Settings, verify FFmpeg, and test on a duplicate or disposable sequence. Check playback, filenames with spaces and punctuation, favorites, library changes, and timeline insertion with existing clips, locked tracks and transitions. Verify the actual start/end and that no existing clip changed. The host still uses the original numeric-seconds overwriteClip convention; documentation is inconsistent and actual behavior is unverified. If placement is not verified, inspect the timeline before retrying.

## Changes

- React: asynchronous scans with cancellation, watcher debounce and 30-second fallback; no concurrent automatic scans; hashed waveform cache keys, three FFmpeg workers, lazy waveform loading, single playback animation loop, bounded audio-object cache, encoded local file URLs, saved FFmpeg path and Test/Save UI, faster favorite lookups, no global spacebar capture, duplicate placement request guard.
- Host: preserve imported items' original bins, audio extension check, audio-specific in/out points, skip muted tracks and locked tracks if API exposes lock state, check transitions and invalid timing, recheck playhead/sequence, verify placement.
- Build: target Chrome 88, declare minimum CEP 11, remove unused WaveSurfer dependency, load CSInterface only once, remove mixed-content flag and tighten script CSP. Preserve original dark/red CSS design.
- Updated README and smoke tests included. Legacy panel files and Adobe bridge unchanged.

## Validation performed

JSX transpile syntax checks with TypeScript (not a Vite build), host JavaScript syntax check, XML parse, Node smoke tests, real FFmpeg generation and cache test, simulated Premiere host checks. All passed. npm dependencies could not be installed in the review environment, so Vite build, ESLint, rendering, actual CEP compatibility and real timeline edits are unverified. Disk cache limits, full list virtualization and channel-layout compatibility are still pending.

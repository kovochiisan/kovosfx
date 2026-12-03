# KOVOSFX — Large Library & Distribution Update

Apply this patch on top of the previous UI refinement update. It replaces the pagination system with continuous virtualized rows and adds idle cache eviction, duration labels, and a Windows ZIP installer builder. It preserves the existing host insertion script, manifest, dependencies and package lock. The existing folder picker and playback controls remain.

## Local verification

- TypeScript JSX transpilation and PostCSS parsing passed.
- Both Node test suites passed, including real FFmpeg waveform generation/duration, cancellation and cache eviction, and geometry tests on 1,778 sounds at all three column widths.
- Host timeline checks remain mocked.
- Production Vite build, browser/CEP rendering and Windows installer execution were not tested here. Dependencies are not bundled in this patch. Run the build on your PC using your audited dependencies.

## Apply and test (Windows PowerShell)

Close Premiere. Back up your project; extract this ZIP into the existing KOVOSFX root, replacing changed files. From that root:

```powershell
npm --prefix frontend run build
node tests/smoke.cjs
node tests/ui-helpers.cjs
```

Restart Premiere and test scrolling to the bottom of a large library, narrow/wide panel resizing, category changes, search, favorites, audio duration, playback and seeking, folder picker, cache clear while idle, and timeline insertion on a disposable sequence. Clearing the cache leaves loaded waveform images in memory until their cards remount. If FFmpeg does not report a duration, playback metadata is used when available. The display duration is informational, not the host's placement calculation.

## Package the installer

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\installer\Build-Installer.ps1
```

The script builds and tests, then packages the runtime and installer into KOVOSFX_Windows_Installer.zip on your Desktop. Inspect and test setup on Windows before sharing. It is not signed; no registry changes are made automatically. Existing runtime folders are backed up, and source files and .git are preserved. End users need supported Premiere CEP and separate FFmpeg for waveforms.

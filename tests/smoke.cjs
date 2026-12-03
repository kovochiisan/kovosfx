// Run with Node from the extension root: node tests/smoke.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const cp = require('node:child_process');
const root = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kovosfx-test-'));
const app = fs.readFileSync(path.join(root, 'frontend/src/App.jsx'), 'utf8');
const prefix = app.slice(app.indexOf('const fs ='), app.indexOf('function SoundWaveform'));
let active = 0, peak = 0, calls = 0;
const bridge = { window: { require(name) {
  if (name === 'os') return { tmpdir: () => tmp };
  if (name === 'child_process') return { execFile(cmd, args, opts, cb) {
    calls++; active++; peak = Math.max(peak, active);
    return cp.execFile(cmd, args, opts, (err, out, stderr) => { active--; cb(err, out, stderr); });
  }};
  return require(name);
}}, Buffer, console };
vm.createContext(bridge);
vm.runInContext(prefix + '\nObject.assign(this,{scanAudioFolder,getOrCreateWaveformJob,readWaveformCache,toFileUrl,librarySignature,maintainWaveformCache,cachedWaveformDisplay});', bridge);
const host = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(root,'host/host.jsx'),'utf8'), host);
function collection(items) { items.numItems = items.length; return items; }
function track(clips = [], options = {}) { return { mediaType: 'Audio', clips: collection(clips), transitions: collection([]), ...options }; }
function clip(a,b) { return {start:{seconds:a},end:{seconds:b}}; }
function wav(file, amplitude = 1000) {
  const sampleCount = 8000, b = Buffer.alloc(44 + sampleCount * 2);
  b.write('RIFF',0); b.writeUInt32LE(b.length-8,4); b.write('WAVEfmt ',8); b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22); b.writeUInt32LE(8000,24); b.writeUInt32LE(16000,28); b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write('data',36); b.writeUInt32LE(sampleCount*2,40);
  for(let i=0;i<sampleCount;i++) b.writeInt16LE(Math.round(Math.sin(i/5)*amplitude),44+i*2);
  fs.writeFileSync(file,b);
}
(async()=>{
  try {
    const lib = path.join(tmp,'library'); fs.mkdirSync(path.join(lib,'__proto__'),{recursive:true});
    for(let i=0;i<6;i++) wav(path.join(lib,'__proto__',`sound #${i}%.wav`));
    fs.writeFileSync(path.join(lib,'ignore.txt'),'ignore');
    const items = await bridge.scanAudioFolder(lib);
    assert.equal(items.length,6); assert.equal(items[0].category,'__proto__');
    assert.match(bridge.toFileUrl(items[0].path), /%23.*%25/);
    await assert.rejects(bridge.scanAudioFolder(path.join(tmp,'missing')));
    assert.equal((await bridge.scanAudioFolder(lib,()=>false)).length,0);
    console.log('PASS: async recursive scan, filtering, missing folder, cancellation, URL encoding');
    if(cp.spawnSync('ffmpeg',['-version']).status === 0) {
      const jobs = items.map(s=>bridge.getOrCreateWaveformJob(s.path,'ffmpeg',s.modified,s.size));
      const duplicate=bridge.getOrCreateWaveformJob(items[0].path,'ffmpeg',items[0].modified,items[0].size);
      assert.equal(duplicate,jobs[0]);
      const outputs=await Promise.all(jobs); assert.equal(calls,6); assert.ok(peak<=3); outputs.forEach(f=>assert.ok(fs.statSync(f).size>0));
      const display=bridge.cachedWaveformDisplay(items[0].path,outputs[0]);
      assert.match(display.url,/^data:image\/png;base64,/); assert.ok(Math.abs(display.duration-1)<0.05);
      const first=items[0]; await bridge.getOrCreateWaveformJob(first.path,'ffmpeg',first.modified,first.size); assert.equal(calls,6);
      wav(first.path,2000); fs.utimesSync(first.path,new Date(),new Date(Date.now()+2000));
      assert.equal(bridge.readWaveformCache(first.path),null);
      const cacheDir=path.dirname(outputs[0]);
      fs.writeFileSync(path.join(cacheDir,'keep.txt'),'not owned');
      const key='a'.repeat(64);fs.writeFileSync(path.join(cacheDir,key+'.png'),'incomplete');
      const cleaned=await bridge.maintainWaveformCache({maxEntries:2,maxBytes:1000000});
      assert.ok(cleaned.entries<=2);assert.ok(cleaned.bytes<=1000000);assert.ok(!fs.existsSync(path.join(cacheDir,key+'.png')));
      const cleared=await bridge.maintainWaveformCache({clear:true});assert.equal(cleared.entries,0);assert.ok(fs.existsSync(path.join(cacheDir,'keep.txt')));assert.ok(fs.existsSync(first.path));
      const queued=items.slice(1).map((sound,i)=>bridge.getOrCreateWaveformJob(sound.path,'ffmpeg',sound.modified,sound.size,()=>i<3));
      const done=await Promise.allSettled(queued);assert.equal(done.filter(x=>x.status==='fulfilled').length,3);assert.equal(done.filter(x=>x.status==='rejected').length,2);
      assert.equal(calls,9);assert.ok(peak<=3);
      const trimmed=await bridge.maintainWaveformCache({maxEntries:100,maxBytes:1});assert.equal(trimmed.entries,0);assert.equal(trimmed.bytes,0);
      console.log('PASS: real FFmpeg waveform and duration, bounded workers, deduplication, cache hits/invalidation, cancellation, cache count/byte limits and safe clearing');
    } else console.log('SKIP: FFmpeg not on PATH');
    assert.equal(host.kovosfxTrackIsOccupied(track([clip(0,1)]),1,2),false);
    assert.equal(host.kovosfxTrackIsOccupied(track([clip(0,1.1)]),1,2),true);
    assert.equal(host.kovosfxTrackIsOccupied(track([clip(NaN,2)]),1,2),true);
    assert.equal(host.kovosfxTrackIsOccupied(track([], {isLocked:()=>true}),1,2),true);
    assert.equal(host.kovosfxTrackIsOccupied(track([], {isMuted:()=>true}),1,2),true);
    assert.equal(host.kovosfxTrackIsOccupied(track([], {transitions:collection([clip(1,2)])}),1,2),true);
    const tracks=[track([clip(0,2)]),track()];tracks.numTracks=2;
    assert.equal(host.kovosfxFindFreeTrack({audioTracks:tracks},1,1),1);
    assert.equal(host.kovosfxVerifyPlacement(track([{...clip(1,2),projectItem:{getMediaPath:()=> 'D:/SFX/a.wav'}}]),'D:\\SFX\\a.wav',1,0.001),true);
    assert.equal(host.kovosfxVerifyPlacement(track(),'D:/SFX/a.wav',1,0.001),false);
    console.log('PASS: mocked host overlap, boundary, invalid timing, locked/muted track, transition, placement checks');
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
})().catch(e=>{console.error(e);process.exitCode=1;});

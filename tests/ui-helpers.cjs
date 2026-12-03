// Pure helper tests; no Premiere/React runtime required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'frontend/src/App.jsx'), 'utf8');
const settings = new Map();
const ctx = vm.createContext({ window: { require, localStorage: { getItem: (key) => settings.get(key) ?? null, setItem: (key, value) => settings.set(key, value) } }, Buffer, console });
vm.runInContext(app.slice(app.indexOf('const fs ='), app.indexOf('function SoundWaveform')) + '\nObject.assign(this,{previewVolume,matchesSearch,folderBreadcrumbs,buildVirtualRows,visibleVirtualRows,virtualColumns,parseAudioDuration,formatDuration,readRecentFolders,rememberFolder});', ctx);
const plain = (value) => JSON.parse(JSON.stringify(value));
assert.equal(ctx.previewVolume('0'), 0);
assert.equal(ctx.previewVolume('2'), 1);
assert.equal(ctx.previewVolume('-0.2'), 0);
assert.equal(ctx.previewVolume('oops'), 0.8);
assert.equal(ctx.matchesSearch({name:'Cinematic_Whoosh-01',filename:'Cinematic_Whoosh-01.wav',category:'Transitions'}, 'WHOOSH cinematic'), true);
assert.equal(ctx.matchesSearch({name:'Cinematic_Whoosh-01',filename:'Cinematic_Whoosh-01.wav',category:'Transitions'}, 'cinematic bass'), false);
assert.deepEqual(plain(ctx.folderBreadcrumbs('F:\\Adobe\\Sfx\\Kovo SFX',path.win32)), [{name:'F:\\',path:'F:\\'},{name:'Adobe',path:'F:\\Adobe'},{name:'Sfx',path:'F:\\Adobe\\Sfx'},{name:'Kovo SFX',path:'F:\\Adobe\\Sfx\\Kovo SFX'}]);
assert.deepEqual(plain(ctx.folderBreadcrumbs('\\\\server\\share\\audio',path.win32)), [{name:'\\\\server\\share\\',path:'\\\\server\\share\\'},{name:'audio',path:'\\\\server\\share\\audio'}]);
assert.deepEqual(plain(ctx.folderBreadcrumbs('/home/audio',path.posix)), [{name:'/',path:'/'},{name:'home',path:'/home'},{name:'audio',path:'/home/audio'}]);
assert.deepEqual(plain(ctx.folderBreadcrumbs('',path.win32)), []);
for(let n=0;n<9;n++) ctx.rememberFolder('folder'+n);
ctx.rememberFolder('folder5');
assert.deepEqual(plain(ctx.readRecentFolders()), ['folder5','folder8','folder7','folder6','folder4','folder3']);
settings.set('kovosfx-recent-folders','invalid'); assert.deepEqual(plain(ctx.readRecentFolders()),[]);
const sounds = Array.from({length:1778},(_,i)=>({path:String(i), category:i<150?'__proto__':'Whooshes'}));
for (const columns of [1,2,3]) {
  const {rows,height} = ctx.buildVirtualRows(sounds,columns);
  assert.equal(rows.filter(row=>row.items).flatMap(row=>row.items).length,1778);
  assert.equal(rows[0].category,'__proto__'); assert.equal(rows[0].total,150);
  assert.equal(rows[rows.length-1].top+rows[rows.length-1].height,height);
  rows.forEach((r,i)=>{if(i)assert.equal(r.top,rows[i-1].top+rows[i-1].height);});
  for (const top of [0, height/2, height-400]) {
    const r=ctx.visibleVirtualRows(rows,top,400);
    const visible=rows.slice(r.start,r.end);
    assert.ok(visible.length<28);
    rows.filter(row=>row.top<top+400 && row.top+row.height>top).forEach(row=>assert.ok(visible.includes(row)));
  }
}
assert.deepEqual(plain(ctx.visibleVirtualRows([],0,400)),{start:0,end:0});
assert.equal(ctx.virtualColumns(400),1);assert.equal(ctx.virtualColumns(401),2);assert.equal(ctx.virtualColumns(850),3);
assert.equal(ctx.parseAudioDuration('Duration: 01:02:03.45, start: 0'),3723.45);
assert.equal(ctx.parseAudioDuration('Duration: N/A'),null);
assert.equal(ctx.formatDuration(null),'');assert.equal(ctx.formatDuration(1.23),'1.2s');assert.equal(ctx.formatDuration(72.8),'1:12');
console.log('PASS: search tokens, volume limits, breadcrumbs, recent folders, 1,778-sound virtual geometry, breakpoints and duration formatting');

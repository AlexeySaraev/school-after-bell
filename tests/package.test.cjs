const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('offline browser package has no external assets, imports or data requests',()=>{
 const html=read('dist/index.html');
 assert.match(html,/connect-src 'none'/);
 assert.match(html,/<html lang="ru">/);
 assert.doesNotMatch(html,/\b(?:src|href)\s*=\s*['"](?:\/\/|https?:|\/assets\/)/i);
 assert.doesNotMatch(html,/\/\* INLINE_[A-Z]+ \*\//);
 assert.equal((html.match(/<script>/g)||[]).length,5);
 const tags=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
 tags.forEach(([,source])=>new vm.Script(source));
 assert.doesNotMatch(tags.map(x=>x[1]).join('\n'),/\b(?:fetch|new\s+XMLHttpRequest|new\s+WebSocket)\s*\(/);
});
test('4 chapters × 6 original rooms load in the offline engine',()=>{
 const env=vm.createContext({});
 for(const f of ['game/engine.js','game/levels.js','game/render.js'])vm.runInContext(read(f),env,{filename:f});
 const levels=env.SCHOOL_LEVELS;
 assert.equal(levels.length,24);
 assert.equal(new Set(levels.map(x=>x.name)).size,24);
 assert.equal(new Set(levels.map(x=>x.rows.join('\n'))).size,24);
 for(let i=1;i<=4;i++)assert.equal(levels.filter(x=>x.chapter===i).length,6);
 for(const l of levels){
   assert.ok(l.hint&&l.intro&&l.outro);
   const s=new env.SchoolEngine(l).snapshot();
   assert.equal(s.timeLeft,30);assert.equal(s.echoes.length,0);
 }
 assert.equal(typeof env.SchoolArt.draw,'function');
});

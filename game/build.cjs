const fs=require('node:fs');const path=require('node:path');
const src=__dirname, out=path.join(src,'../dist');
let html=fs.readFileSync(path.join(src,'index.template.html'),'utf8');
for(const [marker,name] of Object.entries({CSS:'game.css',LEVELS:'levels.js',ENGINE:'engine.js',ART:'render.js',GAME:'ui.js'})){
 const code=fs.readFileSync(path.join(src,name),'utf8');
 html=html.replace('/* INLINE_'+marker+' */',()=>code.replace(/<\/script/gi,'<\\/script'));
}
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'index.html'),html);
console.log('Готово: dist/index.html',Buffer.byteLength(html));

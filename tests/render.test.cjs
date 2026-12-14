/* node --test tests/render.test.cjs */
const test=require("node:test");
const assert=require("node:assert/strict");
require("../game/render.js");
const art=globalThis.SchoolArt;
const allowed=new Set(["beginPath","moveTo","lineTo","closePath","fill","stroke","ellipse","save","restore",
  "setLineDash","quadraticCurveTo","fillRect","rect","clip","translate","rotate","scale","setTransform",
  "fillText","drawImage","createRadialGradient","createLinearGradient"]);
function context(){
  let depth=0,labels=[],styles=new Set(),draws=[];
  const measure=(...params)=>{
    for(const n of params)if(typeof n==="number")assert(Number.isFinite(n),"non-finite Canvas transform");
  };
  return new Proxy({labels,styles,draws,get depth(){return depth;}},{
    get(target,key){
      if(key in target)return target[key];
      assert(allowed.has(key),"unexpected Canvas call "+String(key));
      return (...args)=>{
        measure(...args);
        if(key==="save")depth++;
        if(key==="restore")assert(--depth>=0,"unbalanced restore");
        if(key==="fillText")labels.push(args[0]);
        if(key==="drawImage")draws.push(args);
        if(key.startsWith("create")&&key.endsWith("Gradient")){
          return {addColorStop(at,color){assert(at>=0&&at<=1);assert.match(color,/^#[0-9a-f]{6,8}$/i);}};
        }
      };
    },
    set(target,key,value){
      if(key==="fillStyle" && typeof value==="string")styles.add(value);
      if(key==="globalAlpha")assert(value>=0&&value<=1);
      target[key]=value;
      return true;
    },
  });
}
function viewport(width,height) {
  const layers=[];
  const front=context();
  const canvas={
    width:0,height:0,getBoundingClientRect:()=>({width,height}),getContext:()=>front,
    ownerDocument:{createElement(tag){
      assert.equal(tag,"canvas");
      const layerContext=context(),layer={width:0,height:0,getContext:()=>layerContext,ctx:layerContext};
      layers.push(layer);return layer;
    }},
  };
  return {canvas,front,layers};
}
const map=["#########","#S.a#..E#","#.#.A...#","#.b.B.c.#","#...C...#","#########"];
const world=(chapter=1)=>({rows:map,chapter,player:{x:1,y:1},echoes:[{x:3,y:1},{x:2,y:3},{x:6,y:3}],
  elapsed:7,gates:{A:true,B:true,C:true},plates:{a:true,b:true,c:true},open:["A","B","C"]});
test("four distinct room palettes are cached; exits, numbered echoes and gates draw",()=>{
  const {canvas,front,layers}=viewport(395,284);
  for(let chapter=1;chapter<=4;chapter++){
    const state=world(chapter);
    const fit=art.draw(canvas,state,25,{dpr:3,reducedMotion:true});
    assert.equal(fit.cols,9);
    assert.equal(fit.rows,6);
    assert(fit.x>=0&&fit.y>=0&&fit.tile>0);
    assert(canvas.width<=Math.ceil(395*2.25));
    assert.equal(layers.length,chapter);
    for(const name of ["1","2","3","A","B","C","ВЫХОД"])assert(front.labels.includes(name));
    art.draw(canvas,{...state,rows:state.rows.slice(),gates:{A:false,B:false,C:false},elapsed:8},184,{dpr:3});
    assert.equal(layers.length,chapter);
    assert.equal(front.depth,0);
    assert.equal(layers.at(-1).ctx.depth,0);
  }
  assert.equal(new Set(layers.map(l=>[...l.ctx.styles][0])).size,4);
});
test("desktop density is capped and a large art layer is sized independently",()=>{
  const {canvas,front,layers}=viewport(1750,1200);
  const rows=Array(32).fill("#".repeat(34));
  const result=art.draw(canvas,{...world(),rows},40,{dpr:4,reducedMotion:true});
  assert(canvas.width*canvas.height<2_354_000);
  assert(layers[0].width*layers[0].height<2_354_000);
  assert.equal(result.width,1750);
  assert.equal(front.depth,0);
});
test("motion accepts a reset, tiny hidden canvases and an empty state without throwing",()=>{
  const {canvas}=viewport(340,219);
  const state=world();
  assert(art.draw(canvas,state,1000,{dpr:1.75}));
  assert(art.draw(canvas,{...state,player:{x:2,y:1},elapsed:7.1},1060,{dpr:1.75}));
  assert(art.draw(canvas,{...state,player:{x:2,y:1},elapsed:7.2},1110,{dpr:1.75}));
  assert(art.draw(canvas,{...state,elapsed:0},1200,{dpr:1.75}));
  assert(art.draw(canvas,{...state,elapsed:0,won:true},1210,{dpr:1.75}));
  assert.equal(art.draw(viewport(24,24).canvas,state,1290),null);
  assert.equal(art.draw(canvas,{rows:[]},1300),null);
});
test("audio is silent while disabled and has distinct optional procedural notes",()=>{
  let constructed=0,oscillators=0;
  let previous=globalThis.AudioContext;
  globalThis.AudioContext=class{
    constructor(){constructed++;this.state="running";this.destination={};this.currentTime=2;}
    createOscillator(){
      oscillators++;
      return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},addEventListener(){},start(){},stop(){}};
    }
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}
  };
  try{
    art.setSound(false);
    assert.equal(art.sound("win"),false);
    assert.equal(constructed,0);
    art.setSound(true);
    assert.equal(art.sound("tap"),true);
    assert.equal(art.sound("win"),true);
    assert.equal(constructed,1);
    assert.equal(oscillators,5);
    assert.equal(art.sound("unknown"),false);
  }finally{globalThis.AudioContext=previous;}
});

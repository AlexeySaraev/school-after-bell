const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, "game", file), "utf8");
const fixture = {name:"Тестовый коридор", chapter:1, rows:[
  "#".repeat(80), "#S" + ".".repeat(76) + "E#", "#".repeat(80),
]};

class Receiver {
  constructor() { this.handlers = new Map(); }
  addEventListener(name, fn) {
    if (!this.handlers.has(name)) this.handlers.set(name, []);
    this.handlers.get(name).push(fn);
  }
  emit(name, extra = {}) {
    const event = {target:this, isTrusted:true, preventDefault(){}, ...extra};
    for (const fn of this.handlers.get(name) || []) fn(event);
    this["on" + name]?.(event);
  }
}
class Element extends Receiver {
  constructor(tag = "div") {
    super();
    this.tagName = tag;
    this.children = [];
    this.style = {};
    this.dataset = {};
    this.attributes = {};
    this.classList = {toggle(){}};
    this.textContent = "";
    this.open = false;
  }
  append(...children) { for(const child of children){ child.parentElement = this; this.children.push(child); } }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  setAttribute(name, val) { this.attributes[name] = String(val); if (name === "open") this.open = true; }
  hasAttribute(name) { return Object.hasOwn(this.attributes, name); }
  removeAttribute(name) { delete this.attributes[name]; if (name === "open") this.open = false; }
  querySelector(selector) {
    for (const child of this.children) {
      if (child.tagName === selector || "#" + child.id === selector) return child;
      const nested = child.querySelector(selector);
      if (nested) return nested;
    }
    return null;
  }
  focus(){}
  setPointerCapture(){}
  showModal(){ this.open = true; }
  close(){ this.open = false; this.emit("close"); }
}
class Button extends Element { constructor(){ super("button"); } }

function setup({saved = null, readDenied = false, writeDenied = false, rooms = [fixture]} = {}) {
  const document = new Receiver();
  const window = new Receiver();
  const body = new Element("body");
  const aside = new Element("aside");
  body.append(aside);
  const elements = {};
  for (const id of ["canvas","modal","dialogbody","status","hint","hintline","chapter","room","entry","time","clock",
    "fill","echo","undo","restart","slots","help","map","mute","run-stats","personal-record"]) {
    const el = elements[id] = new Element();
    el.id = id;
    if (id === "status") aside.append(el);
    else body.append(el);
  }
  elements.slots.append(new Element(), new Element(), new Element());
  const directions = [[-1,0],[0,-1],[0,1],[1,0]].map(pair => {
    const b = new Button();
    b.dataset.d = pair.join(",");
    return b;
  });
  document.getElementById = id => elements[id] || body.querySelector("#" + id);
  document.createElement = tag => tag === "button" ? new Button() : new Element(tag);
  document.querySelectorAll = selector => selector === "[data-d]" ? directions : [];
  document.hidden = false;
  let now = 1000, sequence = 1, rendered;
  const timers = new Map(), frames = new Map(), writes = [];
  function schedule(fn, time, interval = 0) {
    const id = sequence++;
    timers.set(id, {fn, at:now + time, interval});
    return id;
  }
  function advance(ms, frame = true) {
    const end = now + ms;
    while (true) {
      const first = [...timers.entries()].sort((a,b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!first || first[1].at > end) break;
      const [id, timer] = first;
      now = timer.at;
      if (timer.interval) timer.at += timer.interval;
      else timers.delete(id);
      timer.fn();
    }
    now = end;
    if(frame){
      const tasks = [...frames.values()];
      frames.clear();
      for (const cb of tasks) cb(now);
    }
  }
  const context = vm.createContext({
    document, window, HTMLButtonElement:Button, performance:{now:()=>now}, matchMedia:()=>({matches:false}),
    SCHOOL_LEVELS:rooms, SchoolArt:{draw:(_c, state)=>{rendered = JSON.parse(JSON.stringify(state));}, sound(){},setSound(){}},
    localStorage:{
      getItem(){ if(readDenied) throw new Error("storage disabled"); return saved; },
      setItem(_key, value){ if(writeDenied) throw new Error("storage denied"); writes.push(value); saved = value; },
    },
    setTimeout:(fn, delay)=>schedule(fn, delay),
    setInterval:(fn, delay)=>schedule(fn, delay, delay),
    clearTimeout:id=>timers.delete(id),
    clearInterval:id=>timers.delete(id),
    requestAnimationFrame:cb=>{ const id = sequence++; frames.set(id, cb); return id; },
    cancelAnimationFrame:id=>frames.delete(id),
  });
  vm.runInContext(read("engine.js"), context, {filename:"engine.js"});
  vm.runInContext(read("ui.js"), context, {filename:"ui.js"});
  function key(code, repeat = false){ document.emit("keydown",{code,repeat}); }
  function show(visible){ document.hidden = !visible; document.emit("visibilitychange"); }
  function pointer(type, id, index=3){ directions[index].emit(type,{pointerId:id,button:0}); }
  function swipe(type,id,x,y){ elements.canvas.emit(type,{pointerId:id,clientX:x,clientY:y}); }
  return {advance, key, show, pointer, swipe, window, document, context, elements, writes,
    state:()=>rendered, warning:()=>document.getElementById("storage-warning")?.textContent || "",
    click:id=>elements[id].emit("click")};
}

test("the first successful input starts a real countdown even when the first paint is late",()=>{
  const h=setup();
  h.key("ArrowUp"); // wall; don't start a run
  h.advance(1500);
  assert.equal(h.state().time,0);
  h.key("ArrowRight");
  h.advance(1250);
  assert.equal(h.state().time,1.25);
  assert.equal(h.elements.time.textContent,"29");
});

test("browser pause and hidden tabs freeze the timer without background catch-up",()=>{
  const h=setup();
  h.key("ArrowRight");
  h.advance(28000);
  assert.equal(h.state().time,28);
  h.key("Escape");
  assert.equal(h.elements.modal.open,true);
  h.key("Escape",true);
  assert.equal(h.elements.modal.open,true,"held Escape must not close pause");
  h.advance(8000);
  assert.equal(h.state().time,28);
  h.key("Escape");
  h.advance(600);
  assert.equal(h.state().time,28.6);
  h.show(false);
  h.advance(12000);
  h.key("ArrowRight"); // impossible hidden input must neither move nor start a run
  h.show(true);
  h.advance(400);
  assert.equal(h.state().time,29);
  assert.equal(h.state().player.x,2);
  h.advance(1000);
  assert.equal(h.state().time,0);
  assert.equal(h.state().echoCount,1);
});

test("native Activity suspension is idempotent and suppresses input and timing until resume",()=>{
  const h=setup();
  assert.equal(h.window.schoolReady,true);
  assert.equal(typeof h.window.setSchoolNativeActive,"function");
  h.key("ArrowRight");
  h.advance(500);
  h.advance(250,false);
  h.window.setSchoolNativeActive(false);
  h.advance(10000);
  h.key("ArrowRight");
  h.window.setSchoolNativeActive(false);
  h.advance(10000);
  assert.equal(h.state().time,.75);
  assert.equal(h.state().player.x,2);
  h.window.setSchoolNativeActive(true);
  h.advance(250);
  h.window.setSchoolNativeActive(true);
  h.advance(250);
  assert.equal(h.state().time,1.25);
});

test("a late manual commit and the timer cannot produce two echoes or an already-started new run",()=>{
  const h=setup();
  h.key("ArrowRight");
  h.advance(32800,false);
  h.click("echo");
  h.advance(0);
  assert.equal(h.state().echoCount,1);
  assert.equal(h.state().lastReset,"timeout-echo");
  assert.equal(h.state().time,0);
  h.advance(38000);
  assert.equal(h.state().time,0);
  assert.equal(h.state().echoCount,1);
});

test("keyboard and pointer holds have separate cancellable state",()=>{
  const h=setup();
  h.pointer("pointerdown",1);
  h.advance(500);
  h.key("ArrowRight");
  h.advance(150);
  h.key("ArrowRight",true);
  h.pointer("pointerup",1);
  h.document.emit("keyup",{code:"ArrowRight"});
  h.advance(0);
  const x = h.state().player.x;
  h.advance(700);
  assert.equal(h.state().player.x,x,"a lost pointer interval continues to move after release");
});

test("releasing one of two pointers cannot cancel or prolong the most recent held direction",()=>{
  const h=setup();
  h.pointer("pointerdown",1);
  h.pointer("pointerdown",2);
  h.pointer("pointerup",1);
  h.advance(410);
  assert.equal(h.state().player.x,4,"pointer 2 is still being held");
  h.pointer("pointerup",2);
  h.advance(610);
  assert.equal(h.state().player.x,4);
});

test("a gesture started before hiding the page and a stale repeated key do not move after resuming",()=>{
  const h=setup();
  h.swipe("pointerdown",1,10,10);
  h.show(false);
  h.show(true);
  h.swipe("pointerup",1,60,10);
  h.key("ArrowRight",true);
  h.advance(0);
  assert.equal(h.state().player.x,1);
  assert.equal(h.state().time,0);
});

test("denied or corrupt local storage is announced and never breaks a usable session",()=>{
  const denied=setup({readDenied:true,writeDenied:true});
  assert.match(denied.warning(), /Сохранение недоступно/);
  denied.key("ArrowRight");
  denied.advance(0);
  assert.equal(denied.state().player.x,2);
  const corrupt=setup({saved:"{wrong"});
  assert.match(corrupt.warning(),/не удалось прочитать/i);
  assert.equal(corrupt.writes.length,0,"startup must not silently overwrite the invalid save");
  const cannotWrite=setup({writeDenied:true,rooms:[{name:"Финиш",chapter:1,rows:["SE"]}]});
  cannotWrite.key("ArrowRight");
  cannotWrite.advance(0);
  assert.equal(cannotWrite.state().won,true);
  assert.match(cannotWrite.warning(),/Сохранение недоступно/);
});

test("storage count ignores numeric aliases and out-of-range flags",()=>{
  const h=setup({saved:'{"done":{"0":1,"00":1,"01":2,"1":0,"2":3,"3":-1},"current":0}',rooms:[fixture,fixture]});
  h.click("map");
  assert.match(h.elements.dialogbody.children[1].textContent,/Пройдено: 2 из 2/);
});



test("impossible keyboard codes and overlapping swipe releases cannot inject moves",()=>{
  const h=setup();
  h.key("constructor"); // inherited property name is not a direction
  h.swipe("pointerdown",1,10,10);
  h.swipe("pointerdown",2,90,10);
  h.swipe("pointerup",2,150,10);
  h.advance(0);
  assert.equal(h.state().player.x,1);
  h.swipe("pointerup",1,60,10);
  h.advance(0);
  assert.equal(h.state().player.x,2);
});

test("back-forward cache suspension re-arms one frame loop and preserves an active attempt",()=>{
  const h=setup();
  h.key("ArrowRight");
  h.advance(625);
  h.window.emit("pagehide",{persisted:true});
  h.advance(10000);
  h.window.emit("pageshow",{persisted:true});
  h.advance(375);
  assert.equal(h.state().time,1);
  assert.equal(h.state().echoCount,0);
});

test("a completed room reopens with its best echo count preserved after a poorer repeat",()=>{
  const rooms=[{name:"Финиш",chapter:1,rows:["S.E"]},fixture];
  const h=setup({rooms,saved:'{"done":{"0":2},"current":0,"mute":false}'});
  h.key("ArrowRight");h.key("ArrowRight");h.advance(0);
  const saved=h.writes.at(-1);
  assert.equal(JSON.parse(saved).done["0"],0);
  assert.equal(JSON.parse(saved).mute,false);
  const repeat=setup({rooms,saved});
  repeat.key("ArrowRight");repeat.click("echo");
  repeat.key("ArrowRight");repeat.key("ArrowRight");repeat.advance(0);
  assert.equal(repeat.state().won,true);
  assert.equal(repeat.state().echoCount,1);
  assert.equal(JSON.parse(repeat.writes.at(-1)).done["0"],0);
});


const smallRoom={name:"Финиш",chapter:1,rows:["#####","#S.E#","#####"]};
const finishRoom=h=>{h.key("ArrowRight");h.key("ArrowRight");h.advance(300)};
const find=(root,txt)=>root.textContent===txt?root:root.children.map(child=>find(child,txt)).find(Boolean);

test("new record counts successful steps across the whole run, survives replay and reload",()=>{
  const rooms=[smallRoom,fixture];
  const h=setup({rooms});
  h.key("ArrowUp"); // wall
  h.key("ArrowRight");
  h.key("ArrowLeft");
  finishRoom(h); // detour is counted, blocked move is not
  assert.deepEqual(JSON.parse(h.writes.at(-1)).records,{"0":{steps:4,loops:0}});
  assert.equal(h.elements["run-stats"].textContent,"Маршрут: 4 шага · 0 петель");
  assert.ok(find(h.elements.dialogbody,"Новый личный рекорд!"));
  find(h.elements.dialogbody,"Пройти ещё раз").emit("click");
  assert.equal(h.elements.modal.open,false);
  assert.equal(h.elements["run-stats"].textContent,"Маршрут: 0 шагов · 0 петель");
  assert.equal(h.elements["personal-record"].textContent,"Рекорд: 4 шага · 0 петель");
  finishRoom(h);
  const saved=h.writes.at(-1);
  assert.deepEqual(JSON.parse(saved).records,{"0":{steps:2,loops:0}});
  const again=setup({rooms,saved});
  assert.equal(again.elements["personal-record"].textContent,"Рекорд: 2 шага · 0 петель");
  again.click("map");
  assert.ok(find(again.elements.dialogbody,"2 шага · 0 петель"));
});

test("ranking prioritizes fewer loops, then fewer steps; ties are not records",()=>{
  const rooms=[smallRoom,fixture], base=(steps,loops)=>JSON.stringify({done:{"0":0},records:{"0":{steps,loops}},current:0});
  const h=setup({rooms,saved:base(2,0)});
  h.key("ArrowRight");h.click("echo");finishRoom(h);
  assert.deepEqual(JSON.parse(h.writes.at(-1)).records["0"],{steps:2,loops:0});
  assert.ok(find(h.elements.dialogbody,"3 шага · 1 петля"));
  assert.ok(!find(h.elements.dialogbody,"Новый личный рекорд!"));
  const v=setup({rooms,saved:base(2,1)});
  v.key("ArrowRight");v.key("ArrowLeft");finishRoom(v);
  assert.deepEqual(JSON.parse(v.writes.at(-1)).records["0"],{steps:4,loops:0});
  const same=setup({rooms,saved:base(2,0)});
  finishRoom(same);
  assert.ok(!find(same.elements.dialogbody,"Новый личный рекорд!"));
});

test("legacy completion survives migration; malformed, aliased and orphan records are ignored",()=>{
  const rooms=[smallRoom,fixture];
  const h=setup({rooms,saved:JSON.stringify({done:{"0":0},records:{"0":{steps:-1,loops:1},"00":{steps:1,loops:0},"1":{steps:1,loops:0}},current:0,mute:false})});
  assert.equal(h.elements["personal-record"].textContent,"Рекорд: пока нет");
  h.click("map");
  assert.match(h.elements.dialogbody.children[1].textContent,/Пройдено: 1 из 2/);
  find(h.elements.dialogbody,"Вернуться").emit("click");
  finishRoom(h);
  const state=JSON.parse(h.writes.at(-1));
  assert.deepEqual(state.done,{"0":0});
  assert.deepEqual(state.records,{"0":{steps:2,loops:0}});
  assert.equal(state.mute,false);
});

test("room records remain separate; full reset discards the current route only",()=>{
  const rooms=[smallRoom,{...smallRoom,name:"Второй финиш"}];
  const h=setup({rooms});
  finishRoom(h);
  find(h.elements.dialogbody,"Следующая комната").emit("click");
  assert.equal(h.elements["personal-record"].textContent,"Рекорд: пока нет");
  h.key("ArrowRight");h.advance(30000); // timeout starts loop 1
  h.click("undo"); // undo starts loop 2
  assert.equal(h.elements["run-stats"].textContent,"Маршрут: 1 шаг · 2 петли");
  h.key("ArrowRight");h.click("restart");
  find(h.elements.dialogbody,"Начать заново").emit("click");
  assert.equal(h.elements["run-stats"].textContent,"Маршрут: 0 шагов · 0 петель");
  h.key("ArrowRight");h.key("ArrowLeft");finishRoom(h);
  assert.deepEqual(JSON.parse(h.writes.at(-1)).records,{"0":{steps:2,loops:0},"1":{steps:4,loops:0}});
});

(() => {
'use strict';
const by=id=>document.getElementById(id);
const levels=globalThis.SCHOOL_LEVELS, art=globalThis.SchoolArt;
const names=['Старое крыло','На одной частоте','Чужие голоса','Последний эфир'];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const KEY='shkola-posle-zvonka.progress.v1';
const validRoom=k=>/^(0|[1-9][0-9]*)$/.test(k)&&+k<levels.length;
const validRecord=v=>v&&typeof v==='object'&&!Array.isArray(v)&&
 Number.isSafeInteger(v.steps)&&v.steps>=1&&Number.isSafeInteger(v.loops)&&v.loops>=0;
const better=(a,b)=>!b||a.loops<b.loops||(a.loops===b.loops&&a.steps<b.steps);
const metric=(n,one,few,many)=>{
 const last=n%10, lastTwo=n%100;
 return n+' '+(lastTwo>=11&&lastTwo<=14?many:last===1?one:last>=2&&last<=4?few:many);
};
const scoreText=({steps,loops})=>metric(steps,'шаг','шага','шагов')+' · '+metric(loops,'петля','петли','петель');
const SAVE_UNAVAILABLE='Сохранение недоступно. После закрытия игры прогресс может пропасть.';
function load(){
 const clean={done:{},records:{},current:0,mute:true};
 let raw;
 try{raw=localStorage.getItem(KEY);}
 catch{return {progress:clean,warning:SAVE_UNAVAILABLE};}
 if(raw==null)return {progress:clean,warning:''};
 try{
  if(raw.length>8192)throw new Error('progress too large');
  const p=JSON.parse(raw);
  if(!p||typeof p!=='object'||Array.isArray(p))throw new Error('invalid progress');
  const done=p.done&&typeof p.done==='object'&&!Array.isArray(p.done)?
   Object.fromEntries(Object.entries(p.done).filter(([k,v])=>validRoom(k)&&Number.isInteger(v)&&v>=0&&v<=3)):{};
  // Legacy saves retain completion and echo counts; no step score is fabricated.
  const records=p.records&&typeof p.records==='object'&&!Array.isArray(p.records)?
   Object.fromEntries(Object.entries(p.records).filter(([k,v])=>validRoom(k)&&Object.prototype.hasOwnProperty.call(done,k)&&validRecord(v))
    .map(([k,{steps,loops}])=>[k,{steps,loops}])):{};
  const current=Number.isInteger(p.current)&&p.current>=0&&p.current<levels.length?p.current:0;
  return {progress:{done,records,current,mute:p.mute!==false},warning:''};
 }catch{return {progress:clean,warning:'Сохранение не удалось прочитать. Открыта первая комната.'};}
}
const {progress,warning:initialWarning}=load();
const c=by('canvas'), dialog=by('modal'), content=by('dialogbody');
let index=progress.current, engine, state, active=false, shownWin=false, last=null, frameHandle, statusTimer, pendingWin=0, dialogMode='';
let pointerHold=null, keyHold=null, gesture=null, nativeActive=true, pageActive=true;
const el=(tag,copy,cls)=>{const a=document.createElement(tag);if(copy!=null)a.textContent=copy;if(cls)a.className=cls;return a;};
const dialogOpen=()=>dialog.open===true||dialog.hasAttribute('open');
const foreground=()=>nativeActive&&pageActive&&!document.hidden;
const canInput=()=>foreground()&&!dialogOpen()&&engine&&!state.won;
const canTick=()=>active&&canInput();
function rearmClock(now=performance.now()){last=canTick()?now:null;}
function setStorageWarning(message){
 let node=by('storage-warning');
 if(!node&&message){
  node=el('p',null,'storage-warning');node.id='storage-warning';node.setAttribute('role','status');
  by('status').parentElement.append(node);
 }
 if(node){node.textContent=message;node.hidden=!message;}
}
function save(){
 try{localStorage.setItem(KEY,JSON.stringify(progress));setStorageWarning('');}
 catch{setStorageWarning(SAVE_UNAVAILABLE);}
}
const label=(s)=>by('status').textContent=s;
const play=(cue)=>{ if(!progress.mute)art.sound(cue); };
const seen=i=>Object.prototype.hasOwnProperty.call(progress.done,i);
function announce(message){
 clearTimeout(statusTimer);label(message);
 statusTimer=setTimeout(()=>label(''),6000);
}
function command(n,cb,cls){
 const b=el('button',n,cls);b.type='button';b.addEventListener('click',cb);return b;
}
function closeDialog(){
 dialogMode='';
 if(dialog.open&&typeof dialog.close==='function')dialog.close();
 else dialog.removeAttribute('open');
 rearmClock();
}
function show(mode,title,copy,buttons,extra){
 syncClock(performance.now());
 stopInputs();
 dialogMode=mode;last=null;content.replaceChildren();
 const h=el('h2',title);h.id='dialog-head';content.append(h);
 dialog.setAttribute('aria-labelledby',h.id);
 if(copy)content.append(el('p',copy,'dialog-copy'));
 if(extra)content.append(extra);
 const a=el('div',null,'dialog-actions');for(const opts of buttons)a.append(command(...opts));content.append(a);
 if(!dialogOpen()){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
 a.querySelector('button')?.focus({preventScroll:true});
}
dialog.addEventListener('cancel',e=>{e.preventDefault();closeDialog();});
dialog.addEventListener('close',()=>{if(dialogMode&&!dialogOpen()){dialogMode='';rearmClock();}});
function setHint(on){
 by('hint').setAttribute('aria-expanded',String(on));by('hintline').hidden=!on;
}
function setLevel(i,persist=true){
 clearTimeout(pendingWin);pendingWin=0;stopInputs();index=i;progress.current=i;if(persist)save();
 engine=new globalThis.SchoolEngine(levels[i]);active=false;shownWin=false;
 closeDialog();clearTimeout(statusTimer);label('');setHint(false);
 const l=levels[i],chapter=l.chapter||1;
 by('chapter').textContent='Глава '+chapter+' · '+names[chapter-1]+' · '+(i+1)+'/'+levels.length;
 by('room').textContent=l.name;by('entry').textContent=l.intro||'Дойди до выхода. Твои двойники повторяют предыдущие попытки.';
 by('hintline').textContent=l.hint||'Сохрани попытку на плите, чтобы двойник удерживал проход.';
 showRoomRecord();
 c.setAttribute('aria-label',l.name+'. Игровое поле. Движение стрелками или кнопками под полем.');
 refresh();paint(performance.now());
}
function showRoomRecord(){
 const value=progress.records[index];
 by('personal-record').textContent=value?'Рекорд: '+scoreText(value):'Рекорд: пока нет';
}
function refresh(){
 state=engine.snapshot();
 const stats='Маршрут: '+scoreText(state);
 if(by('run-stats').textContent!==stats)by('run-stats').textContent=stats;
 const left=state.timeLeft??Math.max(0,state.duration-state.time);
 by('time').textContent=String(Math.ceil(left)).padStart(2,'0');
 by('clock').classList.toggle('low',left<=6&&!state.won);
 by('fill').style.transform='scaleX('+Math.max(0,left/state.duration)+')';
 by('echo').disabled=!state.canCommit;by('undo').disabled=state.echoes.length===0;
 by('restart').disabled=!active&&!state.echoes.length&&!state.won;
 by('slots').setAttribute('aria-label','Двойников: '+state.echoes.length+' из '+state.maxEchoes);
 Array.from(by('slots').children).forEach((x,n)=>x.classList.toggle('on',n<state.echoes.length));
 if(state.won&&!shownWin){
  shownWin=true;active=false;last=null;stopInputs();play('win');
  const used=state.echoes.length;if(!seen(index)||progress.done[index]>used)progress.done[index]=used;
  const score={steps:state.steps,loops:state.loops},newRecord=better(score,progress.records[index]);
  if(newRecord)progress.records[index]=score;
  showRoomRecord();save();
  const level=levels[index];
  pendingWin=setTimeout(()=>{
   pendingWin=0;
   const final=index===levels.length-1, chapterDone=!final&&levels[index+1].chapter!==level.chapter;
   const title=final?'Первый звонок':chapterDone?'Глава пройдена':'Выход открыт';
   const copy=level.outro||'Ты успел выбраться из комнаты.';
   const summary=el('div',null,'record-summary');
   summary.append(el('strong',newRecord?'Новый личный рекорд!':'Твой маршрут'),el('p',scoreText(score)));
   if(!newRecord)summary.append(el('p','Рекорд: '+scoreText(progress.records[index])));
   const replay=['Пройти ещё раз',()=>setLevel(index)];
   const buttons=final?[['К комнатам',roomMenu,'accent'],replay]:
      [[chapterDone?'Следующая глава':'Следующая комната',()=>setLevel(index+1),'accent'],replay,['К комнатам',roomMenu]];
   show('won',title,copy,buttons,summary);
  },300);
 }
}
function paint(now){
 art.draw(c,{...state,chapter:levels[index].chapter||1,elapsed:state.time,open:Object.keys(state.gates).filter(k=>state.gates[k])},now,{reducedMotion:reduced.matches});
}
// One monotonic clock for frames and actions. A new run cannot inherit the time
// after a bell: it starts only when the player next makes a successful step.
function syncClock(now){
 if(!canTick()){last=null;return false;}
 if(last==null){last=now;return false;}
 if(now<=last)return false; // a rAF timestamp can precede a just-handled input event
 const before=state.echoes.length,a=state.attempt;
 engine.update(Math.min(state.timeLeft,(now-last)/1000));
 last=now;refresh();
 if(state.attempt===a)return false;
 active=false;last=null;stopInputs();
 play('loop');announce(state.echoes.length>before?'Звонок! Двойник повторит твой путь.':'Звонок! Появился новый отсчёт.');
 refresh();
 return true;
}
function frame(now){
 syncClock(now);
 if(foreground())paint(now);
 frameHandle=requestAnimationFrame(frame);
}
function move(x,y){
 if(!canInput())return;
 const now=performance.now();
 if(syncClock(now))return;
 const before=state;
 if(engine.move(x,y)){
   if(!active){active=true;last=now;}
   refresh();
   const newGate=Object.keys(state.gates).some(k=>state.gates[k]&&!before.gates[k]);
   if(!state.won)play(newGate?'plate':'step');
 }
}
function echo(){
 if(!canInput()||syncClock(performance.now()))return;
 if(engine.commitEcho()){
   active=false;last=null;stopInputs();refresh();play('loop');
   announce('Двойник записан. Твой новый забег начнётся с первого шага.');
 }
}
function undo(){
 if(!canInput()||syncClock(performance.now()))return;
 if(engine.undoEcho()){active=false;last=null;stopInputs();refresh();announce('Последний двойник убран.');}
}
function restart(){
 if(!engine)return;
 show('restart','Начать комнату заново?', 'Текущая попытка и двойники исчезнут. Пройденные комнаты останутся открытыми.',
    [['Начать заново',()=>{setLevel(index);announce('Новая попытка.');},'accent'],['Продолжить',closeDialog]]);
}
function roomMenu(){
 const boxes=el('div',null,'chapter-list');
 for(const [chapter,name] of names.entries()){
  const inChapter=levels.map((a,i)=>({a,i})).filter(({a})=>a.chapter===chapter+1);
  if(!inChapter.length)continue;
  boxes.append(el('h3',name));const cells=el('div',null,'room-grid');
  for(const {a,i} of inChapter){
   const b=command((seen(i)?'✓ ':String(i+1).padStart(2,'0')+' ') + a.name,()=>setLevel(i));
   b.setAttribute('aria-current',i===index?'true':'false');b.dataset.done=String(seen(i));
   const score=progress.records[i];
   if(score)b.append(el('span',scoreText(score),'room-record'));
   cells.append(b);
  }boxes.append(cells);
 }
 show('map','Карта школы','Комнаты можно открывать в любом порядке. Пройдено: '+Object.keys(progress.done).length+' из '+levels.length+'.',[['Вернуться',closeDialog,'accent']],boxes);
}
function rules(){
 show('help','Как играть','Дойди до светящейся двери. На каждую попытку есть 30 секунд: отсчёт идёт с первого шага. Встань на круглую плиту и нажми «Оставить двойника». В новом забеге двойник повторит твой путь и останется на плите, пока ты проходишь через ворота. Можно оставить до трёх двойников. Для рекорда сначала учитывается меньшее число петель, а при равенстве — меньшее число шагов. В петли входят звонки, запись и отмена двойника.',
 [['Вернуться',closeDialog,'accent']]);
}
function stopPointer(id){
 if(!pointerHold||(id!=null&&pointerHold.id!==id))return;
 clearTimeout(pointerHold.timer);clearInterval(pointerHold.interval);pointerHold=null;
}
function stopInputs(){stopPointer();keyHold=null;gesture=null;}
const keys={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0]};
document.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||!foreground())return;
 if(e.code==='Escape'){
  if(!e.isTrusted&&dialogMode==='pause')return;
  e.preventDefault();if(!e.repeat)pause();return;
 }
 if(dialogOpen())return;
 const pair=keys[e.code];
 if(Array.isArray(pair)){
  e.preventDefault();
  const now=performance.now();
  if(e.repeat&&(keyHold?.code!==e.code||now-keyHold.at<140))return;
  keyHold={code:e.code,at:now};move(...pair);return;
 }
 if(e.repeat)return;
 if(e.code==='Space'){if(e.target instanceof HTMLButtonElement)return;e.preventDefault();echo();}
 else if(e.code==='KeyU')undo();else if(e.code==='KeyR')restart();else if(e.code==='KeyP')pause();
});
document.addEventListener('keyup',e=>{if(keyHold?.code===e.code)keyHold=null;});
document.querySelectorAll('[data-d]').forEach(b=>{
 const pair=b.dataset.d.split(',').map(Number);
 b.addEventListener('click',e=>{if(e.detail===0)move(...pair);});
 b.addEventListener('pointerdown',e=>{
  if(e.button!==0||!canInput())return;
  e.preventDefault();stopPointer();
  const holding={id:e.pointerId,timer:0,interval:0};pointerHold=holding;
  try{b.setPointerCapture?.(e.pointerId);}catch{/* Ignore lost pointer captures. */}
  move(...pair);
  if(pointerHold!==holding||!canInput())return;
  holding.timer=setTimeout(()=>{
   if(pointerHold!==holding||!canInput())return;
   holding.interval=setInterval(()=>{
    if(pointerHold===holding&&canInput())move(...pair);
    else clearInterval(holding.interval);
   },145);
  },250);
 });
 ['pointerup','pointercancel','lostpointercapture'].forEach(cue=>b.addEventListener(cue,e=>stopPointer(e.pointerId)));
});
c.addEventListener('pointerdown',e=>{
 if(gesture||!canInput()||(e.button!=null&&e.button!==0))return;
 gesture={id:e.pointerId,x:e.clientX,y:e.clientY};
 try{c.setPointerCapture?.(e.pointerId);}catch{/* Older WebViews can lose the pointer. */}
});
c.addEventListener('pointerup',e=>{
 if(!gesture||gesture.id!==e.pointerId)return;
 const x=e.clientX-gesture.x,y=e.clientY-gesture.y;gesture=null;
 if(Math.max(Math.abs(x),Math.abs(y))<14)return;
 if(Math.abs(x)>Math.abs(y))move(Math.sign(x),0);else move(0,Math.sign(y));
});
['pointercancel','lostpointercapture'].forEach(name=>c.addEventListener(name,e=>{if(gesture?.id===e.pointerId)gesture=null;}));
function pause(){
 if(dialogOpen()){closeDialog();return;}
 if(!foreground())return;
 show('pause','Пауза','Пока это окно открыто, двойники и таймер не двигаются.',
 [['Продолжить',closeDialog,'accent'],['Карта школы',roomMenu]]);
}
globalThis.handleAndroidBack=()=>{if(dialogMode==='pause')return false;pause();return true;};
window.setSchoolNativeActive=value=>{
 if(typeof value!=='boolean'||value===nativeActive)return;
 const now=performance.now();
 if(!value){syncClock(now);if(foreground())paint(now);}
 nativeActive=value;stopInputs();rearmClock(now);
};
by('echo').onclick=echo;by('undo').onclick=undo;by('restart').onclick=restart;
by('help').onclick=rules;by('map').onclick=roomMenu;
by('hint').onclick=()=>setHint(by('hintline').hidden);
function muteState(){
 by('mute').setAttribute('aria-pressed',String(!progress.mute));by('mute').setAttribute('aria-label',progress.mute?'Включить звук':'Выключить звук');
 art.setSound?.(!progress.mute);
}
by('mute').onclick=()=>{progress.mute=!progress.mute;save();muteState();play('plate');};
document.addEventListener('visibilitychange',()=>{stopInputs();rearmClock();});
window.addEventListener('blur',stopInputs);
window.addEventListener('pagehide',()=>{
 syncClock(performance.now());pageActive=false;last=null;cancelAnimationFrame(frameHandle);stopInputs();
});
window.addEventListener('pageshow',e=>{
 if(e.persisted){pageActive=true;rearmClock();frameHandle=requestAnimationFrame(frame);}
});
muteState();setLevel(index,false);setStorageWarning(initialWarning);frameHandle=requestAnimationFrame(frame);window.schoolReady=true;
})();

/* Offline Canvas art and original procedural sound for «Школа после звонка». */
(() => {
  "use strict";
  const U = 72;
  const TAU = Math.PI * 2;
  const PAIRS = {
    a: { main: "#f1b56c", low: "#946144", gleam: "#ffdead" },
    b: { main: "#78d4d7", low: "#437f8b", gleam: "#bdf9f0" },
    c: { main: "#d6a5ea", low: "#81588c", gleam: "#f1d0ff" },
  };
  const GHOSTS = ["#78e6dc", "#b8a6fc", "#fd9fc0", "#9fd3f6"];
  const THEMES = [
    { room:"КЛАСС", style:"wood", ink:"#171a2a", wall:"#313249", lip:"#565575", under:"#25263c", floor:"#493b3b", floor2:"#513f3c", grain:"#ad7d5d", ambient:"#a66343", trim:"#af9b8a", plant:"#7b9389", desk:"#73554d", window:"#6e99ab", lamp:"#fbc97a" },
    { room:"ЛАБ.", style:"tile", ink:"#111d25", wall:"#243c46", lip:"#456775", under:"#1e313d", floor:"#303e42", floor2:"#394b4b", grain:"#7e9f9e", ambient:"#3d7c78", trim:"#9ac4b2", plant:"#80af8e", desk:"#5b7d76", window:"#75c3cb", lamp:"#f4c778" },
    { room:"АРХИВ", style:"stone", ink:"#211825", wall:"#493749", lip:"#726078", under:"#3b2b40", floor:"#4a3a47", floor2:"#594554", grain:"#bf9a9e", ambient:"#935279", trim:"#c8a9ae", plant:"#85a48c", desk:"#866966", window:"#ae98bd", lamp:"#ffc58d" },
    { room:"АКТОВЫЙ", style:"hall", ink:"#201725", wall:"#493238", lip:"#735158", under:"#352736", floor:"#513937", floor2:"#65463b", grain:"#bb8564", ambient:"#a7634e", trim:"#d1a493", plant:"#a0aa78", desk:"#845e50", window:"#99a5c1", lamp:"#ffcb84" },
  ];
  const boards = new WeakMap();
  const motions = new WeakMap();

  function random(a,b,k=0) {
    let n = Math.imul(a+17, 374761393) ^ Math.imul(b+31, 668265263) ^ Math.imul(k+43, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function poly(g, points, fill, stroke, weight=1) {
    g.beginPath();
    for (let i=0;i<points.length;i++) {
      if (i===0) g.moveTo(...points[i]); else g.lineTo(...points[i]);
    }
    g.closePath();
    if (fill) {g.fillStyle=fill;g.fill();}
    if (stroke) {g.strokeStyle=stroke;g.lineWidth=weight;g.stroke();}
  }
  function line(g, points, color, weight=1, dash=[]) {
    g.save();
    g.beginPath();
    for (let i=0;i<points.length;i++) {
      if (i===0) g.moveTo(...points[i]); else g.lineTo(...points[i]);
    }
    g.lineJoin="round";g.lineCap="round";
    g.strokeStyle=color;g.lineWidth=weight;
    if (dash.length) g.setLineDash(dash);
    g.stroke();g.restore();
  }
  function rounded(g,x,y,w,h,r,fill,stroke,weight=1) {
    r=Math.min(w/2,h/2,r);
    g.beginPath();
    g.moveTo(x+r,y);g.lineTo(x+w-r,y);g.quadraticCurveTo(x+w,y,x+w,y+r);
    g.lineTo(x+w,y+h-r);g.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    g.lineTo(x+r,y+h);g.quadraticCurveTo(x,y+h,x,y+h-r);g.lineTo(x,y+r);g.quadraticCurveTo(x,y,x+r,y);
    g.closePath();
    if(fill){g.fillStyle=fill;g.fill();}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=weight;g.stroke();}
  }
  function ellipse(g,x,y,rx,ry,fill,stroke,weight=1) {
    g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);
    if(fill){g.fillStyle=fill;g.fill();}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=weight;g.stroke();}
  }
  function label(g,value,x,y,fill,size,style="system-ui, sans-serif") {
    g.fillStyle=fill;g.textAlign="center";g.textBaseline="middle";
    g.font="750 "+size+"px "+style;g.fillText(value,x,y);
  }
  function own(rows,x,y) {return rows[y] && rows[y][x] || "#";}
  function isWall(rows,x,y) {return own(rows,x,y)==="#";}
  function tileFloor(g,x,y,theme) {
    const xx=x*U, yy=y*U, r=random(x,y,5);
    g.fillStyle=r>.44?theme.floor:theme.floor2;g.fillRect(xx,yy,U,U);
    g.save();g.translate(xx,yy);g.beginPath();g.rect(0,0,U,U);g.clip();
    if(theme.style==="wood" || theme.style==="hall") {
      const strip = theme.style==="wood"?12:18;
      for(let j=0;j<U;j+=strip) {
        const salt=r*100+j;
        const seam = 9+random(x,y,salt)*55;
        g.fillStyle=random(x,y,salt+5)>.54?"#fff0c60d":"#170f220c";g.fillRect(0,j,U,strip);
        line(g,[[0,j],[U,j]],"#130f2366",1);
        line(g,[[0,j+2],[U,j+2]],theme.grain+"32",.8);
        line(g,[[seam,j+2],[seam,j+strip-1]],"#23182758",1);
        if(random(x,y,salt+3)>.36) {
          const s=random(y,x,salt+8)*50;
          line(g,[[s,j+6],[s+11,j+5.6],[s+19,j+6.6]],theme.grain+"40",.85);
        }
      }
      if(theme.style==="hall" && ((x+1)%5===0 || y%5===3)) {
        const q=theme.trim+"54";
        if((x+1)%5===0) line(g,[[60,0],[60,U]],q,1.7);
        if(y%5===3) line(g,[[0,42],[U,42]],q,1.7);
      }
    } else {
      const dim = theme.style==="tile"?24:36;
      for(let j=0;j<U;j+=dim) for(let i=0;i<U;i+=dim) {
        const v=random(x*3+i,y*3+j,28);
        g.fillStyle=v>.51?"#dce4ec08":"#1c102517";g.fillRect(i+1,j+1,dim-1,dim-1);
        line(g,[[i,j+dim],[i,j],[i+dim,j]],"#1917254a",1);
        if(v>.55) line(g,[[i+3,j+dim-3],[i+dim-3,j+dim-3]],theme.grain+"2b",1);
        if(theme.style==="stone"&&v>.66) line(g,[[i+7,j+8],[i+12,j+11],[i+22,j+10]],theme.trim+"28",.8);
      }
    }
    for(let i=0;i<17;i++) {
      const a=random(x,y,i*2+101)*U,b=random(x,y,i*2+102)*U;
      g.fillStyle=i%3===0?"#00000031":"#f8e9c51a";g.fillRect(a,b,i%4===0?1.7:.8,i%4===0?1.2:.8);
    }
    if(r>.88) {
      line(g,[[49,63],[55,60],[58,61]],theme.grain+"48",1);
      line(g,[[40,27],[45,27]],theme.grain+"32",.9);
    }
    g.restore();
  }
  function wallTile(g,rows,x,y,theme) {
    const xx=x*U, yy=y*U;
    const north=isWall(rows,x,y-1),south=isWall(rows,x,y+1),west=isWall(rows,x-1,y),east=isWall(rows,x+1,y);
    g.save();g.translate(xx,yy);
    g.fillStyle=theme.wall;g.fillRect(0,0,U,U);
    g.fillStyle=((x+y)%3===0 ? "#0e142420" : "#b4bedb0a");g.fillRect(1,1,U-2,U-2);
    if(!south) {
      const grad=g.createLinearGradient(0,51,0,79);
      grad.addColorStop(0,theme.under);grad.addColorStop(.71,theme.under);grad.addColorStop(.8,"#10102184");grad.addColorStop(1,"#11102000");
      g.fillStyle=grad;g.fillRect(0,52,U,28);
      line(g,[[0,54],[U,54]],theme.lip,2.4);
      line(g,[[0,71],[U,71]],theme.ink,2.3);
      if(x%2===0) line(g,[[6,57],[U-6,57]],theme.trim+"78",.8);
    }
    if(!north) {
      g.fillStyle="#15132265";g.fillRect(0,0,U,13);
      line(g,[[0,14],[U,14]],theme.lip,2);
    }
    if(!west){g.fillStyle="#18142164";g.fillRect(0,0,10,U);line(g,[[12,1],[12,U-1]],theme.lip,1.7);}
    if(!east){g.fillStyle="#17122391";g.fillRect(62,0,10,U);line(g,[[60,1],[60,U-1]],theme.lip,1.8);}
    if(north&&south) {
      line(g,[[0,35],[U,35]],theme.lip+"50",.9);
      line(g,[[x%2===0?26:52,35],[x%2===0?26:52,60]],theme.lip+"45",.75);
    }
    for(let i=0;i<13;i++) {
      const k=random(x,y,i+47)*66,l=random(y,x,i+68)*66;
      g.fillStyle=i%3===0?"#e9dcc31f":"#00000035";g.fillRect(k+3,l+3,i%4===0?1.9:1,1);
    }
    g.restore();
  }
  function glow(g,x,y,r,color,strength=.34,ratio=.72) {
    g.save();g.translate(x,y);g.scale(1,ratio);
    const grad=g.createRadialGradient(0,0,1,0,0,r);
    grad.addColorStop(0,color+Math.round(strength*255).toString(16).padStart(2,"0"));
    grad.addColorStop(.5,color+Math.round(strength*90).toString(16).padStart(2,"0"));
    grad.addColorStop(1,color+"00");
    g.fillStyle=grad;g.fillRect(-r,-r,r*2,r*2);g.restore();
  }
  function windows(g,theme,i) {
    rounded(g,8,7,56,35,3,theme.under,"#172337",2.5);
    rounded(g,11,10,50,27,2,"#253d54",theme.lip,1.2);
    const gradient=g.createLinearGradient(12,9,38,38);
    gradient.addColorStop(0,theme.window+"90");gradient.addColorStop(1,"#2b3c58");
    g.fillStyle=gradient;g.fillRect(13,11,46,24);
    poly(g,[[13,28],[35,11],[43,11],[14,34]],"#caf6fc21");
    poly(g,[[36,35],[58,16],[58,21],[43,35]],"#caf6fc12");
    for(let t=0;t<5;t++)ellipse(g,15+random(i,t,5)*42,13+random(t,i,9)*18,t%3===0?1.15:.65,t%3===0?1.15:.65,t%3===0?"#f4cf90b0":"#d6ecff58");
    line(g,[[36,11],[36,36]],theme.wall,2.8);
    line(g,[[13,22],[60,22]],theme.wall,1.8);
    line(g,[[7,40],[65,40]],theme.lip,2.4);
    line(g,[[11,42],[61,42]],"#192134",2);
    poly(g,[[10,11],[18,10],[16,34],[12,37]],theme.desk+"dd");
    poly(g,[[61,10],[55,10],[57,33],[61,36]],theme.desk+"dd");
  }
  function chalkboard(g,theme) {
    rounded(g,7,8,58,39,4,theme.under,"#191724",2.5);
    rounded(g,10,11,52,32,1.5,"#293e3d",theme.trim+"ad",1.3);
    label(g,theme.room,36,23,"#dbe4c6cc",8.5,"ui-monospace, monospace");
    line(g,[[19,31],[25,32],[31,31],[45,31],[49,30]],"#c9e6d377",.8);
    line(g,[[16,35],[23,35],[27,36]],"#c6decc55",1);
    line(g,[[39,35],[50,35]],"#b6d2c855",1);
    line(g,[[10,43],[62,43]],theme.desk,3.8);
    line(g,[[47,41],[54,41]],"#e8d0bbde",1.6);
  }
  function shelf(g,theme,i) {
    rounded(g,10,11,52,40,3,"#171727",theme.lip,2.2);
    rounded(g,13,14,46,32,1,theme.under,theme.desk,1.6);
    const colors=["#bc805d","#9b877f","#8fa8a1","#7b7193","#d0aa78","#9b6876","#536e84"];
    let left=16;
    for(let k=0;k<8;k++) {
      const w=2.8+random(i,k,3)*2.1,h=10+random(i,k,8)*14;
      rounded(g,left,42-h,w,h,1,colors[(i+k)%colors.length]);
      line(g,[[left+.8,42-h+3],[left+w-.7,42-h+3]],"#fff2d859",.7);
      left+=w+1;
    }
    line(g,[[12,44],[60,44]],theme.desk,3);
    line(g,[[15,49],[15,53]],theme.ink,2.6);
    line(g,[[57,49],[57,53]],theme.ink,2.6);
  }
  function desk(g,theme,i) {
    ellipse(g,34,48,25,7,"#100e2560");
    rounded(g,11,24,49,21,3,theme.under,theme.ink,1.8);
    rounded(g,9,19,53,18,3,theme.desk,theme.lip,1.2);
    line(g,[[14,22],[55,22]],theme.trim+"82",.9);
    line(g,[[15,40],[15,47]],theme.ink,3);
    line(g,[[56,40],[56,47]],theme.ink,3);
    rounded(g,27,45,19,8,3,theme.lip,theme.ink,1);
    g.save();g.translate(23,28);g.rotate(-.16);
    rounded(g,-8,-4,16,8,1,i%2===0?"#7da39e":"#d49c7a","#221824",.8);
    line(g,[[-5,-2],[4,-2]],"#f4e1b870",.8);
    g.restore();
    g.save();g.translate(47,27);g.rotate(.26);
    rounded(g,-5,-3.6,10,7,1,"#d6c6ab","#382e36",.7);
    line(g,[[-3,0],[3,0]],"#7d6a62",.75);
    g.restore();
  }
  function plant(g,theme) {
    ellipse(g,36,52,20,6,"#110f2475");
    poly(g,[[25,34],[48,34],[44,51],[30,51]],theme.desk,theme.ink,1.8);
    rounded(g,24,32,25,6,2,theme.lip,theme.ink,1.1);
    for(const [a,b,c,d] of [[17,15,28,33],[36,7,38,35],[53,15,43,33],[60,27,46,36],[23,25,33,36]]) {
      line(g,[[36,35],[c,d],[a,b]],theme.plant,1.7);
      poly(g,[[a,b],[a+5,b+3],[c,d],[c-5,d-3]],theme.plant+"b5",theme.under,.65);
    }
  }
  function bell(g,theme) {
    rounded(g,22,10,28,35,6,theme.under,theme.lip,2);
    glow(g,36,34,25,theme.lamp,.38,1);
    ellipse(g,36,27,10,10,"#9d705e",theme.ink,1.5);
    ellipse(g,36,26,6,6,"#e8c68a",theme.trim,1);
    line(g,[[36,25],[36,32]],"#654837",1.5);
    line(g,[[30,39],[42,39]],theme.trim+"96",1.1);
  }
  function wallProps(g,rows,x,y,theme,chapter) {
    const s=!isWall(rows,x,y+1),n=!isWall(rows,x,y-1),e=!isWall(rows,x+1,y),w=!isWall(rows,x-1,y);
    if(!(n||s||e||w)) return;
    const seed=x+29*y+17*chapter;
    const p=random(x,y,91+chapter);
    g.save();g.translate(x*U,y*U);
    if(s) {
      if((y===0||y===1)&&x%4!==0&&p<.65) windows(g,theme,seed);
      else if((y===0||y===1)&&x%4===0) chalkboard(g,theme);
      else if(p>.72) desk(g,theme,seed);
      else if(p>.42) shelf(g,theme,seed);
      else if(p>.22) plant(g,theme);
      else if(p>.09) bell(g,theme);
    } else if(n && p>.68) {
      if(p>.83) desk(g,theme,seed); else shelf(g,theme,seed);
    } else if(e || w) {
      g.translate(e?42:30,40);g.scale(.66,.66);g.translate(-36,-36);
      if(p>.72) plant(g,theme);
      else if(p>.42) shelf(g,theme,seed);
      else if(p>.28) desk(g,theme,seed);
    }
    g.restore();
  }
  function openPool(g,rows,x,y,color,strength) {
    // Limit the bleed to the room, not onto solid walls or the outer frame.
    g.save();g.beginPath();
    const cx=Math.floor(x/U),cy=Math.floor(y/U);
    for(let iy=cy-2;iy<=cy+2;iy++) for(let ix=cx-2;ix<=cx+2;ix++)
      if(!isWall(rows,ix,iy)) g.rect(ix*U,iy*U,U,U);
    g.clip();glow(g,x,y,U*2.15,color,strength,.85);g.restore();
  }
  function markStart(g,x,y) {
    g.save();g.translate(x*U+U/2,y*U+U/2);
    ellipse(g,0,4,U*.36,U*.30,"#1e213d43","#e3d1a575",1.9);
    ellipse(g,0,4,U*.28,U*.23,null,"#efd6a63b",1.1);
    line(g,[[-9,9],[0,2],[9,9]],"#e9c99860",2);
    g.restore();
  }
  function makeBoard(rows,cols,theme,chapter,canvas) {
    const layer=(canvas.ownerDocument || document).createElement("canvas");
    const width=cols*U,height=rows.length*U;
    const scale=Math.min(1,Math.sqrt(2350000/(width*height)));
    layer.width=Math.max(1,Math.round(width*scale));layer.height=Math.max(1,Math.round(height*scale));
    const g=layer.getContext("2d",{alpha:false});
    if(!g) return layer;
    g.scale(layer.width/width,layer.height/height);
    g.fillStyle=theme.ink;g.fillRect(0,0,width,height);
    for(let y=0;y<rows.length;y++)for(let x=0;x<cols;x++)
      if(!isWall(rows,x,y))tileFloor(g,x,y,theme);
    for(let y=0;y<rows.length;y++)for(let x=0;x<cols;x++)
      if(isWall(rows,x,y))wallTile(g,rows,x,y,theme);
    for(let y=0;y<rows.length;y++)for(let x=0;x<cols;x++)
      if(isWall(rows,x,y))wallProps(g,rows,x,y,theme,chapter);
    let lampCount=0;
    for(let y=0;y<rows.length;y++)for(let x=0;x<cols;x++){
      const c=own(rows,x,y);
      if(c==="S") {openPool(g,rows,x*U+U/2,y*U+U/2,theme.lamp,.18);markStart(g,x,y);}
      else if(c==="E") openPool(g,rows,x*U+U/2,y*U+U/2,theme.lamp,.36);
      else if(c==="." && y>0 && isWall(rows,x,y-1) && random(x,y,chapter+12)>.82 && lampCount<10) {
        openPool(g,rows,x*U+U/2,y*U+U*.34,theme.lamp,.24);
        glow(g,x*U+U/2,y*U-6,30,theme.lamp,.35,.55);
        rounded(g,x*U+U/2-7,y*U-9,14,5,2,"#cab08d","#512f53",.8);
        lampCount++;
      }
    }
    if(chapter===4) {
      const top=g.createLinearGradient(0,0,0,height);
      top.addColorStop(0,"#ca8d6716");top.addColorStop(.38,"#00000000");top.addColorStop(1,"#16102528");
      g.fillStyle=top;g.fillRect(0,0,width,height);
    }
    return layer;
  }
  function plate(g,x,y,key,active,now,reduced) {
    const p=PAIRS[key];
    g.save();g.translate(x*U+U/2,y*U+U/2);
    if(active) glow(g,0,1,43,p.main,reduced ? .34 : .32+.06*Math.sin(now/180),.84);
    const top=active?-6:-10;
    const plateShape=[[-23,-14],[-13,-23],[13,-23],[23,-14],[23,13],[13,22],[-13,22],[-23,13]];
    poly(g,plateShape,"#191b2b","#1c1929",2.4);
    poly(g,[[-19,-10],[-11,-18],[11,-18],[19,-10],[19,10],[11,18],[-11,18],[-19,10]],active?p.low:"#343241",p.main,1.8);
    rounded(g,-13,top,26,21,6,active?p.main:"#2a2736",active?p.gleam:p.low,1.3);
    label(g,key.toUpperCase(),0,active?5:1,active?"#251f31":p.gleam,13);
    for(const sx of [-1,1]) for(const sy of [-1,1])ellipse(g,15*sx,13*sy,1,1,p.gleam+"b0");
    if(active)line(g,[[-7,14],[7,14]],p.gleam,1.2);
    g.restore();
  }
  function gate(g,rows,x,y,key,isOpen,now,reduced) {
    const p=PAIRS[key.toLowerCase()];
    const cx=x*U+U/2,cy=y*U+U/2;
    const horizontal=(Number(isWall(rows,x-1,y))+Number(isWall(rows,x+1,y)))>
      (Number(isWall(rows,x,y-1))+Number(isWall(rows,x,y+1)));
    g.save();g.translate(cx,cy);
    glow(g,0,0,isOpen?57:47,p.main,isOpen ? .24 : .12,.77);
    g.save();if(!horizontal)g.rotate(Math.PI/2);
    rounded(g,-33,-10,66,21,6,"#201824bb","#2b2538",1.3);
    for (const n of [-1,1]) {
      rounded(g,n*27-5,-14,10,28,3,"#252331",p.low,1.5);
      line(g,[[n*27-1,-9],[n*27+2,-9]],p.gleam,1.45);
      line(g,[[n*27-1,8],[n*27+2,8]],p.gleam,1.25);
    }
    if(isOpen) {
      line(g,[[-21,-5],[21,-5]],p.main+"72",1.6,[5,6]);
      line(g,[[-21,6],[21,6]],p.main+"46",1.2,[5,6]);
      for(const s of [-1,1])line(g,[[18*s,-8],[13*s,0],[18*s,8]],p.gleam+"a6",1.2);
    } else {
      rounded(g,-26,-8,52,16,3,p.low,p.main,1.5);
      for(let i=-21;i<=21;i+=7) {
        line(g,[[i-2,-6],[i+1,6]],"#171a2f9f",2.4);
        line(g,[[i,-6],[i+3,6]],p.gleam+"43",.8);
      }
    }
    g.restore();
    g.globalAlpha=isOpen?(reduced ? .87 : .78+.12*Math.sin(now/210)) : 1;
    rounded(g,-10,-10,20,20,5,isOpen?"#24413e":p.low,isOpen?p.gleam:p.main,1.6);
    label(g,key,0,.4,p.gleam,11.5);
    g.restore();
  }
  function drawExit(g,x,y,theme,now,reduced,won) {
    g.save();g.translate(x*U+U/2,y*U+U/2);
    const breathe=reduced?1:1+.16*Math.sin(now/260);
    glow(g,0,6,46,theme.lamp,.31*breathe,1.05);
    poly(g,[[-18,9],[18,9],[29,27],[-29,27]],"#eaae5944");
    poly(g,[[-11,7],[11,7],[18,24],[-17,24]],"#fce2a582");
    ellipse(g,0,23,27,6,"#321f3588");
    rounded(g,-23,-29,46,50,5,"#2c2633","#583c46",2.4);
    rounded(g,-17,-23,34,41,3,"#6b4c42","#deaa72",2);
    const gd=g.createLinearGradient(-13,-20,13,16);
    gd.addColorStop(0,"#fff0bb");gd.addColorStop(.85,"#e6a56a");gd.addColorStop(1,"#eeae77");
    rounded(g,-13,-20,26,35,2,gd);
    poly(g,[[13,-21],[25,-16],[25,21],[13,15]],"#997468","#35253c",1.5);
    line(g,[[19,-13],[22,-11],[22,14],[19,12]],"#c09b7b",1.1);
    ellipse(g,17,2,1.7,1.7,"#ffdf99");
    rounded(g,-15,-28,30,9,2,won?"#2d6c55":"#db9d6c","#4e3647",1);
    label(g,"ВЫХОД",0,-23.5,won?"#e6ffee":"#361e2e",6.4);
    line(g,[[-5,7],[0,2],[5,7]],"#7d503a",1.6);
    line(g,[[0,3],[0,11]],"#7d503a",1.45);
    g.restore();
  }
  function figure(g,p,now,reduced,ghost,index) {
    if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
    const atX=(p.x+.5)*U,atY=(p.y+.52)*U;
    const accent=ghost?GHOSTS[index%GHOSTS.length]:"#ffd477";
    const bob=reduced?0:Math.sin(now/(ghost?185:253)+index*1.72)*(ghost?2.7:1.15);
    g.save();g.translate(atX,atY);
    ellipse(g,0,20,18,6.6,ghost?accent+"23":"#150f236e");
    if(ghost)glow(g,0,4,36,accent,.19,.85);
    g.translate(0,bob);
    if(ghost)g.scale(.88,.88);
    const edge=ghost?accent:"#21192a";
    // A small offset outline behind each silhouette stays readable over wood and shadows.
    if(!ghost)ellipse(g,0,7,23,23,null,"#fac3765e",2.1);
    if(ghost) {
      poly(g,[[-18,2],[-20,15],[-13,22],[-6,19],[0,23],[7,19],[13,22],[20,15],[18,2]],accent+"35",edge,2.4);
      line(g,[[-15,12],[-12,16],[-6,14]],accent+"b5",1.3);
    } else {
      rounded(g,-11,11,8,11,2,"#403747","#241b2a",1);
      rounded(g,3,11,8,11,2,"#403747","#241b2a",1);
      rounded(g,-13,18,10,4,1.5,"#a09087","#241b2a",1);
      rounded(g,3,18,10,4,1.5,"#a09087","#241b2a",1);
    }
    poly(g,[[-10,-4],[-17,-1],[-20,10],[-12,14],[-10,9],[-8,17],[8,17],[11,10],[13,14],[20,10],[17,-1],[10,-4]],
      ghost?accent+"70":"#cf7d5e",edge,2.4);
    if(!ghost) {
      rounded(g,-11,2,22,10,2,"#9f6375","#512d47",1.2);
      line(g,[[-10,6],[10,6]],"#d39991",1.4);
      rounded(g,-5,9,10,6,2,"#e2a56b","#663f44",1.5);
      line(g,[[0,10],[0,15]],"#9c654f",1);
    }
    ellipse(g,0,-13,17,17,ghost?"#27394bdb":"#d99b6f",edge,ghost?2.4:2.1);
    poly(g,[[-15,-15],[-17,-22],[-10,-29],[2,-31],[11,-27],[16,-20],[14,-14],[6,-19],[0,-17],[-7,-18],[-14,-13]],
      ghost?accent+"9c":"#493345",edge,1.7);
    if(!ghost){
      line(g,[[-11,-25],[-7,-27],[-1,-28]],"#985d64",1.2);
      line(g,[[5,-24],[10,-22],[12,-19]],"#985d64",1.25);
    }
    ellipse(g,-5,-11,1.4,1.7,ghost?accent:"#39273b");
    ellipse(g,5,-11,1.4,1.7,ghost?accent:"#39273b");
    line(g,[[-2,-6],[0,-5],[3,-6]],ghost?accent+"d4":"#8d4c55",1.1);
    if(!ghost){
      ellipse(g,-9,-8,2.15,1.1,"#dfa184");
      ellipse(g,9,-8,2.15,1.1,"#dfa184");
    }
    if(ghost) {
      rounded(g,10,-29,17,16,5,"#25283e",accent,1.5);
      label(g,String(index+1),18.6,-21,accent,10.5);
      line(g,[[-21,0],[-24,4]],accent+"65",1.1);
      line(g,[[20,-6],[24,-3]],accent+"65",1.2);
    } else {
      ellipse(g,13,-24,3.8,4,"#ffe9a8","#714756",1.2);
    }
    g.restore();
  }

  function smoothEntities(canvas,state,now,reduced,token) {
    const positions=[state.player,...(state.echoes || [])].map(p=>p && {x:Number(p.x),y:Number(p.y)});
    let memo=motions.get(canvas);
    const elapsed=Number(state.elapsed ?? state.time ?? 0);
    if(!memo || memo.token!==token || now<memo.now || elapsed+.1<memo.elapsed ||
      positions.length!==memo.entities.length) {
      memo={token,elapsed,now,entities:positions.map(p=>({p,from:p,at:now}))};
      motions.set(canvas,memo);
    }
    memo.now=now;memo.elapsed=elapsed;
    return positions.map((p,i)=>{
      const e=memo.entities[i];
      if(!p || !e.p)return p;
      const duration=95;
      function at() {
        const f=reduced?1:Math.min(1,Math.max(0,(now-e.at)/duration));
        return {x:e.from.x+(e.p.x-e.from.x)*f,y:e.from.y+(e.p.y-e.from.y)*f};
      }
      if(p.x!==e.p.x||p.y!==e.p.y) {
        const prev=at();
        e.from=Math.abs(p.x-e.p.x)+Math.abs(p.y-e.p.y)>1.05 || reduced ? p : prev;
        e.p=p;e.at=now;
      }
      return at();
    });
  }
  function particles(g,rows,cols,theme,chapter,now,reduced,won) {
    const count=won?24:13;
    for(let i=0;i<count;i++) {
      const t=reduced?0:now/(won?880:4300);
      const x=random(i,chapter,76)*cols*U+(reduced?0:Math.sin(i+t)*U*.21);
      const rawY=random(i,chapter,81)*rows.length*U-t*(won?19:2.1);
      const hi=rows.length*U;
      const y=((rawY%hi)+hi)%hi;
      if(isWall(rows,Math.floor(x/U),Math.floor(y/U)))continue;
      g.globalAlpha=(won ? .74 : .29)*(.5+.5*(reduced?1:Math.sin(i*12+now/1400)**2));
      if(won&&i%5===0){
        line(g,[[x-3,y],[x+3,y]],i%2===0?theme.lamp:"#acf0dc",1.1);
        line(g,[[x,y-3],[x,y+3]],i%2===0?theme.lamp:"#acf0dc",1.1);
      }else ellipse(g,x,y,i%3===0?1.65:1.1,i%3===0?1.65:1.1,i%3===0?theme.lamp:"#d1cdd9");
    }
    g.globalAlpha=1;
  }
  function draw(canvas,state,now,opts={}) {
    if(!canvas||!state||!Array.isArray(state.rows)||!state.rows.length)return null;
    const rows=state.rows;
    const cols=Math.max(...rows.map(r=>r.length));
    if(!cols)return null;
    if(!Number.isFinite(now)) now=(typeof performance!=="undefined"?performance.now():Date.now());
    const chapter=Math.max(1,Math.min(THEMES.length,Math.floor(Number(state.chapter)||1)));
    const theme=THEMES[chapter-1];
    const rect=canvas.getBoundingClientRect();
    const width=Math.round(opts.width || rect.width || canvas.clientWidth || 384);
    const height=Math.round(opts.height || rect.height || canvas.clientHeight || 384);
    if(width<32||height<32)return null;
    const density=Math.min(opts.dpr || globalThis.devicePixelRatio || 1,2.25,Math.sqrt(2350000/(width*height)));
    const pw=Math.max(1,Math.round(width*density)),ph=Math.max(1,Math.round(height*density));
    if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
    const g=canvas.getContext("2d",{alpha:false});
    if(!g)return null;
    g.setTransform(pw/width,0,0,ph/height,0,0);
    const reduced=Boolean(opts.reducedMotion ?? opts.reduceMotion ??
      (globalThis.matchMedia && globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches));
    const pad=Math.max(3,Math.min(16,Math.min(width,height)*.031));
    const tile=Math.max(1,Math.min((width-2*pad)/cols,(height-2*pad)/rows.length));
    const originX=(width-cols*tile)/2,originY=(height-rows.length*tile)/2;

    const bg=g.createRadialGradient(width*.48,height*.43,0,width*.5,height*.56,Math.max(width,height)*.66);
    bg.addColorStop(0,theme.ambient+"cd");bg.addColorStop(.65,theme.ink);bg.addColorStop(1,"#111522");
    g.fillStyle=bg;g.fillRect(0,0,width,height);
    rounded(g,originX-5,originY-4,cols*tile+10,rows.length*tile+8,6,"#151524",theme.trim+"4c",1.4);
    const token=chapter+"|"+rows.join("\n");
    let board=boards.get(canvas);
    if(!board||board.token!==token){
      board={token,layer:makeBoard(rows,cols,theme,chapter,canvas)};
      boards.set(canvas,board);
    }

    g.save();g.translate(originX,originY);g.scale(tile/U,tile/U);
    g.imageSmoothingEnabled=true;g.drawImage(board.layer,0,0,cols*U,rows.length*U);
    const openness=state.open instanceof Set?state.open:new Set(Array.isArray(state.open)?state.open:[]);
    const party=[state.player,...(state.echoes||[])];
    for(let y=0;y<rows.length;y++)for(let x=0;x<cols;x++){
      const c=own(rows,x,y);
      if(c==="E")drawExit(g,x,y,theme,now,reduced,Boolean(state.won));
      else if(c==="a"||c==="b"||c==="c"){
        const occupied=state.plates?.[c] ?? party.some(p=>p && p.x===x && p.y===y);
        plate(g,x,y,c,Boolean(occupied),now,reduced);
      } else if(c==="A"||c==="B"||c==="C"){
        const isOpen=state.gates?.[c] ?? (openness.has(c)||openness.has(c.toLowerCase()));
        gate(g,rows,x,y,c,Boolean(isOpen),now,reduced);
      }
    }
    particles(g,rows,cols,theme,chapter,now,reduced,Boolean(state.won));
    const actors=smoothEntities(canvas,state,now,reduced,token);
    let renderOrder=actors.map((p,i)=>({p,i})).filter(a=>a.p).sort((a,b)=>
      (a.p.y-b.p.y)||(b.i-a.i));
    renderOrder.forEach(({p,i})=>{
      if(i!==0){
        // Ghosts may share the origin. A tiny visual offset retains their silhouettes without
        // making a different tile look occupied.
        const crowd=actors.some((a,j)=>a&&j!==i&&Math.abs(a.x-p.x)+Math.abs(a.y-p.y)<.13);
        const off=crowd?(i%2===0?-.15:.15):0;
        figure(g,{x:p.x+off,y:p.y-(crowd ? .09 : 0)},now,reduced,true,i-1);
      } else figure(g,p,now,reduced,false,0);
    });
    rounded(g,1,1,cols*U-2,rows.length*U-2,5,null,theme.trim+"76",2.9);
    g.restore();

    return {x:originX,y:originY,left:originX,top:originY,tile,cols,rows:rows.length,width,height};
  }

  let audio=null,soundEnabled=true,lastCue=Object.create(null);
  const NOTES={
    step:[[103,0,.05,.024,"triangle",76]],
    plate:[[261.63,0,.12,.064,"sine",322],[392,.068,.14,.037,"triangle",416]],
    gate:[[174.6,0,.21,.057,"triangle",106],[349.23,.055,.17,.036,"sine",440],[523.25,.13,.15,.035,"triangle",523.25]],
    off:[[262,0,.115,.035,"triangle",158]],
    echo:[[329.63,0,.23,.055,"sine",294],[440,.08,.28,.045,"triangle",515],[659.25,.17,.32,.034,"sine",701]],
    rewind:[[392,0,.23,.061,"triangle",246.9],[261.63,.085,.29,.047,"sine",174.6],[130.81,.16,.29,.044,"sine",110]],
    win:[[261.63,0,.26,.055,"triangle",261.63],[329.63,.08,.31,.054,"triangle",329.63],[392,.16,.34,.047,"triangle",392],[523.25,.24,.46,.046,"sine",523.25]],
    blocked:[[104,0,.085,.036,"triangle",72]],
    tap:[[293.66,0,.10,.040,"sine",311.13]],
  };
  const ALIASES={move:"step",press:"plate",release:"off",open:"gate",unlock:"gate",reset:"rewind",loop:"echo",replay:"echo",record:"echo",success:"win",chapter:"win",complete:"win",fail:"blocked",wall:"blocked",start:"tap",click:"tap"};
  function makeAudio() {
    const Factory=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Factory)return null;
    if(!audio||audio.state==="closed")audio=new Factory();
    return audio;
  }
  function setSound(enabled) {
    soundEnabled=Boolean(enabled);
  }
  function sound(cue) {
    if(!soundEnabled)return false;
    const key=ALIASES[cue]||cue;
    const notes=NOTES[key];
    if(!Array.isArray(notes))return false;
    const now=typeof performance!=="undefined"?performance.now():Date.now();
    const minGap=key==="step"?68:key==="blocked"?140:120;
    if(now-(lastCue[key]??-Infinity)<minGap)return false;
    try {
      const ctx=makeAudio();
      if(!ctx)return false;
      if(ctx.state==="suspended")ctx.resume().catch(()=>{});
      lastCue[key]=now;
      const at=ctx.currentTime+.012;
      for(const [hz,delay,len,volume,type,endHz] of notes){
        const osc=ctx.createOscillator(),gain=ctx.createGain(),t=at+delay;
        osc.type=type;
        osc.frequency.setValueAtTime(hz,t);
        osc.frequency.exponentialRampToValueAtTime(endHz,t+len);
        gain.gain.setValueAtTime(.0001,t);
        gain.gain.exponentialRampToValueAtTime(volume,t+Math.min(.035,len*.36));
        gain.gain.exponentialRampToValueAtTime(.0001,t+len);
        osc.connect(gain);gain.connect(ctx.destination);
        osc.addEventListener("ended",()=>{osc.disconnect();gain.disconnect();},{once:true});
        osc.start(t);osc.stop(t+len+.006);
      }
      return true;
    } catch {return false;}
  }
  globalThis.SchoolArt=Object.freeze({draw,sound,setSound});
})();

"use strict";
// Original M5 roster models (CC0). Units are pixels; model space faces north
// (-y), x east, z up, origin on the ground at the object's centre.
// Materials name palette ramps (art/palette.js); "house" is the remap band.

const M={
  olive:   {ramp:"olive",lo:2,hi:14},
  oliveDk: {ramp:"olive",lo:7,hi:15},
  steel:   {ramp:"steel",lo:2,hi:14,spec:0.25},
  steelDk: {ramp:"steel",lo:8,hi:15},
  track:   {ramp:"dark",lo:4,hi:15},
  house:   {ramp:"house",lo:0,hi:7},
  houseDk: {ramp:"house",lo:2,hi:7},
  glass:   {ramp:"glass",lo:0,hi:5,spec:0.6},
  concrete:{ramp:"rock",lo:1,hi:12},
  concDk:  {ramp:"rock",lo:6,hi:15},
  sand:    {ramp:"sand",lo:0,hi:5},
  earth:   {ramp:"earth",lo:3,hi:14},
  skin:    {ramp:"earth",lo:1,hi:8},
  light:   {ramp:"fire",lo:1,hi:2,glow:true},
  lightOff:{ramp:"fire",lo:9,hi:10,glow:true},
  greenLt: {ramp:"crystal",lo:1,hi:2,glow:true},
  crystal: {ramp:"crystal",lo:0,hi:7,spec:0.8},
  fire:    {ramp:"fire",lo:0,hi:6,glow:true},
  // Flame layers (flame() below): glow materials always take their lo
  // shade, so a flame needs a separate material per colour band.
  flameCore:{ramp:"fire",lo:2,hi:2,glow:true},
  flame:   {ramp:"fire",lo:4,hi:4,glow:true},
  flameTip:{ramp:"fire",lo:6,hi:6,glow:true},
  smoke:   {ramp:"rock",lo:9,hi:14},
  burnt:   {ramp:"dark",lo:6,hi:16},
  uniform: {ramp:"olive",lo:0,hi:9},
};

const box=(min,max,mat,extra={})=>({shape:"box",min,max,mat,...extra});
const cyl=(c,r,lo,hi,mat,axis="z",extra={})=>({shape:"cyl",c,r,lo,hi,mat,axis,...extra});
const sphere=(c,r,mat,extra={})=>({shape:"sphere",c,r,mat,...extra});
// The same parts shifted by [dx,dy,dz].
function moved(parts,[dx,dy,dz]){
  const add=v=>[v[0]+dx,v[1]+dy,v[2]+dz];
  return parts.map(p=>{
    const q={...p};
    if(p.min){q.min=add(p.min);q.max=add(p.max);delete q._planes;}
    if(p.c)q.c=add(p.c);
    if(p.at)q.at=add(p.at);
    if(p.shape==="cyl"){const ax=p.axis||"z",o={x:dx,y:dy,z:dz}[ax];q.lo=p.lo+o;q.hi=p.hi+o;}
    if(p.planes)q.planes=p.planes.map(({n,d})=>({n,d:d+n[0]*dx+n[1]*dy+n[2]*dz}));
    if(p.bounds)q.bounds=[add(p.bounds[0]),add(p.bounds[1])];
    return q;
  });
}
// A flame on a surface at (x,y,z): an orange body, a yellow core on the side
// the camera sees, a red tongue above and, from size 1 up, a smoke puff
// drifting east. One glow colour would draw as a flat white dot.
function flame([x,y,z],size=1,{smoke=true}={}){
  const r=1.1*size,f={noShadow:true};
  const out=[
    sphere([x,y,z+r*0.6],r,M.flame,f),
    sphere([x,y-r*0.1,z+r*1.5],r*0.6,M.flameTip,f),
    sphere([x,y+r*0.45,z+r*0.75],r*0.55,M.flameCore,f),
  ];
  if(smoke&&size>=1)out.push(sphere([x+r*0.9,y-r*0.4,z+r*2.6],r*0.75,M.smoke,f));
  return out;
}
// Arched roof (a quonset hut): a half-cylinder of radius r lying along y
// from y0 to y1 at centre x, on a floor at z0, as a convex prism of n facets
// (so the build-up clip can cut it like a box). roof: where damage decals sit.
function vault(x,y0,y1,z0,r,mat,n=7){
  const planes=[{n:[0,-1,0],d:-y0},{n:[0,1,0],d:y1},{n:[0,0,-1],d:-z0}];
  for(let i=0;i<n;i++){
    const a=Math.PI*(i+0.5)/n,nx=Math.cos(a),nz=Math.sin(a);
    const d=Math.cos(Math.PI/(2*n))*r;
    planes.push({n:[nx,0,nz],d:nx*x+nz*z0+d});
  }
  return {shape:"poly",mat,planes,bounds:[[x-r,y0,z0],[x+r,y1,z0+r]],
    roof:{min:[x-r*0.35,y0+1,z0+r*0.92],max:[x+r*0.35,y1-1,z0+r]}};
}
// Box with a sloped front: the top falls from ztop at y=yBack to zFront at
// y=yFront (yFront < yBack, i.e. the slope faces north).
function slope(min,max,zFront,mat){
  const [x0,y0,z0]=min,[x1,y1,z1]=max;
  // Plane through (y0,zFront) and (y1,z1): normal (0, -(z1-zFront), (y1-y0)) normalised.
  const ny=-(z1-zFront),nz=(y1-y0),l=Math.hypot(ny,nz);
  const n=[0,ny/l,nz/l];
  return {shape:"poly",mat,bounds:[min,max],planes:[
    {n:[-1,0,0],d:-x0},{n:[1,0,0],d:x1},{n:[0,-1,0],d:-y0},{n:[0,1,0],d:y1},{n:[0,0,-1],d:-z0},
    {n,d:n[1]*y0+n[2]*zFront}]};
}

// ----- fine detail -----
// Parts marked detail are drawn only at scale 2 and above (HD sheets and
// cameos, render.js); at 1x they would only add noise. ADR-0006.
const D=list=>list.map(p=>({...p,detail:true}));
const HZ={ramp:"fire",lo:2,hi:7};                 // hazard yellow
const CRANE={ramp:"fire",lo:1,hi:7,spec:0.2};
// Hazard stripes along x (dir "x") or y on a flat strip at height z.
function stripes(x0,y0,x1,y1,z,step=2,dir="x"){
  const out=[];let k=0;
  if(dir==="x")for(let x=x0;x<x1-0.01;x+=step,k++)out.push(box([x,y0,z],[Math.min(x1,x+step),y1,z+0.25],k%2?M.track:HZ));
  else for(let y=y0;y<y1-0.01;y+=step,k++)out.push(box([x0,y,z],[x1,Math.min(y1,y+step),z+0.25],k%2?M.track:HZ));
  return out;
}
// Raised seams across a roof (lines along y, every step in x, or along x).
function seams(x0,y0,x1,y1,z,step,dir="y",mat=M.steel){
  const out=[];
  if(dir==="y")for(let x=x0+step;x<x1-0.5;x+=step)out.push(box([x-0.3,y0,z],[x+0.3,y1,z+0.3],mat));
  else for(let y=y0+step;y<y1-0.5;y+=step)out.push(box([x0,y-0.3,z],[x1,y+0.3,z+0.3],mat));
  return out;
}
// A row of n windows on the south face y (the face the camera sees).
function windows(x0,x1,y,z0,z1,n,mat=M.glass){
  const out=[],w=(x1-x0)/n;
  for(let i=0;i<n;i++)out.push(box([x0+i*w+w*0.2,y,z0],[x0+(i+1)*w-w*0.2,y+0.4,z1],mat));
  return out;
}
// Roof vent: a steel box with a dark slot.
const vent=(x,y,z,w=2.4)=>[box([x-w/2,y-w/2,z],[x+w/2,y+w/2,z+1.2],M.steel),box([x-w/2+0.4,y+w/2,z+0.3],[x+w/2-0.4,y+w/2+0.2,z+0.9],M.track)];
// Ladder up a south face from z0 to z1.
function ladder(x,y,z0,z1){
  const out=[box([x-1,y,z0],[x-0.7,y+0.4,z1],M.steelDk),box([x+0.7,y,z0],[x+1,y+0.4,z1],M.steelDk)];
  for(let z=z0+1;z<z1;z+=1.4)out.push(box([x-1,y,z],[x+1,y+0.4,z+0.3],M.steelDk));
  return out;
}

// ----- vehicles -----
// Medium tank (MTNK): wide tracked hull with a round turret and long gun.
function tankBody(){
  const parts=[
    box([-7,-9,0],[-4,9,3],M.track),box([4,-9,0],[7,9,3],M.track),
    slope([-5.5,-8.5,1.5],[5.5,8,5],3,M.olive),
    box([-5.5,5,4.5],[5.5,8,5.5],M.house),
    box([-6.5,-2,3],[-5.5,6,4],M.house),box([5.5,-2,3],[6.5,6,4],M.house),
    // Fine detail, mostly seen in the HD sheet (ADR-0006): engine grille,
    // exhaust, headlights.
    ...D([0,1,2].map(i=>box([-4,5.5+i*0.9,5.5],[4,5.9+i*0.9,5.8],M.oliveDk))),
    ...D([cyl([4.6,7.2,0],0.55,5,6.6,M.steelDk),
      sphere([-3.8,-8.6,3.1],0.6,M.glass),sphere([3.8,-8.6,3.1],0.6,M.glass)]),
  ];
  // Track links across the top of each track, and road wheel hubs.
  for(let y=-8.4;y<9;y+=1.5)for(const x of [-7,4])parts.push(...D([box([x,y,3],[x+3,y+0.55,3.35],M.steelDk)]));
  for(const y of [-6,-2,2,6])for(const x of [-7.05,7.05])parts.push(...D([cyl([x,y,1.5],0.8,x-0.15,x+0.15,M.steel,"x")]));
  return parts;
}
function tankTurret(){
  return [
    cyl([0,1,0],4.4,5,8,M.olive),
    box([-2.6,-1,8],[2.6,3.5,8.8],M.house),
    cyl([0,-6,6.2],0.9,-9.4,-3,M.steel,"y"),
    cyl([0,-6,6.2],1.1,-10.4,-9.4,M.steelDk,"y"),
    box([-1.2,3,7.5],[1.2,5,9],M.oliveDk),
    // Fine detail: gun mantlet, commander's hatch, periscope, antenna.
    ...D([box([-1.8,-4.2,5.6],[1.8,-3,7.6],M.oliveDk),
      cyl([1.6,1.8,0],1.1,8.8,9.3,M.oliveDk),
      box([-2,-0.6,8.8],[-0.8,0.2,9.5],M.glass),
      cyl([-3,3.2,0],0.35,8,12.5,M.steelDk)]),
  ];
}
// Light vehicle (JEEP): fast four-wheeler with an open cab and a pintle gun.
function jeepBody(){
  return [
    cyl([-4.2,-4.5,1.7],1.7,-5.6,-2.8,M.track,"x"),cyl([-4.2,4.5,1.7],1.7,-5.6,-2.8,M.track,"x"),
    cyl([4.2,-4.5,1.7],1.7,2.8,5.6,M.track,"x"),cyl([4.2,4.5,1.7],1.7,2.8,5.6,M.track,"x"),
    slope([-3.8,-7,1.5],[3.8,7,4],2.6,M.olive),
    box([-3.8,-1,4],[3.8,0,6],M.steelDk),
    box([-3,-2.5,4],[3,-1,5.5],M.glass),
    box([-3.8,3,4],[3.8,6.5,4.8],M.house),
    // Detail: wheel hubs, headlights, bumper, spare wheel, grille.
    ...D([
      ...[[-5.65,-4.5],[-5.65,4.5],[5.65,-4.5],[5.65,4.5]].map(([x,y])=>cyl([x,y,1.7],0.7,x-0.1,x+0.1,M.steel,"x")),
      sphere([-2.6,-7.1,2.6],0.55,M.glass),sphere([2.6,-7.1,2.6],0.55,M.glass),
      box([-4,-7.6,1.2],[4,-7,1.8],M.steelDk),
      cyl([0,7.1,3.4],1.3,6.8,7.6,M.track,"y"),cyl([0,7.1,3.4],0.5,7.6,7.7,M.steel,"y"),
      ...seams(-2,-6.8,2,-4.5,2.75,0.8,"y",M.oliveDk),
    ]),
  ];
}
function jeepTurret(){
  return [
    cyl([0,2,4],1.6,4,6.6,M.steel),
    cyl([0,-1.5,6],0.6,-5.5,1,M.steelDk,"y"),
    box([-1.4,1.2,6],[1.4,2.8,7.6],M.house),
    ...D([box([-0.5,-1,6.5],[0.5,0,7],M.steel),cyl([-1.8,3,0],0.3,6,10,M.steelDk)]),
  ];
}
// Harvester (HARV): tracked collector with a ribbed drum across the front,
// a cab offset to the left and an open hopper heaped with crystal. stage
// 0-3 turns the drum (the ribs step sideways). House colour is trim only.
// harvesting: the drum throws crystal chips and dust ahead of it, in a
// different spray at each stage, so the four scoop frames read as motion.
function harvester(stage=0,harvesting=false){
  const parts=[
    box([-6.5,-7,0],[-4,8,2.6],M.track),box([4,-7,0],[6.5,8,2.6],M.track),
    box([-4.5,-6,1.5],[4.5,8,4],M.oliveDk),
    box([-5,-1,4],[5,8,8.5],M.olive),
    box([-4,0,8.5],[4,7,9.2],M.crystal),
    // The load heaps above the rim, so a full harvester reads as carrying
    // crystal at 1x too.
    sphere([-1.8,2.2,8.6],2.3,M.crystal),sphere([1.9,3.6,8.5],2.4,M.crystal),sphere([-0.6,5.4,8.4],1.9,M.crystal),
    box([-5,-1.2,8.5],[5,-0.2,9.4],M.house),
    // House colour on the hopper sides and cab roof, large enough to tell
    // whose harvester it is at a glance.
    box([-5.35,-0.5,4.6],[-5,7.6,7.8],M.house),box([5,-0.5,4.6],[5.35,7.6,7.8],M.house),
    box([-4.5,-5.4,7.5],[-0.5,-2,8.1],M.house),
    box([-4.5,-6,4],[-0.5,-2,7.5],M.olive),
    box([-4.2,-6.3,5.4],[-0.8,-5.8,7],M.glass),
    box([0.5,-6,4],[4,-3,5.5],M.steelDk),
    box([-5.5,-8,1.2],[-4.5,-5,2.6],M.steel),box([4.5,-8,1.2],[5.5,-5,2.6],M.steel),
    cyl([0,-9,1.8],1.7,-5.2,5.2,M.steelDk,"x"),
    // Detail: crystal chunks in the hopper, hopper ribs, exhaust, lights,
    // ladder, track links.
    ...D([
      ...[[-3.2,1],[3.2,1.4],[-3.1,5.8],[2.9,6],[0.4,1.2]].map(([x,y])=>sphere([x,y,9.1],0.9,M.crystal)),
      ...[1.5,3.5,5.5].map(y=>box([-5.3,y,4.5],[5.3,y+0.5,8.5],M.oliveDk)),
      cyl([3.5,-3.8,0],0.6,5.5,9,M.steelDk),
      sphere([-3.5,-6.5,6.6],0.5,M.glass),sphere([-1.5,-6.5,6.6],0.5,M.glass),
      ...ladder(3,8,2.5,8.4),
      ...[...Array(10).keys()].flatMap(i=>[box([-6.5,-6.8+i*1.5,2.6],[-4,-6.3+i*1.5,2.9],M.steelDk),box([4,-6.8+i*1.5,2.6],[6.5,-6.3+i*1.5,2.9],M.steelDk)]),
    ]),
  ];
  for(let r=-2;r<=2;r++){const x=r*2.1+(stage%4)*0.52;parts.push(cyl([x,-9,1.8],2.1,x-0.35,x+0.35,M.steel,"x"));}
  if(harvesting){
    const st=stage%4,f={noShadow:true};
    // Chips arc up from the drum; dust rolls out low on either side.
    for(let k=0;k<3;k++){
      const a=(st+k*1.3)/4*Math.PI,x=-3.5+((k*5+st*3)%8);
      parts.push(sphere([x,-9.8-Math.sin(a)*0.8,2.2+Math.sin(a)*2.4],0.65,M.greenLt,f));
    }
    parts.push(sphere([-4.5-st*0.4,-11+st*0.3,1.2],1.3+st*0.35,M.sand,f),sphere([4.5+st*0.4,-11+st*0.3,1.2],1.7-st*0.25,M.sand,f));
  }
  return parts;
}
// Mobile base vehicle (MCV): long truck carrying a folded construction yard,
// its crane boom laid along the deck and outrigger feet at the corners.
function mcv(){
  return [
    box([-7,-10,0],[-4.5,10,2.8],M.track),box([4.5,-10,0],[7,10,2.8],M.track),
    box([-5.5,-11,2],[5.5,10,4.5],M.oliveDk),
    slope([-5,-11.5,3.5],[5,-6,7.5],4.5,M.olive),
    box([-3.5,-10.4,4.6],[3.5,-8,6.2],M.glass),
    box([-5,-7.5,7.5],[5,-6,8.2],M.house),
    box([-5.5,-5,4.5],[5.5,8.5,8],M.concrete),
    box([-5.8,-4,5.6],[5.8,7.5,6.8],M.house),
    // The deck panel carries the owner's colour (the band along the sides
    // alone read only up close).
    box([-4.5,-4,8],[1,7.5,8.6],M.houseDk),
    cyl([3.5,6.3,8],1.1,8,9.9,M.steel),
    box([2.8,-4,9],[4.2,7.4,9.9],M.steel),
    box([2.9,-4,8],[4.1,-3,9],M.steelDk),
    ...[[-1,-1],[1,-1],[-1,1],[1,1]].map(([sx,sy])=>box(sx<0?[-8.2,sy*7-1,0.6]:[7.2,sy*7-1,0.6],sx<0?[-7.2,sy*7+1,2]:[8.2,sy*7+1,2],M.steel)),
    // Detail: deck seams, folded wall panels, cab lights, track links.
    ...D([
      ...seams(-4.5,-4,1,7.5,8.6,2.2,"x",M.concrete),
      ...windows(-5.5,5.5,8.5,5,7.6,3,M.concDk),
      sphere([-4,-11.8,4],0.5,M.glass),sphere([4,-11.8,4],0.5,M.glass),
      sphere([-4.5,-6.5,8.4],0.4,M.light),
      ...[...Array(13).keys()].flatMap(i=>[box([-7,-9.6+i*1.5,2.8],[-4.5,-9.1+i*1.5,3.1],M.steelDk),box([4.5,-9.6+i*1.5,2.8],[7,-9.1+i*1.5,3.1],M.steelDk)]),
    ]),
  ];
}

// ----- structures -----
// Concrete pad helper: a low slab covering the footprint.
const pad=(w,h,mat=M.concDk)=>box([-w/2+1,-h/2+1,0],[w/2-1,h/2-1,1],mat);
// Construction yard (FACT, 3x2): low hall, control cabin, and a tower crane
// (the yard's signature) whose jib swings a full turn while building (busy =
// 0..1 over the active animation). The jib, counterweight and hook turn
// about the mast with yaw, so they keep their shape at every angle.
function constructionYard({busy=0,blink=0}={}){
  const a=busy*Math.PI*2,mx=22,my=10,L=10.5;
  const jib=(x0,x1,z0,z1,mat,w=0.7)=>box([mx+x0,my-w,z0],[mx+x1,my+w,z1],mat,{yaw:a,at:[mx,my,0]});
  const tx=mx+Math.cos(a)*(L-1),ty=my+Math.sin(a)*(L-1);
  return [
    pad(72,48),
    box([-33,-8,1],[8,20,9],M.concrete),
    box([-33,-8,9],[8,-5,10],M.house),
    slope([-31,-12,1],[6,-8,9],1,M.concDk),
    // Roof hatches (where finished sections are lifted out) in a hazard-
    // yellow frame, and building stock on the pad in front of the hall.
    box([-29,-1,9],[3,17,9.6],{ramp:"fire",lo:3,hi:8}),
    box([-28,0,9],[-13.3,16,10.8],M.steelDk),box([-12.7,0,9],[2,16,10.8],M.steelDk),
    ...[0,1,2].map(i=>box([-31+i*0.6,20.6,1+i*1.1],[-17-i*0.6,22.6,2+i*1.1],M.steelDk)),
    box([-14,20.4,1],[-6,22.8,4.2],M.house),box([-4,20.6,1],[3,22.6,2.6],M.concrete),
    box([12,-4,1],[32,20,12],M.olive),
    box([14,-2,12],[30,10,15],M.glass),
    box([12,17,1],[32,20,12],M.house),
    // Crane in hazard yellow, so the yard's signature reads at 1x.
    box([mx-1.4,my-1.4,12],[mx+1.4,my+1.4,21],CRANE),
    box([mx-1.8,my-1.8,21],[mx+1.8,my+1.8,23],M.house),
    jib(-1,L,23,24.4,CRANE,0.9),
    jib(-4.5,-1.5,21.6,23.6,M.concDk,1.1),
    box([tx-1.1,ty-1.1,15],[tx+1.1,ty+1.1,17.2],M.steelDk),
    sphere([-30,-4,11],1.3,blink?M.light:M.lightOff),
    // Detail: roof seams and vents, hall windows and doors, cabin vents,
    // hazard stripes on the pad, crane cable.
    ...D([
      ...seams(-28,0,-13.3,16,10.8,2.4,"x",M.steelDk),...seams(-12.7,0,2,16,10.8,2.4,"x",M.steelDk),
      ...vent(-12,-2,9),...vent(-4,-2,9),
      ...windows(-32,-2,20,4,7,5),
      box([-6,20,1],[2,20.4,7],M.steelDk),
      ...vent(16,13,12),...vent(27,13,12),
      ...windows(13,31,20,6,9,3),
      ...stripes(-33,21,8,23,1,2),
      ...stripes(-35,-22,-33,22,1,2,"y"),
      box([tx-0.2,ty-0.2,17.2],[tx+0.2,ty+0.2,23],M.steel),
      ...[13.5,16,18.5].map(z=>box([mx-1.45,my-1.45,z],[mx+1.45,my+1.45,z+0.5],M.steelDk)),
    ]),
  ];
}
// Power plant (NUKE, 2x2): two cooling stacks with glowing vents.
function powerPlant({phase=0}={}){
  const glow=[M.light,M.lightOff][phase%2];
  return [
    pad(48,48),
    box([-21,-4,1],[21,20,7],M.concrete),
    box([-21,17,1],[21,20,7],M.house),
    cyl([-9,-2,0],8,1,15,M.steel),cyl([-9,-2,0],6,15,15.5,M.steelDk),
    cyl([10,-2,0],8,1,15,M.steel),cyl([10,-2,0],6,15,15.5,M.steelDk),
    box([-20,8,7],[-4,14,9],M.house),
    box([-2,6,7],[20,16,10],M.olive),
    sphere([-9,-2,15.2],2.4+0.6*(phase%2),glow),sphere([10,-2,15.2],2.4+0.6*((phase+1)%2),glow),
    // Detail: stack bands and ladders, pipe bridge, roof vents, windows.
    ...D([
      ...[5,10].flatMap(z=>[cyl([-9,-2,0],8.25,z,z+0.6,M.steelDk),cyl([10,-2,0],8.25,z,z+0.6,M.steelDk)]),
      ...ladder(-9,6,1,14.5),...ladder(10,6,1,14.5),
      cyl([0.5,4,5.5],0.8,-3,3,M.steelDk,"x"),
      ...vent(6,11,10),...vent(14,11,10),
      ...windows(-2,20,16,3,6,4),
      ...windows(-20,-4,20,3,5.5,3),
    ]),
  ];
}
// Refinery (PROC, 3x3): silo bank, processing hall and an unloading pad on
// the south side where the harvester docks. dump = 0..1 tips the hopper.
function refinery({lights=0,full=false,dump=0,siphon=-1}={}){
  const lit=full?(lights%2?M.light:M.lightOff):(lights%3===0?M.greenLt:M.lightOff);
  const tilt=dump*4;
  // While siphoning, the vats light up in turn as the crystal arrives.
  const vat=k=>siphon>=0&&((Math.round(siphon*4)+k)%2===0)?{ramp:"crystal",lo:0,hi:1,glow:true}:M.crystal;
  return [
    pad(72,72),
    // Silos open at the top on a vat of crystal: the link to the harvester's
    // load and the crystal fields.
    cyl([-22,-15,0],8,1,14,M.steel),cyl([-22,-15,0],6.3,14,14.6,vat(0)),
    cyl([-3,-15,0],8,1,14,M.steel),cyl([-3,-15,0],6.3,14,14.6,vat(1)),
    box([-32,-6,1],[18,14,12],M.concrete),
    box([-32,11,1],[18,14,12],M.house),
    box([18,-20,1],[34,14,16],M.olive),
    box([20,-18,16],[32,-4,18],M.house),
    box([-12,14,1],[16,34,2],M.concDk),
    box([-10,16,2],[14,32,3+tilt],M.steelDk),
    // Unloading: the load heaps on the platform as the harvester tips it.
    ...(dump>0.05?[sphere([2,24,2+tilt*0.6],2.5+dump*3.5,M.crystal),sphere([-3,27,2+tilt*0.4],1.5+dump*2.5,M.crystal)]:[]),
    box([-4,-4,12],[10,4,14],M.glass),
    sphere([-30,12,13],1.6,lit),sphere([16,12,13],1.6,lit),sphere([33,-6,17],1.6,lit),
    // Detail: silo bands and ladders, feed pipes, hall roof seams and vents,
    // windows, hazard stripes round the unloading pad.
    ...D([
      ...[4,8,12].flatMap(z=>[cyl([-22,-15,0],8.25,z,z+0.6,M.steelDk),cyl([-3,-15,0],8.25,z,z+0.6,M.steelDk)]),
      ...ladder(-22,-7,1,13.5),...ladder(-3,-7,1,13.5),
      cyl([-12.5,-15,11],0.9,-15,-10,M.steelDk,"x"),
      cyl([-22,-5,11.5],0.8,-8,-6,M.steelDk,"y"),cyl([-3,-5,11.5],0.8,-8,-6,M.steelDk,"y"),
      ...seams(-32,-6,-4,11,12,4,"y"),
      ...vent(-26,4,12),...vent(-18,4,12),
      ...windows(-30,-12,14,3,7,4),
      ...windows(20,32,14,8,12,3),
      ...vent(22,-12,18,2),...vent(30,-12,18,2),
      ...stripes(-12,34,16,35.2,1,2),
      ...stripes(-13.2,14,-12,35.2,1,2,"y"),...stripes(16,14,17.2,35.2,1,2,"y"),
    ]),
  ];
}
// Barracks (PYLE, 2x2): two arched huts (the silhouette no other roster
// building has), house-coloured doors, a mast and a flag that waves.
function barracks({wave=0}={}){
  const w=Math.sin(wave/10*Math.PI*2);
  const huts=[-12.5,5];
  return [
    pad(48,48),
    ...huts.map(x=>vault(x,-14.5,13,1,8,M.olive)),
    ...huts.flatMap(x=>[box([x-3,13,1],[x+3,13.6,6.5],M.house),box([x-2,13.2,1],[x+2,13.9,5.2],M.track)]),
    box([-4.5,-6,1],[-3,8,4],M.oliveDk),
    cyl([16,10,0],0.9,1,16,M.steel),
    box([16,10+w*0.6,12],[22,10.6+w*1.2,16],M.house),
    // Detail: ribs over the arches, end windows, sandbags along the front,
    // a drill-yard line.
    ...D([
      ...huts.flatMap(x=>[-10,-5,0,5,10].map(y=>vault(x,y,y+0.5,1,8.25,M.oliveDk,7))),
      ...huts.flatMap(x=>[box([x-6,13,3],[x-4.2,13.5,5],M.glass),box([x+4.2,13,3],[x+6,13.5,5],M.glass)]),
      ...[...Array(9).keys()].map(i=>box([-20+i*3.6,18.5,1],[-17+i*3.6,20.5,2.2],M.sand)),
      ...stripes(8,16,13,22,1,1.2,"y"),
      cyl([16,10,0],1.6,1,1.8,M.concrete),
    ]),
  ];
}
// Vehicle factory (WEAP, 3x3): tall assembly hall with a big south door.
// The door is drawn by the separate WEAP2 overlay (doorOnly) so the engine
// can animate it; open = 0..1.
function factory({open=0,doorOnly=false,damaged=false}={}){
  const door=[];
  const h=10*(1-open);
  if(h>0.4){
    door.push(box([-14,24,2+10-h],[14,26,12],damaged?{ramp:"steel",lo:11,hi:15}:M.steelDk));
    if(damaged)for(const x of [-9,-2,6])door.push(box([x,26,Math.max(2+10-h,4)],[x+2.5,26.3,12],M.burnt));
  }
  if(doorOnly)return door;
  return [
    pad(72,72),
    box([-32,-24,1],[32,24,12],M.concrete,{roof:false}),
    box([-32,-24,12],[32,-21,13.5],M.house,{roof:false}),
    // Sawtooth roof: four ridges, each with a glazed south face.
    ...[0,1,2,3].flatMap(i=>{const y0=-19+i*10.25,y1=y0+10.25;
      const t=slope([-30,y0,12],[30,y1,16],12.4,{ramp:"steel",lo:5,hi:14});t.roof={min:[-30,y1-3,15.9],max:[30,y1,16]};
      // The glazing faces away from the light; keep it bright (lit inside).
      return [t,box([-29,y1,12.6],[29,y1+0.35,15.7],{ramp:"glass",lo:0,hi:2,spec:0.6})];}),
    box([-16,24,1],[-14,30,13],M.olive),box([14,24,1],[16,30,13],M.olive),
    box([-16,28,13],[16,30,14.5],M.house),
    box([-14,25,1],[14,26,2],M.track),
    box([-12,26,0.2],[12,34,1],M.concDk),
    // Detail: roof trusses, skylight frames, vents, wall windows, hazard
    // stripes on the apron.
    ...D([
      ...[0,1,2,3].flatMap(i=>{const y1=-8.75+i*10.25;return [-24,-18,-12,-6,0,6,12,18,24].map(x=>box([x-0.3,y1+0.35,12.6],[x+0.3,y1+0.6,15.7],M.steel));}),
      ...vent(-20,-19.6,16),...vent(20,-19.6,16),
      ...windows(-32,-16,24,6,10,3),...windows(16,32,24,6,10,3),
      ...stripes(-12,33,12,34,1,2),
      ...stripes(-14,30,-12,34,1,1,"y"),...stripes(12,30,14,34,1,1,"y"),
    ]),
  ];
}
// Guard tower (GTWR, 1x1): sandbagged base, post and an armoured gun cab.
// Set south of centre so the cab and gun stay inside the 24x24 frame; house
// colour is a band round the cab, not the whole roof.
function guardTower(){
  return [
    cyl([0,4,0],7,0,2.2,M.sand),
    cyl([0,4,0],5,2.2,2.8,M.sand),
    cyl([0,4,0],2.6,2,8,M.concrete),
    box([-4.5,0,8],[4.5,7.5,11.5],M.olive),
    box([-5.3,-0.2,9.8],[5.3,8.6,10.8],M.house),
    box([-5,-0.5,11.5],[5,8,12.3],M.oliveDk),
    box([-3,-0.4,8.6],[3,0,9.6],M.glass),
    cyl([0,-1.5,9.2],0.6,-3.5,0,M.steelDk,"y"),
    // Detail: individual sandbags, a ladder, roof hatch and aerial.
    ...D([
      ...[...Array(10).keys()].map(i=>{const a=i/10*Math.PI*2;return box([Math.cos(a)*6-1,4+Math.sin(a)*6-0.7,1.4],[Math.cos(a)*6+1,4+Math.sin(a)*6+0.7,2.5],M.sand);}),
      ...ladder(0,6.6,2.8,8),
      cyl([1.5,4,0],1,12.3,12.7,M.olive),
      cyl([-3.5,6.5,0],0.25,12.3,15,M.steelDk),
    ]),
  ];
}

// ----- infantry -----
// Rifle infantry (E1). pose: {walk (0..1 phase), aim (bool), prone (bool),
// crawl phase, fall (0..1 death), kneel}. Faces north in model space.
function rifleman(p={}){
  const s=1;
  if(p.fall!==undefined){
    // Toppling backward: lean the soldier toward +y and lower him.
    const f=Math.min(1,p.fall);
    const lean=f*5;
    return [
      box([-1.6,-1+lean*0.4,0],[1.6,2+lean,Math.max(1.2,5.5-f*4.5)],M.uniform),
      sphere([0,lean+1,Math.max(1.4,7.6-f*6)],1.5,M.skin),
      sphere([0,lean+1.2,Math.max(1.8,8.2-f*6)],1.4,M.house),
      ...(f>0.5?[box([-3,lean-1,0],[3,lean+1.5,0.4],M.burnt)]:[]),
    ];
  }
  if(p.prone){
    const c=Math.sin((p.crawl||0)*Math.PI*2)*0.8;
    return [
      box([-1.6,-2,0],[1.6,4.5,1.8],M.uniform),
      box([-1.3,0.5,1.8],[1.3,3,2.6],M.oliveDk),
      box([-1.4+c*0.3,4.5,0],[-0.2+c*0.3,6.5,1.2],M.oliveDk),box([0.2-c*0.3,4.5,0],[1.4-c*0.3,6.5,1.2],M.oliveDk),
      sphere([0,-3.4,1.6],1.5,M.skin),sphere([0,-3.2,2.2],1.4,M.house),
      cyl([0.9,-6,1.2],0.45,-6.5,-2,M.steel,"y"),
      ...(p.flash?[sphere([0.9,-7.1,1.3],0.75,M.flame,{noShadow:true}),sphere([0.9,-6.9,1.6],0.4,M.flameCore,{noShadow:true})]:[]),
    ];
  }
  const ph=(p.walk||0)*Math.PI*2,st=Math.sin(ph)*1.4;
  const kneel=p.kneel?1.5:0;
  const parts=[
    box([-1.5,-0.6+st,0],[-0.2,0.8+st,3.2-kneel],M.oliveDk),
    box([0.2,-0.6-st,0],[1.5,0.8-st,3.2-kneel],M.oliveDk),
    box([-1.9,-1.1,3-kneel],[1.9,1.4,6.6-kneel],M.uniform),
    box([-1.5,1.4,3.6-kneel],[1.5,2.4,6.1-kneel],M.oliveDk),
    box([-1.9,-0.4,5.6-kneel],[1.9,0.6,6.6-kneel],M.house),
    sphere([0,0,7.7-kneel],1.4,M.skin),
    sphere([0,0.2,8.3-kneel],1.35,M.house),
  ];
  if(p.aim){
    parts.push(cyl([1.0,-3.2,6.2-kneel],0.5,-5.8,-0.8,M.steel,"y"));
    parts.push(box([0.4,-2.2,5.4-kneel],[1.8,-0.6,6.4-kneel],M.uniform));
    if(p.flash)parts.push(sphere([1.0,-5.9,5.6-kneel],0.8,M.flame,{noShadow:true}),sphere([1.0,-5.7,5.9-kneel],0.45,M.flameCore,{noShadow:true}));
  }else{
    parts.push(cyl([1.9,0.2,4],0.45,1.2,6.8-kneel,M.steel,"z"));
    parts.push(box([-2.6,-0.6,3.4-kneel],[-1.9,0.6,6-kneel],M.uniform));
  }
  if(p.wave){parts.push(box([-2.8,-0.6,6.4-kneel],[-1.9,0.6,6.4-kneel+2.6*p.wave],M.skin));}
  // Detail: belt, ammo pouches, helmet brim.
  parts.push(...D([
    box([-1.95,-1.15,3.6-kneel],[1.95,1.45,4.1-kneel],M.track),
    box([-1.6,-1.35,3.7-kneel],[-0.6,-1.1,4.6-kneel],M.oliveDk),box([0.6,-1.35,3.7-kneel],[1.6,-1.1,4.6-kneel],M.oliveDk),
    cyl([0,0.2,0],1.6,7.9-kneel,8.1-kneel,M.houseDk),
  ]));
  return parts;
}

module.exports={M,box,cyl,sphere,slope,flame,vault,moved,tankBody,tankTurret,jeepBody,jeepTurret,harvester,mcv,
  constructionYard,powerPlant,refinery,barracks,factory,guardTower,rifleman};


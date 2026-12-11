// Camera-only bounds. Do not add them to the vehicle's physics world.
const CELL=24, PROBE=.34;
const key=(i,j)=>i+':'+j;
export function palmCameraIndex(palms){
  const bins=new Map();
  for(const palm of palms){
    for(const o of [palm.trunk,palm.crown]){
      const r=o.radius+PROBE;
      for(let i=Math.floor((o.x-r)/CELL);i<=Math.floor((o.x+r)/CELL);i++)for(let j=Math.floor((o.z-r)/CELL);j<=Math.floor((o.z+r)/CELL);j++){
        const k=key(i,j);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(o);
      }
    }
  }
  function contact(o,a,v){
    const lo=o.bottom-PROBE,hi=o.top+PROBE;
    let enter=0,exit=1;
    if(Math.abs(v.y)<1e-8){if(a.y<lo||a.y>hi)return null;}
    else{const t=(lo-a.y)/v.y,u=(hi-a.y)/v.y;enter=Math.max(enter,Math.min(t,u));exit=Math.min(exit,Math.max(t,u));}
    if(enter>exit)return null;
    const dx=a.x-o.x,dz=a.z-o.z,rr=(o.radius+PROBE)**2;
    const aa=v.x*v.x+v.z*v.z, cc=dx*dx+dz*dz-rr;
    if(aa<1e-8)return cc<=0?enter:null;
    const b=dx*v.x+dz*v.z, discriminant=b*b-aa*cc;
    if(discriminant<0)return null;
    const root=Math.sqrt(discriminant);
    enter=Math.max(enter,(-b-root)/aa);exit=Math.min(exit,(-b+root)/aa);
    return enter<=exit?enter:null;
  }
  function cast(a,b){
    const v={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z};let nearest=null;
    for(let i=Math.floor(Math.min(a.x,b.x)/CELL);i<=Math.floor(Math.max(a.x,b.x)/CELL);i++)for(let j=Math.floor(Math.min(a.z,b.z)/CELL);j<=Math.floor(Math.max(a.z,b.z)/CELL);j++){
      for(const o of bins.get(key(i,j))||[]){
        const t=contact(o,a,v);if(t!==null&&(nearest===null||t<nearest.t))nearest={t,o};
      }
    }
    return nearest;
  }
  function at(p){return (bins.get(key(Math.floor(p.x/CELL),Math.floor(p.z/CELL)))||[]).filter(o=>contact(o,p,{x:0,y:0,z:0})!==null);}
  return {cast,at};
}

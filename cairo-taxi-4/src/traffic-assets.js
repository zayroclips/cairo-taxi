import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { modelUrl } from './character-asset.js';

const TYPES={fiat:'1980s-boxy-sedan',lada:'1980s-boxy-sedan',hatch:'teal-compact-hatchback',taxi:'white-taxi-sedan',taxired:'white-taxi-sedan',micro:'egyptian-microbus',tuk:'cairo-style-rickshaw.b117',bus:'city-transit-bus',truck:'japanese-kei-truck',deliverybike:'naked-street-motorcycle'};
export function createTrafficAssets(scene,compact){
  const requests=new Map(), states=new Map(), redBases=new WeakMap();
  let until=0;
  function load(slug){
    if(!requests.has(slug)) requests.set(slug,LoadAssetContainerAsync(modelUrl(slug+'-lod.glb'),scene).then(c=>{
      const mesh=c.meshes.find(m=>m.getTotalVertices()>0);
      if(!mesh)return null;
      // Clone into the scene: the template stays hidden but its instances render.
      const base=mesh.clone('trafficGLB:'+slug,null,true);base.parent=null;base.rotationQuaternion=null;base.rotation.set(0,0,0);base.position.set(0,0,0);base.scaling.set(1,1,1);
      base.computeWorldMatrix(true);const bounds=base.getBoundingInfo().boundingBox;
      const min=bounds.minimum.clone(), max=bounds.maximum.clone();
      base.isVisible=false;base.isPickable=false;

      return {base,min,max};
    }).catch(e=>{console.warn('Traffic asset did not load:',slug,e.message);return null;}));
    return requests.get(slug);
  }
  function attach(car){
    const slug=TYPES[car.model];if(!slug||states.has(car))return;
    const r={mesh:null};states.set(car,r);
    load(slug).then(g=>{
      if(!g)return;
      let template=g.base;
      if(car.model==='taxired'){
        if(!redBases.has(template)){
          const red=template.clone('trafficGLB:redTaxi',null,true);
          red.isVisible=false;red.material=template.material.clone('redTaxiPaint');
          red.material.albedoColor=Color3.FromHexString('#be574e');redBases.set(template,red);
        }
        template=redBases.get(template);
      }
      const node=template.createInstance('trafficDetail:'+car.model+':'+car.node.name);node.rotationQuaternion=null;node.isPickable=false;node.isVisible=true;node.visibility=1;
      const min=g.min,max=g.max,s=car.spec;
      node.scaling.set(s.width/(max.x-min.x),Math.min(s.height,3.2)/(max.y-min.y),s.length/(max.z-min.z));
      r.baseY=0.018-min.y*node.scaling.y;
      node.setEnabled(false);r.mesh=node;
    });
  }
  function update(cars,p,dt){
    until-=dt;
    if(until<=0){
      until=.3;
      const nearest=cars.filter(c=>c.visible).map(c=>({c,d:(c.node.position.x-p.x)**2+(c.node.position.z-p.z)**2})).filter(o=>o.d<(compact?115:220)**2).sort((a,b)=>a.d-b.d).slice(0,compact?4:10).map(o=>o.c);
      const wanted=new Set(nearest);
      for(const c of nearest)attach(c);
      for(const [c,s] of states)s.wanted=wanted.has(c);
    }
    for(const [c,s] of states){
      if(!s.mesh)continue;
      const on=s.wanted&&c.visible;
      s.mesh.setEnabled(on);
      c.node.isVisible=!on;if(c.trimNode)c.trimNode.isVisible=!on;
      if(c.rider){c.rider.setEnabled(on);if(on){c.rider.position.copyFrom(c.node.position);c.rider.rotation.y=c.node.rotation.y;}}
      if(on){s.mesh.position.set(c.node.position.x,s.baseY,c.node.position.z);s.mesh.rotation.y=c.node.rotation.y + Math.PI;}
    }
  }
  return {update,detailCount:()=>Array.from(states.values()).filter(s=>s.mesh?.isEnabled()).length};
}

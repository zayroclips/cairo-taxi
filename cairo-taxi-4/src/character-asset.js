import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import '@babylonjs/loaders/glTF/2.0/glTFLoader';
import '@babylonjs/loaders/glTF/glTFFileLoader';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_mesh_quantization';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Color3 } from '@babylonjs/core/Maths/math.color';

const containers = new WeakMap();
export function modelUrl(file) {
  const nested = /\/cairo-taxi-4\//.test(location.pathname) || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  return new URL((nested ? './' : './cairo-taxi-4/')  + 'models/' + file, location.href).href;
}
export function loadCharacters(scene) {
  if (!containers.has(scene)) {
    containers.set(scene, LoadAssetContainerAsync(modelUrl('walker.b116.glb'), scene).catch(e => {
      console.warn('Character asset did not load:',e.message);
      return null;
    }));
  }
  return containers.get(scene);
}
let id=0;
export function humanActor(scene) {
  const root = new TransformNode('humanActor'+(++id),scene);
  root.setEnabled(false);
  let ready=false, current=null, groups=[], outfit=null, request='idle', enabled=false;
  const tint=['#ffffff','#e3c5a7','#a8c2ad','#bcc9e5','#d8bdb8','#b8a58d'];
  function play(name, speed=1){
    request=name; if(!ready || !enabled)return;
    const next=groups.find(g=>g.name.endsWith(':'+name)) || groups.find(g=>g.name.endsWith(':idle'));
    if(next===current){if(next)next.speedRatio=speed;return;}
    if(current)current.stop();current=next;if(next){next.start(true,speed);next.speedRatio=speed;}
  }
  function show(on){
    if(on===enabled)return;
    enabled=on;root.setEnabled(on&&ready);
    if(on)play(request);else if(current){current.stop();current=null;}
  }
  function tone(i){if(outfit)outfit.albedoColor=Color3.FromHexString(tint[(i>>>0)%tint.length]);}
  const n=id;
  const loaded=loadCharacters(scene).then(c=>{
    if(!c)return false;
    const a=c.instantiateModelsToScene(name=>'actor'+n+':'+name,true,{doNotInstantiate:true});
    for(const child of a.rootNodes)child.parent=root;
    for(const m of root.getChildMeshes()){m.isPickable=false;if(m.material)outfit=m.material;}
    groups=a.animationGroups;
    ready=true;tone(n);root.setEnabled(enabled);if(enabled)play(request);
    return true;
  });
  return {root,ready:()=>ready,loaded,show,play,tone};
}

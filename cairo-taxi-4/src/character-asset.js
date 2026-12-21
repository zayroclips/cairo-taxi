import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import '@babylonjs/loaders/glTF/2.0/glTFLoader';
import '@babylonjs/loaders/glTF/glTFFileLoader';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_mesh_quantization';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';

const containers = new WeakMap(), colors = new WeakMap();
function outfitTexture(scene, i){
  if(!colors.has(scene))colors.set(scene,new Map());
  const palette=colors.get(scene);
  if(!palette.has(i))palette.set(i,new Texture(modelUrl('walker-colors-'+i+'.b117.jpg'),scene,false,false));
  return palette.get(i);
}
export function modelUrl(file) {
  /* b747: على الجذر الرسمي الموديلات في cairo-taxi-4/models · في لينك الديف في models
     جنبه · وأي مكان تاني (حزمة CrazyGames/itch أو سيرفر محلي) الموديلات في ./models.
     قبل كده أي استضافة غير الجذر كانت بتطلب ./cairo-taxi-4/models وترجع 404. */
  const p = location.pathname || '/';
  const isDev = /\/cairo-taxi-4\//.test(p);
  const isRootSite = !isDev && /\/cairo-taxi\/?$/.test(p);
  const base = isRootSite ? './cairo-taxi-4/' : './';
  return new URL(base + 'models/' + file, location.href).href;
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
export function humanActor(scene, opts) {
  const root = new TransformNode('humanActor'+(++id),scene);
  root.setEnabled(false);
  let ready=false, current=null, groups=[], outfit=null, request='idle', enabled=false;
  let style=id%18, toneEpoch=0;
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
  function tone(i){
    style=(i>>>0)%18;
    if(!outfit)return;
    const epoch=++toneEpoch,t=outfitTexture(scene,style);
    const apply=()=>{if(toneEpoch===epoch)outfit.albedoTexture=t;};
    if(t.isReady())apply();else t.onLoadObservable.addOnce(apply);
  }
  const n=id;
  const loaded=loadCharacters(scene).then(c=>{
    if(!c)return false;
    /* b808: المشاة في الشارع محتاجين هيكل وحركة مستقلين لكل نسخة — مع doNotInstantiate
       الهياكل والحركات بتتشارك، فكل النسخ بتتحرك وبتترسم في مكان واحد. */
    const a=c.instantiateModelsToScene(name=>'actor'+n+':'+name,true,{doNotInstantiate:!(opts&&opts.independent)});
    for(const child of a.rootNodes)child.parent=root;
    for(const m of root.getChildMeshes()){m.isPickable=false;if(m.material)outfit=m.material;}
    groups=a.animationGroups;
    ready=true;tone(style);root.setEnabled(enabled);if(enabled)play(request);
    return true;
  });
  return {root,ready:()=>ready,loaded,show,play,tone};
}

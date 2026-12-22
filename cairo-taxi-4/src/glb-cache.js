/* b948 (الإدارة): الموديل الواحد كان بيتحمّل مرتين — تاكسي اللاعب ومحمّل عربيات
   المرور كل واحد بيعمل طلب `LoadAssetContainerAsync` لوحده (٣٥٢ كيلو × ٢، يعني
   ~١٫٨ ث على 3G). الكاش ده بيخلي الطلب واحد ومشترك، وكل مستهلك بيعمل نسخته
   (clone) من نفس الحاوية، فمفيش أي تغيير في الشكل. */
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
/* b1247: ديكودر Draco محلى (مش CDN) — الواجهات المضغوطة بتفك هنا. الملفين
   draco_wasm_wrapper_gltf.js (٥٨ ك.ب) و draco_decoder_gltf.wasm (١٩٢ ك.ب) بيتنسخوا مع البيلد. */
import { DracoCompression } from '@babylonjs/core/Meshes/Compression/dracoCompression';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_draco_mesh_compression';
try {
  DracoCompression.Configuration = { decoder: {
    wasmUrl: 'draco_wasm_wrapper_gltf.js',
    wasmBinaryUrl: 'draco_decoder_gltf.wasm',
    fallbackUrl: 'draco_wasm_wrapper_gltf.js',
  } };
} catch (e) { console.warn('[DRACO] config failed', e); }

const cache = new Map();

export function loadGLB(scene, url) {
  const key = ((scene && scene.uid) || 'scene') + '|' + url;
  let p = cache.get(key);
  if (!p) {
    p = LoadAssetContainerAsync(url, scene);
    /* لو الطلب فشل منشيلهوش من الكاش كحاوية ناجحة — بنشيله عشان محاولة تانية
       تقدر تعيد التحميل بدل ما تفضل شايلة رفض دائم. */
    p = p.catch((e) => { cache.delete(key); throw e; });
    cache.set(key, p);
  }
  return p;
}

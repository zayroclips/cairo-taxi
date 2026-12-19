/* b948 (الإدارة): الموديل الواحد كان بيتحمّل مرتين — تاكسي اللاعب ومحمّل عربيات
   المرور كل واحد بيعمل طلب `LoadAssetContainerAsync` لوحده (٣٥٢ كيلو × ٢، يعني
   ~١٫٨ ث على 3G). الكاش ده بيخلي الطلب واحد ومشترك، وكل مستهلك بيعمل نسخته
   (clone) من نفس الحاوية، فمفيش أي تغيير في الشكل. */
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';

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

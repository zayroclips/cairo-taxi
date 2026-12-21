// مسار على شبكة الشوارع — بدل خط مستقيم بيقطع المبانى.
// الشبكة فى city.js: ١١ شارع طول (axis 'z'، x ثابت) و١١ شارع عرض (axis 'x'، z ثابت)،
// كلهم على مسافة GRID.sp من بعض. أى مسار هنا بيتكوّن من قطع أفقية ورأسية على خطوط
// منتصف الشوارع، فمفيش قطعة بتعدّى بلوك.
import { GRID } from './city.js';

const gx = (i) => GRID.g0 + i * GRID.sp;
const gz = (j) => GRID.g0 + j * GRID.sp;
const ci = (v) => Math.max(0, Math.min(GRID.n - 1, v));
const nearI = (x) => ci(Math.round((x - GRID.g0) / GRID.sp));
const nearJ = (z) => ci(Math.round((z - GRID.g0) / GRID.sp));

/* مسار من نقطة لنقطة على الطرق. بيرجّع مصفوفة نقاط {x,z} من غير تكرار. */
export function roadRoute(from, to) {
  if (!from || !to) return [];
  const i0 = nearI(from.x), j0 = nearJ(from.z);
  const i1 = nearI(to.x), j1 = nearJ(to.z);
  /* آخر قطعة لازم تبقى **عمودية على الشارع** (قصيرة)، مش على طوله — وإلا بتمشى
     جوه البلوك. فبنقرر من الأول: الهدف أقرب لشارع طول ولا عرض؟ */
  const endOnNS = Math.abs(to.x - gx(i1)) <= Math.abs(to.z - gz(j1));
  const pts = [];
  const push = (x, z) => {
    const p = pts[pts.length - 1];
    if (!p || Math.hypot(p.x - x, p.z - z) > 2) pts.push({ x, z });
  };
  const dNS = Math.abs(from.x - gx(i0));   // بُعد البداية عن أقرب شارع طول
  const dEW = Math.abs(from.z - gz(j0));   // وبُعدها عن أقرب شارع عرض
  if (dNS <= dEW) {
    push(gx(i0), from.z);                  // اطلع على شارع الطول
    push(gx(i0), gz(j1));                  // امشى عليه لحد شارع العرض بتاع الهدف
    if (endOnNS) { push(gx(i1), gz(j1)); push(gx(i1), to.z); }
    else push(to.x, gz(j1));
  } else {
    push(from.x, gz(j0));                  // اطلع على شارع العرض
    push(gx(i1), gz(j0));                  // امشى عليه لحد شارع الطول بتاع الهدف
    if (endOnNS) push(gx(i1), to.z);
    else { push(gx(i1), gz(j1)); push(to.x, gz(j1)); }
  }
  push(to.x, to.z);
  return pts;
}

/* أول نقطة على المسار أبعد من مسافة معيّنة — دى اللى السهم بيشاور عليها. */
export function nextWaypoint(route, from, minD) {
  if (!route || !route.length || !from) return null;
  const d = minD == null ? 8 : minD;
  for (let i = 0; i < route.length; i++) {
    const p = route[i];
    if (Math.hypot(p.x - from.x, p.z - from.z) >= d) return p;
  }
  return route[route.length - 1];
}

/* طول المسار بالأمتار — للتشخيص وللتأكد إن المسار معقول. */
export function routeLength(route) {
  let L = 0;
  for (let i = 1; i < (route || []).length; i++) L += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z);
  return L;
}

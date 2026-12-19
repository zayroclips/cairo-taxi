/* b421 (خطة كلود ٥٫٤ / سطر ٢٠١٣): حواجز فيزيائية غير مرئية على حافتَي مسار السباق.
   قطعة كل ١٢ م (مش قطعة واحدة طويلة، عشان الـbroadphase)، سمك ٠٫٥ م وارتفاع ١٫٢ م،
   على بعد عرض/٢ + ٠٫٦ من منتصف المسار. بتتبني مع build() وبتتشال مع dispose()،
   فالشوارع بترجع زي ما كانت أول ما اللاعب يخرج من السباق. */
export function buildBarriers(world, RAPIER, track, opts = {}) {
  if (!world || !RAPIER || !track || !track.pts || track.pts.length < 8) return { count: 0, dispose() {} };
  /* b436 (المالك/الأداء): ٣٣٠ كولَيدر على ٣٣٠ جسم = حمل زيادة على السباق. القطعة بقت
     أطول (٢٤ م) وكل الحواجز على جسم ثابت واحد — نفس حدود الحلبة بالظبط، نص عدد
     الكولَيدرات، وجسم واحد بدل ١٦٥. */
  const CHUNK = opts.chunk || 24;          // طول القطعة بالمتر
  const THICK = opts.thick || 0.5;         // السمك — الخطة بتطلب ≥ ٠٫٥ م
  const HEIGHT = opts.height || 1.2;
  const PAD = opts.pad ?? 0.6;
  const defW = opts.defaultWidth || 9;
  const pts = track.pts, n = pts.length;
  const bodies = [], colliders = [];

  /* نمشي على المسار بطول القوس، كل خطوة CHUNK متر، وعند كل خطوة بنحط صندوق
     على كل جنب. الاتجاه من نقطة البداية للنهاية، والعمودي عليه هو اتجاه الجنب. */
  const at = (dist) => {
    const L = track.len;
    let d = ((dist % L) + L) % L;
    let i = 0;
    while (i < n - 1 && track.cum[i + 1] < d) i++;
    const seg = Math.max(1e-6, track.cum[i + 1] - track.cum[i]);
    const f = (d - track.cum[i]) / seg;
    const a = pts[i], b = pts[(i + 1) % n];
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, dx: a.dx, dz: a.dz, w: a.roadW || defW };
  };

  const L = track.len;
  const rootBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  bodies.push(rootBody);
  for (let d = 0; d < L; d += CHUNK) {
    const len = Math.min(CHUNK, L - d);
    if (len < 1) continue;
    const a = at(d), b = at(d + len);
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    const vx = b.x - a.x, vz = b.z - a.z;
    const segLen = Math.hypot(vx, vz);
    if (segLen < 0.05) continue;
    const ux = vx / segLen, uz = vz / segLen;
    const nx = -uz, nz = ux;                       // عمودي على المسار
    const yaw = Math.atan2(ux, uz);
    const rot = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    const halfLen = segLen / 2 + 0.15;             // تراكب بسيط — مفيش فتحات بين القطع
    for (const side of [1, -1]) {
      const off = (a.w || defW) / 2 + PAD;
      const cx = mx + nx * off * side, cz = mz + nz * off * side;
      /* b862 (مينا): الحاجز كان بيقطع الشارع المتقاطع — عند خط البداية كان فيه حاجزين
         على x=12 وx=156 بطول ٢٤ متر والفجوة بينهم ٠٫٩ متر، فالعربية مستحيل تعدّي.
         بنسيب فتحة ٨ متر على الأقل عند أي شارع متقاطع. */
      /* b863: فتحة ٨ متر عند كل شارع متقاطع. الحاجز طوله ٢×halfLen في اتجاه واحد،
         فلو امتداده بيغطّي مركز شارع متقاطع (بعرض الشارع) بنشيله. */
      if (opts.streets && opts.streets.length) {
        const alongIsX = Math.abs(ux) > Math.abs(uz);
        const GAP = 4;
        let blocked = false;
        for (const st of opts.streets) {
          if (st.axis === 'z') {
            // شارع بيمشي في z عند x = st.c
            if (alongIsX) {
              // الحاجز بيمشي في x → بيقطع الشارع ده لو امتداده بيغطي مركزه
              if (Math.abs(cx - st.c) < halfLen + st.w / 2 + GAP) { blocked = true; break; }
            } else {
              // موازي — ممنوع يبقى جوّه أسفلت الشارع
              if (Math.abs(cx - st.c) < st.w / 2 + 2) { blocked = true; break; }
            }
          } else {
            // شارع بيمشي في x عند z = st.c
            if (!alongIsX) {
              if (Math.abs(cz - st.c) < halfLen + st.w / 2 + GAP) { blocked = true; break; }
            } else {
              if (Math.abs(cz - st.c) < st.w / 2 + 2) { blocked = true; break; }
            }
          }
        }
        if (blocked) continue;
      }
      /* b816 (الإدارة): الحاجز كان بيردّ العربية ١٨ م لما تخبطه وهي مش شايفاه.
         بقى «سور» ناعم: صفر ارتداد واحتكاك ضعيف، فالعربية بتزحلق على حرفه
         بدل ما ترتد — والإحساس إن الطريق لَفّ مش إن فيه حيطة. */
      const cd = RAPIER.ColliderDesc.cuboid(THICK / 2, HEIGHT / 2, halfLen).setTranslation(cx, HEIGHT / 2, cz).setRotation(rot).setRestitution(0).setFriction(0.02);
      colliders.push(world.createCollider(cd, rootBody));
    }
  }

  return {
    count: colliders.length,
    dispose() {
      for (const c of colliders) { try { world.removeCollider(c, false); } catch (e) {} }
      for (const b of bodies) { try { world.removeRigidBody(b); } catch (e) {} }
      colliders.length = 0; bodies.length = 0;
    }
  };
}

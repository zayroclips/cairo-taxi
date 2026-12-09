/* أنظمة المهمات والقصة والتحديات والمكافآت — ربط الموديولات باللعبة
   Systems bridge: builds the mission/story/challenge/reward systems on top of the
   game's own world, car and save, so there is one mission flow, one HUD line and one wallet. */
(function (CT) {
  'use strict';
  const SV = CT.save, G = CT.game, M = CT.map, UI = CT.ui;
  const SYS = CT.SYS = { hud: null, offer: null, next: 0, pending: null };


  /** أرشيف المهمات القديمة — نفس المحتوى بس بأهداف check على إحصائيات اللعبة */
  const G0 = () => CT.game, PR = () => CT.save.profile;
  SYS.archiveChapter = {
    id: 'ch-archive', no: 4, title: 'أرشيف الكورنيش', sub: 'المهمات القديمة زي ما هي',
    intro: [{ who: 'عم صابر', role: 'اللاسلكي', text: 'دي شغلانات قديمة من أيام أول وردية… لسه محتاجة تتعمل. اختار اللي يعجبك.' }],
    missions: [
      { id: 'ar-trips', title: 'وصّل ٣ ركاب', type: 'pickup', brief: '٣ ركاب ورا بعض. الكورنيش بيعرفك دلوقتي.',
        payout: { cash: 100, parts: 1, rep: 8 },
        steps: [{ kind: 'check', test: () => ((PR().stats && PR().stats.trips) || 0) >= 3, label: 'وصّل ٣ ركاب' }] },
      { id: 'ar-drift', title: 'دريفت ٣ ثواني', type: 'pickup', brief: 'الدريفت هو اللي بيعرّف الناس بيك.',
        payout: { cash: 80, parts: 1, rep: 6 },
        steps: [{ kind: 'check', test: () => (G0().stats.drift || 0) >= 3, label: 'اعمل دريفت ٣ ثواني' }] },
      { id: 'ar-maadi', title: 'زور المعادي', type: 'pickup', brief: 'المعادي أهدى، بس البوليس صاحي.',
        payout: { cash: 120, parts: 1, rep: 9 },
        steps: [{ kind: 'check', test: () => (G0().travel || 0) > 300 && !!(PR().visited && PR().visited['المعادي']), label: 'روح المعادي' }] },
      { id: 'ar-air', title: 'طيران ٢ ثانية', type: 'pickup', brief: 'أول طيران… الكوبري بقى منصتك.',
        payout: { cash: 150, parts: 2, rep: 10 },
        steps: [{ kind: 'check', test: () => (G0().stats.airMax || 0) >= 2, label: 'اطير ثانيتين' }] },
      { id: 'ar-tips', title: 'بقشيش ١٥٠ ج.م', type: 'pickup', brief: 'البقشيش بيبني اسم، مش بس فلوس.',
        payout: { cash: 200, parts: 2, rep: 12 },
        steps: [{ kind: 'check', test: () => (G0().stats.tips || 0) >= 150, label: 'اجمع ١٥٠ بقشيش' }] },
      { id: 'ar-zamalek', title: 'زور الزمالك', type: 'pickup', brief: 'الزمالك بتفتح لك الجزيرة.',
        payout: { cash: 150, parts: 2, rep: 10 },
        steps: [{ kind: 'check', test: () => (G0().travel || 0) > 300 && !!(PR().visited && PR().visited['الزمالك']), label: 'روح الزمالك' }] },
      { id: 'ar-citystars', title: 'وصّل راكب لسيتي ستارز', type: 'pickup', destination: 'سيتي ستارز', brief: 'مدينة نصر مش بعيدة لما تعرف الطريق.',
        payout: { cash: 250, parts: 2, rep: 14 } },
      { id: 'ar-combo', title: 'كومبو ×٥', type: 'pickup', brief: 'كومبو ×٥… الناس بتصوّرك.',
        payout: { cash: 300, parts: 3, rep: 16 },
        steps: [{ kind: 'check', test: () => (G0().stats.combo || 0) >= 5, label: 'اعمل كومبو ×٥' }] },
      { id: 'ar-baron', title: 'وصّل راكب لقصر البارون', type: 'pickup', destination: 'قصر البارون', brief: 'مصر الجديدة بتحب الطرب والسواقة النضيفة.',
        payout: { cash: 250, parts: 2, rep: 14 } },
      { id: 'ar-escape', title: 'اهرب من البوليس', type: 'pickup', brief: 'هربت من البوليس! بقيت أسطورة.',
        payout: { cash: 300, parts: 3, rep: 18 },
        steps: [{ kind: 'check', test: () => (G0().stats.esc || 0) >= 1, label: 'اهرب من البوليس' }] },
      { id: 'ar-speed', title: 'سرعة ٢٠٠ كم/س', type: 'pickup', brief: '٢٠٠ كم/س على الكورنيش… أسطورة القاهرة.',
        payout: { cash: 400, parts: 3, rep: 20 },
        steps: [{ kind: 'check', test: () => (G0().stats.topKmh || 0) >= 200, label: 'اوصل ٢٠٠ كم/س' }] }
    ]
  };

  SYS.build = function () {
    const R = CT.Rewards, S = CT.Story, MS = CT.Missions, CH = CT.Challenges;
    if (!R || !S || !MS || !CH) { console.warn('[systems] موديول ناقص'); return SYS; }

    SYS.bus = MS.createBus();

    // محفظة واحدة: كل الفلوس بتروح على CT.save.profile.money
    SYS.rewards = R.createRewards({
      wallet: {
        add(n) { SV.profile.money = Math.max(0, (SV.profile.money || 0) + n); SV.commit(); },
        get() { return SV.profile.money || 0; }
      }
    });

    const vehicle = {
      position: () => ({ x: G.car.x, z: G.car.z }),
      speed: () => Math.abs(G.car.v || 0),
      damage: () => G.dmg || 0,
      heading: () => G.car.h || 0
    };

    const world = {
      spotNear: (pos, o) => {
        o = o || {};
        const p = M.randomSpotNear(pos.x, pos.z, o.min || 60, o.max || 160, o.filter);
        if (!p) return null;
        const q = M.onRoad ? M.onRoad(p.x, p.z) : p;   // على الأسفلت مش الرصيف
        return { x: q.x, z: q.z, name: 'نقطة تجمع' };
      },
      landmark: (name) => {
        const list = M.landmarks || [];
        if (!list.length) return null;
        let l = null;
        if (name) l = list.find(x => x.n === name || x.name === name) || null;
        if (!l) l = list[Math.floor(Math.random() * list.length)];
        const q = M.onRoad ? M.onRoad(l.x, l.z) : l;   // على الأسفلت مش الرصيف
        return { x: q.x, z: q.z, name: l.n || l.name || '' };
      },
      distance: (a, b) => Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0)),
      snap: (x, z) => { const p = M.snap(x, z); return p ? { x: p.x, z: p.z } : { x: x, z: z }; }
    };

    SYS.world = world;
    const ui = {
      toast: (t, ms) => UI.msg(t, ms || 2600),
      offer: (m) => { SYS.offer = m; UI.msg('شغل جديد: ' + m.title, 3200); },
      brief: (m) => { SYS.offer = null; UI.msg(m.title + ' · ' + (m.steps.length > 1 ? m.steps.length + ' وقفات' : 'مشوار واحد'), 3000); },
      objective: (h) => { SYS.hud = h; },
      success: (r) => {
        SYS.hud = null;
        UI.notify('success', 'المهمة خلصت · +' + r.cash + ' ج.م' + (r.bonus ? ' (بقشيش ' + r.bonus + ')' : ''), 4200);
        CT.audio && CT.audio.sfx && CT.audio.sfx('coin');
        SYS.next = 2.6;
      },
      fail: (m, r) => {
        SYS.hud = null;
        UI.notify('danger', 'المهمة فشلت · ' + (r.text || ''), 3600);
        // شاشة الفشل في missions.js هي اللي بتمسك القرار لما تكون مفتوحة (اللاعب بيختار إعادة أو انسحاب).
        // الـretry التلقائي بيفضل شغال بس لما الشاشة مش موجودة: مسار الأتمتة (config.failScreen=false)
        // أو بيئة مفيش فيها DOM. من غير الشرط ده الشاشة بتتخطى واللعبة بتعمل retry من ورا اللاعب.
        const failScreenOpen = !!(SYS.missions && SYS.missions.failScreenOpen && SYS.missions.failScreenOpen());
        if (!failScreenOpen) { SYS.next = 2.2; SYS.retry = true; }
      }
    };

    if (!S.CHAPTERS.some(c => c.id === SYS.archiveChapter.id)) S.CHAPTERS.push(SYS.archiveChapter);
    SYS.missions = MS.createMissionSystem({ bus: SYS.bus, vehicle: vehicle, world: world, ui: ui, rewards: SYS.rewards });
    SYS.story = S.createStory({ missions: SYS.missions, rewards: SYS.rewards, bus: SYS.bus, ui: ui });
    SYS.story.wire(SYS.missions);
    SYS.challenges = CH.createChallenges({ vehicle: vehicle, world: world, ui: ui, bus: SYS.bus });
    return SYS;
  };

  /** يبدأ مهمة القصة الحالية */
  SYS.beginStory = function () {
    if (!SYS.story) return false;
    SYS.retry = false; SYS.next = 0;
    SYS.story.begin((raw) => {
      const spec = Object.assign({}, raw);
      try {
        // الوقت بيتحسب من المسافة الحقيقية مش من أرقام قديمة
        if (spec.type === 'timed') spec.timeLimit = null;
        const to = spec.destination ? SYS.world.landmark(spec.destination) : null;
        if (to) {
          const d = SYS.world.distance({ x: G.car.x, z: G.car.z }, to);
          spec.payout = {
            cash: Math.round(40 + 0.06 * d),
            parts: Math.min(3, 1 + Math.floor(d / 1200)),
            rep: Math.max(6, Math.min(20, Math.round(d / 150)))
          };
        }
        SYS.missions.start(spec);
      } catch (e) { console.error('[systems] مش قدر يبدأ المهمة', e); UI.msg('حصلت مشكلة في المهمة، جرّب تاني', 3000); }
    });
    return true;
  };

  /** عربية مرور حقيقية تتطارَد: بتتختار مرة، وبتتغيّر لو بعدت أو اختفت */
  let chaseCar = null, chaseForce = 0, chaseGood = null;
  SYS.chaseCar = function () { return chaseCar; };
  SYS.pickChaseCar = function () {
    const Tr = CT.traffic;
    if (!Tr || !Tr.list || !G.car) return null;
    const px = G.car.x, pz = G.car.z;
    let best = null, bs = -1e9;
    for (let i = 0; i < Tr.list.length; i++) {
      const v = Tr.list[i];
      if (!v || !v.on) continue;
      const d = Math.hypot(v.x - px, v.z - pz);
      if (d < 10 || d > 200) continue;
      const score = (v.v || 0) * 4 - d * 0.05;   // بتفضّل العربية اللي ماشية والقريبة
      if (score > bs) { bs = score; best = v; }
    }
    return best;
  };
  /** هدف المطاردة بقى ملك موديول المهام نفسه (js/modules/missions.js — chaseTick):
      الموديول بيختار عربية المرور وبيغذّي هدفها كل فريم. الدالة دي بتفضل موجودة
      كواجهة للفحص بس ومش بتلمس الهدف، عشان ما يحصلش ربط مزدوج (هدفين بيتبادلوا
      كل فريم بين عربيتين). pickChaseCar بتفضل متاحة للفحص. */
  SYS.wireChase = function (dt) {
    if (chaseForce > 0) chaseForce -= (dt || 0);
    chaseCar = null; chaseGood = null;
  };

  /* ------------------------------- الخروج من الزنقة (طلب ت6 R1)
     العربية بتقدر تتزنق برّه الأسفلت (zone.ok = false) والتصادم بيصفّر السرعة،
     ومفيش أي طريقة تطلع. recover() بترجّعها على نص أقرب شارع بغرامة صغيرة. */
  SYS.stuck = false;
  SYS.stuckFor = 0;
  SYS.nearestRoad = function (x, z) {
    const zn = M.zone ? M.zone(x, z) : null;
    if (zn && zn.e && zn.t != null) {
      const s = Math.min(Math.max(zn.t * zn.e.len, 3), Math.max(3, zn.e.len - 3));
      const p = M.edgePos(zn.e, s, 0);
      return { x: p.x, z: p.z, e: zn.e, s: s };
    }
    const sp = M.snap ? M.snap(x, z) : null;
    if (!sp || !sp.e) return null;
    const p = M.edgePos(sp.e, sp.s, 0);
    return { x: p.x, z: p.z, e: sp.e, s: sp.s };
  };
  SYS.recover = function () {
    const c = G.car;
    if (!c) return false;
    const p = SYS.nearestRoad(c.x, c.z);
    if (!p) return false;
    const wrap = (t) => { while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; return t; };
    const a = Math.atan2(p.e.dx, -p.e.dz), b = Math.atan2(-p.e.dx, p.e.dz);
    // المكان الجديد لازم يكون بيتحرك منه: النقطة ok والـ٣ متر اللي قدامها بالهيدنج الجديد ok
    const good = (q, h) => {
      if (!M.zone(q.x, q.z).ok) return false;
      return M.zone(q.x + Math.sin(h) * 3, q.z - Math.cos(h) * 3).ok;
    };
    // لو العربية فعلاً مزنوقة (برّه الأسفلت أو العدّاد بيعدّ) لازم النقلة تكون ٣ متر على الأقل،
    // غير كده «رجعت للطريق» بتطلع true والعربية واقفة (ت6 R11)
    const pinned = SYS.stuckFor > 0 || !M.zone(c.x, c.z).ok;
    const far = (q) => !pinned || Math.hypot(q.x - c.x, q.z - c.z) >= 3;
    let pick = null;
    for (let off = 0; off <= 40 && !pick; off += 4) {
      for (const sgn of [1, -1]) {
        const s2 = Math.min(Math.max((p.s || 0) + sgn * off, 3), Math.max(3, (p.e.len || 10) - 3));
        const q = M.edgePos(p.e, s2, 0);
        for (const h of [a, b]) if (good(q, h) && far(q)) { pick = { q: q, h: h }; break; }
        if (pick) break;
      }
    }
    if (!pick && M.nearestNode) {                       // احتياطي: أقرب تقاطع في الخريطة
      const nn = M.nearestNode(c.x, c.z);
      if (nn && far(nn)) {
        const h = Math.atan2(nn.x - c.x, -(nn.z - c.z));
        if (good({ x: nn.x, z: nn.z }, h)) pick = { q: { x: nn.x, z: nn.z }, h: h };
      }
    }
    if (!pick) return false;
    c.h = pick.h; c.m = pick.h; c.x = pick.q.x; c.z = pick.q.z; c.v = 0; c.y = 0; c.vy = 0; c.air = false;
    if (G.mode !== 'race') G.dmg = Math.min(1, (G.dmg || 0) + 0.01);   // غرامة صغيرة (مش في السباق)
    SYS.stuck = false; SYS.stuckFor = 0;
    UI.msg(G.mode === 'race' ? 'رجعت للطريق' : 'رجعت للطريق · غرامة صغيرة', 2600);
    return true;
  };
  // الواجهة (تيم 4) بتدوّر على أول دالة من دول؛ بنوصّلهم كلهم بنفس التنفيذ
  CT.rescue = SYS.recover;
  if (CT.game) { CT.game.rescue = SYS.recover; CT.game.recover = SYS.recover; }

  /** كل فريم: العربية برّه الأسفلت وواقفة؟ (بعد ٤ ثواني الزرار بيظهر) */
  SYS.updateStuck = function (dt) {
    const c = G.car;
    if (!c) return;
    const zn = M.zone ? M.zone(c.x, c.z) : null;
    const off = !!(zn && !zn.ok);
    const slow = Math.abs(c.v || 0) < 0.8;
    // دايس بنزين ومش بيتحرك على الأسفلت = زنقة برضه (ت6 R11). بنستثني الوقفات المقصودة:
    // اللعبة واقفة، عدّاد السباق، أو واجهة مفتوحة، وإلا الزرار هيظهر غلط.
    const held = !!(G.paused || (G.race && G.race.s === 'count') || (CT.ui && CT.ui.cur && CT.ui.cur !== 'hud' && CT.ui.cur !== 'none'));
    const gas = !!(G.keys && G.keys.g) && !held && G.fuel > 0;
    if ((off || gas) && slow) SYS.stuckFor += (dt || 0); else SYS.stuckFor = 0;
    SYS.stuck = SYS.stuckFor > (off ? 4 : 2.5);
  };

  /** كل فريم من حلقة اللعب */
  SYS.update = function (dt) {
    if (!SYS.missions) return;
    if (SYS.next > 0) {
      SYS.next -= dt;
      if (SYS.next <= 0) {
        SYS.next = 0;
        if (SYS.retry && SYS.missions.mission) { SYS.retry = false; SYS.missions.retry(); }
        else if (G.mode === 'missions' && !SYS.story.allDone()) SYS.beginStory();
      }
    }
    SYS.updateStuck(dt);
    SYS.wireChase(dt);
    if (G.mode === 'missions') SYS.missions.update(dt);
    if (SYS.challenges && SYS.challenges.state && SYS.challenges.state() !== 'idle') SYS.challenges.update(dt);
  };

  /** الهدف الحالي — للعمود الأخضر والخريطة */
  SYS.objective = function () {
    if (!SYS.missions) return null;
    return SYS.missions.objectivePoint();
  };
})(window.CT);

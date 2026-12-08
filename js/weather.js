/* الجو والوقت: دورة نهار وليل حقيقية (شمس وقمر بمواقعهم، تدرّج سما، ضباب وإضاءة على الساعة)
   + حالات جو (صافي، غبار خفيف، مطر وأسفلت مبلول، عاصفة رملية) بتنتقل بنعومة وبتأثر على السواقة.
   كل حاجة بتتحسب من الساعة: مفيش أربع صور ثابتة.
   Real solar day/night cycle + blended weather states. Drives world.js's lights, sky, fog and
   exposure from the clock, and publishes grip/visibility so the car and the audio react. */
(function (CT) {
  'use strict';
  if (CT.weather && CT.weather.version) return;          // محمّلة قبل كده
  const W0 = () => CT.world;
  const WE = CT.weather = { version: '3.0.0' };

  // =====================================================================
  //  إعدادات
  // =====================================================================
  const LAT = 30.05 * Math.PI / 180;          // القاهرة
  const DOY = 172;                            // ٢١ يونيو — يوم صيفي (أطول نهار)
  const DECL = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + DOY) / 365);
  const SAND_C = new THREE.Color('#dcbd8e');
  const HOURS = [7.5, 13, 18, 19.2, 21.6];    // ساعات البرستات الخمسة القديمة
  const NAMES = ['مشرق', 'ظهر', 'مغرب', 'غروب', 'ليل'];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = k => k * k * (3 - 2 * k);
  const S = () => (CT.save && CT.save.settings) || {};

  WE.mode = 'live';          // 'live' = دورة شغالة | 'preset' = وقت متجمّد
  WE.preset = 1;
  WE.hour = HOURS[1];
  WE.daySeconds = 1440;      // ٢٤ ساعة لعبة = ٢٤ دقيقة حقيقية
  WE.rate = 1;               // مضاعف سرعة الانتقال بين حالات الجو (للاختبار)
  WE.speed = 1;              // مضاعف سرعة الساعة
  WE.clock = 0;              // ثواني تشغيل الوحدة
  WE.grip = 1;
  WE.visibility = 1;

  // حالات الجو: القيم المستهدفة لكل حالة
  const WX = {
    clear: { rain: 0,   dust: 0,   storm: 0,   cloud: .12, wind: .10 },
    haze:  { rain: 0,   dust: .55, storm: 0,   cloud: .38, wind: .22 },
    rain:  { rain: .9,  dust: .06, storm: 0,   cloud: .88, wind: .45 },
    storm: { rain: 0,   dust: 1,   storm: .95, cloud: .95, wind: 1 }
  };
  const DUR = { clear: [150, 330], haze: [90, 210], rain: [110, 260], storm: [40, 95] };
  const NEXT = { clear: [['clear', .52], ['haze', .24], ['rain', .18], ['storm', .06]], haze: [['clear', .42], ['haze', .3], ['rain', .22], ['storm', .06]],
                 rain: [['rain', .45], ['clear', .35], ['haze', .16], ['storm', .04]], storm: [['clear', .5], ['haze', .4], ['storm', .1]] };

  WE.wxKind = 'clear';
  WE.f = { rain: 0, dust: 0, storm: 0, cloud: .12, wind: .1, wet: 0 };
  let wxLeft = 200;
  // مؤقتات ثابتة: ممنوع Color جديد كل فريم (بتعمل GC كل ثانية وبتقطّع اللعب)
  const TZ = C('#000000'), TH = C('#000000'), TS = C('#000000');
  // بناء خريطة البيئة = ٦ رسمات للمشهد. كل ٦ ثواني مع حركة الشمس = تقطيع مستمر
  const ENV_EVERY = 20, ENV_DEG = 4;

  // =====================================================================
  //  الشمس والقمر
  // =====================================================================
  function solar(hour) {
    const H = (hour - 12) * 15 * Math.PI / 180;
    const sinE = Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H);
    const elev = Math.asin(clamp(sinE, -1, 1));
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(DECL) * Math.cos(LAT));
    const azN = ((az * 180 / Math.PI) + 180 + 360) % 360;    // من الشمال مع عقارب الساعة
    const cosH0 = -Math.tan(LAT) * Math.tan(DECL);
    const H0 = Math.acos(clamp(cosH0, -1, 1)) * 180 / Math.PI;
    return { elev: elev * 180 / Math.PI, az: azN, sunrise: 12 - H0 / 15, sunset: 12 + H0 / 15, noon: 12 };
  }
  function dirOf(elevDeg, azDeg) {
    const e = elevDeg * Math.PI / 180, a = azDeg * Math.PI / 180;
    return { x: Math.cos(e) * Math.sin(a), y: Math.sin(e), z: Math.cos(e) * Math.cos(a) };
  }

  // ألوان السما على حسب ارتفاع الشمس (درجات): ليل ← فجر ← شروق ← نهار ← شمس عالية
  const SKY = [
    { e: -18, zen: '#05070f', hor: '#0b1020', sun: '#26304f', sunI: 0,   ambSky: '#1b2340', ambGnd: '#0b0b14', amb: .13, exp: 1.42, fog: .0026 },
    { e: -10, zen: '#0b1226', hor: '#1a2038', sun: '#3a3f6a', sunI: 0,   ambSky: '#2b3454', ambGnd: '#131320', amb: .16, exp: 1.38, fog: .0024 },
    { e: -4,  zen: '#1b2a52', hor: '#7d5a6a', sun: '#8a7fd0', sunI: .18, ambSky: '#55658f', ambGnd: '#262230', amb: .18, exp: 1.22, fog: .0021 },
    { e: 2,   zen: '#2f5aa8', hor: '#f2a468', sun: '#ff9a52', sunI: 1.05, ambSky: '#ffc9a0', ambGnd: '#5a4a45', amb: .13, exp: 1.04, fog: .0018 },
    { e: 12,  zen: '#3f7fc8', hor: '#e9d6b8', sun: '#ffd9a0', sunI: 1.62, ambSky: '#ffe0c0', ambGnd: '#7a6a58', amb: .17, exp: 1.00, fog: .0014 },
    { e: 30,  zen: '#5f9ede', hor: '#e7dcc4', sun: '#ffe6bd', sunI: 1.90, ambSky: '#d8e8ff', ambGnd: '#9a8a72', amb: .22, exp: .95, fog: .0011 },
    { e: 60,  zen: '#4f92d8', hor: '#e2e8ea', sun: '#fff0d2', sunI: 2.00, ambSky: '#cfe4ff', ambGnd: '#8a7f6a', amb: .24, exp: .94, fog: .0010 }
  ];
  const C = h => { const c = new THREE.Color(); c.set(h); return c; };
  const DUST_C = C('#c9a063'), STORM_C = C('#b98b4e'), RAIN_C = C('#7d8794'), MOON_C = C('#9fb4e8'), WHITE = C('#ffffff');
  const GROUND_LIFT = C('#6a6053');   // لون أرضي أفتح شوية للأرضية وقت الشمس الواطية
  SKY.forEach(s => { s.cZen = C(s.zen); s.cHor = C(s.hor); s.cSun = C(s.sun); s.cAmbSky = C(s.ambSky); s.cAmbGnd = C(s.ambGnd); });

  const cur = { zen: C('#5f9ede'), hor: C('#e7dcc4'), sun: C('#ffe6bd'), ambSky: C('#d8e8ff'), ambGnd: C('#9a8a72'), sunI: 1.9, amb: .22, exp: .95, fog: .0011 };

  function skyAt(elev) {
    let a = SKY[0], b = SKY[0];
    if (elev <= SKY[0].e) { a = b = SKY[0]; }
    else if (elev >= SKY[SKY.length - 1].e) { a = b = SKY[SKY.length - 1]; }
    else for (let i = 0; i < SKY.length - 1; i++) if (elev >= SKY[i].e && elev <= SKY[i + 1].e) { a = SKY[i]; b = SKY[i + 1]; break; }
    const k = a === b ? 0 : smooth(clamp((elev - a.e) / (b.e - a.e), 0, 1));
    cur.zen.copy(a.cZen).lerp(b.cZen, k);
    cur.hor.copy(a.cHor).lerp(b.cHor, k);
    cur.sun.copy(a.cSun).lerp(b.cSun, k);
    cur.ambSky.copy(a.cAmbSky).lerp(b.cAmbSky, k);
    cur.ambGnd.copy(a.cAmbGnd).lerp(b.cAmbGnd, k);
    cur.sunI = lerp(a.sunI, b.sunI, k);
    cur.amb = lerp(a.amb, b.amb, k);
    cur.exp = lerp(a.exp, b.exp, k);
    cur.fog = lerp(a.fog, b.fog, k);
  }

  // =====================================================================
  //  المشهد: شمس وقمر ونجوم وسحاب ومطر ورمل وبِرَك
  // =====================================================================
  let S3 = null;                 // عناصر المشهد اللي بنضيفها
  let wetMats = [], wetBase = null, matTries = 0;
  let baseFF = 1200, lastEnvT = -99, lastEnvElev = 999;

  function tex2d(w, h, draw) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv);
    return t;
  }

  function buildScene() {
    const W = W0(), sc = W.scene;
    S3 = { sun: null, moon: null, stars: null, cloud: null, rain: null, sand: null, motes: null, puddles: [] };

    // ---- قرص الشمس + هالة ----
    const glowT = tex2d(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, 'rgba(255,244,214,.72)');
      gr.addColorStop(.45, 'rgba(255,206,140,.20)'); gr.addColorStop(1, 'rgba(255,180,90,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    S3.sun = new THREE.Mesh(new THREE.SphereGeometry(52, 18, 12), new THREE.MeshBasicMaterial({ color: '#fff6e0', fog: false }));
    S3.sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: '#ffd9a0', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    S3.sunGlow.scale.set(620, 620, 1);
    S3.sunGroup = new THREE.Group(); S3.sunGroup.add(S3.sun, S3.sunGlow); S3.sunGroup.frustumCulled = false; sc.add(S3.sunGroup);

    // ---- القمر ----
    const moonT = tex2d(128, 128, (g, w, h) => {
      g.fillStyle = '#e9eefc'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, 7); g.fill();
      for (let i = 0; i < 26; i++) {                                    // فوهات باهتة
        const r = 3 + Math.random() * 11, x = Math.random() * w, y = Math.random() * h;
        g.fillStyle = 'rgba(180,190,215,' + (.10 + Math.random() * .16) + ')';
        g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    });
    S3.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonT, color: '#dfe6ff', transparent: true, depthWrite: false, fog: false }));
    S3.moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: '#9fb4e8', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    S3.moonGlow.scale.set(260, 260, 1);
    S3.moonGroup = new THREE.Group(); S3.moonGroup.add(S3.moon, S3.moonGlow); S3.moonGroup.frustumCulled = false; sc.add(S3.moonGroup);

    // ---- النجوم ----
    const N = 900, pos = new Float32Array(N * 3), sz = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = 3300;
      const y = Math.abs(u) * .96;                                       // فوق الأرض بس
      const s = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(th) * s * r; pos[i * 3 + 1] = y * r; pos[i * 3 + 2] = Math.sin(th) * s * r;
      sz[i] = .6 + Math.random() * 1.8;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    S3.stars = new THREE.Points(sg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uA: { value: 0 } },
      vertexShader: 'attribute float aSize;varying float vS;void main(){vS=aSize;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=aSize*1.6;}',
      fragmentShader: 'uniform float uA;varying float vS;void main(){vec2 d=gl_PointCoord-.5;float r=dot(d,d);if(r>.25)discard;gl_FragColor=vec4(1.,.98,.94,uA*(1.-r*3.)*.9);}'
    }));
    S3.stars.frustumCulled = false; sc.add(S3.stars);

    // ---- سحاب: طبقة واحدة كبيرة بتلف مع العربية ----
    const cloudT = tex2d(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 14 + Math.random() * 46;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        const a = .05 + Math.random() * .12;
        gr.addColorStop(0, 'rgba(255,255,255,' + a + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    });
    cloudT.wrapS = cloudT.wrapT = THREE.RepeatWrapping; cloudT.repeat.set(3, 3);
    S3.cloud = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshBasicMaterial({ map: cloudT, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, color: '#ffffff' }));
    S3.cloud.rotation.x = -Math.PI / 2; S3.cloud.position.y = 780; S3.cloud.frustumCulled = false; sc.add(S3.cloud);

    // ---- المطر: خطوط بتتحرك في الشيدر (مفيش تحديث بافر كل فريم) ----
    S3.rain = rainSystem({
      count: 1500, box: 62, tall: 46, color: '#cfe3f2', alpha: .55,
      vs: ['uniform float uTime;uniform float uWind;uniform float uTall;uniform vec3 uOrigin;',
           'attribute vec2 aRnd;attribute float aEnd;varying float vA;',
           'void main(){vec3 p=position;float sp=15.0+aRnd.x*17.0;',
           'float y=mod(p.y-uTime*sp,uTall);p.y=y;p.x+=uWind*(uTall-y)*0.20;',
           'float len=0.35+aRnd.y*0.9;if(aEnd>0.5){p.y+=len;p.x-=uWind*len*0.6;}',
           'p+=uOrigin;vA=1.0-aEnd*0.6;',
           'gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}'].join('\n')
    });
    // ---- الرمل: خطوط أفقية طويلة ----
    S3.sand = rainSystem({
      count: 900, box: 70, tall: 40, color: '#d8b483', alpha: .0,
      vs: ['uniform float uTime;uniform float uWind;uniform float uTall;uniform vec3 uOrigin;',
           'attribute vec2 aRnd;attribute float aEnd;varying float vA;',
           'void main(){vec3 p=position;float sp=14.0+aRnd.x*20.0;',
           'float x=mod(p.x+uTime*sp*1.6,70.0)-35.0;p.x=x;',
           'p.y=mod(p.y+uTime*(1.0+aRnd.y*2.0),uTall)-2.0;',
           'float len=1.2+aRnd.y*3.4;if(aEnd>0.5){p.x-=len;}',
           'p+=uOrigin;vA=1.0-aEnd*0.7;',
           'gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}'].join('\n')
    });

    // ---- ذرات غبار قريبة ----
    const MP = 320, mp = new Float32Array(MP * 3);
    for (let i = 0; i < MP; i++) { mp[i * 3] = (Math.random() - .5) * 90; mp[i * 3 + 1] = Math.random() * 22; mp[i * 3 + 2] = (Math.random() - .5) * 90; }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    S3.motes = new THREE.Points(mg, new THREE.PointsMaterial({ color: '#d9bb8a', size: .55, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: true }));
    S3.motes.frustumCulled = false; sc.add(S3.motes);

    // ---- بِرَك مبلولة: قرص لامع بلون السما ----
    const pudT = tex2d(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(.55, 'rgba(255,255,255,.22)');
      gr.addColorStop(.85, 'rgba(255,255,255,.06)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.globalAlpha = .5; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2;
      for (let i = 0; i < 5; i++) { const y = 30 + Math.random() * 70; g.beginPath(); g.moveTo(20, y); g.lineTo(w - 20, y + Math.random() * 8 - 4); g.stroke(); }
    });
    const pgeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(pgeo, new THREE.MeshBasicMaterial({ map: pudT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: '#cfe3f2', fog: true }));
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 3;
      m.userData.off = { x: (Math.random() - .5) * 90, z: (Math.random() - .5) * 90, s: 4 + Math.random() * 9 };
      sc.add(m); S3.puddles.push(m);
    }
  }

  function rainSystem(o) {
    const n = o.count, pos = new Float32Array(n * 6), rnd = new Float32Array(n * 4), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - .5) * o.box, y = Math.random() * o.tall, z = (Math.random() - .5) * o.box;
      const sp = Math.random(), ln = Math.random();
      for (let k = 0; k < 2; k++) {
        pos[(i * 2 + k) * 3] = x; pos[(i * 2 + k) * 3 + 1] = y; pos[(i * 2 + k) * 3 + 2] = z;
        rnd[(i * 2 + k) * 2] = sp; rnd[(i * 2 + k) * 2 + 1] = ln;
        end[i * 2 + k] = k;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 2));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uWind: { value: 0 }, uTall: { value: o.tall }, uOrigin: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color(o.color) }, uAlpha: { value: 0 } },
      vertexShader: o.vs,
      fragmentShader: 'uniform vec3 uColor;uniform float uAlpha;varying float vA;void main(){if(uAlpha<0.002)discard;gl_FragColor=vec4(uColor,uAlpha*vA);}'
    });
    const mesh = new THREE.LineSegments(g, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;
    W0().scene.add(mesh);
    return mesh;
  }

  // =====================================================================
  //  الأسفلت المبلول: بنعدّل خامة الشارع نفسها (Standard) مش بنحط طبقة فوقها
  // =====================================================================
  function findWetMats() {
    const W = W0(); if (!W || !W.scene) return;
    const found = [];
    W.scene.traverse(o => {
      const m = o.material;
      if (m && m.isMeshStandardMaterial && m.map && Math.abs((m.roughness || 0) - .82) < .03) found.push(m);
    });
    if (found.length) {
      wetMats = found;
      // أساس لكل مادة لوحدها: قبل كده كل الأسفلت كان بياخد لون أول مادة
      wetBase = found.map(m => ({ rough: m.roughness, metal: m.metalness, env: m.envMapIntensity, col: m.color.clone() }));
      matTries = 99;
    }
  }

  function applyWet(wet) {
    for (let i = 0; i < wetMats.length; i++) {
      const m = wetMats[i];
      const b = wetBase[i] || wetBase[0];
      m.roughness = lerp(b.rough, .16, wet);
      m.metalness = lerp(b.metal, .48, wet);
      m.envMapIntensity = lerp(b.env, 1.55, wet);
      m.color.copy(b.col).multiplyScalar(1 - .22 * wet);
    }
  }

  // =====================================================================
  //  الحلقة: بتتنادى بعد W.update كل فريم
  // =====================================================================
  let prayerDone = {}, envT = 0, panelT = 0, inited = false;

  /** إعادة بناء خريطة البيئة غالية (٦ رسمات للمشهد). بنعملها نادر وبس لما تنشاف فعلاً */
  function envOk(elev) {
    const W = W0();
    if (!W || !W.buildEnv) return false;
    if (W.q && W.q[2] < 1024) return false;                       // جودة منخفضة: الانعكاس مقفول
    if (WE.clock - lastEnvT < ENV_EVERY) return false;            // مش كل شوية
    if (!(Math.abs(elev - lastEnvElev) >= ENV_DEG)) return false; // مش مستاهلة
    if (WE.f.rain > .35 || WE.f.storm > .35) return false;        // مطر/عاصفة: الضباب بيغطي الانعكاس
    if (typeof document !== 'undefined' && document.hidden) return false;
    return true;
  }

  function weatherStep(dt) {
    const W = W0();
    if (!W || !W.scene) return;
    dt = clamp(dt || .016, 0, .1);
    // لو الـWebGL context ضاع، بنسكت خالص لحد ما t3 يرجّعه (بدل ما نغرق الطابور بأوامر مرفوضة)
    if (W.renderer && W.renderer.getContext) {
      const gl = W.renderer.getContext();
      if (gl && gl.isContextLost && gl.isContextLost()) { WE.lastError = 'context lost'; return; }
    }
    WE.clock += dt;

    // ---- الساعة ----
    if (WE.mode === 'live') {
      const before = WE.hour;
      WE.hour = (WE.hour + dt * 24 / WE.daySeconds * (WE.speed || 1)) % 24;
      if (WE.hour < before) prayerDone = {};                     // يوم جديد
      checkPrayers(before, WE.hour);
    }

    // ---- حالة الجو ----
    wxLeft -= dt;
    if (wxLeft <= 0) pickNext();
    const target = WX[WE.wxKind] || WX.clear;
    const k = dt * WE.rate;
    const ease = (cur2, tgt, tau) => cur2 + (tgt - cur2) * clamp(k / tau, 0, 1);
    WE.f.rain = ease(WE.f.rain, target.rain, 9);
    WE.f.dust = ease(WE.f.dust, target.dust, 12);
    WE.f.storm = ease(WE.f.storm, target.storm, 8);
    WE.f.cloud = ease(WE.f.cloud, target.cloud, 16);
    WE.f.wind = ease(WE.f.wind, target.wind, 7);
    // البلل بيطلع أسرع بكتير من ما بينشف
    const wetT = WE.f.rain;
    WE.f.wet = wetT > WE.f.wet ? ease(WE.f.wet, wetT, 7) : ease(WE.f.wet, wetT, 46);
    // حرس: أي رقم مش منتهي بيسمّم الضباب والقبضة والإضاءة كلها في فريم واحد
    for (const k in WE.f) if (!isFinite(WE.f[k])) WE.f[k] = isFinite(target[k]) ? target[k] : 0;
    if (!isFinite(WE.hour)) WE.hour = 12;

    // ---- الشمس والقمر ----
    const sun = solar(WE.hour);
    skyAt(sun.elev);
    const sd = dirOf(sun.elev, sun.az);
    const me = -sun.elev + 4, maz = (sun.az + 190) % 360;
    const md = dirOf(clamp(me, -40, 70), maz);
    const night = clamp((-sun.elev - 1) / 12, 0, 1);             // ٠ نهار · ١ ليل كامل
    const golden = clamp(1 - Math.abs(sun.elev - 4) / 14, 0, 1);  // وقت الغروب/الشروق

    // ---- تعديل الألوان بالجو ----
    const dustC = DUST_C, stormC = STORM_C, rainC = RAIN_C;
    const haze = clamp(WE.f.dust * .85 + WE.f.storm, 0, 1);
    const zen = TZ.copy(cur.zen).lerp(rainC, WE.f.cloud * .45).lerp(dustC, haze * .75);
    const hor = TH.copy(cur.hor).lerp(rainC, WE.f.cloud * .5).lerp(dustC, haze * .85).lerp(stormC, WE.f.storm * .5);
    const sunC = TS.copy(cur.sun).lerp(dustC, haze * .8);
    const sunI = cur.sunI * (1 - .62 * WE.f.cloud - .5 * haze - .25 * WE.f.storm) + .05;
    // شمس واطية = ظل طويل والأسفلت بيبقى أسود ومش بيتقري. بنرفع أرضية الإضاءة المحيطة
    // واللون الأرضي شوية بس وقت الغروب/الشروق، ونسيب تباين الغروب نفسه زي ما هو.
    const lowSun = golden * (1 - .55 * haze);
    const ambI = cur.amb * (1 + .5 * WE.f.cloud + .25 * haze) + .05 + .20 * lowSun;

    // ---- نطبّق على العالم ----
    try {
      const un = W.sky && W.sky.material && W.sky.material.uniforms;
      if (un) {
        un.zen.value.copy(zen); un.hor.value.copy(hor);
        un.sunC.value.copy(sunC).multiplyScalar(clamp(sun.elev / 8, 0, 1));
        un.sunDir.value.set(sd.x, Math.max(.02, sd.y), sd.z).normalize();
      }
      W.FC.copy(hor);
      W.FD.copy(stormC).lerp(dustC, .4);
      W.dk = clamp(haze, 0, 1);
      W.SO = [sd.x * 230, Math.max(14, sd.y * 230), sd.z * 230];
      W.sunDir = [sd.x, Math.max(.08, sd.y), sd.z];
      if (W.dl) {
        // بالليل: ضوء القمر بدل الشمس
        const useMoon = sun.elev < -2;
        W.dl.color.copy(useMoon ? MOON_C : sunC);
        W.dl.intensity = useMoon ? .85 * night * (1 - .6 * WE.f.cloud) : Math.max(0, sunI);
      }
      if (W.hemi) { W.hemi.color.copy(cur.ambSky).lerp(hor, .35 * haze); W.hemi.groundColor.copy(cur.ambGnd).lerp(GROUND_LIFT, .45 * lowSun); W.hemi.intensity = ambI * 1.2 + .16; }
      if (W.fill) { W.fill.position.set(-sd.x * 200, 90, -sd.z * 200); W.fill.intensity = .45 * lowSun * (1 - .5 * WE.f.storm); }
      if (W.amb) { W.amb.color.copy(cur.ambSky).lerp(cur.sun, .35); W.amb.intensity = ambI * .9; }
      if (W.renderer) W.renderer.toneMappingExposure = cur.exp * (1 + .10 * WE.f.cloud - .05 * WE.f.storm);
      // ضباب: الرؤية بتقل في الغبار والعاصفة والمطر
      const fogD = cur.fog * (1 + 1.1 * WE.f.cloud + 2.4 * WE.f.dust + 6.5 * WE.f.storm + .9 * WE.f.rain);
      W.FOGD = fogD;
      if (W.scene.fog) { W.scene.fog.color.copy(hor); W.scene.fog.density = fogD; }
      if (W.scene.background && W.scene.background.copy) W.scene.background.copy(hor);
      W.hlI = 1.4 + night * 1.8;
      // مدى الرسم: العاصفة بتقصّ الرؤية فعلاً (المباني بتختفي في الغبار)
      baseFF = (W.q && W.q[3]) || baseFF || 1200;
      W.FF = baseFF * (1 - .48 * WE.f.storm - .18 * WE.f.dust - .06 * WE.f.rain);
      if (W.bmat) W.bmat.emissiveIntensity = .25 + night * 1.1;
      if (W.neon) { const on = night > .35 && !!(W.q && W.q[6]); W.neon.forEach(m => { m.visible = on; m.material.opacity = on ? .16 : 0; }); }
    } catch (e) { WE.lastError = 'world:' + (e && e.message); }

    // ---- القبضة والرؤية ----
    WE.grip = clamp(1 - .40 * WE.f.wet - .22 * WE.f.dust - .10 * WE.f.storm, .42, 1);
    WE.visibility = clamp(1 / (1 + 90 * (W.FOGD || .0012)), .02, 1);
    WE.sunInfo = { elev: sun.elev, az: sun.az, night, sunrise: sun.sunrise, sunset: sun.sunset, noon: sun.noon, hour: WE.hour };

    // ---- عناصر المشهد ----
    try { drawSky(dt, sun, sd, md, night, golden, sunC, sunI, hor, zen); } catch (e) { WE.lastError = 'sky:' + (e && e.message); }
    try { drawWeather(dt, W, night); } catch (e) { WE.lastError = 'wx:' + (e && e.message); }

    // ---- البيئة (انعكاس السما على الدهان والأسفلت المبلول) ----
    if (envOk(sun.elev)) {
      lastEnvElev = sun.elev; lastEnvT = WE.clock;
      try { W.buildEnv(); } catch (e) {}
    }

    // ---- الصوت ----
    envT += dt;
    if (envT > .3) {
      envT = 0;
      const G = CT.game, c = G && G.car, M = CT.map;
      let cars = 0, peds = 0, water = 0;
      try {
        if (c && CT.traffic && CT.traffic.list) for (const v of CT.traffic.list) if (v.on && Math.hypot(v.x - c.x, v.z - c.z) < 60) cars++;
        if (c && CT.peds && CT.peds.list) for (const p of CT.peds.list) if (p.on && Math.hypot(p.x - c.x, p.z - c.z) < 30) peds++;
        if (c && M && M.xc && M.xw) {
          const xc = M.xc(c.z), xw = M.xw(c.z);
          const d = c.x > xc ? c.x - xc : c.x < xw ? xw - c.x : 0;
          water = clamp(1 - d / 140, 0, 1);
        }
      } catch (e) {}
      if (CT.audio && CT.audio.env) CT.audio.env({ rain: WE.f.rain, wind: WE.f.wind + WE.f.storm, dust: WE.f.dust, night, water, cars, peds });
    }

    if (!WE._hookedSpec) hookGame();
    // ---- لوحة الإعدادات ----
    panelT += dt;
    if (panelT > .4) { panelT = 0; try { injectPanel(); } catch (e) {} }
  }

  // ---------- السما: شمس وقمر ونجوم وسحاب ----------
  function drawSky(dt, sun, sd, md, night, golden, sunC, sunI, hor, zen) {
    const W = W0(), cam = W.camera; if (!S3 || !cam) return;
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    const dim = 1 - .75 * WE.f.cloud - .8 * clamp(WE.f.dust + WE.f.storm, 0, 1);
    // الشمس
    const sVis = clamp((sun.elev + 4) / 6, 0, 1) * dim;
    S3.sunGroup.visible = sVis > .01;
    S3.sunGroup.position.set(cx + sd.x * 3300, cy + sd.y * 3300, cz + sd.z * 3300);
    S3.sun.material.color.copy(sunC);
    S3.sun.scale.setScalar(1 + .9 * golden);
    S3.sunGlow.material.color.copy(sunC);
    S3.sunGlow.material.opacity = clamp(.35 + .5 * golden, 0, .95) * sVis;
    S3.sunGlow.scale.setScalar(520 + 900 * golden);
    // القمر
    const mVis = clamp(night * 1.4 - .1, 0, 1) * (1 - .8 * WE.f.cloud - .7 * WE.f.storm);
    S3.moonGroup.visible = mVis > .02;
    S3.moonGroup.position.set(cx + md.x * 3200, cy + md.y * 3200, cz + md.z * 3200);
    S3.moon.material.opacity = mVis;
    S3.moon.scale.setScalar(120);
    S3.moonGlow.material.opacity = mVis * .5;
    // نجوم
    if (S3.stars) {
      S3.stars.visible = night > .05 && WE.f.storm < .5;
      S3.stars.position.set(cx, cy, cz);
      S3.stars.material.uniforms.uA.value = night * (1 - .9 * WE.f.cloud) * (1 - WE.f.dust);
      S3.stars.rotation.y += dt * .004;
    }
    // سحاب
    if (S3.cloud) {
      S3.cloud.visible = WE.f.cloud > .03;
      S3.cloud.position.set(cx, 780, cz);
      S3.cloud.material.opacity = clamp(WE.f.cloud * .85, 0, .9);
      S3.cloud.material.color.copy(hor).lerp(WHITE, .35);
      S3.cloud.material.map.offset.x += dt * .0016;
      S3.cloud.material.map.offset.y += dt * .0009;
    }
  }

  // ---------- المطر والرمل والبِرَك ----------
  // عدد الجزيئات بيتظبط مع مستوى الجودة: المطر والرمل خطوط رقيقة بتتغطّى فوق بعض،
  // وعلى الأجهزة الضعيفة ده اللي بيقتل الـfill rate ويوقّف التاب.
  let qRef = null;
  function applyDensity() {
    const W = W0(); if (!W) return;
    const q = W.q || null;
    if (q === qRef) return;
    qRef = q;
    const lvl = q ? (q[2] >= 2048 ? 1 : q[2] >= 1024 ? .8 : .5) : 1;
    WE.density = lvl;
    if (S3.rain) S3.rain.geometry.setDrawRange(0, Math.max(2, Math.round(1500 * 2 * lvl)));
    if (S3.sand) S3.sand.geometry.setDrawRange(0, Math.max(2, Math.round(900 * 2 * lvl)));
    if (S3.motes) S3.motes.geometry.setDrawRange(0, Math.max(1, Math.round(320 * lvl)));
  }

  function drawWeather(dt, W, night) {
    const cam = W.camera;
    applyDensity();
    const ox = Math.round(cam.position.x / 4) * 4, oz = Math.round(cam.position.z / 4) * 4;
    const rainA = clamp(WE.f.rain * (1 - WE.f.storm), 0, 1);
    if (S3.rain) {
      const m = S3.rain.material.uniforms;
      S3.rain.visible = rainA > .02;
      m.uTime.value += dt; m.uWind.value = .25 + WE.f.wind;
      m.uOrigin.value.set(ox, -4, oz);
      m.uAlpha.value = rainA * .5;
      m.uColor.value.set(night > .5 ? '#9fb6cc' : '#cfe3f2');
    }
    if (S3.sand) {
      const m = S3.sand.material.uniforms;
      const sandA = clamp(WE.f.storm, 0, 1);
      S3.sand.visible = sandA > .02;
      m.uTime.value += dt; m.uWind.value = 1;
      m.uOrigin.value.set(ox, 0, oz);
      m.uAlpha.value = sandA * .42;
      m.uColor.value.copy(SAND_C);
    }
    if (S3.motes) {
      S3.motes.visible = WE.f.dust + WE.f.storm > .05;
      S3.motes.position.set(ox, 0, oz);
      S3.motes.rotation.y += dt * (1 + 3 * WE.f.storm);
      S3.motes.material.opacity = clamp(WE.f.dust * .45 + WE.f.storm * .6, 0, .8);
    }
    // البِرَك
    if (S3.puddles.length) {
      const wet = WE.f.wet;
      const pn = Math.max(4, Math.round(S3.puddles.length * (WE.density || 1)));
      for (let i = 0; i < pn; i++) {
        const p = S3.puddles[i], o = p.userData.off;
        p.visible = wet > .08;
        if (!p.visible) continue;
        const px = ox + o.x, pz = oz + o.z;
        p.position.set(px, .075, pz);
        p.scale.set(o.s, o.s * .62, 1);
        p.material.opacity = clamp((wet - .08) * .85, 0, .6);
        p.material.color.copy(cur.hor).lerp(WHITE, .25);
      }
    }
    // الأسفلت المبلول
    if (!wetMats.length && matTries < 40) { matTries++; if (matTries % 5 === 0) findWetMats(); }
    if (wetMats.length) applyWet(WE.f.wet);
  }

  // ---------- حالات الجو ----------
  function pickNext() {
    const opts = NEXT[WE.wxKind] || NEXT.clear;
    let r = Math.random(), k = 0;
    while (k < opts.length - 1 && r > opts[k][1]) { r -= opts[k][1]; k++; }
    let next = opts[k][0];
    // العاصفة مش بتيجي بالليل (الشمس مش باينة أصلاً) ومش ورا مطر على طول
    const h = WE.hour;
    if (next === 'storm' && (h < 6 || h > 19)) next = 'haze';
    if (next === 'rain' && WE.wxKind === 'storm') next = 'haze';
    WE.wxKind = next;
    const d = DUR[next] || DUR.clear;
    wxLeft = d[0] + Math.random() * (d[1] - d[0]);
    WE.wxChangedAt = WE.clock;
  }
  WE.force = function (kind, fast) {
    if (!WX[kind]) return;
    WE.wxKind = kind;
    const d = DUR[kind] || DUR.clear;
    wxLeft = (d[0] + d[1]) / 2;
    if (fast) { for (const k in WX[kind]) WE.f[k] = WX[kind][k]; WE.f.wet = WX[kind].rain; }
  };
  WE.setWx = WE.force;

  // ---------- الصلوات ----------
  function prayerTimes() {
    const s = solar(12);
    return { fajr: s.sunrise - 1.3, dhuhr: s.noon + .25, asr: s.noon + 3.4, maghrib: s.sunset + .08, isha: s.sunset + 1.35 };
  }
  function checkPrayers(a, b) {
    if (WE.mode !== 'live') return;
    const P = prayerTimes();
    for (const k in P) {
      if (prayerDone[k]) continue;
      const p = P[k];
      const hit = (a <= b) ? (a < p && b >= p) : (a < p || b >= p);
      if (hit && WE.hour > 3 && WE.hour < 23) {
        prayerDone[k] = 1;
        try { if (CT.audio && CT.audio.adhan) CT.audio.adhan(k); } catch (e) {}
      }
    }
  }
  WE.prayers = prayerTimes;

  // =====================================================================
  //  لوحة الإعدادات: بنضيف سطر «الوقت» جوه شاشة الإعدادات الموجودة
  // =====================================================================
  function injectPanel() {
    const ui = CT.ui; if (!ui || ui.cur !== 'settings') return;
    const root = document.getElementById('screens'); if (!root) return;
    const pan = root.querySelector('.panel main'); if (!pan) return;
    if (pan.querySelector('[data-wx]')) { refreshPanel(pan); return; }
    const sec = document.createElement('section');
    sec.setAttribute('data-wx', '1');
    const label = W0() && W0().TOD ? W0().TOD.map(t => t.n.split('/')[0].trim()) : NAMES;
    let html = '<h3>الجو والوقت</h3>';
    html += '<div class="row"><span>نظام الوقت</span><div class="seg" data-wxseg="1">';
    html += '<button data-wxmode="live" class="' + (WE.mode === 'live' ? 'on' : '') + '">دورة حية</button>';
    for (let i = 0; i < label.length; i++) html += '<button data-wxmode="' + i + '" class="' + (WE.mode === 'preset' && WE.preset === i ? 'on' : '') + '">' + label[i] + '</button>';
    html += '</div></div>';
    html += '<div class="row"><span>الساعة</span><b data-wxclock="1">—</b></div>';
    html += '<div class="row"><span>الجو</span><b data-wxstate="1">—</b></div>';
    html += '<p class="hint">«دورة حية»: الشمس بتتحرك لوحدها والنهار بيخلص في ' + Math.round(WE.daySeconds / 60) + ' دقيقة. البرستات بتوقف الساعة على وقتها.</p>';
    sec.innerHTML = html;
    pan.appendChild(sec);
    sec.addEventListener('click', ev => {
      const b = ev.target.closest('[data-wxmode]'); if (!b) return;
      const v = b.getAttribute('data-wxmode');
      if (v === 'live') WE.setMode('live'); else WE.setMode('preset', +v);
      try { if (CT.audio) CT.audio.sfx('click'); } catch (e) {}
      injectPanel();
    });
    refreshPanel(pan);
  }
  function refreshPanel(pan) {
    const c = pan.querySelector('[data-wxclock]'), s = pan.querySelector('[data-wxstate]');
    const hh = Math.floor(WE.hour), mm = Math.floor((WE.hour - hh) * 60);
    if (c) c.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ' · ' + phaseName();
    if (s) s.textContent = wxName() + ' · قبضة ' + WE.grip.toFixed(2);
    pan.querySelectorAll('[data-wxmode]').forEach(b => {
      const v = b.getAttribute('data-wxmode');
      const on = v === 'live' ? WE.mode === 'live' : (WE.mode === 'preset' && WE.preset === +v);
      b.classList.toggle('on', on);
    });
  }
  function phaseName() {
    const e = WE.sunInfo ? WE.sunInfo.elev : 0, h = WE.hour;
    if (e < -8) return 'ليل';
    if (e < 0) return h < 12 ? 'فجر' : 'غروب';
    if (e < 8) return h < 12 ? 'شروق' : 'مغرب';
    if (e < 30) return h < 12 ? 'صباح' : 'عصر';
    return 'ظهر';
  }
  function wxName() {
    if (WE.f.storm > .35) return 'عاصفة رملية';
    if (WE.f.rain > .3) return 'مطر';
    if (WE.f.dust > .3) return 'غبار خفيف';
    if (WE.f.cloud > .5) return 'سحاب';
    return 'صافي';
  }
  WE.wxName = wxName;
  WE.phaseName = phaseName;

  // =====================================================================
  //  التبديل بين الأوضاع
  // =====================================================================
  WE.setMode = function (mode, i) {
    if (mode === 'preset') {
      WE.mode = 'preset'; WE.preset = clamp(+i || 0, 0, HOURS.length - 1);
      WE.hour = HOURS[WE.preset];
      const st = S(); if (st) { st.tod = WE.preset; WE._seenTod = WE.preset; }
    } else {
      WE.mode = 'live';
      const st = S(); if (st) st.wxLive = 1;
    }
    try { if (CT.save && CT.save.commit) CT.save.commit(); } catch (e) {}
  };
  WE.setHour = function (h) { WE.hour = ((h % 24) + 24) % 24; };
  WE.stats = () => ({
    hour: +WE.hour.toFixed(2), mode: WE.mode, preset: WE.preset, kind: WE.wxKind,
    f: { rain: +WE.f.rain.toFixed(3), dust: +WE.f.dust.toFixed(3), storm: +WE.f.storm.toFixed(3), cloud: +WE.f.cloud.toFixed(3), wind: +WE.f.wind.toFixed(3), wet: +WE.f.wet.toFixed(3) },
    grip: +WE.grip.toFixed(3), visibility: +WE.visibility.toFixed(3),
    sun: WE.sunInfo ? { elev: +WE.sunInfo.elev.toFixed(1), az: +WE.sunInfo.az.toFixed(1), night: +WE.sunInfo.night.toFixed(2) } : null,
    fog: +(W0() && W0().FOGD || 0).toFixed(5), lastError: WE.lastError || null
  });

  // =====================================================================
  //  التركيب على اللعبة
  // =====================================================================
  function hookGame() {
    const W = W0(), G = CT.game;
    if (W && W.update && !W.__wxHook) {
      const orig = W.update;
      W.update = function (dt, car, t) {
        const r = orig.apply(this, arguments);
        try { weatherStep(dt); } catch (e) { WE.lastError = 'step:' + (e && e.message); }
        return r;
      };
      W.__wxHook = 1;
    }
    if (G && typeof G.spec === 'function' && !G.__wxSpec) {
      const sp = G.spec;
      G.spec = function () {
        const s = sp.apply(this, arguments);
        if (s && typeof s.grip === 'number') s.grip *= WE.grip;
        return s;
      };
      G.__wxSpec = 1; WE._hookedSpec = 1;
    }
  }

  WE.init = function () {
    if (inited) return true;
    const W = W0();
    if (!W || !W.scene || !W.camera || !W.renderer) return false;
    inited = true;
    try {
      buildScene();
      hookGame();
      // نبدأ من البرست المحفوظ، أو الدورة الحية لو اللاعب اختارها قبل كده
      const st = S() || {};
      const pr = clamp(Number(st.tod === undefined ? 1 : st.tod) || 0, 0, HOURS.length - 1);
      WE.preset = pr; WE.hour = HOURS[pr];
      WE.mode = st.wxLive ? 'live' : 'preset';
      WE.clock = 0;
      baseFF = (W.q && W.q[3]) || W.FF || 1200;
      // لو اللاعب غيّر البرست من الشاشة القديمة، بنتبعه
      WE._seenTod = st.tod;
      WE._watchTod = setInterval(() => {
        const s2 = S(); if (!s2) return;
        if (s2.tod !== WE._seenTod && +s2.tod !== WE.preset) { WE._seenTod = s2.tod; WE.setMode('preset', s2.tod); }
      }, 700);
    } catch (e) { WE.lastError = 'init:' + (e && e.message); }
    return true;
  };

  // بنستنى المشهد يجهز (اللعبة بتبني العالم بعد التحميل)
  (function waitForWorld(tries) {
    tries = tries || 0;
    try { if (WE.init()) return; } catch (e) { WE.lastError = 'wait:' + (e && e.message); }
    if (tries < 3000) requestAnimationFrame(() => waitForWorld(tries + 1));
  })();
})(window.CT);

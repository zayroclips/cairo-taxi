/* بناء العالم ثلاثي الأبعاد: شوارع، أرصفة، سور النيل، مباني، يفط، إشارات، معالم
   Builds the 3D city from the road network (CT.map). */
(function (CT) {
  'use strict';
  const T = THREE, M = CT.map, U = CT.U, D = CT.DATA, CFG = CT.CFG;
  const W = CT.world = { cellMeshes: [], bCells: [], stations: [], cps: [], ramps: [], det: [], q: CFG.quality[2], visT: 0 };
  // بنسلّم الشاشة للمتصفح بين المراحل عشان شريط التحميل يترسم فعلاً مش يتجمّد
  const paint = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 60); });
  const du = new T.Object3D(); du.rotation.order = 'YXZ';
  const _dir = new T.Vector3();
  const UP = [0, 1, 0];

  function tex(draw, w, h, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); if (rep) t.wrapS = t.wrapT = T.RepeatWrapping;
    if (W.renderer) t.anisotropy = Math.min(CFG.perf.anisoMax, W.renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  // ---------- أدوات الهندسة المدمجة (Geometry builder) ----------
  const GB = () => ({ p: [], n: [], u: [], c: [], i: [] });
  // كاش مواد للأجسام الساكنة: نفس اللون = نفس المادة، فالأجسام اللي بنفس اللون
  // تقدر تتدمج في draw call واحد. ممنوع يستخدم للعربيات أو المشاة (ألوانهم بتتغير في اللعب).
  const matCache = new Map();
  const matLam = (col) => { const k = 'L|' + col; let m = matCache.get(k); if (!m) { m = new T.MeshLambertMaterial({ color: col }); matCache.set(k, m); } return m; };
  function quad(g, pts, col, nrm, uvs) {
    const o = g.p.length / 3, n = nrm || UP, c = col || [1, 1, 1];
    pts.forEach((q, k) => {
      g.p.push(q[0], q[1], q[2]); g.n.push(n[0], n[1], n[2]); g.c.push(c[0], c[1], c[2]);
      g.u.push(uvs ? uvs / 1 * 0 + q[0] / uvs : q[0] / 8, uvs ? q[2] / uvs : q[2] / 8);
    });
    g.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }

  /** تصحيح اتجاه المثلثات: لازم الوش الأمامي يوافق النورمال، وإلا المادة اللي وشين
      (DoubleSide) بتقلب النورمال والأرض تبقى من غير شمس خالص. */
  function fixWinding(P, N, I) {
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
      const nx = N[a] + N[b] + N[c], ny = N[a + 1] + N[b + 1] + N[c + 1], nz = N[a + 2] + N[b + 2] + N[c + 2];
      if (gx * nx + gy * ny + gz * nz < 0) { const tmp = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = tmp; }
    }
    return I;
  }
  function geoOf(g) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(g.p, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(g.n, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(g.u, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(g.c, 3));
    geo.setIndex(fixWinding(g.p, g.n, g.i)); geo.computeBoundingSphere(); return geo;
  }
  const mesh = (g, mat, shadow) => { const m = new T.Mesh(geoOf(g), mat); m.receiveShadow = !!shadow; W.scene.add(m); return m; };

  // ---------- المشهد والإضاءة والسماء ----------
  W.TOD = (CFG.tod || []).map(t => ({ n: t.n, p: t }));
  W.init = function (canvas) {
    const rd = W.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    rd.shadowMap.type = T.PCFSoftShadowMap; rd.shadowMap.enabled = true;
    rd.toneMapping = T.ACESFilmicToneMapping; rd.toneMappingExposure = 1.02;
    const sc = W.scene = new T.Scene();
    W.FOGD = .0011; W.FC = new T.Color('#e7dcc4'); W.FD = new T.Color('#bf9350'); W.dk = 0;
    sc.fog = new T.FogExp2('#e7dcc4', W.FOGD); sc.background = new T.Color('#e7dcc4');
    W.camera = new T.PerspectiveCamera(60, 1, .4, 5000);
    // إضاءة: شمس واحدة + تعبئة سماوية خفيفة جداً، واللون من السماء والموديل من الشمس
    W.hemi = new T.HemisphereLight('#cfe2ff', '#8f8270', .42); sc.add(W.hemi);
    W.amb = new T.AmbientLight('#ffe9cf', .34); sc.add(W.amb);
    const dl = W.dl = new T.DirectionalLight('#ffe6bd', 2.4); dl.castShadow = true;
    // ضوء تعبئة عكسي بشدة قليلة: بيشتغل بس وقت الشمس الواطية عشان الأسفلت يتقري
    // من غير ما نرفع الإضاءة المحيطة لحد ما المشهد كله يبقى باهت. من غير ظل.
    const fl = W.fill = new T.DirectionalLight('#ffd9b0', 0); fl.castShadow = false; sc.add(fl);
    dl.shadow.bias = -.0004; dl.shadow.normalBias = .03; dl.shadow.mapSize.set(2048, 2048);
    W.setShadowBox = function (d) {
      const h = Math.max(30, (d || 90) / 2);
      Object.assign(dl.shadow.camera, { left: -h, right: h, top: h, bottom: -h, near: 1, far: 400 });
      dl.shadow.camera.updateProjectionMatrix();
    };
    W.setShadowBox(200);
    sc.add(dl, dl.target); W.SO = [-160, 150, 40]; W.sunDir = [-.5, .6, .2];
    // سماء متدرجة: لون الأفق = لون الضباب بالظبط، عشان الأفق يذوب في السما مش يقطع
    W.sky = new T.Mesh(new T.SphereGeometry(4000, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { zen: { value: new T.Color('#5f9ede') }, hor: { value: new T.Color('#e7dcc4') }, sunC: { value: new T.Color('#ffe6bd') }, sunDir: { value: new T.Vector3(.3, .7, .2) } },
      vertexShader: 'varying vec3 vd;void main(){vd=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: [
        'uniform vec3 zen;uniform vec3 hor;uniform vec3 sunC;uniform vec3 sunDir;varying vec3 vd;',
        'void main(){',
        ' vec3 d=normalize(vd);',
        ' float t=pow(clamp(d.y,0.,1.),.62);',
        ' vec3 c=mix(hor,zen,t);',
        ' float s=max(dot(d,normalize(sunDir)),0.);',
        ' c+=sunC*(pow(s,1400.)*.85+pow(s,22.)*.16);',
        ' gl_FragColor=vec4(c,1.);',
        '}'
      ].join('\n')
    }));
    sc.add(W.sky);
    // خريطة بيئة من السما: الانعكاس على الدهان والزجاج والأسفلت هو اللي بيدي إحساس الخامة
    W.envRT = new T.WebGLCubeRenderTarget(128, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    W.envCam = new T.CubeCamera(1, 6000, W.envRT);
    /* بناء خريطة البيئة. لازم نفصل الـenvironment قبل الرسم: الكاميرا المكعبة بترسم
       جوه envRT، ولو الـscene لسه شايل envRT.texture كـenvironment بنبقى بنرسم في نفس
       التكستشر اللي بنقرأ منه = framebuffer feedback loop (GL_INVALID_OPERATION 1282).
       الترتيب: نفصل → نرسم → نرجّع الهدف الافتراضي → نوصّل التكستشر الجديد. */
    W.buildEnv = function () {
      if (!W.envCam || !W.envRT) return;
      W.scene.environment = null;
      W.envCam.position.set(0, 40, 0);
      W.envCam.update(W.renderer, W.scene);
      W.renderer.setRenderTarget(null);
      W.scene.environment = W.envRT.texture;
    };
    W.buildEnv();
    W.sun = new T.Mesh(new T.SphereGeometry(1, 4, 3), new T.MeshBasicMaterial({ color: '#ffe2a8', fog: false }));
    W.sun.visible = false; sc.add(W.sun);
    // ظل بسيط تحت العربية لما الظلال الحقيقية تكون مقفولة (LOW)
    // ظل تلامس ناعم: قرص بألوان رؤوس + MultiplyBlending (من غير أي texture)
    const csGeo = new T.CircleGeometry(1, 28);
    const csPos = csGeo.attributes.position, csCol = [];
    for (let i = 0; i < csPos.count; i++) {
      const r = Math.min(1, Math.hypot(csPos.getX(i), csPos.getY(i)));
      const k = .34 + .66 * Math.pow(r, 1.6);
      csCol.push(k, k, k);
    }
    csGeo.setAttribute('color', new T.Float32BufferAttribute(csCol, 3));
    W.carShadow = new T.Mesh(csGeo, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: T.MultiplyBlending }));
    W.carShadow.rotation.x = -Math.PI / 2; W.carShadow.visible = false; W.carShadow.renderOrder = 2; sc.add(W.carShadow);
    // ظل تلامس ناعم تحت أي حاجة متحركة (شغال في كل مستويات الجودة)
    const blobT = tex((g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(0,0,0,.34)'); gr.addColorStop(.5, 'rgba(0,0,0,.20)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, 64, 64);
    const bm = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false }), 240);
    bm.frustumCulled = false; bm.renderOrder = 1; bm.count = 0; sc.add(bm);
    W.blob = { m: bm, n: 0 };
    W.resize();
  };
  /** ظل تلامس تحت عربية/مشاة — بيتبني كل فريم في InstancedMesh واحد */
  W.blobAdd = function (x, z, rx, rz, h, y) {
    const B = W.blob; if (!B || B.n >= 240) return;
    du.position.set(x, y || .072, z); du.rotation.set(-Math.PI / 2, h || 0, 0); du.scale.set(rx, rz, 1); du.updateMatrix();
    B.m.setMatrixAt(B.n++, du.matrix);
  };
  W.blobFlush = function () { const B = W.blob; if (!B) return; B.m.count = B.n; B.m.instanceMatrix.needsUpdate = true; };
  W.resize = function () {
    W.renderer.setSize(innerWidth, innerHeight, false);
    W.camera.aspect = innerWidth / innerHeight; W.camera.updateProjectionMatrix();
  };
  /** ضبط الضباب على مدى الرسم: مدى أقصر = ضباب أتقل، عشان مفيش قطع حاد */
  function applyFog() {
    if (!W.scene || !W.scene.fog) return;
    const base = W.FOGD || .0016;
    const k = Math.max(.55, Math.min(2.4, 1200 / Math.max(300, W.FF || 1200)));
    W.scene.fog.density = base * k * (1 + (W.dk || 0) * 2.2);
    W.scene.fog.color.copy(W.FC);
    if (W.scene.background && W.scene.background.copy) W.scene.background.copy(W.FC);
  }
  W.setQuality = function (i) {
    const q = W.q = CFG.quality[i], rd = W.renderer;
    rd.setPixelRatio(Math.min(devicePixelRatio || 1, q[1]));
    rd.shadowMap.enabled = q[2] > 0;
    if (q[2]) { W.dl.shadow.mapSize.set(q[2], q[2]); if (W.dl.shadow.map) { W.dl.shadow.map.dispose(); W.dl.shadow.map = null; } }
    if (W.setShadowBox) W.setShadowBox(q[7] || 90);
    W.FF = q[3]; W.detailDist = q[8] || 140; W.propK = (q[9] === undefined ? 1 : q[9]); W.texSize = q[10] || 1024;
    // تفاصيل الواجهات (واجهات المحلات، بلاطات الأدوار، الشرفات، الدش، الخزانات، التكييفات)
    // بتتبني مرة واحدة بعدد ثابت، فمن غير السطر ده مستوى الجودة مكانش بيغيّر أي مثلث.
    const dk = [.3, .55, 1, 1][i]; if (dk !== undefined) (W.det || []).forEach(m => {
      if (m.userData.full === undefined) m.userData.full = m.count;
      m.count = Math.max(1, Math.round(m.userData.full * dk));
    });
    W.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    W.resize(); applyFog();
  };
  // ---------- الأوقات: انتقال ناعم في 2.5 ثانية ----------
  const todState = p => ({
    zen: new T.Color(p.zen), hor: new T.Color(p.hor), fog: new T.Color(p.hor),
    sunC: new T.Color(p.sun), sunI: p.sunI, elev: p.elev, azim: p.azim,
    ambSky: new T.Color(p.ambSky), ambGnd: new T.Color(p.ambGnd), amb: p.amb,
    exp: p.exp, fogD: p.fog
  });
  function todApply(a, b, k) {
    const L = (x, y) => x.clone().lerp(y, k);
    const un = W.sky.material.uniforms;
    un.zen.value.copy(L(a.zen, b.zen)); un.hor.value.copy(L(a.hor, b.hor));
    W.FC.copy(L(a.fog, b.fog));
    W.dl.color.copy(L(a.sunC, b.sunC)); W.dl.intensity = a.sunI + (b.sunI - a.sunI) * k;
    const elev = (a.elev + (b.elev - a.elev) * k) * Math.PI / 180, azim = (a.azim + (b.azim - a.azim) * k) * Math.PI / 180;
    const D3 = 230, ce = Math.cos(elev);
    W.SO = [ce * Math.sin(azim) * D3, Math.max(14, Math.sin(elev) * D3), ce * Math.cos(azim) * D3];
    W.sunDir = [ce * Math.sin(azim), Math.max(.08, Math.sin(elev)), ce * Math.cos(azim)];
    un.sunDir.value.set(W.sunDir[0], W.sunDir[1], W.sunDir[2]).normalize();
    un.sunC.value.copy(L(a.sunC, b.sunC));
    W.hemi.color.copy(L(a.ambSky, b.ambSky)); W.hemi.groundColor.copy(L(a.ambGnd, b.ambGnd));
    const ed = elev * 180 / Math.PI;                                   // ارتفاع الشمس بالدرجات
    const lowSun = Math.max(0, Math.min(1, (26 - Math.abs(ed)) / 26)); // شمس واطية → أرضية إضاءة
    W.hemi.intensity = (a.amb + (b.amb - a.amb) * k) * 1.2 + .16 + .18 * lowSun;
    if (W.fill) { W.fill.position.set(-W.SO[0], 90, -W.SO[2]); W.fill.intensity = .45 * lowSun; }
    W.renderer.toneMappingExposure = a.exp + (b.exp - a.exp) * k;
    W.FOGD = a.fogD + (b.fogD - a.fogD) * k;
    applyFog();
    const hl = (a.amb + (b.amb - a.amb) * k) > .12 ? 1 : 0;
    W.hlI = 1.4 + hl * 1.8;
    if (W.bmat) W.bmat.emissiveIntensity = .25 + (1 - Math.min(1, (a.amb + (b.amb - a.amb) * k) * 4)) * 1.1;
    if (W.neon) {
      const on = hl === 0 && !!W.q[6];
      W.neon.forEach(m => { m.visible = on; m.material.opacity = on ? .16 : 0; });
    }
  }
  W.setTod = function (i, instant) {
    const t = W.TOD[i] || W.TOD[1], target = todState(t.p || t);
    W.todI = i;
    if (instant || !W.todCur) { W.todCur = target; W.todTo = null; W.todT = 1; todApply(target, target, 1); if (W.buildEnv) W.buildEnv(); return; }
    W.todFrom = W.todCur; W.todTo = target; W.todT = 0;
  };

  // ---------- بناء كل شيء ----------
  W.build = async function (progress) {
    progress = progress || (() => {});
    const sc = W.scene;
    const asphaltT = tex((g, w, h) => {
      g.fillStyle = '#3a3d43'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {                                  // بقع إصلاح بدرجات مختلفة
        const v = 44 + Math.random() * 22;
        g.fillStyle = 'rgba(' + v + ',' + (v + 1) + ',' + (v + 5) + ',.5)';
        g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 90, 14 + Math.random() * 60, Math.random() * 3, 0, 7); g.fill();
      }
      for (let i = 0; i < 5200; i++) {                                // حبيبات
        const v = 38 + Math.random() * 46;
        g.fillStyle = 'rgba(' + v + ',' + (v + 1) + ',' + (v + 4) + ',.55)';
        g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
      }
      g.strokeStyle = 'rgba(22,22,26,.55)'; g.lineWidth = 2;           // شروخ
      for (let i = 0; i < 7; i++) {
        let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 7; k++) { x += (Math.random() - .5) * 46; y += (Math.random() - .5) * 46; g.lineTo(x, y); }
        g.stroke();
      }
      g.strokeStyle = 'rgba(28,28,32,.5)'; g.lineWidth = 3;            // خطوط قطران
      for (let i = 0; i < 3; i++) { const y = Math.random() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (Math.random() - .5) * 20); g.stroke(); }
    }, 1024, 1024, 1);
    const paveT = tex((g, w, h) => {
      g.fillStyle = '#b6b0a1'; g.fillRect(0, 0, w, h);
      const N = 4, cw = w / N, ch = h / N;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {         // بلاط بألوان متقاربة
        const v = 168 + Math.random() * 22;
        g.fillStyle = 'rgb(' + Math.round(v) + ',' + Math.round(v - 4) + ',' + Math.round(v - 18) + ')';
        g.fillRect(x * cw + 1, y * ch + 1, cw - 2, ch - 2);
      }
      for (let i = 0; i < 1800; i++) { const v = 150 + Math.random() * 60; g.fillStyle = 'rgba(' + v + ',' + (v - 6) + ',' + (v - 22) + ',.35)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.strokeStyle = 'rgba(96,90,80,.95)'; g.lineWidth = 5;             // فواصل البلاط ٦٠ سم
      for (let i = 0; i <= N; i++) { g.beginPath(); g.moveTo(i * cw, 0); g.lineTo(i * cw, h); g.moveTo(0, i * ch); g.lineTo(w, i * ch); g.stroke(); }
    }, 256, 256, 1);
    const groundT = tex((g, w, h) => { g.fillStyle = '#8f8b7d'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { const v = 120 + Math.random() * 40; g.fillStyle = 'rgba(' + v + ',' + (v - 6) + ',' + (v - 24) + ',.35)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); } }, 128, 128, 1);
    W.waterT = tex((g, w, h) => { g.fillStyle = '#2a7fa0'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2; for (let i = 0; i < 26; i++) { g.beginPath(); const y = Math.random() * h, x = Math.random() * w; g.moveTo(x, y); g.quadraticCurveTo(x + 20, y - 4, x + 44, y); g.stroke(); } }, 256, 256, 1);
    W.waterT.repeat.set(120, 120);
    const mats = {
      asph: new T.MeshStandardMaterial({ map: asphaltT, side: T.DoubleSide, roughness: .82, metalness: .04, envMapIntensity: .55 }),
      side: new T.MeshLambertMaterial({ map: paveT, color: '#b3aa98', side: T.DoubleSide }),
      curb: new T.MeshLambertMaterial({ map: tex((g, w, h) => { g.fillStyle = '#9a9c9f'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(60,62,66,.55)'; for (let i = 0; i < w; i += 32) g.fillRect(i, 0, 3, h); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, w, 5); g.fillStyle = 'rgba(40,42,46,.35)'; g.fillRect(0, h - 6, w, 6); }, 128, 32, 1), side: T.DoubleSide }),
      mark: new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
      wall: new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
    };

    // الأرض والنيل والجزيرة
    const land = GB();
    for (let z = -400; z < 5800; z += 40) {
      const z2 = z + 40;
      quad(land, [[M.xc(z) - 17.5, -.02, z], [3600, -.02, z], [3600, -.02, z2], [M.xc(z2) - 17.5, -.02, z2]], [1, 1, 1], UP, 14);
      quad(land, [[-3600, -.02, z], [M.xw(z) + 17.5, -.02, z], [M.xw(z2) + 17.5, -.02, z2], [-3600, -.02, z2]], [1, 1, 1], UP, 14);
    }
    const landM = mesh(land, new T.MeshLambertMaterial({ map: groundT, color: '#b9b09c', side: T.DoubleSide }), true); landM.frustumCulled = false;
    groundT.repeat.set(1, 1);
    W.water = new T.Mesh(new T.PlaneGeometry(9000, 9000), new T.MeshPhongMaterial({ map: W.waterT, color: '#2e86ab', shininess: 95, specular: '#cfe3ec', vertexColors: false }));
    W.water.rotation.x = -Math.PI / 2; W.water.position.set(0, -.9, 2400); sc.add(W.water);
    const I = M.island, isl = new T.Mesh(new T.CylinderGeometry(1, 1, 1.2, 48), new T.MeshLambertMaterial({ color: '#6e9060' }));
    isl.scale.set(I.rx, 1, I.rz); isl.position.set(I.x, -.55, I.z); isl.receiveShadow = true; sc.add(isl);
    progress(.1, 'الأرض والنيل'); await paint();

    buildRoads(mats); progress(.3, 'الشوارع والأرصفة'); await paint();
    buildWalls(mats); progress(.4, 'سور النيل'); await paint();
    reserveSpots(); await buildBuildings(); progress(.75, 'المباني والمحلات'); await paint();
    buildProps(); progress(.85, 'الإشارات والأعمدة'); await paint();
    buildSigns(); buildNeon(); progress(.9, 'اليفط'); await paint();
    buildRailing(); buildShore(); buildDecor(); progress(.97, 'اليفط والمعالم'); await paint();
    splitInstanced(); mergeStatics(); progress(.99, 'تجهيز الرسم'); await paint();
  };

  // ---------- دمج الـmeshes الساكنة اللي بتشترك في نفس المادة ----------
  // بيتنادى في آخر W.build، ووقتها المشهد فيه جغرافيا العالم بس — العربيات والمشاة
  // والمؤثرات بتتضاف بعده — فمفيش حاجة متحركة ممكن تتلجم في مكانها.
  // بنستثني خلايا الأسفلت والمباني لأنهم بيتقلبوا visible/material كل فريم.
  function mergeStatics() {
    const skip = new Set();
    (W.bCells || []).forEach(c => skip.add(c.m));
    (W.cellMeshes || []).forEach(c => (c.ms || []).forEach(m => skip.add(m)));
    (W.det || []).forEach(m => skip.add(m));
    const CS = 400;
    const groups = new Map();
    W.scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || skip.has(o)) return;
      if (!o.visible || o.renderOrder !== 0 || Array.isArray(o.material)) return;
      const m = o.material; if (!m || m.transparent || m.polygonOffset || m.alphaTest > 0) return;
      const g = o.geometry;
      if (!g || !g.attributes.position || !g.attributes.normal) return;
      let p = o.parent, hidden = false;
      while (p && p !== W.scene) { if (!p.visible) { hidden = true; break; } p = p.parent; }
      if (hidden) return;
      o.updateMatrixWorld(true);
      const e = o.matrixWorld.elements;
      const hasC = !!g.attributes.color, hasU = !!g.attributes.uv;
      const tri = (g.index ? g.index.count : g.attributes.position.count) / 3;
      const cs = tri <= 60 ? 600 : CS;   // القطعة الصغيرة على خلية ٦٠٠ م، والباقي على خلية ٤٠٠ م            // القطعة الصغيرة تتجمع على خلية أوسع: مثلثاتها مش بتفرق
      const k = m.uuid + '|' + Math.floor(e[12] / cs) + '_' + Math.floor(e[14] / cs) + '|' + (hasC ? 'c' : 'n') + (hasU ? 'u' : 'x');
      let a = groups.get(k);
      if (!a) { a = { mat: m, ms: [], tri: 0, shadow: false, hasC: hasC }; groups.set(k, a); }
      a.ms.push(o); a.tri += (g.index ? g.index.count : g.attributes.position.count) / 3;
      if (o.castShadow) a.shadow = true;
    });
    const v = new T.Vector3(), nm = new T.Vector3(), nmat = new T.Matrix3();
    groups.forEach(gr => {
      if (gr.ms.length < 3 || gr.tri > 120000) return;
      const P = [], N = [], Uv = [], C = [], I = []; let off = 0;
      gr.ms.forEach(o => {
        const g = o.geometry, pa = g.attributes.position, na = g.attributes.normal;
        const ua = g.attributes.uv, ca = g.attributes.color, ia = g.index;
        o.updateMatrixWorld(true); nmat.getNormalMatrix(o.matrixWorld);
        for (let i = 0; i < pa.count; i++) {
          v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); P.push(v.x, v.y, v.z);
          nm.fromBufferAttribute(na, i).applyMatrix3(nmat).normalize(); N.push(nm.x, nm.y, nm.z);
          if (ua) Uv.push(ua.getX(i), ua.getY(i)); else Uv.push(0, 0);
          if (ca) C.push(ca.getX(i), ca.getY(i), ca.getZ(i)); else C.push(1, 1, 1);
        }
        if (ia) { for (let i = 0; i < ia.count; i++) I.push(ia.getX(i) + off); }
        else { for (let i = 0; i < pa.count; i++) I.push(i + off); }
        off += pa.count;
      });
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(Uv, 2));
      if (gr.hasC || gr.mat.vertexColors) geo.setAttribute('color', new T.Float32BufferAttribute(C, 3));
      geo.setIndex(I); geo.computeBoundingSphere();
      const mm = new T.Mesh(geo, gr.mat);
      mm.castShadow = gr.shadow; mm.receiveShadow = true; mm.frustumCulled = true; mm.matrixAutoUpdate = false;
      W.scene.add(mm);
      gr.ms.forEach(o => { if (o.parent) o.parent.remove(o); });
    });
  }

  // ---------- تقسيم الـinstanced على خلايا ----------
  // كل نسخة كانت InstancedMesh واحد عالمي بـfrustumCulled=false، يعني كل النخل والعمدة
  // واليفط والشرفات بيترسموا كل فريم مهما كانت الكاميرا فين (٢ مليون مثلث). هنا بنقسّمها
  // على خلايا ٣٠٠ م زي خلايا الأسفلت، فقص المسافة والـfrustum يشتغلوا فعلًا.
  function splitInstanced() {
    const ICS = 600;
    const srcs = W.scene.children.filter(o => o.isInstancedMesh && o.count > 24);
    const mtx = new T.Matrix4(), pos = new T.Vector3(), col = new T.Color();
    srcs.forEach(src => {
      const n = src.count, buckets = new Map();
      for (let i = 0; i < n; i++) {
        src.getMatrixAt(i, mtx); pos.setFromMatrixPosition(mtx);
        const k = Math.floor(pos.x / ICS) + ',' + Math.floor(pos.z / ICS);
        let b = buckets.get(k); if (!b) { b = []; buckets.set(k, b); }
        b.push(i);
      }
      if (buckets.size < 2) { src.frustumCulled = true; try { if (src.computeBoundingSphere) src.computeBoundingSphere(); } catch (e) {} return; }
      const inDet = W.det.indexOf(src) >= 0;
      buckets.forEach(ids => {
        const m = new T.InstancedMesh(src.geometry, src.material, ids.length);
        ids.forEach((idx, j) => {
          src.getMatrixAt(idx, mtx); m.setMatrixAt(j, mtx);
          if (src.instanceColor) { src.getColorAt(idx, col); m.setColorAt(j, col); }
        });
        m.castShadow = src.castShadow; m.receiveShadow = src.receiveShadow;
        m.frustumCulled = true; m.matrixAutoUpdate = false;
        try { if (m.computeBoundingSphere) m.computeBoundingSphere(); } catch (e) {}
        if (m.instanceMatrix) m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        W.scene.add(m);
        if (inDet) W.det.push(m);
      });
      W.scene.remove(src);
      W.det = W.det.filter(x => x !== src);
    });
  }

  // ---------- الشوارع: أسفلت + رصيف + بردورة + علامات ----------
  function buildRoads(mats) {
    const cells = new Map(), CS = 300;
    const cellOf = (x, z) => {
      const k = Math.floor(x / CS) + ',' + Math.floor(z / CS); let c = cells.get(k);
      if (!c) { c = { a: GB(), s: GB(), k: GB(), m: GB(), cx: (Math.floor(x / CS) + .5) * CS, cz: (Math.floor(z / CS) + .5) * CS }; cells.set(k, c); }
      return c;
    };
    // الرصيف لازم يقف قبل أسفلت أي شارع تاني (تقاطع، نهاية طريق، أو شارع جانب)
    const trimAt = (e, atStart) => {
      const px = atStart ? e.x1 : e.x2, pz = atStart ? e.z1 : e.z2;
      let t = atStart ? (e.a.trim || 0) : (e.b.trim || 0);
      const reach = e.hw + e.sw;
      for (const f of M.edges) {
        if (f === e || f.kind === 'bridge') continue;
        const dx = px - f.x1, dz = pz - f.z1;
        const sf = dx * f.dx + dz * f.dz, lat = dx * f.rx + dz * f.rz;
        if (sf > -1 && sf < f.len + 1 && Math.abs(lat) < reach + f.hw) {
          const need = f.hw + .8;
          if (Math.abs(lat) < need) t = Math.max(t, Math.sqrt(Math.max(0, need * need - lat * lat)) + .5);
        }
        const den = e.dx * f.dz - e.dz * f.dx;
        if (Math.abs(den) > 1e-5) {
          const tc = ((f.x1 - e.x1) * f.dz - (f.z1 - e.z1) * f.dx) / den;
          const uf = ((f.x1 - e.x1) * e.dz - (f.z1 - e.z1) * e.dx) / den;
          if (tc > 0 && tc < e.len && uf > -1 && uf < f.len + 1) {
            const fromEnd = atStart ? tc : e.len - tc;
            t = Math.max(t, fromEnd + f.hw + .5);
          }
        }
      }
      return Math.min(t, e.len);
    };
    // شبكة مكانية: كل حافة/عقدة متسجلة في خلايا تغطيها، عشان نعرف بسرعة لو نقطة رصيف واقعة على أسفلت
    const ES = 90, egrid = new Map(), ngrid = new Map();
    const cellKey = (x, z) => Math.floor(x / ES) + ',' + Math.floor(z / ES);
    const reg = (map, k, v) => { let a = map.get(k); if (!a) { a = []; map.set(k, a); } a.push(v); };
    for (const f of M.edges) {
      const pad = f.hw + 1.5;
      const cx0 = Math.floor((Math.min(f.x1, f.x2) - pad) / ES), cx1 = Math.floor((Math.max(f.x1, f.x2) + pad) / ES);
      const cz0 = Math.floor((Math.min(f.z1, f.z2) - pad) / ES), cz1 = Math.floor((Math.max(f.z1, f.z2) + pad) / ES);
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) reg(egrid, cx + ',' + cz, f);
    }
    for (const n of M.nodes) {
      const r = n.maxhw + 1.5;
      const cx0 = Math.floor((n.x - r) / ES), cx1 = Math.floor((n.x + r) / ES);
      const cz0 = Math.floor((n.z - r) / ES), cz1 = Math.floor((n.z + r) / ES);
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) reg(ngrid, cx + ',' + cz, n);
    }
    // نقطة الرصيف حرّة لو مش واقعة على أسفلت شارع تاني ولا على قرص تقاطع
    const freePave = (x, z, self) => {
      const k = cellKey(x, z), list = egrid.get(k);
      if (list) for (let i = 0; i < list.length; i++) {
        const f = list[i];
        if (f === self || f.kind === 'bridge') continue;
        const dx = x - f.x1, dz = z - f.z1;
        const sf = dx * f.dx + dz * f.dz, lat = dx * f.rx + dz * f.rz;
        if (sf > -.2 && sf < f.len + .2 && Math.abs(lat) < f.hw + .18) return false;
      }
      const nl = ngrid.get(k);
      if (nl) for (let i = 0; i < nl.length; i++) {
        const n = nl[i], dx = x - n.x, dz = z - n.z, rr = n.maxhw + 1.7;
        if (dx * dx + dz * dz < rr * rr) return false;
      }
      return true;
    };
    // حارس: أي شريحة رصيف أو بردورة مركزها واقع على أسفلت شارع = تتشال قبل الرسم
    // (حماية دائمة مهما اتغيّرت أرقام الأركان أو عرض الشوارع بعدين)
    const paveQuad = (g, pts, col, nrm, uv) => {
      let sx = 0, sz = 0;
      for (let i = 0; i < pts.length; i++) { sx += pts[i][0]; sz += pts[i][2]; }
      const zn = M.zone(sx / pts.length, sz / pts.length);
      if (zn && zn.ok && zn.road) return;
      quad(g, pts, col, nrm, uv);
    };
    // علامات الطريق بتتقص على قطع: أي جزء جوه تقاطع (قرص عقدة أو أسفلت شارع تاني) بيتشال
    const MY = .105;                                       // ارتفاع العلامات فوق الأسفلت
    const blocked = (x, z, self) => {
      const k = cellKey(x, z), nl = ngrid.get(k);
      if (nl) for (let i = 0; i < nl.length; i++) { const n = nl[i], dx = x - n.x, dz = z - n.z, rr = n.maxhw + 1.2; if (dx * dx + dz * dz < rr * rr) return true; }
      const list = egrid.get(k);
      if (list) for (let i = 0; i < list.length; i++) {
        const f = list[i];
        if (f === self || f.kind === 'bridge') continue;
        const dx = x - f.x1, dz = z - f.z1;
        const sf = dx * f.dx + dz * f.dz, lat = dx * f.rx + dz * f.rz;
        if (sf > -1 && sf < f.len + 1 && Math.abs(lat) < f.hw + .6) return true;
      }
      return false;
    };
    const markRuns = (e, s0, s1) => {
      const out = [], step = 1.2; let cur = null;
      for (let s = s0; ; s += step) {
        const ss = Math.min(s, s1);
        const x = e.x1 + e.dx * ss, z = e.z1 + e.dz * ss;
        const ok = !blocked(x, z, e);
        if (ok) { if (!cur) cur = [ss, ss]; else cur[1] = ss; }
        else if (cur) { out.push(cur); cur = null; }
        if (ss >= s1) break;
      }
      if (cur) out.push(cur);
      return out.filter(r => r[1] - r[0] > 1.5);
    };
    const WHITE = [1, 1, 1], YEL = [1, .8, .1];
    // ألوان السطح: الأسفلت غامق والرصيف فاتح، والبردورة بينهم
    const ASPH = [.20, .21, .245], PAVE = [.74, .71, .65], CURB = [.60, .60, .62];
    const GUT = [.30, .30, .32], PAVE_EDGE = [.55, .53, .49];
    for (const e of M.edges) {
      const c = cellOf((e.x1 + e.x2) / 2, (e.z1 + e.z2) / 2), hw = e.hw, sw = e.sw;
      const P = (s, l, y) => [e.x1 + e.dx * s + e.rx * l, y, e.z1 + e.dz * s + e.rz * l];
      quad(c.a, [P(-.3, -hw, .06), P(e.len + .3, -hw, .06), P(e.len + .3, hw, .06), P(-.3, hw, .06)], ASPH, UP, 5.5);
      const s0 = trimAt(e, true), s1 = e.len - trimAt(e, false);
      e._s0 = s0; e._s1 = s1;
      if (s1 - s0 > 1) [1, -1].forEach(sg => {
        // الرصيف بيتقطع لقطع: أي جزء واقع فوق أسفلت شارع تاني أو قرص تقاطع بيتشال
        const step = .9, li = hw + Math.min(.15, sw * .3), lo = hw + sw - Math.min(.15, sw * .3);
        const band = s => { const p1 = P(s, sg * li, 0), p2 = P(s, sg * lo, 0), pm = P(s, sg * (li + lo) / 2, 0); return freePave(p1[0], p1[2], e) && freePave(p2[0], p2[2], e) && freePave(pm[0], pm[2], e); };
        // نهاية القطعة بالتنصيف: حد الأسفلت بالظبط بدل العينة كل ٠.٩م (كانت بتطلع متعرجة)
        const edgeAt = (sClear, sBlocked) => { let a = sClear, b = sBlocked; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (band(m)) a = m; else b = m; } return a; };
        const runs = [];
        let cur = null, prevOk = true, prevS = s0;
        for (let s = s0; ; s += step) {
          const ss = Math.min(s, s1);
          const ok = band(ss);
          if (ok) {
            if (!cur) cur = { a: prevOk ? ss : edgeAt(ss, prevS), b: ss };
            else cur.b = ss;
          } else if (cur) {
            cur.b = edgeAt(cur.b, ss);
            runs.push(cur); cur = null;
          }
          prevOk = ok; prevS = ss;
          if (ss >= s1) break;
        }
        if (cur) { if (!prevOk) cur.b = edgeAt(cur.b, prevS); runs.push(cur); }
        e._runs = e._runs || [];
        runs.forEach(r0 => {
          const r = [r0.a + .02, r0.b - .02];
          if (r[1] - r[0] < 1) return;
          e._runs.push({ sg: sg, a: r[0], b: r[1] });
          // جاتر غامق بين الأسفلت والبردورة، بعدين بردورة مرفوعة ١٥ سم، بعدين رصيف ببلاط ٦٠ سم
          const gIn = hw + .42, gOut = hw + sw;
          quad(c.a, [P(r[0], sg * hw, .065), P(r[1], sg * hw, .065), P(r[1], sg * gIn, .065), P(r[0], sg * gIn, .065)], GUT, UP, 2);
          paveQuad(c.s, [P(r[0], sg * gIn, .21), P(r[1], sg * gIn, .21), P(r[1], sg * gOut, .21), P(r[0], sg * gOut, .21)], PAVE, UP, 2.4);
          paveQuad(c.s, [P(r[0], sg * (gOut - .55), .212), P(r[1], sg * (gOut - .55), .212), P(r[1], sg * gOut, .212), P(r[0], sg * gOut, .212)], PAVE_EDGE, UP, 2.4);
          paveQuad(c.k, [P(r[0], sg * gIn, .065), P(r[1], sg * gIn, .065), P(r[1], sg * gIn, .21), P(r[0], sg * gIn, .21)], CURB, [-sg * e.rx, 0, -sg * e.rz], 4);
          // قفل طرف البردورة عند نهاية القطعة (كان بيسيب فتحة تشوف منها الأرض)
          [[r[0], -1], [r[1], 1]].forEach(end => {
            const se = end[0], dir = end[1];
            quad(c.k, [P(se, sg * gIn, .065), P(se, sg * gOut, .065), P(se, sg * gOut, .21), P(se, sg * gIn, .21)], CURB, [e.dx * dir, 0, e.dz * dir], 4);
          });
          // البردورة مدهونة أصفر وأسود بالتبادل (زي القاهرة) — على وش البردورة نفسه
          const PS = 2.4, kl = sg * (gIn - .012);
          for (let s2 = r[0]; s2 < r[1] - .25; s2 += PS) {
            const s3 = Math.min(s2 + PS, r[1]);
            const col = (Math.round(s2 / PS) % 2) ? [.06, .06, .06] : [.95, .78, .10];
            quad(c.k, [P(s2, kl, .068), P(s3, kl, .068), P(s3, kl, .208), P(s2, kl, .208)], col, [-sg * e.rx, 0, -sg * e.rz], 4);
          }
        });
      });
      // ---------- علامات الطريق: قطع نظيفة، مفيش خط جوه أي تقاطع ----------
      const mk = c.m;
      if (e.kind !== 'alley') {
        const runs = markRuns(e, s0, s1);
        const line = (sa, sb, l0, l1, col) => quad(mk, [P(sa, l0, MY), P(sb, l0, MY), P(sb, l1, MY), P(sa, l1, MY)], col, UP, 0);
        if (e.kind === 'corniche') runs.forEach(r => { line(r[0], r[1], -.34, -.16, YEL); line(r[0], r[1], .16, .34, YEL); });
        else {
          const dl = e.kind === 'avenue' ? 4 : 3, gap = e.kind === 'avenue' ? 10 : 9;
          runs.forEach(r => { for (let s = r[0]; s + dl < r[1]; s += gap) line(s, s + dl, -.09, .09, WHITE); });
        }
        if (e.kind === 'corniche' || e.kind === 'avenue') {
          runs.forEach(r => { line(r[0], r[1], -hw + .52, -hw + .66, WHITE); line(r[0], r[1], hw - .66, hw - .52, WHITE); });
          // دشات الحارات على نص العرض
          runs.forEach(r => [-hw * .5, hw * .5].forEach(l => { for (let s2 = r[0]; s2 + 3 < r[1]; s2 += 9) line(s2, s2 + 3, l - .09, l + .09, WHITE); }));
        }
      }
    }
    // تقاطعات: قرص أسفلت + عبّارات المشاة + خط الوقوف عند الإشارات
    for (const n of M.nodes) {
      const c = cellOf(n.x, n.z), r = n.maxhw, seg = 14, o = c.a.p.length / 3;
      c.a.p.push(n.x, .052, n.z); c.a.n.push(0, 1, 0); c.a.c.push(ASPH[0], ASPH[1], ASPH[2]); c.a.u.push(n.x / 9, n.z / 9);
      for (let k = 0; k < seg; k++) {
        const a = k / seg * CT.TAU; c.a.p.push(n.x + Math.cos(a) * r, .052, n.z + Math.sin(a) * r);
        c.a.n.push(0, 1, 0); c.a.c.push(ASPH[0], ASPH[1], ASPH[2]); c.a.u.push((n.x + Math.cos(a) * r) / 9, (n.z + Math.sin(a) * r) / 9);
        c.a.i.push(o, o + 1 + k, o + 1 + (k + 1) % seg);
      }
      if (!n.sig) continue;
      n.sig.arms.forEach(a => {
        const rx = -a.uz, rz = a.ux, hw = a.e.hw, mk = c.m;
        const at = (d, l) => [n.x + a.ux * d + rx * l, MY, n.z + a.uz * d + rz * l];
        const okP = (d, l) => { const p = at(d, l); return !blocked(p[0], p[2], a.e); };
        for (let l = -hw + 1.1; l < hw - 1.1; l += 1.4) {
          const d0 = n.zebD - 1.4, d1 = n.zebD + 1.4;
          if (!okP(d0, l - .35) || !okP(d1, l - .35) || !okP(d0, l + .35) || !okP(d1, l + .35)) continue;
          quad(mk, [at(d0, l - .35), at(d1, l - .35), at(d1, l + .35), at(d0, l + .35)], WHITE, UP, 0);
        }
        quad(mk, [at(n.zebD + 3.2, -hw + .3), at(n.zebD + 3.7, -hw + .3), at(n.zebD + 3.7, -.2), at(n.zebD + 3.2, -.2)], WHITE, UP, 0);
      });
    }
    // ---------- أركان التقاطعات: رصيف وبردورة مستمرة عند كل ركن ----------
    // قبل كده الرصيف كان بيقف عند حدود الأسفلت وبيسيب حلقة من الأرض المكشوفة عند كل ركن.
    for (const n of M.nodes) {
      const es = (n.edges || []).filter(e => e.kind !== 'bridge');
      if (es.length < 2) continue;
      const dirs = es.map(e => {
        const fromStart = e.a === n;
        return { e: e, ux: fromStart ? e.dx : -e.dx, uz: fromStart ? e.dz : -e.dz };
      }).map(d => { d.ang = Math.atan2(d.uz, d.ux); return d; }).sort((a, b) => a.ang - b.ang);
      for (let i = 0; i < dirs.length; i++) {
        const A = dirs[i], B = dirs[(i + 1) % dirs.length];
        let d = B.ang - A.ang; if (d <= 0) d += CT.TAU;
        if (d < .45 || Math.abs(d - Math.PI) < .5) continue;   // على نفس الخط أو عكسه: مفيش ركن
        const sw = Math.max(1.2, Math.max(A.e.sw, B.e.sw));
        const R = n.maxhw + .55, Ro = R + sw;
        // القوس ما يمتدّش جوه فتحات الشوارع: يبدأ من حرف بردورة كل شارع مش من نص الشارع
        const da = Math.asin(Math.min(.95, (A.e.hw + .10) / R)), db = Math.asin(Math.min(.95, (B.e.hw + .10) / R));
        const a0 = A.ang + da, span = d - da - db;
        if (span < .05) continue;
        const seg = Math.max(3, Math.ceil(span / .2));
        const c = cellOf(n.x, n.z);
        let prevI = null, prevO = null;
        for (let k = 0; k <= seg; k++) {
          const a = a0 + span * k / seg, cx = Math.cos(a), cz = Math.sin(a);
          const pi = [n.x + cx * R, .21, n.z + cz * R], po = [n.x + cx * Ro, .205, n.z + cz * Ro];
          if (prevI) {
            paveQuad(c.s, [prevI, pi, po, prevO], PAVE, UP, 2.4);
            paveQuad(c.k, [prevI, pi, [pi[0], .065, pi[2]], [prevI[0], .065, prevI[2]]], CURB, [-cx, 0, -cz], 4);
          }
          prevI = pi; prevO = po;
        }
      }
    }
    // نسيج الأسفلت: DataTexture مش canvas — النسخة اللي كانت بالكانفس كانت بتوصل فاضية
    // (بكسل أسود وألفا صفر) فالخريطة كانت بتضرب الأسفلت للأسود مهما كانت الإضاءة.
    if (!W.roadNoiseT) {
      const N = 128, px = new Uint8Array(N * N * 4);
      for (let i = 0; i < N * N; i++) { const v = 205 + ((Math.random() * 50) | 0); px[i * 4] = v; px[i * 4 + 1] = v; px[i * 4 + 2] = v; px[i * 4 + 3] = 255; }
      const rt = new T.DataTexture(px, N, N, T.RGBAFormat);
      rt.wrapS = rt.wrapT = T.RepeatWrapping; rt.colorSpace = T.SRGBColorSpace; rt.needsUpdate = true;
      W.roadNoiseT = rt;
    }
    const roadMat = mats.road || (mats.road = new T.MeshStandardMaterial({ vertexColors: true, map: W.roadNoiseT, side: T.DoubleSide, roughness: .88, metalness: .06, envMapIntensity: .45 }));
    const C_ASPH = [.17, .18, .20], C_PAVE = [.74, .71, .65], C_CURB = [.60, .60, .62], C_MARK = [1, 1, 1];
    const mergeCell = (parts) => {
      const P = [], N = [], Uv = [], C = [], I = []; let off = 0;
      parts.forEach(([g, col]) => {
        if (!g || !g.p.length) return;
        const own = g.c && g.c.length === g.p.length;
        for (let i = 0; i < g.p.length; i += 3) {
          P.push(g.p[i], g.p[i + 1], g.p[i + 2]); N.push(g.n[i], g.n[i + 1], g.n[i + 2]);
          C.push(own ? g.c[i] : col[0], own ? g.c[i + 1] : col[1], own ? g.c[i + 2] : col[2]);
        }
        for (let i = 0; i < g.u.length; i++) Uv.push(g.u[i]);
        for (let i = 0; i < g.i.length; i++) I.push(g.i[i] + off);
        off += g.p.length / 3;
      });
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(Uv, 2));
      geo.setAttribute('color', new T.Float32BufferAttribute(C, 3));
      geo.setIndex(fixWinding(P, N, I)); geo.computeBoundingSphere(); return geo;
    };
    const markMat = mats.mark || (mats.mark = new T.MeshLambertMaterial({
      vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12, depthWrite: false
    }));
    cells.forEach(c => {
      const geo = mergeCell([[c.a, C_ASPH], [c.s, C_PAVE], [c.k, C_CURB]]);
      const gmark = mergeCell([[c.m, C_MARK]]);
      const ms = [];
      if (geo.getAttribute('position').count) { const m = new T.Mesh(geo, roadMat); m.receiveShadow = true; m.frustumCulled = false; W.scene.add(m); ms.push(m); }
      if (gmark.getAttribute('position').count) { const m2 = new T.Mesh(gmark, markMat); m2.renderOrder = 3; W.scene.add(m2); ms.push(m2); }
      if (ms.length) W.cellMeshes.push({ cx: c.cx, cz: c.cz, ms });
    });
  }

  // ---------- سور النيل الصغير + سور الكباري ----------
  function buildWalls(mats) {
    const g = GB(), SIDE = [.65, .62, .56], TOP = [.82, .79, .72];
    const seg = (e, s0, s1, lat) => {
      const A = M.edgePos(e, s0, lat), B = M.edgePos(e, s1, lat), th = .22;
      const lo = (p, k) => [p.x + e.rx * th * k, 0, p.z + e.rz * th * k];
      const pt = (p, k, y) => { const q = lo(p, k); q[1] = y; return q; };
      quad(g, [pt(A, 1, 1.05), pt(B, 1, 1.05), pt(B, -1, 1.05), pt(A, -1, 1.05)], TOP, UP);
      quad(g, [pt(A, 1, .18), pt(B, 1, .18), pt(B, 1, 1.05), pt(A, 1, 1.05)], SIDE, [e.rx, 0, e.rz]);
      quad(g, [pt(A, -1, .18), pt(B, -1, .18), pt(B, -1, 1.05), pt(A, -1, 1.05)], SIDE, [-e.rx, 0, -e.rz]);
    };
    for (const e of M.edges) {
      if (e.river) {                                                   // حرف النيل: وش حجر نازل تحت الماية + كوبينج
        const s0 = e.a.bridge ? 16 : 0, s1 = e.len - (e.b.bridge ? 16 : 0);
        if (s1 > s0) {
          const lat = e.river * (e.hw + e.sw - .45);
          seg(e, s0, s1, lat);
          const A = M.edgePos(e, s0, lat), B = M.edgePos(e, s1, lat);
          const FACE = [.44, .42, .38], FOOT = [.30, .29, .27];
          quad(g, [[A.x, -1.6, A.z], [B.x, -1.6, B.z], [B.x, .21, B.z], [A.x, .21, A.z]], FACE, [e.rx * e.river, 0, e.rz * e.river]);
          quad(g, [[A.x, -1.6, A.z], [B.x, -1.6, B.z], [B.x, -.9, B.z], [A.x, -.9, A.z]], FOOT, [e.rx * e.river, 0, e.rz * e.river]);
        }
      } else if (e.kind === 'bridge') { seg(e, 0, e.len, e.hw + e.sw + .15); seg(e, 0, e.len, -(e.hw + e.sw + .15));
      } else if (e.kind === 'bridge') { seg(e, 0, e.len, e.hw + e.sw + .15); seg(e, 0, e.len, -(e.hw + e.sw + .15)); }
    }
    mesh(g, mats.wall, true);
  }

  // ---------- أماكن محجوزة (محطات، معرض، معالم) عشان المباني متقعش عليها ----------
  const occ = new Map();
  const occAdd = (x, z, r) => { const k = Math.floor(x / 40) + ',' + Math.floor(z / 40); (occ.get(k) || occ.set(k, []).get(k)).push([x, z, r]); };
  const occHit = (x, z, r) => {
    const i0 = Math.floor(x / 40), j0 = Math.floor(z / 40);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      const l = occ.get(i + ',' + j); if (l) for (const o of l) if (Math.hypot(o[0] - x, o[1] - z) < (o[2] + r) * .85) return true;
    }
    return false;
  };
  const out = (p, d) => ({ x: p.x + p.e.rx * p.side * d, z: p.z + p.e.rz * p.side * d });
  function reserveSpots() {
    W.stationSpots = [[250, 900], [300, 2100], [380, 3200], [500, 4300], [1000, 1800], [1300, 3300], [1800, 2400], [-700, 2300]].map(c => M.snap(c[0], c[1]));
    W.stationSpots.forEach(p => { const o = out(p, p.e.sw / 2 + 10); occAdd(o.x, o.z, 14); });
    W.shopSpot = M.snap(430, 1700); { const o = out(W.shopSpot, W.shopSpot.e.sw / 2 + 10); occAdd(o.x, o.z, 14); }
    M.landmarks.forEach(l => { const o = out(l, l.e.sw / 2 + 28); l.model = o; occAdd(o.x, o.z, 36); });
  }

  // ---------- المباني: ألوان وارتفاعات حسب المنطقة + محلات بيافطات عربي ----------
  async function buildBuildings() {
    const R = U.rng(555), list = [], shops = [];
    const HF = di => [.9, .8, .6, .8, 1.25, .95, .8, .7, .5, .6, .7, .45, .55, .8, 1.1, 1.1, .8, .6, .8][di] || .8;
    for (const e of M.edges) {
      if (e.kind === 'bridge') continue;
      for (const sg of [1, -1]) {
        if (e.kind === 'corniche' && e.river === sg) continue;
        let s = e.a.deg >= 3 ? e.a.maxhw + 10 : 6;
        const s1 = e.len - (e.b.deg >= 3 ? e.b.maxhw + 10 : 6);
        while (s < s1) {
          const w = 12 + R() * 14, d = 14 + R() * 6; s += w / 2; if (s > s1) break;
          const lat = sg * (e.hw + e.sw + 2.5 + d / 2), p = M.edgePos(e, s, lat);
          const rot = Math.atan2(-e.dz, e.dx), ca = Math.cos(rot), sa = Math.sin(rot);
          let ok = (e.kind !== 'alley' || R() > .4);
          if (ok) for (const q of [[0, 0], [w / 2, d / 2], [-w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]])
            if (!M.isLand(p.x + q[0] * ca + q[1] * sa, p.z - q[0] * sa + q[1] * ca)) { ok = false; break; }
          const rad = .5 * Math.hypot(w, d);
          if (ok && M.clear(p.x, p.z, e) >= rad + 1 && !occHit(p.x, p.z, rad)) {
            occAdd(p.x, p.z, rad);
            const di = M.districtAt(p.x, p.z), pl = D.pal[di % D.pal.length];
            const h = (9 + Math.pow(R(), 1.8) * 84) * HF(di);
            const hue = ((Math.round(pl[0] + R() * 26 - 13) % 360) + 360) % 360;
            const lig = Math.max(42, Math.min(94, Math.round(pl[2] + R() * 26 - 11)));
            const c = 'hsl(' + hue + ',' + Math.max(0, Math.min(100, Math.round(pl[1]))) + '%,' + lig + '%)';
            list.push({ x: p.x, z: p.z, rot, w, d, h, c, y0: 0 });
            if (h > 38 && R() < .5) list.push({ x: p.x, z: p.z, rot, w: w * .65, d: d * .7, h: 8 + R() * 10, c, y0: h });
            if (R() < .85) shops.push({ x: p.x - e.rx * sg * (d / 2 + .1), z: p.z - e.rz * sg * (d / 2 + .1), nx: -e.rx * sg, nz: -e.rz * sg, w });
          }
          s += w / 2 + 1.5 + R() * 5;
        }
      }
    }
    const wc = f => tex(f, 128, 128);
    const wt = wc((g, w, h) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(150,140,125,.35)'; g.fillRect(0, 0, w, h);           // بياض حجري
      for (let i = 0; i < 900; i++) { const v = 200 + Math.random() * 55; g.fillStyle = 'rgba(' + v + ',' + (v - 8) + ',' + (v - 24) + ',.25)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
      for (let y = 0; y < 8; y++) {
        g.fillStyle = 'rgba(120,110,96,.55)'; g.fillRect(0, y * 16, w, 2);      // بلاطة الدور
        for (let x = 0; x < 4; x++) {
          const wx = x * 32 + 5, wy = y * 16 + 4, ww = 20, wh = 9;
          g.fillStyle = 'rgba(150,140,124,.9)'; g.fillRect(wx - 2, wy - 2, ww + 4, wh + 3);  // حلق
          g.fillStyle = ['#2f3a46', '#39434f', '#26303a', '#4a5560'][(x + y) % 4];
          g.fillRect(wx, wy, ww, wh);
          g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(wx, wy, ww, 2);     // انعكاس
          if ((x * 7 + y * 3) % 5 === 0) { g.fillStyle = 'rgba(255,205,130,.75)'; g.fillRect(wx + 1, wy + 1, ww - 2, wh - 2); }
          g.fillStyle = 'rgba(90,84,72,.9)'; g.fillRect(wx - 3, wy + wh, ww + 6, 2);   // حافة الشباك
          if ((x + y) % 3 === 0) { g.fillStyle = 'rgba(214,206,190,.95)'; g.fillRect(wx + ww + 1, wy + wh, 3, 5); } // تكييف صغير
        }
      }
    });
    const et = wc((g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc46b'; for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) if (Math.random() < .45) g.fillRect(x * 32 + 6, y * 16 + 3, 20, 10); });
    wt.wrapS = wt.wrapT = T.RepeatWrapping; et.wrapS = et.wrapT = T.RepeatWrapping;
    W.bmat = new T.MeshLambertMaterial({ map: wt, emissive: '#ffffff', emissiveMap: et, emissiveIntensity: .8 });
    // LOD: نفس المباني بمادة لون واحد من غير تكستشر شبابيك لما تبقى أبعد من ٢٥٠ متر
    W.bmatFar = new T.MeshLambertMaterial({});
    // ٦ مجموعات بحسب المقاس، وتكرار خامة الشبابيك بيتظبط لكل مجموعة
    // عشان الشبابيك تبان بمقاس حقيقي (٣.٤ م للباية و٣.٣ م للدور) حتى من قريب
    const BW = [12, 18, 30], BH = [16, 42], buckets = [];
    for (let i = 0; i < 6; i++) buckets.push([]);
    list.forEach(b => {
      const wi = b.w < 14 ? 0 : b.w < 22 ? 1 : 2, hi = b.h < 26 ? 0 : 1;
      buckets[wi * 2 + hi].push(b);
    });
    buckets.forEach((arr, bi) => {
      if (!arr.length) return;
      const wi = Math.floor(bi / 2), hi = bi % 2;
      const m2 = wt.clone(); m2.wrapS = m2.wrapT = T.RepeatWrapping; m2.needsUpdate = true;
      m2.repeat.set((BW[wi] / 3.4) / 4, (BH[hi] / 3.3) / 8);
      const e2 = et.clone(); e2.wrapS = e2.wrapT = T.RepeatWrapping; e2.repeat.copy(m2.repeat); e2.needsUpdate = true;
      const mat = new T.MeshLambertMaterial({ color: '#ffffff' });
      const m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, arr.length);
      arr.forEach((b, i) => {
        du.position.set(b.x, b.y0 + b.h / 2, b.z); du.rotation.set(0, b.rot, 0); du.scale.set(b.w, b.h, b.d); du.updateMatrix();
        m.setMatrixAt(i, du.matrix); m.setColorAt(i, new T.Color(b.c));
      });
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; W.scene.add(m);
    });

    await paint();

    // ---------- واجهات: شبابيك على كل وش بمقاس حقيقي (٣.٤م باية × ٣.٣م دور) ----------
    const FG = GB();
    const face = (ax, az, bx, bz, y0, y1, col) => {
      const len = Math.hypot(bx - ax, bz - az); if (len < 2) return;
      const nx = (bz - az) / len, nz = -(bx - ax) / len;
      const uMax = Math.max(1, Math.round(len / 3.4)) / 4, vMax = Math.max(1, Math.round((y1 - y0) / 3.3)) / 8;
      const o = FG.p.length / 3, C = col;
      [[ax, y0, az, 0, 0], [bx, y0, bz, uMax, 0], [bx, y1, bz, uMax, vMax], [ax, y1, az, 0, vMax]].forEach(q => {
        FG.p.push(q[0] + nx * .03, q[1], q[2] + nz * .03); FG.n.push(nx, 0, nz); FG.u.push(q[3], q[4]); FG.c.push(C[0], C[1], C[2]);
      });
      FG.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    list.forEach(b => {
      const ca = Math.cos(b.rot), sa = Math.sin(b.rot), hw2 = b.w / 2, hd = b.d / 2;
      const P = (lx, lz) => [b.x + lx * ca + lz * sa, b.z - lx * sa + lz * ca];
      const c = new T.Color(b.c).multiplyScalar(1.16);
      const A = P(-hw2, -hd), B2 = P(hw2, -hd), C2 = P(hw2, hd), D2 = P(-hw2, hd);
      face(A[0], A[1], B2[0], B2[1], b.y0, b.y0 + b.h, [c.r, c.g, c.b]);
      face(B2[0], B2[1], C2[0], C2[1], b.y0, b.y0 + b.h, [c.r, c.g, c.b]);
      face(C2[0], C2[1], D2[0], D2[1], b.y0, b.y0 + b.h, [c.r, c.g, c.b]);
      face(D2[0], D2[1], A[0], A[1], b.y0, b.y0 + b.h, [c.r, c.g, c.b]);
    });
    const fmat = new T.MeshLambertMaterial({ map: wt, vertexColors: true, side: T.DoubleSide });
    const fm = new T.Mesh(geoOf(FG), fmat); fm.castShadow = fm.receiveShadow = true; fm.frustumCulled = false;
    W.scene.add(fm);
    // ---------- المحلات: كل واجهة بتتقسم لوحدات، كل وحدة ليها يافطة مضيئة وزجاج دافي ----------
    const units = [];
    shops.forEach(q => {
      const n = Math.max(1, Math.min(4, Math.round(q.w / 6.5)));
      const uw = q.w / n, tx = -q.nz, tz = q.nx;
      for (let i = 0; i < n; i++) {
        const off = -q.w / 2 + uw * (i + .5);
        units.push({ x: q.x + tx * off, z: q.z + tz * off, nx: q.nx, nz: q.nz, w: uw * .94 });
      }
    });
    // أطلس اليفط (عربي): أطلس واحد ٥١٢ + جسم مدمج = أمر رسم واحد
    const AT = document.createElement('canvas'); AT.width = 512; AT.height = 512;
    const ag = AT.getContext('2d');
    const ACOLS = 4, AROWS = 4, CW = 512 / ACOLS, CH = 512 / AROWS;
    D.signs.forEach((name, i) => {
      const cx = (i % ACOLS) * CW, cy = Math.floor(i / ACOLS) * CH;
      const PALS = ['#c0392b', '#1f6f4a', '#2a4f8f', '#7d3f66', '#b8860b', '#0f6b6b', '#8c2f2f', '#2f5f8c', '#4a3f8c', '#a8562a'];
      ag.fillStyle = PALS[i % PALS.length]; ag.fillRect(cx + 2, cy + 2, CW - 4, CH - 4);
      ag.fillStyle = 'rgba(255,255,255,.12)'; ag.fillRect(cx + 2, cy + 2, CW - 4, CH * .28);
      ag.fillStyle = i % 3 === 0 ? '#fffdf4' : '#ffe9a8';
      ag.font = (i % 4 === 1 ? 'bold ' : i % 4 === 2 ? 'italic bold ' : '') + (26 + (i * 7) % 16) + 'px ' + (i % 3 ? 'sans-serif' : 'serif');
      ag.textAlign = 'center'; ag.textBaseline = 'middle'; ag.direction = 'rtl';
      ag.fillText(name, cx + CW / 2, cy + CH / 2 + 3);
      ag.strokeStyle = 'rgba(255,255,255,.65)'; ag.lineWidth = 3; ag.strokeRect(cx + 5, cy + 5, CW - 10, CH - 10);
    });
    const atlas = new T.CanvasTexture(AT);
    if (W.renderer) atlas.anisotropy = Math.min(CFG.perf.anisoMax, W.renderer.capabilities.getMaxAnisotropy());
    const SP = [], SN = [], SU = [], SI = []; let so = 0;
    units.forEach(u => {
      const wi = Math.floor(Math.random() * D.signs.length);
      const yaw = Math.atan2(u.nx, u.nz), hw = u.w * (.34 + Math.random() * .12), hh = .34 + Math.random() * .24;
      const sy = 3.48 + Math.random() * .34;
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const u0 = (wi % ACOLS) / ACOLS, v0 = 1 - (Math.floor(wi / ACOLS) + 1) / AROWS, du2 = 1 / ACOLS, dv2 = 1 / AROWS;
      const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
      const uvs = [[u0, v0], [u0 + du2, v0], [u0 + du2, v0 + dv2], [u0, v0 + dv2]];
      pts.forEach((pt, k) => {
        SP.push(u.x + rx * pt[0] + u.nx * .36, sy + pt[1], u.z + rz * pt[0] + u.nz * .36);
        SN.push(u.nx, 0, u.nz); SU.push(uvs[k][0], uvs[k][1]);
      });
      SI.push(so, so + 1, so + 2, so, so + 2, so + 3); so += 4;
    });
    if (so) {
      const sg = new T.BufferGeometry();
      sg.setAttribute('position', new T.Float32BufferAttribute(SP, 3));
      sg.setAttribute('normal', new T.Float32BufferAttribute(SN, 3));
      sg.setAttribute('uv', new T.Float32BufferAttribute(SU, 2));
      sg.setIndex(SI); sg.computeBoundingSphere();
      const sm = new T.Mesh(sg, new T.MeshBasicMaterial({ map: atlas, side: T.DoubleSide }));
      sm.frustumCulled = false; W.scene.add(sm);
    }
    W.shopSignCount = units.length; W.shopUnits = units;
    // زجاج المحل: إطار غامق + زجاج دافي + رفوف جوه
    const shopT = tex((g, w, h) => {
      g.fillStyle = '#20222a'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,206,140,.30)'; g.fillRect(w * .04, h * .10, w * .92, h * .74);
      g.fillStyle = 'rgba(255,236,190,.55)'; g.fillRect(w * .06, h * .12, w * .40, h * .70);
      for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(40,30,20,.45)'; g.fillRect(w * .08, h * (.26 + i * .13), w * .84, 2); }
      g.fillStyle = 'rgba(18,18,22,.9)'; g.fillRect(0, 0, 4, h); g.fillRect(w - 4, 0, 4, h); g.fillRect(0, 0, w, 3);
      g.fillStyle = 'rgba(18,18,22,.85)'; g.fillRect(w * .48, h * .10, 3, h * .74);
    }, 128, 128);
    const shopM = new T.MeshLambertMaterial({ map: shopT, emissive: '#ffcf94', emissiveIntensity: .45 });
    const glass = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), shopM, units.length);
    const fascia = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({}), units.length);
    const awn = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({}), units.length);
    const shuts = units.filter((u, i) => i % 3 === 1);
    const shut = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({}), Math.max(1, shuts.length));
    const AWC = ['#b3402f', '#2f6f8f', '#c9a227', '#3f7a4a', '#7d3f66', '#a8562a', '#8c2f2f', '#2f5f8c'];
    const FASC = ['#1c1f26', '#2b2118', '#232a20', '#2a1a1e', '#1a2430', '#3a1f16', '#123033', '#2e1330'];
    units.forEach((u, i) => {
      const yaw = Math.atan2(u.nx, u.nz);
      // كسوة اليافطة
      const fh = .85 + ((i * 37) % 9) / 9 * .85;
      du.position.set(u.x + u.nx * .20, 3.62, u.z + u.nz * .20); du.rotation.set(0, yaw, 0);
      du.scale.set(u.w * (.92 + ((i * 13) % 5) / 5 * .08), fh, .22); du.updateMatrix(); fascia.setMatrixAt(i, du.matrix);
      fascia.setColorAt(i, new T.Color(FASC[i % FASC.length]));
      // الزجاج
      du.position.set(u.x + u.nx * .12, 1.62, u.z + u.nz * .12); du.rotation.set(0, yaw, 0);
      du.scale.set(u.w * .90, 2.55, .10); du.updateMatrix(); glass.setMatrixAt(i, du.matrix);
      // مظلة ملونة
      const hasA = i % 3 !== 0;
      du.position.set(u.x + u.nx * (hasA ? .92 : .1), 2.92, u.z + u.nz * (hasA ? .92 : .1)); du.rotation.set(-.14, yaw, 0);
      du.scale.set(u.w * .92, hasA ? .12 : .001, hasA ? 1.55 : .001); du.updateMatrix(); awn.setMatrixAt(i, du.matrix);
      awn.setColorAt(i, new T.Color(AWC[(i * 3 + 1) % AWC.length]));
    });
    shuts.forEach((u, i) => {
      const yaw = Math.atan2(u.nx, u.nz);
      du.position.set(u.x + u.nx * .13, 1.60, u.z + u.nz * .13); du.rotation.set(0, yaw, 0);
      du.scale.set(u.w * .88, 1.2 + (i % 3) * .7, .06); du.updateMatrix(); shut.setMatrixAt(i, du.matrix);
      shut.setColorAt(i, new T.Color(i % 2 ? '#6d7176' : '#4f5358'));
    });
    glass.count = fascia.count = awn.count = units.length; shut.count = shuts.length;
    glass.castShadow = fascia.castShadow = awn.castShadow = shut.castShadow = true;
    if (units.length) { W.scene.add(glass, fascia, awn); W.det.push(glass, fascia, awn); }
    if (shuts.length) { W.scene.add(shut); W.det.push(shut); }

    // ---------- عمق للواجهات: بلاطة دور بارزة، شرفات، دش ----------
    const shopAt = new Map(); shops.forEach(q => shopAt.set(Math.round(q.x) + ',' + Math.round(q.z), q));
    const slab = [], balc = [], dish = [];
    list.forEach((b, i) => {
      if (b.y0 !== 0) return;
      const q = shopAt.get(Math.round(b.x) + ',' + Math.round(b.z));
      const floors = Math.max(1, Math.min(14, Math.floor(b.h / 3.3)));
      for (let f = 1; f < floors; f++) slab.push({ b, y: f * 3.3 });
      if (q && b.w > 13) for (let f = 2; f < floors; f += 2) balc.push({ b, q, y: f * 3.3 });
      if (i % 3 === 0) dish.push({ b });
    });
    if (slab.length) {
      const sm = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({}), slab.length);
      slab.forEach((s2, i) => {
        du.position.set(s2.b.x, s2.y, s2.b.z); du.rotation.set(0, s2.b.rot, 0); du.scale.set(s2.b.w * 1.03, .16, s2.b.d * 1.03); du.updateMatrix();
        sm.setMatrixAt(i, du.matrix); sm.setColorAt(i, new T.Color('#cfc6b4'));
      });
      sm.castShadow = sm.receiveShadow = true; W.scene.add(sm); W.det.push(sm);
    }
    if (balc.length) {
      const bm = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({}), balc.length);
      const rm = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({}), balc.length);
      balc.forEach((s2, i) => {
        const yaw = Math.atan2(s2.q.nx, s2.q.nz);
        du.position.set(s2.q.x + s2.q.nx * .85, s2.y, s2.q.z + s2.q.nz * .85); du.rotation.set(0, yaw, 0); du.scale.set(s2.b.w * .5, .14, 1.5); du.updateMatrix();
        bm.setMatrixAt(i, du.matrix); bm.setColorAt(i, new T.Color('#d8cfbd'));
        du.position.set(s2.q.x + s2.q.nx * 1.5, s2.y + .42, s2.q.z + s2.q.nz * 1.5); du.rotation.set(0, yaw, 0); du.scale.set(s2.b.w * .5, .55, .1); du.updateMatrix();
        rm.setMatrixAt(i, du.matrix); rm.setColorAt(i, new T.Color('#8a8578'));
      });
      bm.castShadow = rm.castShadow = true; W.scene.add(bm, rm); W.det.push(bm, rm);
    }
    if (dish.length) {
      const dm = new T.InstancedMesh(new T.CylinderGeometry(.55, .55, .1, 10), new T.MeshLambertMaterial({ color: '#e3e0d6' }), dish.length);
      dish.forEach((s2, i) => {
        du.position.set(s2.b.x + (R() - .5) * s2.b.w * .5, s2.b.h + 1.1, s2.b.z + (R() - .5) * s2.b.d * .5);
        du.rotation.set(1.1, R() * 6, 0); du.scale.set(1, 1, 1); du.updateMatrix(); dm.setMatrixAt(i, du.matrix);
      });
      dm.castShadow = true; W.scene.add(dm); W.det.push(dm);
    }

    const roofs = list.filter(b => b.y0 === 0 && b.h > 9);
    const tanks = roofs.filter((b, i) => i % 3 === 0), acs = roofs.filter((b, i) => i % 3 !== 0 && i % 4 === 0);
    if (tanks.length) {
      const tm = new T.InstancedMesh(new T.CylinderGeometry(.85, .85, 1.7, 8), new T.MeshLambertMaterial({ color: '#d9d3c5' }), tanks.length);
      tanks.forEach((b, i) => { du.position.set(b.x + (R() - .5) * b.w * .5, b.h + .85, b.z + (R() - .5) * b.d * .5); du.rotation.set(0, R() * 6, 0); du.scale.set(1, 1, 1); du.updateMatrix(); tm.setMatrixAt(i, du.matrix); });
      tm.castShadow = true; W.scene.add(tm); W.det.push(tm);
    }
    if (acs.length) {
      const am = new T.InstancedMesh(new T.BoxGeometry(1.5, .8, 1), new T.MeshLambertMaterial({}), acs.length);
      acs.forEach((b, i) => { du.position.set(b.x + (R() - .5) * b.w * .6, b.h + .45, b.z + (R() - .5) * b.d * .6); du.rotation.set(0, R() * 6, 0); du.scale.set(1, 1, 1); du.updateMatrix(); am.setMatrixAt(i, du.matrix); am.setColorAt(i, new T.Color(['#c9c4b8', '#a8a49a', '#8d9199'][i % 3])); });
      am.castShadow = true; W.scene.add(am); W.det.push(am);
    }
    W.buildingCount = list.length;
  }

  // ---------- أعمدة إنارة ونخل وإشارات المرور ----------
  function instMesh(geo, mat, n, fn, noShadow) {
    const m = new T.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) { du.position.set(0, 0, 0); du.rotation.set(0, 0, 0); du.scale.set(1, 1, 1); fn(i); du.updateMatrix(); m.setMatrixAt(i, du.matrix); }
    m.frustumCulled = false; m.castShadow = !noShadow; W.scene.add(m); return m;
  }
  /** شط بعيد مهيّأ + رغاوي عند الحافة */
  function buildShore() {
    const g = GB(), WH2 = [1, 1, 1], N = 16;
    for (let i = 0; i < N; i++) {
      const z = -400 + i * (6200 / N), z2 = z + 6200 / N;
      const xw = M.xw(z), xw2 = M.xw(z2), xc = M.xc(z), xc2 = M.xc(z2);
      quad(g, [[xw - 17.5, -.3, z], [xw - 17.5, 9, z], [xw2 - 17.5, 9, z2], [xw2 - 17.5, -.3, z2]], WH2, [1, 0, 0], 0);
      quad(g, [[xc - 17.5, -.3, z], [xc - 17.5, .9, z], [xc2 - 17.5, .9, z2], [xc2 - 17.5, -.3, z2]], WH2, [-1, 0, 0], 0);
    }
    const m = new T.Mesh(geoOf(g), new T.MeshBasicMaterial({ color: '#c9c2b4', transparent: true, opacity: .55, side: T.DoubleSide, depthWrite: false }));
    m.renderOrder = 1; W.scene.add(m);
  }

  /** سور معدني على حرف الكورنيش + شريط رغاوي عند حافة المية */
  function buildRailing() {
    const posts = [], rails = [];
    for (const e of M.edges) {
      if (e.kind !== 'corniche' || !e.river) continue;
      const lat = e.river * (e.hw + e.sw - .35);
      for (let s = 2; s < e.len - 2; s += 4) posts.push(M.edgePos(e, s, lat));
      for (let s = 2; s < e.len - 6; s += 4) rails.push({ p: M.edgePos(e, s + 2, lat), h: Math.atan2(e.dx, -e.dz) });
    }
    if (posts.length) {
      instMesh(new T.CylinderGeometry(.05, .05, 1.05, 5), new T.MeshLambertMaterial({ color: '#8e9aa2' }), posts.length, i => du.position.set(posts[i].x, .18 + .52, posts[i].z));
      instMesh(new T.BoxGeometry(.06, .07, 4), new T.MeshLambertMaterial({ color: '#a7b2ba' }), rails.length, i => { du.position.set(rails[i].p.x, .18 + 1.02, rails[i].p.z); du.rotation.set(0, rails[i].h, 0); });
      instMesh(new T.BoxGeometry(.05, .05, 4), new T.MeshLambertMaterial({ color: '#8e9aa2' }), rails.length, i => { du.position.set(rails[i].p.x, .18 + .62, rails[i].p.z); du.rotation.set(0, rails[i].h, 0); });
    }
  }

  function buildProps() {
    const palms = [], lamps = [], trees = [], signs = [];
    const K = Math.max(.45, Math.min(1.6, W.propK || 1));          // كثافة أثاث الرصيف حسب الجودة
    const gap = m => Math.max(9, m / K);
    for (const e of M.edges) {
      const L = e.len;
      if (e.kind === 'corniche') {
        if (e.river) for (let s = 6; s < L - 4; s += gap(34)) palms.push(M.edgePos(e, s, e.river * (e.hw + e.sw - .9)));
        [1, -1].forEach(sg => {
          for (let s = 8; s < L - 4; s += gap(30)) lamps.push(M.edgePos(e, s, sg * (e.hw + .7)));
          if (e.river !== sg) for (let s = 22; s < L - 6; s += gap(26)) trees.push(M.edgePos(e, s, sg * (e.hw + 1.5)));
          for (let s = 44; s < L - 8; s += gap(58)) signs.push(M.edgePos(e, s, sg * (e.hw + 1.9)));
        });
      } else if (e.kind === 'avenue') {
        [1, -1].forEach(sg => {
          for (let s = 10; s < L - 8; s += gap(32)) lamps.push(M.edgePos(e, s, sg * (e.hw + .7)));
          for (let s = 26; s < L - 10; s += gap(28)) trees.push(M.edgePos(e, s, sg * (e.hw + 1.5)));
          for (let s = 52; s < L - 10; s += gap(66)) signs.push(M.edgePos(e, s, sg * (e.hw + 1.9)));
        });
      } else if (e.kind === 'street') {
        for (let s = 14; s < L - 8; s += gap(38)) lamps.push(M.edgePos(e, s, ((Math.floor(s / 38) % 2) ? 1 : -1) * (e.hw + .7)));
        for (let s = 30; s < L - 10; s += gap(44)) trees.push(M.edgePos(e, s, ((Math.floor(s / 44) % 2) ? 1 : -1) * (e.hw + 1.5)));
      }
    }
    instMesh(new T.CylinderGeometry(.25, .35, 7, 5), new T.MeshLambertMaterial({ color: '#6b4a2b' }), palms.length, i => du.position.set(palms[i].x, 3.5, palms[i].z));
    // نخل: جذع مخروطي بحلقات + ٩ سعفات منحنية
    const barkT = tex((g, w, h) => { g.fillStyle = '#7a5636'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { g.fillStyle = 'rgba(60,40,24,' + (.25 + Math.random() * .3) + ')'; g.fillRect(0, y, w, 3); } for (let i = 0; i < 400; i++) { const v = 90 + Math.random() * 60; g.fillStyle = 'rgba(' + v + ',' + (v - 30) + ',' + (v - 55) + ',.35)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }, 64, 128, 1);
    instMesh(new T.CylinderGeometry(.22, .42, 7.4, 7), new T.MeshLambertMaterial({ map: barkT }), palms.length, i => du.position.set(palms[i].x, 3.7, palms[i].z));
    const frond = (() => {
      const segs = 6, len = 3.9, pos = [], uv = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs, x = t * len, y = -Math.pow(t, 1.9) * 2.0, w = (1 - t) * .52 + .05;
        pos.push(x, y, -w, x, y, w); uv.push(t, 0, t, 1);
      }
      for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals(); return g;
    })();
    const FR = 9;
    instMesh(frond, new T.MeshLambertMaterial({ color: '#2e7d34', side: T.DoubleSide }), palms.length * FR, i => {
      const k = Math.floor(i / FR), f = i % FR, p = palms[k];
      du.position.set(p.x, 7.35, p.z); du.rotation.set(-.22 - (f % 3) * .12, f * (CT.TAU / FR) + k * .7, 0); du.scale.set(1, 1, 1);
    });
    instMesh(new T.CylinderGeometry(.12, .15, 7, 4), new T.MeshLambertMaterial({ color: '#444' }), lamps.length, i => du.position.set(lamps[i].x, 3.5, lamps[i].z));
    instMesh(new T.SphereGeometry(.45, 4, 3), new T.MeshBasicMaterial({ color: '#ffeaa8' }), lamps.length, i => du.position.set(lamps[i].x, 7.2, lamps[i].z), true);
    // إشارات المرور: عمود + علبة + 3 لمبات (ألوانها بتتغير)
    const arms = []; M.signals.forEach(s => s.arms.forEach(a => arms.push(a)));
    const pos = a => { const n = a.node, rx = a.uz, rz = -a.ux; return { x: n.x + a.ux * (n.stopD - 1) + rx * (a.e.hw + 1.1), z: n.z + a.uz * (n.stopD - 1) + rz * (a.e.hw + 1.1) }; };
    instMesh(new T.CylinderGeometry(.12, .12, 5.8, 4), new T.MeshLambertMaterial({ color: '#2a2d31' }), arms.length, i => { const p = pos(arms[i]); du.position.set(p.x, 2.9, p.z); });
    instMesh(new T.BoxGeometry(.5, 1.5, .5), new T.MeshLambertMaterial({ color: '#15181c' }), arms.length, i => { const p = pos(arms[i]); du.position.set(p.x, 5.2, p.z); }, true);
    W.lamps = [5.65, 5.2, 4.75].map(y => {
      const m = instMesh(new T.SphereGeometry(.14, 3, 2), new T.MeshBasicMaterial({ color: '#ffffff' }), arms.length, i => { const p = pos(arms[i]); du.position.set(p.x + arms[i].ux * .28, y, p.z + arms[i].uz * .28); }, true);
      m.setColorAt(0, new T.Color('#222')); return m;
    });
    // بولاردات وبنشات وصناديق زبالة على أرصفة الكورنيش
    const bol = [], ben = [], bin = [];
    for (const e of M.edges) {
      if (e.kind !== 'corniche') continue;
      [1, -1].forEach(sg => { if (e.river === sg) return; for (let s = 6; s < e.len - 6; s += 9) bol.push(M.edgePos(e, s, sg * (e.hw + .55))); });
      for (let s = 20; s < e.len - 20; s += 46) ben.push(M.edgePos(e, s, (e.river || 1) * (e.hw + 2.4)));
      for (let s = 34; s < e.len - 20; s += 61) bin.push(M.edgePos(e, s, (e.river || 1) * (e.hw + 1.4)));
    }
    if (bol.length) instMesh(new T.CylinderGeometry(.09, .11, .95, 6), new T.MeshLambertMaterial({ color: '#e3e0d6' }), bol.length, i => du.position.set(bol[i].x, .18 + .47, bol[i].z));
    if (ben.length) instMesh(new T.BoxGeometry(2.0, .42, .55), new T.MeshLambertMaterial({ color: '#6d5236' }), ben.length, i => { du.position.set(ben[i].x, .18 + .42, ben[i].z); du.rotation.set(0, Math.atan2(ben[i].x, ben[i].z), 0); });
    if (bin.length) instMesh(new T.CylinderGeometry(.34, .30, 1.0, 8), new T.MeshLambertMaterial({ color: '#3f6b4a' }), bin.length, i => du.position.set(bin[i].x, .18 + .5, bin[i].z));
    // شجر الشارع: جذع + تاج — بيملى الرصيف اللي كان فاضي
    if (trees.length) {
      instMesh(new T.CylinderGeometry(.15, .22, 2.6, 5), new T.MeshLambertMaterial({ color: '#5a4128' }), trees.length, i => du.position.set(trees[i].x, .18 + 1.3, trees[i].z));
      instMesh(new T.IcosahedronGeometry(1.5, 0), new T.MeshLambertMaterial({ color: '#2f6b33', flatShading: true }), trees.length, i => { du.position.set(trees[i].x, .18 + 3.4, trees[i].z); du.rotation.set(0, i * 1.7, 0); du.scale.set(1, 1.15, 1); });
    }
    // يفط إرشادية صغيرة على الرصيف
    if (signs.length) {
      instMesh(new T.CylinderGeometry(.06, .06, 2.4, 4), new T.MeshLambertMaterial({ color: '#8e949c' }), signs.length, i => du.position.set(signs[i].x, .18 + 1.2, signs[i].z));
      instMesh(new T.BoxGeometry(1.15, .7, .07), new T.MeshLambertMaterial({ color: '#1d6fb8' }), signs.length, i => { du.position.set(signs[i].x, .18 + 2.5, signs[i].z); du.rotation.set(0, i * .9, 0); });
    }
    W.arms = arms; W.sigT = 0;
    W.col = { r: [new T.Color('#ff3b30'), new T.Color('#3a0d0a')], y: [new T.Color('#ffcc00'), new T.Color('#3a3000')], g: [new T.Color('#2cff6a'), new T.Color('#06310f')] };
  }
  W.updateSignals = function (t) {
    if (t - W.sigT < .25) return; W.sigT = t;
    M.signals.forEach(s => s.arms.forEach(a => {
      const st = M.lightState(s, a, t); a.state = st;
      W.lamps[0].setColorAt(a.idx, W.col.r[st === 'r' ? 0 : 1]);
      W.lamps[1].setColorAt(a.idx, W.col.y[st === 'y' ? 0 : 1]);
      W.lamps[2].setColorAt(a.idx, W.col.g[st === 'g' ? 0 : 1]);
    }));
    W.lamps.forEach(m => { if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  };

  // ---------- يفط أسماء المناطق على جنب الطريق ----------
  /** انعكاس نيون على الأسفلت بالليل: 12 بقعة ضوء (LOW مفيش) */
  function buildNeon() {
    W.neon = [];
    const pts = (W.signPts || []).slice(0, 12), geoC = new T.CircleGeometry(4.6, 14);
    pts.forEach((p, i) => {
      const m = new T.Mesh(geoC, new T.MeshBasicMaterial({ color: i % 3 === 0 ? '#ff4d6d' : i % 3 === 1 ? '#4cc9ff' : '#ffc800', transparent: true, opacity: .18, blending: T.AdditiveBlending, depthWrite: false, fog: true }));
      m.rotation.x = -Math.PI / 2; m.position.set(p.x, .08, p.z); m.visible = false; m.renderOrder = 1; W.scene.add(m); W.neon.push(m);
    });
  }

  function buildSigns() {
    const posts = [], signs = [], names = [], idxOf = new Map(); W.signPts = [];
    for (const e of M.edges) {
      if (e.kind === 'street' || e.kind === 'alley') continue;
      const da = M.districtAt(e.x1, e.z1), db = M.districtAt(e.x2, e.z2); if (da === db) continue;
      [[1, db, 1], [-1, da, -1]].forEach(([sg, di, dir]) => {
        const p = M.edgePos(e, e.len / 2, sg * (e.hw + e.sw - .8));
        const nm = M.districts[di].n;
        if (!idxOf.has(nm)) { idxOf.set(nm, names.length); names.push(nm); }
        signs.push({ x: p.x, z: p.z, yaw: Math.atan2(-e.dx * dir, -e.dz * dir), i: idxOf.get(nm) });
        W.signPts.push({ x: p.x, z: p.z });
        [-3.6, 3.6].forEach(o => posts.push({ x: p.x + e.dx * o, z: p.z + e.dz * o }));
      });
    }
    const COLS = 4, ROWS = 8, CW = 256, CH = 96, CELLS = COLS * ROWS;
    const c = document.createElement('canvas'); c.width = COLS * CW; c.height = ROWS * CH;
    const g = c.getContext('2d');
    g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < CELLS; i++) {
      const nm = names[i % Math.max(1, names.length)] || '';
      const cx = (i % COLS) * CW, cy = Math.floor(i / COLS) * CH;
      g.fillStyle = '#17653f'; g.fillRect(cx, cy, CW, CH);
      g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(cx + 5, cy + 5, CW - 10, CH - 10);
      g.fillStyle = '#fff';
      // خط عربي حقيقي + تشكيل الحروف من المتصفح (rtl)، والقص لو الاسم طويل
      let fs = 34, txt = nm;
      g.font = 'bold ' + fs + 'px "Noto Naskh Arabic","Segoe UI","Tahoma",system-ui,sans-serif';
      while (fs > 16 && g.measureText(txt).width > CW - 24) { fs -= 2; g.font = 'bold ' + fs + 'px "Noto Naskh Arabic","Segoe UI","Tahoma",system-ui,sans-serif'; }
      g.fillText(txt, cx + CW / 2, cy + CH / 2 + 2);
    }
    const at = new T.CanvasTexture(c);
    if (W.renderer) at.anisotropy = Math.min(CFG.perf.anisoMax, W.renderer.capabilities.getMaxAnisotropy());
    // وشّين منفصلين: كل لوحة ليها هندستها و UV بتاعها، مفيش عكس على أي ناحية
    const mkFace = (sign) => {
      const P = [], N = [], U = [], I = []; let o = 0;
      signs.forEach(sg => {
        const hw = 4.5, hh = 1.15, cy2 = Math.cos(sg.yaw), sy2 = Math.sin(sg.yaw), sy = 6.4;
        const cell = sg.i % CELLS, u0 = (cell % COLS) / COLS, v0 = 1 - (Math.floor(cell / COLS) + 1) / ROWS;
        const u1 = u0 + 1 / COLS, v1 = v0 + 1 / ROWS;
        // اتجاه عرض اللوحة في العالم؛ sign = +1 للوش الأمامي، -1 للخلفي (بيقلب اتجاه U معاه)
        const ax = cy2 * sign, az = -sy2 * sign;
        const nx = sy2 * sign, nz = cy2 * sign;
        const pt = (x, y, u, v) => {
          P.push(sg.x + ax * x + nx * .03, sy + y, sg.z + az * x + nz * .03);
          N.push(nx, 0, nz); U.push(u, v);
        };
        pt(-hw, -hh, u0, v0); pt(hw, -hh, u1, v0); pt(hw, hh, u1, v1); pt(-hw, hh, u0, v1);
        I.push(o, o + 1, o + 2, o, o + 2, o + 3); o += 4;
      });
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
      geo.setIndex(I); geo.computeBoundingSphere();
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: at, side: T.FrontSide }));
      W.scene.add(m); return m;
    };
    if (signs.length) { W.signFront = mkFace(1); W.signBack = mkFace(-1); }
    W.signList = signs;
    if (posts.length) instMesh(new T.CylinderGeometry(.11, .11, 6.4, 4), new T.MeshLambertMaterial({ color: '#555' }), posts.length, i => du.position.set(posts[i].x, 3.2, posts[i].z));
    W.signCount = posts.length / 2;
    W.districtNames = names.length;
  }

  // ---------- معالم وبنزينات ومعرض ولجان وطلعات ----------
  function buildDecor() {
    const sc = W.scene, mk = (geo, col, x, y, z) => { const m = new T.Mesh(geo, matLam(col)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; sc.add(m); return m; };
    const lab = (t, x, y, z, s) => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
      g.font = 'bold 70px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10; g.strokeStyle = '#000'; g.strokeText(t, 256, 64); g.fillStyle = '#fff'; g.fillText(t, 256, 64);
      const sp = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), fog: false })); sp.scale.set(40 * s, 10 * s, 1); sp.position.set(x, y, z); sc.add(sp);
    };
    W.stations = W.stationSpots.map(p => {
      const o = out(p, p.e.sw / 2 + 10);
      mk(new T.BoxGeometry(6, 8, 6), '#d33', o.x, 4, o.z); mk(new T.BoxGeometry(16, .6, 12), '#fff', o.x, 8.5, o.z); lab('بنزينة', o.x, 18, o.z, .5);
      return { x: p.x, z: p.z };
    });
    const so = out(W.shopSpot, W.shopSpot.e.sw / 2 + 10); mk(new T.BoxGeometry(16, 10, 14), '#1976d2', so.x, 5, so.z); lab('الجراج', so.x, 18, so.z, .5);
    W.shop = { x: W.shopSpot.x, z: W.shopSpot.z };
    // معالم
    const LM = {};
    M.landmarks.forEach(l => LM[l.n] = l.model);
    const at = (n, f) => { if (LM[n]) f(LM[n].x, LM[n].z); };
    // برج القاهرة: ١٨٧م — قاعدة، ساقين، تاج متفتح (لوتس)، دكة مشاهدة، هوائي
    at('برج القاهرة', (x, z) => {
      const tw = (r1, r2, h, y, c, seg) => mk(new T.CylinderGeometry(r1, r2, h, seg || 16), c, x, y, z);
      tw(16, 18, 8, 4, '#b9ad97');            // قاعدة
      tw(9, 12, 90, 53, '#cdc3b0');           // الساق السفلى
      tw(7, 9, 40, 118, '#d3cab8');           // الساق العليا
      tw(15, 7, 26, 151, '#e0d7c4', 20);      // تاج اللوتس المتفتح
      tw(15.4, 15.4, 4, 166, '#9aa0a6', 24);  // دكة المشاهدة
      tw(1.2, 2.2, 16, 176, '#b7b2a8', 8);    // الهوائي
      mk(new T.ConeGeometry(1.2, 6, 8), '#8f8b84', x, 187, z);
      lab('برج القاهرة', x, 199, z, .5);
    });
    // القلعة وجامع محمد علي: هضبة + سور + حرم بقبة وطبلية + منارتين رفيعة
    at('القلعة', (x, z) => {
      mk(new T.CylinderGeometry(70, 110, 28, 10), '#b5a98a', x, 14, z);        // الهضبة
      mk(new T.BoxGeometry(96, 18, 84), '#d9cdb2', x, 37, z);                  // سور القلعة
      mk(new T.BoxGeometry(46, 22, 38), '#e6dcc6', x, 57, z);                  // حرم الجامع
      mk(new T.CylinderGeometry(14, 14, 8, 20), '#e6dcc6', x, 72, z);          // الطبلية
      mk(new T.SphereGeometry(14, 20, 12, 0, CT.TAU, 0, Math.PI / 2), '#c9d3c9', x, 76, z);   // القبة
      mk(new T.ConeGeometry(1.4, 5, 8), '#b9a06a', x, 92, z);                  // رأس القبة
      [-26, 26].forEach(o => {                                                 // المنارتين
        mk(new T.CylinderGeometry(2.2, 2.8, 58, 12), '#e6dcc6', x + o, 87, z - 6);
        mk(new T.ConeGeometry(2.4, 8, 12), '#b9a06a', x + o, 120, z - 6);
      });
      lab('القلعة', x, 132, z, .7);
    });
    // خان الخليلي: بوابة حجرية بقوس بين دعامتين + مئذنة
    at('خان الخليلي', (x, z) => {
      mk(new T.BoxGeometry(30, 3, 24), '#c2ad86', x, 1.5, z);
      [-9, 9].forEach(o => {
        mk(new T.BoxGeometry(7, 24, 12), '#dccdaa', x + o, 15, z);
        mk(new T.BoxGeometry(8, 2, 13), '#c2ad86', x + o, 28, z);
      });
      mk(new T.BoxGeometry(26, 7, 12), '#dccdaa', x, 32.5, z);
      mk(new T.BoxGeometry(30, 2, 14), '#c2ad86', x, 36.5, z);
      const arch = new T.Mesh(new T.TorusGeometry(8, 1.6, 8, 20, Math.PI), new T.MeshLambertMaterial({ color: '#b9a37c' }));
      arch.position.set(x, 21, z); arch.castShadow = arch.receiveShadow = true; sc.add(arch);
      const darkMat = new T.MeshBasicMaterial({ color: '#3a2f24', side: T.DoubleSide });
      const dark = new T.Mesh(new T.PlaneGeometry(11, 21), darkMat);
      dark.position.set(x, 10.5, z - 6.4); sc.add(dark);
      const darkTop = new T.Mesh(new T.CircleGeometry(6.3, 16, 0, Math.PI), darkMat);
      darkTop.position.set(x, 21, z - 6.4); sc.add(darkTop);
      mk(new T.BoxGeometry(6, 6, 6), '#dccdaa', x + 24, 3, z);
      mk(new T.CylinderGeometry(2.2, 2.8, 26, 12), '#dccdaa', x + 24, 19, z);
      mk(new T.CylinderGeometry(4.6, 4.6, 1.6, 12), '#b9a37c', x + 24, 33, z);
      mk(new T.CylinderGeometry(2, 2.2, 8, 12), '#dccdaa', x + 24, 38, z);
      mk(new T.ConeGeometry(2.6, 9, 12), '#8d968f', x + 24, 46, z);
      lab('خان الخليلي', x, 60, z, .8);
    });
    // حديقة الأزهر: تل أخضر بسور ومئذنة
    at('حديقة الأزهر', (x, z) => {
      const ridge = mk(new T.SphereGeometry(1, 16, 10), '#4e7a45', x, -6, z);
      ridge.scale.set(120, 18, 90);
      mk(new T.BoxGeometry(150, 6, 6), '#cbbfa4', x, 3, z - 60);
      mk(new T.CylinderGeometry(3, 3, 26, 8), '#d8c9a8', x + 40, 13, z + 40);
      lab('حديقة الأزهر', x, 34, z, .7);
    });
    at('المتحف المصري', (x, z) => { mk(new T.BoxGeometry(50, 14, 32), '#e8a490', x, 7, z); lab('المتحف المصري', x, 26, z, .5); });
    at('استاد القاهرة', (x, z) => { const b = mk(new T.CylinderGeometry(60, 48, 22, 32, 1, true), '#cfc7b5', x, 11, z); b.material.side = T.DoubleSide; mk(new T.CylinderGeometry(46, 46, .5, 24), '#3f8f3a', x, .3, z); lab('استاد القاهرة', x, 38, z, .5); });
    at('قصر البارون', (x, z) => { mk(new T.BoxGeometry(16, 24, 16), '#d9c9a0', x, 12, z); mk(new T.ConeGeometry(12, 16, 4), '#b89b6a', x, 32, z); lab('قصر البارون', x, 46, z, .5); });
    at('الكنيسة المعلقة', (x, z) => { mk(new T.CylinderGeometry(12, 12, 14, 14), '#e8dcc0', x, 7, z); mk(new T.SphereGeometry(12, 14, 8, 0, CT.TAU, 0, Math.PI / 2), '#e8dcc0', x, 14, z); });
    at('جامع عمرو بن العاص', (x, z) => { [-25, 25].forEach(o => mk(new T.CylinderGeometry(1.5, 2, 50, 8), '#e6dccb', x + o, 25, z)); mk(new T.BoxGeometry(40, 10, 30), '#e6dccb', x, 5, z); });
    at('مصانع الأسمنت', (x, z) => [-30, 0, 30].forEach(o => mk(new T.CylinderGeometry(3, 4, 70, 10), '#9a9a9a', x + o, 35, z)));
    // هضبة الجيزة: هرم خوفو وخفرع ومنقرع بمقاساتهم الحقيقية + أبو الهول
    mk(new T.BoxGeometry(760, 3, 620), '#cbb391', -3320, 1.2, 2760);       // الهضبة
    [[-3300, 2700, 163, 146], [-3100, 2950, 152, 136], [-3500, 2980, 74, 65]].forEach(p => {
      const h = mk(new T.ConeGeometry(p[2], p[3], 4), '#d8b878', p[0], 1.8 + p[3] / 2, p[1]);
      h.rotation.y = Math.PI / 4;
    });
    // أبو الهول: جسم + رأس بغطاء الرأس
    const sx = -2960, sz = 2620;
    mk(new T.BoxGeometry(52, 12, 16), '#c2a878', sx, 7, sz);
    mk(new T.BoxGeometry(14, 13, 14), '#c2a878', sx + 22, 17, sz);
    mk(new T.BoxGeometry(17, 3, 17), '#b39a6d', sx + 22, 24, sz);
    lab('الأهرامات', -3300, 190, 2700, 1.2);
    // فلوكات بشراعها على النيل
    const sailGeo = new T.BufferGeometry();
    sailGeo.setAttribute('position', new T.Float32BufferAttribute([0, 10.4, 2.8, 0, 2.0, -5.6, 0, 2.0, 3.6], 3));
    sailGeo.computeVertexNormals();
    const sailMat = new T.MeshLambertMaterial({ color: '#f2ece0', side: T.DoubleSide });
    const boat = (x, z, s, yaw) => {
      const g = new T.Group();
      const put = (geo, col, py, pz, mat) => { const m = new T.Mesh(geo, mat || matLam(col)); m.position.set(0, py, pz || 0); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
      put(new T.BoxGeometry(3.4, 1.5, 11), '#e6dcc4', .55);            // الهيكل
      put(new T.BoxGeometry(2.7, .25, 8), '#cdbf9f', 1.4);             // الدكة
      put(new T.CylinderGeometry(.14, .22, 10, 6), '#c2ab7f', 6.2);    // الصاري
      put(sailGeo, null, 0, 0, sailMat);                               // الشراع
      g.position.set(x, -1.25, z); g.rotation.y = yaw; g.scale.setScalar(s); sc.add(g); return g;
    };
    // ضفتين: القناة الشرقية حوالين الجزيرة، والنهر كله شمال وجنوب
    const midRiver = z => { const e = M.xc(z) - 42, w = M.xw(z) + 42; return (z > 1010 && z < 2280) ? [-28, e] : [w, e]; };
    [[300, .35, 1.15, .5], [560, .6, .9, 2.1], [900, .4, 1.05, 4.0], [1160, .5, .85, 1.2],
      [1700, .32, 1.2, 3.3], [2160, .6, .95, .7], [2560, .45, 1.1, 2.6], [3150, .55, .9, 5.1],
      [3720, .4, 1.0, 1.7], [4300, .5, 1.15, 3.9]].forEach(b => {
      const ch = midRiver(b[0]); boat(ch[0] + (ch[1] - ch[0]) * b[1], b[0], b[2], b[3]);
    });
    // أسود كوبري قصر النيل على مدخلي الكوبري
    const br = M.edges.filter(e => e.kind === 'bridge' && e.len > 150)
      .sort((p, q) => Math.abs((p.z1 + p.z2) / 2 - 1400) - Math.abs((q.z1 + q.z2) / 2 - 1400))[0];
    if (br) {
      [10, br.len - 10].forEach(sd => [-1, 1].forEach(sg => {
        const p = M.edgePos(br, sd, sg * (br.hw + br.sw - 1.6));
        const g = new T.Group(), st = (geo, col, py, pz, px) => { const m = new T.Mesh(geo, matLam(col)); m.position.set(px || 0, py, pz || 0); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
        st(new T.BoxGeometry(2.6, 1.6, 4.8), '#c9c1ae', .8);                     // القاعدة
        st(new T.BoxGeometry(1.5, 1.2, 2.6), '#d9d2c0', 2.2, -.5);               // الجسم
        st(new T.BoxGeometry(1.6, 1.7, 1.4), '#d9d2c0', 2.45, .85);              // الصدر
        st(new T.SphereGeometry(.95, 10, 8), '#cdc5b1', 3.15, 1.25);             // العرف
        st(new T.SphereGeometry(.62, 10, 8), '#e6dfcd', 3.25, 1.85);             // الرأس
        st(new T.BoxGeometry(.62, .5, .7), '#e6dfcd', 3.05, 2.3);                // الخطم
        [-.55, .55].forEach(px => st(new T.BoxGeometry(.45, 1.6, .6), '#d9d2c0', 1.95, 1.5, px));
        g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(br.dx, br.dz); sc.add(g);
      }));
      const mid = M.edgePos(br, br.len / 2, 0);
      lab('كوبري قصر النيل', mid.x, 16, mid.z, .55);
    }
    // لجان البوليس (قليلة)
    [28, 72, 110].slice(0, CFG.checkpoints).forEach(k => {
      const n = M.eC[k], e = n.edges.find(q => q.kind === 'corniche' && q.a === n) || n.edges[0];
      const cones = [], c = { x: n.x, z: n.z, dx: e.dx, dz: e.dz, e, cones, done: false, t: 0, fined: false };
      [-8, -4, 0, 4, 8].forEach(o => cones.push(mk(new T.ConeGeometry(.35, .9, 8), '#ff7a1a', n.x + e.rx * o, .5, n.z + e.rz * o)));
      [e.hw + 2, e.hw + 3.5].forEach(o => { mk(new T.CylinderGeometry(.3, .3, 1.6, 8), '#1d3d8f', n.x + e.rx * o, 1, n.z + e.rz * o); mk(new T.SphereGeometry(.24, 8, 6), '#e0b890', n.x + e.rx * o, 2, n.z + e.rz * o); });
      lab('لجنة', n.x + e.rx * (e.hw + 3), 11, n.z + e.rz * (e.hw + 3), .45);
      c.car = CT.mkCar('#f4f4f4', '#1d3d8f', false, true); c.car.g.position.set(n.x + e.rx * (e.hw + 2.5), .18, n.z + e.rz * (e.hw + 2.5) + 6);
      c.car.g.rotation.y = -Math.atan2(e.dx, -e.dz) + Math.PI / 2 * 0; sc.add(c.car.g); W.cps.push(c);
    });
    // طلعات (للطيران)
    [[M.xc(1500), 1500], [M.xc(3500), 3500], [620, 2100], [1265, 2800], [2125, 1500]].forEach(r => {
      const p = M.snap(r[0], r[1]), e = p.e, c = M.edgePos(e, p.s, 0), h = e.kind === 'corniche' ? 3.4 : 3, run = 9, a = Math.atan(h / run), l = Math.hypot(run, h), wd = e.hw * 2 - 1;
      const g = new T.Group();
      [1, -1].forEach(sg => { const m = new T.Mesh(new T.BoxGeometry(wd, .4, l), new T.MeshLambertMaterial({ color: '#f2c230' })); m.position.set(0, h / 2, sg * run / 2); m.rotation.x = sg * a; m.castShadow = m.receiveShadow = true; g.add(m); });
      g.position.set(c.x, 0, c.z); g.rotation.y = -Math.atan2(e.dx, -e.dz); sc.add(g); lab('طلعة', c.x, 14, c.z, .4);
      W.ramps.push({ x: c.x, z: c.z, dx: e.dx, dz: e.dz, h, run, hw: wd / 2 });
    });
  }
  W.rampH = function (x, z) {
    let h = 0;
    for (const r of W.ramps) {
      const px = x - r.x, pz = z - r.z, al = Math.abs(px * r.dx + pz * r.dz), la = Math.abs(-px * r.dz + pz * r.dx);
      if (al < r.run && la < r.hw) h = Math.max(h, r.h * (1 - al / r.run));
    }
    return h;
  };
  /** ارتفاع الأرض تحت العربية: أسفلت أو رصيف */
  W.ground = zone => (zone.ok && !zone.road ? .18 : .06);

  // ---------- تحديث كل إطار: مدى الرؤية، الظلال، الشمس، النيل ----------
  W.update = function (dt, car, t) {
    const sky = W.sky, cam = W.camera;
    const shx = Math.round(car.x / 4) * 4, shz = Math.round(car.z / 4) * 4;   // تقفيل على شبكة عشان الظل ميرفرفش
    W.dl.position.set(shx + W.SO[0], W.SO[1], shz + W.SO[2]);
    W.dl.target.position.set(shx, 0, shz); W.dl.target.updateMatrixWorld();
    sky.position.copy(cam.position); W.sun.position.set(cam.position.x - 2600, 320, cam.position.z + 800);
    if (W.todTo) {
      W.todT = Math.min(1, W.todT + dt / 2.5);
      const k = W.todT * W.todT * (3 - 2 * W.todT);
      todApply(W.todFrom, W.todTo, k);
      if (W.todT >= 1) { W.todCur = W.todTo; W.todTo = null; if (W.buildEnv) W.buildEnv(); }
    }
    W.dk += (((W.dust > 0) ? 1 : 0) - W.dk) * Math.min(1, dt * .6);
    W.scene.fog.color.copy(W.FC).lerp(W.FD, W.dk); W.scene.background.copy(W.scene.fog.color);
    W.scene.fog.density = (W.FOGD || .0016) * (1 + W.dk * 2.2) * Math.max(.55, Math.min(2.4, 1200 / Math.max(300, W.FF || 1200)));
    sky.visible = W.dk < .35;
    W.waterT.offset.x += dt * .004; W.waterT.offset.y += dt * .002;
    W.updateSignals(t);
    if (W.carShadow) {
      const gy = .07 + (W.rampH ? W.rampH(car.x, car.z) : 0);
      W.carShadow.position.set(car.x, gy + .02, car.z);
      W.carShadow.scale.set(1.35, 2.6, 1); W.carShadow.rotation.z = -car.h;
      // بيفضل ظاهر دايمًا: مع خرائط الظل بيعمل تظليل تلامس خفيف تحت العربية،
      // من غيره العربية بتبان طايرة لأن ظل الشمس الواطية بيكون بعيد على الجنب
      W.carShadow.visible = true;
      W.carShadow.material.opacity = 1;   // التغميق من ألوان الرؤوس (MultiplyBlending)
    }
    if ((W.visT -= dt) <= 0) {
      W.visT = CFG.perf.cullEvery; const R = W.FF;
      const fx = cam.position.x, fz = cam.position.z;
      cam.getWorldDirection(_dir); _dir.y = 0;
      const dl = Math.hypot(_dir.x, _dir.z) || 1; const dx0 = _dir.x / dl, dz0 = _dir.z / dl;
      const HS = 150;   // نصف حجم خلية الأرض (CS = 300) — نقيس من حواف الخلية مش من نصها
      const seen = (cx, cz) => {
        const ax = Math.abs(cx - fx), az = Math.abs(cz - fz);
        const bx = Math.max(0, ax - HS), bz = Math.max(0, az - HS);
        const d = Math.hypot(bx, bz);                 // صفر لو الكاميرا جوه الخلية
        if (d > R + 20) return false;
        if (d > 200) {                                // بعيدة: نقص بس لو كلها ورا الكاميرا
          const nx = cx - Math.sign(cx - fx) * Math.min(HS, ax);
          const nz = cz - Math.sign(cz - fz) * Math.min(HS, az);
          const vx = nx - fx, vz = nz - fz, vl = Math.hypot(vx, vz) || 1;
          if ((vx / vl) * dx0 + (vz / vl) * dz0 < -0.5) return false;
        }
        return true;
      };
      W.cellMeshes.forEach(c => { const v = seen(c.cx, c.cz); for (let i = 0; i < c.ms.length; i++) c.ms[i].visible = v; });
      W.bCells.forEach(c => {
        const v = seen(c.cx, c.cz); c.m.visible = v;
        if (v) {
          const d = Math.hypot(c.cx - fx, c.cz - fz);
          const want = d > CFG.perf.buildingLod ? W.bmatFar : W.bmat;
          if (c.m.material !== want) c.m.material = want;
        }
      });
    }
  };
})(window.CT);

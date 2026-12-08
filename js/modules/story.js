/* story-afda4cf2.js — كلاسيكي: نفس الكود بدون ES modules، بيتعرّف على CT.Story */
(function (CT) {
'use strict';
/* ============================================================================
   story.js — تاكسي القاهرة · خيط القصة | Story spine
   ----------------------------------------------------------------------------
   ٣ فصول، كل فصل فيه ٣ مهمات مربوطة ببعض بحوار على اللاسلكي وبريف قصير.
   الحوار بيتعرض في بانل على نفس ستايل اللعبة (بياخد ألوان css/style.css).

   الاستخدام | Use
     import { createStory } from './story.js';
     const story = createStory({ missions, rewards, bus, ui });
     story.wire();                       // يسمع لنجاح المهمات ويقدّم الفصل
     story.current();                    // {chapter, mission, spec}
     story.begin();                      // حوار البداية + مواصفة المهمة الجاهزة
     story.dialogue(lines, onDone);      // بانل حوار
     story.briefCard(mission);           // HTML للبريف — تحطه في شاشة تجهيز المهمة

   كل النصوص مصرية عامية. مفيش أي كلمة إنجليزية في واجهة اللاعب.

   الواجهة المطلوبة (كلها اختيارية):
     missions = كائن createMissionSystem — بنستخدمه في wire() بس
     rewards  = { pay({cash, parts, rep, reason}) }
     ui       = { toast(text, ms) }
   التخزين: LocalStorage بمفتاحه الخاص cairo-taxi.v1.story
   ========================================================================== */

const STORY_VERSION = '1.0.0';
const STORY_KEY = 'cairo-taxi.v1.story';

/* ---------------------------------------------------------------- الفصول */
const CHAPTERS = [
  {
    id: 'ch1',
    no: 1,
    title: 'وردية أول مرة',
    sub: 'الكورنيش بيعرفك دلوقتي',
    intro: [
      { who: 'عم صابر', role: 'اللاسلكي', text: 'كابتن… تاكسي النيل معاك. أول وردية ليك على الكورنيش، اسمع كلامي: إحنا هنا بنبيع سواقة، مش بنبيع كلام.' },
      { who: 'عم صابر', role: 'اللاسلكي', text: 'الراكب اللي بيركب وراك مش عارف اسمك، بس بيحكم عليك في أول ٣٠ ثانية. خليه يفتكرك.' },
      { who: 'إنت', role: 'الكابتن', text: 'طيب يا عم صابر، والعداد؟' },
      { who: 'عم صابر', role: 'اللاسلكي', text: 'العداد بيكتب اللي إنت بتعمله. سوق نضيف، هيكتب رقم يفرّح. سوق زي الشيطان، هيكتب رقم يكسّف.' }
    ],
    missions: [
      {
        id: 'ch1-m1', title: 'أول راكب', type: 'pickup', client: 'باسم', destination: 'ميدان التحرير',
        payout: { cash: 90, parts: 1, rep: 8 },
        brief: 'باسم واقف على الكورنيش بيشاور. عايز يوصل التحرير قبل ما صاحبه يقفل الكافيه.',
        lines: [
          { who: 'باسم', role: 'راكب', text: 'يا كابتن، التحرير وخلّيها طايرة… أصل صاحبي قافل الكافيه وبيدفع الحساب!' },
          { who: 'إنت', role: 'الكابتن', text: 'اركب واقفل الباب، وبلاش تفتح الشباك على البوري.' }
        ]
      },
      {
        id: 'ch1-m2', title: 'الراجل متأخر', type: 'timed', client: 'راجل شغل', destination: 'سيتي ستارز',
        payout: { cash: 120, parts: 1, rep: 10 }, timeLimit: 150,
        brief: 'عنده اجتماع في سيتي ستارز بعد دقيقتين ونص. العداد شغال والراجل مش بيهزّر.',
        lines: [
          { who: 'راجل شغل', role: 'راكب', text: 'أنا متأخر. كل دقيقة بتاعة الاجتماع بتكلفني أكتر من المشوار كله.' },
          { who: 'عم صابر', role: 'اللاسلكي', text: 'سمعت؟ الطريق من كورنيش مدينة نصر. بلاش تدخل جوه الشوارع وتضيّع الوقت.' }
        ]
      },
      {
        id: 'ch1-m3', title: 'شنطة الأدوية', type: 'delivery', client: 'أم خيرية', cargo: 'شنطة الأدوية', destination: 'مستشفى القصر العيني',
        payout: { cash: 110, parts: 2, rep: 10 }, damageLimit: 0.18,
        brief: 'أم خيرية مستنية الدوا. الشنطة فيها حاجات ملهاش بديل، أي خبطة بتبوّظ الشغل.',
        lines: [
          { who: 'أم خيرية', role: 'زبونة', text: 'يا ابني الشنطة دي فيها دوا لوحدة تعبانة. خد بالك من المطبات، مش عايزة أسمع صوت حديد.' },
          { who: 'إنت', role: 'الكابتن', text: 'اطمني يا حاجة، الشنطة هتوصل قبل ما الدوا يبرد.' }
        ]
      }
    ],
    outro: [
      { who: 'عم صابر', role: 'اللاسلكي', text: 'قعدت على الكرسي يا كابتن. ٣ مشاوير والكورنيش بقى يعرف صوت الموتور بتاعك.' },
      { who: 'عم صابر', role: 'اللاسلكي', text: 'بس خد بالك، اللي بيقعد على الكرسي ده بيلاقي اللي يزاحمه. أبو المجد بالتاكسي الأبيض سمع عنك.' }
    ],
    reward: { cash: 150, parts: 2 }
  },
  {
    id: 'ch2',
    no: 2,
    title: 'الكورنيش بيغيّر',
    sub: 'اللي بيجري ورا الشغل، الشغل بيجري وراه',
    intro: [
      { who: 'عم صابر', role: 'اللاسلكي', text: 'فيه تاكسي أبيض بيلفّ حواليك من الصبح. اسمه أبو المجد، بياخد الزباين من تحت إيدك وبيضحك.' },
      { who: 'أبو المجد', role: 'سواق قديم', text: 'يا كابتن، الكورنيش مش بتاع حد. بس أنا فيه من قبل ما تتولد.' },
      { who: 'إنت', role: 'الكابتن', text: 'ولا يهمك يا معلم، أنا مش بحب أزاحم. أنا بحب أوصل.' }
    ],
    missions: [
      {
        id: 'ch2-m1', title: 'امشي ورا الأبيض', type: 'chase', client: 'المكتب', targetName: 'التاكسي الأبيض',
        payout: { cash: 130, parts: 2, rep: 12 }, keepWithin: 42, hold: 12, loseAfter: 14,
        brief: 'عم صابر عايز يعرف أبو المجد بيروح فين. امشي وراه من غير ما يحس، ولو بعدت أكتر من ٤٢ متر هتضيعه.',
        lines: [
          { who: 'عم صابر', role: 'اللاسلكي', text: 'مش عايزين مشاكل، عايزين معلومة. امشي وراه على بعد عربيتين، لو قرّبت هيشمّك.' }
        ]
      },
      {
        id: 'ch2-m2', title: '٣ وقفات ورا بعض', type: 'multi', client: 'المكتب', stops: 3,
        payout: { cash: 160, parts: 2, rep: 12 },
        brief: 'طلب واحد فيه ٣ وقفات. رتّبهم ورا بعض من غير ما ترجع لنفس الشارع مرتين.',
        lines: [
          { who: 'عم صابر', role: 'اللاسلكي', text: 'الطلب ده بتاع شركة، ٣ وقفات. لو خلّصتهم بالترتيب في وقت معقول، بقى عندك زبون دايم.' }
        ]
      },
      {
        id: 'ch2-m3', title: 'الطريق سد', type: 'timed', client: 'راكب', destination: 'قصر البارون',
        payout: { cash: 180, parts: 2, rep: 14 }, timeLimit: 165,
        brief: 'الشوارع الرئيسية مقفولة، والراكب مستعجل على قصر البارون. الوقت مش في صفك.',
        lines: [
          { who: 'راكب', role: 'راكب', text: 'قصر البارون يا كابتن، وعندي ميعاد. لو خدت الشارع الكبير هتقعد ساعة، فكّر بسرعة.' }
        ]
      }
    ],
    outro: [
      { who: 'أبو المجد', role: 'سواق قديم', text: 'يا كابتن… أنا كنت بفكر إنك واحد من العيال. طلعت بتعرف تختار طريقك.' },
      { who: 'عم صابر', role: 'اللاسلكي', text: 'الكلام في الكورنيش بقى عليك. الفصل الجاي مش هزار، ده اللي بيسموه أسطورة.' }
    ],
    reward: { cash: 220, parts: 3 }
  },
  {
    id: 'ch3',
    no: 3,
    title: 'أسطورة الكورنيش',
    sub: 'آخر وردية، وأول اسم بيتنقل من فم لفم',
    intro: [
      { who: 'عم صابر', role: 'اللاسلكي', text: 'النهاردة ليلة كبيرة. الميكروباص اللي بياخد غسيل المطاعم بيتحرك بليل وبيرجع بضاعة مش قانونية.' },
      { who: 'هدى', role: 'كابتنة', text: 'أنا هدى، كنت بشتغل معاهم. لو لحقت الميكروباص ده قبل الفجر، المكتب هيقفل الملف كله.' },
      { who: 'إنت', role: 'الكابتن', text: 'طيب ما دام الليل طويل، يلا بينا نخلّصه.' }
    ],
    missions: [
      {
        id: 'ch3-m1', title: 'مطاردة الميكروباص', type: 'chase', client: 'هدى', targetName: 'الميكروباص',
        payout: { cash: 220, parts: 3, rep: 16 }, keepWithin: 38, hold: 14, loseAfter: 14,
        brief: 'الميكروباص مشي من المعادي. امسك خطه وفضل وراه لحد ما المكتب يحدد مكانه. متسيبهوش يغيب.',
        lines: [
          { who: 'هدى', role: 'كابتنة', text: 'خد بالك، سواقه بيلعب بالفرامل. لو دخل شارع ضيق، دخل وراه ومتقلقش على العربية.' }
        ]
      },
      {
        id: 'ch3-m2', title: 'العفش في السطوح', type: 'delivery', client: 'المكتب', cargo: 'عفش العروسة', destination: 'القلعة',
        payout: { cash: 200, parts: 3, rep: 14 }, damageLimit: 0.16,
        brief: 'عفش عروسة على السطوح، وطالع من بولاق للقلعة. أي خبطة جامدة والعفش بيتكسر، والفرح يقع.',
        lines: [
          { who: 'عم صابر', role: 'اللاسلكي', text: 'العفش ده بفلوس وشقى ناس. خد المطبات على مهلك، الفلوس هتتأخر شوية بس الشغل هيكمل.' }
        ]
      },
      {
        id: 'ch3-m3', title: 'الليلة الكبيرة', type: 'multi', client: 'المكتب', stops: 4,
        payout: { cash: 300, parts: 4, rep: 20 }, timeLimit: 330,
        brief: 'أربع وقفات في ليلة واحدة، والوقت محدود. ده آخر مشوار في الفصل، وده اللي هيتقال عليه اسمك.',
        lines: [
          { who: 'هدى', role: 'كابتنة', text: 'أربع وقفات… أنا هعدّ معاك من اللاسلكي. خلّي كل وقفة تخلص قبل ما الوقت يخلص.' },
          { who: 'عم صابر', role: 'اللاسلكي', text: 'يا كابتن، لو خلّصت الليلة دي، اسمك هيتكتب على الكورنيش قبل اسمي.' }
        ]
      }
    ],
    outro: [
      { who: 'عم صابر', role: 'اللاسلكي', text: 'خلصت يا أسطورة. الميكروباص في القسم، والعفش وصل، والعروسة بتقول ربنا يكرمك.' },
      { who: 'هدى', role: 'كابتنة', text: 'أول مرة أشوف حد يخلّص الأربع وقفات دي في الوقت ده. الكورنيش بقى بتاعك.' },
      { who: 'عم صابر', role: 'اللاسلكي', text: 'اركن العربية، خد نفسك… بكرة الكورنيش هيطلبك بالاسم.' }
    ],
    reward: { cash: 400, parts: 6 }
  }
];

/* --------------------------------------------------------------- التخزين */
const memStore = {};
function readJSON(key) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
  catch (e) { return memStore[key] || null; }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch (e) { memStore[key] = value; }
}

const defaultProgress = () => ({ v: 1, chapter: 0, index: 0, done: {}, seen: {}, finished: false });

/* ---------------------------------------------------------- بانل الحوار */
const CSS = `
.ctxs-wrap{position:fixed;inset:0;z-index:72;display:flex;align-items:flex-end;justify-content:center;
  padding:0 16px calc(24px + env(safe-area-inset-bottom,0px));direction:rtl;
  background:linear-gradient(180deg,rgba(6,20,26,0) 40%,rgba(6,20,26,.78));
  font-family:"Noto Sans Arabic",system-ui,"Segoe UI",Tahoma,sans-serif;animation:ctxsFade .18s ease-out both}
@keyframes ctxsFade{from{opacity:0}to{opacity:1}}
.ctxs-card{width:min(720px,100%);background:var(--glass,linear-gradient(180deg,#102A33,#08151B));
  border:1px solid var(--line-2,rgba(255,255,255,.18));border-radius:var(--r-panel,20px);
  box-shadow:var(--shadow-panel,0 24px 60px rgba(0,0,0,.55));padding:16px 18px 14px;color:var(--text,#F4F7F8);
  animation:ctxsUp .24s cubic-bezier(.2,.8,.2,1) both;cursor:pointer;pointer-events:auto}
@keyframes ctxsUp{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
.ctxs-head{display:flex;align-items:center;gap:10px;margin-bottom:8px}
.ctxs-av{width:42px;height:42px;flex:0 0 42px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:var(--accent,#FFC800);color:var(--on-accent,#111);font-weight:800;font-size:19px}
.ctxs-who{display:flex;flex-direction:column;line-height:1.25}
.ctxs-who b{font-size:16px;color:var(--accent,#FFC800)}
.ctxs-who i{font-style:normal;font-size:11.5px;color:var(--muted,#9DB2BA)}
.ctxs-line{margin:2px 0 10px;font-size:16.5px;line-height:1.85;min-height:56px}
.ctxs-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;
  border-top:1px solid var(--line,rgba(255,255,255,.10));padding-top:8px}
.ctxs-count{font-size:12px;color:var(--disabled,#5E6F77);letter-spacing:.5px}
.ctxs-next{min-height:40px;padding:6px 16px;border-radius:12px;border:0;cursor:pointer;
  background:var(--accent,#FFC800);color:var(--on-accent,#111);font:inherit;font-weight:800;font-size:14px}
.ctxs-next:active{transform:scale(.97)}
.ctxs-brief{background:var(--surface-2,#102A33);border:1px solid var(--line,rgba(255,255,255,.1));
  border-radius:14px;padding:12px 14px;margin:10px 0;direction:rtl}
.ctxs-brief h4{margin:0 0 6px;font-size:15px;color:var(--accent,#FFC800)}
.ctxs-brief p{margin:0;font-size:14px;line-height:1.7;color:var(--text,#F4F7F8)}
.ctxs-brief .ctxs-tags{margin-top:8px;display:flex;gap:8px;flex-wrap:wrap}
.ctxs-tag{font-size:11.5px;padding:3px 9px;border-radius:999px;background:var(--surface-3,#16323D);
  border:1px solid var(--line,rgba(255,255,255,.1));color:var(--muted,#9DB2BA)}
`;
function injectCSS(doc) {
  if (!doc || doc.getElementById('ctxs-style')) return;
  const st = doc.createElement('style');
  st.id = 'ctxs-style';
  st.textContent = CSS;
  doc.head.appendChild(st);
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ================================================================ النظام */
function createStory(opts = {}) {
  const doc = opts.document || (typeof document !== 'undefined' ? document : null);
  const key = opts.storageKey || STORY_KEY;
  const bus = opts.bus || null;
  const progress = Object.assign(defaultProgress(), readJSON(key) || {});
  if (!progress.done) progress.done = {};
  if (!progress.seen) progress.seen = {};
  let wired = false;
  let reofferTimer = null;   // إعادة عرض مهمة القصة بعد انسحاب اللاعب
  let panel = null;      // عنصر البانل المفتوح
  let onPanelDone = null;

  const save = () => writeJSON(key, progress);
  const chapter = (i) => CHAPTERS[clampInt(i, 0, CHAPTERS.length - 1)];
  function clampInt(v, a, b) { return Math.min(b, Math.max(a, Math.round(Number(v) || 0))); }

  const chapterDone = (ch) => ch.missions.every((m) => progress.done[m.id]);
  const allDone = () => CHAPTERS.every((ch) => chapterDone(ch));

  function currentSpec() {
    const ch = chapter(progress.chapter);
    const m = ch.missions[clampInt(progress.index, 0, ch.missions.length - 1)];
    return { chapter: ch, mission: m, spec: Object.assign({ meta: { storyId: m.id, chapter: ch.id } }, m) };
  }

  /** يقدّم المؤشر للمهمة اللي بعدها، ويرجع true لو الفصل خلص */
  function advance() {
    const ch = chapter(progress.chapter);
    const finishedChapter = chapterDone(ch);
    if (finishedChapter) {
      if (progress.chapter < CHAPTERS.length - 1) {
        progress.chapter++;
        progress.index = 0;
        save();
        return { chapterCleared: ch, next: chapter(progress.chapter) };
      }
      progress.finished = allDone();
      save();
      return { chapterCleared: ch, next: null, storyDone: progress.finished };
    }
    // سيب المؤشر على أول مهمة لسه معمولة
    const nextIdx = ch.missions.findIndex((m) => !progress.done[m.id]);
    progress.index = nextIdx < 0 ? ch.missions.length - 1 : nextIdx;
    save();
    return { chapterCleared: null, next: ch };
  }

  /* ------------------------------------------------------- بانل الحوار */
  function closePanel() {
    if (!panel) return;
    if (panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
    const cb = onPanelDone;
    onPanelDone = null;
    if (cb) cb();
  }

  function dialogue(lines, onDone) {
    if (!doc) { if (onDone) onDone(); return { close: closePanel }; }
    if (panel) closePanel();
    injectCSS(doc);
    let i = 0;
    const wrap = doc.createElement('div');
    wrap.className = 'ctxs-wrap';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('dir', 'rtl');
    wrap.innerHTML =
      '<div class="ctxs-card">' +
        '<div class="ctxs-head"><span class="ctxs-av"></span><span class="ctxs-who"><b></b><i></i></span></div>' +
        '<p class="ctxs-line"></p>' +
        '<div class="ctxs-foot"><span class="ctxs-count"></span><button class="ctxs-next" type="button">كمّل ›</button></div>' +
      '</div>';
    const av = wrap.querySelector('.ctxs-av');
    const who = wrap.querySelector('.ctxs-who b');
    const role = wrap.querySelector('.ctxs-who i');
    const line = wrap.querySelector('.ctxs-line');
    const count = wrap.querySelector('.ctxs-count');
    const next = wrap.querySelector('.ctxs-next');

    function paint() {
      const l = lines[i] || {};
      av.textContent = String(l.who || '؟').trim().charAt(0);
      who.textContent = l.who || '';
      role.textContent = l.role || '';
      line.textContent = l.text || '';
      count.textContent = (i + 1) + ' / ' + lines.length;
      next.textContent = i + 1 >= lines.length ? 'يلا بينا' : 'كمّل ›';
    }
    function step() {
      i++;
      if (i >= lines.length) { closePanel(); return; }
      paint();
    }
    wrap.addEventListener('click', step);
    const onKey = (e) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowLeft') { e.preventDefault(); step(); }
      else if (e.key === 'Escape') { e.preventDefault(); closePanel(); }
    };
    doc.addEventListener('keydown', onKey);
    panel = wrap;
    onPanelDone = () => { doc.removeEventListener('keydown', onKey); if (onDone) onDone(); };
    paint();
    doc.body.appendChild(wrap);
    return { close: closePanel, advance: step, get index() { return i; } };
  }

  /* ---------------------------------------------------------- البريف */
  function briefCard(m) {
    const tags = [];
    if (m.timeLimit) tags.push('الوقت ' + Math.round(m.timeLimit) + ' ثانية');
    if (m.type === 'delivery') tags.push('حمولة قابلة للكسر');
    if (m.type === 'chase') tags.push('متسيبوش يغيب');
    if (m.type === 'multi') tags.push((m.stops || 3) + ' وقفات');
    if (m.payout && m.payout.cash) tags.push('+' + m.payout.cash + ' ج.م');
    return '<div class="ctxs-brief"><h4>' + esc(m.title || '') + '</h4>' +
      '<p>' + esc(m.brief || '') + '</p>' +
      (tags.length ? '<div class="ctxs-tags">' + tags.map((t) => '<span class="ctxs-tag">' + esc(t) + '</span>').join('') + '</div>' : '') +
      '</div>';
  }

  /* ----------------------------------------------------------- API */
  const api = {
    version: STORY_VERSION,
    chapters: CHAPTERS,
    get progress() { return progress; },

    chapter: (i) => chapter(i == null ? progress.chapter : i),
    currentSpec: currentSpec,
    chapterDone: () => chapterDone(chapter(progress.chapter)),
    allDone: allDone,

    current() {
      const c = currentSpec();
      return { chapter: c.chapter, mission: c.mission, spec: c.spec, index: progress.index };
    },

    /** يبدأ الفصل الحالي: حوار البداية (مرة واحدة) وبعدين بيرجّع مواصفة المهمة */
    begin(onReady) {
      const c = currentSpec();
      const introKey = 'intro:' + c.chapter.id;
      const go = () => {
        if (progress.seen[introKey] || !c.chapter.intro || !c.chapter.intro.length) {
          if (onReady) onReady(c.spec);
          return c.spec;
        }
        dialogue(c.chapter.intro, () => { progress.seen[introKey] = 1; save(); if (onReady) onReady(c.spec); });
        return c.spec;
      };
      return go();
    },

    /** حوار مهمة معينة قبل ما تبدأ */
    missionIntro(missionId, onDone) {
      for (const ch of CHAPTERS) {
        const m = ch.missions.find((x) => x.id === missionId);
        if (!m) continue;
        const k = 'm:' + m.id;
        if (progress.seen[k] || !m.lines || !m.lines.length) { if (onDone) onDone(); return false; }
        dialogue(m.lines, () => { progress.seen[k] = 1; save(); if (onDone) onDone(); });
        return true;
      }
      return false;
    },

    /** بيتنادى لما مهمة تنجح — بيقدّم القصة وبيصرف مكافأة الفصل */
    onMissionSuccess(mission, result) {
      const sid = mission && mission.meta && mission.meta.storyId;
      if (!sid) return { advanced: false };
      if (reofferTimer) { clearTimeout(reofferTimer); reofferTimer = null; }
      if (progress.done[sid]) return { advanced: false, already: true };
      progress.done[sid] = { at: Date.now(), elapsed: result && result.elapsed };
      save();
      const ch = chapter(progress.chapter);
      const before = progress.chapter;
      const res = advance();
      const cleared = res.chapterCleared;
      if (cleared && cleared.reward) {
        if (opts.rewards && typeof opts.rewards.pay === 'function') {
          try { opts.rewards.pay({ cash: cleared.reward.cash || 0, parts: cleared.reward.parts || 0, rep: 15, reason: 'chapter:' + cleared.id }); }
          catch (e) { console.error('[story] rewards.pay threw:', e); }
        }
      }
      const out = { advanced: true, clearedChapter: cleared || null, next: res.next, storyDone: !!res.storyDone, chapterChanged: progress.chapter !== before };
      if (cleared && cleared.outro && cleared.outro.length && opts.autoDialogue !== false) {
        dialogue(cleared.outro, () => {});
      }
      if (out.storyDone && opts.autoDialogue !== false) {
        if (opts.ui && typeof opts.ui.toast === 'function') opts.ui.toast('خلّصت القصة كلها يا أسطورة!', 4000);
      }
      return out;
    },

    /** اللاعب انسحب من مهمة قصة (أو من شاشة الفشل): بنعرضها تاني بعد لحظة،
        عشان وضع المهمات ميفضلش فاضي ومفيش شغل — والمهمة اللي اتسحبت مابتتحسبش خلصت. */
    onMissionWithdraw(mission) {
      const sid = mission && mission.meta && mission.meta.storyId;
      if (!sid || progress.done[sid]) return { reoffered: false };
      if (!opts.missions || typeof opts.missions.start !== 'function') return { reoffered: false };
      const raw = Number(opts.reofferDelay);
      const wait = isFinite(raw) && raw >= 0 ? raw : 1.6;
      if (reofferTimer) clearTimeout(reofferTimer);
      const spec = Object.assign({}, currentSpec().spec);
      if (spec.type === 'timed') spec.timeLimit = null;   // الوقت بيتحسب من المسافة زي بداية القصة
      reofferTimer = setTimeout(() => {
        reofferTimer = null;
        try {
          if (opts.missions.state === 'idle') opts.missions.start(spec);
        } catch (e) { console.error('[story] مش قدر يعرض المهمة تاني', e); }
      }, Math.round(wait * 1000));
      return { reoffered: true, inSeconds: wait };
    },

    /** يربط النظام بباص المهمات */
    wire(missions) {
      if (wired) return api;
      const target = missions || opts.missions;
      if (!target || !target.bus) return api;
      target.bus.on('mission:success', (p) => api.onMissionSuccess(p.mission, p.result));
      target.bus.on('mission:withdraw', (p) => api.onMissionWithdraw(p && p.mission));
      wired = true;
      return api;
    },

    /** شاشة/كارت في القائمة الرئيسية */
    menuCard() {
      const c = currentSpec();
      const done = Object.keys(progress.done).length;
      const total = CHAPTERS.reduce((s, ch) => s + ch.missions.length, 0);
      return '<div class="ctxs-brief"><h4>القصة · الفصل ' + c.chapter.no + ' من ' + CHAPTERS.length + ' · ' + esc(c.chapter.title) + '</h4>' +
        '<p>' + (progress.finished ? 'خلصت القصة. الكورنيش بقى بيتكلم عنك.' : esc(c.chapter.sub) + ' — المهمة الجاية: ' + esc(c.mission.title)) + '</p>' +
        '<div class="ctxs-tags"><span class="ctxs-tag">' + done + ' / ' + total + ' مهمة</span>' +
        '<span class="ctxs-tag">الفصل ' + (chapterDone(c.chapter) ? 'خلص' : 'شغال') + '</span></div></div>';
    },

    dialogue: dialogue,
    briefCard: briefCard,
    closeDialogue: closePanel,
    reset() {
      if (reofferTimer) { clearTimeout(reofferTimer); reofferTimer = null; }
      Object.assign(progress, defaultProgress());
      save();
    },
    save
  };

  return api;
}


CT.Story = { createStory: createStory, CHAPTERS: CHAPTERS, STORY_VERSION: STORY_VERSION, STORY_KEY: STORY_KEY };
})(window.CT);

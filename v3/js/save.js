/* الحفظ والإعدادات | Save system (versioned, with in-memory fallback) */
(function (CT) {
  const mem = {};
  CT.saveOk = false;                       // بنعرف من هنا لو التخزين الحقيقي شغال
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); CT.saveOk = true; } catch (e) { mem[k] = v; CT.saveOk = false; } };
  const fetch_ = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return mem[k] || null; } };

  const defSettings = () => ({ v: 1, master: .8, engine: .7, sfx: .8, radio: .5, station: 0, mute: false,
    quality: 2, tod: 2, touch: 'auto', orient: 'ask', name: '', units: 'kmh', fx: true, steer: 1, reduceMotion: false, reduceFlash: false, seen: false });
  const defProfile = () => ({ v: 3, money: 0, xp: 0, lvl: 1, own: [1], cur: 0, upg: [0, 0, 0],
    best: { race: 0, combo: 0, topKmh: 0 }, msn: [], visited: {}, daily: null, stats: { trips: 0, earned: 0 },
    hints: {} });

  CT.save = {
    settings: defSettings(),
    profile: defProfile(),
    load() {
      const s = fetch_(CT.CFG.settingsKey), p = fetch_(CT.CFG.saveKey);
      if (s) Object.assign(this.settings, s);
      if (p) Object.assign(this.profile, p);
      else {                                   // ترحيل من النسخة القديمة لو موجودة
        const old = fetch_('cairo-taxi.save');
        if (old && old.profile) Object.assign(this.profile, { money: old.profile.money || 0, xp: old.profile.xp || 0, lvl: old.profile.lvl || 1 });
      }
    },
    commit() { store(CT.CFG.settingsKey, this.settings); store(CT.CFG.saveKey, this.profile); },
    defaults: defSettings,
    reset() {
      try { localStorage.removeItem(CT.CFG.saveKey); localStorage.removeItem(CT.CFG.settingsKey); } catch (e) {}
      location.reload();
    }
  };
})(window.CT);

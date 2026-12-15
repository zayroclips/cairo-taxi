/* b408 (خطة كلود — المرحلة 0): حفظ السباق v2 + migrateSave.
   مفتاح اللعبة الأساسي ومفتاح الاقتصاد ممنوع يتلمسوا (الملحق C) — ده مفتاح السباق لوحده. */
import { RACE_CFG } from './constants.js';

const KEY = RACE_CFG.saveKey;   // ct4.race.v2

export function emptySave() {
  return {
    v: 2,
    starts: [],          // طوابع بدايات السباق (للسقف اليومي)
    best: {},            // best[seed] = أسرع وقت
    medals: {},          // medals[seed] = { bronze, silver, gold }
    antiFarm: { mult: 1, at: 0 },
    caps: { windowStart: 0, used: 0 },
    runs: 0
  };
}

function num(x) { return typeof x === 'number' && isFinite(x) ? x : 0; }

/* بياخد نص JSON أو كائن ويرجّع v2 صالح دايمًا. */
export function migrateSave(raw) {
  let j = raw;
  if (typeof raw === 'string') {
    try { j = JSON.parse(raw); } catch (e) { return emptySave(); }
  }
  if (!j || typeof j !== 'object') return emptySave();
  const out = emptySave();
  if (j.v === 2) {
    out.starts = Array.isArray(j.starts) ? j.starts.filter((t) => typeof t === 'number' && isFinite(t)) : [];
    out.best = j.best && typeof j.best === 'object' ? { ...j.best } : {};
    out.medals = j.medals && typeof j.medals === 'object' ? { ...j.medals } : {};
    out.antiFarm = { mult: num(j.antiFarm && j.antiFarm.mult) || 1, at: num(j.antiFarm && j.antiFarm.at) };
    out.caps = { windowStart: num(j.caps && j.caps.windowStart), used: num(j.caps && j.caps.used) };
    out.runs = num(j.runs);
    return out;
  }
  /* v1: كان بيحفظ {v:1, best, medals, prizeWindow} من غير starts. */
  if (j.v === 1) {
    out.best = j.best && typeof j.best === 'object' ? { ...j.best } : {};
    out.medals = j.medals && typeof j.medals === 'object' ? { ...j.medals } : {};
    const w = j.prizeWindow || j.caps || null;
    if (w && typeof w === 'object') {
      out.caps.windowStart = num(w.start ?? w.windowStart);
      out.caps.used = num(w.used);
      out.starts = out.caps.used > 0 && out.caps.windowStart ? [out.caps.windowStart] : [];
    }
    return out;
  }
  return out;
}

export function loadSave(storage) {
  try { return migrateSave(storage.getItem(KEY)); } catch (e) { return emptySave(); }
}

export function storeSave(storage, data) {
  try { storage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
}

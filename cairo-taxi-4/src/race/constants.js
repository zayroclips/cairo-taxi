/* b408 (خطة كلود — المرحلة 0، الملحق A): كل أرقام السباق في مكان واحد.
   مفيش رقم سحري في أي ملف تاني. القيم دي نقطة البداية والـ tuning في المرحلة 3. */
export const RACE_CFG = Object.freeze({
  saveKey: 'ct4.race.v2',
  laps: 1, gateCount: 8,
  track: { minLen: 1600, maxLen: 2200, sampleStep: 4, defaultWidth: 9, seeds: 6 },
  parSpeed: 25,
  hardLimitMul: 2.0, dnfGraceSec: 25,
  count: { total: 4.2, tick: [0, 1, 2], go: 3.0, perfectWindow: 0.4, bogUntil: 2.0, bogMul: 0.6, bogSec: 0.6 },
  reset: { holdSec: 0.6, penaltySec: 3, maxManual: 3, maxAuto: 2, stuckKmh: 2, stuckSec: 8 },
  car: {
    mass: 1100, vmaxKmh: 145, vmaxTurboMul: 1.2, aMax: 5.0, turboAccMul: 1.45,
    brakeDecel: 9.5, handbrakeDecel: 3.0, engineBrake: 1.8,
    mu: 1.4, rearSlideMul: 0.75, rearRecover: 2.5, maxSlipDeg: 32, yawDamp: 3.5,
    steer: { baseDeg: 7, extraDeg: 27, decayKmh: 45 }, steerAssist: 0.25,
    throttleRamp: 0.18, brakeRamp: 0.08
  },
  turbo: { maxCharge: 1, drain: 0.25, regen: 0.045, gateBonus: 0.06, perfectStartBonus: 0.25, minActivate: 0.15,
           boostMultiplier: 1.45, rampUp: 0.15, rampDown: 0.5 },
  cam: { backMin: 6.2, backMax: 7.6, hMin: 2.4, hMax: 2.0, kPos: 9, kY: 6, kYaw: 5,
         fovMinDeg: 62, fovMaxDeg: 74, fovTurboAdd: 8, roll: 4, shake: { hi: 0.015, turbo: 0.045, hit: 0.12 } },
  rivals: {
    list: [
      { id: 'r1', name: 'عم حسن', color: '#3FA7FF', mul: 1.00 },
      { id: 'r2', name: 'الأسطى سيد', color: '#B66DFF', mul: 0.96 },
      { id: 'r3', name: 'ريّس نادر', color: '#19C3B1', mul: 0.92 }
    ],
    difficulty: { easy: { speed: [0.82, 0.88], skill: 0.55, mult: 0.8 },
                  normal: { speed: [0.90, 0.96], skill: 0.75, mult: 1.0 },
                  hard: { speed: [0.97, 1.03], skill: 0.92, mult: 1.35 } },
    rubber: { max: 0.12, rangeM: 80, offLastM: 150 }, lanes: [-2.2, -0.7, 0.7, 2.2],
    mistakeEvery: [22, 40]
  },
  rewards: {
    pos: [150, 100, 70, 40], speedBonusMax: 60, speedPerSec: 2.5,
    clean: 20, perfectStart: 10, gates: { six: 15, eight: 30 }, overtake: 5, overtakeMax: 15, pb: 25, pbMinGapSec: 0.5,
    consolationPerGate: 3, consolationMax: 21, consolationPaidPerWindow: 2,
    medals: { bronze: 20, silver: 40, gold: 80, champion: 500 },
    /* b852 (المالك): الحد اليومي بقى ٥ بدل ٣ — ٣ كانت قاسية على لعبة بتتعلّم. */
    cap: { starts: 5, windowMs: 6 * 3600e3 },
    antiFarm: { step: 0.15, floor: 0.4, windowMs: 24 * 3600e3 },
    minRunPar: 0.5, suspiciousPar: 0.55
  },
  hud: { arabicDigits: true, ref: [844, 390], updateHz: { counters: 20, timer: 30, minimap: 10 } },
  fx: { speedLines: { n: 28, from: 70, to: 140, alpha: 0.35, turboAlpha: 0.6 },
        vignette: { from: 60, to: 150, max: 0.35 }, sparkle: { pool: 72, life: 0.6 } },
  perf: { lowAfterMs: 3000, lowFrameMs: 20, maxHudWrites: 12 }
});

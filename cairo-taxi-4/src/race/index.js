/* b408 (خطة كلود — المرحلة 0): الهيكل الفاضي. اللعبة لسه بتستخدم src/race.js القديم،
   والوضع الجديد هيتفتح بعلم ?race=2 في المراحل اللي بعد كده. */
export { RACE_CFG } from './constants.js';
export { bus } from './bus.js';
export { createRaceState, STATES, TABLE } from './state.js';
export { emptySave, migrateSave, loadSave, storeSave } from './save.js';

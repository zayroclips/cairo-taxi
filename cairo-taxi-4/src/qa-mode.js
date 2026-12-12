// Compile this to false in production; test saves never touch normal gameplay saves.
export const QA_MODE=__CT4_QA_BUILD__&&new URLSearchParams(location.search).get('qa')==='1';
export const saveKey=(key)=>QA_MODE?'ct4.qa.'+key:key;

// أي جولة بـ?qa=1 كانت بتسيب كومبو ومشاوير في حفظ اللاعب (ct4.eco.v1 · ct4.trips.v1)
// لأن التحمية كانت على المحفظة بس. بنعزل كل مفاتيح ct4.* في وضع الـQA مرة واحدة هنا،
// فمافيش وحدة تقدر تنسى تستخدم saveKey().
if (QA_MODE) {
  try {
    const P = 'ct4.';
    const Q = 'ct4.qa.';
    const map = (k) => (typeof k === 'string' && k.indexOf(P) === 0 && k.indexOf(Q) !== 0) ? Q + k.slice(P.length) : k;
    const ls = window.localStorage;
    const g = ls.getItem.bind(ls), st = ls.setItem.bind(ls), rm = ls.removeItem.bind(ls);
    ls.getItem = (k) => g(map(k));
    ls.setItem = (k, v) => st(map(k), v);
    ls.removeItem = (k) => rm(map(k));
  } catch (e) {}
}

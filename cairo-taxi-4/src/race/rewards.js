/* b421 (خطة كلود — ٩٫٧/٩٫٨): بوابة واحدة لصرف أي مكافأة سباق.
   الخطة بتسمي الاقتصاد economy.add، والكود الحقيقي فيه jobs.addMoney —
   فبنلفّ عليه هنا بدل ما نلمس الاقتصاد نفسه. */
export function commitReward(addMoney, total) {
  const amount = Math.max(0, Math.round(Number(total) || 0));
  if (!amount) return 0;
  try { addMoney(amount); } catch (e) { return 0; }
  return amount;
}

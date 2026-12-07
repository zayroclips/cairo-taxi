// يشغّل لعبة تاكسي القاهرة جوه صفحة الملف
import './three-global';
import './utils.js';
import './config.js';
import './save.js';
import './data.js';
import './audio.js';
import './weather.js';
import './map.js';
import './vehicles.js';
import './camera.js';
import './world.js';
import './traffic.js';
import './peds.js';
import './fx.js';
import './modules/rewards.js';
import './modules/challenges.js';
import './modules/missions.js';
import './modules/story.js';
import './game.js';
import './ui.js';
import './systems.js';
import './main.js';
import './upgrade.js';

declare global { interface Window { CT: any; THREE: any } }

export const GAME_HTML = "<canvas id=\"c\"></canvas>\n<div id=\"hud\" class=\"hidden\">\n  <div id=\"topbar\">\n    <div class=\"chip money\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"17\" height=\"17\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"2\" y=\"6\" width=\"20\" height=\"12\" rx=\"2.5\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M6 12h.01M18 12h.01\"/></svg><b id=\"vMoney\">0</b></div>\n    <div class=\"chip info\"><span id=\"vInfo\">—</span></div>\n    <div class=\"chip fuel\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"17\" height=\"17\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 21V5.5A2.5 2.5 0 016.5 3h3A2.5 2.5 0 0112 5.5V21\"/><path d=\"M2.5 21h11\"/><path d=\"M6.5 8h3\"/><path d=\"M12 10h3l3 3v5.5a2 2 0 11-4 0V15h-2\"/></svg><div class=\"bar\"><i id=\"vFuel\"></i></div></div>\n    <button class=\"chip\" id=\"btnPause\" aria-label=\"إيقاف مؤقت\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 6h16M4 12h16M4 18h16\"/></svg></button>\n  </div>\n  <div id=\"hSpeed\"><b id=\"vSpeed\">0</b><span class=\"unit\">كم/س</span><div class=\"sub\"><span id=\"vTurbo\">100</span><span id=\"vLvl\">1</span></div></div>\n  <div class=\"chip hidden\" id=\"hCombo\"></div>\n  <div class=\"chip hidden\" id=\"hTask\"></div>\n  <canvas id=\"mm\" width=\"150\" height=\"150\"></canvas>\n  <div id=\"spd\"><i></i><i></i><i></i><i></i><i></i><i></i></div>\n  <div id=\"prompt\" aria-live=\"polite\"></div><div id=\"msgs\" aria-live=\"polite\" aria-atomic=\"false\"><div class=\"toast\" id=\"msg\"></div><div class=\"toast\" id=\"msg2\"></div></div><div id=\"bubble\"></div><div id=\"siren\"></div>\n  <button class=\"btn hidden\" id=\"skip\" aria-label=\"تخطي\">تخطي</button>\n  <div id=\"touch\">\n    <span class=\"tb\" id=\"bl\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"26\" height=\"26\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M15 5l-7 7 7 7\"/></svg></span>\n    <span class=\"tb\" id=\"br\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"26\" height=\"26\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M9 5l7 7-7 7\"/></svg></span>\n    <span class=\"tb\" id=\"bb\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"4\"/><rect x=\"9\" y=\"9\" width=\"6\" height=\"6\" rx=\"1\" fill=\"currentColor\" stroke=\"none\"/></svg></span>\n    <span class=\"tb\" id=\"bg\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"26\" height=\"26\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 20V5\"/><path d=\"M6 11l6-6 6 6\"/></svg></span>\n    <span class=\"tb\" id=\"bh\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 15c2.5-6 4.5 6 7 0s4.5 6 7 0\"/><path d=\"M3 9h4M17 9h4\"/></svg></span>\n    <span class=\"tb\" id=\"bt\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M13 2.5L5 14h6l-1 7.5L19 10h-6z\"/></svg></span>\n    <span class=\"tb\" id=\"bk\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 10v4h3l6 4V6L7 10H4z\"/><path d=\"M16.5 9a4.5 4.5 0 010 6\"/></svg></span>\n    <span class=\"tb\" id=\"bd\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"8\" width=\"18\" height=\"12\" rx=\"2.5\"/><path d=\"M7 8l12-4\"/><circle cx=\"8\" cy=\"14\" r=\"2\"/><path d=\"M14 12.5h4M14 16h4\"/></svg></span>\n  </div>\n</div>\n<div id=\"screens\" class=\"hidden\"></div>\n<div id=\"rotate\" class=\"hidden\">\n  <div class=\"rot\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"64\" height=\"64\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"6\" y=\"2\" width=\"12\" height=\"20\" rx=\"3\"/><path d=\"M10.5 18.5h3\"/></svg></div>\n  <h2>لفّ الموبايل بالعرض</h2>\n  <p>اللعبة أوسع وأحلى بالعرض</p>\n  <button class=\"btn primary\" id=\"rotGo\" aria-label=\"العب طولي على أي حال\">العب طولي على أي حال</button>\n</div>\n<div id=\"snd\" class=\"hidden\">دوس على الشاشة عشان الصوت</div>\n<div id=\"boot\"><div class=\"logo\"><svg class=\"i \" viewBox=\"0 0 24 24\" width=\"72\" height=\"72\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 13l2-5h14l2 5v5H3z\"/><circle cx=\"7\" cy=\"18.2\" r=\"1.6\"/><circle cx=\"17\" cy=\"18.2\" r=\"1.6\"/><path d=\"M8.5 8v-1h7v1\"/></svg></div><h1>تاكسي القاهرة</h1><p id=\"bootMsg\">جاري التحميل…</p><div class=\"bar\"><i id=\"bootBar\"></i></div></div>";

export function startGame() {
    const CT = (window as any).CT;
    if (!CT) { console.error('CT missing'); return; }
    try { CT.boot(); } catch (e) { console.error('boot failed', e); }
}

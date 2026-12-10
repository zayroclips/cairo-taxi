// بتخلي three متاح كـ global قبل تحميل ملفات اللعبة
import * as T from './three.min.js';
const THREE = (T as any).default || T;
(window as any).THREE = (window as any).THREE || THREE;
export default THREE;

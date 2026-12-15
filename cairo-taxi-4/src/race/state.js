/* b408 (خطة كلود — المرحلة 0): آلة حالة السباق، الجدول من 3.2 حرفيًا.
   send() بيرجع true لو الانتقال مسموح، وfalse من غير أي exception. */
import { bus } from './bus.js';

export const STATES = Object.freeze([
  'idle', 'prep', 'brief', 'count', 'run', 'paused', 'finish', 'done', 'fail', 'aborted', 'error'
]);

/* الجدول: من → الحدث → إلى. أي (من، حدث) مش موجود هنا = مرفوض. */
export const TABLE = Object.freeze({
  idle:    { START_REQUEST: 'prep' },
  prep:    { PREP_OK: 'brief', PREP_FAIL: 'error', TIMEOUT: 'error' },
  brief:   { GO_PRESSED: 'count', CANCEL: 'aborted' },
  count:   { COUNT_DONE: 'run', CANCEL: 'paused', VISIBILITY_HIDDEN: 'paused' },
  run:     {
    GATE_PASSED: 'run', FINISH_LINE: 'finish', HARD_TIMEOUT: 'fail',
    RIVAL_FINISHED_GRACE_EXPIRED: 'fail', RESET_LIMIT: 'fail',
    PAUSE: 'paused', VISIBILITY_HIDDEN: 'paused', CONTEXT_LOST: 'paused', ABORT: 'aborted'
  },
  paused:  { RESUME: 'run', ABORT: 'aborted', TIMEOUT: 'aborted' },
  finish:  { ALL_FINISHED: 'done', FINISH_TIMEOUT: 'done' },
  done:    { RETRY: 'prep', EXIT: 'idle' },
  fail:    { RETRY: 'prep', EXIT: 'idle' },
  aborted: { EXIT: 'idle' },
  error:   { EXIT: 'idle' }
});

export function createRaceState(opts = {}) {
  let current = 'idle';
  const canStart = typeof opts.canStart === 'function' ? opts.canStart : () => true;
  const now = typeof opts.now === 'function' ? opts.now : () => Date.now();

  function send(event, payload) {
    if (typeof event !== 'string' || !event) return false;
    /* ERROR من أي حالة → error (الجدول بيقول «أي حالة»). */
    if (event === 'ERROR') {
      if (current === 'error') return false;
      return go('error', event, payload);
    }
    const row = TABLE[current];
    const next = row && row[event];
    if (!next) return false;
    /* شرط 3.2: START_REQUEST من idle بيتبني على rewards.canStart. */
    if (current === 'idle' && event === 'START_REQUEST' && !canStart(now())) {
      bus.emit('race:cooldown', { at: now() });
      return false;
    }
    return go(next, event, payload);
  }

  function go(next, event, payload) {
    const from = current;
    current = next;
    bus.emit('race:state', { from, to: next, event, payload: payload ?? null, at: now() });
    return true;
  }

  return {
    state: () => current,
    send,
    reset() { current = 'idle'; }
  };
}

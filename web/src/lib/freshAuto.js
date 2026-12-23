// Remembers that the user has just chosen "ให้ระบบจัดการ" in the question dialog (not a saved choice),
// so SystemNotices can answer with a result dialog instead of a small notice.
const windowMs = 20000;
let chosenAt = 0;

export const markFreshAuto = () => { chosenAt = Date.now(); };
export const clearFreshAuto = () => { chosenAt = 0; };

/** True once per fresh choice, while the write it started is still likely to be the one announcing. */
export function consumeFreshAuto() {
  const fresh = chosenAt > 0 && Date.now() - chosenAt < windowMs;
  chosenAt = 0;
  return fresh;
}

// The result dialog undoes things itself and says so in the dialog, so that write needs no notice of its own.
let muted = false;
export const muteNextEvent = (on) => { muted = on; };
export const consumeMuted = () => { const was = muted; muted = false; return was; };

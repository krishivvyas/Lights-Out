/** Short vibrations on supporting phones (navigator.vibrate). No-ops elsewhere. */
let enabled = true;
export function setHaptics(on: boolean) { enabled = on; }
export function buzz(pattern: number | number[]) {
  if (!enabled || typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  try { navigator.vibrate(pattern); } catch { /* some browsers throw without a user gesture */ }
}

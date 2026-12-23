/** Keyboard + floating touch joystick. Produces a normalized move vector (screen-up = -y). */

export interface InputCallbacks {
  onAction?: () => void;
  onSecondary?: () => void;
  /** class power (Q) */
  onPower?: () => void;
  onEmote?: (i: number) => void;
  /** push-to-talk key */
  onTalk?: (on: boolean) => void;
}

export class Input {
  private keys = new Set<string>();
  /** the on-screen Sprint button is held */
  sprintButton = false;
  private joy = { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 };
  private base: HTMLDivElement;
  private knob: HTMLDivElement;
  private cleanups: (() => void)[] = [];
  private readonly radius = 56;

  constructor(surface: HTMLElement, private cb: InputCallbacks = {}) {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (k === " ") this.cb.onAction?.();
      if (k === "v") this.cb.onTalk?.(true);
      if (k === "e") this.cb.onSecondary?.();
      if (k === "q") this.cb.onPower?.();
      // the physical key, so emotes still work while Shift (sprint) is held
      const digit = /^Digit([1-4])$/.exec(e.code)?.[1] ?? (k >= "1" && k <= "4" && k.length === 1 ? k : null);
      if (digit) this.cb.onEmote?.(Number(digit) - 1);
    };
    const onKeyUp = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); this.keys.delete(k); if (k === "v") this.cb.onTalk?.(false); };
    const clear = () => { this.keys.clear(); this.sprintButton = false; this.cb.onTalk?.(false); this.endJoy(); };
    const onVis = () => { if (document.hidden) clear(); };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", onVis);
    this.cleanups.push(() => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", onVis);
    });

    // joystick visuals
    this.base = document.createElement("div");
    this.knob = document.createElement("div");
    this.base.className = "joy-base";
    this.knob.className = "joy-knob";
    this.base.appendChild(this.knob);
    this.base.style.display = "none";
    surface.appendChild(this.base);

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        if (e.button === 0) this.cb.onAction?.();
        if (e.button === 2) this.cb.onSecondary?.();
        return;
      }
      if (this.joy.active) return;
      const rect = surface.getBoundingClientRect();
      if (e.clientX - rect.left > rect.width * 0.55) return; // right side is for buttons
      this.joy = { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
      this.base.style.display = "block";
      this.base.style.left = e.clientX - rect.left + "px";
      this.base.style.top = e.clientY - rect.top + "px";
      this.knob.style.transform = "translate(-50%,-50%)";
    };
    const onMove = (e: PointerEvent) => {
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy;
      const len = Math.hypot(dx, dy);
      if (len > this.radius) { dx = (dx / len) * this.radius; dy = (dy / len) * this.radius; }
      this.joy.x = dx / this.radius;
      this.joy.y = dy / this.radius;
      this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    };
    const onUp = (e: PointerEvent) => { if (e.pointerId === this.joy.id) this.endJoy(); };
    const noCtx = (e: Event) => e.preventDefault();
    const noScroll = (e: TouchEvent) => e.preventDefault();
    surface.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    surface.addEventListener("contextmenu", noCtx);
    surface.addEventListener("touchstart", noScroll, { passive: false });
    surface.addEventListener("touchmove", noScroll, { passive: false });
    this.cleanups.push(() => {
      surface.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      surface.removeEventListener("contextmenu", noCtx);
      surface.removeEventListener("touchstart", noScroll);
      surface.removeEventListener("touchmove", noScroll);
      this.base.remove();
    });
  }

  private endJoy() {
    this.joy.active = false;
    this.joy.id = -1;
    this.joy.x = this.joy.y = 0;
    this.base.style.display = "none";
  }

  /** Holding Shift or the Sprint button. */
  sprint(): boolean { return this.sprintButton || this.keys.has("shift"); }

  /** Normalized move vector, length ≤ 1. Small joystick deflections are ignored. */
  vector(): { x: number; y: number } {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has("a") || k.has("arrowleft")) x -= 1;
    if (k.has("d") || k.has("arrowright")) x += 1;
    if (k.has("w") || k.has("arrowup")) y -= 1;
    if (k.has("s") || k.has("arrowdown")) y += 1;
    if (this.joy.active) { x += this.joy.x; y += this.joy.y; }
    const len = Math.hypot(x, y);
    if (len < 0.18) return { x: 0, y: 0 };
    if (len > 1) { x /= len; y /= len; }
    return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
  }

  dispose() {
    for (const c of this.cleanups) c();
    this.cleanups = [];
  }
}

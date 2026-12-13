/** Small things that make the game nicer on a phone: keep the screen awake, and suggest landscape + full screen. */
import { useEffect, useState, useSyncExternalStore } from "react";
import { S } from "./strings";

type WakeSentinel = { release(): Promise<void> };
type WakeNav = Navigator & { wakeLock?: { request(type: "screen"): Promise<WakeSentinel> } };

/** The screen must not dim in the middle of a round: nobody touches it while hiding. */
export function useWakeLock() {
  useEffect(() => {
    const nav = navigator as WakeNav;
    if (!nav.wakeLock) return;
    let lock: WakeSentinel | null = null, alive = true;
    const take = () => {
      if (document.hidden || lock) return;
      nav.wakeLock!.request("screen").then((l) => { if (alive) lock = l; else void l.release(); }).catch(() => { /* battery saver, or not allowed */ });
    };
    // the browser drops the lock whenever the tab is hidden
    const onVis = () => { if (document.hidden) lock = null; else take(); };
    take();
    document.addEventListener("visibilitychange", onVis);
    return () => { alive = false; document.removeEventListener("visibilitychange", onVis); void lock?.release().catch(() => {}); };
  }, []);
}

const tall = matchMedia("(orientation: portrait) and (max-width: 600px) and (pointer: coarse)");
const usePortraitPhone = () => useSyncExternalStore((f) => { tall.addEventListener("change", f); return () => tall.removeEventListener("change", f); }, () => tall.matches);
const KEY = "lo.sideways";

/** A one-line hint on portrait phones. Full screen only where the browser allows it (not on iPhone). */
export function PhoneHelp() {
  const portrait = usePortraitPhone();
  const [shown, setShown] = useState(() => { try { return !sessionStorage.getItem(KEY); } catch { return true; } });
  useEffect(() => {
    if (!portrait || !shown) return;
    const t = setTimeout(() => close(), 9000);
    return () => clearTimeout(t);
  });
  if (!portrait || !shown) return null;
  const close = () => { setShown(false); try { sessionStorage.setItem(KEY, "1"); } catch { /* private mode */ } };
  const full = async () => {
    try {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape");
    } catch { /* not allowed here: the hint is enough */ }
    close();
  };
  return (
    <div className="phone-help paper notice-pop" role="status">
      <span className="phone-turn" aria-hidden>📱</span>
      <span className="flex-1">{S.turnSideways}</span>
      {document.fullscreenEnabled && <button className="menu-btn btn-yellow !min-h-11 !px-3 !py-1 text-sm" onClick={full}>{S.fullscreen}</button>}
      <button className="hud-btn text-white" onClick={close} aria-label={S.gotIt}>✕</button>
    </div>
  );
}

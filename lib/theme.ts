/**
 * Light, dark or follow the system.
 *
 * "system" is the default and stores nothing: the page then follows the OS
 * through `prefers-color-scheme`, including when it changes at sunset. An
 * explicit choice is saved on this device and written to <html data-theme>,
 * which the tokens in globals.css read. The choice is per device on purpose:
 * people often want dark on the phone they preach from and light at a desk.
 */
export type ThemePreference = "system" | "light" | "dark";

export const THEME_STORAGE_KEY = "scholia:theme";

const listeners = new Set<() => void>();

/**
 * Runs inline in <head> before the first paint, so a saved dark theme never
 * flashes light (and the reverse). Kept tiny and dependency-free because it is
 * inlined as a string.
 */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export function readThemePreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

export function setThemePreference(preference: ThemePreference) {
  const root = document.documentElement;
  try {
    if (preference === "system") window.localStorage.removeItem(THEME_STORAGE_KEY);
    else window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Private mode or blocked storage: the choice still applies to this visit.
  }
  if (preference === "system") delete root.dataset.theme;
  else root.dataset.theme = preference;
  listeners.forEach((listener) => listener());
}

/** Whether the page is showing dark right now, whatever the reason. */
export function isDarkNow(): boolean {
  if (typeof window === "undefined") return false;
  const explicit = document.documentElement.dataset.theme;
  if (explicit === "dark") return true;
  if (explicit === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** For useSyncExternalStore: changes here, in another tab, or in the OS. */
export function subscribeTheme(onChange: () => void) {
  listeners.add(onChange);
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    const next = readThemePreference();
    if (next === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next;
    onChange();
  };
  media.addEventListener("change", onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    media.removeEventListener("change", onChange);
    window.removeEventListener("storage", onStorage);
  };
}

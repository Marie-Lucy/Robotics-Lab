/**
 * localStorage helpers. Storage can be missing or throw (private mode,
 * blocked site data), so every access is wrapped and the app works without it.
 */
const PREFIX = "robotics-lab:";

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: progress just isn't kept */
  }
}

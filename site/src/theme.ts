export type ThemePreference = "light" | "dark" | "system";

const storageKey = "react-fit-list-theme";
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();

function parseTheme(value: string | null | undefined): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}

export function getTheme(): ThemePreference {
  return parseTheme(document.documentElement.dataset.themePreference);
}

export function getResolvedTheme(): "light" | "dark" {
  const preference = getTheme();
  return preference === "system" ? (systemTheme.matches ? "dark" : "light") : preference;
}

function applyTheme(preference: ThemePreference) {
  document.documentElement.dataset.themePreference = preference;
  document.documentElement.dataset.theme = getResolvedTheme();
  for (const listener of listeners) listener();
}

export function setTheme(preference: ThemePreference) {
  applyTheme(preference);
  try {
    localStorage.setItem(storageKey, preference);
  } catch {
    // Theme switching still works when storage is unavailable.
  }
}

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

systemTheme.addEventListener("change", () => {
  if (getTheme() === "system") applyTheme("system");
});

window.addEventListener("storage", (event) => {
  if (event.key === storageKey || event.key === null) applyTheme(parseTheme(event.newValue));
});

applyTheme(getTheme());

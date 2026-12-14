import { useSyncExternalStore } from "react";

import type { IconType } from "react-icons";
import { FaDesktop, FaMoon, FaSun } from "react-icons/fa";

import { type ThemePreference, getTheme, setTheme, subscribeTheme } from "./theme";

type ThemeOption = {
  value: ThemePreference;
  label: string;
  Icon: IconType;
};

const options: readonly ThemeOption[] = [
  { value: "light", label: "Light", Icon: FaSun },
  { value: "dark", label: "Dark", Icon: FaMoon },
  { value: "system", label: "System", Icon: FaDesktop },
];

export function ThemeSwitcher() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);

  return (
    <div className="theme-switcher" role="group" aria-label="Color theme">
      {options.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-label={`${label} theme`}
          aria-pressed={theme === value}
          title={label}
          onClick={() => setTheme(value)}
        >
          <Icon aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

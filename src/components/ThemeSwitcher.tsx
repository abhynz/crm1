import { useEffect, useState } from "react";
import { applyTheme, getPreferredTheme, type Theme } from "../theme";

export function ThemeSwitcher() {
  const [theme, setTheme] = useState<Theme>(() => getPreferredTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  function select(next: Theme) {
    setTheme(next);
  }

  return (
    <div
      className="theme-switcher"
      role="group"
      aria-label="Color theme"
    >
      <button
        type="button"
        className={`theme-switcher-btn${theme === "light" ? " is-active" : ""}`}
        onClick={() => select("light")}
        aria-pressed={theme === "light"}
      >
        Light
      </button>
      <button
        type="button"
        className={`theme-switcher-btn${theme === "dark" ? " is-active" : ""}`}
        onClick={() => select("dark")}
        aria-pressed={theme === "dark"}
      >
        Dark
      </button>
    </div>
  );
}
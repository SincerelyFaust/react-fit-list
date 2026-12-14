import { createRoot } from "react-dom/client";

import "./docs-interactions";

import { ProjectLinks } from "./ProjectLinks";
import { ThemeSwitcher } from "./ThemeSwitcher";

const themeSwitcher = document.getElementById("theme-switcher");

if (themeSwitcher) {
  createRoot(themeSwitcher).render(<ThemeSwitcher />);
}

const projectLinks = document.getElementById("project-links");

if (projectLinks) {
  createRoot(projectLinks).render(<ProjectLinks page="docs" />);
}

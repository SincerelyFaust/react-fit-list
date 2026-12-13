import { createRoot } from "react-dom/client";

import "./docs-interactions";

import { ProjectLinks } from "./ProjectLinks";

const projectLinks = document.getElementById("project-links");

if (projectLinks) {
  createRoot(projectLinks).render(<ProjectLinks page="docs" />);
}

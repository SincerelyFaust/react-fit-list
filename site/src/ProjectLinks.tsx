import { FaBook, FaDesktop, FaGithub } from "react-icons/fa";
import { SiNpm } from "react-icons/si";

const githubUrl = "https://github.com/SincerelyFaust/react-fit-list?tab=readme-ov-file";
const npmUrl = "https://www.npmjs.com/package/react-fit-list";

export function ProjectLinks({ page }: { page: "demo" | "docs" }) {
  const isDocs = page === "docs";

  return (
    <nav className="hero-actions" aria-label="Project links">
      <a className="link-pill" href={`${import.meta.env.BASE_URL}${isDocs ? "" : "docs/"}`}>
        {isDocs ? <FaDesktop aria-hidden="true" /> : <FaBook aria-hidden="true" />}
        <span>{isDocs ? "Live demo" : "Docs"}</span>
      </a>
      <a className="link-pill" href={npmUrl} target="_blank" rel="noreferrer">
        <SiNpm aria-hidden="true" />
        <span>NPM</span>
      </a>
      <a className="link-pill" href={githubUrl} target="_blank" rel="noreferrer">
        <FaGithub aria-hidden="true" />
        <span>GitHub</span>
      </a>
    </nav>
  );
}

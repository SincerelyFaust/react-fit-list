const copyIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>`;
const checkIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>`;

const copyStatus = document.createElement("div");
copyStatus.className = "docs-sr-only";
copyStatus.setAttribute("role", "status");
document.body.append(copyStatus);

function addCopyButton(toolbar: HTMLElement, code: HTMLElement) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "docs-copy";
  button.innerHTML = `${copyIcon}<span>Copy</span>`;
  button.setAttribute("aria-label", "Copy code");
  toolbar.append(button);

  let resetTimer: number | undefined;
  const reset = () => {
    window.clearTimeout(resetTimer);
    button.innerHTML = `${copyIcon}<span>Copy</span>`;
    button.setAttribute("aria-label", "Copy code");
    delete button.dataset.copied;
  };

  button.addEventListener("click", async () => {
    reset();
    button.disabled = true;
    try {
      await navigator.clipboard.writeText(code.textContent ?? "");
      button.innerHTML = `${checkIcon}<span>Copied</span>`;
      button.setAttribute("aria-label", "Copied code");
      button.dataset.copied = "true";
      copyStatus.textContent = "Code copied to clipboard.";
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(code);
      selection?.removeAllRanges();
      selection?.addRange(range);
      button.innerHTML = `${copyIcon}<span>Selected</span>`;
      copyStatus.textContent = "Clipboard unavailable. Code selected for manual copying.";
    } finally {
      button.disabled = false;
      resetTimer = window.setTimeout(reset, 2200);
    }
  });

  return reset;
}

for (const pre of document.querySelectorAll<HTMLPreElement>(".docs-content pre")) {
  const code = pre.querySelector("code");
  if (!code) continue;

  const existing = pre.closest<HTMLElement>(".docs-code");
  const wrapper = existing ?? document.createElement("div");
  wrapper.className = "docs-code";

  let toolbar = wrapper.querySelector<HTMLElement>(".docs-code-toolbar");
  if (!toolbar) {
    toolbar = document.createElement("div");
    toolbar.className = "docs-code-toolbar";
    const label = document.createElement("span");
    label.className = "code-label";
    label.textContent = pre.closest("#development")
      ? "Terminal"
      : code.textContent?.startsWith("type ") || pre.closest("#hook-api")
        ? "TypeScript"
        : "TSX";
    toolbar.append(label);
    pre.before(wrapper);
    wrapper.append(toolbar, pre);
  }

  pre.tabIndex = 0;
  pre.setAttribute("aria-label", "Code example");
  const reset = addCopyButton(toolbar, code);

  const switcher = wrapper.querySelector<HTMLElement>(".package-switcher");
  if (!switcher) continue;

  switcher.hidden = false;
  wrapper.querySelector("[data-install-label]")?.remove();
  const buttons = switcher.querySelectorAll<HTMLButtonElement>("button[data-command]");
  for (const button of buttons) {
    button.addEventListener("click", () => {
      code.textContent = button.dataset.command ?? "";
      for (const option of buttons) {
        option.setAttribute("aria-pressed", String(option === button));
      }
      reset();
    });
  }
}

const sectionLinks = document.querySelectorAll<HTMLAnchorElement>(".docs-nav a");

function updateCurrentSection() {
  const sections = document.querySelectorAll<HTMLElement>(".docs-content section[id]");
  let current = sections[0]?.id;
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= 100) current = section.id;
  }

  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
    current = sections[sections.length - 1]?.id;
  }

  for (const link of sectionLinks) {
    if (link.hash === `#${current}`) {
      link.setAttribute("aria-current", "location");
    } else {
      link.removeAttribute("aria-current");
    }
  }
}

let scheduled = false;
function scheduleSectionUpdate() {
  if (scheduled) return;
  scheduled = true;
  window.requestAnimationFrame(() => {
    scheduled = false;
    updateCurrentSection();
  });
}

window.addEventListener("scroll", scheduleSectionUpdate, { passive: true });
window.addEventListener("resize", scheduleSectionUpdate);
window.addEventListener("hashchange", scheduleSectionUpdate);
scheduleSectionUpdate();

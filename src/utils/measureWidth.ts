function readPixels(value: string) {
  if (!value.endsWith("px")) return undefined;
  const width = Number.parseFloat(value);
  return Number.isFinite(width) && width >= 0 ? width : undefined;
}

function getBoxWidths(style: CSSStyleDeclaration | undefined) {
  if (!style || style.display === "inline") return undefined;

  const width = readPixels(style.width ?? "");
  const paddingLeft = readPixels(style.paddingLeft || "0px");
  const paddingRight = readPixels(style.paddingRight || "0px");
  const borderLeft = readPixels(style.borderLeftWidth || "0px");
  const borderRight = readPixels(style.borderRightWidth || "0px");

  if (
    width === undefined ||
    paddingLeft === undefined ||
    paddingRight === undefined ||
    borderLeft === undefined ||
    borderRight === undefined
  ) {
    return undefined;
  }

  const padding = paddingLeft + paddingRight;
  const border = borderLeft + borderRight;
  const borderBox =
    style.boxSizing === "border-box" ? Math.max(width, padding + border) : width + padding + border;

  return { borderBox, paddingBox: borderBox - border };
}

// CSS layout widths retain fractional pixels without including visual transforms.
// Keep the DOM measurement if CSS cannot resolve the width or the boxes disagree
// (for example, when a scrollbar takes up part of the container's padding box).
function refineWidth(integerWidth: number, cssWidth: number | undefined) {
  return integerWidth > 0 && cssWidth !== undefined && Math.round(cssWidth) === integerWidth
    ? cssWidth
    : integerWidth;
}

export function measureBorderBoxWidth(node: HTMLElement) {
  const width = node.offsetWidth;
  if (!width) return width;

  const style = node.ownerDocument.defaultView?.getComputedStyle(node);
  return refineWidth(width, getBoxWidths(style)?.borderBox);
}

export function measureContainerContentWidth(node: HTMLDivElement, clientWidth: number) {
  const style = node.ownerDocument.defaultView?.getComputedStyle(node);
  const horizontalPadding =
    (parseFloat(style?.paddingLeft ?? "") || 0) + (parseFloat(style?.paddingRight ?? "") || 0);
  const paddingBox = refineWidth(clientWidth, getBoxWidths(style)?.paddingBox);

  return Math.max(0, paddingBox - horizontalPadding);
}

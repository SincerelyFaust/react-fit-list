// @vitest-environment node
import { renderToString } from "react-dom/server";

import { describe, expect, it } from "vitest";

import { FitList } from "../components/FitList";
import type { FitListProps } from "../types";

const props: FitListProps<string> = {
  items: ["A", "B", "C"],
  getItemKey: (item) => item,
  renderItem: (item) => <span>{item}</span>,
  itemProps: (item) => ({ id: `visible-${item}` }),
};

describe("FitList server rendering", () => {
  it("renders all items before measurement when no maximum is provided", () => {
    const html = renderToString(<FitList {...props} />);

    expect(html).toContain('id="visible-A"');
    expect(html).toContain('id="visible-B"');
    expect(html).toContain('id="visible-C"');
    expect(html).not.toContain('aria-label="Show 1 more item"');
    expect(html).not.toContain('aria-label="Show 2 more items"');
    expect(html).not.toContain('aria-label="Show 3 more items"');
  });

  it("respects the maximum and trimming direction before measurement", () => {
    const html = renderToString(<FitList {...props} maxVisibleItems={1} trimFrom="start" />);

    expect(html).not.toContain('id="visible-A"');
    expect(html).not.toContain('id="visible-B"');
    expect(html).toContain('id="visible-C"');
    expect(html).toContain('aria-label="Show 2 more items"');
  });

  it("omits hidden item copies in estimated mode before hydration", () => {
    const html = renderToString(
      <FitList {...props} measurementMode="estimated" maxVisibleItems={1} sizerClassName="sizer" />,
    );

    expect(html).toContain('id="visible-A"');
    expect(html).not.toContain(">B<");
    expect(html).not.toContain(">C<");
    expect(html).not.toContain('class="sizer"');
    expect(html).toContain('aria-label="Show 2 more items"');
    expect(html).toContain('tabindex="-1"');
  });

  it("renders all items while open but keeps the closed overflow available", () => {
    const html = renderToString(<FitList {...props} maxVisibleItems={0} defaultOpen />);

    expect(html).toContain('id="visible-A"');
    expect(html).toContain('id="visible-B"');
    expect(html).toContain('id="visible-C"');
    expect(html).toContain('aria-label="Show fewer items"');
    expect(html).toContain('aria-expanded="true"');
  });
});

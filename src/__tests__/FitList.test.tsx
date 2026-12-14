import React from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { FitList } from "../components/FitList";
import type { DisclosurePlacement, FitListProps } from "../types";

const originalClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get() {
      return 220;
    },
  });
});

afterAll(() => {
  if (originalClientWidth) {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", originalClientWidth);
    return;
  }

  Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("FitList", () => {
  it("renders all items", () => {
    render(
      <FitList
        items={["Security", "Startups"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={80}
        reserveDisclosureSpace={false}
      />,
    );

    expect(screen.getAllByText("Security").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Startups").length).toBeGreaterThan(0);
  });

  it("renders the empty fallback when there are no items", () => {
    render(
      <FitList
        items={[] as string[]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        emptyFallback={<span>—</span>}
      />,
    );

    expect(screen.getByText("—")).toBeTruthy();
  });

  it("keeps the disclosure at the row end by default", () => {
    const { container } = render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={80}
        disclosureWidth={40}
        trimFrom="start"
      />,
    );

    expect(container.firstElementChild?.textContent).toBe("CD+2");
  });

  it("lets the trailing disclosure sit next to the visible items", () => {
    const { container } = render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={80}
        disclosureWidth={40}
        trimFrom="end"
        disclosurePlacement="adjacent"
      />,
    );

    const root = container.firstElementChild as HTMLElement;
    const itemsRow = root.firstElementChild as HTMLElement;

    expect(root.textContent).toBe("AB+2");
    expect(itemsRow.style.flex).toBe("0 1 auto");
  });

  it("can place the disclosure next to the hidden segment", () => {
    const { container } = render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={80}
        disclosureWidth={40}
        trimFrom="start"
        disclosurePlacement="adjacent"
      />,
    );

    expect(container.firstElementChild?.textContent).toBe("+2CD");
  });

  it("honors maxVisibleItems before measuring available space", () => {
    const { container } = render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={20}
        disclosureWidth={40}
        maxVisibleItems={2}
      />,
    );

    expect(container.firstElementChild?.textContent).toBe("AB+2");
  });

  it("renders only the disclosure when padding leaves too little room for items", () => {
    const { container } = render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={80}
        disclosureWidth={40}
        rootProps={{ style: { paddingLeft: 100, paddingRight: 100 } }}
      />,
    );

    expect(container.firstElementChild?.textContent).toBe("+4");
    expect(screen.getByRole("button", { name: "Show 4 more items" })).toBeTruthy();
  });

  it("measures the default disclosure using a button with the same class", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains("disclosure")) {
        return this instanceof HTMLButtonElement ? 50 : 30;
      }
      return 0;
    });

    const { container } = render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={80}
        disclosureClassName="disclosure"
      />,
    );

    // Two items, two 8px gaps and a 50px button need 226px, not 206px.
    expect(container.firstElementChild?.textContent).toBe("A+3");
    const buttons = container.querySelectorAll("button");
    expect(buttons).toHaveLength(2);
    expect(buttons[1].className).toBe("disclosure");
    expect(buttons[1].tabIndex).toBe(-1);
    expect(buttons[1].closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  const disclosurePlacements: DisclosurePlacement[] = ["edge", "adjacent"];

  it.each(disclosurePlacements)(
    "removes the empty-list gap with %s placement and restores it when opened",
    (disclosurePlacement) => {
      const { container } = render(
        <FitList
          items={["A", "B", "C", "D"]}
          getItemKey={(item) => item}
          renderItem={(item) => <span>{item}</span>}
          measurementMode="estimated"
          estimateItemWidth={80}
          disclosureWidth={40}
          disclosurePlacement={disclosurePlacement}
          maxVisibleItems={0}
        />,
      );

      const root = container.firstElementChild;
      expect(root).toBeInstanceOf(HTMLElement);
      if (!(root instanceof HTMLElement)) throw new Error("Missing FitList root");
      expect(root.children).toHaveLength(2);
      expect(root.style.gap).toBe("0px");
      expect(root.textContent).toBe("+4");

      fireEvent.click(screen.getByRole("button", { name: "Show 4 more items" }));
      expect(root.style.gap).toBe("8px");
      expect(root.textContent).toBe("ABCDShow less");
    },
  );

  it("keeps the disclosure available after opening so the list can close again", () => {
    render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={80}
        disclosureWidth={40}
      />,
    );

    const button = screen.getByRole("button", { name: "Show 2 more items" });
    fireEvent.click(button);

    expect(screen.getByRole("button", { name: "Show fewer items" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Show fewer items" }));

    expect(screen.getByRole("button", { name: "Show 2 more items" })).toBeTruthy();
  });

  it("passes root, list, item, and disclosure wrapper props through", () => {
    render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={80}
        disclosureWidth={40}
        rootProps={{ role: "list", "aria-label": "Tags" }}
        listProps={{ title: "fit-list-items" }}
        itemProps={{ role: "listitem" }}
        disclosureWrapperProps={{ title: "fit-list-disclosure" }}
      />,
    );

    expect(screen.getByRole("list", { name: "Tags" })).toBeTruthy();
    expect(screen.getByTitle("fit-list-items")).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByTitle("fit-list-disclosure")).toBeTruthy();
  });

  it("includes itemProps sizing styles and classes when measuring actual items", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains("item") && this.classList.contains("sized")
        ? parseFloat(this.style.width) || 0
        : 0;
    });

    const { container } = render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        itemClassName="item"
        itemProps={(item, index) => ({
          className: `sized item-${index}`,
          style: { width: 80 },
          id: `item-${item}`,
          role: "listitem",
        })}
        disclosureWidth={40}
      />,
    );

    expect(container.firstElementChild?.textContent).toBe("AB+2");
    const measurementItems = Array.from(container.querySelectorAll("span")).filter((node) =>
      node.classList.contains("item"),
    );
    expect(measurementItems).toHaveLength(4);
    measurementItems.forEach((node, index) => {
      expect(node.classList.contains(`item-${index}`)).toBe(true);
      expect(node.style.width).toBe("80px");
      expect(node.hasAttribute("id")).toBe(false);
      expect(node.hasAttribute("role")).toBe(false);
    });
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(container.querySelectorAll('[id="item-A"]')).toHaveLength(1);
  });

  it("keeps sizerClassName as an explicit measurement class override", () => {
    const { container } = render(
      <FitList
        items={["A", "B"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        itemClassName="item"
        sizerClassName="sizer"
        itemProps={{ className: "sized", style: { paddingLeft: 12 } }}
        disclosureWidth={40}
      />,
    );

    const measurementItems = Array.from(container.querySelectorAll("span")).filter((node) =>
      node.classList.contains("sizer"),
    );
    expect(measurementItems).toHaveLength(2);
    measurementItems.forEach((node) => {
      expect(node.className).toBe("sizer");
      expect(node.style.paddingLeft).toBe("12px");
    });
  });

  it("reserves the specified fixed width without mounting a custom disclosure", () => {
    const props: FitListProps<string> = {
      items: ["A", "B"],
      getItemKey: (item) => item,
      renderItem: (item) => <span>{item}</span>,
      renderDisclosure: ({ hiddenCount }) => <button type="button">More {hiddenCount}</button>,
      measurementMode: "estimated",
      estimateItemWidth: 60,
      reserveDisclosureSpace: true,
      disclosureWidth: 70,
      disclosureWrapperProps: { title: "reserved" },
    };
    const { container, rerender } = render(<FitList {...props} />);

    const wrapper = screen.getByTitle("reserved");
    expect(wrapper.style.width).toBe("70px");
    expect(wrapper.style.boxSizing).toBe("border-box");
    expect(wrapper.style.visibility).toBe("hidden");
    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(container.firstElementChild?.textContent).toBe("AB+0");

    rerender(<FitList {...props} items={["A", "B", "C", "D"]} />);

    expect(wrapper.style.width).toBe("");
    expect(wrapper.style.visibility).toBe("visible");
    expect(screen.getByRole("button", { name: "More 2" })).toBeTruthy();
  });

  it("uses the default disclosure button styles for automatically reserved space", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this instanceof HTMLButtonElement && this.classList.contains("disclosure") ? 50 : 0;
    });

    const { container } = render(
      <FitList
        items={["A", "B"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={60}
        reserveDisclosureSpace
        disclosureClassName="disclosure"
      />,
    );

    const placeholder = container.firstElementChild?.querySelector("button");
    expect(placeholder?.textContent).toBe("+0");
    expect(placeholder?.className).toBe("disclosure");
    expect(placeholder?.tabIndex).toBe(-1);
    expect(placeholder?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("uses a custom disclosure width measurement callback", () => {
    const { container } = render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        renderDisclosure={({ hiddenCount, toggleOpen }) => (
          <button type="button" onClick={toggleOpen}>
            Show {hiddenCount} more
          </button>
        )}
        measurementMode="estimated"
        estimateItemWidth={80}
        measureDisclosureWidth={(hiddenCount) => (hiddenCount > 1 ? 100 : 40)}
      />,
    );

    expect(container.firstElementChild?.textContent).toBe("AShow 3 more");
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { FitList } from "../components/FitList";
import type { DisclosurePlacement, FitListMeasurementMode, FitListProps } from "../types";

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
      <FitList<string>
        items={[]}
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

    const root = container.firstElementChild;
    if (!(root instanceof HTMLDivElement)) throw new Error("Expected a list root div");

    const itemsRow = root.firstElementChild;
    if (!(itemsRow instanceof HTMLDivElement)) throw new Error("Expected an items row div");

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
    const visibleButton = buttons[0];
    const measurementButton = buttons[1];
    if (!visibleButton || !measurementButton) throw new Error("Expected two disclosure buttons");
    expect(visibleButton.className).toBe("disclosure");
    expect(measurementButton.className).toBe("disclosure");
    expect(measurementButton.tabIndex).toBe(-1);
    expect(measurementButton.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("only measures potentially fitting built-in disclosure labels", () => {
    const measuredLabels: string[] = [];
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (!this.classList.contains("disclosure")) return 0;
      const label = this.textContent ?? "";
      measuredLabels.push(label);
      return label === "+8" ? 50 : 20;
    });

    const { container } = render(
      <FitList
        items={Array.from({ length: 10 }, (_, index) => String(index))}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={80}
        disclosureClassName="disclosure"
      />,
    );

    expect(container.firstElementChild?.textContent).toBe("0+9");
    expect([...new Set(measuredLabels)]).toEqual(["+8", "+9"]);
  });

  it("preserves consumer disclosure measurement calls for impossible candidates", () => {
    const measureDisclosureWidth = vi.fn((_hiddenCount: number) => 40);
    const { container } = render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        measurementMode="estimated"
        estimateItemWidth={80}
        measureDisclosureWidth={measureDisclosureWidth}
      />,
    );

    expect(container.firstElementChild?.textContent).toBe("AB+2");
    expect(measureDisclosureWidth.mock.calls.slice(0, 2)).toEqual([[1], [2]]);
  });

  const measurementModes: FitListMeasurementMode[] = ["actual", "estimated"];

  it.each(measurementModes)(
    "isolates the measurement tree from interaction in %s mode",
    (measurementMode) => {
      const { container } = render(
        <FitList
          items={["A", "B"]}
          getItemKey={(item) => item}
          renderItem={(item) => <button type="button">{item}</button>}
          measurementMode={measurementMode}
          estimateItemWidth={80}
          disclosureWidth={40}
          maxVisibleItems={1}
        />,
      );

      const measurementTree = container.querySelector('[aria-hidden="true"][inert]');
      expect(measurementTree).not.toBeNull();
      expect(measurementTree?.querySelectorAll("button")).toHaveLength(
        measurementMode === "actual" ? 3 : 1,
      );
      expect(screen.getByRole("button", { name: "A" }).closest("[inert]")).toBeNull();
      expect(screen.queryByRole("button", { name: "B" })).toBeNull();

      const disclosure = screen.getByRole("button", { name: "Show 1 more item" });
      expect(disclosure.closest("[inert]")).toBeNull();
      fireEvent.click(disclosure);
      expect(screen.getByRole("button", { name: "B" }).closest("[inert]")).toBeNull();
      expect(measurementTree?.hasAttribute("inert")).toBe(true);
    },
  );

  it("renders only visible items in estimated mode, including when opened and closed", () => {
    const renderItem = vi.fn((item: string) => <span>{item}</span>);
    render(
      <FitList
        items={["A", "B", "C"]}
        getItemKey={(item) => item}
        renderItem={renderItem}
        measurementMode="estimated"
        estimateItemWidth={80}
        disclosureWidth={40}
        maxVisibleItems={1}
        sizerClassName="sizer"
      />,
    );

    expect(screen.getAllByText("A")).toHaveLength(1);
    expect(screen.queryByText("B")).toBeNull();
    expect(screen.queryByText("C")).toBeNull();
    expect(renderItem.mock.calls.every(([item]) => item === "A")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Show 2 more items" }));
    expect(screen.getAllByText("A")).toHaveLength(1);
    expect(screen.getAllByText("B")).toHaveLength(1);
    expect(screen.getAllByText("C")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Show fewer items" }));
    expect(screen.getAllByText("A")).toHaveLength(1);
    expect(screen.queryByText("B")).toBeNull();
    expect(screen.queryByText("C")).toBeNull();
  });

  it("restores and removes measurement items when switching measurement modes", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains("sizer") ? 100 : 0;
    });

    const props: FitListProps<string> = {
      items: ["A", "B", "C", "D"],
      getItemKey: (item) => item,
      renderItem: (item) => <span>{item}</span>,
      estimateItemWidth: 80,
      disclosureWidth: 40,
      sizerClassName: "sizer",
    };
    const { container, rerender } = render(<FitList {...props} measurementMode="estimated" />);
    expect(container.firstElementChild?.textContent).toBe("AB+2");
    expect(container.querySelectorAll(".sizer")).toHaveLength(0);

    rerender(<FitList {...props} measurementMode="actual" />);
    expect(container.firstElementChild?.textContent).toBe("A+3");
    expect(container.querySelectorAll(".sizer")).toHaveLength(4);

    rerender(<FitList {...props} measurementMode="estimated" />);
    expect(container.firstElementChild?.textContent).toBe("AB+2");
    expect(container.querySelectorAll(".sizer")).toHaveLength(0);
  });

  it("uses fractional widths when measuring the built-in disclosure", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains("fractional-disclosure") ? 44 : 0;
    });

    const { container } = render(
      <>
        <style>{`
          .fractional-disclosure {
            box-sizing: border-box;
            width: 44.4px;
            padding: 0px;
            border: 0px solid;
          }
        `}</style>
        <FitList
          items={["A", "B", "C"]}
          getItemKey={(item) => item}
          renderItem={(item) => <span>{item}</span>}
          measurementMode="estimated"
          estimateItemWidth={80}
          disclosureClassName="fractional-disclosure"
          rootProps={{ id: "fractional-root" }}
        />
      </>,
    );

    // Two items, two gaps and the disclosure require 220.4px.
    expect(container.querySelector("#fractional-root")?.textContent).toBe("A+2");
    expect(screen.getByRole("button", { name: "Show 2 more items" })).toBeTruthy();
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

  it("recalculates using the actual custom disclosure when overflow first appears", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains("custom-disclosure") ? 100 : 0;
    });

    const { container } = render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        renderDisclosure={({ hiddenCount }) => <span>More {hiddenCount}</span>}
        disclosureWrapperProps={{ className: "custom-disclosure" }}
        disclosureClassName="default-only"
        measurementMode="estimated"
        estimateItemWidth={80}
      />,
    );

    expect(container.firstElementChild?.textContent).toBe("AMore 3");
    expect(container.querySelectorAll(".custom-disclosure")).toHaveLength(1);
    expect(container.querySelector(".default-only")).toBeNull();
    expect(container.querySelectorAll("button")).toHaveLength(0);
  });

  it("does not repeatedly refit automatic disclosures with alternating count-dependent widths", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (!this.classList.contains("custom-disclosure")) return 0;
      return this.textContent === "+2" ? 100 : 40;
    });

    const { container } = render(
      <FitList
        items={["A", "B", "C", "D"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        renderDisclosure={({ hiddenCount }) => <span>+{hiddenCount}</span>}
        disclosureWrapperProps={{ className: "custom-disclosure" }}
        measurementMode="estimated"
        estimateItemWidth={80}
      />,
    );

    expect(container.firstElementChild?.textContent).toBe("A+3");
  });

  it("uses the calculated callback width for the reserved disclosure placeholder", () => {
    const props: FitListProps<string> = {
      items: ["A", "B"],
      getItemKey: (item) => item,
      renderItem: (item) => <span>{item}</span>,
      renderDisclosure: ({ hiddenCount }) => <span>More {hiddenCount}</span>,
      measurementMode: "estimated",
      estimateItemWidth: 60,
      reserveDisclosureSpace: true,
      measureDisclosureWidth: (hiddenCount) => (hiddenCount === 0 ? 70 : 40),
      disclosureWrapperProps: { title: "reserved" },
    };
    const { container, rerender } = render(<FitList {...props} />);

    const wrapper = screen.getByTitle("reserved");
    expect(wrapper.style.width).toBe("70px");
    expect(wrapper.style.boxSizing).toBe("border-box");
    expect(wrapper.style.visibility).toBe("hidden");
    expect(container.firstElementChild?.textContent).toBe("AB+0");

    rerender(<FitList {...props} items={["A", "B", "C", "D"]} />);
    expect(wrapper.style.width).toBe("");
    expect(wrapper.style.visibility).toBe("visible");
    expect(container.firstElementChild?.textContent).toBe("ABMore 2");

    rerender(<FitList {...props} measureDisclosureWidth={() => 50} />);
    expect(wrapper.style.width).toBe("50px");
    expect(wrapper.style.visibility).toBe("hidden");
  });

  it("preserves fixed width precedence over the reservation measurement callback", () => {
    const measureDisclosureWidth = vi.fn(() => 100);
    render(
      <FitList
        items={["A", "B"]}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        renderDisclosure={() => <span>More</span>}
        measurementMode="estimated"
        estimateItemWidth={60}
        reserveDisclosureSpace
        disclosureWidth={70}
        measureDisclosureWidth={measureDisclosureWidth}
        disclosureWrapperProps={{ title: "reserved" }}
      />,
    );

    expect(screen.getByTitle("reserved").style.width).toBe("70px");
    expect(measureDisclosureWidth).not.toHaveBeenCalled();
  });

  it("reserves the last fitted automatic custom width when all items fit again", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (!this.classList.contains("custom-disclosure")) return 0;
      return this.style.width ? parseFloat(this.style.width) : 60;
    });

    const props: FitListProps<string> = {
      items: ["A", "B"],
      getItemKey: (item) => item,
      renderItem: (item) => <span>{item}</span>,
      renderDisclosure: ({ hiddenCount }) => <span>More {hiddenCount}</span>,
      measurementMode: "estimated",
      estimateItemWidth: 60,
      reserveDisclosureSpace: true,
      disclosureWrapperProps: { className: "custom-disclosure", title: "reserved" },
    };
    const { rerender } = render(<FitList {...props} />);
    const wrapper = screen.getByTitle("reserved");
    expect(wrapper.style.width).toBe("44px");
    expect(wrapper.style.visibility).toBe("hidden");

    rerender(<FitList {...props} items={["A", "B", "C", "D"]} />);
    expect(wrapper.style.width).toBe("");
    expect(wrapper.style.visibility).toBe("visible");

    rerender(<FitList {...props} />);
    expect(wrapper.style.width).toBe("60px");
    expect(wrapper.style.visibility).toBe("hidden");
  });

  it("keeps custom disclosure item arrays independent of each other and the list", () => {
    const items = ["A", "B", "C", "D"];
    const { container } = render(
      <FitList
        items={items}
        getItemKey={(item) => item}
        renderItem={(item) => <span>{item}</span>}
        renderDisclosure={(args) => {
          const visible = args.visibleItems.join("");
          const hidden = args.hiddenItems.join("");
          args.visibleItems.length = 0;
          args.hiddenItems.length = 0;
          const closedVisible = args.closedVisibleItems.join("");
          const closedHidden = args.closedHiddenItems.join("");
          args.closedVisibleItems.length = 0;
          args.closedHiddenItems.length = 0;

          return (
            <button type="button" onClick={args.toggleOpen}>
              {`${visible}/${hidden}/${closedVisible}/${closedHidden}`}
            </button>
          );
        }}
        measurementMode="estimated"
        estimateItemWidth={80}
        disclosureWidth={40}
      />,
    );

    expect(container.firstElementChild?.textContent).toBe("ABAB/CD/AB/CD");
    fireEvent.click(screen.getByRole("button", { name: "AB/CD/AB/CD" }));
    expect(container.firstElementChild?.textContent).toBe("ABCDABCD/CD/AB/CD");
    fireEvent.click(screen.getByRole("button", { name: "ABCD/CD/AB/CD" }));
    expect(container.firstElementChild?.textContent).toBe("ABAB/CD/AB/CD");
    expect(items).toEqual(["A", "B", "C", "D"]);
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

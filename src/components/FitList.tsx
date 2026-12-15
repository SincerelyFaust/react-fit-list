import * as React from "react";

import { useFitListInternal } from "../hooks/useFitList";
import type { FitListDisclosureRenderArgs, FitListProps } from "../types";
import { measureBorderBoxWidth } from "../utils/measureWidth";

function mergeClassNames(...classNames: Array<string | undefined>) {
  return classNames.filter(Boolean).join(" ") || undefined;
}

// Set the native attribute directly because React 18 and 19 handle inert differently.
function makeMeasurementInert(node: HTMLDivElement | null) {
  node?.setAttribute("inert", "");
}

function defaultDisclosure({
  hiddenCount,
  isOpen,
  toggleOpen,
}: FitListDisclosureRenderArgs<unknown>) {
  const label = isOpen
    ? "Show fewer items"
    : `Show ${hiddenCount} more item${hiddenCount === 1 ? "" : "s"}`;

  return (
    <button type="button" onClick={toggleOpen} aria-expanded={isOpen} aria-label={label}>
      {isOpen ? "Show less" : `+${hiddenCount}`}
    </button>
  );
}

/**
 * Responsive single-row list that keeps the items that fit visible and places
 * the rest behind a configurable disclosure control.
 *
 * `FitList` is useful for chips, tags, breadcrumbs, recipients, filters, and
 * other horizontally laid out items where preserving a clean single-row layout
 * matters more than showing every element at once.
 *
 * Features:
 * - automatic fit calculation based on available width
 * - customizable disclosure renderer (`+3`, `Show more`, menu trigger, etc.)
 * - controlled or uncontrolled open state
 * - trim from the start or the end of the list
 * - actual DOM measurement or estimated-width mode
 */
export function FitList<T>({
  items,
  getItemKey,
  renderItem,
  renderDisclosure = defaultDisclosure,
  className,
  listClassName,
  itemClassName,
  disclosureClassName,
  rootProps,
  listProps,
  itemProps,
  disclosureWrapperProps,
  sizerClassName,
  emptyFallback = null,
  spacing = 8,
  trimFrom = "end",
  disclosurePlacement = "edge",
  maxVisibleItems,
  reserveDisclosureSpace = false,
  disclosureWidth,
  estimateItemWidth,
  measurementMode = "actual",
  open,
  defaultOpen = false,
  onOpenChange,
  measureDisclosureWidth: measureCustomDisclosureWidth,
}: FitListProps<T>) {
  const disclosureMeasureRef = React.useRef<HTMLButtonElement | null>(null);
  const isDefaultDisclosureRenderer = renderDisclosure === defaultDisclosure;
  const [measuredReservationWidth, setMeasuredReservationWidth] = React.useState(44);
  const usesMeasuredReservation =
    reserveDisclosureSpace &&
    typeof disclosureWidth !== "number" &&
    (!isDefaultDisclosureRenderer || measureCustomDisclosureWidth !== undefined);
  const normalizedSpacing =
    typeof spacing === "number" && Number.isFinite(spacing) ? Math.max(0, spacing) : 8;

  const measureDisclosureWidth = React.useCallback(
    (hiddenCount: number) => {
      if (measureCustomDisclosureWidth) {
        const measuredWidth = measureCustomDisclosureWidth(hiddenCount);
        return typeof measuredWidth === "number" && Number.isFinite(measuredWidth)
          ? Math.max(0, measuredWidth)
          : 44;
      }

      if (typeof disclosureWidth === "number" && Number.isFinite(disclosureWidth)) {
        return Math.max(0, disclosureWidth);
      }

      const node = disclosureMeasureRef.current;
      if (!node) return 44;

      // The default disclosure label changes width with the hidden count, so we
      // temporarily update the hidden measurement button instead of mutating
      // the visible React-rendered button markup.
      if (isDefaultDisclosureRenderer) {
        node.textContent = `+${hiddenCount}`;
      }

      return Math.max(0, measureBorderBoxWidth(node) || 44);
    },
    [isDefaultDisclosureRenderer, disclosureWidth, measureCustomDisclosureWidth],
  );

  const {
    containerRef,
    registerItem,
    registerMeasureItem,
    registerDisclosure,
    visibleItems,
    closedVisibleItems,
    closedHiddenItems,
    closedHiddenCount,
    isOverflowing,
    isOpen,
    setOpen,
    toggleOpen,
    recompute,
  } = useFitListInternal(
    {
      items,
      getItemKey,
      spacing: normalizedSpacing,
      trimFrom,
      maxVisibleItems,
      reserveDisclosureSpace,
      disclosureWidth,
      estimateItemWidth,
      measurementMode,
      open,
      defaultOpen,
      onOpenChange,
      measureDisclosureWidth:
        isDefaultDisclosureRenderer || measureCustomDisclosureWidth
          ? measureDisclosureWidth
          : undefined,
    },
    usesMeasuredReservation ? setMeasuredReservationWidth : undefined,
  );

  const usesAutomaticCustomWidth =
    !isDefaultDisclosureRenderer &&
    typeof disclosureWidth !== "number" &&
    !measureCustomDisclosureWidth;

  // Once overflow appears, the real custom control can replace the initial
  // width estimate. Do not retry on every hidden-count change: arbitrary custom
  // labels can alternate between widths and cause a feedback loop.
  React.useEffect(() => {
    if (usesAutomaticCustomWidth && isOverflowing) {
      recompute();
    }
  }, [usesAutomaticCustomWidth, isOverflowing, recompute]);

  const visibleEntries = React.useMemo(() => {
    if (isOpen) {
      return items.map((item, index) => ({ item, index }));
    }

    if (trimFrom === "end") {
      return items.slice(0, closedVisibleItems.length).map((item, index) => ({ item, index }));
    }

    const startIndex = items.length - closedVisibleItems.length;
    return items.slice(startIndex).map((item, index) => ({ item, index: startIndex + index }));
  }, [trimFrom, isOpen, items, closedVisibleItems.length]);

  // Avoid mounting a second copy of a custom disclosure renderer in the hidden
  // measurement tree. Some interactive renderers (for example Radix popovers)
  // keep shared state and can open twice when two trigger instances exist.
  const shouldRenderMeasuredDisclosure = isDefaultDisclosureRenderer;

  if (items.length === 0) {
    return <>{emptyFallback}</>;
  }

  const disclosureArgs: FitListDisclosureRenderArgs<T> = {
    hiddenCount: closedHiddenCount,
    hiddenItems: [...closedHiddenItems] as T[],
    visibleItems: [...visibleItems] as T[],
    closedVisibleItems: [...closedVisibleItems] as T[],
    closedHiddenItems: [...closedHiddenItems] as T[],
    isOverflowing,
    isOpen,
    setOpen,
    toggleOpen,
  };

  const disclosureChildren = renderDisclosure(disclosureArgs);
  const disclosureControl =
    isDefaultDisclosureRenderer && React.isValidElement(disclosureChildren)
      ? React.cloneElement(disclosureChildren, {
          className: mergeClassNames(
            disclosureClassName,
            (disclosureChildren.props as { className?: string }).className,
          ),
        } as React.HTMLAttributes<HTMLElement>)
      : disclosureChildren;

  const isAdjacentDisclosure = disclosurePlacement === "adjacent" && !isOpen;
  const shouldPlaceDisclosureBeforeItems = isAdjacentDisclosure && trimFrom === "start";
  const shouldRenderDisclosure = isOverflowing || reserveDisclosureSpace;

  const reservedDisclosureWidth =
    !isOverflowing && reserveDisclosureSpace
      ? typeof disclosureWidth === "number"
        ? Number.isFinite(disclosureWidth)
          ? Math.max(0, disclosureWidth)
          : 0
        : usesMeasuredReservation
          ? measuredReservationWidth
          : undefined
      : undefined;
  const shouldRenderDefaultPlaceholder =
    isDefaultDisclosureRenderer &&
    reservedDisclosureWidth === undefined &&
    !measureCustomDisclosureWidth;

  const disclosureNode = shouldRenderDisclosure ? (
    <div
      {...disclosureWrapperProps}
      ref={registerDisclosure}
      className={disclosureWrapperProps?.className}
      style={{
        visibility: isOverflowing ? "visible" : "hidden",
        flex: "0 0 auto",
        whiteSpace: "nowrap",
        display: "block",
        ...(reservedDisclosureWidth !== undefined
          ? { width: reservedDisclosureWidth, boxSizing: "border-box" }
          : {}),
        ...disclosureWrapperProps?.style,
      }}
    >
      {isOverflowing ? (
        disclosureControl
      ) : shouldRenderDefaultPlaceholder ? (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          aria-expanded={false}
          className={disclosureClassName}
        >
          +0
        </button>
      ) : (
        <span aria-hidden="true">+0</span>
      )}
    </div>
  ) : null;

  const resolveItemProps = (item: T, index: number) =>
    typeof itemProps === "function" ? itemProps(item, index) : itemProps;
  // Resolve each item's props once in actual mode so its sizing styles can be
  // shared with the measurement tree, including items currently hidden.
  const measuredItemProps = measurementMode === "actual" ? items.map(resolveItemProps) : undefined;

  const itemsNode = (
    <div
      {...listProps}
      className={mergeClassNames(listClassName, listProps?.className)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: normalizedSpacing,
        minWidth: 0,
        flex: isAdjacentDisclosure ? "0 1 auto" : "1 1 auto",
        overflow: "hidden",
        ...listProps?.style,
      }}
    >
      {visibleEntries.map(({ item, index }) => {
        const key = getItemKey(item, index);
        const resolvedItemProps = measuredItemProps
          ? measuredItemProps[index]
          : resolveItemProps(item, index);

        return (
          <div
            {...resolvedItemProps}
            key={key}
            ref={registerItem(key)}
            className={mergeClassNames(itemClassName, resolvedItemProps?.className)}
            style={{
              minWidth: 0,
              flex: "0 0 auto",
              whiteSpace: "nowrap",
              ...resolvedItemProps?.style,
            }}
          >
            {renderItem(item, index)}
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <div
        {...rootProps}
        ref={containerRef}
        className={mergeClassNames(className, rootProps?.className)}
        style={{
          display: "flex",
          alignItems: "center",
          // An empty items wrapper still participates in the flex gap.
          gap: visibleEntries.length === 0 && shouldRenderDisclosure ? 0 : normalizedSpacing,
          minWidth: 0,
          whiteSpace: "nowrap",
          ...rootProps?.style,
        }}
      >
        {shouldPlaceDisclosureBeforeItems ? disclosureNode : null}
        {itemsNode}
        {shouldPlaceDisclosureBeforeItems ? null : disclosureNode}
      </div>

      {/*
        Hidden measurement tree used to capture accurate intrinsic widths without
        affecting layout or interactivity.
      */}
      <div
        ref={makeMeasurementInert}
        aria-hidden="true"
        style={{
          pointerEvents: "none",
          position: "absolute",
          visibility: "hidden",
          height: 0,
          overflow: "hidden",
          whiteSpace: "nowrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: normalizedSpacing }}>
          {items.map((item, index) => {
            const key = getItemKey(item, index);
            const resolvedItemProps = measuredItemProps?.[index];
            return (
              <span
                key={`measure:${String(key)}`}
                ref={registerMeasureItem(key)}
                className={
                  sizerClassName ?? mergeClassNames(itemClassName, resolvedItemProps?.className)
                }
                style={
                  measurementMode === "actual"
                    ? {
                        minWidth: 0,
                        flex: "0 0 auto",
                        whiteSpace: "nowrap",
                        ...resolvedItemProps?.style,
                        visibility: "hidden",
                      }
                    : { display: "inline-flex", whiteSpace: "nowrap" }
                }
              >
                {renderItem(item, index)}
              </span>
            );
          })}

          {shouldRenderMeasuredDisclosure ? (
            <button
              ref={disclosureMeasureRef}
              type="button"
              tabIndex={-1}
              aria-expanded={false}
              className={disclosureClassName}
              style={{ flex: "0 0 auto" }}
            >
              +{Math.max(0, closedHiddenCount)}
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}

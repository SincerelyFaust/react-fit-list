import * as React from "react";

import { useFitListInternal } from "../hooks/useFitList";
import type { FitListDisclosureRenderArgs, FitListProps, UseFitListResult } from "../types";
import {
  DEFAULT_SPACING,
  FALLBACK_DISCLOSURE_WIDTH,
  toNonNegativeNumber,
} from "../utils/fitNumbers";
import { measureBorderBoxWidth } from "../utils/measureWidth";

function mergeClassNames(...classNames: Array<string | undefined>) {
  return classNames.filter(Boolean).join(" ") || undefined;
}

// Set the native attribute directly because React 18 and 19 handle inert differently.
function makeMeasurementInert(node: HTMLDivElement | null) {
  node?.setAttribute("inert", "");
}

type ItemWrapperProps<Element extends HTMLElement> = {
  itemKey: React.Key;
  register: UseFitListResult<unknown>["registerItem"];
  attributes: React.HTMLAttributes<Element>;
  children: React.ReactNode;
};

// Keep each callback tied to its keyed wrapper, not to the list's render cycle.
// React releases it when the wrapper unmounts, so no per-key cache needs pruning.
function VisibleItemWrapper({
  itemKey,
  register,
  attributes,
  children,
}: ItemWrapperProps<HTMLDivElement>) {
  const ref = React.useMemo(() => register(itemKey), [register, itemKey]);
  return (
    <div {...attributes} ref={ref}>
      {children}
    </div>
  );
}

function MeasurementItemWrapper({
  itemKey,
  register,
  attributes,
  children,
}: ItemWrapperProps<HTMLSpanElement>) {
  const ref = React.useMemo(() => register(itemKey), [register, itemKey]);
  return (
    <span {...attributes} ref={ref}>
      {children}
    </span>
  );
}

function defaultDisclosure(
  {
    hiddenCount,
    isOpen,
    toggleOpen,
  }: Pick<FitListDisclosureRenderArgs<unknown>, "hiddenCount" | "isOpen" | "toggleOpen">,
  className?: string,
) {
  const label = isOpen
    ? "Show fewer items"
    : `Show ${hiddenCount} more item${hiddenCount === 1 ? "" : "s"}`;

  return (
    <button
      type="button"
      onClick={toggleOpen}
      aria-expanded={isOpen}
      aria-label={label}
      className={className}
    >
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
  spacing = DEFAULT_SPACING,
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
  const [measuredReservationWidth, setMeasuredReservationWidth] =
    React.useState<number>(FALLBACK_DISCLOSURE_WIDTH);
  const usesMeasuredReservation =
    reserveDisclosureSpace &&
    typeof disclosureWidth !== "number" &&
    (!isDefaultDisclosureRenderer || measureCustomDisclosureWidth !== undefined);
  const normalizedSpacing = toNonNegativeNumber(spacing, DEFAULT_SPACING);
  const skipImpossibleDisclosureMeasurements =
    isDefaultDisclosureRenderer &&
    typeof disclosureWidth !== "number" &&
    !measureCustomDisclosureWidth;

  const measureDisclosureWidth = React.useCallback(
    (hiddenCount: number) => {
      if (measureCustomDisclosureWidth) {
        return toNonNegativeNumber(
          measureCustomDisclosureWidth(hiddenCount),
          FALLBACK_DISCLOSURE_WIDTH,
        );
      }

      if (typeof disclosureWidth === "number" && Number.isFinite(disclosureWidth)) {
        return Math.max(0, disclosureWidth);
      }

      const node = disclosureMeasureRef.current;
      if (!node) return FALLBACK_DISCLOSURE_WIDTH;

      // The default disclosure label changes width with the hidden count, so we
      // temporarily update the hidden measurement button instead of mutating
      // the visible React-rendered button markup.
      if (isDefaultDisclosureRenderer) {
        node.textContent = `+${hiddenCount}`;
      }

      return Math.max(0, measureBorderBoxWidth(node) || FALLBACK_DISCLOSURE_WIDTH);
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
    skipImpossibleDisclosureMeasurements,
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

  // Only custom renderers need independent copies of the item arrays.
  const disclosureControl = isDefaultDisclosureRenderer
    ? defaultDisclosure(
        { hiddenCount: closedHiddenCount, isOpen, toggleOpen },
        mergeClassNames(disclosureClassName),
      )
    : renderDisclosure({
        hiddenCount: closedHiddenCount,
        hiddenItems: [...closedHiddenItems],
        visibleItems: [...visibleItems],
        closedVisibleItems: [...closedVisibleItems],
        closedHiddenItems: [...closedHiddenItems],
        isOverflowing,
        isOpen,
        setOpen,
        toggleOpen,
      });

  const isAdjacentDisclosure = disclosurePlacement === "adjacent" && !isOpen;
  const shouldPlaceDisclosureBeforeItems = isAdjacentDisclosure && trimFrom === "start";
  const shouldRenderDisclosure = isOverflowing || reserveDisclosureSpace;

  const reservedDisclosureWidth =
    !isOverflowing && reserveDisclosureSpace
      ? typeof disclosureWidth === "number"
        ? toNonNegativeNumber(disclosureWidth)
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
          <VisibleItemWrapper
            key={key}
            itemKey={key}
            register={registerItem}
            attributes={{
              ...resolvedItemProps,
              className: mergeClassNames(itemClassName, resolvedItemProps?.className),
              style: {
                minWidth: 0,
                flex: "0 0 auto",
                whiteSpace: "nowrap",
                ...resolvedItemProps?.style,
              },
            }}
          >
            {renderItem(item, index)}
          </VisibleItemWrapper>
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
        Hidden measurement tree for actual item widths and the built-in disclosure.
        Estimated mode needs no hidden item copies.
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
          {measurementMode === "actual"
            ? items.map((item, index) => {
                const key = getItemKey(item, index);
                const resolvedItemProps = measuredItemProps?.[index];
                return (
                  <MeasurementItemWrapper
                    key={`measure:${String(key)}`}
                    itemKey={key}
                    register={registerMeasureItem}
                    attributes={{
                      className:
                        sizerClassName ??
                        mergeClassNames(itemClassName, resolvedItemProps?.className),
                      style: {
                        minWidth: 0,
                        flex: "0 0 auto",
                        whiteSpace: "nowrap",
                        ...resolvedItemProps?.style,
                        visibility: "hidden",
                      },
                    }}
                  >
                    {renderItem(item, index)}
                  </MeasurementItemWrapper>
                );
              })
            : null}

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

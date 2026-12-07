"use client";

import AnimatedNumber from "@/components/AnimatedNumber";
import type { Expense } from "@/components/types";
import { motion, useReducedMotion } from "motion/react";
import { memo, useMemo } from "react";

type CategoryBreakdownProps = {
  expenses: Expense[];
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
};

// A small, muted palette that sits comfortably with Pouch's sage and oat theme.
const categoryColors = [
  "#91A987", // sage
  "#C88C70", // clay
  "#829DB0", // slate blue
  "#C5A66F", // ochre
  "#A394B5", // muted violet
  "#70A99A", // eucalyptus
  "#B1A995", // stone
  "#C18B91", // dusty rose
  "#9EAA7D", // olive
  "#B38D6C", // warm brown
];

const chartRadius = 72;
const chartStroke = 22;
const chartCircumference = 2 * Math.PI * chartRadius;
const chartGap = 3;

function getCategoryName(category: string | null) {
  return category?.trim() || "Other";
}

function money(value: number) {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function CategoryBreakdown({
  expenses,
  selectedCategory,
  onSelectCategory,
}: CategoryBreakdownProps) {
  const prefersReducedMotion = useReducedMotion();

  const categories = useMemo(() => {
    const totals = new Map<string, { total: number; count: number }>();

    for (const expense of expenses) {
      const name = getCategoryName(expense.category);
      const amount = Number(expense.amount) || 0;
      const current = totals.get(name) ?? { total: 0, count: 0 };
      current.total += amount;
      current.count += 1;
      totals.set(name, current);
    }

    return [...totals.entries()]
      .map(([name, value]) => ({ name, ...value }))
      .filter((category) => category.total > 0)
      .sort((a, b) => b.total - a.total);
  }, [expenses]);

  const totalSpent = categories.reduce((sum, category) => sum + category.total, 0);
  const totalTransactions = categories.reduce(
    (sum, category) => sum + category.count,
    0
  );
  const activeCategory = categories.find(
    (category) => category.name === selectedCategory
  );
  const centerValue = activeCategory?.total ?? totalSpent;
  const centerLabel = activeCategory?.name ?? "Total spent";
  const centerPercent = activeCategory && totalSpent > 0
    ? Math.round((activeCategory.total / totalSpent) * 100)
    : null;

  let runningOffset = 0;
  const chartSegments = categories.map((category, index) => {
    const percent = totalSpent > 0 ? category.total / totalSpent : 0;
    const fullLength = chartCircumference * percent;
    const visibleLength = categories.length > 1
      ? Math.max(0, fullLength - chartGap)
      : fullLength;
    const segment = {
      ...category,
      color: categoryColors[index % categoryColors.length],
      percent,
      dashArray: `${visibleLength} ${chartCircumference - visibleLength}`,
      dashOffset: -runningOffset,
    };
    runningOffset += fullLength;
    return segment;
  });

  function selectCategory(category: string) {
    onSelectCategory(selectedCategory === category ? null : category);
  }

  return (
    <section className="rounded-2xl border border-line/70 bg-surface p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-ink">
            Spending by category
          </h2>
          <p className="mt-1 text-xs text-ink2">
            A look at where your money went.
          </p>
        </div>

        {selectedCategory && (
          <button
            type="button"
            onClick={() => onSelectCategory(null)}
            className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-sage2 transition-colors hover:bg-surfaceHover"
          >
            Clear filter
          </button>
        )}
      </div>

      {categories.length === 0 ? (
        <div className="mt-5 rounded-xl bg-surfaceInset px-4 py-8 text-center">
          <p className="text-sm font-semibold text-ink">
            Nothing to break down yet
          </p>
          <p className="mt-1 text-xs text-ink2">
            Category totals will show here once you add expenses.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 items-center gap-5 sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-6">
          {/* Donut chart */}
          <div className="flex justify-center">
            <div className="relative h-[190px] w-[190px]">
              <svg
                viewBox="0 0 200 200"
                className="h-full w-full -rotate-90 overflow-visible"
                role="group"
                aria-label="Spending by category pie chart"
              >
                <circle
                  cx="100"
                  cy="100"
                  r={chartRadius}
                  fill="none"
                  stroke="#2D382F"
                  strokeWidth={chartStroke}
                />

                {chartSegments.map((segment) => {
                  const isSelected = selectedCategory === segment.name;
                  const isDimmed = Boolean(selectedCategory && !isSelected);

                  return (
                    <motion.circle
                      key={segment.name}
                      cx="100"
                      cy="100"
                      r={chartRadius}
                      fill="none"
                      stroke={segment.color}
                      strokeWidth={chartStroke}
                      strokeLinecap="butt"
                      strokeDasharray={segment.dashArray}
                      initial={prefersReducedMotion ? false : { strokeDashoffset: chartCircumference, opacity: 0.5 }}
                      animate={{
                        strokeDashoffset: segment.dashOffset,
                        opacity: isDimmed ? 0.28 : 1,
                      }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : {
                              strokeDashoffset: {
                                duration: 0.85,
                                ease: [0.22, 1, 0.36, 1],
                              },
                              opacity: { duration: 0.2 },
                            }
                      }
                      tabIndex={0}
                      role="button"
                      aria-label={`${segment.name}, RM${money(segment.total)}, ${Math.round(segment.percent * 100)} percent`}
                      aria-pressed={isSelected}
                      onClick={() => selectCategory(segment.name)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          selectCategory(segment.name);
                        }
                      }}
                      className="cursor-pointer outline-none focus-visible:opacity-75"
                    />
                  );
                })}
              </svg>

              {/* The centre remains calm and readable while the chart changes. */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
                <motion.span
                  key={centerLabel}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                  className="max-w-full truncate text-[11px] font-semibold text-ink2"
                >
                  {centerLabel}
                </motion.span>
                <motion.span
                  key={`${centerLabel}-${centerValue}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
                  className="mt-1 max-w-full truncate text-lg font-bold tracking-tight tabular-nums text-ink"
                >
                  <AnimatedNumber value={centerValue} prefix="RM" />
                </motion.span>
                {centerPercent !== null && (
                  <span className="mt-0.5 text-[10px] font-medium text-ink2">
                    {centerPercent}% of spending
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Category key */}
          <div className="min-w-0 divide-y divide-line/60">
            {chartSegments.map((category) => {
              const percent = Math.round(category.percent * 100);
              const isSelected = selectedCategory === category.name;
              const isDimmed = Boolean(selectedCategory && !isSelected);

              return (
                <motion.button
                  key={category.name}
                  type="button"
                  layout
                  onClick={() => selectCategory(category.name)}
                  aria-pressed={isSelected}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 360, damping: 30 }
                  }
                  className={`flex w-full items-center justify-between gap-3 py-3 text-left first:pt-0 last:pb-0 ${
                    isSelected ? "rounded-lg bg-surfaceHover px-2" : "px-1"
                  }`}
                  style={{ opacity: isDimmed ? 0.45 : 1 }}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: category.color }}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {category.name}
                      </span>
                      <span className="mt-0.5 block text-[10px] font-medium text-ink2">
                        {category.count} {category.count === 1 ? "expense" : "expenses"}
                      </span>
                    </span>
                  </span>

                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-bold tabular-nums text-ink">
                      <AnimatedNumber value={category.total} prefix="RM" />
                    </span>
                    <span className="mt-0.5 block text-[10px] font-medium text-ink2">
                      {percent}%
                    </span>
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-5 flex items-center justify-between border-t border-line/70 pt-4">
        <span className="text-xs font-semibold text-ink2">
          {totalTransactions} {totalTransactions === 1 ? "transaction" : "transactions"}
        </span>
        <span className="text-sm font-bold tabular-nums text-ink">
          Total RM{money(totalSpent)}
        </span>
      </div>
    </section>
  );
}

export default memo(CategoryBreakdown);
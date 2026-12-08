
"use client";

import type { Expense } from "@/components/types";
import { isExpense } from "@/components/types";
import { useEffect, useMemo, useState } from "react";

type SpendingInsightsProps = {
  expenses: Expense[];
};

function money(value: number) {
  return `RM ${value.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function malaysiaDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "00";
  const day = parts.find((part) => part.type === "day")?.value ?? "00";

  return `${year}-${month}-${day}`;
}

function dateFromKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function shiftDate(key: string, amount: number) {
  const date = dateFromKey(key);
  date.setUTCDate(date.getUTCDate() + amount);

  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return "Unknown date";

  return new Intl.DateTimeFormat("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function getCategoryName(category: string | null) {
  return category?.trim() || "Other";
}

function calculateExpenseTotal(
  expenses: Expense[],
  start: string,
  end: string
) {
  return expenses.reduce((total, transaction) => {
    if (
      isExpense(transaction) &&
      transaction.spent_at >= start &&
      transaction.spent_at <= end
    ) {
      return total + (Number(transaction.amount) || 0);
    }

    return total;
  }, 0);
}

function useMalaysiaToday() {
  const [today, setToday] = useState<string | null>(null);

  useEffect(() => {
    setToday(malaysiaDateKey());

    const interval = window.setInterval(() => {
      setToday(malaysiaDateKey());
    }, 30_000);

    return () => window.clearInterval(interval);
  }, []);

  return today;
}

function useSpendingInsights(expenses: Expense[], today: string | null) {
  return useMemo(() => {
    if (!today) return null;

    const dayOfWeek = dateFromKey(today).getUTCDay();
    const daysIntoWeek = (dayOfWeek + 6) % 7;

    const thisWeekStart = shiftDate(today, -daysIntoWeek);
    const previousWeekStart = shiftDate(thisWeekStart, -7);
    const previousWeekEnd = shiftDate(previousWeekStart, daysIntoWeek);

    const thisWeekTotal = calculateExpenseTotal(
      expenses,
      thisWeekStart,
      today
    );

    const previousWeekTotal = calculateExpenseTotal(
      expenses,
      previousWeekStart,
      previousWeekEnd
    );

    const categoryTotals = new Map<string, number>();
    const dailyTotals = new Map<string, number>();

    for (const transaction of expenses) {
      if (!isExpense(transaction)) continue;

      const amount = Number(transaction.amount) || 0;
      const category = getCategoryName(transaction.category);
      const date = transaction.spent_at.slice(0, 10);

      categoryTotals.set(
        category,
        (categoryTotals.get(category) ?? 0) + amount
      );

      dailyTotals.set(
        date,
        (dailyTotals.get(date) ?? 0) + amount
      );
    }

    const topCategory = [...categoryTotals.entries()].sort(
      (a, b) => b[1] - a[1]
    )[0];

    const highestDay = [...dailyTotals.entries()].sort(
      (a, b) => b[1] - a[1]
    )[0];

    const weeklyChange =
      previousWeekTotal > 0
        ? ((thisWeekTotal - previousWeekTotal) / previousWeekTotal) * 100
        : thisWeekTotal > 0
          ? null
          : 0;

    return {
      thisWeekTotal,
      weeklyChange,
      topCategory: topCategory
        ? { name: topCategory[0], amount: topCategory[1] }
        : null,
      highestDay: highestDay
        ? { date: highestDay[0], amount: highestDay[1] }
        : null,
    };
  }, [expenses, today]);
}

function InsightItem({
  title,
  value,
  description,
}: {
  title: string;
  value: string;
  description: string;
}) {
  return (
    <div className="min-w-0 rounded-xl bg-surfaceRaised p-3">
      <p className="text-[11px] font-medium text-ink2">{title}</p>

      <p className="mt-1 truncate text-lg font-bold tracking-tight text-ink">
        {value}
      </p>

      <p className="mt-1 text-[10px] leading-relaxed text-ink2">
        {description}
      </p>
    </div>
  );
}

export default function SpendingInsights({
  expenses,
}: SpendingInsightsProps) {
  const today = useMalaysiaToday();
  const insights = useSpendingInsights(expenses, today);

  return (
    <section className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <div className="mb-4">
        <h2 className="text-sm font-bold tracking-tight text-ink">
          Spending insights
        </h2>

        <p className="mt-1 text-xs leading-relaxed text-ink2">
          A quick look at where your money is going.
        </p>
      </div>

      {!insights ? (
        <p className="text-xs text-ink2">
          Preparing your spending insights...
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <InsightItem
            title="This week"
            value={money(insights.thisWeekTotal)}
            description={
              insights.weeklyChange === null
                ? "No previous week comparison"
                : insights.weeklyChange === 0
                  ? "No change from last week"
                  : `${insights.weeklyChange > 0 ? "+" : ""}${insights.weeklyChange.toFixed(1)}% vs last week`
            }
          />

          <InsightItem
            title="Highest spending category"
            value={insights.topCategory?.name ?? "No data yet"}
            description={
              insights.topCategory
                ? money(insights.topCategory.amount)
                : "Add expenses to see insights"
            }
          />

          <InsightItem
            title="Highest spending day"
            value={
              insights.highestDay
                ? formatDate(insights.highestDay.date)
                : "No data yet"
            }
            description={
              insights.highestDay
                ? money(insights.highestDay.amount)
                : "Your daily spending will appear here"
            }
          />

          <InsightItem
            title="Total transactions"
            value={String(expenses.filter(isExpense).length)}
            description="Recorded expenses in this period"
          />
        </div>
      )}
    </section>
  );
}

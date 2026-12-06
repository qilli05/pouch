"use client";

import { signOut } from "@/app/dashboard/actions";
import AddBalanceForm from "@/components/AddBalanceForm";
import AnimatedNumber from "@/components/AnimatedNumber";
import BalanceCard from "@/components/BalanceCard";
import CategoryBreakdown from "@/components/CategoryBreakdown";
import ExpenseForm from "@/components/ExpenseForm";
import MobileNav from "@/components/MobileNav";
import TransactionList from "@/components/TransactionList";
import UsernameEditor from "@/components/UsernameEditor";
import type { Expense, MobileTab } from "@/components/types";
import { isExpense } from "@/components/types";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useState } from "react";

type DashboardClientProps = {
  username: string;
  label: string;
  budget: number;
  income: number;
  spent: number;
  daysLeft: number;
  totalDays: number;
  startDate: string;
  endDate: string;
  periodId: string;
  expenses: Expense[];
};

function categoryName(category: string | null) {
  return category?.trim() || "Other";
}

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    block: "start",
  });
}


type ExpenseChange = {
  text: string;
  comparison: string;
  tone: "lower" | "higher" | "neutral";
};

// Pouch uses Malaysia calendar dates for daily and weekly summaries.
// This keeps comparisons consistent even if the browser or database uses UTC.
function malaysiaDateKey(date: Date = new Date()) {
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

// Use UTC for date-only arithmetic so the weekday does not depend on the
// computer's configured timezone.
function dateFromKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function shiftDate(key: string, amount: number) {
  const date = dateFromKey(key);
  date.setUTCDate(date.getUTCDate() + amount);

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function sumExpensesBetween(expenses: Expense[], start: string, end: string) {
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

function compareExpenses(
  current: number,
  previous: number,
  canCompare: boolean,
  comparison: string
): ExpenseChange {
  if (!canCompare) {
    return { text: "—", comparison: "Not enough history", tone: "neutral" };
  }

  if (previous === 0) {
    return current === 0
      ? { text: "0%", comparison, tone: "neutral" }
      : { text: "New", comparison, tone: "higher" };
  }

  const difference = ((current - previous) / previous) * 100;
  if (Math.abs(difference) < 0.05) {
    return { text: "0%", comparison, tone: "neutral" };
  }

  const percentage = `${Math.abs(difference).toFixed(1)}%`;
  return difference < 0
    ? { text: `↓ ${percentage}`, comparison, tone: "lower" }
    : { text: `↑ ${percentage}`, comparison, tone: "higher" };
}

function ExpenseSummaryItem({
  title,
  amount,
  change,
}: {
  title: string;
  amount: number;
  change: ExpenseChange;
}) {
  const changeColor =
    change.tone === "lower"
      ? "text-mint"
      : change.tone === "higher"
        ? "text-[#E6A18C]"
        : "text-onDark2";

  return (
    <div className="min-w-0 px-4 py-1 first:pl-0 last:pr-0 sm:px-5">
      <p className="truncate text-[11px] font-medium text-onDark2 sm:text-xs">
        {title}
      </p>
      <div className="mt-2 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-lg font-bold tracking-tight text-onDark tabular-nums sm:text-xl">
          <AnimatedNumber value={amount} prefix={amount > 0 ? "-RM" : "RM"} />
        </span>
        <span className={`whitespace-nowrap text-[11px] font-semibold tabular-nums ${changeColor}`}>
          {change.text}
        </span>
      </div>
      <p className="mt-1 text-[10px] text-onDark2 sm:text-[11px]">
        {change.comparison}
      </p>
    </div>
  );
}

function ExpenseSummary({
  expenses,
  periodStartDate,
}: {
  expenses: Expense[];
  periodStartDate: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [today, setToday] = useState(() => malaysiaDateKey());

  // Refresh the date key shortly after midnight in Malaysia, even when the
  // dashboard tab stays open overnight.
  useEffect(() => {
    const interval = window.setInterval(() => {
      const currentMalaysiaDate = malaysiaDateKey();
      setToday((current) =>
        current === currentMalaysiaDate ? current : currentMalaysiaDate
      );
    }, 30_000);

    return () => window.clearInterval(interval);
  }, []);

  const summary = useMemo(() => {
    const yesterday = shiftDate(today, -1);
    const dayOfWeek = dateFromKey(today).getUTCDay();
    const daysIntoWeek = (dayOfWeek + 6) % 7; // Monday is the first day.
    const thisWeekStart = shiftDate(today, -daysIntoWeek);
    const previousWeekStart = shiftDate(thisWeekStart, -7);
    const previousWeekEnd = shiftDate(previousWeekStart, daysIntoWeek);
    const periodStart = periodStartDate.slice(0, 10);

    const todayTotal = sumExpensesBetween(expenses, today, today);
    const yesterdayTotal = sumExpensesBetween(expenses, yesterday, yesterday);
    const thisWeekTotal = sumExpensesBetween(expenses, thisWeekStart, today);
    const previousWeekTotal = sumExpensesBetween(
      expenses,
      previousWeekStart,
      previousWeekEnd
    );

    return {
      todayTotal,
      thisWeekTotal,
      todayChange: compareExpenses(
        todayTotal,
        yesterdayTotal,
        yesterday >= periodStart,
        "vs yesterday"
      ),
      weekChange: compareExpenses(
        thisWeekTotal,
        previousWeekTotal,
        previousWeekStart >= periodStart,
        "vs the same days last week"
      ),
    };
  }, [expenses, periodStartDate, today]);

  return (
    <motion.section
      aria-label="Expense summary"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.32, ease: [0.22, 1, 0.36, 1] }
      }
      className="mb-5 rounded-2xl bg-cardDark px-4 py-4 text-onDark shadow-sm sm:px-5"
    >
      <div className="grid grid-cols-2 divide-x divide-white/10">
        <ExpenseSummaryItem
          title="Today's expense"
          amount={summary.todayTotal}
          change={summary.todayChange}
        />
        <ExpenseSummaryItem
          title="Weekly expense"
          amount={summary.thisWeekTotal}
          change={summary.weekChange}
        />
      </div>
    </motion.section>
  );
}

export default function DashboardClient({
  username,
  label,
  budget,
  income,
  spent,
  daysLeft,
  totalDays,
  startDate,
  endDate,
  periodId,
  expenses,
}: DashboardClientProps) {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MobileTab>("overview");
  const prefersReducedMotion = useReducedMotion();

  const displayName = username.charAt(0).toUpperCase() + username.slice(1);

  const expenseTransactions = useMemo(
    () => expenses.filter(isExpense),
    [expenses]
  );

  const filteredTransactions = useMemo(() => {
    if (!selectedCategory) return expenses;
    return expenses.filter(
      (transaction) =>
        isExpense(transaction) &&
        categoryName(transaction.category) === selectedCategory
    );
  }, [expenses, selectedCategory]);

  useEffect(() => {
    const sections: { id: string; tab: MobileTab }[] = [
      { id: "overview", tab: "overview" },
      { id: "categories", tab: "overview" },
      { id: "history", tab: "activity" },
      { id: "add-balance", tab: "add" },
      { id: "log-expense", tab: "add" },
    ];

    const elements = sections
      .map(({ id, tab }) => {
        const element = document.getElementById(id);
        return element ? { element, tab } : null;
      })
      .filter((item): item is { element: HTMLElement; tab: MobileTab } => Boolean(item));

    if (!elements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

        if (!visible) return;
        const match = elements.find(({ element }) => element === visible.target);
        if (match) setActiveTab(match.tab);
      },
      {
        rootMargin: "-18% 0px -58% 0px",
        threshold: [0, 0.1, 0.25, 0.5],
      }
    );

    elements.forEach(({ element }) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  function navigateTo(tab: MobileTab) {
    setActiveTab(tab);
    const targetId =
      tab === "overview"
        ? "overview"
        : tab === "activity"
          ? "history"
          : "log-expense";

    document.getElementById(targetId)?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  }

  function selectCategory(category: string | null) {
    setSelectedCategory(category);
  }

  const quickActionClass =
    "flex min-w-0 items-center justify-center gap-2 rounded-xl border border-line/80 bg-surface px-3 py-3 text-xs font-bold text-ink transition-colors hover:bg-surfaceHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage2";

  return (
    <main className="min-h-screen bg-[#111713] px-4 pb-32 pt-6 text-ink sm:px-6 sm:pt-8 lg:px-10 lg:pb-12 lg:py-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage2 text-[#172019]">
              <span className="text-xl font-bold">p</span>
            </div>
            <div>
              <p className="text-lg font-bold tracking-tight text-ink">pouch</p>
              <p className="text-xs font-medium text-ink2">Your money, organised.</p>
            </div>
          </div>

          <form action={signOut}>
            <button className="rounded-lg border border-line bg-surface px-4 py-2 text-xs font-bold text-ink2 transition-colors hover:bg-surfaceHover hover:text-ink">
              Sign out
            </button>
          </form>
        </header>

        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="mb-7"
        >
          <p className="mb-1 text-sm font-bold text-sage2">Your dashboard</p>
          <div className="flex flex-wrap items-center gap-1">
            <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              Welcome back, {displayName}!
            </h1>
            <UsernameEditor currentUsername={username} />
          </div>
          <p className="mt-2 text-sm font-medium text-ink2">
            Here's your {label.toLowerCase()} overview.
          </p>
        </motion.div>

        <ExpenseSummary expenses={expenseTransactions} periodStartDate={startDate} />

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.92fr)] lg:gap-6">
          <section id="overview" className="min-w-0 scroll-mt-6 lg:col-start-1 lg:row-start-1">
            <BalanceCard
              label={label}
              budget={budget}
              income={income}
              spent={spent}
              daysLeft={daysLeft}
              totalDays={totalDays}
              startDate={startDate}
              endDate={endDate}
            />
          </section>

          <section
            aria-label="Money actions"
            className="grid grid-cols-3 gap-2 lg:col-start-1 lg:row-start-2"
          >
            <button type="button" onClick={() => scrollToSection("add-balance")} className={quickActionClass}>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#25372A] text-mint" aria-hidden="true">＋</span>
              <span className="text-left leading-tight">Add<br className="sm:hidden" /> balance</span>
            </button>
            <button type="button" onClick={() => scrollToSection("log-expense")} className={quickActionClass}>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surfaceHover text-ink" aria-hidden="true">−</span>
              <span className="text-left leading-tight">Add<br className="sm:hidden" /> expense</span>
            </button>
            <button type="button" onClick={() => scrollToSection("history")} className={quickActionClass}>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surfaceHover text-ink" aria-hidden="true">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" />
                </svg>
              </span>
              <span className="text-left leading-tight">Remove<br className="sm:hidden" /> expense</span>
            </button>
          </section>

          <section id="categories" className="min-w-0 scroll-mt-6 lg:col-start-1 lg:row-start-3">
            <CategoryBreakdown
              expenses={expenseTransactions}
              selectedCategory={selectedCategory}
              onSelectCategory={selectCategory}
            />
          </section>

          <section id="history" className="min-w-0 scroll-mt-6 lg:col-start-2 lg:row-start-1 lg:row-span-4 lg:self-start">
            <TransactionList
              transactions={filteredTransactions}
              filterLabel={selectedCategory}
              onClearFilter={() => setSelectedCategory(null)}
            />
          </section>

          <section id="add-balance" className="min-w-0 scroll-mt-6 lg:col-start-1 lg:row-start-4">
            <AddBalanceForm periodId={periodId} />
          </section>

          <section id="log-expense" className="min-w-0 scroll-mt-6 lg:col-start-1 lg:row-start-5">
            <ExpenseForm periodId={periodId} />
          </section>
        </div>
      </div>

      <MobileNav activeTab={activeTab} onNavigate={navigateTo} />
    </main>
  );
}

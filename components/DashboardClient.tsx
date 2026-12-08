"use client";

import {
  addBalance,
  addExpense,
  deleteExpense,
  deleteExpenses,
  signOut,
} from "@/app/dashboard/actions";
import AnimatedNumber from "@/components/AnimatedNumber";
import BalanceCard from "@/components/BalanceCard";
import CategoryBreakdown from "@/components/CategoryBreakdown";
import {
  FinancialFeaturesProvider,
  FinancialHighlights,
} from "@/components/FinancialFeatures";
import SpendingInsights from "@/components/SpendingInsights";
import TransactionList from "@/components/TransactionList";
import UsernameEditor from "@/components/UsernameEditor";
import type { Expense, MobileTab } from "@/components/types";
import { isExpense } from "@/components/types";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const AddBalanceForm = dynamic(() => import("@/components/AddBalanceForm"));
const ExpenseForm = dynamic(() => import("@/components/ExpenseForm"));
const DeleteExpensesModal = dynamic(
  () => import("@/components/DeleteExpensesModal")
);
const ImportStatementForm = dynamic(
  () => import("@/components/ImportStatementForm")
);

type ModalType = "balance" | "expense" | "delete" | "import" | null;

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

type ExpenseChange = {
  text: string;
  comparison: string;
  tone: "lower" | "higher" | "neutral";
};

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

/**
 * Uses the visitor's local device time.
 * Automatically adapts to their timezone.
 */
function getUserGreeting(date: Date = new Date()) {
  const hour = date.getHours();

  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 21) return "Good evening";

  return "Good night";
}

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

function sumExpensesBetween(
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

function compareExpenses(
  current: number,
  previous: number,
  canCompare: boolean,
  comparison: string
): ExpenseChange {
  if (!canCompare) {
    return {
      text: "—",
      comparison: "Not enough history",
      tone: "neutral",
    };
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
  amount: number | null;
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
          {amount === null ? (
            "—"
          ) : (
            <AnimatedNumber
              value={amount}
              prefix={amount > 0 ? "-RM" : "RM"}
            />
          )}
        </span>

        <span
          className={`whitespace-nowrap text-[11px] font-semibold tabular-nums ${changeColor}`}
        >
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
  const [today, setToday] = useState<string | null>(null);

  useEffect(() => {
    setToday(malaysiaDateKey());

    const interval = window.setInterval(() => {
      const currentMalaysiaDate = malaysiaDateKey();

      setToday((current) =>
        current === currentMalaysiaDate ? current : currentMalaysiaDate
      );
    }, 30_000);

    return () => window.clearInterval(interval);
  }, []);

  const summary = useMemo(() => {
    if (!today) {
      return {
        todayTotal: null,
        thisWeekTotal: null,
        todayChange: {
          text: "—",
          comparison: "Preparing summary",
          tone: "neutral" as const,
        },
        weekChange: {
          text: "—",
          comparison: "Preparing summary",
          tone: "neutral" as const,
        },
      };
    }

    const yesterday = shiftDate(today, -1);
    const dayOfWeek = dateFromKey(today).getUTCDay();
    const daysIntoWeek = (dayOfWeek + 6) % 7;

    const thisWeekStart = shiftDate(today, -daysIntoWeek);
    const previousWeekStart = shiftDate(thisWeekStart, -7);
    const previousWeekEnd = shiftDate(previousWeekStart, daysIntoWeek);
    const periodStart = periodStartDate.slice(0, 10);

    const todayTotal = sumExpensesBetween(expenses, today, today);
    const yesterdayTotal = sumExpensesBetween(
      expenses,
      yesterday,
      yesterday
    );
    const thisWeekTotal = sumExpensesBetween(
      expenses,
      thisWeekStart,
      today
    );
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
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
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
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MobileTab>("overview");

  // This is the client-side source of truth while transactions sync to Supabase.
  const [transactions, setTransactions] = useState<Expense[]>(expenses);
  const transactionsRef = useRef<Expense[]>(expenses);

  const updateTransactions = useCallback(
    (updater: (current: Expense[]) => Expense[]) => {
      const next = updater(transactionsRef.current);
      transactionsRef.current = next;
      setTransactions(next);
    },
    []
  );

  // Accept authoritative server data after a refresh or a successful action.
  useEffect(() => {
    transactionsRef.current = expenses;
    setTransactions(expenses);
  }, [expenses]);

  // Greeting based on the visitor's local timezone.
  const [greeting, setGreeting] = useState("Welcome back");

  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const updateGreeting = () => {
      setGreeting(getUserGreeting());
    };

    updateGreeting();

    const interval = window.setInterval(updateGreeting, 30_000);

    return () => window.clearInterval(interval);
  }, []);

  // Modal controls.
  const openModal = useCallback((modal: Exclude<ModalType, null>) => {
    setActiveModal(modal);
  }, []);

  const closeModal = useCallback(() => {
    setActiveModal(null);
  }, []);

  const displayName = username.charAt(0) + username.slice(1);

  // Only expense transactions.
  const expenseTransactions = useMemo(
    () => transactions.filter(isExpense),
    [transactions]
  );

  const currentIncome = useMemo(() => {
    const initialIncome = expenses.reduce(
      (total, transaction) =>
        transaction.transaction_type === "income"
          ? total + (Number(transaction.amount) || 0)
          : total,
      0
    );
    const liveIncome = transactions.reduce(
      (total, transaction) =>
        transaction.transaction_type === "income"
          ? total + (Number(transaction.amount) || 0)
          : total,
      0
    );

    return income + liveIncome - initialIncome;
  }, [expenses, income, transactions]);

  const currentSpent = useMemo(() => {
    const initialSpent = expenses.reduce(
      (total, transaction) =>
        isExpense(transaction)
          ? total + (Number(transaction.amount) || 0)
          : total,
      0
    );
    const liveSpent = transactions.reduce(
      (total, transaction) =>
        isExpense(transaction)
          ? total + (Number(transaction.amount) || 0)
          : total,
      0
    );

    return spent + liveSpent - initialSpent;
  }, [expenses, spent, transactions]);

  // Filter transaction history by selected category.
  const filteredTransactions = useMemo(() => {
    if (!selectedCategory) return transactions;

    return transactions.filter(
      (transaction) =>
        isExpense(transaction) &&
        categoryName(transaction.category) === selectedCategory
    );
  }, [transactions, selectedCategory]);

  const addTransactionOptimistically = useCallback(
    async (
      formData: FormData,
      transactionType: "expense" | "income"
    ): Promise<{ success?: boolean; error?: string }> => {
      const amount = Number(formData.get("amount"));
      const category = String(formData.get("category") || "Other").trim() || "Other";
      const note = String(formData.get("note") ?? "").trim();
      const optimisticId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2)}`;

      const dateParts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kuala_Lumpur",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(new Date());
      const today = `${dateParts.find((part) => part.type === "year")?.value ?? "0000"}-${dateParts.find((part) => part.type === "month")?.value ?? "00"}-${dateParts.find((part) => part.type === "day")?.value ?? "00"}`;

      const optimisticTransaction = {
        id: optimisticId,
        amount,
        category,
        note: note || null,
        spent_at: today,
        transaction_type: transactionType,
        period_id: periodId,
      } as unknown as Expense;

      // Update every dashboard component immediately, before the network request.
      updateTransactions((current) => [optimisticTransaction, ...current]);

      try {
        const result =
          transactionType === "income"
            ? await addBalance(formData)
            : await addExpense(formData);

        if (result.error || !result.transaction) {
          updateTransactions((current) =>
            current.filter((transaction) => transaction.id !== optimisticId)
          );
          return {
            error: result.error || "The transaction could not be saved. Please try again.",
          };
        }

        updateTransactions((current) =>
          current.map((transaction) =>
            transaction.id === optimisticId
              ? (result.transaction as unknown as Expense)
              : transaction
          )
        );

        return { success: true };
      } catch (error) {
        console.error("Transaction sync failed:", error);
        updateTransactions((current) =>
          current.filter((transaction) => transaction.id !== optimisticId)
        );
        return {
          error:
            error instanceof Error
              ? error.message
              : "Unable to sync this transaction. Please try again.",
        };
      }
    },
    [periodId, updateTransactions]
  );

  const restoreRemovedTransactions = useCallback(
    (removed: { transaction: Expense; index: number }[]) => {
      if (!removed.length) return;

      updateTransactions((current) => {
        const next = [...current];
        for (const item of [...removed].sort((a, b) => a.index - b.index)) {
          if (!next.some((transaction) => transaction.id === item.transaction.id)) {
            next.splice(Math.min(item.index, next.length), 0, item.transaction);
          }
        }
        return next;
      });
    },
    [updateTransactions]
  );

  const removeTransactionOptimistically = useCallback(
    async (id: string): Promise<{ success?: boolean; error?: string }> => {
      const current = transactionsRef.current;
      const index = current.findIndex((transaction) => transaction.id === id);
      if (index < 0) return { success: true };

      const removed = [{ transaction: current[index], index }];
      updateTransactions((items) => items.filter((transaction) => transaction.id !== id));

      const formData = new FormData();
      formData.set("id", id);

      try {
        const result = await deleteExpense(formData);
        if (result.error || !result.success) {
          restoreRemovedTransactions(removed);
          return { error: result.error || "Unable to remove this transaction." };
        }
        return { success: true };
      } catch (error) {
        restoreRemovedTransactions(removed);
        return {
          error:
            error instanceof Error
              ? error.message
              : "Unable to remove this transaction. Please try again.",
        };
      }
    },
    [restoreRemovedTransactions, updateTransactions]
  );

  const removeSelectedExpensesOptimistically = useCallback(
    async (ids: string[]): Promise<{ success?: boolean; error?: string; deletedCount?: number }> => {
      const uniqueIds = [...new Set(ids)];
      const current = transactionsRef.current;
      const removed = current
        .map((transaction, index) => ({ transaction, index }))
        .filter(({ transaction }) => uniqueIds.includes(transaction.id));

      if (!removed.length) {
        return { error: "Select at least one expense to remove." };
      }

      updateTransactions((items) =>
        items.filter((transaction) => !uniqueIds.includes(transaction.id))
      );

      const formData = new FormData();
      formData.set("period_id", periodId);
      uniqueIds.forEach((id) => formData.append("ids", id));

      try {
        const result = await deleteExpenses(formData);
        if (result.error || !result.success) {
          restoreRemovedTransactions(removed);
          return { error: result.error || "Unable to remove these expenses." };
        }

        const actuallyDeleted = new Set(result.deletedIds ?? []);
        const notDeleted = removed.filter(
          ({ transaction }) => !actuallyDeleted.has(transaction.id)
        );
        restoreRemovedTransactions(notDeleted);

        return {
          success: true,
          deletedCount: result.deletedCount ?? actuallyDeleted.size,
        };
      } catch (error) {
        restoreRemovedTransactions(removed);
        return {
          error:
            error instanceof Error
              ? error.message
              : "Unable to remove these expenses. Please try again.",
        };
      }
    },
    [periodId, restoreRemovedTransactions, updateTransactions]
  );

  // Track the active mobile navigation section.
  useEffect(() => {
    const sections: { id: string; tab: MobileTab }[] = [
      { id: "overview", tab: "overview" },
      { id: "categories", tab: "overview" },
      { id: "history", tab: "activity" },
    ];

    const elements = sections
      .map(({ id, tab }) => {
        const element = document.getElementById(id);
        return element ? { element, tab } : null;
      })
      .filter(
        (item): item is { element: HTMLElement; tab: MobileTab } =>
          Boolean(item)
      );

    if (!elements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

        if (!visible) return;

        const match = elements.find(
          ({ element }) => element === visible.target
        );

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

  // Mobile navigation.
  function navigateTo(tab: MobileTab) {
    if (tab === "add") {
      setActiveTab("add");
      openModal("expense");
      return;
    }

    setActiveTab(tab);

    const targetId = tab === "overview" ? "overview" : "history";

    document.getElementById(targetId)?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  }

  const selectCategory = useCallback((category: string | null) => {
    setSelectedCategory(category);
  }, []);

  const clearCategoryFilter = useCallback(() => {
    setSelectedCategory(null);
  }, []);

  const quickActionClass =
    "flex min-w-0 items-center justify-center gap-2 rounded-xl border border-line/80 bg-surface px-3 py-3 text-xs font-bold text-ink transition-colors hover:bg-surfaceHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage2";

  return (
    <main className="min-h-screen bg-[#F6F5F0] px-4 pb-32 pt-6 text-ink sm:px-6 sm:pt-8 lg:px-10 lg:pb-12 lg:py-10">
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <header className="mb-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-black text-[#172019]">
              <span className="text-xl font-bold">p</span>
            </div>

            <div>
              <p className="text-lg font-bold tracking-tight text-ink">
                pouch
              </p>
              <p className="text-xs font-medium text-ink2">
                Your money, organised.
              </p>
            </div>
          </div>

          <form action={signOut}>
            <button className="rounded-lg border border-line bg-surface px-4 py-2 text-xs font-bold text-ink2 transition-colors hover:bg-surfaceHover hover:text-ink">
              Sign out
            </button>
          </form>
        </header>

        {/* Dashboard greeting */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.4,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="mb-7"
        >
          <p className="mb-1 text-sm font-bold text-black">
            Your dashboard
          </p>

          <div className="flex flex-wrap items-center gap-1">
            <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              {greeting}, {displayName}!
            </h1>

            <UsernameEditor currentUsername={username} />
          </div>

          <p className="mt-2 text-sm font-medium text-ink2">
            Here's your {label.toLowerCase()} overview.
          </p>
        </motion.div>

        {/* Expense summary */}
        <ExpenseSummary
          expenses={expenseTransactions}
          periodStartDate={startDate}
        />

        <FinancialFeaturesProvider periodId={periodId}>
          {/* Two independent dashboard columns */}
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.92fr)] lg:gap-6">
            {/* LEFT COLUMN */}
            <div className="flex min-w-0 flex-col gap-5">
              {/* Balance card */}
              <section id="overview" className="min-w-0 scroll-mt-6">
                <BalanceCard
                  label={label}
                  budget={budget}
                  income={currentIncome}
                  spent={currentSpent}
                  daysLeft={daysLeft}
                  totalDays={totalDays}
                  startDate={startDate}
                  endDate={endDate}
                />
              </section>

              {/* Financial highlights */}
              <section
                id="financial-highlights"
                aria-label="Financial health and savings goals"
                className="min-w-0 scroll-mt-6"
              >
                <FinancialHighlights
                  budget={budget}
                  income={currentIncome}
                  spent={currentSpent}
                  daysLeft={daysLeft}
                  totalDays={totalDays}
                  expenses={expenseTransactions}
                />
              </section>

              {/* Quick actions */}
              <section
                aria-label="Money actions"
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {/* Add balance */}
                <button
                  type="button"
                  onClick={() => openModal("balance")}
                  className={quickActionClass}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#25372A] text-mint">
                    ＋
                  </span>

                  <span className="text-left leading-tight">
                    Add<br className="sm:hidden" /> balance
                  </span>
                </button>

                {/* Add expense */}
                <button
                  type="button"
                  onClick={() => openModal("expense")}
                  className={quickActionClass}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surfaceHover text-ink">
                    −
                  </span>

                  <span className="text-left leading-tight">
                    Add<br className="sm:hidden" /> expense
                  </span>
                </button>

                {/* Import statement */}
                <button
                  type="button"
                  onClick={() => openModal("import")}
                  className={quickActionClass}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surfaceHover text-ink">
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                    </svg>
                  </span>

                  <span className="text-left leading-tight">
                    Import<br className="sm:hidden" /> statement
                  </span>
                </button>

                {/* Remove expense */}
                <button
                  type="button"
                  onClick={() => openModal("delete")}
                  className={quickActionClass}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surfaceHover text-ink">
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" />
                    </svg>
                  </span>

                  <span className="text-left leading-tight">
                    Remove<br className="sm:hidden" /> expense
                  </span>
                </button>
              </section>

              {/* Category breakdown */}
              <section id="categories" className="min-w-0 scroll-mt-6">
                <CategoryBreakdown
                  expenses={expenseTransactions}
                  selectedCategory={selectedCategory}
                  onSelectCategory={selectCategory}
                />
              </section>
            </div>

            {/* RIGHT COLUMN */}
            <div className="flex min-w-0 flex-col gap-5">
              {/* Transaction history */}
              <section id="history" className="min-w-0 scroll-mt-6">
                <TransactionList
                  transactions={filteredTransactions}
                  filterLabel={selectedCategory}
                  onClearFilter={clearCategoryFilter}
                  onDelete={removeTransactionOptimistically}
                />
              </section>

              {/* Spending insights sits beside the category column */}
              <section className="min-w-0">
                <SpendingInsights expenses={expenseTransactions} />
              </section>
            </div>
          </div>
        </FinancialFeaturesProvider>
      </div>

      {/* Modal system */}
      <AnimatePresence>
        {activeModal && (
          <motion.div
            key="pouch-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.2,
            }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeModal();
              }
            }}
          >
            <motion.div
              initial={
                prefersReducedMotion
                  ? false
                  : { opacity: 0, y: 24, scale: 0.98 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 20, scale: 0.98 }
              }
              transition={{
                duration: prefersReducedMotion ? 0 : 0.25,
                ease: [0.22, 1, 0.36, 1],
              }}
              role="dialog"
              aria-modal="true"
              aria-label={
                activeModal === "balance"
                  ? "Add balance"
                  : activeModal === "expense"
                    ? "Add expense"
                    : activeModal === "import"
                      ? "Import statement"
                      : "Remove expenses"
              }
              className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surfaceRaised p-4 shadow-2xl sm:rounded-3xl sm:p-5"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-ink2">
                  Pouch
                </span>

                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close modal"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-ink2 transition-colors hover:bg-surfaceHover hover:text-ink"
                >
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {activeModal === "balance" && (
                <AddBalanceForm
                  periodId={periodId}
                  onAddTransaction={(formData) =>
                    addTransactionOptimistically(formData, "income")
                  }
                />
              )}

              {activeModal === "expense" && (
                <ExpenseForm
                  periodId={periodId}
                  onAddTransaction={(formData) =>
                    addTransactionOptimistically(formData, "expense")
                  }
                />
              )}

              {activeModal === "import" && (
                <ImportStatementForm periodId={periodId} onClose={closeModal} />
              )}

              {activeModal === "delete" && (
                <DeleteExpensesModal
                  expenses={expenseTransactions}
                  periodId={periodId}
                  onClose={closeModal}
                  onDeleteTransactions={removeSelectedExpensesOptimistically}
                />
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile navigation */}
      {/* <MobileNav
        activeTab={activeTab}
        onNavigate={navigateTo}
      /> */}
    </main>
  );
}
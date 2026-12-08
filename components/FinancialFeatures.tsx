"use client";

import {
  createRecurringExpense,
  createSavingsGoal,
  deleteRecurringExpense,
  deleteSavingsGoal,
  getFinancialFeatures,
  recordRecurringExpensePayment,
  setRecurringExpenseActive,
  updateRecurringExpense,
  updateSavingsGoal,
} from "@/app/dashboard/actions";
import type { Expense } from "@/components/types";
import { isExpense } from "@/components/types";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import {
  createContext,
  type FormEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";

type SavingsGoal = {
  id: string;
  name: string;
  target_amount: number | string;
  saved_amount: number | string;
  target_date: string | null;
  created_at: string;
};

type RecurringExpense = {
  id: string;
  name: string;
  amount: number | string;
  category: string;
  note: string | null;
  frequency: "weekly" | "monthly" | "yearly";
  next_due_date: string;
  is_active: boolean;
  created_at: string;
};

type FeatureData = {
  goals: SavingsGoal[];
  recurringExpenses: RecurringExpense[];
};

type ActionResult = {
  success?: boolean;
  error?: string;
};

type ServerAction = (formData: FormData) => Promise<ActionResult>;

type FinancialFeatureContextValue = FeatureData & {
  loading: boolean;
  loadError: string | null;
  refreshFeatures: () => Promise<void>;
};

type FinancialFeatureProps = {
  budget: number;
  income: number;
  spent: number;
  daysLeft: number;
  totalDays: number;
  expenses: Expense[];
};

type FinancialFeaturesProps = FinancialFeatureProps & {
  periodId: string;
};

const FinancialFeatureContext = createContext<FinancialFeatureContextValue | null>(
  null
);

function money(value: number) {
  return `RM ${value.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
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

function formatDate(value: string | null) {
  if (!value) return "No deadline";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return "No deadline";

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

      dailyTotals.set(date, (dailyTotals.get(date) ?? 0) + amount);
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
      previousWeekTotal,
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

export function FinancialFeaturesProvider({
  periodId,
  children,
}: {
  periodId: string;
  children: ReactNode;
}) {
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [recurringExpenses, setRecurringExpenses] = useState<RecurringExpense[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshFeatures = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    try {
      const data = (await getFinancialFeatures(periodId)) as FeatureData;
      setGoals(data.goals ?? []);
      setRecurringExpenses(data.recurringExpenses ?? []);
    } catch (error) {
      console.error("Unable to load financial features:", error);

      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load your financial features."
      );
    } finally {
      setLoading(false);
    }
  }, [periodId]);

  useEffect(() => {
    void refreshFeatures();
  }, [refreshFeatures]);

  const value = useMemo(
    () => ({
      goals,
      recurringExpenses,
      loading,
      loadError,
      refreshFeatures,
    }),
    [goals, recurringExpenses, loading, loadError, refreshFeatures]
  );

  return (
    <FinancialFeatureContext.Provider value={value}>
      {children}
    </FinancialFeatureContext.Provider>
  );
}

function useFinancialFeatureData() {
  const context = useContext(FinancialFeatureContext);

  if (!context) {
    throw new Error(
      "Financial feature components must be rendered inside FinancialFeaturesProvider."
    );
  }

  return context;
}

function useFeatureActions() {
  const router = useRouter();
  const { refreshFeatures } = useFinancialFeatureData();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
    action: ServerAction,
    successMessage: string,
    resetAfterSuccess = false
  ) {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);

    setFeedback(null);
    setActionError(null);

    startTransition(async () => {
      try {
        const result = await action(formData);

        if (result.error) {
          setActionError(result.error);
          return;
        }

        setFeedback(successMessage);

        if (resetAfterSuccess) {
          form.reset();
        }

        await refreshFeatures();
        router.refresh();
      } catch (error) {
        console.error("Financial feature action failed:", error);

        setActionError(
          error instanceof Error
            ? error.message
            : "Something went wrong. Please try again."
        );
      }
    });
  }

  return { feedback, actionError, isPending, handleSubmit };
}

function FeatureCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <div className="mb-4">
        <h2 className="text-sm font-bold tracking-tight text-ink">
          {title}
        </h2>

        {description && (
          <p className="mt-1 text-xs leading-relaxed text-ink2">
            {description}
          </p>
        )}
      </div>

      {children}
    </section>
  );
}

function ProgressBar({
  value,
  trackClass = "bg-line",
  fillClass = "bg-sage2",
}: {
  value: number;
  trackClass?: string;
  fillClass?: string;
}) {
  return (
    <div
      className={`h-2 overflow-hidden rounded-full ${trackClass}`}
      role="progressbar"
      aria-valuenow={Math.round(clamp(value) * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${fillClass}`}
        style={{ width: `${clamp(value) * 100}%` }}
      />
    </div>
  );
}

function FeatureMessages({
  feedback,
  actionError,
}: {
  feedback: string | null;
  actionError: string | null;
}) {
  if (!feedback && !actionError) return null;

  return (
    <div
      role={actionError ? "alert" : "status"}
      className={`rounded-xl border px-4 py-3 text-xs ${
        actionError
          ? "border-[#A85F4B]/30 bg-[#A85F4B]/10 text-[#F0B4A3]"
          : "border-mint/20 bg-[#25372A] text-mint"
      }`}
    >
      {actionError || feedback}
    </div>
  );
}

function CreateSavingsGoalModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { refreshFeatures } = useFinancialFeatureData();
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [savedAmount, setSavedAmount] = useState("0");
  const [targetDate, setTargetDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const closeModal = useCallback(() => {
    if (isPending) return;

    setError(null);
    setName("");
    setTargetAmount("");
    setSavedAmount("0");
    setTargetDate("");
    onClose();
  }, [isPending, onClose]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeModal();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, closeModal]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const formData = new FormData(event.currentTarget);
    const parsedAmount = Number(targetAmount);
    const parsedSavedAmount = Number(savedAmount);

    if (!name.trim()) {
      setError("Give your savings goal a name first.");
      return;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Enter a target amount greater than zero.");
      return;
    }

    if (
      !Number.isFinite(parsedSavedAmount) ||
      parsedSavedAmount < 0 ||
      parsedSavedAmount > parsedAmount
    ) {
      setError("The amount already saved must be between RM 0 and your target amount.");
      return;
    }

    startTransition(async () => {
      try {
        const result = await createSavingsGoal(formData);

        if (result.error) {
          setError(result.error);
          return;
        }

        await refreshFeatures();
        router.refresh();

        setName("");
        setTargetAmount("");
        setSavedAmount("0");
        setTargetDate("");
        setError(null);
        onClose();
      } catch (submitError) {
        console.error("Unable to create savings goal:", submitError);
        setError(
          submitError instanceof Error
            ? submitError.message
            : "Something went wrong. Please try again."
        );
      }
    });
  }

  const amountPreview = Number(targetAmount);
  const savedPreview = Number(savedAmount);
  const hasValidAmount = Number.isFinite(amountPreview) && amountPreview > 0;
  const hasValidSavedAmount =
    Number.isFinite(savedPreview) && savedPreview >= 0 && savedPreview <= amountPreview;
  const createProgress =
    hasValidAmount && hasValidSavedAmount ? clamp(savedPreview / amountPreview) : 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="create-savings-goal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <motion.section
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, y: 28, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 20, scale: 0.98 }
            }
            transition={{
              duration: prefersReducedMotion ? 0 : 0.28,
              ease: [0.22, 1, 0.36, 1],
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-savings-goal-title"
            aria-describedby="create-savings-goal-description"
            className="relative max-h-[min(92dvh,720px)] w-full max-w-md overflow-y-auto rounded-t-[28px] border border-line bg-surfaceRaised p-5 text-ink shadow-2xl sm:rounded-[28px] sm:p-6"
          >
            <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-line sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-mint/15 bg-[#25372A] text-mint">
                  <svg
                    width="21"
                    height="21"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 3v18M3 12h18" />
                    <circle cx="12" cy="12" r="9" />
                  </svg>
                </div>

                <div className="min-w-0 pt-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sage2">
                    SAVINGS GOAL
                  </p>
                  <h2
                    id="create-savings-goal-title"
                    className="mt-1 text-xl font-bold tracking-tight text-ink sm:text-2xl"
                  >
                    Start something big.
                  </h2>
                  <p
                    id="create-savings-goal-description"
                    className="mt-1 text-xs leading-relaxed text-ink2"
                  >
                    Give your next milestone a name and a target.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={isPending}
                aria-label="Close savings goal form"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-ink2 transition-transform duration-200 hover:scale-105 active:scale-95 disabled:opacity-50"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="m18 6-12 12M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="savings-goal-name"
                  className="mb-2 block text-xs font-semibold text-ink2"
                >
                  Goal name
                </label>
                <input
                  id="savings-goal-name"
                  name="name"
                  type="text"
                  required
                  autoFocus
                  maxLength={48}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. New laptop, holiday, emergency fund"
                  className={fieldClass}
                />
              </div>

              <div>
                <label
                  htmlFor="savings-goal-target"
                  className="mb-2 block text-xs font-semibold text-ink2"
                >
                  Target amount
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink2">
                    RM
                  </span>
                  <input
                    id="savings-goal-target"
                    name="target_amount"
                    type="number"
                    required
                    min="0.01"
                    max="9999999999.99"
                    step="0.01"
                    inputMode="decimal"
                    value={targetAmount}
                    onChange={(event) => setTargetAmount(event.target.value)}
                    placeholder="0.00"
                    className={`${fieldClass} pl-12 tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="savings-goal-saved"
                  className="mb-2 block text-xs font-semibold text-ink2"
                >
                  Amount already saved
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink2">
                    RM
                  </span>
                  <input
                    id="savings-goal-saved"
                    name="saved_amount"
                    type="number"
                    min="0"
                    required
                    max={hasValidAmount ? amountPreview : undefined}
                    step="0.01"
                    inputMode="decimal"
                    value={savedAmount}
                    onChange={(event) => setSavedAmount(event.target.value)}
                    placeholder="0.00"
                    className={`${fieldClass} pl-12 tabular-nums`}
                  />
                </div>
                <p className="mt-1.5 text-[10px] text-ink2">
                  Enter what you have saved so far. Leave it at 0 if you are starting fresh.
                </p>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor="savings-goal-date"
                    className="text-xs font-semibold text-ink2"
                  >
                    Target date
                  </label>
                  <span className="text-[10px] font-medium text-ink2">
                    Optional
                  </span>
                </div>
                <input
                  id="savings-goal-date"
                  name="target_date"
                  type="date"
                  value={targetDate}
                  onChange={(event) => setTargetDate(event.target.value)}
                  className={fieldClass}
                />
              </div>

              <div className="rounded-2xl border border-line bg-surface p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink2">
                  GOAL PREVIEW
                </p>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">
                      {name.trim() || "Your next milestone"}
                    </p>
                    <p className="mt-1 text-[11px] text-ink2">
                      {targetDate
                        ? `Target date · ${formatDate(targetDate)}`
                        : "No deadline set"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-lg font-bold tracking-tight text-ink tabular-nums">
                      {hasValidAmount ? money(amountPreview) : "RM 0.00"}
                    </p>
                    <p className="mt-0.5 text-[10px] text-ink2 tabular-nums">
                      {hasValidSavedAmount ? `${money(savedPreview)} saved` : "Check saved amount"}
                    </p>
                  </div>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full rounded-full bg-sage2 transition-[width] duration-500"
                    style={{ width: `${createProgress * 100}%` }}
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#A85F4B]/30 bg-[#A85F4B]/10 px-3 py-2.5 text-xs text-[#A85F4B]"
                >
                  {error}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isPending}
                  className={`${savingsSecondaryButtonClass} min-h-11 sm:min-w-28`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isPending ||
                    !name.trim() ||
                    !hasValidAmount ||
                    !hasValidSavedAmount
                  }
                  className={`${savingsButtonClass} min-h-11 sm:min-w-36`}
                >
                  {isPending ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-mint/30 border-t-mint" />
                      Creating...
                    </span>
                  ) : (
                    "Create goal"
                  )}
                </button>
              </div>
            </form>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ManageSavingsGoalsModal({
  open,
  goals,
  onClose,
}: {
  open: boolean;
  goals: SavingsGoal[];
  onClose: () => void;
}) {
  const { refreshFeatures } = useFinancialFeatureData();
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [deleteConfirmationGoalId, setDeleteConfirmationGoalId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [savedAmount, setSavedAmount] = useState("0");
  const [targetDate, setTargetDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const closeModal = useCallback(() => {
    if (isPending) return;
    setEditingGoalId(null);
    setDeleteConfirmationGoalId(null);
    setError(null);
    setFeedback(null);
    onClose();
  }, [isPending, onClose]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeModal();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, closeModal]);

  function selectGoal(goal: SavingsGoal) {
    if (editingGoalId === goal.id) {
      setEditingGoalId(null);
      setDeleteConfirmationGoalId(null);
      setError(null);
      return;
    }

    setEditingGoalId(goal.id);
    setDeleteConfirmationGoalId(null);
    setName(goal.name);
    setTargetAmount(String(Number(goal.target_amount) || ""));
    setSavedAmount(String(Number(goal.saved_amount) || 0));
    setTargetDate(goal.target_date?.slice(0, 10) ?? "");
    setError(null);
    setFeedback(null);
  }

  function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);

    const formData = new FormData(event.currentTarget);
    const target = Number(targetAmount);
    const saved = Number(savedAmount);

    if (!name.trim()) {
      setError("Give your savings goal a name first.");
      return;
    }

    if (!Number.isFinite(target) || target <= 0) {
      setError("Enter a target amount greater than zero.");
      return;
    }

    if (!Number.isFinite(saved) || saved < 0 || saved > target) {
      setError("The amount already saved must be between RM 0 and your target amount.");
      return;
    }

    startTransition(async () => {
      try {
        const result = await updateSavingsGoal(formData);

        if (result.error) {
          setError(result.error);
          return;
        }

        await refreshFeatures();
        router.refresh();
        setEditingGoalId(null);
        setDeleteConfirmationGoalId(null);
        setError(null);
        setFeedback(`${name.trim()} was updated successfully.`);
      } catch (updateError) {
        console.error("Unable to update savings goal:", updateError);
        setError(
          updateError instanceof Error
            ? updateError.message
            : "Unable to update this savings goal. Please try again."
        );
      }
    });
  }

  function handleDeleteGoal(goal: SavingsGoal) {
    if (isPending) return;

    setError(null);
    setFeedback(null);

    const formData = new FormData();
    formData.set("id", goal.id);

    startTransition(async () => {
      try {
        const result = await deleteSavingsGoal(formData);

        if (result.error) {
          setError(result.error);
          setDeleteConfirmationGoalId(goal.id);
          return;
        }

        await refreshFeatures();
        router.refresh();
        setEditingGoalId(null);
        setDeleteConfirmationGoalId(null);
        setError(null);
        setFeedback(`${goal.name} was deleted.`);
      } catch (deleteError) {
        console.error("Unable to delete savings goal:", deleteError);
        setError(
          deleteError instanceof Error
            ? deleteError.message
            : "Unable to delete this savings goal. Please try again."
        );
        setDeleteConfirmationGoalId(goal.id);
      }
    });
  }

  const parsedTarget = Number(targetAmount);
  const parsedSaved = Number(savedAmount);
  const editorProgress =
    parsedTarget > 0 && parsedSaved >= 0
      ? clamp(parsedSaved / parsedTarget)
      : 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="manage-savings-goals-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
          className="fixed inset-0 z-[91] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <motion.section
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, y: 28, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 20, scale: 0.98 }
            }
            transition={{
              duration: prefersReducedMotion ? 0 : 0.28,
              ease: [0.22, 1, 0.36, 1],
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="manage-savings-goals-title"
            className="relative max-h-[min(92dvh,780px)] w-full max-w-xl overflow-y-auto rounded-t-[28px] border border-line bg-surfaceRaised p-5 text-ink shadow-2xl sm:rounded-[28px] sm:p-6"
          >
            <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-line sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-mint/15 bg-[#25372A] text-mint">
                  <svg
                    width="21"
                    height="21"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M4 19V5m0 14h16M8 15l3-4 3 2 5-7" />
                  </svg>
                </div>

                <div className="min-w-0 pt-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sage2">
                    YOUR PROGRESS
                  </p>
                  <h2
                    id="manage-savings-goals-title"
                    className="mt-1 text-xl font-bold tracking-tight text-ink sm:text-2xl"
                  >
                    Manage savings goals
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-ink2">
                    Select a goal to update its details and the amount you have saved.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={isPending}
                aria-label="Close savings goals manager"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-ink2 transition-transform duration-200 hover:scale-105 active:scale-95 disabled:opacity-50"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="m18 6-12 12M6 6l12 12" />
                </svg>
              </button>
            </div>

            {feedback && (
              <div
                role="status"
                className="mt-5 rounded-xl border border-mint/20 bg-[#25372A] px-3 py-2.5 text-xs text-mint"
              >
                {feedback}
              </div>
            )}

            {goals.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-line bg-surface p-6 text-center sm:p-8">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#25372A] text-mint">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </div>
                <p className="mt-4 text-sm font-bold text-ink">
                  No savings goals yet
                </p>
                <p className="mt-1 text-xs text-ink2">
                  Use the plus button on your Savings Goals card to create your first goal.
                </p>
              </div>
            ) : (
              <div className="mt-6 space-y-3">
                {goals.map((goal) => {
                  const target = Number(goal.target_amount) || 0;
                  const saved = Number(goal.saved_amount) || 0;
                  const progress = target > 0 ? clamp(saved / target) : 0;
                  const isEditing = editingGoalId === goal.id;

                  return (
                    <div
                      key={goal.id}
                      className={`overflow-hidden rounded-2xl border ${
                        isEditing
                          ? "border-sage2/50 bg-surface"
                          : "border-line bg-surface"
                      }`}
                    >
                      <motion.button
                        type="button"
                        onClick={() => selectGoal(goal)}
                        aria-expanded={isEditing}
                        whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.995 }}
                        transition={{ duration: 0.16, ease: "easeOut" }}
                        className="w-full p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-sage2 focus-visible:ring-inset"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-ink">
                              {goal.name}
                            </p>
                            <p className="mt-1 text-[11px] text-ink2 tabular-nums">
                              {money(saved)} saved of {money(target)}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-xs font-bold text-ink2 tabular-nums">
                              {Math.round(progress * 100)}%
                            </span>
                            <span
                              className={`flex h-7 w-7 items-center justify-center rounded-full border border-line text-ink2 transition-transform duration-200 ${
                                isEditing ? "rotate-180" : ""
                              }`}
                              aria-hidden="true"
                            >
                              <svg
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="m6 9 6 6 6-6" />
                              </svg>
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
                          <div
                            className="h-full rounded-full bg-sage2 transition-[width] duration-500"
                            style={{ width: `${progress * 100}%` }}
                          />
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-ink2">
                          <span>
                            {goal.target_date
                              ? `Target · ${formatDate(goal.target_date)}`
                              : "No deadline"}
                          </span>
                          <span className="font-semibold text-ink2">
                            {isEditing ? "Close editor" : "Edit goal"}
                          </span>
                        </div>
                      </motion.button>

                      <AnimatePresence initial={false}>
                        {isEditing && (
                          <motion.div
                            key={`edit-${goal.id}`}
                            initial={
                              prefersReducedMotion
                                ? false
                                : { opacity: 0, height: 0 }
                            }
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{
                              opacity: 0,
                              height: 0,
                            }}
                            transition={{
                              duration: prefersReducedMotion ? 0 : 0.24,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className="overflow-hidden"
                          >
                            <form
                              onSubmit={handleUpdate}
                              className="space-y-4 border-t border-line px-4 pb-4 pt-4"
                            >
                              <input type="hidden" name="id" value={goal.id} />

                              <div>
                                <label
                                  htmlFor={`edit-goal-name-${goal.id}`}
                                  className="mb-2 block text-xs font-semibold text-ink2"
                                >
                                  Goal name
                                </label>
                                <input
                                  id={`edit-goal-name-${goal.id}`}
                                  name="name"
                                  type="text"
                                  required
                                  maxLength={48}
                                  value={name}
                                  onChange={(event) => setName(event.target.value)}
                                  className={fieldClass}
                                />
                              </div>

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                  <label
                                    htmlFor={`edit-goal-target-${goal.id}`}
                                    className="mb-2 block text-xs font-semibold text-ink2"
                                  >
                                    Target amount
                                  </label>
                                  <div className="relative">
                                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink2">
                                      RM
                                    </span>
                                    <input
                                      id={`edit-goal-target-${goal.id}`}
                                      name="target_amount"
                                      type="number"
                                      required
                                      min="0.01"
                                      max="9999999999.99"
                                      step="0.01"
                                      inputMode="decimal"
                                      value={targetAmount}
                                      onChange={(event) =>
                                        setTargetAmount(event.target.value)
                                      }
                                      className={`${fieldClass} pl-12 tabular-nums`}
                                    />
                                  </div>
                                </div>

                                <div>
                                  <label
                                    htmlFor={`edit-goal-saved-${goal.id}`}
                                    className="mb-2 block text-xs font-semibold text-ink2"
                                  >
                                    Amount already saved
                                  </label>
                                  <div className="relative">
                                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink2">
                                      RM
                                    </span>
                                    <input
                                      id={`edit-goal-saved-${goal.id}`}
                                      name="saved_amount"
                                      type="number"
                                      required
                                      min="0"
                                      max={parsedTarget > 0 ? parsedTarget : undefined}
                                      step="0.01"
                                      inputMode="decimal"
                                      value={savedAmount}
                                      onChange={(event) =>
                                        setSavedAmount(event.target.value)
                                      }
                                      className={`${fieldClass} pl-12 tabular-nums`}
                                    />
                                  </div>
                                </div>
                              </div>

                              <div>
                                <div className="mb-2 flex items-center justify-between gap-2">
                                  <label
                                    htmlFor={`edit-goal-date-${goal.id}`}
                                    className="text-xs font-semibold text-ink2"
                                  >
                                    Target date
                                  </label>
                                  <span className="text-[10px] text-ink2">Optional</span>
                                </div>
                                <input
                                  id={`edit-goal-date-${goal.id}`}
                                  name="target_date"
                                  type="date"
                                  value={targetDate}
                                  onChange={(event) =>
                                    setTargetDate(event.target.value)
                                  }
                                  className={fieldClass}
                                />
                              </div>

                              <div className="rounded-xl bg-surfaceRaised p-3">
                                <div className="flex items-center justify-between gap-3 text-xs">
                                  <span className="font-medium text-ink2">
                                    Progress preview
                                  </span>
                                  <span className="font-bold text-ink tabular-nums">
                                    {Math.round(editorProgress * 100)}%
                                  </span>
                                </div>
                                <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
                                  <div
                                    className="h-full rounded-full bg-sage2 transition-[width] duration-300"
                                    style={{ width: `${editorProgress * 100}%` }}
                                  />
                                </div>
                                <p className="mt-2 text-[10px] text-ink2 tabular-nums">
                                  {Number.isFinite(parsedSaved) && parsedSaved >= 0
                                    ? money(parsedSaved)
                                    : "RM 0.00"} of {Number.isFinite(parsedTarget) && parsedTarget > 0
                                    ? money(parsedTarget)
                                    : "RM 0.00"}
                                </p>
                              </div>

                              {error && (
                                <div
                                  role="alert"
                                  className="rounded-xl border border-[#A85F4B]/30 bg-[#A85F4B]/10 px-3 py-2.5 text-xs text-[#A85F4B]"
                                >
                                  {error}
                                </div>
                              )}

                              {deleteConfirmationGoalId === goal.id && (
                                <motion.div
                                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: 6 }}
                                  transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
                                  role="alert"
                                  className="rounded-xl border border-[#A85F4B]/25 bg-[#A85F4B]/[0.06] p-3"
                                >
                                  <p className="text-xs font-bold text-ink">
                                    Delete “{goal.name}”?
                                  </p>
                                  <p className="mt-1 text-[11px] leading-relaxed text-ink2">
                                    This permanently removes this savings goal and its progress. This cannot be undone.
                                  </p>
                                  {error && (
                                    <p className="mt-2 text-[11px] text-[#A85F4B]">
                                      {error}
                                    </p>
                                  )}
                                  <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDeleteConfirmationGoalId(null);
                                        setError(null);
                                      }}
                                      disabled={isPending}
                                      className={`${savingsSecondaryButtonClass} min-h-9 sm:min-w-20`}
                                    >
                                      Keep goal
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteGoal(goal)}
                                      disabled={isPending}
                                      className={`${savingsDeleteButtonClass} min-h-9 border border-[#A85F4B]/25 bg-[#A85F4B]/[0.06] sm:min-w-28`}
                                    >
                                      {isPending ? "Deleting..." : "Delete permanently"}
                                    </button>
                                  </div>
                                </motion.div>
                              )}

                              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteConfirmationGoalId(goal.id);
                                    setError(null);
                                  }}
                                  disabled={isPending}
                                  className={`${savingsDeleteButtonClass} min-h-10 self-start border border-transparent`}
                                >
                                  <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" />
                                  </svg>
                                  Delete goal
                                </button>

                                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingGoalId(null);
                                      setDeleteConfirmationGoalId(null);
                                      setError(null);
                                    }}
                                    disabled={isPending}
                                    className={`${savingsSecondaryButtonClass} min-h-10 sm:min-w-24`}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={
                                      isPending ||
                                      !name.trim() ||
                                      !(parsedTarget > 0) ||
                                      !Number.isFinite(parsedSaved) ||
                                      parsedSaved < 0 ||
                                      parsedSaved > parsedTarget
                                    }
                                    className={`${savingsButtonClass} min-h-10 sm:min-w-32`}
                                  >
                                    {isPending ? "Saving..." : "Save changes"}
                                  </button>
                                </div>
                              </div>
                            </form>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-5 flex justify-end border-t border-line pt-4">
              <button
                type="button"
                onClick={closeModal}
                disabled={isPending}
                className={`${savingsSecondaryButtonClass} min-h-10 min-w-24`}
              >
                Done
              </button>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const fieldClass =
  "min-w-0 w-full rounded-xl border border-line bg-surfaceRaised px-3 py-2.5 text-sm text-ink outline-none transition focus:border-sage2 focus:ring-2 focus:ring-sage2/20";

const buttonClass =
  "inline-flex items-center justify-center rounded-xl bg-[#25372A] px-4 py-2.5 text-xs font-bold text-mint transition hover:bg-[#304634] disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButtonClass =
  "inline-flex items-center justify-center rounded-xl border border-line px-3 py-2 text-xs font-bold text-ink2 transition hover:bg-surfaceHover hover:text-ink disabled:opacity-50";

// Savings-goal controls use movement instead of hover colour changes.
const savingsButtonClass =
  "inline-flex items-center justify-center rounded-xl bg-[#25372A] px-4 py-2.5 text-xs font-bold text-mint transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50";

const savingsSecondaryButtonClass =
  "inline-flex items-center justify-center rounded-xl border border-line px-3 py-2 text-xs font-bold text-ink2 transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50";

const savingsDeleteButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-[#A85F4B] transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50";

/** Render compact savings and health tiles before the dashboard's money actions. */
export function FinancialHighlights({
  budget,
  income,
  spent,
  daysLeft,
  totalDays,
  expenses,
}: FinancialFeatureProps) {
  const { goals, loading, loadError, refreshFeatures } =
    useFinancialFeatureData();
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [manageGoalsOpen, setManageGoalsOpen] = useState(false);
  const today = useMalaysiaToday();
  const insights = useSpendingInsights(expenses, today);

  const totalAvailable = Math.max(0, budget + income);

  const goalSaved = goals.reduce(
    (total, goal) => total + (Number(goal.saved_amount) || 0),
    0
  );

  const goalTarget = goals.reduce(
    (total, goal) => total + (Number(goal.target_amount) || 0),
    0
  );

  const healthScore = useMemo(() => {
    const elapsedRatio =
      totalDays > 0 ? clamp((totalDays - daysLeft) / totalDays) : 0;

    const usedRatio =
      totalAvailable > 0 ? spent / totalAvailable : spent > 0 ? 1 : 0;

    const remainingScore =
      totalAvailable > 0
        ? 40 * clamp((totalAvailable - spent) / totalAvailable)
        : 0;

    const pacePenalty = clamp(
      Math.max(0, usedRatio - elapsedRatio) /
        Math.max(0.15, 1 - elapsedRatio)
    );

    const paceScore = 30 * (1 - pacePenalty);

    const savingsProgress =
      goals.length > 0
        ? goals.reduce((total, goal) => {
            const target = Number(goal.target_amount) || 0;
            const saved = Number(goal.saved_amount) || 0;

            return total + (target > 0 ? clamp(saved / target) : 0);
          }, 0) / goals.length
        : 0.5;

    const savingsScore = 20 * savingsProgress;

    const trendScore =
      insights && insights.previousWeekTotal > 0
        ? 10 *
          clamp(
            1 -
              Math.max(
                0,
                (insights.thisWeekTotal - insights.previousWeekTotal) /
                  insights.previousWeekTotal
              )
          )
        : 5;

    return Math.round(
      clamp(
        remainingScore + paceScore + savingsScore + trendScore,
        0,
        100
      )
    );
  }, [daysLeft, goals, insights, spent, totalAvailable, totalDays]);

  const savingsProgress = goalTarget > 0 ? clamp(goalSaved / goalTarget) : 0;

  const cardClass =
    "min-w-0 rounded-2xl border border-white/10 bg-cardDark p-4 text-onDark shadow-sm transition-transform duration-200 hover:-translate-y-0.5 sm:p-5";

  const plusClass =
    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-base font-medium leading-none text-onDark2";

  return (
    <>
      <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4">
      {loadError && (
        <div
          role="alert"
          className="col-span-2 rounded-xl border border-[#A85F4B]/30 bg-[#A85F4B]/10 px-4 py-3 text-xs text-[#F0B4A3]"
        >
          {loadError}
          <button
            type="button"
            onClick={() => void refreshFeatures()}
            className="ml-2 font-bold underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      )}

      <article
        className={`${cardClass} relative isolate overflow-hidden`}
        aria-label="Savings goals"
        style={{
          backgroundImage: `linear-gradient(90deg, rgba(156, 163, 175, 0.32) 0%, rgba(156, 163, 175, 0.32) ${loading ? 0 : savingsProgress * 100}%, transparent ${loading ? 0 : savingsProgress * 100}%, transparent 100%)`,
        }}
      >
        <div className="relative z-10">
          <div className="flex items-center justify-between gap-2">
            <h2 className="min-w-0 text-xs font-semibold text-onDark2 sm:text-sm">
              Savings goals
            </h2>
            <button
              type="button"
              onClick={() => setGoalModalOpen(true)}
              aria-label="Create a savings goal"
              className={`${plusClass} cursor-pointer transition-transform duration-200 hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage2`}
            >
              +
            </button>
          </div>

          <p className="mt-4 truncate text-xl font-bold tracking-tight text-onDark tabular-nums sm:text-2xl">
            {loading ? "—" : money(goalSaved)}
          </p>
          <p className="mt-1 truncate text-[10px] font-medium text-onDark2 sm:text-xs">
            {loading
              ? "Loading savings"
              : goals.length === 0
                ? "No savings goals yet"
                : `of ${money(goalTarget)} target`}
          </p>

          <button
            type="button"
            onClick={() => setManageGoalsOpen(true)}
            className="group mt-3 inline-flex items-center gap-1 text-[10px] font-bold text-onDark2 transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage2 focus-visible:ring-offset-2 focus-visible:ring-offset-cardDark sm:text-[11px]"
          >
            Manage goals
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="transition-transform duration-200 group-hover:translate-x-0.5"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>
      </article>

      <article className={cardClass} aria-label="Financial health score">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 text-xs font-semibold text-onDark2 sm:text-sm">
            Financial health score
          </h2>
          <span className={plusClass} aria-hidden="true">
            +
          </span>
        </div>

        <p className="mt-4 flex items-baseline gap-1.5">
          <span className="text-3xl font-bold tracking-tight text-onDark tabular-nums sm:text-4xl">
            {loading ? "—" : healthScore}
          </span>
          <span className="text-[11px] font-medium text-onDark2 sm:text-xs">
            / 100
          </span>
        </p>
      </article>
    </div>

      <CreateSavingsGoalModal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
      />

      <ManageSavingsGoalsModal
        open={manageGoalsOpen}
        goals={goals}
        onClose={() => setManageGoalsOpen(false)}
      />
    </>
  );
}

export default function FinancialFeatures({
  budget,
  income,
  spent,
  daysLeft,
  periodId,
  expenses,
}: FinancialFeaturesProps) {
  const { goals, recurringExpenses, loading } = useFinancialFeatureData();
  const { feedback, actionError, isPending, handleSubmit } =
    useFeatureActions();
  const today = useMalaysiaToday();
  const insights = useSpendingInsights(expenses, today);

  const activeRecurring = recurringExpenses.filter((item) => item.is_active);
  const totalAvailable = Math.max(0, budget + income);
  const remaining = budget + income - spent;
  const safeRemaining = Math.max(0, remaining);
  const allowanceDays = Math.max(1, daysLeft);
  const dailyAllowance = safeRemaining / allowanceDays;
  const spendingProgress =
    totalAvailable > 0 ? clamp(spent / totalAvailable) : 0;

  const goalSaved = goals.reduce(
    (total, goal) => total + (Number(goal.saved_amount) || 0),
    0
  );

  const goalTotal = goals.reduce(
    (total, goal) => total + (Number(goal.target_amount) || 0),
    0
  );

  const upcomingRecurring = activeRecurring
    .slice()
    .sort((a, b) => a.next_due_date.localeCompare(b.next_due_date));

  return (
    <section aria-label="Financial tools" className="mt-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-mint">
            Money tools
          </p>

          <h2 className="mt-1 text-xl font-bold tracking-tight text-ink sm:text-2xl">
            Stay ahead of your money.
          </h2>

          <p className="mt-1 text-xs text-ink2">
            Small insights to help you manage your budget.
          </p>
        </div>

        {loading && (
          <span className="text-xs font-medium text-ink2">
            Updating your data...
          </span>
        )}
      </div>

      <FeatureMessages feedback={feedback} actionError={actionError} />

      {/* Daily spending allowance stays in the original financial tools area. */}
      <FeatureCard
        title="Daily spending allowance"
        description="A suggested daily limit based on the money you have left and the days remaining."
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-ink2">
              Suggested amount per day
            </p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-ink tabular-nums">
              {money(dailyAllowance)}
            </p>
          </div>

          <div className="rounded-xl bg-[#25372A] px-3 py-2 text-right">
            <p className="text-[10px] font-medium text-mint/80">Remaining</p>
            <p className="mt-0.5 text-sm font-bold text-mint tabular-nums">
              {money(remaining)}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 flex justify-between gap-2 text-[11px]">
            <span className="font-medium text-ink2">Budget used</span>
            <span className="font-bold text-ink tabular-nums">
              {Math.round(spendingProgress * 100)}%
            </span>
          </div>

          <ProgressBar value={spendingProgress} />
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
          <span className="text-ink2">Days remaining</span>
          <span className="font-bold text-ink">
            {Math.max(0, daysLeft)} days
          </span>
        </div>

        {remaining <= 0 && (
          <p className="mt-3 rounded-xl bg-[#A85F4B]/10 px-3 py-2 text-xs text-[#A85F4B]">
            Your available budget has been used. Review your remaining
            expenses before spending more.
          </p>
        )}
      </FeatureCard>

      {/* Spending insights stay in the original financial tools area. */}
      <FeatureCard
        title="Spending insights"
        description="A quick look at where your money is going."
      >
        {!insights ? (
          <p className="text-xs text-ink2">
            Preparing your spending insights...
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl bg-surfaceRaised p-3">
              <p className="text-[11px] font-medium text-ink2">This week</p>
              <p className="mt-1 text-lg font-bold text-ink tabular-nums">
                {money(insights.thisWeekTotal)}
              </p>
              <p className="mt-1 text-[10px] text-ink2">
                {insights.weeklyChange === null
                  ? "No previous week comparison"
                  : insights.weeklyChange === 0
                    ? "No change from last week"
                    : `${insights.weeklyChange > 0 ? "+" : ""}${insights.weeklyChange.toFixed(1)}% vs last week`}
              </p>
            </div>

            <div className="rounded-xl bg-surfaceRaised p-3">
              <p className="text-[11px] font-medium text-ink2">
                Highest spending category
              </p>
              <p className="mt-1 truncate text-lg font-bold text-ink">
                {insights.topCategory?.name ?? "No data yet"}
              </p>
              <p className="mt-1 text-[10px] text-ink2 tabular-nums">
                {insights.topCategory
                  ? money(insights.topCategory.amount)
                  : "Add expenses to see insights"}
              </p>
            </div>

            <div className="rounded-xl bg-surfaceRaised p-3">
              <p className="text-[11px] font-medium text-ink2">
                Highest spending day
              </p>
              <p className="mt-1 text-lg font-bold text-ink">
                {insights.highestDay
                  ? formatDate(insights.highestDay.date)
                  : "No data yet"}
              </p>
              <p className="mt-1 text-[10px] text-ink2 tabular-nums">
                {insights.highestDay
                  ? money(insights.highestDay.amount)
                  : "Your daily spending will appear here"}
              </p>
            </div>

            <div className="rounded-xl bg-surfaceRaised p-3">
              <p className="text-[11px] font-medium text-ink2">
                Savings progress
              </p>
              <p className="mt-1 text-lg font-bold text-ink tabular-nums">
                {money(goalSaved)}
              </p>
              <p className="mt-1 text-[10px] text-ink2 tabular-nums">
                {money(goalTotal)} across {goals.length} {" "}
                {goals.length === 1 ? "goal" : "goals"}
              </p>
            </div>
          </div>
        )}
      </FeatureCard>

      {/* Recurring expenses stay in the original financial tools area. */}
      <FeatureCard
        title="Recurring expenses"
        description="Track subscriptions, bills, and regular payments. Mark a payment as paid to add it to your transaction history."
      >
        <details className="group rounded-xl border border-line bg-surfaceRaised">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 text-xs font-bold text-ink marker:hidden">
            <span>Add recurring expense</span>
            <span className="text-lg leading-none text-ink2 transition-transform group-open:rotate-45">
              +
            </span>
          </summary>

          <form
            onSubmit={(event) =>
              handleSubmit(
                event,
                createRecurringExpense,
                "Recurring expense created.",
                true
              )
            }
            className="grid gap-3 border-t border-line p-3"
          >
            <input
              name="name"
              type="text"
              required
              maxLength={48}
              placeholder="Name, e.g. Spotify"
              className={fieldClass}
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                name="amount"
                type="number"
                required
                min="0.01"
                step="0.01"
                placeholder="Amount (RM)"
                className={fieldClass}
              />

              <input
                name="category"
                type="text"
                required
                maxLength={48}
                defaultValue="Bills"
                placeholder="Category"
                className={fieldClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                name="frequency"
                required
                defaultValue="monthly"
                className={fieldClass}
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>

              <input
                name="next_due_date"
                type="date"
                required
                defaultValue={today ?? ""}
                className={fieldClass}
              />
            </div>

            <input
              name="note"
              type="text"
              maxLength={160}
              placeholder="Optional note"
              className={fieldClass}
            />

            <button
              type="submit"
              disabled={isPending}
              className={buttonClass}
            >
              {isPending ? "Saving..." : "Add recurring expense"}
            </button>
          </form>
        </details>

        <div className="mt-4 space-y-3">
          {loading ? (
            <p className="text-xs text-ink2">
              Loading recurring expenses...
            </p>
          ) : recurringExpenses.length === 0 ? (
            <div className="rounded-xl bg-surfaceRaised px-4 py-5 text-center">
              <p className="text-sm font-semibold text-ink">
                No recurring expenses
              </p>
              <p className="mt-1 text-xs text-ink2">
                Add regular payments to keep track of upcoming bills.
              </p>
            </div>
          ) : (
            upcomingRecurring.map((item) => {
              const overdue =
                item.is_active &&
                today !== null &&
                item.next_due_date < today;

              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-line bg-surfaceRaised p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-ink">
                          {item.name}
                        </h3>

                        {!item.is_active && (
                          <span className="rounded-full bg-line px-2 py-0.5 text-[9px] font-bold text-ink2">
                            PAUSED
                          </span>
                        )}

                        {overdue && (
                          <span className="rounded-full bg-[#A85F4B]/10 px-2 py-0.5 text-[9px] font-bold text-[#A85F4B]">
                            OVERDUE
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-[10px] text-ink2">
                        {item.category} ·{" "}
                        {item.frequency.charAt(0).toUpperCase() +
                          item.frequency.slice(1)}
                      </p>

                      <p className="mt-1 text-[10px] text-ink2">
                        Next due: {formatDate(item.next_due_date)}
                      </p>
                    </div>

                    <p className="shrink-0 text-sm font-bold text-ink tabular-nums">
                      {money(Number(item.amount) || 0)}
                    </p>
                  </div>

                  {item.is_active && (
                    <form
                      onSubmit={(event) =>
                        handleSubmit(
                          event,
                          recordRecurringExpensePayment,
                          "Recurring payment recorded."
                        )
                      }
                      className="mt-3"
                    >
                      <input
                        type="hidden"
                        name="recurring_expense_id"
                        value={item.id}
                      />
                      <input
                        type="hidden"
                        name="period_id"
                        value={periodId}
                      />

                      <button
                        type="submit"
                        disabled={isPending}
                        className={`${buttonClass} w-full`}
                      >
                        Mark as paid
                      </button>
                    </form>
                  )}

                  <details className="group mt-3 border-t border-line pt-3">
                    <summary className="cursor-pointer list-none text-[11px] font-bold text-ink2 marker:hidden">
                      Manage recurring expense
                    </summary>

                    <form
                      onSubmit={(event) =>
                        handleSubmit(
                          event,
                          updateRecurringExpense,
                          "Recurring expense updated."
                        )
                      }
                      className="mt-3 grid gap-2"
                    >
                      <input type="hidden" name="id" value={item.id} />

                      <input
                        name="name"
                        type="text"
                        required
                        maxLength={48}
                        defaultValue={item.name}
                        className={fieldClass}
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <input
                          name="amount"
                          type="number"
                          required
                          min="0.01"
                          step="0.01"
                          defaultValue={Number(item.amount)}
                          className={fieldClass}
                        />

                        <input
                          name="category"
                          type="text"
                          required
                          maxLength={48}
                          defaultValue={item.category}
                          className={fieldClass}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <select
                          name="frequency"
                          defaultValue={item.frequency}
                          className={fieldClass}
                        >
                          <option value="weekly">Weekly</option>
                          <option value="monthly">Monthly</option>
                          <option value="yearly">Yearly</option>
                        </select>

                        <input
                          name="next_due_date"
                          type="date"
                          required
                          defaultValue={item.next_due_date}
                          className={fieldClass}
                        />
                      </div>

                      <input
                        name="note"
                        type="text"
                        maxLength={160}
                        defaultValue={item.note ?? ""}
                        placeholder="Optional note"
                        className={fieldClass}
                      />

                      <button
                        type="submit"
                        disabled={isPending}
                        className={buttonClass}
                      >
                        Save changes
                      </button>
                    </form>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <form
                        onSubmit={(event) =>
                          handleSubmit(
                            event,
                            setRecurringExpenseActive,
                            item.is_active
                              ? "Recurring expense paused."
                              : "Recurring expense activated."
                          )
                        }
                      >
                        <input type="hidden" name="id" value={item.id} />
                        <input
                          type="hidden"
                          name="is_active"
                          value={String(!item.is_active)}
                        />

                        <button
                          type="submit"
                          disabled={isPending}
                          className={secondaryButtonClass}
                        >
                          {item.is_active ? "Pause" : "Activate"}
                        </button>
                      </form>

                      <form
                        onSubmit={(event) => {
                          if (
                            !window.confirm(
                              `Delete the recurring expense "${item.name}"?`
                            )
                          ) {
                            event.preventDefault();
                            return;
                          }

                          handleSubmit(
                            event,
                            deleteRecurringExpense,
                            "Recurring expense deleted."
                          );
                        }}
                      >
                        <input type="hidden" name="id" value={item.id} />
                        <button
                          type="submit"
                          disabled={isPending}
                          className="text-[11px] font-bold text-[#A85F4B] hover:underline"
                        >
                          Delete
                        </button>
                      </form>
                    </div>
                  </details>
                </article>
              );
            })
          )}
        </div>
      </FeatureCard>
    </section>
  );
}

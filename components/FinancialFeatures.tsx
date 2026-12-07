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
import { useRouter } from "next/navigation";
import {
    type FormEvent,
    type ReactNode,
    useCallback,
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

type FinancialFeaturesProps = {
  budget: number;
  income: number;
  spent: number;
  daysLeft: number;
  totalDays: number;
  periodId: string;
  expenses: Expense[];
};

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

export default function FinancialFeatures({
  budget,
  income,
  spent,
  daysLeft,
  totalDays,
  periodId,
  expenses,
}: FinancialFeaturesProps) {
  const router = useRouter();

  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [recurringExpenses, setRecurringExpenses] = useState<
    RecurringExpense[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [today, setToday] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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

  useEffect(() => {
    setToday(malaysiaDateKey());

    const interval = window.setInterval(() => {
      setToday(malaysiaDateKey());
    }, 30_000);

    return () => window.clearInterval(interval);
  }, []);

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

  const activeRecurring = recurringExpenses.filter(
    (item) => item.is_active
  );

  const totalAvailable = Math.max(0, budget + income);
  const remaining = budget + income - spent;
  const safeRemaining = Math.max(0, remaining);
  const allowanceDays = Math.max(1, daysLeft);
  const dailyAllowance = safeRemaining / allowanceDays;
  const spendingProgress =
    totalAvailable > 0 ? clamp(spent / totalAvailable) : 0;

  const insights = useMemo(() => {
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

    const hasPreviousWeek = previousWeekStart >= (
      expenses.length > 0
        ? expenses.reduce(
            (earliest, transaction) =>
              transaction.spent_at < earliest
                ? transaction.spent_at
                : earliest,
            expenses[0].spent_at
          )
        : today
    );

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
      hasPreviousWeek,
      topCategory: topCategory
        ? { name: topCategory[0], amount: topCategory[1] }
        : null,
      highestDay: highestDay
        ? { date: highestDay[0], amount: highestDay[1] }
        : null,
    };
  }, [expenses, today]);

  const health = useMemo(() => {
    const elapsedRatio =
      totalDays > 0
        ? clamp((totalDays - daysLeft) / totalDays)
        : 0;

    const usedRatio =
      totalAvailable > 0 ? spent / totalAvailable : spent > 0 ? 1 : 0;

    const remainingScore =
      totalAvailable > 0
        ? 40 * clamp((totalAvailable - spent) / totalAvailable)
        : 0;

    const pacePenalty =
      clamp(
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

    const score = Math.round(
      clamp(
        remainingScore + paceScore + savingsScore + trendScore,
        0,
        100
      )
    );

    let label = "Review your spending";
    let description = "Your spending needs a little more attention.";

    if (score >= 90) {
      label = "Excellent control";
      description = "Your budget is in a healthy position.";
    } else if (score >= 75) {
      label = "Good progress";
      description = "You are managing your budget well.";
    } else if (score >= 55) {
      label = "Room to improve";
      description = "A few spending adjustments could help.";
    }

    return {
      score,
      label,
      description,
      remainingScore: Math.round(remainingScore),
      paceScore: Math.round(paceScore),
      savingsScore: Math.round(savingsScore),
      trendScore: Math.round(trendScore),
    };
  }, [
    daysLeft,
    goals,
    insights,
    spent,
    totalAvailable,
    totalDays,
  ]);

  const goalTotal = goals.reduce(
    (total, goal) => total + (Number(goal.target_amount) || 0),
    0
  );

  const goalSaved = goals.reduce(
    (total, goal) => total + (Number(goal.saved_amount) || 0),
    0
  );

  const upcomingRecurring = activeRecurring
    .slice()
    .sort((a, b) => a.next_due_date.localeCompare(b.next_due_date));

  const fieldClass =
    "min-w-0 w-full rounded-xl border border-line bg-surfaceRaised px-3 py-2.5 text-sm text-ink outline-none transition focus:border-sage2 focus:ring-2 focus:ring-sage2/20";

  const buttonClass =
    "inline-flex items-center justify-center rounded-xl bg-[#25372A] px-4 py-2.5 text-xs font-bold text-mint transition hover:bg-[#304634] disabled:cursor-not-allowed disabled:opacity-50";

  const secondaryButtonClass =
    "inline-flex items-center justify-center rounded-xl border border-line px-3 py-2 text-xs font-bold text-ink2 transition hover:bg-surfaceHover hover:text-ink disabled:opacity-50";

  return (
    <section
      aria-label="Financial tools"
      className="mt-6 space-y-5"
    >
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

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-[#A85F4B]/30 bg-[#A85F4B]/10 px-4 py-3 text-xs text-[#F0B4A3]"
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

      {(feedback || actionError) && (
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
      )}

      {/* Daily allowance and health score */}
      <div className="grid gap-4 xl:grid-cols-2">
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
              <p className="text-[10px] font-medium text-mint/80">
                Remaining
              </p>
              <p className="mt-0.5 text-sm font-bold text-mint tabular-nums">
                {money(remaining)}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <div className="mb-2 flex justify-between gap-2 text-[11px]">
              <span className="font-medium text-ink2">
                Budget used
              </span>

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

        <FeatureCard
          title="Financial health score"
          description="A budgeting indicator based on your remaining budget, spending pace, savings progress, and weekly spending trend. It is not a credit score."
        >
          <div className="flex items-center gap-5">
            <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-[7px] border-[#25372A]">
              <span className="text-3xl font-bold text-ink tabular-nums">
                {health.score}
              </span>
              <span className="text-[9px] font-semibold uppercase tracking-wider text-ink2">
                out of 100
              </span>
            </div>

            <div className="min-w-0">
              <p className="text-base font-bold text-ink">
                {health.label}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink2">
                {health.description}
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {[
              {
                label: "Budget remaining",
                score: health.remainingScore,
                max: 40,
              },
              {
                label: "Spending pace",
                score: health.paceScore,
                max: 30,
              },
              {
                label: "Savings progress",
                score: health.savingsScore,
                max: 20,
              },
              {
                label: "Weekly trend",
                score: health.trendScore,
                max: 10,
              },
            ].map((item) => (
              <div key={item.label}>
                <div className="mb-1 flex justify-between gap-2 text-[11px]">
                  <span className="text-ink2">{item.label}</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {item.score}/{item.max}
                  </span>
                </div>

                <ProgressBar value={item.score / item.max} />
              </div>
            ))}
          </div>
        </FeatureCard>
      </div>

      {/* Spending insights */}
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
              <p className="text-[11px] font-medium text-ink2">
                This week
              </p>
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
                {money(goalTotal)} across {goals.length}{" "}
                {goals.length === 1 ? "goal" : "goals"}
              </p>
            </div>
          </div>
        )}
      </FeatureCard>

      {/* Savings goals and recurring expenses */}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <FeatureCard
          title="Savings goals"
          description="Set a target, track how much you have saved, and monitor your progress."
        >
          <details className="group rounded-xl border border-line bg-surfaceRaised">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 text-xs font-bold text-ink marker:hidden">
              <span>Create a savings goal</span>
              <span className="text-lg leading-none text-ink2 transition-transform group-open:rotate-45">
                +
              </span>
            </summary>

            <form
              onSubmit={(event) =>
                handleSubmit(
                  event,
                  createSavingsGoal,
                  "Savings goal created.",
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
                placeholder="Goal name, e.g. New laptop"
                className={fieldClass}
              />

              <div className="grid grid-cols-2 gap-2">
                <label className="min-w-0 text-[11px] font-medium text-ink2">
                  Target amount
                  <input
                    name="target_amount"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    placeholder="3000"
                    className={`${fieldClass} mt-1`}
                  />
                </label>

                <label className="min-w-0 text-[11px] font-medium text-ink2">
                  Already saved
                  <input
                    name="saved_amount"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue="0"
                    className={`${fieldClass} mt-1`}
                  />
                </label>
              </div>

              <label className="text-[11px] font-medium text-ink2">
                Target date
                <input
                  name="target_date"
                  type="date"
                  className={`${fieldClass} mt-1`}
                />
              </label>

              <button
                type="submit"
                disabled={isPending}
                className={buttonClass}
              >
                {isPending ? "Saving..." : "Create goal"}
              </button>
            </form>
          </details>

          <div className="mt-4 space-y-3">
            {loading ? (
              <p className="text-xs text-ink2">
                Loading your savings goals...
              </p>
            ) : goals.length === 0 ? (
              <div className="rounded-xl bg-surfaceRaised px-4 py-5 text-center">
                <p className="text-sm font-semibold text-ink">
                  No savings goals yet
                </p>
                <p className="mt-1 text-xs text-ink2">
                  Create a goal to start tracking your savings.
                </p>
              </div>
            ) : (
              goals.map((goal) => {
                const target = Number(goal.target_amount) || 0;
                const saved = Number(goal.saved_amount) || 0;
                const progress = target > 0 ? clamp(saved / target) : 0;

                return (
                  <article
                    key={goal.id}
                    className="rounded-xl border border-line bg-surfaceRaised p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-ink">
                          {goal.name}
                        </h3>

                        <p className="mt-1 text-[10px] text-ink2">
                          Target date: {formatDate(goal.target_date)}
                        </p>
                      </div>

                      <span className="shrink-0 text-xs font-bold text-mint tabular-nums">
                        {Math.round(progress * 100)}%
                      </span>
                    </div>

                    <div className="mt-3">
                      <ProgressBar value={progress} />
                    </div>

                    <div className="mt-2 flex justify-between gap-2 text-[11px]">
                      <span className="text-ink2 tabular-nums">
                        {money(saved)} saved
                      </span>
                      <span className="font-semibold text-ink tabular-nums">
                        {money(target)}
                      </span>
                    </div>

                    <details className="group mt-3 border-t border-line pt-3">
                      <summary className="cursor-pointer list-none text-[11px] font-bold text-ink2 marker:hidden">
                        Edit goal
                      </summary>

                      <form
                        onSubmit={(event) =>
                          handleSubmit(
                            event,
                            updateSavingsGoal,
                            "Savings goal updated."
                          )
                        }
                        className="mt-3 grid gap-2"
                      >
                        <input
                          type="hidden"
                          name="id"
                          value={goal.id}
                        />

                        <input
                          name="name"
                          type="text"
                          required
                          maxLength={48}
                          defaultValue={goal.name}
                          className={fieldClass}
                        />

                        <div className="grid grid-cols-2 gap-2">
                          <input
                            name="target_amount"
                            type="number"
                            required
                            min="0.01"
                            step="0.01"
                            defaultValue={target}
                            className={fieldClass}
                          />

                          <input
                            name="saved_amount"
                            type="number"
                            min="0"
                            step="0.01"
                            defaultValue={saved}
                            className={fieldClass}
                          />
                        </div>

                        <input
                          name="target_date"
                          type="date"
                          defaultValue={goal.target_date ?? ""}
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

                      <form
                        onSubmit={(event) => {
                          if (
                            !window.confirm(
                              `Delete the savings goal "${goal.name}"?`
                            )
                          ) {
                            event.preventDefault();
                            return;
                          }

                          handleSubmit(
                            event,
                            deleteSavingsGoal,
                            "Savings goal deleted."
                          );
                        }}
                        className="mt-2"
                      >
                        <input
                          type="hidden"
                          name="id"
                          value={goal.id}
                        />

                        <button
                          type="submit"
                          disabled={isPending}
                          className="text-[11px] font-bold text-[#A85F4B] hover:underline"
                        >
                          Delete goal
                        </button>
                      </form>
                    </details>
                  </article>
                );
              })
            )}
          </div>
        </FeatureCard>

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
                        <input
                          type="hidden"
                          name="id"
                          value={item.id}
                        />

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
                          <input
                            type="hidden"
                            name="id"
                            value={item.id}
                          />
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
                          <input
                            type="hidden"
                            name="id"
                            value={item.id}
                          />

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
      </div>
    </section>
  );
}
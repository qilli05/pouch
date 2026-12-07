"use client";

import AnimatedNumber from "@/components/AnimatedNumber";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import { memo, useState } from "react";

type BalanceCardProps = {
  label: string;
  budget: number;
  income: number;
  spent: number;
  daysLeft: number;
  totalDays: number;
  startDate: string;
  endDate: string;
};

function formatDate(value: string) {
  const datePart = value.slice(0, 10);
  const date = new Date(`${datePart}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Memoized: BalanceCard's props only change when the budget/spend data
// actually changes, but its parent re-renders on every modal open/close and
// category click — without memo it was reconciling this whole (animated)
// subtree on every one of those unrelated interactions.
function BalanceCard({
  label,
  budget,
  income,
  spent,
  daysLeft,
  totalDays,
  startDate,
  endDate,
}: BalanceCardProps) {
  const [expanded, setExpanded] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const availableFunds = budget + income;
  const remaining = availableFunds - spent;
  const overBudget = remaining < 0;
  const percentUsed =
    availableFunds > 0 ? Math.round((spent / availableFunds) * 100) : 0;
  const progressWidth = Math.min(100, Math.max(0, percentUsed));
  const elapsedDays = Math.max(1, totalDays - daysLeft);
  const averageDaily = spent / elapsedDays;
  const dailyAllowance = daysLeft > 0 ? remaining / daysLeft : 0;

  const spring = prefersReducedMotion
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 280, damping: 30, mass: 0.9 };

  const remainingPrefix = overBudget ? "-RM" : "RM";
  const remainingValue = Math.abs(remaining);

  return (
    <AnimatePresence initial={false}>
      {!expanded ? (
        <motion.button
          key="balance-compact"
          type="button"
          layoutId="pouch-balance-card"
          onClick={() => setExpanded(true)}
          aria-label="Open budget details"
          aria-expanded={false}
          className="pouch-balance-trigger w-full rounded-2xl border border-transparent bg-cardDark p-5 text-left text-onDark shadow-sm outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-sage2 sm:p-7"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-onDark2">{label}</p>
              <p className="mt-1 text-sm font-medium text-onDark2">Available balance</p>
            </div>
            <span className="rounded-full border border-white/10 bg-surface/[0.06] px-3 py-1.5 text-[11px] font-semibold text-onDark2">
              View details <span aria-hidden="true">↗</span>
            </span>
          </div>

          <p
            className={`mt-6 text-4xl font-bold tracking-tight tabular-nums sm:text-5xl ${
              overBudget ? "text-rust" : "text-onDark"
            }`}
          >
            <AnimatedNumber value={remainingValue} prefix={remainingPrefix} />
          </p>

          <div className="mt-7 flex items-center justify-between gap-3 text-xs font-semibold">
            <span className={overBudget ? "text-rust" : "text-mint"}>
              {percentUsed}% used
            </span>
            <span className="text-onDark2">
              {daysLeft} day{daysLeft === 1 ? "" : "s"} left
            </span>
          </div>

          <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface/15">
            <motion.div
              className={`h-full rounded-full ${overBudget ? "bg-rust" : "bg-mint"}`}
              initial={{ width: 0 }}
              animate={{ width: `${progressWidth}%` }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-5">
            <div>
              <p className="text-xs font-medium text-onDark2">Total spent</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                <AnimatedNumber value={spent} prefix="RM" />
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-onDark2">Money received</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-mint">
                +<AnimatedNumber value={income} prefix="RM" />
              </p>
            </div>
          </div>
          <p className="mt-4 text-right text-xs font-semibold text-onDark2">
            Tap for breakdown <span aria-hidden="true">→</span>
          </p>
        </motion.button>
      ) : (
        <motion.div
          key="balance-overlay"
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/65 p-0 backdrop-blur-[3px] sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          onClick={(event) => {
            if (event.target === event.currentTarget) setExpanded(false);
          }}
        >
          <motion.div
            layoutId="pouch-balance-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pouch-budget-details-title"
            transition={spring}
            className="max-h-[min(88vh,760px)] w-full max-w-xl overflow-y-auto rounded-t-[28px] bg-surfaceRaised p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink shadow-2xl sm:rounded-2xl sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-line sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-sage2">Budget overview</p>
                <h2 id="pouch-budget-details-title" className="mt-1 text-2xl font-bold tracking-tight">
                  {label} details
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Close budget details"
                className="rounded-full bg-surfaceHover p-2.5 text-ink2 transition hover:bg-[#3A463D]"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="m18 6-12 12M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="mt-6 rounded-2xl bg-cardDark p-5 text-onDark">
              <p className="text-xs font-semibold text-onDark2">Available balance</p>
              <p className={`mt-2 text-3xl font-bold tracking-tight tabular-nums ${overBudget ? "text-rust" : "text-onDark"}`}>
                <AnimatedNumber value={remainingValue} prefix={remainingPrefix} />
              </p>
              <div className="mt-5 flex items-center justify-between text-xs font-semibold">
                <span className={overBudget ? "text-rust" : "text-mint"}>{percentUsed}% used</span>
                <span className="text-onDark2">{daysLeft} days remaining</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface/15">
                <motion.div
                  className={`h-full rounded-full ${overBudget ? "bg-rust" : "bg-mint"}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${progressWidth}%` }}
                  transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-line/80 bg-surface p-4">
                <p className="text-xs font-medium text-ink2">Starting budget</p>
                <p className="mt-2 text-base font-bold tabular-nums">
                  <AnimatedNumber value={budget} prefix="RM" />
                </p>
              </div>
              <div className="rounded-xl border border-line/80 bg-surface p-4">
                <p className="text-xs font-medium text-ink2">Money received</p>
                <p className="mt-2 text-base font-bold tabular-nums text-mint">
                  +<AnimatedNumber value={income} prefix="RM" />
                </p>
              </div>
              <div className="rounded-xl border border-line/80 bg-surface p-4">
                <p className="text-xs font-medium text-ink2">Total spent</p>
                <p className="mt-2 text-base font-bold tabular-nums">
                  <AnimatedNumber value={spent} prefix="RM" />
                </p>
              </div>
              <div className="rounded-xl border border-line/80 bg-surface p-4">
                <p className="text-xs font-medium text-ink2">Daily average spent</p>
                <p className="mt-2 text-base font-bold tabular-nums">
                  <AnimatedNumber value={averageDaily} prefix="RM" />
                </p>
              </div>
              <div className="col-span-2 rounded-xl border border-line/80 bg-surface p-4">
                <p className="text-xs font-medium text-ink2">Daily amount left</p>
                <p className={`mt-2 text-base font-bold tabular-nums ${dailyAllowance < 0 ? "text-rust" : "text-ink"}`}>
                  <AnimatedNumber value={Math.abs(dailyAllowance)} prefix={dailyAllowance < 0 ? "-RM" : "RM"} />
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-xl bg-[#111713] p-4">
              <p className="text-sm font-bold">Budget period</p>
              <div className="mt-2 flex items-center justify-between gap-3 text-xs text-ink2">
                <span>{formatDate(startDate)}</span>
                <span aria-hidden="true" className="flex-1 border-t border-dashed border-line" />
                <span>{formatDate(endDate)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="mt-5 w-full rounded-xl bg-sage2 px-4 py-3 text-sm font-bold text-[#172019] transition hover:bg-[#BDD0B3]"
            >
              Done
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default memo(BalanceCard);
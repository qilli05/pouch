"use client";

import { deleteExpense } from "@/app/dashboard/actions";
import AnimatedNumber from "@/components/AnimatedNumber";
import type { Expense } from "@/components/types";
import { isIncome } from "@/components/types";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { memo, useState } from "react";

type TransactionListProps = {
  transactions: Expense[];
  filterLabel: string | null;
  onClearFilter: () => void;
};

function getCategoryName(category: string | null) {
  return category?.trim() || "Other";
}

function formatDate(value: string, withTime = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  });
}

function TransactionList({
  transactions,
  filterLabel,
  onClearFilter,
}: TransactionListProps) {
  const [selectedTransaction, setSelectedTransaction] = useState<Expense | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const sheetSpring = prefersReducedMotion
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 300, damping: 32 };

  const isSelectedIncome = selectedTransaction ? isIncome(selectedTransaction) : false;

  return (
    <>
      <section className="rounded-2xl border border-line/70 bg-surface p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-ink">Transactions</h2>
            <p className="mt-1 text-xs text-ink2">
              Tap an entry to view details or remove it.
            </p>
          </div>
          <span className="rounded-full bg-surfaceHover px-3 py-1.5 text-xs font-semibold text-ink2">
            {transactions.length} {transactions.length === 1 ? "entry" : "entries"}
          </span>
        </div>

        {filterLabel && (
          <div className="mb-3 flex items-center justify-between rounded-lg bg-[#111713] px-3 py-2">
            <p className="text-xs text-ink2">
              Showing <span className="font-bold text-ink">{filterLabel}</span>
            </p>
            <button
              type="button"
              onClick={onClearFilter}
              className="text-xs font-bold text-sage2 hover:underline"
            >
              Clear
            </button>
          </div>
        )}

        {transactions.length === 0 ? (
          <div className="rounded-xl bg-surfaceInset px-4 py-10 text-center">
            <p className="text-sm font-semibold text-ink">
              {filterLabel ? "No expenses in this category" : "No transactions yet"}
            </p>
            <p className="mt-1 text-xs text-ink2">
              {filterLabel
                ? "Try another category or clear the filter."
                : "Money received and expenses will appear here."}
            </p>
          </div>
        ) : (
          <motion.div layout className="divide-y divide-line/70">
            <AnimatePresence initial={false}>
              {transactions.map((transaction) => {
                const income = isIncome(transaction);
                const category = getCategoryName(transaction.category);

                return (
                  <motion.button
                    key={transaction.id}
                    type="button"
                    layout
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={sheetSpring}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                    onClick={() => setSelectedTransaction(transaction)}
                    className="flex w-full items-center justify-between gap-3 py-4 text-left outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-sage2"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-bold ${
                          income
                            ? "bg-[#25372A] text-mint"
                            : "bg-surfaceHover text-sage2"
                        }`}
                        aria-hidden="true"
                      >
                        {income ? "+" : category.charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-ink">
                          {category}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-ink2">
                          {income ? "Money received" : "Expense"}
                          {transaction.note?.trim() ? ` · ${transaction.note.trim()}` : ` · ${formatDate(transaction.spent_at)}`}
                        </span>
                      </span>
                    </div>
                    <span className={`shrink-0 text-sm font-bold tabular-nums ${income ? "text-mint" : "text-ink"}`}>
                      {income ? "+" : "−"}
                      <AnimatedNumber value={Number(transaction.amount) || 0} prefix="RM" />
                    </span>
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </section>

      <AnimatePresence>
        {selectedTransaction && (
          <motion.div
            key="transaction-sheet-backdrop"
            className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[3px] sm:items-center sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            onClick={(event) => {
              if (event.target === event.currentTarget) setSelectedTransaction(null);
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="transaction-detail-title"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 36, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              transition={sheetSpring}
              className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-surfaceRaised p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:p-7"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-line sm:hidden" />

              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-sage2">
                    {isSelectedIncome ? "Money received" : "Expense details"}
                  </p>
                  <h2 id="transaction-detail-title" className="mt-1 text-xl font-bold tracking-tight text-ink">
                    {getCategoryName(selectedTransaction.category)}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTransaction(null)}
                  aria-label="Close transaction details"
                  className="rounded-full bg-surfaceHover p-2.5 text-ink2 transition hover:bg-[#3A463D]"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="m18 6-12 12M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="mt-6 rounded-2xl bg-[#111713] p-5 text-center">
                <p className="text-xs font-semibold text-ink2">
                  {isSelectedIncome ? "Amount received" : "Amount spent"}
                </p>
                <p className={`mt-2 text-3xl font-bold tracking-tight tabular-nums ${isSelectedIncome ? "text-mint" : "text-ink"}`}>
                  {isSelectedIncome ? "+" : "−"}
                  <AnimatedNumber value={Number(selectedTransaction.amount) || 0} prefix="RM" />
                </p>
              </div>

              <div className="mt-5 divide-y divide-line/70 rounded-xl border border-line/70 bg-surface px-4">
                <div className="flex items-center justify-between gap-4 py-4">
                  <span className="text-xs font-medium text-ink2">
                    {isSelectedIncome ? "Received from" : "Category"}
                  </span>
                  <span className="text-sm font-bold text-ink">
                    {getCategoryName(selectedTransaction.category)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-4">
                  <span className="text-xs font-medium text-ink2">Date and time</span>
                  <span className="text-right text-sm font-semibold text-ink">
                    {formatDate(selectedTransaction.spent_at, true)}
                  </span>
                </div>
                <div className="py-4">
                  <p className="text-xs font-medium text-ink2">Note</p>
                  <p className="mt-1 text-sm font-semibold text-ink">
                    {selectedTransaction.note?.trim() || "No note added"}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-4 py-4">
                  <span className="text-xs font-medium text-ink2">Transaction ID</span>
                  <span className="max-w-[60%] truncate text-xs font-medium text-ink2">
                    {selectedTransaction.id}
                  </span>
                </div>
              </div>

              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setSelectedTransaction(null)}
                  className="flex-1 rounded-xl border border-line px-4 py-3 text-sm font-bold text-ink2 transition hover:bg-[#111713]"
                >
                  Close
                </button>
                <form
                  action={async (formData) => {
                    await deleteExpense(formData);
                    setSelectedTransaction(null);
                  }}
                  className="flex-1"
                >
                  <input type="hidden" name="id" value={selectedTransaction.id} />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#3A2925] px-4 py-3 text-sm font-bold text-rust transition hover:bg-[#4A3029]"
                  >
                    {isSelectedIncome ? "Remove income entry" : "Remove expense"}
                  </button>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default memo(TransactionList);
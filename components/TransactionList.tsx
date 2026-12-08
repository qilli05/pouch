"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";

type Expense = {
  id: string;
  amount: number | string;
  category: string | null;
  note: string | null;
  spent_at: string;
  transaction_type?: "expense" | "income" | null;
};

const INITIAL_VISIBLE_COUNT = 5;

type Props = {
  transactions: Expense[];
  filterLabel: string | null;
  onClearFilter: () => void;
  onDelete: (id: string) => Promise<{ success?: boolean; error?: string }>;
};

export default function TransactionList({
  transactions,
  filterLabel,
  onClearFilter,
  onDelete,
}: Props) {
  const [showAll, setShowAll] = useState(false);
  const [deletingIds, setDeletingIds] = useState<string[]>([]);
  const [deleteError, setDeleteError] = useState("");
  const prefersReducedMotion = useReducedMotion();

  const visibleTransactions = showAll
    ? transactions
    : transactions.slice(0, INITIAL_VISIBLE_COUNT);

  const hiddenCount = Math.max(0, transactions.length - INITIAL_VISIBLE_COUNT);

  const animationTransition = prefersReducedMotion
    ? { duration: 0 }
    : {
        duration: 0.28,
        ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
      };

  async function handleDelete(id: string) {
    if (deletingIds.includes(id)) return;

    setDeleteError("");
    setDeletingIds((current) => [...current, id]);

    try {
      const result = await onDelete(id);
      if (result.error || !result.success) {
        setDeleteError(result.error || "Unable to remove this transaction.");
      }
    } catch (error) {
      console.error("Unable to remove transaction:", error);
      setDeleteError("Unable to remove this transaction. Please try again.");
    } finally {
      setDeletingIds((current) => current.filter((item) => item !== id));
    }
  }

  return (
    <div className="rounded-[24px] border border-line/70 bg-[#F6F5F0] p-5 shadow-sm sm:p-6">
      {/* Header */}
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold tracking-tight text-ink">
            Transactions
          </h2>
          <p className="mt-1 text-xs text-ink2">
            {filterLabel
              ? `Showing ${filterLabel} transactions`
              : "Your recent spending activity"}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {filterLabel && (
            <button
              type="button"
              onClick={onClearFilter}
              className="rounded-full px-2.5 py-1.5 text-xs font-semibold text-ink2 transition-colors hover:bg-[#EAE9E2] hover:text-ink"
            >
              Clear
            </button>
          )}
          <span className="rounded-full bg-[#EFEEE8] px-3 py-1.5 text-xs text-ink2">
            {transactions.length} entries
          </span>
        </div>
      </div>

      {deleteError && (
        <p role="alert" className="mb-3 rounded-xl bg-[#F7EAE5] px-3 py-2 text-xs font-medium text-rust">
          {deleteError}
        </p>
      )}

      {/* Empty state */}
      {transactions.length === 0 ? (
        <div className="rounded-2xl bg-[#EFEEE8] px-4 py-10 text-center">
          <p className="font-medium text-ink">No transactions yet</p>
          <p className="mt-1 text-sm text-ink2">
            Your transactions will appear here once you add them.
          </p>
        </div>
      ) : (
        <>
          <div id="transaction-list" className="divide-y divide-[#E5E3DA]">
            <AnimatePresence initial={false}>
              {visibleTransactions.map((e) => {
                const category = e.category?.trim() || "Other";
                const isIncome = e.transaction_type === "income";
                const date = new Date(`${e.spent_at}T00:00:00`).toLocaleDateString(
                  undefined,
                  { month: "short", day: "numeric" }
                );
                const isDeleting = deletingIds.includes(e.id);

                return (
                  <motion.div
                    key={e.id}
                    layout
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                    transition={animationTransition}
                  >
                    <div className="group flex min-w-0 items-center justify-between gap-3 py-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EFEEE8] text-sm font-semibold text-sage2">
                          {category.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">{category}</p>
                          <p className="mt-0.5 truncate text-xs text-ink2">
                            {e.note || date}
                          </p>
                          {e.note && (
                            <p className="mt-0.5 text-[10px] text-ink2/70">{date}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                        <span
                          className={`whitespace-nowrap text-sm font-bold tabular-nums ${
                            isIncome ? "text-sage2" : "text-ink"
                          }`}
                        >
                          {isIncome ? "+" : "-"}RM{Number(e.amount).toFixed(2)}
                        </span>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleDelete(e.id)}
                          aria-label={`Remove ${category} transaction`}
                          className="rounded-lg px-2 py-1 text-xs text-ink2 transition-colors hover:bg-[#EFEEE8] hover:text-rust disabled:cursor-not-allowed disabled:opacity-50 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                        >
                          {isDeleting ? "Removing..." : "Remove"}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>

          {transactions.length > INITIAL_VISIBLE_COUNT && (
            <div className="mt-4 flex justify-center border-t border-[#E5E3DA] pt-4">
              <motion.button
                type="button"
                onClick={() => setShowAll((current) => !current)}
                aria-expanded={showAll}
                aria-controls="transaction-list"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                transition={{ duration: 0.15 }}
                className="rounded-xl px-4 py-2 text-xs font-bold text-ink2 transition-colors hover:bg-[#EFEEE8] hover:text-ink"
              >
                {showAll ? "Show less ↑" : `Show more (${hiddenCount}) ↓`}
              </motion.button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

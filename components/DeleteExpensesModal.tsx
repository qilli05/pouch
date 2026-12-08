"use client";

import type { Expense } from "@/components/types";
import { useState, useTransition } from "react";

type DeleteResult = {
  success?: boolean;
  error?: string;
  deletedCount?: number;
};

type Props = {
  expenses: Expense[];
  periodId: string;
  onClose: () => void;
  onDeleteTransactions: (ids: string[]) => Promise<DeleteResult>;
};

export default function DeleteExpensesModal({
  expenses,
  periodId,
  onClose,
  onDeleteTransactions,
}: Props) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const allSelected =
    expenses.length > 0 && selectedIds.length === expenses.length;

  function toggleSelection(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
    setError("");
    setMessage("");
  }

  function toggleAll() {
    setSelectedIds(allSelected ? [] : expenses.map((item) => item.id));
    setError("");
    setMessage("");
  }

  function handleDelete() {
    if (selectedIds.length === 0) {
      setError("Select at least one expense.");
      return;
    }

    const confirmed = window.confirm(
      `Remove ${selectedIds.length} selected expense${selectedIds.length === 1 ? "" : "s"}? This cannot be undone.`
    );
    if (!confirmed) return;

    const idsToDelete = [...selectedIds];

    startTransition(async () => {
      setError("");
      setMessage("");

      try {
        const result = await onDeleteTransactions(idsToDelete);
        if (result.error || !result.success) {
          setError(result.error || "Unable to remove these expenses.");
          return;
        }

        const count = result.deletedCount ?? idsToDelete.length;
        setMessage(`${count} expense${count === 1 ? "" : "s"} removed.`);
        setSelectedIds([]);
      } catch (deleteError) {
        console.error("Unable to remove expenses:", deleteError);
        setError("Unable to remove these expenses. Please try again.");
      }
    });
  }

  const formatAmount = (amount: number | string) =>
    Number(amount).toLocaleString("en-MY", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  return (
    <div className="rounded-2xl border border-line/70 bg-surface p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <h2 className="text-lg font-bold tracking-tight text-ink">
          Remove expenses
        </h2>
        <p className="mt-1 text-xs text-ink2">
          Select the expenses you want to remove.
        </p>
      </div>

      {expenses.length > 0 ? (
        <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink2">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="h-4 w-4 accent-[#9CAF91]"
              />
              Select all
            </label>
            <span className="text-xs font-semibold tabular-nums text-ink2">
              {selectedIds.length} / {expenses.length} selected
            </span>
          </div>

          <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
            {expenses.map((expense) => {
              const selected = selectedIds.includes(expense.id);

              return (
                <label
                  key={expense.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${
                    selected
                      ? "border-sage2 bg-sage/10"
                      : "border-line bg-surfaceInset hover:bg-surfaceHover"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleSelection(expense.id)}
                    className="h-4 w-4 shrink-0 accent-[#9CAF91]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {expense.category?.trim() || "Other"}
                    </p>
                    <p className="mt-1 truncate text-xs text-ink2">
                      {expense.note || "No description"} ·{" "}
                      {new Date(`${expense.spent_at}T00:00:00`).toLocaleDateString(
                        "en-MY",
                        { day: "numeric", month: "short", year: "numeric" }
                      )}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-ink">
                    -RM{formatAmount(expense.amount)}
                  </span>
                </label>
              );
            })}
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-line px-4 py-10 text-center">
          <p className="text-sm font-semibold text-ink">No expenses to remove</p>
          <p className="mt-1 text-xs text-ink2">
            Your expense history is currently empty.
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 text-xs font-medium text-[#D77E6B]">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-4 text-xs font-medium text-mint">{message}</p>
      )}

      <div className="mt-5 flex gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={isPending}
          className="flex-1 rounded-xl border border-line px-4 py-3 text-sm font-bold text-ink2 transition-colors hover:bg-surfaceHover disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleDelete}
          disabled={isPending || selectedIds.length === 0}
          className="flex-1 rounded-xl bg-[#A94F43] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#913F35] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isPending
            ? "Removing..."
            : `Remove ${selectedIds.length || ""} ${selectedIds.length === 1 ? "expense" : "expenses"}`}
        </button>
      </div>
    </div>
  );
}

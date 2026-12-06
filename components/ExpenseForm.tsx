"use client";

import { addExpense } from "@/app/dashboard/actions";
import { useRef, useTransition } from "react";

export default function ExpenseForm({
  periodId,
}: {
  periodId: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

  const inputClass =
    "w-full rounded-xl border border-line bg-surfaceInset px-4 py-3 text-sm font-medium text-ink outline-none transition placeholder:text-ink2/50 focus:border-sage2 focus:ring-4 focus:ring-sage/10";

  return (
    <div className="rounded-2xl border border-line/70 bg-surface p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <h2 className="text-lg font-bold tracking-tight text-ink">
          Add expense
        </h2>
        <p className="mt-1 text-xs text-ink2">
          Record a new transaction to update your balance.
        </p>
      </div>

      <form
        ref={formRef}
        action={(formData) =>
          startTransition(async () => {
            await addExpense(formData);
            formRef.current?.reset();
          })
        }
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <input type="hidden" name="period_id" value={periodId} />

        <div>
          <label htmlFor="expense-amount" className="mb-2 block text-xs font-bold text-ink2">
            Amount (RM)
          </label>
          <input
            id="expense-amount"
            name="amount"
            type="number"
            step="0.01"
            min="0.01"
            required
            placeholder="0.00"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="expense-category" className="mb-2 block text-xs font-bold text-ink2">
            Category
          </label>
          <input
            id="expense-category"
            name="category"
            type="text"
            placeholder="Food, Transport..."
            className={inputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="expense-note" className="mb-2 block text-xs font-bold text-ink2">
            Note
          </label>
          <input
            id="expense-note"
            name="note"
            type="text"
            placeholder="Add a short description (optional)"
            className={inputClass}
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="mt-1 rounded-xl bg-sage2 px-6 py-3 text-sm font-bold text-[#172019] transition-colors hover:bg-[#BDD0B3] disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2"
        >
          {isPending ? "Saving..." : "Add transaction"}
        </button>
      </form>
    </div>
  );
}

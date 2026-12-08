"use client";

import { useRef, useState, type FormEvent } from "react";

type MutationResult = {
  success?: boolean;
  error?: string;
};

type AddBalanceFormProps = {
  periodId: string;
  onAddTransaction: (formData: FormData) => Promise<MutationResult>;
};

export default function AddBalanceForm({
  periodId,
  onAddTransaction,
}: AddBalanceFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState("");

  const inputClass =
    "w-full rounded-xl border border-line bg-surfaceInset px-4 py-3 text-sm font-medium text-ink outline-none transition placeholder:text-ink2/50 focus:border-sage2 focus:ring-4 focus:ring-sage/10";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    setError("");
    setIsPending(true);
    const formData = new FormData(event.currentTarget);

    try {
      const result = await onAddTransaction(formData);
      if (result.error || !result.success) {
        setError(result.error || "Unable to add this balance. Please try again.");
        return;
      }

      formRef.current?.reset();
    } catch (submitError) {
      console.error("Unable to add balance:", submitError);
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to add this balance. Please try again."
      );
    } finally {
      setIsPending(false);
    }
  }

  return (
    <section className="rounded-2xl border border-line/70 bg-surface p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#25372A] text-mint">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
        <div>
          <h2 className="text-lg font-bold tracking-tight text-ink">Add balance</h2>
          <p className="mt-1 text-xs text-ink2">
            Record money you received. It will increase your available balance.
          </p>
        </div>
      </div>

      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-4"
      >
        <input type="hidden" name="period_id" value={periodId} />

        <div>
          <label htmlFor="balance-amount" className="mb-2 block text-xs font-bold text-ink2">
            Amount received (RM)
          </label>
          <input
            id="balance-amount"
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
          <label htmlFor="balance-source" className="mb-2 block text-xs font-bold text-ink2">
            Received from
          </label>
          <input
            id="balance-source"
            name="category"
            type="text"
            required
            maxLength={48}
            placeholder="Salary, allowance, transfer..."
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="balance-note" className="mb-2 block text-xs font-bold text-ink2">
            Note <span className="font-medium text-ink2/70">(optional)</span>
          </label>
          <input
            id="balance-note"
            name="note"
            type="text"
            maxLength={160}
            placeholder="Add a short description"
            className={inputClass}
          />
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-rust">{error}</p>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="mt-1 rounded-xl bg-sage2 px-6 py-3 text-sm font-bold text-[#172019] transition-colors hover:bg-[#BDD0B3] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? "Adding balance..." : "Add money"}
        </button>
      </form>
    </section>
  );
}

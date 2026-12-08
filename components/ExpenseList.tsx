"use client"
import { deleteExpense } from "@/app/dashboard/actions";

type Expense = {
  id: string;
  amount: number | string;
  category: string | null;
  note: string | null;
  spent_at: string;
};

export default function ExpenseList({
  expenses,
}: {
  expenses: Expense[];
}) {
  return (
    <div className="rounded-[24px] border border-line/70 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-ink">
            Transactions
          </h2>
          <p className="mt-1 text-xs text-ink2">
            Your recent spending activity
          </p>
        </div>

        <span className="rounded-full bg-[#F1F0EA] px-3 py-1.5 text-xs text-ink2">
          {expenses.length} entries
        </span>
      </div>

      {expenses.length === 0 ? (
        <div className="rounded-2xl bg-[#F8F7F3] px-4 py-10 text-center">
          <p className="font-medium text-ink">
            No transactions yet
          </p>
          <p className="mt-1 text-sm text-ink2">
            Your expenses will appear here once you add them.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-line/70">
          {expenses.map((e) => {
            const category = e.category?.trim() || "Other";

            const date = new Date(e.spent_at).toLocaleDateString(
              undefined,
              {
                month: "short",
                day: "numeric",
              }
            );

            return (
              <form
                action={async (formData) => {
                  await deleteExpense(formData);
                }}
                key={e.id}
                className="group flex min-w-0 items-center justify-between gap-3 py-4"
              >
                <input
                  type="hidden"
                  name="id"
                  value={e.id}
                />

                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F1F0EA] text-sm font-semibold text-sage2">
                    {category.charAt(0).toUpperCase()}
                  </span>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">
                      {category}
                    </p>

                    <p className="mt-0.5 truncate text-xs text-ink2">
                      {e.note || date}
                    </p>

                    {e.note && (
                      <p className="mt-0.5 text-[10px] text-ink2/70">
                        {date}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                  <span className="whitespace-nowrap text-sm font-medium tabular-nums text-ink">
                    -RM{Number(e.amount).toFixed(2)}
                  </span>

                  <button
                    type="submit"
                    aria-label={`Remove ${category} expense`}
                    className="rounded-lg px-2 py-1 text-xs text-ink2 transition-colors hover:bg-[#F1F0EA] hover:text-rust sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                  >
                    Remove
                  </button>
                </div>
              </form>
            );
          })}
        </div>
      )}
    </div>
  );
}

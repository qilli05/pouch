import DashboardClient from "@/components/DashboardClient";
import type { Expense } from "@/components/types";
import { createClient } from "@/lib/supabase/server";
import { signOut, startPeriod } from "./actions";

function addMonths(date: Date, months: number) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

export default async function Dashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: period } = await supabase
    .from("budget_periods")
    .select("*")
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  let expenses: Expense[] = [];
  let spent = 0;
  let income = 0;
  let daysLeft = 0;
  let totalDays = 1;
  let endDate = "";
  let expired = false;

  if (period) {
    const { data } = await supabase
      .from("expenses")
      .select("*")
      .eq("period_id", period.id)
      .order("spent_at", { ascending: false });

    expenses = (data ?? []) as Expense[];
    // Legacy rows without a transaction_type are expenses.
    income = expenses
      .filter((transaction) => transaction.transaction_type === "income")
      .reduce((sum, transaction) => sum + Number(transaction.amount), 0);
    spent = expenses
      .filter((transaction) => transaction.transaction_type !== "income")
      .reduce((sum, transaction) => sum + Number(transaction.amount), 0);

    const start = new Date(period.start_date);
    const end = addMonths(start, Number(period.months));

    totalDays = Math.max(
      1,
      Math.round((end.getTime() - start.getTime()) / 86400000)
    );
    daysLeft = Math.max(
      0,
      Math.round((end.getTime() - Date.now()) / 86400000)
    );

    endDate = end.toISOString();
    expired = end.getTime() < Date.now();
  }

  const username = String(
    user?.user_metadata?.username || user?.email?.split("@")[0] || "there"
  );

  if (!period || expired) {
    return (
      <main className="min-h-screen bg-[#111713] px-4 py-6 text-ink sm:px-6 sm:py-10">
        <div className="mx-auto max-w-2xl">
          <header className="mb-10 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage2 text-[#172019]">
                <span className="text-xl font-bold">p</span>
              </div>
              <div>
                <p className="text-lg font-bold tracking-tight">pouch</p>
                <p className="text-xs font-medium text-ink2">Your money, organised.</p>
              </div>
            </div>
            <form action={signOut}>
              <button className="rounded-lg border border-line bg-surface px-4 py-2 text-xs font-bold text-ink2 transition hover:bg-surfaceHover">
                Sign out
              </button>
            </form>
          </header>

          <div className="rounded-2xl border border-line/70 bg-surface p-6 shadow-sm sm:p-9">
            <div className="mb-7">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-sage2">
                {expired ? "Previous budget completed" : "Getting started"}
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                {expired ? "Time for a fresh budget." : "Set your budget."}
              </h1>
              <p className="mt-3 max-w-md text-sm leading-6 text-ink2">
                {expired
                  ? "Your previous budget period has ended. Set a new budget to continue tracking your spending."
                  : "Tell Pouch how much money you have and how many months you want your budget to cover."}
              </p>
            </div>

            <form action={startPeriod} className="grid max-w-xl grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="budget-label" className="mb-2 block text-xs font-bold text-ink2">
                  Budget name
                </label>
                <input
                  id="budget-label"
                  name="label"
                  defaultValue="Budget"
                  required
                  className="w-full rounded-xl border border-line bg-surfaceInset px-4 py-3 text-sm font-medium outline-none focus:border-sage2 focus:ring-4 focus:ring-sage/10"
                />
              </div>

              <div>
                <label htmlFor="budget-amount" className="mb-2 block text-xs font-bold text-ink2">
                  Amount (RM)
                </label>
                <input
                  id="budget-amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="3000.00"
                  className="w-full rounded-xl border border-line bg-surfaceInset px-4 py-3 text-sm font-medium tabular-nums outline-none focus:border-sage2 focus:ring-4 focus:ring-sage/10"
                />
              </div>

              <div>
                <label htmlFor="budget-months" className="mb-2 block text-xs font-bold text-ink2">
                  Duration (months)
                </label>
                <input
                  id="budget-months"
                  name="months"
                  type="number"
                  defaultValue={4}
                  min={1}
                  step={1}
                  required
                  className="w-full rounded-xl border border-line bg-surfaceInset px-4 py-3 text-sm font-medium tabular-nums outline-none focus:border-sage2 focus:ring-4 focus:ring-sage/10"
                />
              </div>

              <button className="mt-2 rounded-xl bg-sage2 px-6 py-3 text-sm font-bold text-[#172019] transition-colors hover:bg-[#BDD0B3] sm:col-span-2">
                Start my budget
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  return (
    <DashboardClient
      username={username}
      label={period.label}
      budget={Number(period.amount)}
      income={income}
      spent={spent}
      daysLeft={daysLeft}
      totalDays={totalDays}
      startDate={period.start_date}
      endDate={endDate}
      periodId={period.id}
      expenses={expenses}
    />
  );
}

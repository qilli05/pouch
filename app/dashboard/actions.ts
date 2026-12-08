"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function addMonths(date: Date, months: number) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

function isPeriodExpired(startDate: string, months: number) {
  const end = addMonths(new Date(startDate), months);
  return end.getTime() < Date.now();
}

function todayInMalaysia() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "00";
  const day = parts.find((part) => part.type === "day")?.value ?? "00";

  return `${year}-${month}-${day}`;
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function positiveAmount(value: FormDataEntryValue | null) {
  const amount = Number(value);

  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function readRecurringFields(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const amount = positiveAmount(formData.get("amount"));
  const category = String(formData.get("category") || "Other").trim();
  const note = String(formData.get("note") ?? "").trim();
  const frequency = String(formData.get("frequency") ?? "");
  const nextDueDate = String(formData.get("next_due_date") ?? "").trim();

  if (!name || name.length > 48) {
    return { error: "Name must be between 1 and 48 characters." } as const;
  }

  if (!amount) {
    return { error: "Enter an amount greater than zero." } as const;
  }

  if (!category || category.length > 48) {
    return { error: "Category must be between 1 and 48 characters." } as const;
  }

  if (note.length > 160) {
    return { error: "Note must be 160 characters or fewer." } as const;
  }

  if (!["weekly", "monthly", "yearly"].includes(frequency)) {
    return { error: "Choose a valid recurring frequency." } as const;
  }

  if (!isValidDate(nextDueDate)) {
    return { error: "Choose a valid next due date." } as const;
  }

  return {
    name,
    amount,
    category,
    note: note || null,
    frequency,
    next_due_date: nextDueDate,
  } as const;
}

type ActionResult = {
  success?: boolean;
  error?: string;
};

export async function startPeriod(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const amount = Number(formData.get("amount"));
  const label = String(formData.get("label") || "Budget").trim();
  const months = Number(formData.get("months") || 4);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Budget amount must be a positive number.");
  }

  if (!Number.isInteger(months) || months <= 0 || months > 60) {
    throw new Error("Budget duration must be between 1 and 60 whole months.");
  }

  if (!label || label.length > 48) {
    throw new Error("Budget name must be between 1 and 48 characters.");
  }

  const { data: latest, error: latestError } = await supabase
    .from("budget_periods")
    .select("start_date, months")
    .eq("user_id", user.id)
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) {
    console.error("startPeriod lookup failed:", latestError);
    throw new Error("Unable to check your current budget period.");
  }

  if (latest && !isPeriodExpired(latest.start_date, Number(latest.months))) {
    throw new Error("Your current budget period hasn't ended yet.");
  }

  const { error } = await supabase.from("budget_periods").insert({
    user_id: user.id,
    amount,
    label,
    months,
    start_date: todayInMalaysia(),
  });

  if (error) {
    console.error("startPeriod insert failed:", error);
    throw new Error(error.message);
  }

  revalidatePath("/dashboard");
}

export async function addExpense(
  formData: FormData
): Promise<ActionResult & { transaction?: Record<string, unknown> }> {
  const periodId = String(formData.get("period_id") ?? "").trim();
  const amount = Number(formData.get("amount"));
  const category = String(formData.get("category") || "Other").trim();
  const note = String(formData.get("note") || "").trim();

  if (!periodId) {
    return { error: "Budget period is missing. Refresh and try again." };
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Expense amount must be a positive number." };
  }

  if (!category || category.length > 48) {
    return { error: "Category must be between 1 and 48 characters." };
  }

  if (note.length > 160) {
    return { error: "Note must be 160 characters or fewer." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to add an expense." };
  }

  const { data: period, error: periodError } = await supabase
    .from("budget_periods")
    .select("id, start_date, months")
    .eq("id", periodId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (periodError) {
    console.error("addExpense period lookup failed:", periodError);
    return { error: "Unable to verify this budget period. Please try again." };
  }

  if (!period) return { error: "Budget period not found." };

  if (isPeriodExpired(period.start_date, Number(period.months))) {
    return { error: "This budget period has already ended." };
  }

  const { data: transaction, error } = await supabase
    .from("expenses")
    .insert({
      user_id: user.id,
      period_id: periodId,
      amount,
      category,
      note: note || null,
      spent_at: todayInMalaysia(),
      transaction_type: "expense",
    })
    .select("*")
    .single();

  if (error || !transaction) {
    console.error("addExpense insert failed:", error);
    return { error: error?.message || "Unable to add this expense." };
  }

  revalidatePath("/dashboard");
  return { success: true, transaction };
}

export async function addBalance(
  formData: FormData
): Promise<ActionResult & { transaction?: Record<string, unknown> }> {
  const periodId = String(formData.get("period_id") ?? "").trim();
  const amount = Number(formData.get("amount"));
  const category = String(formData.get("category") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!periodId) {
    return { error: "Budget period is missing. Refresh the page and try again." };
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Enter an amount greater than zero." };
  }

  if (!category || category.length > 48) {
    return { error: "Enter where the money came from (up to 48 characters)." };
  }

  if (note.length > 160) {
    return { error: "Keep the note under 160 characters." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to add balance." };
  }

  const { data: period, error: periodError } = await supabase
    .from("budget_periods")
    .select("id, start_date, months")
    .eq("id", periodId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (periodError) {
    console.error("addBalance period lookup failed:", periodError);
    return { error: "Unable to verify your budget period. Please try again." };
  }

  if (!period) return { error: "Budget period not found." };

  if (isPeriodExpired(period.start_date, Number(period.months))) {
    return { error: "This budget period has already ended." };
  }

  const { data: transaction, error } = await supabase
    .from("expenses")
    .insert({
      user_id: user.id,
      period_id: periodId,
      amount,
      category,
      note: note || null,
      spent_at: todayInMalaysia(),
      transaction_type: "income",
    })
    .select("*")
    .single();

  if (error || !transaction) {
    console.error("addBalance insert failed:", error);
    return { error: error?.message || "Unable to add this balance." };
  }

  revalidatePath("/dashboard");
  return { success: true, transaction };
}

export async function deleteExpense(
  formData: FormData
): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "").trim();

  if (!id) return { error: "Transaction ID is missing." };

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to remove this transaction." };
  }

  const { data, error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    console.error("deleteExpense failed:", error);
    return { error: "Unable to remove this transaction. Please try again." };
  }

  if (!data?.length) {
    return { error: "This transaction could not be found. Refresh and try again." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function updateUsername(formData: FormData) {
  const username = String(formData.get("username") ?? "").trim();

  if (username.length < 2 || username.length > 24) {
    return {
      error: "Username must be between 2 and 24 characters.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      error: "You must be logged in to change your username.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    data: {
      username,
    },
  });

  if (error) {
    return {
      error: error.message,
    };
  }

  revalidatePath("/dashboard");

  return {
    success: true,
  };
}

export async function deleteExpenses(
  formData: FormData
): Promise<ActionResult & { deletedCount?: number; deletedIds?: string[] }> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to remove expenses." };
  }

  const periodId = String(formData.get("period_id") ?? "").trim();
  const ids = [
    ...new Set(
      formData
        .getAll("ids")
        .map((id) => String(id).trim())
        .filter(Boolean)
    ),
  ];

  if (!periodId) {
    return { error: "Budget period is missing. Refresh and try again." };
  }

  if (ids.length === 0) {
    return { error: "Select at least one expense to remove." };
  }

  if (ids.length > 200) {
    return { error: "You can remove up to 200 expenses at once." };
  }

  const { data, error } = await supabase
    .from("expenses")
    .delete()
    .eq("user_id", user.id)
    .eq("period_id", periodId)
    .eq("transaction_type", "expense")
    .in("id", ids)
    .select("id");

  if (error) {
    console.error("deleteExpenses failed:", error);
    return { error: "Unable to remove expenses. Please try again." };
  }

  const deletedIds = (data ?? []).map((row) => row.id as string);

  if (deletedIds.length === 0) {
    return { error: "None of the selected expenses could be removed. Refresh and try again." };
  }

  revalidatePath("/dashboard");

  return {
    success: true,
    deletedCount: deletedIds.length,
    deletedIds,
  };
}

/* =========================================
   FINANCIAL FEATURES
========================================= */

/**
 * Loads the signed-in user's savings goals and recurring expenses.
 * The period is verified first so a client cannot use this action
 * to request data for another user's budget.
 */
export async function getFinancialFeatures(periodId: string) {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("You must be logged in.");
  }

  if (!periodId) {
    throw new Error("Budget period is missing.");
  }

  const { data: period, error: periodError } = await supabase
    .from("budget_periods")
    .select("id")
    .eq("id", periodId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (periodError || !period) {
    throw new Error("Unable to verify your budget period.");
  }

  const [goalsResult, recurringResult] = await Promise.all([
    supabase
      .from("savings_goals")
      .select(
        "id, name, target_amount, saved_amount, target_date, created_at"
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),

    supabase
      .from("recurring_expenses")
      .select(
        "id, name, amount, category, note, frequency, next_due_date, is_active, created_at"
      )
      .eq("user_id", user.id)
      .order("next_due_date", { ascending: true }),
  ]);

  if (goalsResult.error) {
    console.error("getFinancialFeatures goals failed:", goalsResult.error);
    throw new Error("Unable to load your savings goals.");
  }

  if (recurringResult.error) {
    console.error(
      "getFinancialFeatures recurring expenses failed:",
      recurringResult.error
    );
    throw new Error("Unable to load your recurring expenses.");
  }

  return {
    goals: goalsResult.data ?? [],
    recurringExpenses: recurringResult.data ?? [],
  };
}

export async function createSavingsGoal(
  formData: FormData
): Promise<ActionResult> {
  const name = String(formData.get("name") ?? "").trim();
  const targetAmount = positiveAmount(formData.get("target_amount"));
  const savedAmount = Number(formData.get("saved_amount") || 0);
  const targetDate = String(formData.get("target_date") ?? "").trim();

  if (!name || name.length > 48) {
    return { error: "Goal name must be between 1 and 48 characters." };
  }

  if (!targetAmount) {
    return { error: "Enter a target amount greater than zero." };
  }

  if (!Number.isFinite(savedAmount) || savedAmount < 0) {
    return { error: "Saved amount cannot be negative." };
  }

  if (savedAmount > targetAmount) {
    return { error: "Saved amount cannot exceed the target amount." };
  }

  if (targetDate && !isValidDate(targetDate)) {
    return { error: "Choose a valid target date." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to create a savings goal." };
  }

  const { error } = await supabase.from("savings_goals").insert({
    user_id: user.id,
    name,
    target_amount: targetAmount,
    saved_amount: savedAmount,
    target_date: targetDate || null,
  });

  if (error) {
    console.error("createSavingsGoal failed:", error);
    return { error: "Unable to create your savings goal." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function updateSavingsGoal(
  formData: FormData
): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const targetAmount = positiveAmount(formData.get("target_amount"));
  const savedAmount = Number(formData.get("saved_amount") || 0);
  const targetDate = String(formData.get("target_date") ?? "").trim();

  if (!id) return { error: "Savings goal ID is missing." };

  if (!name || name.length > 48) {
    return { error: "Goal name must be between 1 and 48 characters." };
  }

  if (!targetAmount) {
    return { error: "Enter a target amount greater than zero." };
  }

  if (!Number.isFinite(savedAmount) || savedAmount < 0) {
    return { error: "Saved amount cannot be negative." };
  }

  if (savedAmount > targetAmount) {
    return { error: "Saved amount cannot exceed the target amount." };
  }

  if (targetDate && !isValidDate(targetDate)) {
    return { error: "Choose a valid target date." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to update a savings goal." };
  }

  const { error } = await supabase
    .from("savings_goals")
    .update({
      name,
      target_amount: targetAmount,
      saved_amount: savedAmount,
      target_date: targetDate || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    console.error("updateSavingsGoal failed:", error);
    return { error: "Unable to update your savings goal." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function deleteSavingsGoal(
  formData: FormData
): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "").trim();

  if (!id) return { error: "Savings goal ID is missing." };

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to delete a savings goal." };
  }

  const { error } = await supabase
    .from("savings_goals")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    console.error("deleteSavingsGoal failed:", error);
    return { error: "Unable to delete your savings goal." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function createRecurringExpense(
  formData: FormData
): Promise<ActionResult> {
  const fields = readRecurringFields(formData);

  if ("error" in fields) return { error: fields.error };

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to add a recurring expense." };
  }

  const { error } = await supabase.from("recurring_expenses").insert({
    user_id: user.id,
    ...fields,
    is_active: true,
  });

  if (error) {
    console.error("createRecurringExpense failed:", error);
    return { error: "Unable to create your recurring expense." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function updateRecurringExpense(
  formData: FormData
): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "").trim();
  const fields = readRecurringFields(formData);

  if (!id) return { error: "Recurring expense ID is missing." };
  if ("error" in fields) return { error: fields.error };

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to update recurring expenses." };
  }

  const { error } = await supabase
    .from("recurring_expenses")
    .update({
      ...fields,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    console.error("updateRecurringExpense failed:", error);
    return { error: "Unable to update your recurring expense." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function deleteRecurringExpense(
  formData: FormData
): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "").trim();

  if (!id) return { error: "Recurring expense ID is missing." };

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to delete recurring expenses." };
  }

  const { error } = await supabase
    .from("recurring_expenses")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    console.error("deleteRecurringExpense failed:", error);
    return { error: "Unable to delete your recurring expense." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function setRecurringExpenseActive(
  formData: FormData
): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "").trim();
  const isActive = String(formData.get("is_active") ?? "") === "true";

  if (!id) return { error: "Recurring expense ID is missing." };

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to update recurring expenses." };
  }

  const { error } = await supabase
    .from("recurring_expenses")
    .update({
      is_active: isActive,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    console.error("setRecurringExpenseActive failed:", error);
    return { error: "Unable to update this recurring expense." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

/**
 * Records a recurring payment using the PostgreSQL function.
 * The database function prevents duplicate transactions for the same
 * recurring schedule and due date.
 */
export async function recordRecurringExpensePayment(
  formData: FormData
): Promise<ActionResult> {
  const recurringExpenseId = String(
    formData.get("recurring_expense_id") ?? ""
  ).trim();

  const periodId = String(formData.get("period_id") ?? "").trim();

  if (!recurringExpenseId || !periodId) {
    return { error: "Recurring expense or budget period is missing." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to record a recurring payment." };
  }

  const { data: period, error: periodError } = await supabase
    .from("budget_periods")
    .select("id")
    .eq("id", periodId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (periodError || !period) {
    return { error: "Unable to verify your budget period." };
  }

  const { error } = await supabase.rpc(
    "record_recurring_expense_payment",
    {
      p_recurring_expense_id: recurringExpenseId,
      p_period_id: periodId,
      p_paid_on: todayInMalaysia(),
    }
  );

  if (error) {
    console.error("recordRecurringExpensePayment failed:", error);
    return {
      error:
        error.message || "Unable to record this recurring payment.",
    };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

/* =========================================
   STATEMENT IMPORT
   A second way to get transactions in besides the manual Add forms:
   upload a CSV export from your bank, map its columns once in the
   browser, and bulk-insert the resulting rows here.
========================================= */

const MAX_IMPORT_ROWS = 500;

export type ImportRow = {
  date: string; // already normalized to YYYY-MM-DD client-side
  amount: number;
  type: "expense" | "income";
  category: string;
  note: string;
};

export async function importTransactions(
  periodId: string,
  rows: ImportRow[]
): Promise<ActionResult & { imported?: number; skipped?: number }> {
  if (!periodId) return { error: "Budget period is missing." };

  if (!Array.isArray(rows) || rows.length === 0) {
    return { error: "No rows to import." };
  }

  if (rows.length > MAX_IMPORT_ROWS) {
    return { error: `You can import up to ${MAX_IMPORT_ROWS} rows at a time.` };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to import transactions." };
  }

  const { data: period, error: periodError } = await supabase
    .from("budget_periods")
    .select("id, start_date, months")
    .eq("id", periodId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (periodError || !period) {
    return { error: "Unable to verify this budget period." };
  }

  if (isPeriodExpired(period.start_date, Number(period.months))) {
    return { error: "This budget period has already ended." };
  }

  const prepared: {
    user_id: string;
    period_id: string;
    amount: number;
    category: string;
    note: string | null;
    spent_at: string;
    transaction_type: "expense" | "income";
  }[] = [];

  // Rows that fail validation (bad date, non-positive amount, etc.) are
  // silently skipped rather than failing the whole import — a malformed
  // statement row shouldn't block the rows that parsed fine.
  for (const row of rows) {
    const amount = Number(row.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    if (!isValidDate(row.date)) continue;

    const type: "expense" | "income" = row.type === "income" ? "income" : "expense";
    const category = (row.category || "Imported").trim().slice(0, 48) || "Imported";
    const note = (row.note || "").trim().slice(0, 160) || null;

    prepared.push({
      user_id: user.id,
      period_id: periodId,
      amount,
      category,
      note,
      spent_at: row.date,
      transaction_type: type,
    });
  }

  if (prepared.length === 0) {
    return { error: "None of the rows were valid. Check the amounts and dates." };
  }

  const { error } = await supabase.from("expenses").insert(prepared);

  if (error) {
    console.error("importTransactions insert failed:", error);
    return { error: "Unable to import these transactions." };
  }

  revalidatePath("/dashboard");
  return {
    success: true,
    imported: prepared.length,
    skipped: rows.length - prepared.length,
  };
}
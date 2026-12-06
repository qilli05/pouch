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

export async function addExpense(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const periodId = String(formData.get("period_id") ?? "").trim();
  const amount = Number(formData.get("amount"));
  const category = String(formData.get("category") || "Other").trim();
  const note = String(formData.get("note") || "").trim();

  if (!periodId) throw new Error("Budget period is missing. Refresh and try again.");
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Expense amount must be a positive number.");
  }
  if (!category || category.length > 48) {
    throw new Error("Category must be between 1 and 48 characters.");
  }
  if (note.length > 160) {
    throw new Error("Note must be 160 characters or fewer.");
  }

  const { data: period, error: periodError } = await supabase
    .from("budget_periods")
    .select("id, start_date, months")
    .eq("id", periodId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (periodError) {
    console.error("addExpense period lookup failed:", periodError);
    throw new Error("Unable to verify this budget period.");
  }
  if (!period) throw new Error("Budget period not found.");
  if (isPeriodExpired(period.start_date, Number(period.months))) {
    throw new Error("This budget period has already ended.");
  }

  const { error } = await supabase.from("expenses").insert({
    user_id: user.id,
    period_id: periodId,
    amount,
    category,
    note: note || null,
    spent_at: todayInMalaysia(),
    transaction_type: "expense",
  });

  if (error) {
    console.error("addExpense insert failed:", error);
    throw new Error(error.message);
  }

  revalidatePath("/dashboard");
}

/**
 * Records money received during the active budget period.
 * The row is stored in `expenses` with transaction_type = "income" so the
 * existing transaction history can display both income and expenses.
 */
export async function addBalance(formData: FormData) {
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

  if (!period) {
    return { error: "Budget period not found." };
  }

  if (isPeriodExpired(period.start_date, Number(period.months))) {
    return { error: "This budget period has already ended." };
  }

  const { error } = await supabase.from("expenses").insert({
    // Required by the expenses table and its own-rows RLS policy.
    user_id: user.id,
    period_id: periodId,
    amount,
    category,
    note: note || null,
    spent_at: todayInMalaysia(),
    transaction_type: "income",
  });

  if (error) {
    console.error("addBalance insert failed:", error);
    return { error: error.message };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

/**
 * Keeps the existing action name so current transaction components continue
 * working. It removes either an expense or an income row from the signed-in
 * user's own transactions.
 */
export async function deleteExpense(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const id = String(formData.get("id") ?? "").trim();
  if (!id) throw new Error("Transaction ID is missing.");

  const { error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    console.error("deleteExpense failed:", error);
    throw new Error(error.message);
  }

  revalidatePath("/dashboard");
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

export async function deleteExpenses(formData: FormData) {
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

  const { error, count } = await supabase
    .from("expenses")
    .delete({ count: "exact" })
    .eq("user_id", user.id)
    .eq("period_id", periodId)
    .or("transaction_type.is.null,transaction_type.eq.expense")
    .in("id", ids);

  if (error) {
    console.error("deleteExpenses failed:", error);
    return { error: "Unable to remove expenses. Please try again." };
  }

  revalidatePath("/dashboard");

  return {
    success: true,
    deletedCount: count ?? 0,
  };
}

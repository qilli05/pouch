export type TransactionType = "expense" | "income";

/**
 * Kept as `Expense` to preserve existing imports in the Pouch components.
 * It now represents any row stored in the expenses table, including income.
 */
export type Expense = {
  id: string;
  amount: number | string;
  category: string | null;
  note: string | null;
  spent_at: string;
  // Existing rows are treated as expenses after the migration's default is applied.
  transaction_type?: TransactionType | null;
};

export type MobileTab = "overview" | "activity" | "add";

export function isIncome(transaction: Expense) {
  return transaction.transaction_type === "income";
}

export function isExpense(transaction: Expense) {
  return !isIncome(transaction);
}

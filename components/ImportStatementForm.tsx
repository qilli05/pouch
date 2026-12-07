"use client";

import { importTransactions, type ImportRow } from "@/app/dashboard/actions";
import Papa from "papaparse";
import { useMemo, useState } from "react";

type DateFormat = "DMY" | "MDY" | "YMD";
type AmountMode = "allExpenses" | "signed";

const NONE = "__none__";

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function parseAmount(raw: string): number | null {
  const trimmed = raw.trim();

  if (!trimmed || /^#+$/.test(trimmed)) return null;

  const negativeByBrackets = /^\(.*\)$/.test(trimmed);
  const cleaned = trimmed.replace(/[^0-9.,-]/g, "").replace(/,/g, "");

  if (!cleaned || cleaned === "-" || cleaned === ".") return null;

  const value = Number(cleaned);

  if (!Number.isFinite(value) || value === 0) return null;

  return negativeByBrackets ? -Math.abs(value) : value;
}

function isRealDate(year: number, month: number, day: number) {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    month < 1 ||
    month > 12 ||
    day < 1
  ) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function normaliseYear(year: number) {
  return year < 100 ? year + 2000 : year;
}

function formatDate(year: number, month: number, day: number) {
  if (!isRealDate(year, month, day)) return null;

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseDate(raw: string, format: DateFormat): string | null {
  const trimmed = raw.trim();

  if (!trimmed || /^#+$/.test(trimmed)) return null;

  // ISO format: 2026-12-07
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

  if (isoMatch) {
    const [, year, month, day] = isoMatch;

    return formatDate(Number(year), Number(month), Number(day));
  }

  // Text month format: 7-Dec-26, 07-December-2026
  const textMonthMatch = trimmed.match(
    /^(\d{1,2})[-/\s]([A-Za-z]+)[-/\s](\d{2,4})$/
  );

  if (textMonthMatch) {
    const [, dayText, monthText, yearText] = textMonthMatch;

    const month = MONTHS[monthText.toLowerCase()];
    const day = Number(dayText);
    const year = normaliseYear(Number(yearText));

    if (!month) return null;

    return formatDate(year, month, day);
  }

  // Numeric formats: 07/12/2026, 12/07/2026, 2026/12/07
  const parts = trimmed.split(/[/.\\-]/).map((part) => part.trim());

  if (parts.length !== 3 || parts.some((part) => !/^\d+$/.test(part))) {
    return null;
  }

  let day: number;
  let month: number;
  let year: number;

  if (format === "DMY") {
    [day, month, year] = parts.map(Number);
  } else if (format === "MDY") {
    [month, day, year] = parts.map(Number);
  } else {
    [year, month, day] = parts.map(Number);
  }

  year = normaliseYear(year);

  return formatDate(year, month, day);
}

function looksLikeHeader(row: string[] = []) {
  const text = row.join(" ").toLowerCase();

  return [
    "date",
    "transaction date",
    "description",
    "transaction description",
    "details",
    "narrative",
    "amount",
    "debit",
    "credit",
    "value",
    "reference 1",
    "reference1",
    "ref 1",
    "category",
  ].some((keyword) => text.includes(keyword));
}

export default function ImportStatementForm({
  periodId,
  onClose,
}: {
  periodId: string;
  onClose: () => void;
}) {
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [hasHeader, setHasHeader] = useState(false);

  const [dateCol, setDateCol] = useState<string>(NONE);
  const [descCol, setDescCol] = useState<string>(NONE);
  const [categoryCol, setCategoryCol] = useState<string>(NONE);
  const [amountCol, setAmountCol] = useState<string>(NONE);

  const [dateFormat, setDateFormat] = useState<DateFormat>("DMY");
  const [amountMode, setAmountMode] = useState<AmountMode>("signed");

  const [defaultCategory, setDefaultCategory] = useState("Imported");

  const [parseError, setParseError] = useState<string | null>(null);

  const [submitState, setSubmitState] = useState<
    | { status: "idle" }
    | { status: "submitting" }
    | { status: "error"; message: string }
    | { status: "done"; imported: number; skipped: number }
  >({ status: "idle" });

  const columnCount = rawRows[0]?.length ?? 0;
  const bodyRows = hasHeader ? rawRows.slice(1) : rawRows;
  const headerRow = hasHeader ? rawRows[0] : null;

  function columnLabel(index: number) {
    if (headerRow?.[index]?.trim()) {
      return headerRow[index].trim();
    }

    return `Column ${index + 1}`;
  }

  async function handleFile(file: File) {
    setParseError(null);
    setFileName(file.name);
    setSubmitState({ status: "idle" });

    try {
      const text = await file.text();

      const result = Papa.parse<string[]>(text, {
        skipEmptyLines: true,
        dynamicTyping: false,
      });

      if (result.errors.length > 0) {
        setParseError(
          "Couldn't read that file as CSV. Check that it was exported as CSV, not Excel or PDF."
        );
        setRawRows([]);
        return;
      }

      const rows = result.data as unknown as string[][];

      if (rows.length === 0) {
        setParseError("That file doesn't contain any transactions.");
        setRawRows([]);
        return;
      }

      setRawRows(rows);

      // Detect whether the first row contains column headings.
      const detectedHeader = looksLikeHeader(rows[0]);
      setHasHeader(detectedHeader);

      if (detectedHeader) {
        const header = rows[0].map((cell) => cell.toLowerCase().trim());

        const guess = (keywords: string[]) =>
          header.findIndex((cell) =>
            keywords.some((keyword) => cell.includes(keyword))
          );

        const guessedDate = guess(["date"]);

        const guessedDesc = guess([
          "transaction description",
          "description",
          "details",
          "narrative",
          "particular",
        ]);

        const guessedCategory = guess([
          "reference 1",
          "reference1",
          "ref 1",
          "category",
        ]);

        const guessedAmount = guess(["amount", "value", "debit", "credit"]);

        setDateCol(guessedDate >= 0 ? String(guessedDate) : NONE);
        setDescCol(guessedDesc >= 0 ? String(guessedDesc) : NONE);
        setCategoryCol(
          guessedCategory >= 0 ? String(guessedCategory) : NONE
        );
        setAmountCol(guessedAmount >= 0 ? String(guessedAmount) : NONE);
      } else {
        // Automatically detect columns in statements without headers.
        const firstTransaction = rows[0];

        const guessedDate = firstTransaction.findIndex(
          (cell) => parseDate(cell, "DMY") !== null
        );

        // Search from the right because bank statements commonly put
        // the transaction amount in the final column.
        let guessedAmount = -1;

        for (
          let column = firstTransaction.length - 1;
          column >= 0;
          column--
        ) {
          const hasCurrencyValue = rows.some((row) =>
            /\bRM\b/i.test(row[column] ?? "")
          );

          if (hasCurrencyValue) {
            guessedAmount = column;
            break;
          }
        }

        // Fallback if the statement doesn't include an RM prefix.
        if (guessedAmount < 0) {
          for (
            let column = firstTransaction.length - 1;
            column >= 0;
            column--
          ) {
            if (rows.some((row) => parseAmount(row[column] ?? "") !== null)) {
              guessedAmount = column;
              break;
            }
          }
        }

        setDateCol(guessedDate >= 0 ? String(guessedDate) : NONE);
        setAmountCol(guessedAmount >= 0 ? String(guessedAmount) : NONE);

        // This statement format:
        // Column 3 = Transaction Description
        // Column 4 = Reference 1 (Category)
        setDescCol(firstTransaction.length >= 3 ? "2" : NONE);
        setCategoryCol(firstTransaction.length >= 4 ? "3" : NONE);
      }
    } catch {
      setParseError("Unable to read this file. Please try exporting it again.");
      setRawRows([]);
    }
  }

  const parsedRows: ImportRow[] = useMemo(() => {
    if (dateCol === NONE || amountCol === NONE) return [];

    const dateIndex = Number(dateCol);
    const amountIndex = Number(amountCol);
    const descriptionIndex = descCol === NONE ? -1 : Number(descCol);
    const categoryIndex = categoryCol === NONE ? -1 : Number(categoryCol);

    const results: ImportRow[] = [];

    for (const row of bodyRows) {
      const rawDate = row[dateIndex] ?? "";
      const rawAmount = row[amountIndex] ?? "";

      const rawDescription =
        descriptionIndex >= 0 ? row[descriptionIndex] ?? "" : "";

      const rawCategory =
        categoryIndex >= 0 ? row[categoryIndex] ?? "" : "";

      const date = parseDate(rawDate, dateFormat);
      const amount = parseAmount(rawAmount);

      if (!date || amount === null) continue;

      // Negative amount = expense.
      // Positive amount = income.
      const type: "expense" | "income" =
        amountMode === "signed"
          ? amount < 0
            ? "expense"
            : "income"
          : "expense";

      results.push({
        date,
        amount: Math.abs(amount),
        type,

        // Reference 1 becomes the transaction category.
        category: rawCategory.trim() || defaultCategory.trim() || "Imported",

        // Transaction Description becomes the transaction note.
        note: rawDescription.trim(),
      });
    }

    return results;
  }, [
    bodyRows,
    dateCol,
    amountCol,
    descCol,
    categoryCol,
    dateFormat,
    amountMode,
    defaultCategory,
  ]);

  const skippedCount = bodyRows.length - parsedRows.length;

  async function handleImport() {
    if (parsedRows.length === 0 || submitState.status === "submitting") {
      return;
    }

    setSubmitState({ status: "submitting" });

    try {
      const result = await importTransactions(periodId, parsedRows);

      if (result.error) {
        setSubmitState({ status: "error", message: result.error });
        return;
      }

      setSubmitState({
        status: "done",
        imported: result.imported ?? 0,
        skipped: result.skipped ?? 0,
      });
    } catch {
      setSubmitState({
        status: "error",
        message: "Something went wrong while importing. Please try again.",
      });
    }
  }

  if (submitState.status === "done") {
    return (
      <div className="py-6 text-center">
        <p className="text-sm font-bold text-ink">
          Imported {submitState.imported} transaction
          {submitState.imported === 1 ? "" : "s"}
          {submitState.skipped > 0
            ? ` (${submitState.skipped} skipped)`
            : ""}
          .
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 rounded-xl bg-ink px-5 py-2.5 text-sm font-bold text-oat transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0"
        >
          Done
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-bold text-ink">
          Import from a statement
        </h3>

        <p className="mt-1 text-xs text-ink2">
          Upload your bank statement as a CSV file. Pouch will detect the
          transaction columns and prepare them for import.
        </p>
      </div>

      {!rawRows.length ? (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line px-4 py-10 text-center transition-transform duration-200 ease-out hover:-translate-y-1 hover:scale-[1.01] active:translate-y-0 active:scale-[0.99]">
          <span className="text-sm font-semibold text-ink">
            {fileName ?? "Choose a CSV file"}
          </span>

          <span className="text-xs text-ink2">
            CSV only, not Excel or PDF
          </span>

          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];

              if (file) {
                void handleFile(file);
              }

              event.target.value = "";
            }}
          />
        </label>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 text-xs text-ink2">
            <span className="min-w-0 truncate">
              {fileName} · {bodyRows.length} rows
            </span>

            <button
              type="button"
              onClick={() => {
                setRawRows([]);
                setFileName(null);
                setDateCol(NONE);
                setDescCol(NONE);
                setCategoryCol(NONE);
                setAmountCol(NONE);
                setHasHeader(false);
                setParseError(null);
                setSubmitState({ status: "idle" });
              }}
              className="shrink-0 font-semibold text-ink transition-transform duration-200 hover:-translate-y-0.5 hover:underline active:translate-y-0"
            >
              Choose a different file
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs text-ink2">
            <input
              type="checkbox"
              checked={hasHeader}
              onChange={(event) => setHasHeader(event.target.checked)}
            />
            First row is a header, not a transaction
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink2">
                Date column
              </label>

              <select
                value={dateCol}
                onChange={(event) => setDateCol(event.target.value)}
                className="w-full rounded-lg border border-line bg-surfaceInset px-3 py-2 text-sm"
              >
                <option value={NONE}>Select...</option>

                {Array.from({ length: columnCount }).map((_, index) => (
                  <option key={index} value={index}>
                    {columnLabel(index)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-ink2">
                Transaction Description column
              </label>

              <select
                value={descCol}
                onChange={(event) => setDescCol(event.target.value)}
                className="w-full rounded-lg border border-line bg-surfaceInset px-3 py-2 text-sm"
              >
                <option value={NONE}>None</option>

                {Array.from({ length: columnCount }).map((_, index) => (
                  <option key={index} value={index}>
                    {columnLabel(index)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-ink2">
                Category column (Reference 1)
              </label>

              <select
                value={categoryCol}
                onChange={(event) => setCategoryCol(event.target.value)}
                className="w-full rounded-lg border border-line bg-surfaceInset px-3 py-2 text-sm"
              >
                <option value={NONE}>Use fallback category</option>

                {Array.from({ length: columnCount }).map((_, index) => (
                  <option key={index} value={index}>
                    {columnLabel(index)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-ink2">
                Amount column
              </label>

              <select
                value={amountCol}
                onChange={(event) => setAmountCol(event.target.value)}
                className="w-full rounded-lg border border-line bg-surfaceInset px-3 py-2 text-sm"
              >
                <option value={NONE}>Select...</option>

                {Array.from({ length: columnCount }).map((_, index) => (
                  <option key={index} value={index}>
                    {columnLabel(index)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink2">
                Date format in file
              </label>

              <select
                value={dateFormat}
                onChange={(event) =>
                  setDateFormat(event.target.value as DateFormat)
                }
                className="w-full rounded-lg border border-line bg-surfaceInset px-3 py-2 text-sm"
              >
                <option value="DMY">DD/MM/YYYY (Malaysia default)</option>
                <option value="MDY">MM/DD/YYYY</option>
                <option value="YMD">YYYY-MM-DD</option>
              </select>

              <p className="mt-1 text-[11px] text-ink2">
                Text dates like 7-Dec-26 are detected automatically.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-ink2">
                How to treat amounts
              </label>

              <select
                value={amountMode}
                onChange={(event) =>
                  setAmountMode(event.target.value as AmountMode)
                }
                className="w-full rounded-lg border border-line bg-surfaceInset px-3 py-2 text-sm"
              >
                <option value="signed">
                  Negative = expense, positive = income
                </option>
                <option value="allExpenses">
                  Everything is an expense
                </option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-ink2">
              Fallback category
            </label>

            <input
              value={defaultCategory}
              onChange={(event) => setDefaultCategory(event.target.value)}
              maxLength={48}
              className="w-full rounded-lg border border-line bg-surfaceInset px-3 py-2 text-sm"
            />

            <p className="mt-1 text-[11px] text-ink2">
              Used only when the selected category column has an empty value.
            </p>
          </div>

          {dateCol !== NONE && amountCol !== NONE && (
            <div className="rounded-xl bg-surfaceInset p-3 text-xs">
              <p className="font-semibold text-ink">
                {parsedRows.length} row
                {parsedRows.length === 1 ? "" : "s"} ready to import
                {skippedCount > 0
                  ? `, ${skippedCount} will be skipped (unreadable date or amount)`
                  : ""}
                .
              </p>

              {parsedRows.slice(0, 4).map((row, index) => (
                <div
                  key={index}
                  className="mt-3 border-t border-line pt-2 text-ink2"
                >
                  <p>
                    {row.date} ·{" "}
                    {row.type === "income" ? "+" : "-"}RM
                    {row.amount.toFixed(2)}
                  </p>

                  <p className="mt-1 font-semibold text-ink">
                    Category: {row.category}
                  </p>

                  <p className="mt-1">
                    Note: {row.note || "No description"}
                  </p>
                </div>
              ))}

              {parsedRows.length > 4 && (
                <p className="mt-3 text-ink2">
                  ...and {parsedRows.length - 4} more
                </p>
              )}
            </div>
          )}

          {submitState.status === "error" && (
            <p className="text-sm text-rust">{submitState.message}</p>
          )}

          <button
            type="button"
            onClick={handleImport}
            disabled={
              parsedRows.length === 0 || submitState.status === "submitting"
            }
            className="w-full rounded-xl bg-ink px-5 py-3 text-sm font-bold text-oat transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50"
          >
            {submitState.status === "submitting"
              ? "Importing..."
              : `Import ${parsedRows.length} transaction${parsedRows.length === 1 ? "" : "s"}`}
          </button>
        </>
      )}

      {parseError && <p className="text-sm text-rust">{parseError}</p>}
    </div>
  );
}
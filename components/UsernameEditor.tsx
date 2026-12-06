"use client";

import { updateUsername } from "@/app/dashboard/actions";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function UsernameEditor({
  currentUsername,
}: {
  currentUsername: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [username, setUsername] = useState(currentUsername);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSaving(true);

    const formData = new FormData(event.currentTarget);

    try {
      const result = await updateUsername(formData);

      if (result?.error) {
        setError(result.error);
        return;
      }

      setIsOpen(false);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setUsername(currentUsername);
          setError("");
          setIsOpen(true);
        }}
        aria-label="Edit username"
        title="Edit username"
        className="ml-1 inline-flex h-7 w-7 -translate-y-0.5 items-center justify-center rounded-lg text-ink2 transition hover:bg-surfaceHover hover:text-ink"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4Z" />
        </svg>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !isSaving) {
                setIsOpen(false);
              }
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="username-editor-title"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={prefersReducedMotion ? { duration: 0 } : { type: "spring", stiffness: 320, damping: 28 }}
              className="w-full max-w-sm rounded-2xl border border-line bg-surfaceRaised p-6 shadow-2xl"
            >
              <div className="mb-6 flex items-start justify-between gap-3">
                <div>
                  <h2 id="username-editor-title" className="text-xl font-bold tracking-tight text-ink">
                    Edit username
                  </h2>
                  <p className="mt-1 text-sm text-ink2">
                    Change how your name appears on Pouch.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  disabled={isSaving}
                  aria-label="Close username editor"
                  className="rounded-lg p-2 text-ink2 transition hover:bg-surfaceHover hover:text-ink disabled:opacity-50"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="m18 6-12 12M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <form onSubmit={handleSubmit}>
                <label htmlFor="pouch-username" className="mb-2 block text-xs font-bold text-ink2">
                  Username
                </label>
                <input
                  id="pouch-username"
                  name="username"
                  type="text"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  minLength={2}
                  maxLength={24}
                  required
                  autoFocus
                  className="w-full rounded-xl border border-line bg-surfaceInset px-4 py-3 text-sm font-semibold text-ink outline-none transition focus:border-sage2 focus:ring-4 focus:ring-sage/10"
                  placeholder="Enter your username"
                />

                {error && <p className="mt-2 text-xs font-semibold text-rust">{error}</p>}

                <div className="mt-6 flex gap-3">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setIsOpen(false)}
                    className="flex-1 rounded-xl border border-line px-4 py-3 text-sm font-bold text-ink2 transition hover:bg-surfaceHover disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving || username.trim().length < 2}
                    className="flex-1 rounded-xl bg-sage2 px-4 py-3 text-sm font-bold text-[#172019] transition hover:bg-[#BDD0B3] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSaving ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </form>
              <p className="mt-4 text-center text-[11px] text-ink2">
                Use between 2 and 24 characters.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

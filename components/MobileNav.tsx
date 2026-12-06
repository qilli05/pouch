"use client";

import type { MobileTab } from "@/components/types";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";

type MobileNavProps = {
  activeTab: MobileTab;
  onNavigate: (tab: MobileTab) => void;
};

const tabs: { id: MobileTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "activity", label: "Activity" },
  { id: "add", label: "Add" },
];

function TabIcon({ tab }: { tab: MobileTab }) {
  if (tab === "overview") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m3 10 9-7 9 7" />
        <path d="M5 9v11h14V9M9 20v-6h6v6" />
      </svg>
    );
  }

  if (tab === "activity") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" />
        <path d="M3 3v5h5M12 7v5l3 2" />
      </svg>
    );
  }

  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export default function MobileNav({ activeTab, onNavigate }: MobileNavProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <LayoutGroup id="pouch-mobile-navigation">
      <motion.nav
        aria-label="Mobile navigation"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={prefersReducedMotion ? { duration: 0 } : { type: "spring", stiffness: 300, damping: 28 }}
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+12px)] left-4 right-4 z-50 mx-auto flex max-w-md items-center justify-around rounded-2xl border border-line/80 bg-[#1A221C]/95 p-2 shadow-[0_8px_30px_rgba(32,36,43,0.12)] backdrop-blur-xl lg:hidden"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-3 py-2.5 text-[10px] font-bold transition-colors ${
                active ? "text-ink" : "text-ink2 hover:text-ink"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="pouch-active-nav-tab"
                  className="absolute inset-0 rounded-xl bg-surfaceHover"
                  transition={prefersReducedMotion ? { duration: 0 } : { type: "spring", stiffness: 350, damping: 30 }}
                />
              )}
              <span className="relative z-10">
                <TabIcon tab={tab.id} />
              </span>
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </motion.nav>
    </LayoutGroup>
  );
}

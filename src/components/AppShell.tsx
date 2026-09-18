"use client";
// Sidebar on desktop, tab bar on mobile — Apple-style chrome around every page.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays, ChartPie, History, LayoutGrid, ListOrdered, Settings, Target, LogOut, Moon, Sun,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useEffect, useState } from "react";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutGrid },
  { href: "/transactions", label: "Transactions", icon: ListOrdered },
  { href: "/history", label: "History", icon: History },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/stats", label: "Statistics", icon: ChartPie },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const signOut = async () => {
    await createClient().auth.signOut();
    router.push("/login");
  };

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line p-4 md:flex">
        <p className="px-3 py-2 text-lg font-bold tracking-tight">
          Weekly <span className="text-accent">Wallet</span>
        </p>
        <nav className="mt-4 flex flex-1 flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                pathname === href
                  ? "bg-surface-2 text-ink"
                  : "text-ink-dim hover:bg-surface hover:text-ink"
              )}
            >
              <Icon size={18} /> {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setDark(!dark)}
            aria-label="Toggle dark mode"
            className="rounded-xl p-2.5 text-ink-dim hover:bg-surface-2"
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            onClick={signOut}
            className="flex flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-dim hover:bg-surface-2"
          >
            <LogOut size={18} /> Sign out
          </button>
        </div>
      </aside>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 md:px-8 md:pb-10">
        {children}
      </main>

      {/* Mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden">
        {NAV.slice(0, 5).map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-label={label}
            className={cn(
              "flex flex-col items-center gap-0.5 px-3 py-2 text-[10px]",
              pathname === href ? "text-accent" : "text-ink-dim"
            )}
          >
            <Icon size={20} /> {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

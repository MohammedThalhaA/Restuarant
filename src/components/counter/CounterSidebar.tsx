"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChefHat, LayoutDashboard, LogOut, Maximize, Minimize, QrCode, Smartphone, UtensilsCrossed } from "lucide-react";
import { RESTAURANT } from "@/lib/restaurant";

export type CounterPage = "dashboard" | "tables" | "menu";

const NAV: { id: CounterPage; href: string; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", href: "/counter", label: "Dashboard", icon: LayoutDashboard },
  { id: "tables", href: "/counter/tables", label: "Tables & QR", icon: QrCode },
  { id: "menu", href: "/counter/menu", label: "Menu", icon: UtensilsCrossed },
];

/** Dark sidebar shared by every counter page (same staff sign-in). */
export function CounterSidebar({ active, kitchenNew = 0, onSignedOut }: { active: CounterPage; kitchenNew?: number; onSignedOut: () => void }) {
  const [full, setFull] = useState(false);

  useEffect(() => {
    const onFs = () => setFull(Boolean(document.fullscreenElement));
    onFs();
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const item = "flex h-[46px] items-center gap-3.5 rounded-[14px] px-4";
  return (
    <aside className="relative flex w-[190px] shrink-0 flex-col overflow-hidden rounded-r-[28px] bg-gradient-to-b from-[#262626] to-ink px-3.5 pt-8 pb-5 text-white print:hidden">
      <span aria-hidden="true" className="absolute bottom-40 -left-10 size-56 rounded-full bg-white/[.04]" />
      <div className="mb-10 text-center">
        <svg className="mx-auto mb-2 size-[52px] text-[#9fd35a]" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
          <path d="M6 34h36" />
          <path d="M10 34a14 14 0 0 1 28 0" />
          <path d="M24 14v-4M21 10h6" />
        </svg>
        <b className="block text-[19px] leading-tight font-extrabold tracking-tight">{RESTAURANT.name}</b>
        <small className="text-[11px] font-semibold text-white/55">Counter</small>
      </div>
      <nav className="flex flex-col gap-1.5 text-[14px] font-semibold">
        {NAV.map(({ id, href, label, icon: Icon }) =>
          id === active ? (
            <span key={id} aria-current="page" className={`${item} bg-gradient-to-r from-leaf-500 to-leaf-500/60 font-bold shadow-[0_8px_20px_rgb(0_0_0/0.18)]`}>
              <Icon className="size-5" /> {label}
            </span>
          ) : (
            <Link key={id} href={href} className={`${item} text-white/80 hover:bg-white/10`}>
              <Icon className="size-5" /> {label}
            </Link>
          ),
        )}
        <Link href="/kitchen" className={`${item} text-white/80 hover:bg-white/10`}>
          <ChefHat className="size-5" /> Kitchen
          {kitchenNew > 0 && <span className="ml-auto rounded-full bg-spice px-2 text-[10.5px] font-extrabold">{kitchenNew}</span>}
        </Link>
        <a href="/table/1" target="_blank" rel="noreferrer" className={`${item} text-white/80 hover:bg-white/10`}>
          <Smartphone className="size-5" /> Guest menu
        </a>
      </nav>
      <div className="relative mt-auto rounded-[20px] border border-white/10 bg-white/[.08] p-4 text-center">
        <b className="block text-[13.5px] font-extrabold">Signed in as staff</b>
        <small className="mt-0.5 mb-3 block text-[11px] font-semibold text-white/60">Same PIN as the kitchen</small>
        <div className="flex justify-center gap-2">
          <button
            type="button"
            title={full ? "Exit full screen" : "Full screen"}
            aria-label={full ? "Exit full screen" : "Full screen"}
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
            className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20"
          >
            {full ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
          </button>
          <button
            type="button"
            onClick={async () => {
              await fetch("/api/staff", { method: "DELETE" });
              onSignedOut();
            }}
            className="flex h-9 items-center gap-1.5 rounded-full bg-leaf-500 px-3 text-[11.5px] font-bold whitespace-nowrap hover:bg-leaf-600"
          >
            <LogOut className="size-3.5" /> Sign out
          </button>
        </div>
      </div>
    </aside>
  );
}

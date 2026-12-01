"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Loader2 } from "lucide-react";

/**
 * Shows `children(onSignedOut)` once this device is signed in with the staff PIN,
 * otherwise a PIN pad. Used by the kitchen and the counter screens.
 */
export function StaffGate({ title, icon, children }: { title: string; icon: ReactNode; children: (onSignedOut: () => void) => ReactNode }) {
  const [staff, setStaff] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void fetch("/api/staff", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { staff: boolean }) => alive && setStaff(d.staff))
      .catch(() => alive && setStaff(false));
    return () => {
      alive = false;
    };
  }, []);

  const signedOut = useCallback(() => setStaff(false), []);

  if (staff === null) {
    return (
      <div className="grid h-dvh place-items-center bg-backdrop">
        <Loader2 className="size-8 animate-spin text-muted" />
      </div>
    );
  }
  return staff ? children(signedOut) : <PinScreen title={title} icon={icon} onDone={() => setStaff(true)} />;
}

function PinScreen({ title, icon, onDone }: { title: string; icon: ReactNode; onDone: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/staff", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin: value }) });
      if (!res.ok) throw new Error("Wrong PIN — try again");
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't sign in");
      setPin("");
    } finally {
      setBusy(false);
    }
  };

  const press = (d: string) => {
    if (!busy) setPin((p) => (p + d).slice(0, 6));
  };

  return (
    <div className="grid h-dvh place-items-center bg-backdrop p-6">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-[380px] rounded-[32px] bg-white p-7 text-center shadow-lift">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-leaf-100 text-leaf-600">
          {icon}
        </div>
        <h1 className="mt-4 text-[22px] font-extrabold tracking-tight">{title}</h1>
        <p className="mt-1 text-[13px] text-muted">Enter the staff PIN</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pin.length >= 4) void submit(pin);
          }}
        >
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            type="password"
            autoFocus
            aria-label="Staff PIN"
            className="mt-5 h-14 w-full rounded-2xl bg-surface text-center text-[26px] font-extrabold tracking-[0.5em] outline-none"
          />
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button key={d} type="button" onClick={() => press(d)} className="h-14 rounded-2xl bg-surface text-[20px] font-extrabold active:scale-95">
                {d}
              </button>
            ))}
            <button type="button" onClick={() => setPin((p) => p.slice(0, -1))} className="h-14 rounded-2xl bg-surface text-[14px] font-bold active:scale-95">
              Delete
            </button>
            <button type="button" onClick={() => press("0")} className="h-14 rounded-2xl bg-surface text-[20px] font-extrabold active:scale-95">
              0
            </button>
            <button type="submit" disabled={pin.length < 4 || busy} className="h-14 rounded-2xl bg-ink text-[15px] font-bold text-white disabled:opacity-40">
              {busy ? <Loader2 className="mx-auto size-5 animate-spin" /> : "Open"}
            </button>
          </div>
        </form>
        {error && <p className="mt-3 text-[13px] font-bold text-nonveg">{error}</p>}
      </motion.div>
    </div>
  );
}

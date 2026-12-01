"use client";

import { CreditCard } from "lucide-react";
import { StaffGate } from "@/components/staff/StaffGate";
import { CounterScreen } from "./CounterScreen";

/** Counter (cashier) screen behind the staff PIN. */
export function CounterApp() {
  return (
    <StaffGate title="Counter sign-in" icon={<CreditCard className="size-8" />}>
      {(onSignedOut) => <CounterScreen onSignedOut={onSignedOut} />}
    </StaffGate>
  );
}

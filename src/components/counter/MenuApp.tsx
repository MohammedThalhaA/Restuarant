"use client";

import { CreditCard } from "lucide-react";
import { StaffGate } from "@/components/staff/StaffGate";
import { MenuScreen } from "./MenuScreen";

/** Menu manager — part of the counter, same staff sign-in. */
export function MenuApp() {
  return (
    <StaffGate title="Counter sign-in" icon={<CreditCard className="size-8" />}>
      {(onSignedOut) => <MenuScreen onSignedOut={onSignedOut} />}
    </StaffGate>
  );
}

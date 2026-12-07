"use client";

import { CreditCard } from "lucide-react";
import { StaffGate } from "@/components/staff/StaffGate";
import { TablesScreen } from "./TablesScreen";

/** Tables & QR — part of the counter, same staff sign-in. */
export function TablesApp() {
  return (
    <StaffGate title="Counter sign-in" icon={<CreditCard className="size-8" />}>
      {(onSignedOut) => <TablesScreen onSignedOut={onSignedOut} />}
    </StaffGate>
  );
}

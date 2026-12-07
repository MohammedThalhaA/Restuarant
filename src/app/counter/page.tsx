import type { Metadata } from "next";
import { CounterScreen } from "@/components/counter/CounterScreen";

export const metadata: Metadata = {
  title: "Counter · ABC Restaurant",
};

/** Cashier / counter dashboard (desktop). Staff PIN required — same PIN as the kitchen. */
export default function CounterPage() {
  return <CounterScreen />;
}

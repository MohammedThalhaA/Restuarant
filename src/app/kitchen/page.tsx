import type { Metadata } from "next";
import { KitchenApp } from "@/components/kitchen/KitchenApp";

export const metadata: Metadata = {
  title: "Kitchen · ABC Restaurant",
};

/** Kitchen display (desktop / wall tablet). Staff PIN required. */
export default function KitchenPage() {
  return <KitchenApp />;
}

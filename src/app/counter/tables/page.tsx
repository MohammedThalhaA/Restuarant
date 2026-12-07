import type { Metadata } from "next";
import { TablesScreen } from "@/components/counter/TablesScreen";

export const metadata: Metadata = {
  title: "Tables & QR · ABC Restaurant",
};

/** Counter → Tables & QR: add tables, make and print each table's QR card. Same staff PIN as the counter. */
export default function TablesPage() {
  return <TablesScreen />;
}

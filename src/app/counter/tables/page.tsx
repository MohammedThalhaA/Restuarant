import type { Metadata } from "next";
import { TablesApp } from "@/components/counter/TablesApp";

export const metadata: Metadata = {
  title: "Tables & QR · ABC Restaurant",
};

/** Counter → Tables & QR: add tables, make and print each table's QR card. Same staff PIN as the counter. */
export default function TablesPage() {
  return <TablesApp />;
}

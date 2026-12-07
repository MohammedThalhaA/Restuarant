import type { Metadata } from "next";
import { MenuScreen } from "@/components/counter/MenuScreen";

export const metadata: Metadata = {
  title: "Menu · ABC Restaurant",
};

/** Counter → Menu: add and edit dishes, photos, prices, categories. Same staff PIN as the counter. */
export default function MenuPage() {
  return <MenuScreen />;
}

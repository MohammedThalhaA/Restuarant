import { redirect } from "next/navigation";

// Guests arrive through their table's QR code (/t/<table>-<code>). The bare site explains that.
export default function Home() {
  redirect("/scan");
}

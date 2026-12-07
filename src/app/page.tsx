import { redirect } from "next/navigation";

// The bare site only redirects to /scan, so there is nothing to pre-check for instant navigation.
export const instant = false;

// Guests arrive through their table's QR code (/t/<table>-<code>). The bare site explains that.
export default function Home() {
  redirect("/scan");
}

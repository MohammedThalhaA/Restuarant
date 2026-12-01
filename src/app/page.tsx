import { redirect } from "next/navigation";

// Each table's QR code opens /table/<number>. Visiting the bare site goes to Table 5's menu for now.
export default function Home() {
  redirect("/table/5");
}

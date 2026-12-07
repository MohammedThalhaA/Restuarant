import { Suspense } from "react";
import type { Metadata } from "next";
import { ScanPrompt } from "@/components/ScanPrompt";

export const metadata: Metadata = { title: "Scan your table's QR · ABC Restaurant" };

/** Landing page when no table is open yet, or after an old QR code was scanned (?old=1). */
export default function ScanPage({ searchParams }: PageProps<"/scan">) {
  return (
    <Suspense fallback={<ScanPrompt />}>
      {searchParams.then((q) => <ScanPrompt old={q.old === "1"} />)}
    </Suspense>
  );
}

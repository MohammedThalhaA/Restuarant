import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ScanPrompt } from "@/components/ScanPrompt";
import { withStore } from "@/server/db";
import { canUseTable } from "@/server/tables";

/** Every guest page of a table needs that table's QR pass (staff devices may open any table). */
export default function TableLayout({ children, params }: LayoutProps<"/table/[table]">) {
  return (
    <Suspense fallback={null}>
      <TableGate params={params}>{children}</TableGate>
    </Suspense>
  );
}

async function TableGate({ params, children }: { params: LayoutProps<"/table/[table]">["params"]; children: ReactNode }) {
  const n = Number((await params).table);
  if (!Number.isInteger(n) || n < 1 || n > 999) notFound();
  const jar = await cookies();
  const allowed = await withStore({}, () => canUseTable((name) => jar.get(name)?.value, n));
  if (!allowed) return <ScanPrompt />;
  return children;
}

import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { HomeScreen } from "@/components/home/HomeScreen";
import { withStore } from "@/server/db";
import { guestMenu } from "@/server/menu";

export const metadata: Metadata = {
  title: "Menu · ABC Restaurant",
};

export default function TableHomePage({ params }: PageProps<"/table/[table]">) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Menu params={params} />
    </Suspense>
  );
}

/** The live menu is read on every visit, so counter edits show up straight away. */
async function Menu({ params }: { params: PageProps<"/table/[table]">["params"] }) {
  const n = Number((await params).table);
  if (!Number.isInteger(n) || n < 1 || n > 999) notFound();
  await connection();
  const menu = await withStore({}, () => guestMenu());
  return <HomeScreen table={n} initialMenu={menu} />;
}

function HomeSkeleton() {
  return (
    <div className="min-h-dvh bg-backdrop">
      <div className="mx-auto min-h-dvh max-w-[440px] bg-page">
        <div className="aspect-[390/330] rounded-b-[50%] bg-gradient-to-b from-leaf-50 to-leaf-200" />
        <div className="grid grid-cols-2 gap-3 p-4">
          {[0, 1, 2, 3].map((k) => (
            <div key={k} className="h-56 animate-pulse rounded-[26px] bg-surface" />
          ))}
        </div>
      </div>
    </div>
  );
}

"use client";

import { TableCard, type CardData, type CardStyle } from "./QrCard";

// Real paper sizes. The card is drawn in `em`, so the font-size sets its size on paper.
const LAYOUT: Record<CardStyle, { perPage: number; landscape: boolean; font: string; grid: string }> = {
  // 2 × 2 cards, 100 × 140 mm each, on A4 portrait
  stand: { perPage: 4, landscape: false, font: "calc(100mm / 24.6)", grid: "grid-cols-2 gap-[6mm]" },
  // 2 tents side by side on A4 landscape; each is two 140 × 100 mm faces, fold on the middle line
  tent: { perPage: 2, landscape: true, font: "calc(140mm / 34.4)", grid: "grid-cols-2 gap-[8mm]" },
  // 3 × 4 stickers, 65 mm square, on A4 portrait
  sticker: { perPage: 12, landscape: false, font: "calc(65mm / 20)", grid: "grid-cols-3 gap-[3mm]" },
};

export const pageCss = (style: CardStyle) => `@page { size: A4 ${LAYOUT[style].landscape ? "landscape" : "portrait"}; margin: 0; }`;

/** Only visible when printing: the chosen cards laid out on A4 pages with cut lines. */
export function PrintSheet({ style, cards }: { style: CardStyle; cards: CardData[] }) {
  const l = LAYOUT[style];
  const pages: CardData[][] = [];
  for (let i = 0; i < cards.length; i += l.perPage) pages.push(cards.slice(i, i + l.perPage));

  return (
    <div className="hidden bg-white [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:block" style={{ fontSize: l.font }}>
      {pages.map((page, i) => (
        <section
          key={i}
          className={`grid place-content-center break-after-page ${l.landscape ? "h-[209mm] w-[297mm]" : "h-[296mm] w-[210mm]"}`}
        >
          <div className={`grid ${l.grid}`}>
            {page.map((d) =>
              style === "tent" ? (
                <div key={d.table} className="flex flex-col outline-[0.25mm] outline-[#bbb] outline-dashed">
                  <div className="rotate-180">
                    <TableCard style="tent" d={d} />
                  </div>
                  <div className="relative border-t-[0.3mm] border-dashed border-[#999]">
                    <span className="absolute -top-[2.2mm] right-[3mm] bg-white px-[1mm] text-[2.4mm] text-[#999]">fold here</span>
                    <TableCard style="tent" d={d} />
                  </div>
                </div>
              ) : (
                <div key={d.table} className="outline-[0.25mm] outline-[#bbb] outline-dashed">
                  <TableCard style={style} d={d} />
                </div>
              ),
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

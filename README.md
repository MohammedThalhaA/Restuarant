# ABC Restaurant — table ordering web app

Customers scan the QR code on their table and order, track and pay from their own phone.

**Stack:** Next.js 16 (App Router) · React 19 · Tailwind CSS 4 · Motion (animations) · Lucide icons · TypeScript

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000 — it redirects to Table 5's menu (`/table/5`). Each table's QR code opens `/table/<number>`.

## Customer screens (phone)

| Route | Screen |
| --- | --- |
| `/table/[table]` | Menu: C-curve with rotating photo category bubbles, dish cards, veg filter, search, cart → **Place order** |
| `/table/[table]/orders` | Live order: chef mascot, Placed → Cooking → Ready → Served on the curve, **countdown from the slowest dish**, per-dish timers, waiter & quick requests, shared bill → Request bill → Pay |
| `/table/[table]/bill` | Itemised bill, pay by UPI / card / cash (**test mode — no real charge**), thank-you + star rating |
| `/table/[table]/play` | **Table games** over the shop Wi-Fi: XO and Four in a Row against other tables (challenge, accept, rematch), table wins, free Wi-Fi card with QR |

## Staff screens (desktop)

| Route | Screen |
| --- | --- |
| `/kitchen` | **Kitchen display**: New → Cooking → Ready columns, tick each dish, Mark all ready, Picked up, late timers, station filters, "To cook now" totals, sold-out switches, new-order chime. Needs the **staff PIN**. |
| `/counter` | **Counter / cashier dashboard**: 3D restaurant floor with a live label on every table (free, seated, ordered, cooking, food ready, eating, wants the bill, needs cleaning, guest requests), glow rings on tables that need someone, a bell with everything waiting (bill, water/waiter calls, food at the pass, cleaning) and a chime, today's orders / tables paid / sales, live sales per hour, recent orders, and the bill card: **Collect** by UPI / card / cash (**test mode**), print the bill, then **Table wiped — free it**. Same **staff PIN** as the kitchen. |

## How the order flow works

1. Phones add dishes to their own cart (with an optional note for the kitchen), then **Place order** → `POST /api/tables/:n/orders`. Every phone at the table sees the same orders (shared tab).
2. The order appears on `/kitchen` under **New** with a chime. **Start cooking** → the customer sees *Cooking* and a countdown based on the slowest dish's prep time.
3. The cook ticks dishes as they finish (customers see each dish turn *Ready*); when all are done the ticket moves to **Ready**.
4. The waiter takes it → **Picked up** (on the kitchen screen or from the counter's bell) → the customer sees *Served*.
5. Request bill → Pay on the phone, or the counter collects it (test mode) → feedback + Vanakkam.
6. The counter taps **Table wiped — free it**: that session goes to history and the next guests at the table start with an empty bill.
7. A dish switched off on the kitchen screen shows as *Sold out* on every phone and can't be ordered.

Server data is kept in `web/.data/state.json` (git-ignored). Delete it to start clean.

## Settings (`web/.env.local`)

```
NEXT_PUBLIC_RESTAURANT_NAME=ABC Restaurant
NEXT_PUBLIC_WIFI_SSID=ABC_Guest
NEXT_PUBLIC_WIFI_PASSWORD=chaat2026
STAFF_PIN=1234   # change this! used to open /kitchen and /counter
```

## Where things live

- `src/components/orders/` — Orders screen pieces (`CurvedHero`, `ChefAvatar`, `OrderSummary`, `ItemCards`, `WaiterCard`, `QuickRequestSheet`, `BillCard`)
- `src/components/orders/geometry.ts` — shared curve / arc geometry
- `src/components/BottomNav.tsx` — floating black capsule navigation
- `src/lib/menu.ts` — the menu (categories, dishes, prices, photos)
- `src/lib/table-store.ts` — this phone's cart (sessionStorage)
- `src/server/` — server state (`store.ts`: orders, kitchen, counter, bill, payment), table games (`games.ts`), staff PIN (`staff.ts`)
- `src/app/api/` — the API the phones talk to
- `src/components/bill/`, `src/components/play/` — bill/payment and table-games screens
- `src/components/kitchen/`, `src/components/counter/`, `src/components/staff/StaffGate.tsx` — staff screens and their shared PIN sign-in
- `src/lib/floor.ts` + `public/counter/floor.jpg` — the counter's 3D floor picture and where each table sits on it (% positions). Swap the picture for your own layout and update the points.
- `src/lib/order.ts` — order types, bill maths (GST 5%) and the sample order shown before anything is placed
- `src/components/home/` — Home screen (`CategoryArc`, `DishCard`, `CartSheet`)
- `src/components/mascot/` + `public/mascot/*.mp4` — the chef mascot clips and player (see `docs/mascot.md`)
- `src/app/globals.css` — design tokens (light theme, leaf-green brand, pastel tints) and the chef animations

Dish photos are free Unsplash images (allowed host set in `next.config.ts`) — replace them with the restaurant's own photos.

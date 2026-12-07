// Menu types, plus the STARTING menu. On the first run the server copies SEED_MENU into
// web/.data/state.json; after that the menu is edited on the counter (Counter → Menu) and
// this list is no longer used. Photos are free Unsplash images (allowed in next.config.ts)
// until the restaurant uploads its own.

import { unsplash } from "./images";

export interface MenuItem {
  id: string;
  /** minutes the kitchen needs (drives the customer's countdown) */
  prep: number;
  name: string;
  note: string;
  price: number;
  isVeg: boolean;
  /** 0–3 chillies */
  spice: number;
  /** null for a new dish (shows "New") */
  rating: number | null;
  image: string;
  bestseller?: boolean;
  /** switched off on the counter: guests don't see it */
  hidden?: boolean;
}

export interface Category {
  id: string;
  name: string;
  /** pastel tint behind this category's photos */
  tint: string;
  /** which kitchen station cooks it (defaults by category id) */
  station?: import("./stations").StationId;
  items: MenuItem[];
}

/** A dish with its category's tint and id — what the guest screens look things up by. */
export type MenuDish = MenuItem & { tint: string; categoryId: string };

/** What GET /api/menu returns to the guest phones. */
export interface MenuView {
  now: number;
  categories: Category[];
  soldOut: string[];
}

export const indexMenu = (categories: Category[]) =>
  new Map<string, MenuDish>(categories.flatMap((c) => c.items.map((i) => [i.id, { ...i, tint: c.tint, categoryId: c.id }] as const)));

/** Pastel tints a new category can get. */
export const TINTS = ["var(--color-butter)", "var(--color-peach)", "var(--color-mint)", "var(--color-blush)", "var(--color-sky)"];

const PREP: Record<string, number> = {
  chaat: 6, starters: 14, biryani: 18, "south-indian": 10, mains: 15, breads: 7, drinks: 3, desserts: 3,
};
let currentCategory = "";
const item = (
  id: string, name: string, note: string, price: number, isVeg: boolean, spice: number, rating: number, photo: string, bestseller = false,
): MenuItem => ({ id, prep: PREP[currentCategory] ?? 10, name, note, price, isVeg, spice, rating, image: unsplash(photo), bestseller });
const cat = (c: Omit<Category, "items"> & { items: () => MenuItem[] }): Category => {
  currentCategory = c.id;
  return { ...c, items: c.items() };
};

export const SEED_MENU: Category[] = [
  cat({
    id: "chaat", name: "Chaat", tint: "var(--color-butter)",
    items: () => [
      item("pani-puri", "Pani Puri", "Crisp puris, spicy mint water", 40, true, 2, 4.8, "1708782340380-a1615fb5b250", true),
      item("bhel-puri", "Bhel Puri", "Puffed rice, chutneys, sev", 50, true, 1, 4.6, "1777732785406-f18022cbac1d"),
      item("dahi-papdi-chaat", "Dahi Papdi Chaat", "Curd, papdi, sweet tamarind", 70, true, 1, 4.7, "1680764955303-81618ecb67b5"),
      item("vada-pav", "Vada Pav", "Spiced potato vada in soft pav", 35, true, 2, 4.6, "1769030905851-c0e0a4fe5c51"),
      item("pav-bhaji", "Pav Bhaji", "Buttery bhaji with toasted pav", 110, true, 2, 4.8, "1753357303396-704b5abe8945"),
      item("samosa", "Samosa (2 pcs)", "With mint & tamarind chutney", 40, true, 1, 4.5, "1732519970445-8f2d6998961f"),
    ],
  }),
  cat({
    id: "starters", name: "Starters", tint: "var(--color-peach)",
    items: () => [
      item("paneer-tikka", "Paneer Tikka", "Smoky tandoor paneer", 220, true, 2, 4.7, "1666001120694-3ebe8fd207be", true),
      item("chicken-65", "Chicken 65", "Crispy, spicy fried chicken", 240, false, 3, 4.8, "1569058242253-92a9c755a0ec"),
      item("chilli-chicken", "Chilli Chicken", "Indo-Chinese, peppers & onion", 250, false, 3, 4.6, "1710508774177-7ac2f3492675"),
      item("gobi-manchurian", "Gobi Manchurian", "Crispy cauliflower, tangy glaze", 160, true, 2, 4.5, "1577186912275-4f74c57458ef"),
      item("tandoori-chicken", "Tandoori Chicken (half)", "Char-grilled, mint chutney", 280, false, 2, 4.7, "1652545296821-09a023a9fd08"),
    ],
  }),
  cat({
    id: "biryani", name: "Biryani", tint: "var(--color-peach)",
    items: () => [
      item("chicken-biryani", "Chicken Biryani", "Dum cooked, with raita", 250, false, 2, 4.9, "1716550781939-beb7d7247aae", true),
      item("mutton-biryani", "Mutton Biryani", "Tender mutton, aged basmati", 320, false, 2, 4.8, "1631515243349-e0cb75fb8d3a"),
      item("veg-biryani", "Veg Biryani", "Garden vegetables, saffron rice", 180, true, 1, 4.4, "1697155406055-2db32d47ca07"),
      item("egg-biryani", "Egg Biryani", "Masala eggs, fragrant rice", 200, false, 2, 4.5, "1681546898018-961e2a05c6fa"),
    ],
  }),
  cat({
    id: "south-indian", name: "South Indian", tint: "var(--color-mint)",
    items: () => [
      item("masala-dosa", "Masala Dosa", "Crisp dosa, potato masala", 90, true, 1, 4.8, "1708146464361-5c5ce4f9abb6", true),
      item("idli-sambar", "Idli Sambar (3)", "Soft idlis, sambar, chutneys", 60, true, 1, 4.6, "1589301760014-d929f3979dbc"),
      item("idli-vada", "Idli Vada Combo", "2 idlis, 1 medu vada", 80, true, 1, 4.6, "1787024231387-edccb8c44700"),
    ],
  }),
  cat({
    id: "mains", name: "Mains", tint: "var(--color-blush)",
    items: () => [
      item("paneer-butter-masala", "Paneer Butter Masala", "Rich, creamy tomato gravy", 240, true, 1, 4.7, "1631452180519-c014fe946bc7", true),
      item("butter-chicken", "Butter Chicken", "Classic makhani gravy", 280, false, 1, 4.8, "1772730064970-a7b2735c93b9"),
      item("dal-tadka", "Dal Tadka", "Yellow dal, ghee tempering", 160, true, 1, 4.6, "1736680056444-02b10f16a245"),
      item("chole-bhature", "Chole Bhature", "Spiced chickpeas, fluffy bhature", 150, true, 2, 4.7, "1788602564560-9bcbf0f9acb6"),
    ],
  }),
  cat({
    id: "breads", name: "Breads", tint: "var(--color-sky)",
    items: () => [
      item("butter-naan", "Butter Naan", "Soft, from the tandoor", 50, true, 0, 4.7, "1559561724-4ea348cd867f", true),
      item("garlic-naan", "Garlic Naan", "Garlic & coriander", 60, true, 0, 4.8, "1697155406014-04dc649b0953"),
      item("chapati", "Chapati (2)", "Whole wheat, soft", 30, true, 0, 4.4, "1600935926387-12d9b03066f0"),
      item("aloo-paratha", "Aloo Paratha", "Stuffed, with butter & curd", 70, true, 1, 4.6, "1718874560784-d4164371eb38"),
    ],
  }),
  cat({
    id: "drinks", name: "Drinks", tint: "var(--color-mint)",
    items: () => [
      item("mango-lassi", "Mango Lassi", "Thick, chilled, sweet", 80, true, 0, 4.8, "1623065422902-30a2d299bbe4", true),
      item("masala-chai", "Masala Chai", "Ginger, cardamom, kulhad", 30, true, 0, 4.9, "1619581073186-5b4ae1b0caad"),
      item("lime-soda", "Fresh Lime Soda", "Sweet or salted", 60, true, 0, 4.6, "1621330716555-5cad596c4562"),
      item("cold-coffee", "Cold Coffee", "With vanilla ice cream", 90, true, 0, 4.7, "1562447457-579fc34967fb"),
    ],
  }),
  cat({
    id: "desserts", name: "Desserts", tint: "var(--color-blush)",
    items: () => [
      item("gulab-jamun", "Gulab Jamun (2)", "Warm, soaked in syrup", 60, true, 0, 4.8, "1681476747916-8a8fc7e2001e", true),
      item("rasmalai", "Rasmalai (2)", "Saffron milk, pistachio", 80, true, 0, 4.7, "1694402594431-23c594be1745"),
      item("jalebi", "Jalebi", "Crisp, hot, saffron syrup", 50, true, 0, 4.6, "1622715395476-3dbcd161df05"),
    ],
  }),
];

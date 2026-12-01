// Kitchen stations — which cook makes which menu category.

export const STATIONS = [
  { id: "snacks", name: "Chaat & Snacks" },
  { id: "tandoor", name: "Tandoor & Breads" },
  { id: "mains", name: "Biryani & Mains" },
  { id: "drinks", name: "Drinks & Sweets" },
] as const;

export type StationId = (typeof STATIONS)[number]["id"];

const BY_CATEGORY: Record<string, StationId> = {
  chaat: "snacks",
  "south-indian": "snacks",
  starters: "tandoor",
  breads: "tandoor",
  biryani: "mains",
  mains: "mains",
  drinks: "drinks",
  desserts: "drinks",
};

export const stationOf = (categoryId: string): StationId => BY_CATEGORY[categoryId] ?? "mains";

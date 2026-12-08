// Kitchen sections ("stations") — which counter makes which menu category. The restaurant can
// add, rename and remove them on the counter's Menu page; these are the starting ones.

export interface Station {
  id: string;
  name: string;
  /** false = nothing to cook (packed desserts, ice cream …): its dishes go straight to Ready */
  cook: boolean;
}

export type StationId = string;

export const DEFAULT_STATIONS: Station[] = [
  { id: "snacks", name: "Chaat & Snacks", cook: true },
  { id: "tandoor", name: "Tandoor & Breads", cook: true },
  { id: "mains", name: "Biryani & Mains", cook: true },
  { id: "drinks", name: "Drinks & Sweets", cook: true },
];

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

/** The starting section for one of the starting menu's categories. */
export const stationOf = (categoryId: string): StationId => BY_CATEGORY[categoryId] ?? "mains";

/** A section id is short lowercase letters, digits and dashes. */
export const STATION_ID = /^[a-z0-9-]{1,24}$/;

// Restaurant details shown to customers and printed on thermal bills.
// Defaults come from .env.local and can be overridden from /counter Shop Settings.

export interface ShopReceiptSettings {
  name: string;
  tagline: string;
  address: string;
  phone: string;
  gstin: string;
  /** FSSAI food licence number — Indian restaurant bills print it under the GSTIN */
  fssai: string;
  billPrefix: string;
  serviceChargePct: number;
}

const rawServiceCharge = Number(process.env.NEXT_PUBLIC_SERVICE_CHARGE_PCT ?? 5);

export const DEFAULT_RECEIPT_SETTINGS: ShopReceiptSettings = {
  name: process.env.NEXT_PUBLIC_RESTAURANT_NAME ?? "ABC Restaurant",
  tagline: process.env.NEXT_PUBLIC_RESTAURANT_TAGLINE ?? "GOOD FOOD. GREAT MEMORIES.",
  address: process.env.NEXT_PUBLIC_RESTAURANT_ADDRESS ?? "",
  phone: process.env.NEXT_PUBLIC_RESTAURANT_PHONE ?? "",
  gstin: process.env.NEXT_PUBLIC_RESTAURANT_GSTIN ?? "",
  fssai: process.env.NEXT_PUBLIC_RESTAURANT_FSSAI ?? "",
  billPrefix: process.env.NEXT_PUBLIC_BILL_PREFIX ?? "ABC",
  serviceChargePct: Number.isFinite(rawServiceCharge) ? Math.min(25, Math.max(0, rawServiceCharge)) : 5,
};

export function resolveReceiptSettings(override?: Partial<ShopReceiptSettings> | null): ShopReceiptSettings {
  const sc = override?.serviceChargePct;
  return {
    name: override?.name?.trim() || DEFAULT_RECEIPT_SETTINGS.name,
    tagline: override?.tagline !== undefined ? override.tagline.trim() : DEFAULT_RECEIPT_SETTINGS.tagline,
    address: override?.address !== undefined ? override.address.trim() : DEFAULT_RECEIPT_SETTINGS.address,
    phone: override?.phone !== undefined ? override.phone.trim() : DEFAULT_RECEIPT_SETTINGS.phone,
    gstin: override?.gstin !== undefined ? override.gstin.trim() : DEFAULT_RECEIPT_SETTINGS.gstin,
    fssai: override?.fssai !== undefined ? override.fssai.trim() : DEFAULT_RECEIPT_SETTINGS.fssai,
    billPrefix: override?.billPrefix?.trim() || DEFAULT_RECEIPT_SETTINGS.billPrefix,
    serviceChargePct: typeof sc === "number" && Number.isFinite(sc) ? Math.min(25, Math.max(0, sc)) : DEFAULT_RECEIPT_SETTINGS.serviceChargePct,
  };
}

export const RESTAURANT = {
  name: DEFAULT_RECEIPT_SETTINGS.name,
  wifi: {
    ssid: process.env.NEXT_PUBLIC_WIFI_SSID ?? "ABC_Guest",
    password: process.env.NEXT_PUBLIC_WIFI_PASSWORD ?? "chaat2026",
  },
};

/** Standard Wi-Fi QR payload — phone cameras offer to join the network when they scan it. */
export const wifiQrPayload = (ssid: string, password: string) => {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");
  return `WIFI:T:WPA;S:${esc(ssid)};P:${esc(password)};;`;
};

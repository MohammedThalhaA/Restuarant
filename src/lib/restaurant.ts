// Restaurant details shown to customers. The admin panel will edit these later;
// for now set them with environment variables in web/.env.local.

export const RESTAURANT = {
  name: process.env.NEXT_PUBLIC_RESTAURANT_NAME ?? "ABC Restaurant",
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

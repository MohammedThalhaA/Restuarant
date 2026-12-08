import { attempt, bad, body } from "@/server/http";
import { savePayments, savePos, saveWifi, viewShopSettings } from "@/server/shop";
import { isStaff } from "@/server/staff";
import { route } from "@/server/db";
import type { PaymentSettings, PosDeviceSettings } from "@/lib/payments";
import type { WifiSettings } from "@/server/shop";

/** The counter's Payments & Wi-Fi page. Staff only. */
export const GET = route({}, async (req: Request) => {
  if (!isStaff(req)) return bad("Staff only", 401);
  return Response.json(viewShopSettings());
});

/**
 * Staff only.
 *   { action: "save-wifi", wifi: { ssid, password, show } }
 *   { action: "save-payments", payments: { live, upiId, payeeName, methods: { upi, card, cash } } }
 *   { action: "save-pos", pos: { connected, provider, deviceName, terminalId, connection, host } }
 */
export const POST = route({}, async (req: Request) => {
  if (!isStaff(req)) return bad("Staff only", 401);
  const b = await body<{ action?: string; wifi?: Partial<WifiSettings>; payments?: Partial<PaymentSettings>; pos?: Partial<PosDeviceSettings> }>(req);
  if (b.action === "save-wifi") return attempt(() => saveWifi(b.wifi ?? {})) ?? Response.json(viewShopSettings());
  if (b.action === "save-payments") return attempt(() => savePayments(b.payments ?? {})) ?? Response.json(viewShopSettings());
  if (b.action === "save-pos") return attempt(() => savePos(b.pos ?? {})) ?? Response.json(viewShopSettings());
  return bad("Unknown action");
});

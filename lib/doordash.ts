// DoorDash Drive (v2) client. Server-only.
// Env: DOORDASH_DEVELOPER_ID, DOORDASH_KEY_ID, DOORDASH_SIGNING_SECRET (from the Developer Portal → Credentials).
// Sandbox and production use the same base URL; which one you hit depends on the access key.
import { createHmac } from "node:crypto";

const BASE = "https://openapi.doordash.com/drive/v2";

export const doordashConfigured = () =>
  !!(process.env.DOORDASH_DEVELOPER_ID && process.env.DOORDASH_KEY_ID && process.env.DOORDASH_SIGNING_SECRET);

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** HS256 JWT with DoorDash's `dd-ver` header; valid 5 minutes (max allowed is 30). */
function jwt(): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT", "dd-ver": "DD-JWT-V1" }));
  const payload = b64url(
    JSON.stringify({
      aud: "doordash",
      iss: process.env.DOORDASH_DEVELOPER_ID,
      kid: process.env.DOORDASH_KEY_ID,
      iat: now,
      exp: now + 300,
    }),
  );
  // the signing secret is base64url text; Node's base64 decoder accepts both alphabets
  const key = Buffer.from(process.env.DOORDASH_SIGNING_SECRET!, "base64");
  const sig = createHmac("sha256", key).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${sig}`;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${jwt()}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(`DoorDash ${res.status}: ${data?.message ?? text.slice(0, 300)}`);
  return data as T;
}

/** US numbers → +1XXXXXXXXXX; anything else passed through. */
export function e164(phone: string | null | undefined): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return phone.startsWith("+") ? phone : undefined;
}

export type Address = { street?: string; unit?: string | null; city?: string; state?: string; zip?: string };
export const oneLine = (a: Address) =>
  [[a.street, a.unit].filter(Boolean).join(" "), a.city, [a.state, a.zip].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");

export type DriveDelivery = {
  external_delivery_id: string;
  delivery_status?: string;
  fee?: number;
  tracking_url?: string;
  dasher_name?: string;
  support_reference?: string;
};

export function createDelivery(input: {
  external_delivery_id: string;
  pickup_address: string; pickup_business_name: string; pickup_phone_number?: string; pickup_instructions?: string;
  dropoff_address: string; dropoff_phone_number?: string; dropoff_contact_given_name?: string;
  dropoff_instructions?: string; order_value: number; tip?: number;
}) {
  return call<DriveDelivery>("POST", "/deliveries", input);
}

export const getDelivery = (externalId: string) =>
  call<DriveDelivery>("GET", `/deliveries/${encodeURIComponent(externalId)}`);

export const cancelDelivery = (externalId: string) =>
  call<DriveDelivery>("PUT", `/deliveries/${encodeURIComponent(externalId)}/cancel`);

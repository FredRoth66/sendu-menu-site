import { NextResponse } from "next/server";

/** Menu reads are public: any website may query them. */
export const PUBLIC_CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, If-None-Match",
  "Access-Control-Expose-Headers": "ETag, X-Menu-Version",
};

export function json(body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
  return NextResponse.json(body, { status: init.status ?? 200, headers: { ...PUBLIC_CORS, ...init.headers } });
}

export function preflight() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_CORS });
}

/** CDN caches 60s, serves stale up to 5 min while revalidating. Webhooks tell sites to refetch sooner. */
export const MENU_CACHE = "public, s-maxage=60, stale-while-revalidate=300";

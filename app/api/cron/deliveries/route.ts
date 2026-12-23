// Vercel Cron (every minute): local offers that nobody took go to DoorDash; queued ones get dispatched.
import { runDispatch } from "@/lib/dispatch";

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`)
    return new Response("unauthorized", { status: 401 });
  const results = await runDispatch();
  return Response.json({ dispatched: results });
}

// POST: dispatch whatever is already queued for DoorDash (after staff tap "Send to DoorDash").
// Takes no input; it only acts on deliveries the database has already marked for DoorDash.
import { runDispatch } from "@/lib/dispatch";

export async function POST() {
  const results = await runDispatch();
  return Response.json({ dispatched: results.length, failed: results.filter((r) => !r.ok).length });
}

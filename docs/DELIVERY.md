# Delivery: local drivers first, DoorDash as the fallback

## How it works

1. **Drivers clock in.** Each driver (cab drivers at the bar, regulars, staff) has a private link,
   `sendu.menu/driver/<token>`, that works as their login. They tap **Clock in: I'm available**.
   - A clock-in lasts 4 hours. Keeping the page open keeps it going.
   - The bartender can also clock a driver in or out from **Staff tablet → Deliveries**.
   - A driver who's out on a run doesn't count as available.
2. **Checkout knows who's around.** `GET /api/v1/{slug}/delivery` returns:
   - `enabled`: delivery is shown only when it can actually happen.
   - `local_drivers_available`.
   - `by`: `local` or `doordash`.

   The customer sees "brought by a local driver" or "brought by DoorDash".
   Delivery is food only; bar items are refused.
3. **The customer pays up front:** food + tax + delivery fee + 4% service fee + tip. The tip goes to the driver.
4. **Dispatch:**
   - **Drivers available:** the run is offered to every available driver, and their phones buzz.
     The first one to tap **Accept** gets it. Other drivers see only the area (city/ZIP) and their pay;
     the address and the customer's phone show up after accepting.
   - **Nobody accepts within `local_offer_minutes`** (default 5): it goes to DoorDash.
   - **No drivers available at all:** it goes to DoorDash immediately.
   - `dispatch_mode` options:
     - `local_first` (default)
     - `local_only`: never DoorDash. Delivery is hidden when nobody is clocked in.
     - `doordash_only`
5. **The driver taps Picked it up, then Delivered.** The driver page shows the kitchen status ("READY for pickup")
   and has Maps and call buttons. **Can't make it** puts the run back on offer.
6. **Staff tablet → Deliveries:** see every run, assign a driver by hand, **Send to DoorDash**, and add drivers.
   Adding a driver shows their link once, with a **Text it** button.
7. **Paying drivers:** each run earns `driver_pay_cents` plus the customer's tip. The tablet shows what each
   driver is owed; tap **Paid $X** at the end of the night.

## Settings (per restaurant)

```sql
update restaurants set
  delivery_enabled = true,
  delivery_fee_cents = 500,      -- what the customer pays
  driver_pay_cents = 700,        -- what a local driver earns per run (plus tip)
  dispatch_mode = 'local_first', -- or 'local_only' / 'doordash_only'
  local_offer_minutes = 5,
  phone = '+1812XXXXXXX',
  address = '{"street":"...","city":"Seymour","state":"IN","zip":"47274"}'
where slug = 'on-the-rox';
```

DoorDash needs the street address and phone to find the pickup.

## DoorDash setup (Vercel env vars)

- `DOORDASH_DEVELOPER_ID`, `DOORDASH_KEY_ID`, `DOORDASH_SIGNING_SECRET`: from the DoorDash Developer Portal → Credentials.
  Sandbox keys work for testing (use their Delivery Simulator).
- `DOORDASH_WEBHOOK_SECRET`: any long random string. In the portal → Webhooks, set:
  - Endpoint: `https://sendu.menu/api/doordash/webhook`
  - Auth header: `Authorization: Bearer <that string>`

Without these keys, a delivery that would go to DoorDash turns red on the tablet as **NEEDS A DRIVER**.

Dispatch runs every minute (cron `/api/cron/deliveries`), right after payment, and when staff tap Send to DoorDash.

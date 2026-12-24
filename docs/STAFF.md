# Staff tablets, tabs and the kitchen screen

| Screen | URL | Who |
|---|---|---|
| Staff tablet | `sendu.menu/staff/{slug}` | bartenders and servers |
| Kitchen screen | `sendu.menu/kitchen/{slug}` | kitchen (until the printer is installed) |
| Customer phone ordering | `sendu.menu/{slug}` | customers (when `ordering_enabled`) |

## How orders flow

- **Staff tablet:** a server signs in on any tablet in the bank. They stay signed in until they've been idle for
  `restaurants.staff_idle_minutes` (60 by default). The database enforces the same limit on every action.
  - Tap items, then enter an **order name**, pick **Eat in / Carry out**, and optionally a table or seat and a kitchen note.
  - **Send to kitchen** charges nothing. The order goes straight to the kitchen (`in_kitchen`), inventory is deducted,
    and the order lands on the **open tab for that name**. Sending the same name again adds to the same tab;
    case and extra spaces are ignored, so "mike" goes on Mike's tab.
  - Ticket header: `@jess · MIKE · CARRY OUT · Table 12`.
- **Customer phone order:** the customer picks Eat in / Carry out, gives a name and phone, and prepays by card.
  The **4% service fee** is added automatically. The ticket header reads `@phone · DANA · EAT IN`.
- **Checkout at the bar:** the *Open tabs* screen shows each tab's **cash total** and **card total**
  (card total = cash total + 4% fee). *Paid cash* closes the tab with no fee.
  Card payments on a Stripe reader come with the merchant-account switch;
  the webhook will call `close_tab(tab, 'card', tip, payment_intent)`.

## Fees and plans (per restaurant)

`restaurants.service_fee_bps` (400 = 4%) and `service_fee_flat_cents` apply to card payments only.
The fee is charged on subtotal + tax, not on the tip.
`plan` is one of `free`, `ordering` or `delivery` (the public tiers). `plan_price_cents` holds the monthly price;
null means the plan's default price or a comped account.

## Adding a staff member

1. Create the login: Supabase dashboard → Authentication → Add user (email + password, auto-confirm).
2. Link it to the restaurant (SQL editor):

```sql
-- replace the email, name and tag
with u as (select id from auth.users where email = 'jess@example.com'),
     r as (select id from restaurants where slug = 'on-the-rox')
insert into restaurant_members (restaurant_id, user_id, role) select r.id, u.id, 'staff' from r, u;

with u as (select id from auth.users where email = 'jess@example.com'),
     r as (select id from restaurants where slug = 'on-the-rox')
insert into staff_profiles (restaurant_id, user_id, display_name, tag, position)
select r.id, u.id, 'Jess', 'jess', 'server' from r, u;      -- tag shows on tickets as @jess
```

For a shared bar login that prints as `@bar`, use tag `bar` and position `bartender`.
A kitchen screen login only needs the `restaurant_members` row (role `staff`).

## Security fix in this migration

`import_supplier_prices` and `import_menu` checked `current_user in ('postgres','service_role')`. Inside a
SECURITY DEFINER function, `current_user` is always the function owner, so that check always passed.
As a result, any signed-in account could write supplier prices for any restaurant.
Both functions now use `public.is_backend()`, which accepts only the service-role key or a direct database session.

## Tests

`test/staff_test.sql` covers:
- the 4% quote
- the sign-in requirement and the idle timeout
- tickets, tabs and the cash vs. card close
- RLS on tabs
- the price-import lockdown
- a phone order with the fee

## Bar tabs (migration `20261223000200_bar_tabs.sql`)

The **Open tabs** screen on the staff tablet:

- **Board:** every open tab, grouped by table. Each shows its running cash total and a drinks / food count.
  Tap a table header to see the **table total**, or use **Combine into one check** to merge the table's tabs.
- **New tab:** a name, a table, or both ("Mike", "Blue shirt", "Table 5").
- **Quick drinks:** one tap adds the drink to the selected tab. Nothing prints.
  - Drink buttons come from menu categories with `station = 'bar'`.
  - Until the drink list is loaded, use **+ Custom drink** (name + price). It's saved as a quick key on that tablet.
- **Edit lines:**
  - **− / +** changes the quantity. Going to 0 removes the line.
  - **Void** asks for a reason (rang in wrong, comp, spilled, changed mind, walked out). The line stays visible,
    struck through, with the reason and who voided it.
  - **Move** sends a line to another tab, for example when a drink was rung on the wrong person.
  - **Merge into…** folds the whole tab into another one.
- **Totals:** subtotal, tax, a **cash** total, and a **card** total that includes the 4% fee. *Paid cash* closes the tab.

Sending from **New order** can mix food and drinks. Food prints in the kitchen, and drinks go straight onto the tab.
Order totals and inventory follow every edit: a voided burger puts its patty, bun, etc. back on the shelf.

### Making drinks bar items

```sql
update categories set station = 'bar' where slug in ('draft-beer','bottles','mixed-drinks','shots','wine');
```

# Suppliers & pricing (inventory part 1)

## Model
- **suppliers**: a shared directory for every sendu.menu restaurant (18 loaded: Sysco ×2, Performance, Restaurant Depot ×2, JJ, 7k Farms, S.J., Wabash, Heartland, Delco, I F & P, Tova, Custom Food Solutions, Specialty Distributors, North Vernon Beverage, Walmart Seymour, Sam's Club Columbus). Phones and websites are blank; fill them in.
- **restaurant_suppliers**: a restaurant's own relationship with a supplier (`active`, `option` or `inactive`, plus account #, rep, order and delivery days, minimum order). On The Rox has both Sysco houses, Walmart and Sam's active; everyone else is an option.
- **supplier_products**: a product as one supplier sells it to one restaurant (SKU, name, pack), mapped to an **ingredient**. The pack is converted into the ingredient's unit (6/5 LB → 480 oz). When the units don't convert (a 10 lb case of 4 oz patties → 40 *each*), set `units_per_pack_override`.
- **supplier_prices**: price history per pack, append-only. Each price has a date and a source (`csv` / `manual` / `reference` / `invoice`).
- Everything except the directory itself is private to the restaurant (RLS).

## Views
| View | What it answers |
|---|---|
| `supplier_product_costs` | Latest and previous price, cost per ingredient unit, % change, stale flag |
| `ingredient_costs` | The cost each ingredient is costed at (preferred product → cheapest real price → reference price), plus the cheapest source |
| `menu_item_costs` | Plate cost, margin and food-cost % per item and size, using the default choices. `cost_status` = complete / partial / unpriced. `depends_on_choices` marks items like Sample Platter |
| `price_alerts` | Products whose price moved by at least `restaurants.price_alert_pct` (default 10%) |
| `reorder_suggestions` | Ingredients at or below the reorder point → packs to order from the cost-basis supplier, with estimated cost |
| `unmapped_supplier_products` | Imported products not matched to an ingredient yet, with the closest-named ingredient as a suggestion |

## Getting prices in
```bash
# Sysco Shop order-guide export, or any distributor CSV
node scripts/import-prices.mjs --restaurant on-the-rox --supplier sysco-indianapolis --file order_guide.csv
# Walmart / Sam's shelf prices (fill seed/price-template.csv)
node scripts/import-prices.mjs --restaurant on-the-rox --supplier walmart-seymour --file walmart.csv --source reference
# check how a file parses without writing anything
node scripts/import-prices.mjs ... --dry-run
```
The importer recognizes common headers (SUPC/Item #, Description, Brand, Pack + Size, Case Price/Price). It upserts products by SKU, or by name when there's no SKU, and keeps existing ingredient matches. It records a price only when the price changed. At the end it lists unmatched products with suggestions.

Manual entry uses the same `import_supplier_prices(...)` RPC, so the admin form can call it directly.

## Notes
- **#10 cans:** the pack parses as 6 cans with no size. Set `units_per_pack_override` (for example 6 × 105 fl oz = 630) when you map it.
- **Reference prices:** Walmart and Sam's prices are only used for costing when no Sysco or other real price exists. They're always shown as the "cheapest source" comparison.
- **Reorder points:** reorder needs `ingredients.reorder_point` / `par_level` and a starting stock count; none are set yet.

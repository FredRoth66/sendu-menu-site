// Shape returned by GET /api/v1/{slug}/menu (and RPC get_public_menu)
export type Money = number; // integer cents

export interface PublicMenu {
  restaurant: {
    slug: string; name: string; tagline: string | null; timezone: string;
    phone: string | null; address: Record<string, string>; ordering_enabled: boolean;
  };
  menu_version: number;
  updated_at: string;
  generated_at: string;
  categories: MenuCategory[];
}

export interface MenuCategory {
  id: string; slug: string; name: string; description: string | null; items: MenuItem[];
}

export interface MenuItem {
  id: string; slug: string; name: string; description: string | null;
  type: "standard" | "build_your_own" | "special";
  price_cents: Money | null; price_unit: string | null; price_display: string | null;
  tags: string[];
  orderable: boolean; available_now: boolean; in_stock: boolean;
  /** priced, so staff can ring it up even when it's off for online ordering */
  staff_orderable?: boolean;
  availability: { days?: number[]; from?: string; until?: string }; // days: 0=Sun … 6=Sat
  images: { url: string; alt: string; primary: boolean }[];
  variants: { id: string; name: string; price_cents: Money; price_display: string; default: boolean }[];
  modifier_groups: ModifierGroup[];
  ingredients: string[];
  allergens: string[];
  updated_at: string;
  category?: { slug: string; name: string }; // only on single-item responses
}

export interface ModifierGroup {
  id: string; slug: string; name: string; description: string | null;
  /** choice: pick from a list · removal: what it comes with (uncheck to remove) · addon: paid extras */
  kind?: "choice" | "removal" | "addon";
  min: number; max: number | null;
  options: { id: string; name: string; price_delta_cents: Money; price_display: string | null; default: boolean; allergens: string[] }[];
}

export interface CartLine {
  item_id: string; variant_id?: string | null; quantity?: number; option_ids?: string[]; instructions?: string;
}

export interface Quote {
  lines: (CartLine & { item_name: string; variant_name: string | null; unit_price_cents: Money; line_total_cents: Money;
                       options: { option_id: string; group: string; name: string; price_delta_cents: Money }[] })[];
  subtotal_cents: Money; tax_cents: Money;
  /** Cash / tab amount (subtotal + tax). */
  total_cents: Money;
  /** Service fee added to card payments (restaurant's service_fee_bps, 4% by default). */
  service_fee_cents: Money; service_fee_label: string;
  /** What a card is charged before tip: total_cents + service_fee_cents. */
  card_total_cents: Money;
  /** Present when quoted with a service type (quote_order). */
  delivery_fee_cents: Money; service_type?: ServiceType;
  errors: string[];
}

export type ServiceType = "dine_in" | "carry_out" | "delivery";

/** GET /api/v1/{slug}/delivery */
export interface DeliveryInfo {
  enabled: boolean; fee_cents: Money; radius_miles: number; alcohol_allowed: boolean;
  local_drivers_available: number; by: "local" | "doordash" | null;
}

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
  min: number; max: number | null;
  options: { id: string; name: string; price_delta_cents: Money; price_display: string | null; default: boolean; allergens: string[] }[];
}

export interface CartLine {
  item_id: string; variant_id?: string | null; quantity?: number; option_ids?: string[]; instructions?: string;
}

export interface Quote {
  lines: (CartLine & { item_name: string; variant_name: string | null; unit_price_cents: Money; line_total_cents: Money;
                       options: { option_id: string; group: string; name: string; price_delta_cents: Money }[] })[];
  subtotal_cents: Money; tax_cents: Money; total_cents: Money; errors: string[];
}

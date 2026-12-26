// A generic sample menu for showing off the theme templates. No real restaurant's name, items or prices.
import type { MenuViewModel, ViewItem } from "@/lib/menu-view";

let n = 0;
const item = (name: string, price: string, description: string | null, extra: Partial<ViewItem> = {}): ViewItem => ({
  id: `sample-${++n}`, name, price, description, variants: [], options: [], comesWith: [], addOns: null,
  tags: [], days: null, special: false, images: [], allergens: [], ...extra,
});

export const SAMPLE_MENU: MenuViewModel = {
  restaurant: { name: "", tagline: null, phone: null, address: {}, timezone: "America/Indianapolis" },
  layout: { tagline: "Your tagline goes here.", print: { pages: 1 } },
  specials: [
    item("Soup & Half Sandwich", "$11", "Today's soup with half of any sandwich.", { special: true, days: [3] }),
    item("Taco Tuesday", "$2 each", "Beef, chicken or pork.", { special: true, days: [2] }),
    item("Fish Fry Friday", "$14", "Beer-battered cod, fries and slaw.", { special: true, days: [5], tags: ["fish"] }),
  ],
  sections: [
    {
      id: "s-apps", name: "Starters", description: null, notes: [],
      items: [
        item("House Fries", "$5", "Hand-cut and seasoned.", { tags: ["vegetarian"] }),
        item("Loaded Nachos", "$12", "Cheese, jalapeños, pico and sour cream.", { options: [{ name: "Add", choices: "Chicken, Beef, Pulled Pork" }] }),
        item("Chicken Wings", "$11", "Eight wings tossed your way.", { tags: ["wings", "chicken"], options: [{ name: "Sauce", choices: "Buffalo, BBQ, Garlic Parmesan, Dry Rub" }] }),
        item("Fried Pickles", "$7", "With ranch for dipping.", { tags: ["vegetarian"] }),
      ],
    },
    {
      id: "s-salads", name: "Salads", description: "Dressings: Ranch, Italian, Honey Mustard, Balsamic", notes: [],
      items: [
        item("Garden Salad", "$8", "Mixed greens, tomato, cucumber and croutons.", { tags: ["vegetarian"] }),
        item("Grilled Chicken Salad", "$13", "Garden salad topped with grilled chicken.", { tags: ["chicken"] }),
      ],
    },
    {
      id: "s-sandwiches", name: "Burgers & Sandwiches", description: "Served with fries or chips.", notes: [],
      items: [
        item("Classic Burger", "$12", "Half-pound burger on a toasted bun.", {
          comesWith: ["Lettuce", "Tomato", "Onion", "Pickles", "Cheese"], addOns: "Add Bacon or Fried Egg for $2",
        }),
        item("Grilled Chicken Sandwich", "$12", "Marinated chicken breast, lettuce and tomato.", { tags: ["chicken"] }),
        item("Fish Sandwich", "$13", "Crispy cod with tartar sauce.", { tags: ["fish"] }),
        item("Veggie Wrap", "$10", "Grilled vegetables and hummus.", { tags: ["vegetarian"] }),
      ],
    },
    {
      id: "s-entrees", name: "Entrées", description: "Served with two sides.", notes: [],
      items: [
        item("Ribeye Steak", "$26", "12 oz, cooked to order.", { tags: ["steak"] }),
        item("Chicken Tenders", "$13", "Hand-breaded tenders with your choice of sauce.", { tags: ["chicken"] }),
        item("Grilled Salmon", "$21", "Lemon butter and herbs.", { tags: ["fish"] }),
      ],
    },
    {
      id: "s-desserts", name: "Desserts", description: null, notes: [],
      items: [
        item("Cheesecake", "$6", "Ask about today's topping."),
        item("Brownie Sundae", "$7", "Warm brownie, vanilla ice cream, chocolate sauce."),
      ],
    },
  ],
};

/** A generic fine-dining sample (steakhouse style) shown with the Fine Dining templates. No real restaurant's items. */
export const FINE_SAMPLE_MENU: MenuViewModel = {
  restaurant: { name: "", tagline: null, phone: null, address: {}, timezone: "America/Indianapolis" },
  layout: { tagline: "Your tagline goes here.", print: { pages: 1 } },
  specials: [],
  sections: [
    {
      id: "f-starters", name: "Starters", description: null, notes: [],
      items: [
        item("Jumbo Shrimp Cocktail", "$22", "Chilled shrimp, horseradish cocktail sauce, lemon."),
        item("Crab Cake", "$24", "Lump crab, remoulade, pickled shallot."),
        item("Beef Carpaccio", "$19", "Shaved tenderloin, capers, arugula, parmesan."),
        item("French Onion Soup", "$12", "Gruyère crouton."),
        item("Oysters on the Half Shell", "Market Price", "Mignonette and lemon. Half or full dozen."),
        item("Thick-Cut Bacon", "$18", "Maple glaze, cracked pepper."),
      ],
    },
    {
      id: "f-steaks", name: "Steaks", description: "Hand-cut and aged. Served with one side.", notes: [],
      items: [
        item("Filet Mignon", null as unknown as string, "Center-cut tenderloin.", { tags: ["steak"], variants: [{ name: "8 oz", price: "$58" }, { name: "12 oz", price: "$72" }] }),
        item("Bone-In Ribeye", "$74", "22 oz, richly marbled.", { tags: ["steak"] }),
        item("New York Strip", "$62", "16 oz, firm and full-flavored.", { tags: ["steak"] }),
        item("Porterhouse for Two", "$128", "40 oz, carved tableside."),
        item("Dry-Aged Kansas City Strip", "$84", "Aged 45 days in house."),
        item("Prime Rib", "$54", "Slow-roasted, au jus. Limited each night."),
      ],
    },
    {
      id: "f-seafood", name: "Seafood & More", description: null, notes: [],
      items: [
        item("Chilean Sea Bass", "$52", "Miso glaze, baby bok choy.", { tags: ["fish"] }),
        item("Lobster Tail", "$68", "Cold-water tail, drawn butter.", { tags: ["fish"] }),
        item("Seared Scallops", "$48", "Brown butter, sweet corn purée.", { tags: ["fish"] }),
        item("Roasted Half Chicken", "$36", "Herb jus, garlic mashed potatoes.", { tags: ["chicken"] }),
        item("Double-Cut Pork Chop", "$42", "Apple bourbon glaze."),
        item("Rack of Lamb", "$64", "Rosemary, mint gremolata."),
      ],
    },
    {
      id: "f-sides", name: "Sides", description: "Shared portions.", notes: [],
      items: [
        item("Loaded Baked Potato", "$13", null), item("Creamed Spinach", "$13", null), item("Truffle Fries", "$14", null),
        item("Lobster Mac & Cheese", "$26", null), item("Grilled Asparagus", "$14", null), item("Sautéed Mushrooms", "$13", null),
      ],
    },
    {
      id: "f-desserts", name: "Desserts", description: null, notes: [],
      items: [
        item("Chocolate Layer Cake", "$16", "Six layers, dark chocolate ganache."),
        item("Crème Brûlée", "$13", "Vanilla bean, fresh berries."),
        item("New York Cheesecake", "$14", "Graham crust, berry compote."),
      ],
    },
  ],
};

/** The sample menu that best shows off a template. */
export const sampleFor = (group?: string) => (group === "Fine Dining" ? FINE_SAMPLE_MENU : SAMPLE_MENU);

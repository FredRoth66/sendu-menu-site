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

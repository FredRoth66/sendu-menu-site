-- Run once after migrations (Supabase SQL editor or `psql -f`). Loads seed/on-the-rox.json.
-- The JSON is inlined below by scripts/build-seed.sh — edit the JSON, not this file.
insert into public.app_config (key, value) values
  ('storage_public_base', 'https://eboslsnwkjdvfkxhbtke.supabase.co/storage/v1/object/public')
on conflict (key) do update set value = excluded.value;
select public.import_menu($json${
  "restaurant": {
    "slug": "on-the-rox",
    "name": "On The Rox",
    "tagline": "Great food. Cold drinks. Good times.",
    "timezone": "America/Indianapolis",
    "address": {
      "city": "Seymour",
      "state": "IN"
    }
  },
  "ingredients": [
    {
      "name": "Burger Patty",
      "unit": "each",
      "category": "protein"
    },
    {
      "name": "Grilled Chicken Breast (6 oz)",
      "unit": "each",
      "category": "protein"
    },
    {
      "name": "Breaded Chicken Fillet",
      "unit": "each",
      "category": "protein",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Diced Grilled Chicken",
      "unit": "oz",
      "category": "protein"
    },
    {
      "name": "Breaded Chicken (salad)",
      "unit": "oz",
      "category": "protein",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Pork Tenderloin",
      "unit": "each",
      "category": "protein",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Cod Fillet",
      "unit": "each",
      "category": "protein",
      "allergens": [
        "fish",
        "gluten"
      ]
    },
    {
      "name": "Chicken Cordon Bleu",
      "unit": "each",
      "category": "protein",
      "allergens": [
        "dairy",
        "gluten"
      ]
    },
    {
      "name": "Italian Sausage Link",
      "unit": "each",
      "category": "protein"
    },
    {
      "name": "Philly Steak",
      "unit": "oz",
      "category": "protein"
    },
    {
      "name": "Pulled Pork",
      "unit": "oz",
      "category": "protein"
    },
    {
      "name": "Ribeye Steak (8 oz)",
      "unit": "each",
      "category": "protein"
    },
    {
      "name": "Ground Beef",
      "unit": "oz",
      "category": "protein"
    },
    {
      "name": "Pepperoni",
      "unit": "oz",
      "category": "protein"
    },
    {
      "name": "Italian Sausage (crumbled)",
      "unit": "oz",
      "category": "protein"
    },
    {
      "name": "Ham",
      "unit": "oz",
      "category": "protein"
    },
    {
      "name": "Turkey",
      "unit": "oz",
      "category": "protein"
    },
    {
      "name": "Bacon",
      "unit": "slice",
      "category": "protein"
    },
    {
      "name": "Bacon Crumbles",
      "unit": "oz",
      "category": "protein"
    },
    {
      "name": "Chicken Wings",
      "unit": "each",
      "category": "protein"
    },
    {
      "name": "Jumbo Chicken Wings",
      "unit": "each",
      "category": "protein"
    },
    {
      "name": "Boneless Wings",
      "unit": "each",
      "category": "protein",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Chicken Tenders",
      "unit": "each",
      "category": "protein",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Eggs",
      "unit": "each",
      "category": "dairy",
      "allergens": [
        "egg"
      ]
    },
    {
      "name": "American Cheese",
      "unit": "slice",
      "category": "dairy",
      "allergens": [
        "dairy"
      ]
    },
    {
      "name": "Provolone Cheese",
      "unit": "slice",
      "category": "dairy",
      "allergens": [
        "dairy"
      ]
    },
    {
      "name": "Shredded Mozzarella",
      "unit": "oz",
      "category": "dairy",
      "allergens": [
        "dairy"
      ]
    },
    {
      "name": "Shredded Cheddar",
      "unit": "oz",
      "category": "dairy",
      "allergens": [
        "dairy"
      ]
    },
    {
      "name": "Shredded Cheese Blend",
      "unit": "oz",
      "category": "dairy",
      "allergens": [
        "dairy"
      ]
    },
    {
      "name": "Nacho Cheese Sauce",
      "unit": "fl_oz",
      "category": "dairy",
      "allergens": [
        "dairy"
      ]
    },
    {
      "name": "Pepper Jack Cheese Cubes",
      "unit": "oz",
      "category": "frozen",
      "allergens": [
        "dairy",
        "gluten"
      ]
    },
    {
      "name": "Mozzarella Sticks",
      "unit": "each",
      "category": "frozen",
      "allergens": [
        "dairy",
        "gluten"
      ]
    },
    {
      "name": "Sour Cream",
      "unit": "oz",
      "category": "dairy",
      "allergens": [
        "dairy"
      ]
    },
    {
      "name": "Butter",
      "unit": "portion",
      "category": "dairy",
      "allergens": [
        "dairy"
      ]
    },
    {
      "name": "Burger Bun",
      "unit": "each",
      "category": "bread",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Sandwich Bun",
      "unit": "each",
      "category": "bread",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Hoagie Roll",
      "unit": "each",
      "category": "bread",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Sliced Bread",
      "unit": "slice",
      "category": "bread",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Flour Tortilla (12\")",
      "unit": "each",
      "category": "bread",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Pizza Dough Ball (16\")",
      "unit": "each",
      "category": "bread",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Pizza Dough Ball (10\")",
      "unit": "each",
      "category": "bread",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Cauliflower Crust",
      "unit": "each",
      "category": "frozen",
      "allergens": [
        "dairy",
        "egg"
      ]
    },
    {
      "name": "Croutons",
      "unit": "oz",
      "category": "bread",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Tortilla Chips",
      "unit": "oz",
      "category": "dry"
    },
    {
      "name": "Lettuce Leaf",
      "unit": "each",
      "category": "produce"
    },
    {
      "name": "Tomato Slice",
      "unit": "each",
      "category": "produce"
    },
    {
      "name": "Pickle Chips",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Sliced Onion",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Diced Onion",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Green Peppers",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Red Peppers",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Mushrooms",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Black Olives",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Green Olives",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Banana Peppers",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Jalapenos",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Diced Tomatoes",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Pineapple",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Salad Greens (iceberg + mixed)",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Shredded Carrots",
      "unit": "oz",
      "category": "produce"
    },
    {
      "name": "Baking Potato",
      "unit": "each",
      "category": "produce"
    },
    {
      "name": "Broccoli",
      "unit": "oz",
      "category": "frozen"
    },
    {
      "name": "Mixed Vegetables",
      "unit": "oz",
      "category": "frozen"
    },
    {
      "name": "French Fries",
      "unit": "oz",
      "category": "frozen"
    },
    {
      "name": "Tater Kegs",
      "unit": "each",
      "category": "frozen"
    },
    {
      "name": "Fried Pickles",
      "unit": "oz",
      "category": "frozen",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Onion Rings",
      "unit": "oz",
      "category": "frozen",
      "allergens": [
        "gluten"
      ]
    },
    {
      "name": "Macaroni & Cheese",
      "unit": "oz",
      "category": "frozen",
      "allergens": [
        "dairy",
        "gluten"
      ]
    },
    {
      "name": "Marinara Sauce",
      "unit": "fl_oz",
      "category": "sauce"
    },
    {
      "name": "Alfredo Sauce",
      "unit": "fl_oz",
      "category": "sauce",
      "allergens": [
        "dairy"
      ]
    },
    {
      "name": "BBQ Sauce",
      "unit": "fl_oz",
      "category": "sauce"
    },
    {
      "name": "Ranch",
      "unit": "fl_oz",
      "category": "sauce",
      "allergens": [
        "dairy",
        "egg"
      ]
    },
    {
      "name": "Pesto",
      "unit": "fl_oz",
      "category": "sauce",
      "allergens": [
        "dairy",
        "tree nuts"
      ]
    },
    {
      "name": "Southwest Sauce",
      "unit": "fl_oz",
      "category": "sauce",
      "allergens": [
        "egg"
      ]
    },
    {
      "name": "Mayo",
      "unit": "fl_oz",
      "category": "sauce",
      "allergens": [
        "egg"
      ]
    },
    {
      "name": "Buffalo Sauce",
      "unit": "fl_oz",
      "category": "sauce",
      "allergens": [
        "dairy"
      ]
    },
    {
      "name": "Garlic Parmesan Sauce",
      "unit": "fl_oz",
      "category": "sauce",
      "allergens": [
        "dairy"
      ]
    },
    {
      "name": "Sweet Chili Sauce",
      "unit": "fl_oz",
      "category": "sauce"
    },
    {
      "name": "Sriracha Bourbon Sauce",
      "unit": "fl_oz",
      "category": "sauce"
    },
    {
      "name": "Sweet Teriyaki Sauce",
      "unit": "fl_oz",
      "category": "sauce",
      "allergens": [
        "soy",
        "gluten"
      ]
    },
    {
      "name": "Mango Habanero Sauce",
      "unit": "fl_oz",
      "category": "sauce"
    },
    {
      "name": "Stinging Garlic Sauce",
      "unit": "fl_oz",
      "category": "sauce"
    },
    {
      "name": "Blue Cheese Dressing",
      "unit": "fl_oz",
      "category": "sauce",
      "allergens": [
        "dairy",
        "egg"
      ]
    },
    {
      "name": "Honey French Dressing",
      "unit": "fl_oz",
      "category": "sauce"
    },
    {
      "name": "Honey Mustard Dressing",
      "unit": "fl_oz",
      "category": "sauce",
      "allergens": [
        "egg"
      ]
    },
    {
      "name": "Italian Dressing",
      "unit": "fl_oz",
      "category": "sauce"
    },
    {
      "name": "Raspberry Vinaigrette",
      "unit": "fl_oz",
      "category": "sauce"
    },
    {
      "name": "Balsamic Vinaigrette",
      "unit": "fl_oz",
      "category": "sauce"
    },
    {
      "name": "Caesar Dressing",
      "unit": "fl_oz",
      "category": "sauce",
      "allergens": [
        "dairy",
        "egg",
        "fish"
      ]
    }
  ],
  "categories": [
    {
      "slug": "appetizers",
      "name": "Appetizers",
      "items": [
        {
          "slug": "french-fries",
          "name": "French Fries",
          "price": 500,
          "recipe": [
            [
              "French Fries",
              10
            ]
          ]
        },
        {
          "slug": "loaded-french-fries",
          "name": "Loaded French Fries",
          "price": 800,
          "description": "Fries loaded with cheese, bacon and jalapeños.",
          "notes": "Toppings read from the menu photo — confirm with kitchen.",
          "recipe": [
            [
              "French Fries",
              10
            ],
            [
              "Nacho Cheese Sauce",
              3
            ],
            [
              "Bacon Crumbles",
              1
            ],
            [
              "Jalapenos",
              0.5,
              {
                "optional": true
              }
            ]
          ]
        },
        {
          "slug": "wings-10",
          "name": "Wings (10)",
          "price": 1000,
          "tags": [
            "wings"
          ],
          "description": "Ten wings, served plain or tossed in your favorite sauce.",
          "notes": "Menu lists these separately from the Jumbo Bone-In (5) — confirm these are regular bone-in.",
          "recipe": [
            [
              "Chicken Wings",
              10
            ]
          ],
          "modifiers": [
            "wing-sauce"
          ]
        },
        {
          "slug": "sample-platter",
          "name": "Sample Platter",
          "price": 1500,
          "description": "Mix & match any 3 appetizers.",
          "modifiers": [
            "sample-platter-picks"
          ]
        },
        {
          "slug": "tater-kegs",
          "name": "Tater Kegs",
          "price": 800,
          "recipe": [
            [
              "Tater Kegs",
              8
            ]
          ]
        },
        {
          "slug": "fried-pickles",
          "name": "Fried Pickles",
          "price": 800,
          "recipe": [
            [
              "Fried Pickles",
              6
            ],
            [
              "Ranch",
              2,
              {
                "optional": true
              }
            ]
          ]
        },
        {
          "slug": "mozzarella-sticks",
          "name": "Mozzarella",
          "price": 800,
          "description": "Breaded mozzarella sticks.",
          "recipe": [
            [
              "Mozzarella Sticks",
              6
            ],
            [
              "Marinara Sauce",
              2,
              {
                "optional": true
              }
            ]
          ]
        },
        {
          "slug": "onion-rings",
          "name": "Onion Rings",
          "price": 800,
          "recipe": [
            [
              "Onion Rings",
              8
            ]
          ]
        },
        {
          "slug": "pepper-jack-cheese-cubes",
          "name": "Pepper Jack Cheese Cubes",
          "price": 800,
          "recipe": [
            [
              "Pepper Jack Cheese Cubes",
              6
            ]
          ]
        }
      ]
    },
    {
      "slug": "salads",
      "name": "Salads",
      "items": [
        {
          "slug": "house-salad",
          "name": "House Salad",
          "price": 800,
          "description": "Iceberg lettuce, mixed greens, carrots, tomatoes, cheddar cheese, and croutons.",
          "recipe": [
            [
              "Salad Greens (iceberg + mixed)",
              5
            ],
            [
              "Shredded Carrots",
              0.5
            ],
            [
              "Diced Tomatoes",
              1
            ],
            [
              "Shredded Cheddar",
              1
            ],
            [
              "Croutons",
              0.5
            ]
          ],
          "modifiers": [
            "dressing"
          ]
        },
        {
          "slug": "chef-salad",
          "name": "Chef Salad",
          "price": 1400,
          "description": "Dinner-sized house salad with turkey, ham, and bacon.",
          "recipe": [
            [
              "Salad Greens (iceberg + mixed)",
              9
            ],
            [
              "Shredded Carrots",
              1
            ],
            [
              "Diced Tomatoes",
              2
            ],
            [
              "Shredded Cheddar",
              1.5
            ],
            [
              "Croutons",
              1
            ],
            [
              "Turkey",
              2
            ],
            [
              "Ham",
              2
            ],
            [
              "Bacon",
              2
            ]
          ],
          "modifiers": [
            "dressing"
          ]
        },
        {
          "slug": "chicken-salad",
          "name": "Grilled/Fried Chicken Salad",
          "price": 1400,
          "description": "Dinner-sized house salad with marinated grilled chicken — or choose fried chicken!",
          "recipe": [
            [
              "Salad Greens (iceberg + mixed)",
              9
            ],
            [
              "Shredded Carrots",
              1
            ],
            [
              "Diced Tomatoes",
              2
            ],
            [
              "Shredded Cheddar",
              1.5
            ],
            [
              "Croutons",
              1
            ]
          ],
          "modifiers": [
            "salad-chicken-style",
            "dressing"
          ]
        }
      ]
    },
    {
      "slug": "wings-tenders-nachos",
      "name": "Wings, Tenders & Nachos",
      "items": [
        {
          "slug": "boneless-wings-10",
          "name": "Boneless Wings (10)",
          "price": 1000,
          "tags": [
            "wings"
          ],
          "recipe": [
            [
              "Boneless Wings",
              10
            ]
          ],
          "modifiers": [
            "wing-sauce"
          ]
        },
        {
          "slug": "jumbo-bone-in-wings-5",
          "name": "Jumbo Bone-In Wings (5)",
          "price": 900,
          "tags": [
            "wings"
          ],
          "description": "Best wings in town! Served plain or drenched in your favorite sauce.",
          "recipe": [
            [
              "Jumbo Chicken Wings",
              5
            ]
          ],
          "modifiers": [
            "wing-sauce"
          ]
        },
        {
          "slug": "boneless-chicken-tenders-3",
          "name": "Boneless Chicken Tenders (3)",
          "price": 900,
          "description": "Served plain or drenched in your favorite sauce.",
          "recipe": [
            [
              "Chicken Tenders",
              3
            ]
          ],
          "modifiers": [
            "wing-sauce"
          ]
        },
        {
          "slug": "nachos",
          "name": "Nachos",
          "price": 1500,
          "description": "Your choice of beef, chicken or pulled pork.",
          "notes": "Toppings read from the menu photo — confirm with kitchen.",
          "recipe": [
            [
              "Tortilla Chips",
              8
            ],
            [
              "Nacho Cheese Sauce",
              4
            ],
            [
              "Diced Tomatoes",
              1.5
            ],
            [
              "Jalapenos",
              1
            ],
            [
              "Sour Cream",
              2
            ]
          ],
          "modifiers": [
            "nacho-protein"
          ]
        }
      ]
    },
    {
      "slug": "sandwiches",
      "name": "Sandwiches with Fries",
      "description": "$12 — all sandwiches come with fries.",
      "items": [
        {
          "slug": "rox-burger",
          "name": "Rox Burger",
          "price": 1200,
          "description": "Cheese, lettuce, tomato, pickles, and onions. Add bacon, fried egg, or onions & peppers for $2.",
          "recipe": [
            [
              "Burger Patty",
              1
            ],
            [
              "Burger Bun",
              1
            ],
            [
              "American Cheese",
              1
            ],
            [
              "Lettuce Leaf",
              1
            ],
            [
              "Tomato Slice",
              2
            ],
            [
              "Pickle Chips",
              0.5
            ],
            [
              "Sliced Onion",
              0.5
            ],
            [
              "French Fries",
              6
            ]
          ],
          "modifiers": [
            "burger-add-ons",
            "hold-toppings"
          ]
        },
        {
          "slug": "chicken-sandwich",
          "name": "Grilled or Breaded Chicken Sandwich",
          "price": 1200,
          "description": "Lettuce, tomato, pickles, and onions.",
          "recipe": [
            [
              "Sandwich Bun",
              1
            ],
            [
              "Lettuce Leaf",
              1
            ],
            [
              "Tomato Slice",
              2
            ],
            [
              "Pickle Chips",
              0.5
            ],
            [
              "Sliced Onion",
              0.5
            ],
            [
              "French Fries",
              6
            ]
          ],
          "modifiers": [
            "chicken-style",
            "hold-toppings"
          ]
        },
        {
          "slug": "pork-tenderloin-sandwich",
          "name": "Pork Tenderloin Sandwich",
          "price": 1200,
          "description": "Fried or grilled.",
          "recipe": [
            [
              "Pork Tenderloin",
              1
            ],
            [
              "Sandwich Bun",
              1
            ],
            [
              "French Fries",
              6
            ]
          ],
          "modifiers": [
            "tenderloin-style"
          ]
        },
        {
          "slug": "club-sandwich",
          "name": "Club Sandwich",
          "price": 1200,
          "notes": "Build not on menu — standard club assumed; confirm with kitchen.",
          "recipe": [
            [
              "Sliced Bread",
              3
            ],
            [
              "Turkey",
              2
            ],
            [
              "Ham",
              2
            ],
            [
              "Bacon",
              2
            ],
            [
              "American Cheese",
              1
            ],
            [
              "Lettuce Leaf",
              1
            ],
            [
              "Tomato Slice",
              2
            ],
            [
              "Mayo",
              0.5
            ],
            [
              "French Fries",
              6
            ]
          ]
        },
        {
          "slug": "bbq-pulled-pork-sandwich",
          "name": "BBQ Pulled Pork Sandwich",
          "price": 1200,
          "recipe": [
            [
              "Pulled Pork",
              5
            ],
            [
              "BBQ Sauce",
              1
            ],
            [
              "Sandwich Bun",
              1
            ],
            [
              "French Fries",
              6
            ]
          ]
        },
        {
          "slug": "cod-tail-sandwich",
          "name": "Cod Tail Sandwich",
          "price": 1200,
          "recipe": [
            [
              "Cod Fillet",
              1
            ],
            [
              "Sandwich Bun",
              1
            ],
            [
              "French Fries",
              6
            ]
          ]
        },
        {
          "slug": "chicken-cordon-bleu",
          "name": "Chicken Cordon Bleu",
          "price": 1200,
          "recipe": [
            [
              "Chicken Cordon Bleu",
              1
            ],
            [
              "Sandwich Bun",
              1
            ],
            [
              "French Fries",
              6
            ]
          ]
        },
        {
          "slug": "italian-sausage",
          "name": "The Italian Sausage",
          "price": 1200,
          "notes": "Build not on menu — assumed sausage link on hoagie with peppers, onions & marinara; confirm.",
          "recipe": [
            [
              "Italian Sausage Link",
              1
            ],
            [
              "Hoagie Roll",
              1
            ],
            [
              "Green Peppers",
              1
            ],
            [
              "Sliced Onion",
              1
            ],
            [
              "Marinara Sauce",
              1.5
            ],
            [
              "French Fries",
              6
            ]
          ]
        },
        {
          "slug": "philly-cheesesteak",
          "name": "Philly Cheesesteak 6oz",
          "price": 1200,
          "notes": "Peppers/onions/provolone assumed — confirm.",
          "recipe": [
            [
              "Philly Steak",
              6
            ],
            [
              "Hoagie Roll",
              1
            ],
            [
              "Provolone Cheese",
              2
            ],
            [
              "Green Peppers",
              1
            ],
            [
              "Sliced Onion",
              1
            ],
            [
              "French Fries",
              6
            ]
          ]
        },
        {
          "slug": "quesadilla",
          "name": "Quesadilla",
          "price": 1200,
          "description": "Your choice of chicken or steak, shredded cheese and southwest sauce.",
          "recipe": [
            [
              "Flour Tortilla (12\")",
              1
            ],
            [
              "Shredded Cheese Blend",
              3
            ],
            [
              "Southwest Sauce",
              1
            ],
            [
              "French Fries",
              6
            ]
          ],
          "modifiers": [
            "quesadilla-protein"
          ]
        }
      ]
    },
    {
      "slug": "pizza",
      "name": "Pizza",
      "items": [
        {
          "slug": "build-your-own-pizza",
          "name": "Build Your Own Pizza",
          "type": "build_your_own",
          "description": "Pick your size, cheese and sauce, then add toppings. Meats $2 each, veggies $1 each.",
          "variants": [
            {
              "name": "16\"",
              "price": 1500,
              "multiplier": 1,
              "default": true
            },
            {
              "name": "10\"",
              "price": 1000,
              "multiplier": 0.45
            }
          ],
          "modifiers": [
            "pizza-crust",
            "pizza-cheese",
            "pizza-sauce",
            "pizza-meats",
            "pizza-veggies"
          ]
        },
        {
          "slug": "meatlovers-pizza",
          "name": "Meatlovers Pizza",
          "tags": [
            "specialty"
          ],
          "description": "Pepperoni, Italian sausage, ham and bacon.",
          "variants": [
            {
              "name": "16\"",
              "price": 2200,
              "multiplier": 1,
              "default": true
            }
          ],
          "recipe": [
            [
              "Marinara Sauce",
              6
            ],
            [
              "Shredded Mozzarella",
              8
            ],
            [
              "Pepperoni",
              3
            ],
            [
              "Italian Sausage (crumbled)",
              4
            ],
            [
              "Ham",
              3
            ],
            [
              "Bacon Crumbles",
              2
            ]
          ],
          "modifiers": [
            "pizza-crust",
            "pizza-meats",
            "pizza-veggies"
          ]
        },
        {
          "slug": "supreme-pizza",
          "name": "Supreme",
          "tags": [
            "specialty"
          ],
          "description": "Pepperoni, Italian sausage, red & green peppers, onion, mushroom and black olives.",
          "variants": [
            {
              "name": "16\"",
              "price": 2200,
              "multiplier": 1,
              "default": true
            }
          ],
          "recipe": [
            [
              "Marinara Sauce",
              6
            ],
            [
              "Shredded Mozzarella",
              8
            ],
            [
              "Pepperoni",
              3
            ],
            [
              "Italian Sausage (crumbled)",
              3
            ],
            [
              "Green Peppers",
              1.5
            ],
            [
              "Red Peppers",
              1.5
            ],
            [
              "Diced Onion",
              2
            ],
            [
              "Mushrooms",
              2
            ],
            [
              "Black Olives",
              1.5
            ]
          ],
          "modifiers": [
            "pizza-crust",
            "pizza-meats",
            "pizza-veggies"
          ]
        },
        {
          "slug": "chicken-alfredo-pizza",
          "name": "Chicken Alfredo",
          "tags": [
            "specialty"
          ],
          "description": "Grilled chicken, bacon, onions, mushrooms, diced tomatoes and Alfredo sauce.",
          "variants": [
            {
              "name": "16\"",
              "price": 2200,
              "multiplier": 1,
              "default": true
            }
          ],
          "recipe": [
            [
              "Alfredo Sauce",
              6
            ],
            [
              "Shredded Mozzarella",
              8
            ],
            [
              "Diced Grilled Chicken",
              4
            ],
            [
              "Bacon Crumbles",
              2
            ],
            [
              "Diced Onion",
              2
            ],
            [
              "Mushrooms",
              2
            ],
            [
              "Diced Tomatoes",
              2
            ]
          ],
          "modifiers": [
            "pizza-crust",
            "pizza-meats",
            "pizza-veggies"
          ]
        },
        {
          "slug": "bbq-chicken-pizza",
          "name": "BBQ Chicken",
          "tags": [
            "specialty"
          ],
          "description": "Grilled chicken, bacon, pineapple, jalapeños and BBQ sauce.",
          "variants": [
            {
              "name": "16\"",
              "price": 2200,
              "multiplier": 1,
              "default": true
            }
          ],
          "recipe": [
            [
              "BBQ Sauce",
              5
            ],
            [
              "Shredded Mozzarella",
              8
            ],
            [
              "Diced Grilled Chicken",
              4
            ],
            [
              "Bacon Crumbles",
              2
            ],
            [
              "Pineapple",
              2
            ],
            [
              "Jalapenos",
              1
            ]
          ],
          "modifiers": [
            "pizza-crust",
            "pizza-meats",
            "pizza-veggies"
          ]
        },
        {
          "slug": "chicken-bacon-ranch-pizza",
          "name": "Chicken Bacon Ranch",
          "tags": [
            "specialty"
          ],
          "description": "Grilled chicken, bacon crumbles and diced tomatoes on a ranch base.",
          "variants": [
            {
              "name": "16\"",
              "price": 2200,
              "multiplier": 1,
              "default": true
            }
          ],
          "recipe": [
            [
              "Ranch",
              5
            ],
            [
              "Shredded Mozzarella",
              8
            ],
            [
              "Diced Grilled Chicken",
              4
            ],
            [
              "Bacon Crumbles",
              2
            ],
            [
              "Diced Tomatoes",
              2
            ]
          ],
          "modifiers": [
            "pizza-crust",
            "pizza-meats",
            "pizza-veggies"
          ]
        }
      ]
    },
    {
      "slug": "dinners",
      "name": "Dinners",
      "description": "Served with salad and choice of 1 side.",
      "items": [
        {
          "slug": "ribeye-dinner",
          "name": "Ribeye Dinner",
          "price": 1900,
          "description": "Hot off the grill and made to order — 8 oz ribeye steak.",
          "recipe": [
            [
              "Ribeye Steak (8 oz)",
              1
            ]
          ],
          "modifiers": [
            "steak-temp",
            "dinner-salad",
            "dressing",
            "dinner-side"
          ]
        },
        {
          "slug": "grilled-chicken-dinner",
          "name": "Grilled Chicken Dinner",
          "price": 1500,
          "description": "Delicious and juicy marinated 6 oz chicken breast.",
          "recipe": [
            [
              "Grilled Chicken Breast (6 oz)",
              1
            ]
          ],
          "modifiers": [
            "dinner-salad",
            "dressing",
            "dinner-side"
          ]
        }
      ]
    },
    {
      "slug": "weekly-specials",
      "name": "Weekly Dinner Specials",
      "items": [
        {
          "slug": "monday-jumbo-wings",
          "name": "$1.25 Jumbo Wings",
          "type": "special",
          "price": 125,
          "price_unit": "each",
          "days": [
            1
          ],
          "description": "Monday only. Order as many as you like.",
          "tags": [
            "wings",
            "monday"
          ],
          "recipe": [
            [
              "Jumbo Chicken Wings",
              1
            ]
          ],
          "modifiers": [
            "wing-sauce-per-wing"
          ]
        },
        {
          "slug": "tuesday-homestyle",
          "name": "Homestyle Cooking",
          "type": "special",
          "days": [
            2
          ],
          "orderable": false,
          "description": "Tuesday — ask what's cooking.",
          "tags": [
            "tuesday"
          ]
        },
        {
          "slug": "wednesday-chefs-choice",
          "name": "Chef's Choice Sandwich or Wrap",
          "type": "special",
          "days": [
            3
          ],
          "orderable": false,
          "description": "Wednesday — changes weekly.",
          "tags": [
            "wednesday"
          ]
        },
        {
          "slug": "thursday-italian-night",
          "name": "Italian Night!",
          "type": "special",
          "days": [
            4
          ],
          "orderable": false,
          "description": "Thursday.",
          "tags": [
            "thursday"
          ]
        },
        {
          "slug": "friday-ribeye-dinner",
          "name": "Ribeye Dinner with Salad & Baked Potato",
          "type": "special",
          "price": 1700,
          "days": [
            5
          ],
          "description": "Friday only.",
          "tags": [
            "friday"
          ],
          "recipe": [
            [
              "Ribeye Steak (8 oz)",
              1
            ],
            [
              "Baking Potato",
              1
            ],
            [
              "Butter",
              1
            ],
            [
              "Sour Cream",
              1,
              {
                "optional": true
              }
            ],
            [
              "Salad Greens (iceberg + mixed)",
              3
            ],
            [
              "Shredded Carrots",
              0.3
            ],
            [
              "Diced Tomatoes",
              0.5
            ],
            [
              "Shredded Cheddar",
              0.5
            ],
            [
              "Croutons",
              0.3
            ]
          ],
          "modifiers": [
            "steak-temp",
            "dressing"
          ]
        }
      ]
    }
  ],
  "modifier_groups": [
    {
      "slug": "wing-sauce",
      "name": "Sauce",
      "description": "Plain or drenched in your favorite sauce.",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Plain",
          "default": true
        },
        {
          "name": "Buffalo",
          "ingredients": [
            [
              "Buffalo Sauce",
              2
            ]
          ]
        },
        {
          "name": "Garlic Parmesan",
          "ingredients": [
            [
              "Garlic Parmesan Sauce",
              2
            ]
          ]
        },
        {
          "name": "BBQ",
          "ingredients": [
            [
              "BBQ Sauce",
              2
            ]
          ]
        },
        {
          "name": "Sweet Chili",
          "ingredients": [
            [
              "Sweet Chili Sauce",
              2
            ]
          ]
        },
        {
          "name": "Sriracha Bourbon",
          "ingredients": [
            [
              "Sriracha Bourbon Sauce",
              2
            ]
          ]
        },
        {
          "name": "Sweet Teriyaki",
          "ingredients": [
            [
              "Sweet Teriyaki Sauce",
              2
            ]
          ]
        },
        {
          "name": "Mango Habanero",
          "ingredients": [
            [
              "Mango Habanero Sauce",
              2
            ]
          ]
        },
        {
          "name": "Stinging Garlic",
          "ingredients": [
            [
              "Stinging Garlic Sauce",
              2
            ]
          ]
        }
      ]
    },
    {
      "slug": "wing-sauce-per-wing",
      "name": "Sauce",
      "description": "Plain or drenched in your favorite sauce.",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Plain",
          "default": true
        },
        {
          "name": "Buffalo",
          "ingredients": [
            [
              "Buffalo Sauce",
              0.4
            ]
          ]
        },
        {
          "name": "Garlic Parmesan",
          "ingredients": [
            [
              "Garlic Parmesan Sauce",
              0.4
            ]
          ]
        },
        {
          "name": "BBQ",
          "ingredients": [
            [
              "BBQ Sauce",
              0.4
            ]
          ]
        },
        {
          "name": "Sweet Chili",
          "ingredients": [
            [
              "Sweet Chili Sauce",
              0.4
            ]
          ]
        },
        {
          "name": "Sriracha Bourbon",
          "ingredients": [
            [
              "Sriracha Bourbon Sauce",
              0.4
            ]
          ]
        },
        {
          "name": "Sweet Teriyaki",
          "ingredients": [
            [
              "Sweet Teriyaki Sauce",
              0.4
            ]
          ]
        },
        {
          "name": "Mango Habanero",
          "ingredients": [
            [
              "Mango Habanero Sauce",
              0.4
            ]
          ]
        },
        {
          "name": "Stinging Garlic",
          "ingredients": [
            [
              "Stinging Garlic Sauce",
              0.4
            ]
          ]
        }
      ]
    },
    {
      "slug": "sample-platter-picks",
      "name": "Pick 3 Appetizers",
      "min": 3,
      "max": 3,
      "options": [
        {
          "name": "French Fries",
          "linked_item": "french-fries",
          "linked_portion": 0.5
        },
        {
          "name": "Loaded French Fries",
          "linked_item": "loaded-french-fries",
          "linked_portion": 0.5
        },
        {
          "name": "Wings",
          "linked_item": "wings-10",
          "linked_portion": 0.5
        },
        {
          "name": "Tater Kegs",
          "linked_item": "tater-kegs",
          "linked_portion": 0.5
        },
        {
          "name": "Fried Pickles",
          "linked_item": "fried-pickles",
          "linked_portion": 0.5
        },
        {
          "name": "Mozzarella",
          "linked_item": "mozzarella-sticks",
          "linked_portion": 0.5
        },
        {
          "name": "Onion Rings",
          "linked_item": "onion-rings",
          "linked_portion": 0.5
        },
        {
          "name": "Pepper Jack Cheese Cubes",
          "linked_item": "pepper-jack-cheese-cubes",
          "linked_portion": 0.5
        }
      ]
    },
    {
      "slug": "dressing",
      "name": "Dressing",
      "min": 0,
      "max": 2,
      "options": [
        {
          "name": "Ranch",
          "ingredients": [
            [
              "Ranch",
              2
            ]
          ]
        },
        {
          "name": "Blue Cheese",
          "ingredients": [
            [
              "Blue Cheese Dressing",
              2
            ]
          ]
        },
        {
          "name": "Honey French",
          "ingredients": [
            [
              "Honey French Dressing",
              2
            ]
          ]
        },
        {
          "name": "Honey Mustard",
          "ingredients": [
            [
              "Honey Mustard Dressing",
              2
            ]
          ]
        },
        {
          "name": "Italian",
          "ingredients": [
            [
              "Italian Dressing",
              2
            ]
          ]
        },
        {
          "name": "Raspberry Vinaigrette",
          "ingredients": [
            [
              "Raspberry Vinaigrette",
              2
            ]
          ]
        },
        {
          "name": "Balsamic Vinaigrette",
          "ingredients": [
            [
              "Balsamic Vinaigrette",
              2
            ]
          ]
        },
        {
          "name": "Caesar",
          "ingredients": [
            [
              "Caesar Dressing",
              2
            ]
          ]
        }
      ]
    },
    {
      "slug": "salad-chicken-style",
      "name": "Chicken",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Grilled",
          "default": true,
          "ingredients": [
            [
              "Diced Grilled Chicken",
              5
            ]
          ]
        },
        {
          "name": "Fried",
          "ingredients": [
            [
              "Breaded Chicken (salad)",
              5
            ]
          ]
        }
      ]
    },
    {
      "slug": "nacho-protein",
      "name": "Protein",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Beef",
          "ingredients": [
            [
              "Ground Beef",
              4
            ]
          ]
        },
        {
          "name": "Chicken",
          "ingredients": [
            [
              "Diced Grilled Chicken",
              4
            ]
          ]
        },
        {
          "name": "Pulled Pork",
          "ingredients": [
            [
              "Pulled Pork",
              4
            ]
          ]
        }
      ]
    },
    {
      "slug": "burger-add-ons",
      "name": "Add-Ons",
      "min": 0,
      "max": 3,
      "options": [
        {
          "name": "Bacon",
          "price": 200,
          "ingredients": [
            [
              "Bacon",
              2
            ]
          ]
        },
        {
          "name": "Fried Egg",
          "price": 200,
          "ingredients": [
            [
              "Eggs",
              1
            ]
          ]
        },
        {
          "name": "Onions & Peppers",
          "price": 200,
          "ingredients": [
            [
              "Sliced Onion",
              1
            ],
            [
              "Green Peppers",
              1
            ]
          ]
        }
      ]
    },
    {
      "slug": "hold-toppings",
      "name": "Hold",
      "description": "Leave something off.",
      "min": 0,
      "options": [
        {
          "name": "No Lettuce",
          "ingredients": [
            [
              "Lettuce Leaf",
              -1
            ]
          ]
        },
        {
          "name": "No Tomato",
          "ingredients": [
            [
              "Tomato Slice",
              -2
            ]
          ]
        },
        {
          "name": "No Pickles",
          "ingredients": [
            [
              "Pickle Chips",
              -0.5
            ]
          ]
        },
        {
          "name": "No Onions",
          "ingredients": [
            [
              "Sliced Onion",
              -0.5
            ]
          ]
        }
      ]
    },
    {
      "slug": "chicken-style",
      "name": "Grilled or Breaded",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Grilled",
          "default": true,
          "ingredients": [
            [
              "Grilled Chicken Breast (6 oz)",
              1
            ]
          ]
        },
        {
          "name": "Breaded",
          "ingredients": [
            [
              "Breaded Chicken Fillet",
              1
            ]
          ]
        }
      ]
    },
    {
      "slug": "tenderloin-style",
      "name": "Fried or Grilled",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Fried",
          "default": true
        },
        {
          "name": "Grilled"
        }
      ]
    },
    {
      "slug": "quesadilla-protein",
      "name": "Protein",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Chicken",
          "ingredients": [
            [
              "Diced Grilled Chicken",
              4
            ]
          ]
        },
        {
          "name": "Steak",
          "ingredients": [
            [
              "Philly Steak",
              4
            ]
          ]
        }
      ]
    },
    {
      "slug": "pizza-crust",
      "name": "Crust",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Regular",
          "default": true,
          "ingredients": [
            [
              "Pizza Dough Ball (16\")",
              1,
              {
                "variant": "16\""
              }
            ],
            [
              "Pizza Dough Ball (10\")",
              1,
              {
                "variant": "10\""
              }
            ]
          ]
        },
        {
          "name": "Cauliflower Crust",
          "price": 200,
          "ingredients": [
            [
              "Cauliflower Crust",
              1,
              {
                "variant": "16\""
              }
            ],
            [
              "Cauliflower Crust",
              1,
              {
                "variant": "10\""
              }
            ]
          ]
        }
      ]
    },
    {
      "slug": "pizza-cheese",
      "name": "Pick Your Cheese",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Mozzarella",
          "default": true,
          "ingredients": [
            [
              "Shredded Mozzarella",
              8
            ]
          ]
        },
        {
          "name": "Cheddar",
          "ingredients": [
            [
              "Shredded Cheddar",
              8
            ]
          ]
        },
        {
          "name": "Nacho",
          "ingredients": [
            [
              "Nacho Cheese Sauce",
              6
            ]
          ]
        }
      ]
    },
    {
      "slug": "pizza-sauce",
      "name": "Pick Your Sauce",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Marinara",
          "default": true,
          "ingredients": [
            [
              "Marinara Sauce",
              6
            ]
          ]
        },
        {
          "name": "Alfredo",
          "ingredients": [
            [
              "Alfredo Sauce",
              6
            ]
          ]
        },
        {
          "name": "BBQ",
          "ingredients": [
            [
              "BBQ Sauce",
              5
            ]
          ]
        },
        {
          "name": "Ranch",
          "ingredients": [
            [
              "Ranch",
              5
            ]
          ]
        },
        {
          "name": "Pesto",
          "ingredients": [
            [
              "Pesto",
              4
            ]
          ]
        }
      ]
    },
    {
      "slug": "pizza-meats",
      "name": "Meats",
      "description": "$2 each",
      "min": 0,
      "options": [
        {
          "name": "Pepperoni",
          "price": 200,
          "ingredients": [
            [
              "Pepperoni",
              3
            ]
          ]
        },
        {
          "name": "Italian Sausage",
          "price": 200,
          "ingredients": [
            [
              "Italian Sausage (crumbled)",
              4
            ]
          ]
        },
        {
          "name": "Ground Beef",
          "price": 200,
          "ingredients": [
            [
              "Ground Beef",
              4
            ]
          ]
        },
        {
          "name": "Ham",
          "price": 200,
          "ingredients": [
            [
              "Ham",
              3
            ]
          ]
        },
        {
          "name": "Bacon",
          "price": 200,
          "ingredients": [
            [
              "Bacon Crumbles",
              2
            ]
          ]
        },
        {
          "name": "Grilled Chicken",
          "price": 200,
          "ingredients": [
            [
              "Diced Grilled Chicken",
              4
            ]
          ]
        }
      ]
    },
    {
      "slug": "pizza-veggies",
      "name": "Veggies",
      "description": "$1 each",
      "min": 0,
      "options": [
        {
          "name": "Onions",
          "price": 100,
          "ingredients": [
            [
              "Diced Onion",
              2
            ]
          ]
        },
        {
          "name": "Peppers",
          "price": 100,
          "ingredients": [
            [
              "Green Peppers",
              2
            ]
          ]
        },
        {
          "name": "Mushrooms",
          "price": 100,
          "ingredients": [
            [
              "Mushrooms",
              2
            ]
          ]
        },
        {
          "name": "Black Olives",
          "price": 100,
          "ingredients": [
            [
              "Black Olives",
              1.5
            ]
          ]
        },
        {
          "name": "Green Olives",
          "price": 100,
          "ingredients": [
            [
              "Green Olives",
              1.5
            ]
          ]
        },
        {
          "name": "Banana Peppers",
          "price": 100,
          "ingredients": [
            [
              "Banana Peppers",
              1.5
            ]
          ]
        },
        {
          "name": "Jalapenos",
          "price": 100,
          "ingredients": [
            [
              "Jalapenos",
              1
            ]
          ]
        },
        {
          "name": "Diced Tomatoes",
          "price": 100,
          "ingredients": [
            [
              "Diced Tomatoes",
              2
            ]
          ]
        },
        {
          "name": "Pineapple",
          "price": 100,
          "ingredients": [
            [
              "Pineapple",
              2
            ]
          ]
        }
      ]
    },
    {
      "slug": "steak-temp",
      "name": "Temperature",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Rare"
        },
        {
          "name": "Medium Rare"
        },
        {
          "name": "Medium",
          "default": true
        },
        {
          "name": "Medium Well"
        },
        {
          "name": "Well Done"
        }
      ]
    },
    {
      "slug": "dinner-salad",
      "name": "Salad",
      "description": "Substituting the side salad is an additional $2.",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Side Salad",
          "default": true,
          "ingredients": [
            [
              "Salad Greens (iceberg + mixed)",
              3
            ],
            [
              "Shredded Carrots",
              0.3
            ],
            [
              "Diced Tomatoes",
              0.5
            ],
            [
              "Shredded Cheddar",
              0.5
            ],
            [
              "Croutons",
              0.3
            ]
          ]
        },
        {
          "name": "Sub: Baked Potato",
          "price": 200,
          "ingredients": [
            [
              "Baking Potato",
              1
            ],
            [
              "Butter",
              1
            ]
          ]
        },
        {
          "name": "Sub: French Fries",
          "price": 200,
          "ingredients": [
            [
              "French Fries",
              6
            ]
          ]
        },
        {
          "name": "Sub: Steamed Broccoli",
          "price": 200,
          "ingredients": [
            [
              "Broccoli",
              4
            ]
          ]
        },
        {
          "name": "Sub: Steamed Vegetables",
          "price": 200,
          "ingredients": [
            [
              "Mixed Vegetables",
              4
            ]
          ]
        }
      ]
    },
    {
      "slug": "dinner-side",
      "name": "Side",
      "min": 1,
      "max": 1,
      "options": [
        {
          "name": "Baked Potato",
          "default": true,
          "ingredients": [
            [
              "Baking Potato",
              1
            ],
            [
              "Butter",
              1
            ],
            [
              "Sour Cream",
              1
            ]
          ]
        },
        {
          "name": "French Fries",
          "ingredients": [
            [
              "French Fries",
              6
            ]
          ]
        },
        {
          "name": "Steamed Broccoli",
          "ingredients": [
            [
              "Broccoli",
              4
            ]
          ]
        },
        {
          "name": "Steamed Vegetables",
          "ingredients": [
            [
              "Mixed Vegetables",
              4
            ]
          ]
        },
        {
          "name": "Macaroni & Cheese",
          "price": 200,
          "ingredients": [
            [
              "Macaroni & Cheese",
              6
            ]
          ]
        }
      ]
    }
  ]
}$json$::jsonb, true);
update public.restaurants set is_published = true where slug = 'on-the-rox';  -- menu visible; ordering stays off

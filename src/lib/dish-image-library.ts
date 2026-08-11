export type DishImageOption = {
  label: string;
  subtitle: string;
  description: string;
  url: string;
  tags: string[];
};

const ignoredTokens = new Set([
  "and",
  "with",
  "the",
  "for",
  "dish",
  "plate",
  "bowl",
  "fresh",
  "crispy",
  "grilled",
  "fried",
  "smoked",
  "roasted",
  "house",
  "signature",
]);

export const dishImageLibrary: DishImageOption[] = [
  {
    label: "Fried shrimp",
    subtitle: "Golden seafood appetizer",
    description: "Crisp shrimp served with bright garnish and sauce.",
    url: "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=900&q=80",
    tags: ["shrimp", "seafood", "prawn", "fried", "appetizer", "starter"],
  },
  {
    label: "Garlic shrimp skillet",
    subtitle: "Seared shrimp with herbs",
    description: "A warm seafood plate suited for shrimp, prawns, and shellfish dishes.",
    url: "https://images.unsplash.com/photo-1625944525533-473f1a3d54e7?auto=format&fit=crop&w=900&q=80",
    tags: ["shrimp", "seafood", "garlic", "skillet", "prawn", "shellfish"],
  },
  {
    label: "Citrus fish",
    subtitle: "Bright seafood entree",
    description: "Fish with citrus, herbs, and clean coastal plating.",
    url: "https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=900&q=80",
    tags: ["fish", "seafood", "snapper", "citrus", "coastal", "entree"],
  },
  {
    label: "Seafood pasta",
    subtitle: "Shellfish and noodles",
    description: "Pasta with seafood and a restaurant-style sauce finish.",
    url: "https://images.unsplash.com/photo-1551183053-bf91a1d81141?auto=format&fit=crop&w=900&q=80",
    tags: ["pasta", "seafood", "shrimp", "shellfish", "italian", "noodles"],
  },
  {
    label: "Sushi plate",
    subtitle: "Fresh sushi assortment",
    description: "Clean sushi plating for rolls, sashimi, and seafood tasting plates.",
    url: "https://images.unsplash.com/photo-1553621042-f6e147245754?auto=format&fit=crop&w=900&q=80",
    tags: ["sushi", "roll", "sashimi", "seafood", "japanese", "fish"],
  },
  {
    label: "Tuna sushi",
    subtitle: "Colorful Japanese rolls",
    description: "A bright sushi image for rolls, tuna, and raw seafood dishes.",
    url: "https://images.unsplash.com/photo-1579584425555-c3ce17fd4351?auto=format&fit=crop&w=900&q=80",
    tags: ["sushi", "tuna", "roll", "japanese", "seafood", "fish"],
  },
  {
    label: "Oak-smoked brisket",
    subtitle: "Barbecue platter",
    description: "Smoked beef with rich texture for barbecue, brisket, and smoked plates.",
    url: "https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?auto=format&fit=crop&w=900&q=80",
    tags: ["brisket", "barbecue", "bbq", "beef", "smoked", "meat"],
  },
  {
    label: "Charred steak",
    subtitle: "Grilled beef entree",
    description: "A steakhouse image for grilled cuts, asado, and premium meat dishes.",
    url: "https://images.unsplash.com/photo-1558030006-450675393462?auto=format&fit=crop&w=900&q=80",
    tags: ["steak", "beef", "grilled", "asado", "meat", "entree"],
  },
  {
    label: "Ribs and barbecue",
    subtitle: "Sauced barbecue platter",
    description: "A rich image for ribs, smoked meats, and barbecue mains.",
    url: "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=80",
    tags: ["ribs", "barbecue", "bbq", "pork", "smoked", "meat"],
  },
  {
    label: "Burger",
    subtitle: "Stacked burger",
    description: "A classic burger image for sandwiches, sliders, and casual mains.",
    url: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=80",
    tags: ["burger", "cheeseburger", "sandwich", "slider", "beef", "casual"],
  },
  {
    label: "Chicken dinner",
    subtitle: "Roasted poultry",
    description: "A warm chicken dish image for grilled, roasted, or sauced poultry.",
    url: "https://images.unsplash.com/photo-1598103442097-8b74394b95c6?auto=format&fit=crop&w=900&q=80",
    tags: ["chicken", "poultry", "roasted", "grilled", "dinner", "entree"],
  },
  {
    label: "Crispy wings",
    subtitle: "Sauced wings",
    description: "A casual image for wings, fried chicken, and shareable starters.",
    url: "https://images.unsplash.com/photo-1527477396000-e27163b481c2?auto=format&fit=crop&w=900&q=80",
    tags: ["wings", "chicken", "fried", "appetizer", "starter", "bar"],
  },
  {
    label: "Street tacos",
    subtitle: "Tacos with garnish",
    description: "A vibrant image for tacos, tortillas, and Mexican plates.",
    url: "https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=900&q=80",
    tags: ["taco", "tacos", "mexican", "tortilla", "street", "shrimp", "fish"],
  },
  {
    label: "Nachos",
    subtitle: "Loaded shareable plate",
    description: "A casual appetizer image for nachos, chips, and shareable plates.",
    url: "https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?auto=format&fit=crop&w=900&q=80",
    tags: ["nachos", "chips", "mexican", "appetizer", "starter", "shareable"],
  },
  {
    label: "Pizza",
    subtitle: "Wood-fired pizza",
    description: "A classic pizza image for wood-fired, cheese, and Italian pies.",
    url: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=900&q=80",
    tags: ["pizza", "italian", "cheese", "tomato", "wood", "flatbread"],
  },
  {
    label: "Pasta",
    subtitle: "Tomato pasta",
    description: "A bright pasta image for Italian noodles and sauced dishes.",
    url: "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=900&q=80",
    tags: ["pasta", "italian", "noodles", "tomato", "spaghetti", "linguine"],
  },
  {
    label: "Salad",
    subtitle: "Fresh greens",
    description: "A clean image for salads, greens, and vegetable-forward dishes.",
    url: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80",
    tags: ["salad", "greens", "vegetable", "vegan", "healthy", "starter"],
  },
  {
    label: "Vegetable bowl",
    subtitle: "Colorful vegetarian bowl",
    description: "A vibrant bowl for vegetarian dishes, grains, and fresh vegetables.",
    url: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80",
    tags: ["bowl", "vegetarian", "vegan", "vegetable", "grain", "healthy"],
  },
  {
    label: "Soup",
    subtitle: "Warm soup bowl",
    description: "A cozy image for soups, stews, and broth-based dishes.",
    url: "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&q=80",
    tags: ["soup", "stew", "broth", "bowl", "warm", "starter"],
  },
  {
    label: "Ramen",
    subtitle: "Noodle soup",
    description: "A rich noodle soup image for ramen, broth, and Asian bowls.",
    url: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=900&q=80",
    tags: ["ramen", "noodles", "soup", "broth", "asian", "bowl"],
  },
  {
    label: "Rice bowl",
    subtitle: "Sauced grain bowl",
    description: "A versatile image for rice bowls, proteins, and composed dishes.",
    url: "https://images.unsplash.com/photo-1543339308-43e59d6b73a6?auto=format&fit=crop&w=900&q=80",
    tags: ["rice", "bowl", "asian", "grain", "chicken", "vegetable"],
  },
  {
    label: "Brunch toast",
    subtitle: "Cafe breakfast toast",
    description: "A cafe image for toast, breakfast, brunch, and eggs.",
    url: "https://images.unsplash.com/photo-1482049016688-2d3e1b311543?auto=format&fit=crop&w=900&q=80",
    tags: ["toast", "breakfast", "brunch", "egg", "cafe", "avocado"],
  },
  {
    label: "Pancakes",
    subtitle: "Breakfast stack",
    description: "A sweet breakfast image for pancakes, waffles, and brunch specials.",
    url: "https://images.unsplash.com/photo-1528207776546-365bb710ee93?auto=format&fit=crop&w=900&q=80",
    tags: ["pancake", "pancakes", "waffle", "breakfast", "brunch", "sweet"],
  },
  {
    label: "Cocktails",
    subtitle: "Craft cocktails",
    description: "A polished bar image for cocktails, margaritas, and mixed drinks.",
    url: "https://images.unsplash.com/photo-1605270012917-bf157c5a9541?auto=format&fit=crop&w=900&q=80",
    tags: ["cocktail", "cocktails", "drink", "bar", "margarita", "spirits"],
  },
  {
    label: "Smoothies",
    subtitle: "Colorful fresh drinks",
    description: "A fresh beverage image for smoothies, juices, and zero-proof drinks.",
    url: "https://images.unsplash.com/photo-1622597467836-f3285f2131b8?auto=format&fit=crop&w=900&q=80",
    tags: ["smoothie", "juice", "drink", "tea", "beverage", "zero-proof"],
  },
  {
    label: "Dessert pastry",
    subtitle: "Plated sweet pastry",
    description: "A bakery-style image for pastries, cakes, and sweet desserts.",
    url: "https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=900&q=80",
    tags: ["dessert", "pastry", "cake", "sweet", "bakery", "cream"],
  },
  {
    label: "Chocolate dessert",
    subtitle: "Rich plated dessert",
    description: "A rich dessert image for chocolate, cakes, and plated sweets.",
    url: "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=900&q=80",
    tags: ["dessert", "chocolate", "cake", "brownie", "sweet", "rich"],
  },
  {
    label: "Ice cream",
    subtitle: "Frozen dessert",
    description: "A bright image for ice cream, gelato, and frozen desserts.",
    url: "https://images.unsplash.com/photo-1567206563064-6f60f40a2b57?auto=format&fit=crop&w=900&q=80",
    tags: ["ice", "cream", "gelato", "dessert", "sweet", "frozen"],
  },
];

function normalizeWords(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((word) => word.length > 1 && !ignoredTokens.has(word));
}

function stableHash(value: string) {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }

  return hash;
}

export function getDishImageOptions({
  name,
  categoryName = "",
  categoryDescription = "",
  limit = 12,
}: {
  name: string;
  categoryName?: string;
  categoryDescription?: string;
  limit?: number;
}) {
  const haystack = `${name} ${categoryName} ${categoryDescription}`.toLowerCase();
  const words = new Set(normalizeWords(haystack));
  const seed = stableHash(haystack || "dish");

  return dishImageLibrary
    .map((option) => {
      const score = option.tags.reduce((total, tag) => {
        const normalizedTag = tag.toLowerCase();

        if (haystack.includes(normalizedTag)) {
          return total + 16;
        }

        if (words.has(normalizedTag)) {
          return total + 8;
        }

        return total;
      }, 0);
      const labelScore = normalizeWords(option.label).reduce(
        (total, word) => total + (words.has(word) ? 5 : 0),
        0,
      );
      const tieBreaker = stableHash(`${seed}:${option.url}`) / 2 ** 32;

      return {
        ...option,
        score: score + labelScore,
        tieBreaker,
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }

      return a.tieBreaker - b.tieBreaker;
    })
    .slice(0, limit)
    .map((option) => ({
      label: option.label,
      subtitle: option.subtitle,
      description: option.description,
      url: option.url,
      tags: option.tags,
    }));
}

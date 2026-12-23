// Fonts for menu themes. Each sets a CSS variable; themes pick one for headings.
import {
  Alfa_Slab_One, Bungee, Cormorant_Garamond, Fredoka, Grenze_Gotisch, Ma_Shan_Zheng, Oswald, Pacifico,
  Permanent_Marker, Playfair_Display, Rye,
} from "next/font/google";

const display = Oswald({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-display" });
const serif = Playfair_Display({ subsets: ["latin"], weight: ["600", "800"], style: ["normal", "italic"], variable: "--font-serif" });
const script = Pacifico({ subsets: ["latin"], weight: "400", variable: "--font-script" });
const marker = Permanent_Marker({ subsets: ["latin"], weight: "400", variable: "--font-marker" });
const slab = Alfa_Slab_One({ subsets: ["latin"], weight: "400", variable: "--font-slab" });
const bungee = Bungee({ subsets: ["latin"], weight: "400", variable: "--font-bungee" });
const elegant = Cormorant_Garamond({ subsets: ["latin"], weight: ["600", "700"], style: ["normal", "italic"], variable: "--font-elegant" });
const round = Fredoka({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-round" });
const western = Rye({ subsets: ["latin"], weight: "400", variable: "--font-western" });
const gothic = Grenze_Gotisch({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-gothic" });
const brush = Ma_Shan_Zheng({ subsets: ["latin"], weight: "400", variable: "--font-brush" });

export const menuFontVars = [display, serif, script, marker, slab, bungee, elegant, round, western, gothic, brush]
  .map((f) => f.variable).join(" ");

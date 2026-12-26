// Fonts for menu themes. Each sets a CSS variable; themes pick one for headings.
// preload is off: a page only downloads the fonts its theme actually uses.
import {
  Abril_Fatface, Alfa_Slab_One, Bebas_Neue, Bungee, Cinzel, Cormorant_Garamond, Fredoka, Grenze_Gotisch, Lobster,
  Ma_Shan_Zheng, Oswald, Pacifico, Permanent_Marker, Playfair_Display, Rye, Shrikhand,
} from "next/font/google";

const display = Oswald({ subsets: ["latin"], preload: false, weight: ["500", "700"], variable: "--font-display" });
const serif = Playfair_Display({ subsets: ["latin"], preload: false, weight: ["600", "800"], style: ["normal", "italic"], variable: "--font-serif" });
const script = Pacifico({ subsets: ["latin"], preload: false, weight: "400", variable: "--font-script" });
const marker = Permanent_Marker({ subsets: ["latin"], preload: false, weight: "400", variable: "--font-marker" });
const slab = Alfa_Slab_One({ subsets: ["latin"], preload: false, weight: "400", variable: "--font-slab" });
const bungee = Bungee({ subsets: ["latin"], preload: false, weight: "400", variable: "--font-bungee" });
const elegant = Cormorant_Garamond({ subsets: ["latin"], preload: false, weight: ["600", "700"], style: ["normal", "italic"], variable: "--font-elegant" });
const round = Fredoka({ subsets: ["latin"], preload: false, weight: ["500", "600"], variable: "--font-round" });
const western = Rye({ subsets: ["latin"], preload: false, weight: "400", variable: "--font-western" });
const gothic = Grenze_Gotisch({ subsets: ["latin"], preload: false, weight: ["600", "700"], variable: "--font-gothic" });
const brush = Ma_Shan_Zheng({ subsets: ["latin"], preload: false, weight: "400", variable: "--font-brush" });
const bebas = Bebas_Neue({ subsets: ["latin"], preload: false, weight: "400", variable: "--font-bebas" });
const lobster = Lobster({ subsets: ["latin"], preload: false, weight: "400", variable: "--font-lobster" });
const abril = Abril_Fatface({ subsets: ["latin"], preload: false, weight: "400", variable: "--font-abril" });
const shrikhand = Shrikhand({ subsets: ["latin"], preload: false, weight: "400", variable: "--font-shrikhand" });
const classic = Cinzel({ subsets: ["latin"], preload: false, weight: ["500", "700"], variable: "--font-classic" });

export const menuFontVars = [
  display, serif, script, marker, slab, bungee, elegant, round, western, gothic, brush, bebas, lobster, abril, shrikhand, classic,
].map((f) => f.variable).join(" ");

import type { Metadata } from "next";
import { ThemeGallery } from "./ThemeGallery";

export const metadata: Metadata = {
  title: "Menu themes · sendu.menu",
  description: "Pick a look for your menu. Every theme works online and in print.",
};

export default function Page() {
  return <ThemeGallery />;
}

import type { Metadata } from "next";
import { MenusHome } from "./MenusHome";

export const metadata: Metadata = { title: "Your menus · sendu.menu" };

export default function Page() {
  return <MenusHome />;
}

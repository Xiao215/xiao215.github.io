import type { Metadata } from "next";
import { MoonSwordScene } from "./moon-sword-scene";

export const metadata: Metadata = {
  title: "Under the moon sword",
  description: "A moon spirit circles a giant sword while Paimon guards her bundle of snacks.",
  openGraph: { title: "Under the moon sword", url: "/scenes/moon-sword/" },
};

export default function MoonSwordPage() {
  return <MoonSwordScene />;
}

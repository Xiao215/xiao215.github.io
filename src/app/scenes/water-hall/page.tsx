import type { Metadata } from "next";
import { WaterHallScene } from "./water-hall-scene";

export const metadata: Metadata = {
  title: "The hall of water",
  description: "Lumine raises her sword and Paimon reads a book in a hall of floating water bubbles.",
  openGraph: { title: "The hall of water", url: "/scenes/water-hall/" },
};

export default function WaterHallPage() {
  return <WaterHallScene />;
}

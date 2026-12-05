import type { Metadata } from "next";
import { ShrineScene } from "./shrine-scene";

export const metadata: Metadata = {
  title: "Fortune at the shrine",
  description: "Lumine and Paimon draw a fortune at a shrine on a festival night.",
  openGraph: { title: "Fortune at the shrine", url: "/scenes/shrine/" },
};

export default function ShrinePage() {
  return <ShrineScene />;
}

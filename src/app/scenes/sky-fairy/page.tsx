import type { Metadata } from "next";
import { SkyFairyScene } from "./sky-fairy-scene";

export const metadata: Metadata = {
  title: "A fairy in the sky temple",
  description: "Lumine and a sleepy Paimon meet a fairy among the clouds of a sky temple.",
  openGraph: { title: "A fairy in the sky temple", url: "/scenes/sky-fairy/" },
};

export default function SkyFairyPage() {
  return <SkyFairyScene />;
}

import type { Metadata } from "next";
import { MoonlightScene } from "./moonlight-scene";

export const metadata: Metadata = {
  title: "Moonlit night",
  description: "Lumine and Paimon meet a little moon spirit on a starry night.",
  openGraph: { title: "Moonlit night", url: "/scenes/moonlight/" },
};

export default function MoonlightPage() {
  return <MoonlightScene />;
}

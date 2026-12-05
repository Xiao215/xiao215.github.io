import type { Metadata } from "next";
import { FountainScene } from "./fountain-scene";

export const metadata: Metadata = {
  title: "Fountain square",
  description: "Lumine hauls the shopping past a fountain while Paimon cheers her on.",
  openGraph: { title: "Fountain square", url: "/scenes/fountain/" },
};

export default function FountainPage() {
  return <FountainScene />;
}

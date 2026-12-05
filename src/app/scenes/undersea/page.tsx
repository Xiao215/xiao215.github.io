import type { Metadata } from "next";
import { UnderseaScene } from "./undersea-scene";

export const metadata: Metadata = {
  title: "Treasure under the sea",
  description: "Lumine and Paimon swim with a seal, a seahorse and a hermit crab, and find a treasure chest.",
  openGraph: { title: "Treasure under the sea", url: "/scenes/undersea/" },
};

export default function UnderseaPage() {
  return <UnderseaScene />;
}

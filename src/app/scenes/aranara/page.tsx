import type { Metadata } from "next";
import { AranaraScene } from "./aranara-scene";

export const metadata: Metadata = {
  title: "Soup with the Aranara",
  description: "Lumine stirs a pot of soup in the forest while Paimon and the Aranara wait for a taste.",
  openGraph: { title: "Soup with the Aranara", url: "/scenes/aranara/" },
};

export default function AranaraPage() {
  return <AranaraScene />;
}

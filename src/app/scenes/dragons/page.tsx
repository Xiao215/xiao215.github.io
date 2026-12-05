import type { Metadata } from "next";
import { DragonsScene } from "./dragons-scene";

export const metadata: Metadata = {
  title: "Little dragons of Natlan",
  description: "Lumine and Paimon meet six little dragons on a sunny clifftop in Natlan.",
  openGraph: { title: "Little dragons of Natlan", url: "/scenes/dragons/" },
};

export default function DragonsPage() {
  return <DragonsScene />;
}

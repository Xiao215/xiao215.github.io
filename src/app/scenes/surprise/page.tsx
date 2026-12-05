import type { Metadata } from "next";
import { SurpriseScene } from "./surprise-scene";

export const metadata: Metadata = {
  title: "Paimon's surprise",
  description: "Paimon gasps at a question on a little theatre stage, then claps for your answer.",
  openGraph: { title: "Paimon's surprise", url: "/scenes/surprise/" },
};

export default function SurprisePage() {
  return <SurpriseScene />;
}

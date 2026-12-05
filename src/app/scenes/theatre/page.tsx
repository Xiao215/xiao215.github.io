import type { Metadata } from "next";
import { TheatreScene } from "./theatre-scene";

export const metadata: Metadata = {
  title: "A night at the theatre",
  description: "Lumine and Paimon sit on little stools under the stars, watching the stage light up.",
  openGraph: { title: "A night at the theatre", url: "/scenes/theatre/" },
};

export default function TheatrePage() {
  return <TheatreScene />;
}

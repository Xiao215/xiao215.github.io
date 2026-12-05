import type { Metadata } from "next";
import { SunsetScene } from "./sunset-scene";

export const metadata: Metadata = {
  title: "Sunset over Liyue",
  description: "Lumine watches the sunset from a floating island while Paimon grabs a snack.",
  openGraph: { title: "Sunset over Liyue", url: "/scenes/sunset/" },
};

export default function SunsetPage() {
  return <SunsetScene />;
}

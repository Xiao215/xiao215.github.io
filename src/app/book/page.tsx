import type { Metadata } from "next";
import { Libre_Baskerville, Noto_Sans } from "next/font/google";
import { BookApp } from "@/components/book/book-app";
import { ogImages } from "@/lib/og";
import "./book.css";

const serif = Libre_Baskerville({
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-book-serif",
});
const sans = Noto_Sans({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-book-sans",
});

export const metadata: Metadata = {
  title: "Little Things",
  description:
    "A book for every year, a spread for every month. Kept on a shelf in Paimon's room.",
  openGraph: { title: "Little Things", url: "/book/", images: ogImages },
};

export default function BookPage() {
  return (
    <main>
      <h1 className="sr-only">Little Things, a book for every year</h1>
      <BookApp className={`${serif.variable} ${sans.variable}`} />
    </main>
  );
}

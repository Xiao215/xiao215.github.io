import { email } from "@/lib/site-data";
import { FooterParty } from "./figures";

// The foot of the main pages: the little dragons and Lumine waving goodbye,
// then the credits and the email.
export function SiteFooter() {
  return (
    <>
      <FooterParty />
      <footer
        id="contact"
        className="site-foot flex flex-col gap-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="space-y-1">
          <p>&copy; 2026 Xiao Zhang</p>
          <p className="text-xs opacity-70">
            Paimon, Lumine and friends &copy; HoYoverse, from Genshin Impact.
            A non-commercial fan page.
          </p>
        </div>
        <a href={`mailto:${email}`} className="hover:text-accent-strong">
          {email.replace("@", " [at] ").replaceAll(".", " [dot] ")}
        </a>
      </footer>
    </>
  );
}

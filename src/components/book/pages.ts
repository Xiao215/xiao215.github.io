// The books and their pages. Each page is an HTML string sized in container
// query units (cqw = 1% of the page width), so it scales with the book.

export type Page = {
  /** "cover", "L" or "R", plus any extra classes. */
  c: string;
  /** Shown in the caption under the book while this spread is open. */
  label?: string;
  h: string;
};

export type Book = {
  year: number;
  state: "open" | "empty" | "locked";
  /** Hue shift for the cloth cover, in degrees from their blue. */
  hue: number;
  stamp?: string;
  pages?: Page[];
};

const ASSET = "/book";
const photo = (name: string) => `${ASSET}/photos/${name}`;

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const diamond = `<svg class="dia" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1 19 10 10 19 1 10z" fill="currentColor"/><path d="M10 6 14 10 10 14 6 10z" fill="#ece3d3"/></svg>`;
const star = `<svg class="star" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0c.9 5.4 4.6 9.1 10 10-5.4.9-9.1 4.6-10 10-.9-5.4-4.6-9.1-10-10C5.4 9.1 9.1 5.4 10 0z" fill="currentColor"/></svg>`;
const pad = (n: number) => String(n).padStart(3, "0");

const head = (side: "L" | "R", left: string, right: string) =>
  `<div class="run ${side}"><span>${left}</span><i></i><span>${right}</span></div>`;
const foot = (n: number, side: "L" | "R", light = false) =>
  `<div class="foot ${side}${light ? " lt" : ""}">${
    side === "L"
      ? `${diamond}<b>${pad(n)}</b><em></em>Little Things`
      : `Little Things<em></em><b>${pad(n)}</b>${diamond}`
  }</div>`;
const title = (text: string, sub: string, style = "") =>
  `<div class="ttl" style="${style}"><h2>${text}</h2><p>${sub}</p></div>`;
const vert = (text: string, style = "") =>
  `<div class="vert" style="${style}" aria-hidden="true">${text}</div>`;
const section = (
  name: string,
  body: string,
  style: string,
  by = "",
) =>
  `<div class="sec" style="${style}"><h3>${diamond}${name}</h3>${body}${
    by ? `<p class="by">${by}</p>` : ""
  }</div>`;
const shot = (
  src: string,
  style: string,
  cap = "",
  opts: { clip?: boolean; tape?: boolean; ar?: string; pos?: string } = {},
) =>
  `<figure class="ph" style="${style}">${
    opts.tape !== false ? '<i class="tape"></i>' : ""
  }${
    opts.clip ? `<img class="clip" src="${ASSET}/ui/clip.webp" alt="">` : ""
  }<img src="${src}" alt="" style="aspect-ratio:${opts.ar || "4/3"};object-position:${
    opts.pos || "50% 50%"
  }" draggable="false">${cap ? `<figcaption>${cap}</figcaption>` : ""}</figure>`;
// A navy card inset on the page, with a strip of white paper torn along its top.
// Fine fibres: many small steps, each jittered on its own, a few tenths of a cqw deep.
const tearEdge = (base: number, depth: number) => {
  let p = "0 0,100% 0,";
  for (let x = 100; x > 0; x -= 0.9 + rnd() * 0.8) {
    const y = base + rnd() * depth + (rnd() < 0.08 ? depth * 0.8 : 0);
    p += `${x.toFixed(2)}% ${y.toFixed(2)}cqw,`;
  }
  return p + `0 ${(base + depth / 2).toFixed(2)}cqw`;
};
// The card sits at the foot of the page and is as tall as its words.
const torn = (_top: number, body: string) =>
  `<div class="torn"><i class="tear fib" style="clip-path:polygon(${tearEdge(0.9, 0.7)})"></i><i class="tear" style="clip-path:polygon(${tearEdge(0.6, 0.55)})"></i><div>${body}</div></div>`;
const note = (style: string, label: string, value: string) =>
  `<div class="note" style="${style}"><span>${label}</span><b>${value}</b></div>`;
const by = "written by Xiao";
const slime = (style: string) =>
  `<div class="slime-wrap" style="${style}"><img src="/assets/slime/slime_left_wing.png" alt="" class="w l"><img src="/assets/slime/slime_right_wing.png" alt="" class="w r"><img src="/assets/slime/slime_body.png" alt="" class="b"><img src="/assets/slime/slime_eye.png" alt="" class="e"></div>`;

function calendar(year: number, month: number, marks: number[]) {
  const first = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  let h = "MTWTFSS"
    .split("")
    .map((c) => `<i>${c}</i>`)
    .join("");
  h += "<span></span>".repeat(first);
  for (let d = 1; d <= days; d++)
    h += `<span class="${marks.includes(d) ? "mk" : ""}">${d}</span>`;
  return `<div class="cal">${h}</div>`;
}

const PAGES_2026: Page[] = [
  { c: "cover", label: "Cover", h: "" },
  {
    c: "L",
    label: "About this book",
    h:
      head("L", "Little Things", "2026") +
      vert("LITTLE THINGS") +
      title("Little<br>Things", "A book for every year") +
      shot(photo("placeholder-square.webp"), "left:52cqw;top:16cqw;width:38cqw;transform:rotate(3deg)", "me, this year", { ar: "1/1", clip: true, tape: false }) +
      section(
        "A page a month",
        `<p>Something that happened, something I made, or a month where not much did. It all goes in here, one spread at a time.</p><p>Turn the pages from the right edge, or use the arrows.</p>`,
        "top:80cqw",
        by,
      ) +
      foot(1, "L"),
  },
  {
    c: "R",
    label: "Contents",
    h:
      head("R", "Contents", "2026") +
      title("Contents", "This year, so far", "left:12cqw") +
      `<ol class="toc">${[
        ["05", "May", "A new name", 2],
        ["07", "July", "Korea on the map", 3],
        ["09", "September", "A slime to play with", 4],
        ["11", "November", "Shipped self.mp3", 5],
        ["12", "December", "Started this book", 6],
      ]
        .map(
          ([n, m, t, s]) =>
            `<li data-jump="${s}"><u>${n}</u><span><b>${m}</b><em>${t}</em></span><i>${pad((s as number) * 2 - 1)}</i></li>`,
        )
        .join("")}</ol>` +
      torn(
        118,
        `<p class="poem">June, August and October were quiet. Quiet months count too, they just do not need a page.</p>`,
      ) +
      foot(2, "R", true),
  },
  {
    c: "L",
    label: "May",
    h:
      head("L", "May", "2026") +
      vert("MAY") +
      title("May", "A new name for the site") +
      shot(photo("placeholder-wide.webp"), "left:11cqw;top:40cqw;width:78cqw;transform:rotate(-1.5deg)", "the new front page", { ar: "1000/517" }) +
      section(
        "Xiao's Tea Pot",
        `<p>The old site went away and this one took its place, with a new name and a darker room to live in.</p><p>A travel page went up the same weekend, with every city I have been to on a map.</p>`,
        "top:92cqw",
        by,
      ) +
      foot(3, "L"),
  },
  {
    c: "R",
    h:
      head("R", "Small things", "May") +
      shot(photo("placeholder-notfound.webp"), "left:13cqw;top:13cqw;width:72cqw;transform:rotate(1.8deg)", "even the 404 page got Paimon", { ar: "1000/593", clip: true }) +
      slime("left:62cqw;top:68cqw;width:28cqw;transform:rotate(-6deg)") +
      section(
        "A slime that flies",
        `<p>A small slime now flaps around the corner of every page. Point at it and it gets excited.</p>`,
        "top:68cqw;right:42cqw",
      ) +
      torn(
        92,
        `<h4>${star}Also in May</h4><p class="poem">Added more cities. Fixed the animation twice. Made a page for wrong turns.</p>`,
      ) +
      foot(4, "R", true),
  },
  {
    c: "L",
    label: "July",
    h:
      head("L", "July", "2026") +
      vert("JULY") +
      title("July", "Korea on the map") +
      shot(photo("placeholder-travel.webp"), "left:10cqw;top:42cqw;width:80cqw;transform:rotate(-2deg)", "the travel globe", { ar: "740/500", clip: true }) +
      note("left:58cqw;top:14cqw;transform:rotate(4deg)", "New pin", "Korea") +
      section(
        "Another place",
        `<p>Went to Korea and put it on the travel map when I got back. The globe got a cleanup while I was in there.</p>`,
        "top:106cqw",
      ) +
      foot(5, "L"),
  },
  {
    c: "R",
    h:
      head("R", "Small things", "July") +
      `<div class="bk-ticket" style="left:14cqw;top:16cqw;transform:rotate(-4deg)"><span>Boarding pass</span><b>YYZ → ICN</b><em>a long flight, worth it</em></div>` +
      `<img class="deco-stars" src="${ASSET}/ui/stars-a.webp" alt="" style="left:58cqw;top:14cqw;width:30cqw">` +
      section(
        "Not much else",
        `<p>June was quiet and July mostly was too, apart from the trip. That is a good kind of month.</p>`,
        "top:54cqw",
        by,
      ) +
      torn(96, `<h4>${star}Small things</h4><p class="poem">A new pin on the map. A tidier globe. A long flight there and back.</p>`) +
      foot(6, "R", true),
  },
  {
    c: "L",
    label: "September",
    h:
      head("L", "September", "2026") +
      vert("SEPTEMBER") +
      title("September", "A slime to play with") +
      shot(photo("placeholder-banner.webp"), "left:10cqw;top:44cqw;width:80cqw;transform:rotate(1.4deg)", "the sport page", { ar: "1000/311" }) +
      section(
        "Badminton, basketball, tennis",
        `<p>The three sports I play now have a page. Grab a ball and throw it at the slime. It does not mind.</p>`,
        "top:80cqw",
        by,
      ) +
      foot(7, "L"),
  },
  {
    c: "R",
    h:
      head("R", "Small things", "September") +
      slime("left:16cqw;top:14cqw;width:40cqw") +
      note("left:60cqw;top:22cqw;transform:rotate(-3deg)", "Balls caught", "most of them") +
      section(
        "Tidying up",
        `<p>Also fixed a few warnings the site had been quietly collecting. Nobody would have noticed, but now I can stop thinking about them.</p>`,
        "top:50cqw",
      ) +
      torn(100, `<h4>${star}Small things</h4><p class="poem">Muted the slime when it got too loud. Played more badminton than I wrote about.</p>`) +
      foot(8, "R", true),
  },
  {
    c: "L",
    label: "November",
    h:
      head("L", "November", "2026") +
      vert("NOVEMBER") +
      title("November", "Shipped self.mp3") +
      shot(`/assets/projects/selfmp3-home.webp`, "left:10cqw;top:42cqw;width:80cqw;transform:rotate(-1.2deg)", "self.mp3", { ar: "16/10", clip: true }) +
      section(
        "A library that is mine",
        `<p>An AI-native music app. Ask it in your own words to play something. It runs on the web, iPhone, Android and Mac, and keeps playing with no signal.</p>`,
        "top:100cqw",
        by,
      ) +
      foot(9, "L"),
  },
  {
    c: "R",
    h:
      head("R", "Small things", "November") +
      shot(photo("placeholder-square.webp"), "left:12cqw;top:14cqw;width:50cqw;transform:rotate(-3deg)", "the globe, rebuilt", { ar: "1/1" }) +
      section(
        "The globe, again",
        `<p>Rebuilt the travel globe on a flat canvas. The south pole finally stopped having a hole in it.</p>`,
        "top:20cqw;left:66cqw;right:7cqw;padding:0",
      ) +
      torn(84, `<h4>${star}Small things</h4><p class="poem">Shipped self.mp3. Fixed the south pole. Put icons on the link buttons.</p>`) +
      foot(10, "R", true),
  },
  {
    c: "L",
    label: "December",
    h:
      head("L", "December", "2026") +
      vert("DECEMBER") +
      title("December", "Started this book") +
      section(
        "Nothing much yet",
        `<p>Slept a lot. Started this book on the 4th, after seeing how nicely a game company made theirs. That is the whole month so far, and it is fine.</p>`,
        "top:46cqw",
        by,
      ) +
      `<img class="deco-stars" src="${ASSET}/ui/stars-b.webp" alt="" style="left:14cqw;top:100cqw;width:44cqw;opacity:.55">` +
      note("left:56cqw;top:104cqw;transform:rotate(3deg)", "Pages so far", "eleven") +
      foot(11, "L"),
  },
  {
    c: "R",
    h:
      head("R", "December", "2026") +
      section("This month", calendar(2026, 11, [4]), "top:14cqw") +
      torn(98, `<h4>${star}Next</h4><p class="poem">January gets a new book. This one goes on the shelf.</p>`) +
      foot(12, "R", true),
  },
  { c: "cover back", label: "Back cover", h: "" },
];

export const BOOKS: Book[] = [
  { year: 2024, state: "empty", hue: -38 },
  { year: 2025, state: "empty", hue: 32 },
  {
    year: 2026,
    state: "open",
    hue: 0,
    stamp: photo("placeholder-square.webp"),
    pages: PAGES_2026,
  },
  { year: 2027, state: "locked", hue: 0 },
];

export const CURRENT = 2;

/** The cloth cover, as on their shelf: blank cloth, a stamp with a photo, the title. */
export function coverHTML(book: Book, back = false) {
  if (book.state === "locked") {
    return `<div class="cov locked"><img class="cloth" src="${ASSET}/shelf/cover-locked.webp" alt=""><div class="lockbox"><img src="${ASSET}/shelf/lock.webp" alt=""></div><p class="avail">Opens on<br>January 1, ${book.year}</p></div>`;
  }
  const cloth = `<img class="cloth" src="${ASSET}/shelf/cover-blank.webp" alt="" style="filter:hue-rotate(${book.hue}deg)${
    book.state === "empty" ? " saturate(.7) brightness(.92)" : ""
  }">`;
  if (back) return `<div class="cov back">${cloth}</div>`;
  const art = book.stamp
    ? `<img class="art" src="${book.stamp}" alt="">`
    : `<div class="art blank">${star}</div>`;
  return `<div class="cov">${cloth}<div class="stamp">${art}<img class="frame" src="${ASSET}/shelf/stamp.webp" alt=""></div><h2 class="cttl">${book.year}</h2><p class="csub">${
    book.state === "open" ? "Little Things" : "Not written"
  }</p></div>`;
}

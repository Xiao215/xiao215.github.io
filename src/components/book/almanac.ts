// Little Things: a book for every year. Paimon's room, the bookshelf room and
// the reader, after HoYoverse's "Teyvat in a Nutshell". The rooms are a WebGL
// scene (room.ts); everything you click is DOM laid over it.

import { BOOKS, CURRENT, coverHTML, type Book, type Page } from "./pages";
import { PAN } from "./scene";
import type { Frame, Room } from "./room";

const A = "/book";
type View = "home" | "shelf" | "reader";

const btn = (cls: string, icon: string, label: string, extra = "") =>
  `<button class="rb ${cls}" aria-label="${label}" title="${label}" ${extra}><img src="${A}/ui/${icon}.webp" alt=""></button>`;

export function mountAlmanac(root: HTMLElement) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cleanups: Array<() => void> = [];
  const on = <K extends keyof HTMLElementEventMap>(
    el: EventTarget,
    type: K | string,
    fn: (e: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ) => {
    el.addEventListener(type, fn as EventListener, opts);
    cleanups.push(() => el.removeEventListener(type, fn as EventListener, opts));
  };

  root.innerHTML = `
  <canvas class="room-canvas" aria-hidden="true"></canvas>
  <div class="loading"><img src="${A}/ui/sparkle.webp" alt=""><span>Opening the room</span></div>
  <div class="stage" aria-hidden="false">
    <button class="paimon-hit" aria-label="Go to the bookshelf"></button>
    <button class="ticket-btn" data-go="shelf"><span>Bookshelf</span></button>
    <button class="continue-btn"><span>Continue</span></button>
    <div class="rack" role="list" aria-label="Books, one per year"></div>
  </div>
  <div class="topbar">
    <div class="tl">
      ${btn("to-home", "home", "Back to Paimon's room")}
    </div>
  </div>
  <section class="reader" aria-label="Book">
    <div class="desk">
      <div class="book">
        <img class="case" src="${A}/reader/case.webp" alt="">
        <img class="block" src="${A}/reader/pages.webp" alt="">
        <div class="slot l"></div><div class="slot r"></div>
        <div class="cast l"></div><div class="cast r"></div>
      </div>
    </div>
    ${btn("back", "back", "Close the book")}
    <button class="pgb prev" aria-label="Previous page"><img src="${A}/ui/next.webp" alt=""></button>
    <button class="pgb next" aria-label="Next page"><img src="${A}/ui/next.webp" alt=""></button>
    <div class="tools">
      ${btn("zoom", "zoom", "Read closer")}
    </div>
    <p class="caption"><img src="${A}/ui/chapter.webp" alt=""><span class="where">Cover</span></p>
  </section>
  <div class="toast" role="status"></div>
  <div class="zoomdlg" role="dialog" aria-label="Read closer" aria-modal="true">${btn("zclose", "close", "Close")}<div class="zin"></div></div>
  <p class="credit">Rooms, Paimon and the book are HoYoverse's art from Teyvat in a Nutshell, used on a non-commercial fan page. Genshin Impact belongs to HoYoverse.</p>`;

  const $ = <T extends HTMLElement = HTMLElement>(s: string) =>
    root.querySelector(s) as T;
  const canvas = $<HTMLCanvasElement>(".room-canvas");
  const stage = $(".stage");
  const rack = $(".rack");
  const paimonHit = $(".paimon-hit");
  const ticket = $(".ticket-btn");
  const cont = $(".continue-btn");
  const reader = $(".reader");
  const book = $(".book");
  const sl = $(".slot.l"),
    sr = $(".slot.r"),
    castL = $(".cast.l"),
    castR = $(".cast.r"),
    kase = $(".case"),
    block = $(".block");
  const whereEl = $(".where");
  const prevB = $<HTMLButtonElement>(".pgb.prev"),
    nextB = $<HTMLButtonElement>(".pgb.next");
  const toastEl = $(".toast");
  const zoom = $(".zoomdlg"),
    zin = $(".zin");

  let view: View = "home";
  const setView = (v: View) => {
    view = v;
    root.dataset.view = v;
    // The site's own nav, petals and slime step aside while you read.
    document.body.dataset.bookView = v;
    toastEl.classList.remove("on");
  };
  setView("home");

  /* ---------------- the rooms ---------------- */
  let room: Room | null = null;
  let disposed = false;
  const roomReady = import("./room").then(async ({ Room }) => {
    if (disposed) return;
    const r = new Room(canvas, `${A}/`);
    room = r;
    r.onFrame = sync;
    const ro = new ResizeObserver(() => {
      r.resize();
      sync(r.frame);
    });
    ro.observe(canvas);
    cleanups.push(() => ro.disconnect());
    try {
      await r.load();
    } catch (e) {
      console.warn("room", e);
    }
    if (disposed) return;
    r.resize();
    r.start();
    root.classList.add("ready");
    // Decode the shelf and reader art now, so the first pan and the first
    // opening do not stall on image decoding.
    const warm = () => {
      const srcs = new Set<string>(
        [...root.querySelectorAll("img")].map((i) => (i as HTMLImageElement).src),
      );
      for (const p of ["reader/bg.webp", "reader/paper.webp", "ui/panel.webp"])
        srcs.add(`${location.origin}${A}/${p}`);
      for (const p of current.pages || [])
        for (const m of p.h.matchAll(/src="([^"]+)"/g)) srcs.add(new URL(m[1], location.href).href);
      srcs.forEach((src) => {
        const im = new Image();
        im.src = src;
        im.decode().catch(() => {});
      });
    };
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(warm, { timeout: 1500 });
      cleanups.push(() => cancelIdleCallback(id));
    } else {
      const id = window.setTimeout(warm, 600);
      cleanups.push(() => clearTimeout(id));
    }
    if (location.hash === "#shelf") goShelf(true);
  });

  /** Lay the clickable stage over the canvas so world units line up. */
  let lastKey = "";
  function sync(f: Frame) {
    const key = `${f.scale.toFixed(4)}|${f.cx}|${f.cy}|${f.worldW}|${f.worldH}|${f.pan.toFixed(1)}`;
    if (key === lastKey) {
      fadeButtons();
      return;
    }
    lastKey = key;
    stage.style.width = `${f.worldW}px`;
    stage.style.height = `${f.worldH}px`;
    stage.style.transform = `translate(-50%,-50%) scale(${f.scale})`;
    const left = f.cx - f.worldW / 2,
      top = f.cy + f.worldH / 2;
    const at = (el: HTMLElement, x: number, y: number, w: number, h: number) => {
      el.style.left = `${x - left}px`;
      el.style.top = `${top - y}px`;
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
    };
    if (room) {
      const p = room.paimonBox();
      at(paimonHit, p.x, p.y + p.h, p.w, p.h);
      const hb = room.buttonPos("home"),
        cb = room.buttonPos("room");
      at(ticket, hb.x - 162, hb.y + 42, 325, 84);
      // The whole Continue rig: the open book on its medallion and the ticket under it.
      at(cont, cb.x - 132, cb.y + 200, 264, 242);
    }
    // The shelf of books rides with the bookshelf room's back wall.
    const shelfF = 0.58028;
    const shift = (f.pan - PAN) * shelfF;
    // The shelf keeps clear of the Continue button on the left, and shrinks
    // a little when three books would not fit beside it.
    const edgeR = f.cx + f.worldW / 2 - (f.narrow ? 0 : 40);
    const edgeL = f.narrow || !room ? f.cx - f.worldW / 2 : room.buttonPos("room").x + 150;
    const regionW = edgeR - edgeL;
    const k = f.narrow ? Math.min(1, regionW / 560) : Math.min(1, regionW / 1520);
    const rw = regionW / k;
    rack.style.left = `${edgeL + shift - left}px`;
    rack.style.top = `${top - (12 + 272) - 120}px`;
    rack.style.width = `${rw}px`;
    rack.style.height = `${545 + 120 + 60}px`;
    rack.style.transform = k < 1 ? `scale(${k})` : "";
    rack.style.setProperty("--pad", `${(rw - 389) / 2}px`);
    fadeButtons();
  }
  /** Set a style only when it changes: this runs every frame. */
  function setStyle(el: HTMLElement, prop: "opacity" | "pointerEvents", value: string) {
    if (el.style[prop] !== value) el.style[prop] = value;
  }
  function fadeButtons() {
    if (!room) return;
    const b = room.buttons;
    setStyle(ticket, "opacity", String(b.home));
    setStyle(ticket, "pointerEvents", b.home > 0.5 && view === "home" ? "auto" : "none");
    const held = root.classList.contains("panning") || root.classList.contains("closing");
    setStyle(cont, "opacity", String(held ? 0 : b.room));
    setStyle(cont, "pointerEvents", b.room > 0.5 && view === "shelf" ? "auto" : "none");
  }

  /* ---------------- the shelf ---------------- */
  let cur = CURRENT;
  const shelfBook = (b: Book, i: number) =>
    `<div class="sbw" role="listitem"><button class="sb ${b.state}${i === cur ? " cur" : ""}" data-i="${i}" style="--i:${i}" aria-label="${b.year}${
      b.state === "locked" ? ", opens January 1" : b.state === "empty" ? ", not written" : ", open the book"
    }">
      <img class="sel" src="${A}/shelf/selection.webp" alt="">
      <img class="mark" src="${A}/ui/marker.webp" alt="">
      <img class="shadow" src="${A}/shelf/shadow.webp" alt="">
      <span class="body">
        <img class="pages" src="${A}/shelf/pages.webp" alt="">
        <img class="corner bt" src="${A}/shelf/corner.webp" alt=""><img class="corner bb" src="${A}/shelf/corner.webp" alt="">
        <span class="cover">${coverHTML(b)}</span>
        <img class="corner ft" src="${A}/shelf/corner.webp" alt=""><img class="corner fb" src="${A}/shelf/corner.webp" alt="">
      </span>
      <span class="label"><img src="${A}/shelf/label.webp" alt=""><b>${b.year}</b></span>
    </button></div>`;
  rack.innerHTML = BOOKS.map(shelfBook).join("");
  const sbs = () => [...rack.querySelectorAll<HTMLButtonElement>(".sb")];

  function goShelf(instant = false) {
    if (busy) return;
    setView("shelf");
    history.replaceState(null, "", "#shelf");
    centerBook(cur, "auto");
    // The books wait until the camera arrives, then rise onto the shelf.
    rack.classList.remove("in");
    root.classList.add("panning");
    const arrive = () => {
      if (view !== "shelf") return;
      root.classList.remove("panning");
      void rack.offsetWidth;
      rack.classList.add("in");
    };
    if (room) room.goTo("room", instant).then(arrive);
    else arrive();
  }
  function goHome() {
    if (busy) return;
    setView("home");
    root.classList.remove("panning");
    history.replaceState(null, "", location.pathname);
    room?.goTo("home");
  }
  function centerBook(i: number, behavior: ScrollBehavior = "smooth") {
    const el = sbs()[i]?.parentElement;
    if (!el) return;
    const target = el.offsetLeft + el.offsetWidth / 2 - rack.clientWidth / 2;
    rack.scrollTo({ left: target, behavior });
  }

  /* ---------------- the reader: a page curl from 16 nested strips ---------------- */
  const DUR = reduce ? 1 : 900,
    N = 16,
    RAD = Math.PI / 180;
  const bez = (x1: number, y1: number, x2: number, y2: number) => (t: number) => {
    let s = t;
    const ax = 1 - 3 * x2 + 3 * x1,
      bx = 3 * x2 - 6 * x1,
      cx = 3 * x1;
    for (let i = 0; i < 8; i++) {
      const x = ((ax * s + bx) * s + cx) * s - t;
      if (Math.abs(x) < 1e-5) break;
      const d = (3 * ax * s + 2 * bx) * s + cx;
      s = Math.min(1, Math.max(0, s - x / (d || 1e-6)));
    }
    const ay = 1 - 3 * y2 + 3 * y1,
      by = 3 * y2 - 6 * y1,
      cy = 3 * y1;
    return ((ay * s + by) * s + cy) * s;
  };
  const ease = bez(0.45, 0.05, 0.2, 1);
  const sm = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

  type Strip = { el: HTMLElement; f: HTMLElement; b: HTMLElement; w: number };
  type Leaf = { k: number; el: HTMLElement; st: Strip[]; p: number; close?: () => void };
  type Turn = { leaf: Leaf; dir: number; p: number };

  let current: Book = BOOKS[CURRENT];
  let pages: Page[] = [];
  let L = 0,
    t = 0,
    W = 0,
    H = 0;
  let turn: Turn | null = null,
    queue: number[] = [],
    raf = 0,
    fwd: Leaf | null = null,
    bwd: Leaf | null = null,
    pend = 0,
    idleCbs: Array<() => void> = [],
    qspeed = 0.55;
  let drag: {
    x0: number;
    side: number;
    moved: boolean;
    dead?: boolean;
    pan?: boolean;
    hist: Array<[number, number]>;
    target: EventTarget | null;
  } | null = null;
  let busy = false;
  // On phones only one page fits: the spread pans between its left and right page.
  let narrowMode = false;
  let focus: "L" | "R" = "L";
  const setBusy = (v: boolean) => {
    busy = v;
    root.classList.toggle("busy", v);
  };

  const pageHTML = (i: number) => {
    if (i < 0 || i >= pages.length) return "";
    const p = pages[i];
    if (p.c.startsWith("cover"))
      return `<div class="pg ${p.c}">${coverHTML(current, p.c.includes("back"))}${
        p.c.includes("back") ? "" : `<img class="fmj" src="${A}/reader/cover-corners.webp" alt="">`
      }</div>`;
    return `<div class="pg ${p.c}">${p.h}</div>`;
  };
  const off = (k: number) => (k <= 0 ? -W / 2 : k >= L ? W / 2 : 0);
  const pos = (k: number, f: "L" | "R") =>
    off(k) + (narrowMode && k > 0 && k < L ? (f === "L" ? W / 2 : -W / 2) : 0);
  function panTo(f: "L" | "R") {
    focus = f;
    book.style.transition = reduce ? "none" : "transform .5s cubic-bezier(.45,.05,.2,1)";
    chrome();
  }
  function statics(li: number, ri: number) {
    sl.innerHTML = pageHTML(li);
    sr.innerHTML = pageHTML(ri);
  }
  function openness(v: number) {
    kase.style.opacity = String(v);
    block.style.opacity = String(v);
  }
  // Whole-pixel strips: nested 3D layers snap to pixels, so fractional widths drift.
  function makeLeaf(k: number, p: number, F = pageHTML(2 * k), B = pageHTML(2 * k + 1)): Leaf {
    const el = document.createElement("div");
    el.className = "leaf";
    const w = Math.floor(W / N);
    let parent: HTMLElement = el;
    const st: Strip[] = [];
    for (let i = 0; i < N; i++) {
      const wi = i < N - 1 ? w : W - w * (N - 1),
        x0 = i * w;
      const s = document.createElement("div");
      s.className = "st";
      s.style.width = `${wi}px`;
      s.style.left = `${i ? w : 0}px`;
      const fw = wi + (i < N - 1 ? 1 : 0);
      s.innerHTML = `<div class="face f" style="width:${fw}px"><div style="position:absolute;top:0;left:${-x0}px">${F}</div><div class="sh"></div></div><div class="face b" style="width:${fw}px"><div style="position:absolute;top:0;left:${-(W - x0 - wi)}px">${B}</div><div class="sh"></div></div>`;
      parent.appendChild(s);
      st.push({
        el: s,
        f: s.children[0].lastChild as HTMLElement,
        b: s.children[1].lastChild as HTMLElement,
        w: wi,
      });
      parent = s;
    }
    book.appendChild(el);
    const lf: Leaf = { k, el, st, p };
    rest(lf, p);
    return lf;
  }
  function rest(lf: Leaf, p: number) {
    lf.p = p;
    lf.el.style.zIndex = "3";
    lf.st.forEach((s, i) => {
      s.el.style.transform = `rotateY(${i === 0 && p === 1 ? -180 : 0}deg)`;
      s.f.style.opacity = "0";
      s.b.style.opacity = "0";
    });
  }
  const kill = (lf: Leaf | null) => lf?.el.remove();
  function chrome() {
    book.style.transform = `translateX(${pos(t, focus)}px)`;
    openness(t > 0 && t < L ? 1 : 0);
    castL.style.opacity = castR.style.opacity = "0";
    const lab =
      t === 0
        ? "Cover"
        : t === L
          ? "Back cover"
          : pages[2 * t - 1].label || pages[2 * t].label || "";
    const nums =
      t > 0 && t < L
        ? narrowMode
          ? `, Page ${focus === "L" ? 2 * t - 1 : 2 * t}`
          : `, Pages ${2 * t - 1}–${2 * t}`
        : "";
    whereEl.textContent = `“${current.year}” · ${lab}${nums}`;
    prevB.classList.toggle("off", t === 0);
    nextB.classList.toggle("off", t === L);
  }
  function setup() {
    clearTimeout(pend);
    kill(fwd);
    kill(bwd);
    fwd = bwd = null;
    if (!L) return;
    if (t < L) fwd = makeLeaf(t, 0);
    if (t > 0) bwd = makeLeaf(t - 1, 1);
    statics(2 * t - 3, 2 * t + 2);
    chrome();
  }
  function fill() {
    clearTimeout(pend);
    const tt = t;
    pend = window.setTimeout(() => {
      if (turn || t !== tt) return;
      if (!fwd && t < L) fwd = makeLeaf(t, 0);
      if (!bwd && t > 0) bwd = makeLeaf(t - 1, 1);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!turn && t === tt) statics(2 * t - 3, 2 * t + 2);
        }),
      );
    }, 40);
  }
  function ensure() {
    if ((fwd && bwd) || (!fwd && t >= L && bwd) || (!bwd && t <= 0 && fwd)) return;
    clearTimeout(pend);
    if (!fwd && t < L) fwd = makeLeaf(t, 0);
    if (!bwd && t > 0) bwd = makeLeaf(t - 1, 1);
    statics(2 * t - 3, 2 * t + 2);
  }
  function phi(s: number, p: number, dir: number) {
    const k = 0.5;
    return dir > 0
      ? 180 * sm(p * (1 + k) - k * (1 - s))
      : 180 * (1 - sm((1 - p) * (1 + k) - k * (1 - s)));
  }
  const CW = () => W * 0.32;
  function draw(p: number) {
    if (!turn) return;
    const { leaf, dir } = turn,
      { st, k } = leaf;
    let prev = 0,
      x = 0,
      maxX = 0,
      minX = 0,
      last = 0;
    for (let i = 0; i < N; i++) {
      const a = phi((i + 0.5) / N, p, dir),
        sn = Math.sin(a * RAD);
      st[i].el.style.transform = `rotateY(${(prev - a).toFixed(3)}deg)`;
      prev = a;
      st[i].f.style.opacity = (0.3 * sn).toFixed(3);
      st[i].b.style.opacity = (0.2 * sn).toFixed(3);
      x += st[i].w * Math.cos(a * RAD);
      if (x > maxX) maxX = x;
      if (x < minX) minX = x;
      last = a;
    }
    const x0 = pos(k, "R"),
      x1 = pos(k + 1, "L");
    // On a phone the closing leaf swings onto a cover that is already centred.
    const closingNarrow = narrowMode && !!leaf.close;
    const bx = closingNarrow ? off(0) : x0 + (x1 - x0) * p;
    book.style.transform = `translateX(${bx.toFixed(2)}px)`;
    if (closingNarrow) openness(0);
    else if (k === 0) openness(Math.min(1, p * 1.6));
    if (k === L - 1) openness(Math.min(1, (1 - p) * 1.6));
    const lift = Math.sin(Math.PI * p),
      c = CW();
    if (maxX > 1 && last < 150) {
      const s = Math.min((0.08 + 0.22 * lift) * W, W - maxX) / c;
      castR.style.transform = `translateX(${(W + maxX).toFixed(1)}px) scaleX(${s.toFixed(3)})`;
      castR.style.opacity = ((0.9 * (1 - maxX / W) + 0.2) * lift).toFixed(3);
      castL.style.opacity = "0";
    } else if (minX < -1) {
      const e = W + minX,
        s = Math.min((0.08 + 0.22 * lift) * W, e) / c;
      castL.style.transform = `translateX(${(e - c).toFixed(1)}px) scaleX(${s.toFixed(3)})`;
      castL.style.opacity = ((0.9 * (1 + minX / W) + 0.2) * lift).toFixed(3);
      castR.style.opacity = "0";
    } else castL.style.opacity = castR.style.opacity = "0";
  }
  function begin(dir: number) {
    if (turn || !L) return false;
    if ((dir > 0 && t >= L) || (dir < 0 && t <= 0)) return false;
    ensure();
    const leaf = dir > 0 ? fwd : bwd;
    if (!leaf) return false;
    leaf.el.style.zIndex = "4";
    turn = { leaf, dir, p: dir > 0 ? 0 : 1 };
    book.style.transition = "none";
    block.style.transition = kase.style.transition = "none";
    return true;
  }
  function end() {
    if (!turn) return;
    const { leaf, dir, p } = turn,
      done = dir > 0 ? p >= 1 : p <= 0;
    turn = null;
    block.style.transition = kase.style.transition = "";
    if (leaf.close) {
      kill(leaf);
      t = 0;
      setup();
      leaf.close();
      return;
    }
    if (done) {
      t += dir;
      focus = dir > 0 ? "L" : "R";
      if (dir > 0) {
        kill(bwd);
        bwd = leaf;
        rest(leaf, 1);
        fwd = null;
        statics(2 * t - 3, 2 * t);
      } else {
        kill(fwd);
        fwd = leaf;
        rest(leaf, 0);
        bwd = null;
        statics(2 * t - 1, 2 * t + 2);
      }
    } else rest(leaf, dir > 0 ? 0 : 1);
    chrome();
    if (queue.length) {
      go(queue.shift()!, queue.length ? qspeed : 0.75, true);
      return;
    }
    fill();
    const cbs = idleCbs;
    idleCbs = [];
    cbs.forEach((f) => f());
  }
  function tween(to: number, dur: number) {
    cancelAnimationFrame(raf);
    if (!turn) return;
    const from = turn.p,
      t0 = performance.now();
    const step = (now: number) => {
      if (!turn) return;
      const k = Math.min(1, (now - t0) / dur);
      turn.p = from + (to - from) * ease(k);
      draw(turn.p);
      if (k < 1) raf = requestAnimationFrame(step);
      else {
        turn.p = to;
        end();
      }
    };
    raf = requestAnimationFrame(step);
  }
  function go(dir: number, speed = 1, turnOnly = false) {
    if (!turnOnly && narrowMode && !turn && !drag && t > 0 && t < L) {
      if (dir > 0 && focus === "L") return panTo("R");
      if (dir < 0 && focus === "R") return panTo("L");
    }
    if (turn || drag) {
      if (queue.length < 3) queue.push(dir);
      return;
    }
    if (begin(dir) && turn) {
      draw((turn as Turn).p);
      tween(dir > 0 ? 1 : 0, DUR * speed);
    }
  }
  function jump(target: number, speed = 0.55) {
    queue = [];
    qspeed = speed;
    const d = Math.sign(target - t);
    for (let i = 0; i < Math.abs(target - t); i++) queue.push(d);
    if (queue.length) go(queue.shift()!, queue.length ? speed : 0.75, true);
  }
  const whenIdle = (f: () => void) => {
    if (!turn && !queue.length && !drag) f();
    else idleCbs.push(f);
  };

  on(book, "pointerdown", (e: PointerEvent) => {
    if (turn || busy) return;
    const r = book.getBoundingClientRect();
    drag = {
      x0: e.clientX,
      side: narrowMode ? (e.clientX > root.clientWidth / 2 ? 1 : -1) : e.clientX > r.left + W ? 1 : -1,
      moved: false,
      hist: [[e.clientX, performance.now()]],
      target: e.target,
    };
    try {
      book.setPointerCapture(e.pointerId);
    } catch {}
  });
  on(book, "pointermove", (e: PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.x0;
    drag.hist.push([e.clientX, performance.now()]);
    if (drag.hist.length > 6) drag.hist.shift();
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      if (narrowMode && t > 0 && t < L) {
        // Swiping on a phone: pan within the spread first, then turn.
        drag.side = dx < 0 ? 1 : -1;
        if ((drag.side > 0 && focus === "L") || (drag.side < 0 && focus === "R")) {
          drag.dead = true;
          drag.pan = true;
          return;
        }
      }
      if (!begin(drag.side)) drag.dead = true;
    }
    if (drag.moved && !drag.dead && turn) {
      const q = Math.min(1, Math.max(0, (drag.side > 0 ? -dx : dx) / (W * 1.6)));
      turn.p = drag.side > 0 ? q : 1 - q;
      draw(turn.p);
    }
  });
  const up = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.moved) {
      const j = (d.target as HTMLElement)?.closest?.("[data-jump]") as HTMLElement | null;
      if (j) {
        jump(Number(j.dataset.jump));
        return;
      }
      go(d.side);
      return;
    }
    if (d.pan) {
      go(d.side);
      return;
    }
    if (d.dead || !turn) {
      whenIdle(() => {});
      return;
    }
    const h = d.hist,
      v =
        h.length > 1
          ? (h[h.length - 1][0] - h[0][0]) / Math.max(1, h[h.length - 1][1] - h[0][1])
          : 0;
    const tr = turn as Turn;
    const prog = tr.dir > 0 ? tr.p : 1 - tr.p;
    const fling = tr.dir > 0 ? v < -0.45 : v > 0.45;
    const back = tr.dir > 0 ? v > 0.45 : v < -0.45;
    const complete = !back && (prog > 0.38 || fling);
    const to = tr.dir > 0 ? (complete ? 1 : 0) : complete ? 0 : 1;
    tween(to, reduce ? 1 : Math.max(260, DUR * 0.85 * Math.abs(to - tr.p)));
  };
  on(book, "pointerup", up);
  on(book, "pointercancel", up);

  /** Size the book like theirs: the case fills about 85% of the height. */
  function layout() {
    const vw = root.clientWidth,
      vh = root.clientHeight;
    const narrow = vw < 760 || vw / vh < 1.05;
    root.classList.toggle("narrow", narrow);
    if (narrow !== narrowMode) {
      narrowMode = narrow;
      W = 0;
    }
    // case width CW; one page is 0.4312 of it, measured from their textures
    const byH = (vh * (narrow ? 0.62 : 0.84)) / 0.6294;
    // Leave room for the round buttons on both sides, as theirs does.
    const btn = Math.min(82, Math.max(44, vh * 0.082));
    const byW = narrow ? vw * 0.96 : Math.min(vw * 0.8, vw - 2 * (vw * 0.055 + btn + 24));
    const cw = Math.min(byH, byW);
    // Even widths keep half a page on whole pixels, so resting pages stay crisp.
    const nW =
      2 *
      Math.floor(
        Math.max(120, narrow ? Math.min(vw * 0.92, (vh * 0.64) / 1.414) : cw * 0.4312) / 2,
      );
    if (nW === W) return;
    W = nW;
    H = Math.round(W * 1.414);
    root.style.setProperty("--W", `${W}px`);
    root.style.setProperty("--H", `${H}px`);
    castL.style.width = castR.style.width = `${CW()}px`;
    if (!turn && !busy && L) setup();
  }
  const ro = new ResizeObserver(() => layout());
  ro.observe(root);
  cleanups.push(() => ro.disconnect());

  function loadBook(b: Book) {
    current = b;
    pages = b.pages || [];
    L = pages.length / 2;
    t = 0;
    queue = [];
    setup();
  }

  /* ---------------- moving between views ---------------- */
  let tt = 0;
  function toast(s: string) {
    toastEl.textContent = s;
    toastEl.classList.add("on");
    root.classList.add("toasting");
    clearTimeout(tt);
    tt = window.setTimeout(() => {
      toastEl.classList.remove("on");
      root.classList.remove("toasting");
    }, 2400);
  }

  function fly(fromR: DOMRect, toR: DOMRect, opening: boolean, b: Book) {
    const big = opening ? toR : fromR,
      small = opening ? fromR : toR;
    const el = document.createElement("div");
    el.className = "fly";
    el.style.cssText = `left:${big.left}px;top:${big.top}px;width:${big.width}px;height:${big.height}px;--W:${big.width}px;--H:${big.height}px`;
    el.innerHTML = `<div class="pg cover">${coverHTML(b)}<img class="fmj" src="${A}/reader/cover-corners.webp" alt=""></div><span class="flabel" style="--lf:${(big.width * 0.0668).toFixed(1)}px"><img src="${A}/shelf/label.webp" alt=""><b>${b.year}</b></span>`;
    root.appendChild(el);
    // The shelf label rides along, showing only near the shelf end of the flight.
    (el.querySelector(".flabel") as HTMLElement).animate(
      opening ? [{ opacity: 1 }, { opacity: 0, offset: 0.3 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }],
      { duration: reduce ? 1 : 1050, fill: "forwards" },
    );
    const s = small.width / big.width,
      dx = small.left - big.left,
      dy = small.top - big.top;
    const inv = `translate(${dx}px,${dy}px) scale(${s})`;
    // Theirs lifts off the shelf at a tilt, then settles flat in front of you.
    const mid = `translate(${dx * 0.45}px,${dy * 0.45 - big.height * 0.12}px) scale(${((s + 1) / 2) * 1.04}) rotate(${opening ? -9 : 6}deg)`;
    const a = el.animate(
      opening
        ? [{ transform: inv }, { transform: mid, offset: 0.45 }, { transform: "none" }]
        : [{ transform: "none" }, { transform: mid, offset: 0.55 }, { transform: inv }],
      { duration: reduce ? 1 : 1050, easing: "cubic-bezier(.6,0,.2,1)", fill: "forwards" },
    );
    return a.finished.then(() => el);
  }

  async function openBook(i: number, toSpread = 1) {
    if (busy || view !== "shelf") return;
    const b = BOOKS[i],
      el = sbs()[i];
    if (!el) return;
    if (b.state !== "open") {
      el.classList.remove("shake");
      void el.offsetWidth;
      el.classList.add("shake");
      toast(
        b.state === "locked"
          ? `This one opens on January 1, ${b.year}.`
          : `Nothing written for ${b.year}. The books start in 2026.`,
      );
      return;
    }
    setBusy(true);
    sbs().forEach((c, j) => c.classList.toggle("cur", j === i));
    cur = i;
    W = 0;
    layout();
    loadBook(b);
    const body = el.querySelector(".cover") as HTMLElement;
    const fromR = body.getBoundingClientRect();
    reader.style.visibility = "hidden";
    setView("reader");
    // make the reader measurable, but keep it hidden until the flight lands
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    const toR = sr.getBoundingClientRect();
    reader.style.visibility = "";
    book.style.visibility = "hidden";
    el.style.visibility = "hidden";
    const flown = await fly(fromR, toR, true, b);
    book.style.visibility = "";
    room?.hideButtons();
    room?.stop();
    requestAnimationFrame(() => {
      flown.remove();
      el.style.visibility = "";
      setBusy(false);
      window.setTimeout(() => {
        if (disposed) return;
        if (toSpread > 1) jump(toSpread, 0.5);
        else go(1);
      }, 160);
    });
  }

  // Leaving the book: like theirs, every page folds shut in one motion while
  // the book drops away, then it lands back on the shelf.
  function closeBook() {
    if (busy || view !== "reader") return;
    setBusy(true);
    root.classList.add("closing");
    room?.hideButtons();
    queue = [];
    zoom.classList.remove("on");
    room?.start();
    const swung = new Promise<void>((r) => {
      if (t === 0) r();
      else whenIdle(() => shut(r));
    });
    swung.then(async () => {
      // The closed book lifts off the desk and goes back to its place on the shelf.
      const fromR = sr.getBoundingClientRect();
      const el = sbs()[cur];
      centerBook(cur, "auto");
      el.style.visibility = "hidden";
      setView("shelf");
      book.style.visibility = "hidden";
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const toR = (el.querySelector(".cover") as HTMLElement).getBoundingClientRect();
      const flown = await fly(fromR, toR, false, current);
      el.style.visibility = "";
      requestAnimationFrame(() => {
        flown.remove();
        book.style.visibility = "";
        root.classList.remove("closing");
        if (room) room.hold = false;
        setBusy(false);
      });
    });
  }
  // Close in one motion: the whole left half swings over as a single leaf with the cover on its face.
  function shut(cb: () => void) {
    if (t === 0) return cb();
    clearTimeout(pend);
    kill(fwd);
    kill(bwd);
    fwd = bwd = null;
    const leaf = makeLeaf(0, 1, pageHTML(0), pageHTML(2 * t - 1));
    leaf.close = cb;
    leaf.el.style.zIndex = "4";
    sl.innerHTML = "";
    turn = { leaf, dir: -1, p: 1 };
    block.style.transition = kase.style.transition = "none";
    draw(1);
    tween(0, reduce ? 1 : 560);
  }

  /* ---------------- wiring ---------------- */
  on(rack, "click", (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest(".sb") as HTMLElement | null;
    if (!b) return;
    const i = Number(b.dataset.i);
    // A book off to the side comes to the middle first; the middle one opens.
    if (i !== cur) pick(i);
    else openBook(i);
  });
  on(ticket, "click", () => goShelf());
  on(paimonHit, "click", () => goShelf());
  on(paimonHit, "pointerenter", () => room?.setHover(true));
  on(paimonHit, "pointerleave", () => room?.setHover(false));
  on(paimonHit, "focus", () => room?.setHover(true));
  on(paimonHit, "blur", () => room?.setHover(false));
  on(cont, "click", () => {
    // Continue: open this year's book at its latest month, as theirs reopens where you left off.
    const b = BOOKS[CURRENT];
    const last = b.pages ? b.pages.length / 2 - 1 : 1;
    openBook(CURRENT, last);
  });
  on($(".to-home"), "click", goHome);
  on($(".rb.back"), "click", closeBook);
  on(prevB, "click", () => go(-1));
  on(nextB, "click", () => go(1));
  on($(".rb.zoom"), "click", () => {
    zin.innerHTML = [2 * t - 1, 2 * t]
      .filter((i) => i >= 0 && i < pages.length)
      .map((i) => `<div class="z">${pageHTML(i)}</div>`)
      .join("");
    zoom.classList.add("on");
    ($(".rb.zclose") as HTMLElement).focus();
  });
  on($(".rb.zclose"), "click", () => zoom.classList.remove("on"));
  const pick = (n: number) => {
    n = Math.max(0, Math.min(BOOKS.length - 1, n));
    if (n === cur) return;
    cur = n;
    sbs().forEach((c, j) => c.classList.toggle("cur", j === n));
    centerBook(n);
  };
  // Swiping or scrolling the shelf selects whichever book ends up in the middle.
  let settle = 0;
  on(
    rack,
    "scroll",
    () => {
      clearTimeout(settle);
      settle = window.setTimeout(() => {
        const mid = rack.scrollLeft + rack.clientWidth / 2;
        let best = cur,
          bestD = Infinity;
        sbs().forEach((b, j) => {
          const w = b.parentElement!;
          const d = Math.abs(w.offsetLeft + w.offsetWidth / 2 - mid);
          if (d < bestD) {
            bestD = d;
            best = j;
          }
        });
        if (best !== cur) {
          cur = best;
          sbs().forEach((c, j) => c.classList.toggle("cur", j === best));
        }
      }, 140);
    },
    { passive: true },
  );
  // A mouse wheel scrolls the shelf sideways.
  on(
    rack,
    "wheel",
    (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      rack.scrollBy({ left: e.deltaY });
    },
    { passive: false },
  );
  on(window, "keydown", (e: KeyboardEvent) => {
    if (zoom.classList.contains("on")) {
      if (e.key === "Escape") zoom.classList.remove("on");
      return;
    }
    if (view === "reader") {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "Escape") closeBook();
    } else if (view === "shelf") {
      if (e.key === "Escape") goHome();
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        pick(cur + (e.key === "ArrowRight" ? 1 : -1));
        sbs()[cur].focus({ preventScroll: true });
      }
    }
  });
  // Pause the room when the tab is hidden or the reader covers it.
  on(document, "visibilitychange", () => {
    if (!room) return;
    if (document.hidden || view === "reader") room.stop();
    else room.start();
  });

  pages = current.pages || [];
  L = pages.length / 2;
  layout();
  loadBook(current);

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    clearTimeout(pend);
    clearTimeout(tt);
    clearTimeout(settle);
    cleanups.forEach((f) => f());
    roomReady.then(() => (room as Room | null)?.dispose());
    root.innerHTML = "";
    delete document.body.dataset.bookView;
  };
}

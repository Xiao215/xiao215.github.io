# xiao215.github.io

Personal website for Xiao Zhang, live at https://xiao215.github.io.

## Stack

- Next.js App Router (static export)
- TypeScript
- Tailwind CSS
- spine-webgl for the HoYoverse Spine figures and event scenes
- A hand-written 2D canvas for the travel globe

## Commands

```bash
npm run dev
npm run lint
npm run build
```

`npm run build` writes the static site to `out/`, which the GitHub Pages
workflow in `.github/workflows/nextjs.yml` deploys on every push to `main`.

## Layout

- `src/app/` – routes (`/`, `/resume`, `/travel`, `/sport`, `/book`, `/scenes/*`, 404)
- `src/app/scenes/scene-kit.tsx` – the tap target, sound, nav and caption every scene shares
- `src/components/` – UI, the figures, the globe, the book and the slime playdate
- `src/components/hoyo/` – the player for the exported HoYoverse event scenes (see its README)
- `src/components/spine-figure.tsx`, `spine-stage.ts` – the Spine figures; every figure on a page shares one WebGL context
- `src/lib/toy-physics.ts` – throwable-ball physics for the sport page
- `src/lib/site-data.ts` – contact links, resumes, work, research, projects
- `src/lib/travel-data.ts` – cities and routes shown on the globe
- `src/lib/palette.ts` – the accent colours for canvas and SVG code
- `public/assets/` – images and decorations; `public/figures/`, `public/hoyo/` – Spine rigs and scenes

// Generated from the scene graph in HoYoverse's "Teyvat in a Nutshell" bundle.
// Positions are projected for their camera (z = 1920, 31.4° fov), so the plane at
// z = 0 maps 1:1 to a frame 1080 units tall, centred on the origin with y up.
// f is each layer's depth factor: panning the camera by p moves a layer by p * f.

export type SceneImage = { id: string; tex: string; g: "home" | "room" | "fixed"; x: number; y: number; w: number; h: number; f: number; blend: "normal" | "multiply" | "light" };
export type SceneRig = { id: string; rig: string; g: "home" | "room" | "fixed"; x: number; y: number; s: number; f: number };
export type SceneItem = SceneImage | SceneRig;

/** Back to front. */
export const SCENE: SceneItem[] = [
  {id: "index_bg", tex: "index_bg", g: "home", x: 6.59, y: -22.86, w: 2766.8, h: 1457.18, f: 0.49702, blend: "normal"},
  {id: "index_img_c", tex: "index_img_c", g: "home", x: 625.54, y: 129.23, w: 339.17, h: 352.91, f: 0.50262, blend: "normal"},
  {id: "index_img_b", tex: "index_img_b", g: "home", x: 975.45, y: 197.49, w: 257.6, h: 212.95, f: 0.50262, blend: "normal"},
  {id: "index_img_a", tex: "index_img_a", g: "home", x: 4.29, y: 22.33, w: 795.13, h: 592.48, f: 0.50262, blend: "normal"},
  {id: "room_bg", tex: "room_bg", g: "room", x: -2227.29, y: 61.77, w: 3285.42, h: 1615.35, f: 0.57834, blend: "normal"},
  {id: "index_shugui", tex: "index_shugui", g: "home", x: -908.86, y: -34.09, w: 798.27, h: 981.2, f: 0.59916, blend: "normal"},
  {id: "index_chuanglian", rig: "index_chuanglian", g: "home", x: -1095.33, y: 94.32, s: 0.83105, f: 0.60085},
  {id: "index_light", tex: "index_light", g: "home", x: 165.33, y: 0.0, w: 1985.67, h: 1094.34, f: 0.64556, blend: "light"},
  {id: "room_qj_g", tex: "room_qj_g", g: "room", x: -2038.34, y: -404.34, w: 271.47, h: 349.14, f: 0.64845, blend: "normal"},
  {id: "index_qj_d", tex: "index_qj_d", g: "home", x: 1092.86, y: -299.3, w: 464.18, h: 605.12, f: 0.66025, blend: "normal"},
  {id: "room_qj_d", tex: "room_qj_d", g: "room", x: -1417.76, y: -341.15, w: 464.09, h: 470.6, f: 0.66081, blend: "normal"},
  {id: "room_qj_f", tex: "room_qj_f", g: "room", x: -3467.5, y: -215.27, w: 188.0, h: 721.91, f: 0.66195, blend: "normal"},
  {id: "index_qj_a", tex: "index_qj_a", g: "home", x: -684.05, y: -164.64, w: 186.89, h: 758.08, f: 0.67911, blend: "normal"},
  {id: "index_qj_ab", rig: "index_qj_ab", g: "home", x: -766.83, y: 66.33, s: 0.8089, f: 0.67965},
  {id: "room_qj_e", tex: "room_qj_e", g: "room", x: -3445.34, y: -323.49, w: 456.42, h: 486.84, f: 0.7087, blend: "normal"},
  {id: "room_qj_b2", rig: "room_qj_b2", g: "room", x: -3526.57, y: -82.44, s: 0.80036, f: 0.71001},
  {id: "room_qj_a", tex: "room_qj_a", g: "room", x: -1473.79, y: -427.0, w: 455.36, h: 277.21, f: 0.71527, blend: "normal"},
  {id: "index_qj_e", tex: "index_qj_e", g: "home", x: 670.48, y: -351.58, w: 454.43, h: 634.6, f: 0.72111, blend: "normal"},
  {id: "index_qj_c", tex: "index_qj_c", g: "home", x: -484.21, y: -207.06, w: 453.94, h: 688.08, f: 0.72413, blend: "normal"},
  {id: "index_qj_cb", tex: "index_qj_cb", g: "home", x: -571.65, y: -127.39, w: 146.5, h: 181.53, f: 0.72489, blend: "normal"},
  {id: "room_qj_c", tex: "room_qj_c", g: "room", x: -2215.63, y: -329.53, w: 448.82, h: 455.91, f: 0.75608, blend: "normal"},
  {id: "index_book", rig: "index_book", g: "home", x: 342.59, y: -322.95, s: 0.78575, f: 0.76194},
  {id: "main_paimeng", rig: "main_paimeng", g: "home", x: 51.2, y: -102.81, s: 0.77203, f: 0.81076},
  {id: "room_top_yy", tex: "room_top_yy", g: "fixed", x: 0.0, y: 0.0, w: 2618.7, h: 1080.0, f: 1.0, blend: "multiply"},
  {id: "room_bg_yy", tex: "room_bg_yy", g: "fixed", x: 0.0, y: 0.0, w: 2500.0, h: 1080.0, f: 1.0, blend: "normal"},
];

/** How far the camera travels from the room with Paimon to the bookshelf room. */
export const PAN = 3900;

/** Fixed buttons, in frame units. */
export const HOME_BUTTON = { x: -516.5, y: -324 };
export const ROOM_BUTTON = { x: -742, y: -360.5 };
/** Paimon's red marker hangs off her rig at this offset, at half scale. */
export const MARKER = { x: -176, y: 262, s: 0.5 };

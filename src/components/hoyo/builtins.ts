// One line per supported shader or modifier. To add one, write a file under
// materials/ or modifiers/ and register it here (see README.md).

import { createBasic } from "./materials/basic";
import { createBezierParticle } from "./materials/bezier-particle";
import { createCache2Shadow } from "./materials/cache-2shadow";
import { createCacheDisplay } from "./materials/cache-display";
import { createNoiseContainer } from "./materials/noise-container";
import { createSpine } from "./materials/spine";
import { createSpineWithNoise } from "./materials/spine-with-noise";
import { createStartBilingbiling } from "./materials/start-bilingbiling";
import { createCacheContainer } from "./modifiers/cache-container";
import { createMovieclip } from "./modifiers/movieclip";
import { createNoiseContainer as createNoiseContainerModifier } from "./modifiers/noise-container";
import { createWiggle } from "./modifiers/wiggle-roty-posxz";
import { registerMaterial, registerModifier } from "./registry";

registerMaterial("BASIC", createBasic);
registerMaterial("SPINE", createSpine);
registerMaterial("BEZIER_PARTICLE", createBezierParticle);
registerMaterial("NOISE_CONTAINER", createNoiseContainer);
registerMaterial("SPINE_WITH_NOISE", createSpineWithNoise);
registerMaterial("CACHE_DISPLAY", createCacheDisplay);
registerMaterial("CACHE_2shadow", createCache2Shadow);
registerMaterial("start_bilingbiling", createStartBilingbiling);

registerModifier("wiggle_roty_posxz", createWiggle);
registerModifier("noiseContainer", createNoiseContainerModifier);
registerModifier("cacheContainer", createCacheContainer);
registerModifier("movieclip", createMovieclip);

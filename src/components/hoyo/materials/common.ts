// GLSL shared by the event's BASIC and SPINE fragment shaders, copied from
// their bundle. Each expects `varying vec3 vPosition` when USE_GRADIENT != 0.

/** BLEND_MODE 1..5: mix/add/subtract/multiply/difference with blendColor. */
export const TINT_GLSL = /* glsl */ `
#if BLEND_MODE != 0
  uniform vec3 blendColor;
  uniform float blendIntensity;
#endif
void applyTint(inout vec4 c) {
  #if BLEND_MODE == 1
    c.rgb = mix(c.rgb, blendColor, blendIntensity);
  #elif BLEND_MODE == 2
    c.rgb += blendColor * blendIntensity;
  #elif BLEND_MODE == 3
    c.rgb -= blendColor * blendIntensity;
  #elif BLEND_MODE == 4
    c.rgb *= blendColor * blendIntensity;
  #elif BLEND_MODE == 5
    c.rgb = mix(c.rgb, blendColor - c.rgb, blendIntensity);
  #endif
}
`;

/** USE_GRADIENT: gradient = (angle in degrees, range, offset) over local xy. */
export const GRADIENT_GLSL = /* glsl */ `
#if USE_GRADIENT != 0
  varying vec3 vPosition;
  uniform vec3 gradient;
#endif
void applyGradient(inout vec4 c) {
  #if USE_GRADIENT != 0
    float gradientsRadian = (gradient.x - 90.) / 180. * 3.1415926;
    vec2 gradientsDirection = vec2(cos(gradientsRadian), sin(gradientsRadian));
    float c_gradientsRange = max(gradient.y, 1e-5);
    vec2 gradientsBounds = (vPosition.xy - gradient.z) / c_gradientsRange;
    float gradientsDot = dot(gradientsDirection, gradientsBounds) + .5;
    c.a *= pow(min(1., max(0., gradientsDot)), 2.);
  #endif
}
`;

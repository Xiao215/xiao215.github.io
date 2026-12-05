// BEZIER_PARTICLE: the event's GPU particles (vertex shader m38986, fragment
// m3069), ported as is. Each particle is a 1x1 quad; the event instances a
// PlaneGeometry `count` times with random posFract/id attributes, which we
// expand into one static buffer instead (works on WebGL1 without extensions).

import { applyBlending, applyDepth, Program, type Defines } from "../gl";
import type { DrawContext, HoyoContext, Renderable, SceneNodeLike } from "../types";

const VERT = /* glsl */ `
#define PI 3.1415926535
#define TWO_PI 6.283185307

attribute vec3 position;
attribute vec2 uv;
attribute float posFract;
attribute float id;

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 cameraPosition;

uniform vec3 startMin;
uniform vec3 startMax;
uniform vec3 endMin;
uniform vec3 endMax;
uniform vec2 speed;
uniform vec2 size;
uniform vec2 alpha;
uniform float lifeCurve;
uniform float time;
uniform float imgNum;
uniform float seed;

float hash11(float val) {
  return fract(sin((val+seed)*12345.67)*753.5453123);
}
vec2 hash12(float val){
  vec3 rnd = fract(vec3(val + seed) * vec3(.1031, .1030, .0973));
  rnd += dot(rnd, rnd.yzx + 33.33);
  return fract((rnd.xx+rnd.yz)*rnd.zy);
}
vec3 hash13(float val){
  vec3 rnd = fract((val + seed) * vec3(5.3983, 5.4427, 6.9371));
  rnd += dot(rnd.zxy, rnd.xyz + vec3(21.5351, 14.3137, 15.3219));
  return fract(vec3(rnd.x * rnd.y * 95.4337, rnd.y * rnd.z * 97.597, rnd.z * rnd.x * 93.8365));
}

#if LOOP_COUNT > 0
  uniform float startTime;
#endif

#if USE_BEZIER == 1
  uniform vec3 ctrMin;
  uniform vec3 ctrMax;
  vec3 calcBezier(vec3 a, vec3 b, vec3 c, float t){
    float s = 1.-t;
    return s*s*a + 2.*s*t*b + t*t*c;
  }
#endif

#if USE_WIGGLE > 0
  uniform vec3 freqMin;
  uniform vec3 freqMax;
  uniform vec3 ampMin;
  uniform vec3 ampMax;
  uniform vec3 delayMin;
  uniform vec3 delayMax;
  vec3 calcWiggle(vec3 freq, vec3 amp, vec3 delay, float timeValue){
    vec3 value = vec3(0.);
    vec3 nowAmp = vec3(1.);
    float baseFreq = 1. / (2. - 1. / pow(2., float(USE_WIGGLE)));
    float nowFreq = baseFreq;
    vec3 ampCount = vec3(0.);
    for (int i = 0; i < USE_WIGGLE; i++) {
      value += nowAmp * sin(timeValue * nowFreq * TWO_PI / freq + delay);
      nowFreq = baseFreq * pow(2., float(i + 1));
      ampCount += nowAmp;
      nowAmp *= .5;
    }
    return value / ampCount * amp;
  }
#endif

#if USE_ROTATE != 0
uniform vec3 rotMin;
uniform vec3 rotMax;
vec3 rotSpeed;
vec3 calcRotate( vec3 shape, vec3 speed, float timeValue ){
  vec3 r = speed * timeValue;
  float a = sin(r.x); float b = cos(r.x);
  float c = sin(r.y); float d = cos(r.y);
  float e = sin(r.z); float f = cos(r.z);
  float ac = a*c;
  float bc = b*c;
  mat3 rota = mat3( d*f,d*e,-c,ac*f-b*e,ac*e+b*f,a*d,bc*f+a*e,bc*e-a*f,b*d);
  return rota*shape;
}
#endif

#if FOLLOW_PATH == 1
mat3 lookAtNormal(vec3 origin, vec3 target) {
  vec3 ww = normalize(target - origin);
  vec3 rr = vec3(0., sign(ww.x), 0.0);
  vec3 uu = normalize(cross(ww, rr));
  vec3 vv = normalize(cross(uu, ww));
  return -mat3(ww, vv, uu);
}
#elif FOLLOW_PATH == 2
uniform float tailLen;
vec3 lookAtLine(vec3 top, vec3 bottom, vec3 shape){
  vec3 A = cameraPosition - bottom;
  vec3 B = top - bottom;
  vec3 C = normalize(cross(A, B));
  vec3 newPosition = mix(top, bottom, uv.y);
  newPosition += shape.x * C;
  return newPosition;
}
#endif

#if USE_BLINK > 0
uniform vec3 blink;
float calcBlink(float x,float  y,float z,float w){
  return smoothstep(x-z, x+z, w)*smoothstep(y+z, y-z, w);
}
#endif

#if USE_GRAVITY == 1
uniform vec3 gravityMin;
uniform vec3 gravityMax;
vec3 gravity;
#endif

#if USE_SCALE == 1
uniform vec2 scale;
#endif

varying vec2 vUv;
varying float vOpacity;

vec3 startPnt;
#if USE_BEZIER == 1
vec3 controlPnt;
#endif
vec3 endPnt;

#if USE_WIGGLE > 0
vec3 wiggleFreq;
vec3 wiggleAmp;
vec3 wiggleDelay;
#endif

float newSize;
float snowOpacity;

void initValue(float cycleCount){
  startPnt = mix(startMin,startMax,hash13(id+cycleCount));
  endPnt = mix(endMin,endMax,hash13(id+cycleCount+1.));
  #if DELTA_OFFSET == 1
    endPnt += startPnt;
  #endif
  #if USE_BEZIER == 1
    controlPnt = mix(ctrMin,ctrMax,hash13(id+cycleCount+2.));
    #if DELTA_OFFSET == 1
      controlPnt += startPnt;
    #endif
  #endif
  #if USE_WIGGLE > 0
    wiggleFreq = mix(freqMin,freqMax,hash13(id+cycleCount+3.));
    wiggleAmp = mix(ampMin,ampMax,hash13(id+cycleCount+4.));
    wiggleDelay = mix(delayMin,delayMax,hash13(id+cycleCount+5.));
  #endif
  #if USE_ROTATE != 0
    rotSpeed = mix(rotMin,rotMax,hash13(id+cycleCount+6.));
  #endif
  #if USE_GRAVITY == 1
    gravity = mix(gravityMin,gravityMax,hash13(id+cycleCount+7.));
  #endif
  snowOpacity =  mix(alpha.x,alpha.y,hash11(id+cycleCount+8.));
}

vec3 calcOffsetByTime(float timeValue,float delta){
  float life = pow(fract(timeValue)+delta, lifeCurve);
  #if USE_BEZIER == 0
    vec3 offset = startPnt;
  #elif USE_BEZIER == 1
    vec3 offset = calcBezier(startPnt, controlPnt, endPnt, life);
  #else
    vec3 offset = mix(startPnt, endPnt, life);
  #endif
  #if USE_GRAVITY == 1
    offset = mix(offset, endPnt+gravity,life);
  #endif
  #if USE_WIGGLE > 0
    offset += calcWiggle(wiggleFreq, wiggleAmp, wiggleDelay, timeValue+delta);
  #endif
  return offset;
}

void main() {
  float sizeRnd = hash11(id+6.);
  newSize = mix(size.x,size.y,sizeRnd);
  #if FOLLOW_SIZE == 1
  float newSpeed = mix(speed.x,speed.y,sizeRnd);
  #else
  float newSpeed = mix(speed.x,speed.y,hash11(id+7.));
  #endif

  #if LOOP_COUNT > 0
    float wholeLife = ((time-startTime) * newSpeed + posFract)-1.;
    float life = wholeLife;
    if(life>=0.&&life<float(LOOP_COUNT)){
      life = fract(life);
    }else{
      life = clamp(life,0.,1.);
    }
    float cycleCount = floor(wholeLife);
  #else
    float wholeLife = (time * newSpeed + posFract);
    float life = fract(wholeLife);
    #if LOOP_COUNT == -1
      float cycleCount = 0.;
    #else
      float cycleCount = floor(wholeLife);
    #endif
  #endif

  initValue(cycleCount);

  #if MULTI_IMGS == 1
    float imgRnd = hash11(id+cycleCount+9.);
    vUv = vec2((uv.x+floor(imgRnd*imgNum))/imgNum,uv.y);
  #else
    vUv = uv;
  #endif

  vOpacity = snowOpacity;

  #if USE_FADE > 0
    vOpacity *= smoothstep(0.,.2, sin(life*PI));
  #endif

  #if USE_BLINK > 0
    vec2 blinkRnd = hash12(id+cycleCount+10.);
    vOpacity *= mix(blink.x,blink.y,calcBlink(.1, .5, .2, sin(time*blink.z*(.5+.5*blinkRnd.x)+blinkRnd.y*TWO_PI)*.5+.5));
  #endif

  vec3 scalePos = position * newSize;

  #if USE_SCALE == 1
    scalePos *= mix(scale.x,scale.y,life);
  #endif

  #if USE_BLINK == 2
    scalePos *= vOpacity;
  #endif

  vec3 offset = calcOffsetByTime(wholeLife,0.);
  #if FOLLOW_PATH == 1
    vec3 offsetNext = calcOffsetByTime(wholeLife,.01);
    offset += lookAtNormal(offsetNext, offset)*scalePos;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(offset, 1.0);
  #elif FOLLOW_PATH == 2
    vec3 offsetNext = calcOffsetByTime(wholeLife,.01*tailLen);
    offset = lookAtLine(offsetNext, offset, scalePos);
    gl_Position = projectionMatrix * viewMatrix * vec4(offset, 1.0);
  #else
    #if USE_ROTATE == 1
      scalePos = calcRotate(scalePos, rotSpeed, wholeLife);
    #elif USE_ROTATE == 2
      scalePos = calcRotate(scalePos, rotSpeed, 1.);
    #endif
    #if USE_SPRITE == 1
      vec4 mvPosition = modelViewMatrix * vec4(offset, 1.0);
      mvPosition.xyz += scalePos;
      gl_Position = projectionMatrix * mvPosition;
    #else
      offset += scalePos;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(offset, 1.0);
    #endif
  #endif
}
`;

const FRAG = /* glsl */ `
uniform sampler2D diffuse;
uniform float opacity;
varying vec2 vUv;
varying float vOpacity;
void main() {
  // three.js flips images on upload; we do not, so flip v here.
  vec4 color = texture2D(diffuse, vec2(vUv.x, 1.0 - vUv.y));
  color.a *= vOpacity * opacity;
  gl_FragColor = color;
}
`;

const SKIP = new Set(["diffuse", "time"]);

export function createBezierParticle(ctx: HoyoContext, node: SceneNodeLike): Renderable | null {
  const gl = ctx.gl;
  const mat = node.material!;
  const plugin = (node.spec.userData?.pluginData ?? {}) as { count?: number; isEquality?: boolean; shape?: string };
  const count = Math.max(1, Math.min(10000, plugin.count ?? 100));
  if (plugin.shape) console.warn(`hoyo: particle shape "${plugin.shape}" on ${node.name} is drawn as a plain quad`);
  const defines: Defines = {
    DELTA_OFFSET: 0,
    USE_BEZIER: 2,
    USE_WIGGLE: 0,
    FOLLOW_PATH: 0,
    FOLLOW_SIZE: 0,
    USE_ROTATE: 0,
    USE_FADE: 0,
    USE_BLINK: 0,
    USE_GRAVITY: 0,
    USE_SCALE: 0,
    USE_SPRITE: 0,
    MULTI_IMGS: 0,
    LOOP_COUNT: 0,
    ...mat.defines,
  };
  const program = new Program(gl, VERT, FRAG, defines);
  const startTime = ctx.random();

  // PlaneGeometry(1, 1): vertices TL, TR, BL, BR; faces (0,2,1), (2,3,1).
  const QP = [-0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0];
  const QU = [0, 1, 1, 1, 0, 0, 1, 0];
  const pos = new Float32Array(count * 12);
  const uv = new Float32Array(count * 8);
  const fract = new Float32Array(count * 4);
  const ids = new Float32Array(count * 4);
  const index = new Uint16Array(count * 6);
  for (let i = 0; i < count; i++) {
    const pf = plugin.isEquality ? i / count : ctx.random();
    const id = ctx.random();
    pos.set(QP, i * 12);
    uv.set(QU, i * 8);
    for (let k = 0; k < 4; k++) {
      fract[i * 4 + k] = pf;
      ids[i * 4 + k] = id;
    }
    const b = i * 4;
    index.set([b, b + 2, b + 1, b + 2, b + 3, b + 1], i * 6);
  }
  const buffers = [
    ["position", pos, 3],
    ["uv", uv, 2],
    ["posFract", fract, 1],
    ["id", ids, 1],
  ].map(([name, data, size]) => {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data as Float32Array, gl.STATIC_DRAW);
    return { name: name as string, buf, size: size as number };
  });
  const idxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);

  return {
    draw(n: SceneNodeLike, frame: DrawContext) {
      const m = n.material!;
      const u = m.uniforms;
      const tex = ctx.textures.get(String(u.diffuse?.value ?? ""));
      if (!tex) return;
      program.use();
      program.set("projectionMatrix", frame.projection);
      program.set("modelViewMatrix", frame.modelView);
      program.set("viewMatrix", frame.view);
      program.set("cameraPosition", frame.cameraPosition);
      // "time" is a global uniform in the event (seconds, wraps at 1e4).
      program.set("time", u.time?.value === "time" || u.time === undefined ? frame.time : u.time.value);
      program.set("startTime", startTime);
      for (const key in u) if (!SKIP.has(key)) program.set(key, u[key].value);
      tex.bind(0);
      program.setInt("diffuse", 0);
      applyBlending(gl, m.blending);
      applyDepth(gl, m.depthTest, m.depthWrite);
      const locs: number[] = [];
      for (const b of buffers) {
        const loc = program.attrib(b.name);
        if (loc < 0) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, b.size, gl.FLOAT, false, 0, 0);
        locs.push(loc);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
      for (const l of locs) gl.disableVertexAttribArray(l);
    },
    dispose() {
      program.dispose();
      for (const b of buffers) gl.deleteBuffer(b.buf);
      gl.deleteBuffer(idxBuf);
    },
  };
}

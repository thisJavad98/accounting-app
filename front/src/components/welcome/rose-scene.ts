import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Float32BufferAttribute, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, OrthographicCamera, PlaneGeometry, Points, Scene, ShaderMaterial,
  WebGLRenderer,
} from "three";
import { flower } from "./flower";

const words = [
  "I love you", "دوستت دارم", "Te amo", "Je t’aime", "Ich liebe dich", "愛してる",
  "Я люблю тебя", "أحبك", "Seni seviyorum", "Ti amo", "Ես սիրում եմ քեզ", "Kocham cię",
  "Te quiero", "사랑해", "Szeretlek", "我爱你", "Eu te amo", "Të dua",
  "Ik hou van jou", "Miluji tě", "Seni sevaman", "Jeg elsker dig", "Σε αγαπώ", "Mi amas vin",
];

function wordAtlas() {
  const atlas = document.createElement("canvas");
  atlas.width = 1024;
  atlas.height = 512;
  const ctx = atlas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "34px Arial, sans-serif";
  words.forEach((word, i) => {
    ctx.fillText(word, 128 + i % 4 * 256, 32 + Math.floor(i / 4) * 64, 252);
  });
  return new CanvasTexture(atlas);
}

// Project both ends of each phrase in 3D, keeping the glyphs upright on the
// rotating heart and aligning their baselines to the curved petals as it folds.
const vertexShader = `
  attribute vec3 fromPoint, toPoint, tint, heart;
  attribute vec4 seed;
  uniform float time;
  varying vec2 tex;
  varying vec4 ink;

  mat2 turn(float a) {
    return mat2(cos(a), sin(a), -sin(a), cos(a));
  }

  vec3 bloom(vec3 point, float open, float stem) {
    float full = smoothstep(8.3, 12.4, time);
    float elevation = full * .84;
    if (stem < .5) {
      float radius = length(point.xz);
      vec3 bud = vec3(point.x * .25, -radius * .72 + point.y * .24, point.z * .25);
      point = mix(bud, point, open);
      point.xz = turn(time * .095 + 1.8 * (1. - open)) * point.xz;
      point.yz = turn(elevation) * point.yz;
    } else {
      point.xz = turn(.16 * sin(time * .5)) * point.xz;
      point.y *= .97 - full * .12;
    }
    point.y += 258. + full * 86.;
    return point;
  }

  void main() {
    float stem = seed.w;
    float fold = smoothstep(4.87 + seed.x * .55, 6.85 + seed.x * .6, time);
    float open = smoothstep(7.55 + seed.y * .42, 10.8 + seed.y * .85, time);
    float scatter = 1. - smoothstep(.1, 1.92 + seed.y * .28, time);
    float beat = sin(13. * time) * smoothstep(1.8, 3., time);
    vec3 p = heart * (1. + .037 * beat);
    p.xz = turn(6.283185 * smoothstep(2.53, 4.6, time) + .13 * sin(time * 2.)) * p.xz;
    p.xy += vec2(seed.x - .5, seed.y - .5) * vec2(520., 370.) * scatter;
    p.y += 300.;
    float z = smoothstep(-105., 100., p.z);
    vec3 a = bloom(fromPoint, open, stem);
    vec3 b = bloom(toPoint, open, stem);
    vec3 center = mix(p, .5 * (a + b), fold);
    center.xz = turn(6.283185 * fold) * center.xz;
    vec2 axis = b.xy - a.xy;
    float angle = atan(axis.y, axis.x);
    float h = mix(13. + 2. * z, clamp(length(axis) * .21, 2.6, 4.6), fold);
    float w = mix(53. + z * 6., length(axis) * 1.24, fold);
    vec2 offset = turn(mix(scatter * (seed.x - .5), angle, fold)) * (position.xy * vec2(w, -h));
    vec2 pos = center.xy + offset;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos.x, 425. - pos.y, center.z, 1.);
    tex = (vec2(mod(seed.z, 4.), 7. - floor(seed.z / 4.)) + uv) / vec2(4., 8.);
    float mainWord = 1. - step(.5, mod(float(gl_InstanceID), 5.));
    float alpha = mix(.08 + .72 * z, .12, scatter) * mainWord + .042 * scatter;
    float density = mix(.45, .67, open);
    if (stem > .5) density = .89 * (1. - smoothstep(400., 815., center.y));
    float visibility = mix(alpha, density, fold);
    vec3 color = mix(vec3(1., .48 + .19 * z, .84), tint, fold);
    ink = vec4(color, visibility);
  }
`;

function textMesh(time: { value: number }, atlas: CanvasTexture) {
  const geometry = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(1, 1);
  geometry.index = quad.index;
  geometry.attributes = quad.attributes;
  const strands = flower();
  const starts: number[] = [], ends: number[] = [], tints: number[] = [];
  const hearts: number[] = [], seeds: number[] = [];
  strands.forEach(({ start, end, color, stem }, i) => {
    starts.push(...start.toArray());
    ends.push(...end.toArray());
    tints.push(...color);
    // Fibonacci sampling spreads the text over a rounded, two-lobed surface.
    const y = 2 * (i + 0.5) / strands.length - 1;
    const theta = Math.floor(i / 5) * 2.399963 + i % 5;
    const r = Math.sqrt(1 - y * y);
    const x = r * Math.cos(theta) * (1 - y * 0.42);
    hearts.push(160 * x, 140 * y - 107 * Math.pow(Math.abs(x), 0.66) + 47, 103 * r * Math.sin(theta));
    seeds.push(Math.random(), Math.random(), i % words.length, Number(stem));
  });
  for (const [key, values] of Object.entries({ fromPoint: starts, toPoint: ends, tint: tints, heart: hearts, seed: seeds })) {
    geometry.setAttribute(key, new InstancedBufferAttribute(new Float32Array(values), key === "seed" ? 4 : 3));
  }
  geometry.instanceCount = strands.length;
  const material = new ShaderMaterial({
    uniforms: { time, atlas: { value: atlas } },
    vertexShader,
    fragmentShader: `
      uniform sampler2D atlas;
      varying vec2 tex;
      varying vec4 ink;
      void main() {
        float mask = texture2D(atlas, tex).a;
        gl_FragColor = vec4(ink.rgb, ink.a * mask);
      }
    `,
    blending: AdditiveBlending, transparent: true, depthWrite: false, depthTest: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

function stars(time: { value: number }) {
  const geometry = new BufferGeometry();
  const points = Array.from({ length: 70 }, () => [
    Math.random() * 460 - 230, Math.random() * 850 - 425, Math.random(),
  ]);
  geometry.setAttribute("position", new Float32BufferAttribute(points.flat(), 3));
  return new Points(geometry, new ShaderMaterial({
    uniforms: { time },
    vertexShader: `
      uniform float time;
      varying float intensity;
      void main() {
        float pulse = .5 + .5 * sin(time * (1.8 + position.z) + position.x);
        intensity = pow(pulse, 3.) * position.z;
        gl_PointSize = 12. + 43. * intensity;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying float intensity;
      void main() {
        vec2 d = abs(gl_PointCoord - .5) * 2.;
        float spike = exp(-min(d.x,d.y) * 38.) * pow(1. - max(d.x,d.y), 2.);
        float light = spike + .5 * exp(-length(d) * 8.);
        gl_FragColor = vec4(1., .88, .96, light * (.23 + intensity));
      }
    `,
    transparent: true, blending: AdditiveBlending, depthWrite: false,
  }));
}

export function playRose(canvas: HTMLCanvasElement, reduced: boolean, onTime: (seconds: number) => void) {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) throw new Error("WebGL unavailable");
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const camera = new OrthographicCamera(-230, 230, 425, -425, 1, 2000);
  camera.position.z = 1000;
  const scene = new Scene();
  const time = { value: reduced ? 18 : 0 };
  const atlas = wordAtlas();
  const text = textMesh(time, atlas);
  const sky = stars(time);
  scene.add(text, sky);

  function resize() {
    const scale = Math.min(2.5, window.devicePixelRatio, 1150 / canvas.clientWidth);
    renderer.setSize(canvas.clientWidth * scale, canvas.clientHeight * scale, false);
    renderer.render(scene, camera);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  let last = performance.now();
  let updated = -1;
  function frame() {
    const now = performance.now();
    time.value += Math.min((now - last) / 1000, 0.1);
    last = now;
    if (time.value - updated >= 1 / 30) {
      updated = time.value;
      onTime(updated);
    }
    renderer.render(scene, camera);
    if (time.value >= 18.23) renderer.setAnimationLoop(null);
  }
  if (reduced) onTime(18);
  else renderer.setAnimationLoop(frame);

  return () => {
    observer.disconnect();
    renderer.setAnimationLoop(null);
    for (const object of [text, sky]) {
      object.geometry.dispose();
      object.material.dispose();
    }
    atlas.dispose();
    renderer.dispose();
  };
}

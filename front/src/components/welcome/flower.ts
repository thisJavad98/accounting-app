import { Vector3 } from "three";

const circle = 2 * Math.PI;
export type Strand = {
  start: Vector3;
  end: Vector3;
  color: number[];
  stem: boolean;
};

// Each short segment is a baseline for a tiny phrase in the final flower.
export function flower() {
  const strands: Strand[] = [];
  function add(start: Vector3, end: Vector3, color: number[], stem = false) {
    strands.push({ start, end, color, stem });
  }

  for (let layer = 0; layer < 5; layer++) {
    const petals = 4 + layer;
    const radius = 62 + 38 * layer;
    for (let petal = 0; petal < petals; petal++) {
      const angle = circle * petal / petals + 2.4 * layer;
      function point(u: number, v: number) {
        const ripple = Math.cos(u * 8 + angle) * 5 + Math.cos(u * 15) * 3;
        const edge = radius * (1 - 0.19 * u * u) + ripple;
        const r = edge * (1 - (1 - v) * (0.93 - layer * 0.11));
        const a = angle + u * (4.85 / petals) + (0.48 - 0.08 * layer) * (1 - v);
        const rise = (95 - 17 * layer) * Math.sin(v * 1.75) + 18 * v * u * u;
        const curl = 22 * Math.sin(v * Math.PI) + ripple * v * v;
        return new Vector3(r * Math.cos(a), -rise - curl, r * Math.sin(a));
      }
      for (let i = 0; i < 17; i++) {
        const u = i * 2 / 17 - 1;
        add(point(u, 1), point(u + 2 / 17, 1), [1.6, 1.22, 1.52]);
        for (let j = 0; j < 4; j++) {
          const v = j / 4;
          const start = point(u, v);
          const end = point(u, v + 0.25);
          const white = Math.pow(v, 8) * (1 + layer * 1.2);
          add(start, end, [0.88, 0.006 + white, 0.44 + white * 0.65]);
        }
      }
    }
  }

  function stalk(t: number, angle: number) {
    const r = 8 - t * 4;
    return new Vector3(10 * Math.sin(5 * t) + r * Math.cos(angle), 515 * t, r * Math.sin(angle));
  }
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 16; j++) {
      const a = i * circle / 10;
      add(stalk(j / 16, a), stalk((j + 1) / 16, a + 0.4), [0.23, 0.33, 0.3], true);
    }
  }
  for (const [height, length, side] of [[0.24, 165, 1], [0.35, 180, -1], [0.55, 113, 1]]) {
    const origin = stalk(height, 0);
    function leaf(t: number, width: number) {
      const w = Math.sin(Math.PI * t) * width;
      return new Vector3(
        side * length * t,
        length * (0.24 * t - 0.37 * Math.sin(Math.PI * t) + 0.14 * w),
        length * (0.17 * w - 0.2 * t),
      ).add(origin);
    }
    for (let i = 0; i < 14; i++) {
      const t = i / 14;
      for (const side of [-1, 0, 1]) {
        add(leaf(t, side), leaf(t + 1 / 14, side), [0.56, 0.74, 0.68], true);
        if (side) add(leaf(t * 0.84, 0), leaf(t, side), [0.34, 0.47, 0.43], true);
      }
    }
  }
  return strands;
}

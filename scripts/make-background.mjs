// Writes src/tiles.svg: a Penrose rhomb field built with de Bruijn's pentagrid method.
import { writeFileSync } from 'node:fs';
const SIZE = 1400, EDGE = 118, N = 9;
const dirs = Array.from({ length: 5 }, (_, i) => [Math.cos((2 * Math.PI * i) / 5), Math.sin((2 * Math.PI * i) / 5)]);
const shift = [0.21, -0.34, 0.17, 0.05, -0.09]; // sums to zero
const fills = ['#C84B24', '#0E8A5F', '#D98218', '#2B52D1', '#C43A78'];
const groups = fills.map(() => '');
for (let r = 0; r < 5; r++)
  for (let s = r + 1; s < 5; s++)
    for (let kr = -N; kr <= N; kr++)
      for (let ks = -N; ks <= N; ks++) {
        const [a, b] = dirs[r], [c, d] = dirs[s], det = a * d - b * c;
        const p = kr - shift[r], q = ks - shift[s];
        const x = (p * d - q * b) / det, y = (a * q - c * p) / det;
        const k = dirs.map(([u, v], i) => (i === r ? kr : i === s ? ks : Math.ceil(x * u + y * v + shift[i] - 1e-9)));
        const at = (i, j) => {
          const m = k.map((v, t) => v + (t === r ? i : 0) + (t === s ? j : 0));
          return [0, 1].map((axis) => Math.round(SIZE / 2 + EDGE * m.reduce((sum, v, t) => sum + v * dirs[t][axis], 0)));
        };
        const quad = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
        if (quad.every(([u, v]) => u < 0 || v < 0 || u > SIZE || v > SIZE)) continue;
        groups[(r * 2 + s + Math.abs(kr)) % 5] += `M${quad.map((v) => v.join(' ')).join('L')}Z`;
      }
const paths = groups.map((d, i) => `<path fill="${fills[i]}" fill-opacity=".09" d="${d}"/>`).join('');
writeFileSync('src/tiles.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">${paths}</svg>\n`);

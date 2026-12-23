// Dibuja el aire: motas que siguen la corriente dejando una estela y, en el suelo, cuánto tarda en renovarse cada parte.
import * as THREE from './three.module.min.js';

// de aire nuevo a aire viejo: [minutos, color]
export const FRESCO = [
  [3, '#1479e0'],
  [8, '#23b5a0'],
  [20, '#f2b134'],
  [60, '#d8432b'],
];
const RAMPA = FRESCO.map(([m, h]) => [Math.log(m), ...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)]);
export function tinte(min) {
  const l = Math.log(Math.max(0.1, min));
  if (l <= RAMPA[0][0]) return RAMPA[0].slice(1);
  for (let i = 1; i < RAMPA.length; i++)
    if (l <= RAMPA[i][0]) {
      const t = (l - RAMPA[i - 1][0]) / (RAMPA[i][0] - RAMPA[i - 1][0]);
      return [1, 2, 3].map(k => RAMPA[i - 1][k] + (RAMPA[i][k] - RAMPA[i - 1][k]) * t);
    }
  return RAMPA.at(-1).slice(1);
}

const PUNTOS = 13, // de cada estela
  CADA = 0.075, // segundos entre punto y punto
  RAPIDO = 3.5; // el aire se mueve despacio: se enseña más deprisa

export class Estelas {
  constructor(n, U) {
    this.n = n;
    this.campo = null;
    this.p = new Float32Array(n * PUNTOS * 3);
    this.usados = new Uint8Array(n); // puntos que tiene ya cada estela
    this.vida = new Float32Array(n);
    this.t = 0;
    const g = (this.geo = new THREE.InstancedBufferGeometry()),
      m = n * (PUNTOS - 1);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0]), 3)); // prettier-ignore
    const ins = (k, t) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(m * t), t);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
      return a.array;
    };
    this.a = ins('aA', 4); // extremo y opacidad
    this.b = ins('aB', 4);
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uVP: U.uVP, uRes: U.uRes, uGrueso: { value: 2 } },
      vertexShader: `precision highp float; in vec3 position; in vec4 aA; in vec4 aB; uniform mat4 uVP; uniform vec2 uRes; uniform float uGrueso; out float vO; out float vL;
void main(){ vec4 a=uVP*vec4(aA.xyz,1.), b=uVP*vec4(aB.xyz,1.); vO=mix(aA.w,aB.w,position.x); vL=position.y;
  if(vO+aA.w+aB.w<=0.||a.w<.05||b.w<.05){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec2 p=a.xy/a.w*uRes, q=b.xy/b.w*uRes, d=q-p; float l=length(d); d=l>1e-3?d/l:vec2(1.,0.);
  vec4 c=mix(a,b,position.x); c.xy+=(vec2(-d.y,d.x)*position.y*(uGrueso*(.35+.65*vO)+.5)+d*(position.x-.5)*.6)*2./uRes*.5*c.w*2.; c.z-=.0006*c.w; gl_Position=c; }`,
      // blancas con el borde oscuro, para que se vean sobre cualquier fondo. El color queda para el mapa del suelo
      fragmentShader: `precision highp float; in float vO; in float vL; out vec4 o; void main(){ float t=abs(vL), n=1.-smoothstep(.3,.5,t), e=1.-smoothstep(.65,1.,t); o=vec4(mix(vec3(.03,.17,.33),vec3(1.),n),vO*e*mix(.5,1.,n)); }`,
    });
    // mapa del suelo
    this.mapa = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const s = new THREE.BufferGeometry();
    s.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0]), 3)); // prettier-ignore
    this.matSuelo = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uVP: U.uVP, uCaja: U.uCaja, t: { value: this.mapa } },
      vertexShader:
        'precision highp float; in vec3 position; uniform mat4 uVP; uniform vec3 uCaja; out vec2 vU; void main(){ vU=position.xz; gl_Position=uVP*vec4(position.x*uCaja.x,.007,position.z*uCaja.z,1.); }',
      fragmentShader:
        'precision highp float; in vec2 vU; out vec4 o; uniform sampler2D t; void main(){ vec4 c=texture(t,vU); if(c.a<.35) discard; o=vec4(c.rgb/c.a,smoothstep(.35,.6,c.a)*.55); }',
    });
    const malla = (geo, mat) => {
      const o = new THREE.Mesh(geo, mat);
      o.frustumCulled = o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false;
      return o;
    };
    this.suelo = malla(s, this.matSuelo);
    this.lineas = malla(g, this.mat);
    this.esc = new THREE.Scene();
    this.esc.matrixAutoUpdate = this.esc.matrixWorldAutoUpdate = false;
    this.esc.add(this.suelo, this.lineas);
    this.suelo.visible = false;
  }
  // campo: velocidades y muros de cada celda (aire.js). min: minutos que tarda cada una, cuando ya se sabe
  pon(campo, min) {
    this.campo = campo;
    this.min = min || null;
    this.nuevo = true;
    const { nx, ny, nz, muro } = campo;
    // por dónde empiezan las motas: cualquier celda en la que se mueva algo, y más donde corre más
    const l = [],
      peso = [];
    let s = 0;
    for (let q = 0; q < nx * ny * nz; q++) {
      if (muro[q] === 63) continue;
      const v = Math.hypot(campo.vel[q * 3], campo.vel[q * 3 + 1], campo.vel[q * 3 + 2]);
      l.push(q);
      peso.push((s += 0.02 + Math.min(0.3, v)));
    }
    this.salidas = l;
    this.peso = peso;
    this.suelo.visible = !!min;
    if (min) this._mapa(min);
  }
  // minutos medios de los pies a la cabeza, en color. Las celdas sin aire copian a sus vecinas para que no haya bordes
  _mapa(min) {
    const { nx, ny, nz, dy, muro } = this.campo,
      d = new Uint8Array(nx * nz * 4);
    for (let i = 0; i < nx * nz; i++) {
      let t = 0,
        n = 0;
      for (let j = 0; (j + 0.5) * dy < 1.8 && j < ny; j++) {
        const q = i + nx * nz * j;
        if (muro[q] === 63 || min[q] < 0) continue;
        t += Math.log(min[q]);
        n++;
      }
      if (!n) continue;
      d.set([...tinte(Math.exp(t / n)).map(v => v * 255), 255], i * 4);
    }
    this.mapa.dispose();
    this.mapa = new THREE.DataTexture(d, nx, nz);
    this.mapa.minFilter = this.mapa.magFilter = THREE.LinearFilter;
    this.mapa.needsUpdate = true;
    this.matSuelo.uniforms.t.value = this.mapa;
  }
  _celda(x, y, z) {
    const { nx, ny, nz, dx, dy, dz } = this.campo,
      i = Math.floor(x / dx),
      j = Math.floor(y / dy),
      k = Math.floor(z / dz);
    return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (k + nz * j);
  }
  _vel(x, y, z, o) {
    const { nx, ny, nz, dx, dy, dz, vel, muro } = this.campo,
      a = x / dx - 0.5,
      b = y / dy - 0.5,
      c = z / dz - 0.5,
      i = Math.floor(a),
      j = Math.floor(b),
      k = Math.floor(c);
    let s = 0;
    o[0] = o[1] = o[2] = 0;
    for (let e = 0; e < 8; e++) {
      const I = i + (e & 1),
        J = j + ((e >> 1) & 1),
        Q = k + (e >> 2);
      if (I < 0 || J < 0 || Q < 0 || I >= nx || J >= ny || Q >= nz) continue;
      const q = I + nx * (Q + nz * J);
      if (muro[q] === 63) continue;
      const w = (e & 1 ? a - i : 1 - a + i) * ((e >> 1) & 1 ? b - j : 1 - b + j) * (e >> 2 ? c - k : 1 - c + k);
      s += w;
      o[0] += w * vel[q * 3];
      o[1] += w * vel[q * 3 + 1];
      o[2] += w * vel[q * 3 + 2];
    }
    if (s > 0.01) for (let e = 0; e < 3; e++) o[e] /= s;
  }
  _nace(i) {
    const { nx, nz, dx, dy, dz } = this.campo,
      r = Math.random() * this.peso.at(-1);
    let a = 0,
      b = this.peso.length - 1;
    while (a < b) {
      const m = (a + b) >> 1;
      if (this.peso[m] < r) a = m + 1;
      else b = m;
    }
    const q = this.salidas[a],
      o = i * PUNTOS * 3;
    this.p[o] = ((q % nx) + Math.random()) * dx;
    this.p[o + 1] = (((q / (nx * nz)) | 0) + Math.random()) * dy;
    this.p[o + 2] = ((((q / nx) | 0) % nz) + Math.random()) * dz;
    this.usados[i] = 1;
    this.vida[i] = 2.5 + Math.random() * 4;
  }
  // avanza dt segundos de los de verdad
  paso(dt) {
    if (!this.campo || !this.salidas.length) return;
    const { p, usados, vida } = this,
      { dx, dy, dz, nx, muro } = this.campo,
      v = [0, 0, 0],
      w = [0, 0, 0];
    this.t += Math.min(dt, 0.1);
    const nuevo = this.t >= CADA;
    if (nuevo) this.t %= CADA;
    for (let i = 0; i < this.n; i++) {
      if (!usados[i] || vida[i] <= -PUNTOS * CADA) {
        this._nace(i);
        continue;
      }
      vida[i] -= dt;
      const o = i * PUNTOS * 3;
      if (nuevo) {
        // la cabeza va la primera; el resto se corre un puesto
        p.copyWithin(o + 3, o, o + (PUNTOS - 1) * 3);
        if (usados[i] < PUNTOS) usados[i]++;
      }
      if (vida[i] < 0) continue; // se apaga donde está
      const x = p[o],
        y = p[o + 1],
        z = p[o + 2],
        h = Math.min(dt, 0.05) * RAPIDO;
      this._vel(x, y, z, v);
      this._vel(x + (v[0] * h) / 2, y + (v[1] * h) / 2, z + (v[2] * h) / 2, w);
      const X = x + w[0] * h,
        Y = y + w[1] * h,
        Z = z + w[2] * h,
        a = this._celda(x, y, z),
        b = this._celda(X, Y, Z);
      if (b < 0 || a < 0) {
        vida[i] = 0;
        continue;
      }
      if (b !== a) {
        // no atraviesa lo que está cerrado
        const di = (b % nx) - (a % nx),
          D = b - a,
          m = muro[a];
        if (
          muro[b] === 63 ||
          (di < 0 && m & 1) ||
          (di > 0 && m & 2) ||
          (D - di === -nx && m & 4) ||
          (D - di === nx && m & 8)
        ) {
          // prettier-ignore
          vida[i] = 0;
          continue;
        }
      }
      p[o] = X;
      p[o + 1] = Y;
      p[o + 2] = Z;
    }
    this._sube();
  }
  _sube() {
    const { a, b, p, usados, vida, n } = this;
    let s = 0;
    for (let i = 0; i < n; i++) {
      const sale = Math.min(1, usados[i] / 5) * (vida[i] < 0 ? Math.max(0, 1 + vida[i] / (PUNTOS * CADA)) : 1);
      for (let k = 0; k < PUNTOS - 1; k++, s++) {
        const o = (i * PUNTOS + k) * 3,
          vivo = k + 1 < usados[i];
        a[s * 4 + 3] = vivo ? 0.95 * sale * (1 - k / (PUNTOS - 1)) : 0;
        b[s * 4 + 3] = vivo ? 0.95 * sale * (1 - (k + 1) / (PUNTOS - 1)) : 0;
        if (!vivo) continue;
        for (let e = 0; e < 3; e++) {
          a[s * 4 + e] = p[o + e];
          b[s * 4 + e] = p[o + 3 + e];
        }
      }
    }
    for (const k of ['aA', 'aB']) this.geo.attributes[k].needsUpdate = true;
  }
}

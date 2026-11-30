import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { random } from '../three/util';

/*
 * Dubai at night, in three depths: a far ridge of towers fading into the haze, the main skyline
 * (setback towers, round towers, one stepped supertall with a needle), and a line of street light
 * along the base. Windows are drawn by the shader per pixel: floor slabs, mullions, warm and cool
 * lights, a few switching on and off. Masts on the tallest towers carry blinking red aviation
 * lights. Generic forms only: no real building is copied.
 *
 * Used by the landing hero and, scaled up, in the room's window. `lit` false is daytime: glass
 * instead of lights.
 */

export type SkylineColors = { tower: THREE.Color; window: THREE.Color; windowOff: THREE.Color };

type Block = { x: number; z: number; w: number; d: number; h: number; y?: number; round?: boolean };

const vertex = /* glsl */ `
  attribute float aSeed;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vSeed;
  #include <fog_pars_vertex>
  void main() {
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vSeed = aSeed;
    vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uFacade;
  uniform vec3 uWarm;
  uniform vec3 uCool;
  uniform vec3 uOff;
  uniform vec3 uStreet;
  uniform float uLit;
  uniform float uTime;
  uniform vec2 uCell;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vSeed;
  #include <fog_pars_fragment>

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  void main() {
    vec3 n = normalize(vNormalW);
    bool roof = n.y > 0.6;
    // Faces turned away from the camera's side are a little darker; roofs catch the sky.
    float face = roof ? 1.25 : (abs(n.x) > abs(n.z) ? 0.72 : 1.0);
    vec3 col = uFacade * face;
    if (!roof) {
      float across = abs(n.x) > abs(n.z) ? vWorld.z : vWorld.x;
      // Round towers: wrap the grid around the curve.
      across += (abs(n.x) > 0.2 && abs(n.z) > 0.2) ? atan(n.z, n.x) * 0.35 : 0.0;
      vec2 g = vec2(across / uCell.x, vWorld.y / uCell.y);
      vec2 id = floor(g);
      vec2 f = fract(g);
      // Glass with mullions and a floor slab between storeys.
      float glass = step(0.14, f.x) * step(f.x, 0.86) * step(0.2, f.y) * step(f.y, 0.86);
      float r = hash(id + vSeed * 17.31);
      // Floors light together a bit: offices and flats come in bands.
      float band = hash(vec2(id.y, vSeed * 3.7));
      float on = step(1.0 - uLit * (0.55 + band * 0.9), r);
      // A few windows switch slowly, like a city that isn't quite asleep.
      on = abs(on - step(0.996, fract(r * 73.1 + uTime * 0.015)));
      vec3 lightCol = mix(uWarm, uCool, step(0.78, hash(id * 1.7 + vSeed)));
      float bright = 0.55 + 0.45 * hash(id * 3.13);
      // Unlit glass still reflects a little sky, brighter higher up.
      vec3 dark = uOff * (0.8 + 0.4 * smoothstep(0.0, 9.0, vWorld.y));
      vec3 win = mix(dark, lightCol * bright * 1.35, on);
      col = mix(col, win, glass);
    }
    // Street light washing up the base of every tower.
    col += uStreet * smoothstep(1.4, 0.0, vWorld.y) * 0.5;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function useSkylineMaterial(colors: SkylineColors, lit: boolean) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        fog: true,
        uniforms: THREE.UniformsUtils.merge([
          THREE.UniformsLib.fog,
          {
            uFacade: { value: new THREE.Color() },
            uWarm: { value: new THREE.Color() },
            uCool: { value: new THREE.Color('#bcd2ff') },
            uOff: { value: new THREE.Color() },
            uStreet: { value: new THREE.Color('#ff9a4a') },
            uLit: { value: 0.4 },
            uTime: { value: 0 },
            uCell: { value: new THREE.Vector2(0.11, 0.15) },
          },
        ]),
      }),
    [],
  );
  useEffect(() => {
    const u = material.uniforms;
    u.uFacade!.value.copy(colors.tower);
    u.uWarm!.value.copy(colors.window);
    u.uOff!.value.copy(colors.windowOff);
    u.uLit!.value = lit ? 0.32 : 0;
    (u.uStreet!.value as THREE.Color).set(lit ? '#ff9a4a' : '#000000');
    (u.uCool!.value as THREE.Color).set(lit ? '#bcd2ff' : '#000000');
  }, [material, colors, lit]);
  useFrame(({ clock }) => (material.uniforms.uTime!.value = clock.elapsedTime));
  return material;
}

function useBlocks() {
  return useMemo(() => {
    const rnd = random(21);
    const boxes: Block[] = [];
    const rounds: Block[] = [];
    const masts: Array<{ x: number; z: number; y: number; h: number }> = [];
    // Main skyline: denser and taller in the middle, like Downtown and the Marina.
    for (let i = 0; i < 54; i++) {
      const x = -13 + (i / 54) * 26 + (rnd() - 0.5) * 0.5;
      const core = Math.exp(-((x + 1) * (x + 1)) / 30);
      const z = -4 - rnd() * 4;
      const w = 0.5 + rnd() * 0.75;
      const d = 0.5 + rnd() * 0.75;
      const h = 0.7 + rnd() * 1.6 + core * (1.2 + rnd() * 3.6);
      if (rnd() < 0.18) {
        rounds.push({ x, z, w: w * 0.85, d: w * 0.85, h, round: true });
      } else {
        boxes.push({ x, z, w, d, h });
        // Setbacks: a narrower tier, sometimes two.
        if (h > 2.4 && rnd() < 0.6) {
          const h2 = h * (0.18 + rnd() * 0.25);
          boxes.push({ x, z, w: w * 0.72, d: d * 0.72, h: h2, y: h });
          if (rnd() < 0.4) boxes.push({ x, z, w: w * 0.45, d: d * 0.45, h: h2 * 0.6, y: h + h2 });
        }
      }
      if (h > 3.6 && rnd() < 0.7) masts.push({ x, z, y: h, h: 0.35 + rnd() * 0.6 });
    }
    // The stepped supertall: tiers tapering into a needle.
    const sx = -2.6;
    const sz = -5;
    let y = 0;
    for (const [r, h] of [[0.52, 2.4], [0.44, 1.5], [0.36, 1.2], [0.28, 1.0], [0.2, 0.9], [0.13, 0.7]] as const) {
      rounds.push({ x: sx, z: sz, w: r * 2, d: r * 2, h, y, round: true });
      y += h;
    }
    masts.push({ x: sx, z: sz, y, h: 1.6 });
    // Far ridge: low, dim, mostly lost in the haze.
    for (let i = 0; i < 70; i++) {
      const x = -20 + (i / 70) * 40 + (rnd() - 0.5) * 0.6;
      boxes.push({ x, z: -10 - rnd() * 4, w: 0.6 + rnd() * 1.1, d: 0.6, h: 0.6 + rnd() * 2.4 });
    }
    return { boxes, rounds, masts };
  }, []);
}

function Instances({ blocks, geometry, material }: { blocks: Block[]; geometry: THREE.BufferGeometry; material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    const g = geometry.clone();
    const seeds = new Float32Array(blocks.length).map((_, i) => (i * 0.6180339) % 1);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    return g;
  }, [geometry, blocks.length]);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new THREE.Matrix4();
    blocks.forEach((b, i) => {
      mat.makeScale(b.w, b.h, b.d).setPosition(b.x, (b.y ?? 0) + b.h / 2, b.z);
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [blocks]);
  return <instancedMesh ref={ref} args={[geo, material, blocks.length]} frustumCulled={false} />;
}

/** Thin masts on the tallest roofs, each with a red aviation light that blinks. */
function Masts({ masts, lit }: { masts: Array<{ x: number; z: number; y: number; h: number }>; lit: boolean }) {
  const lights = useRef<THREE.InstancedMesh>(null);
  const poles = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Matrix4();
    masts.forEach((s, i) => {
      m.makeScale(0.025, s.h, 0.025).setPosition(s.x, s.y + s.h / 2, s.z);
      poles.current?.setMatrixAt(i, m);
      m.makeScale(0.06, 0.06, 0.06).setPosition(s.x, s.y + s.h, s.z);
      lights.current?.setMatrixAt(i, m);
    });
    if (poles.current) poles.current.instanceMatrix.needsUpdate = true;
    if (lights.current) lights.current.instanceMatrix.needsUpdate = true;
  }, [masts]);
  const red = useMemo(() => new THREE.Color(), []);
  useFrame(({ clock }) => {
    const l = lights.current;
    if (!l || !lit) return;
    masts.forEach((_, i) => {
      // Real obstruction lights flash about once a second, not quite in step.
      const on = Math.sin(clock.elapsedTime * 3.2 + i * 1.3) > 0.2 ? 3.2 : 0.25;
      l.setColorAt(i, red.setRGB(on, on * 0.12, on * 0.08));
    });
    if (l.instanceColor) l.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={poles} args={[undefined, undefined, masts.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.5, 1, 1, 6]} />
        <meshBasicMaterial color={lit ? '#2a3046' : '#8b8478'} />
      </instancedMesh>
      {lit && (
        <instancedMesh ref={lights} args={[undefined, undefined, masts.length]} frustumCulled={false}>
          <sphereGeometry args={[1, 10, 10]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      )}
    </>
  );
}

/** Street lights along the base of the city, and the glow they throw up. */
function Streets({ lit }: { lit: boolean }) {
  const geo = useMemo(() => {
    const rnd = random(9);
    const pts: number[] = [];
    for (let row = 0; row < 3; row++) for (let i = 0; i < 90; i++) pts.push(-15 + i * 0.34 + rnd() * 0.1, 0.04, -3.3 - row * 2.6 - rnd() * 0.3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  if (!lit) return null;
  return (
    <points geometry={geo}>
      <pointsMaterial size={0.07} color={[2.4, 1.5, 0.8]} toneMapped={false} sizeAttenuation transparent opacity={0.9} />
    </points>
  );
}

const box = new THREE.BoxGeometry(1, 1, 1);
const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 28, 1);

export function Skyline({ colors, lit = true }: { colors: SkylineColors; lit?: boolean }) {
  const { boxes, rounds, masts } = useBlocks();
  const material = useSkylineMaterial(colors, lit);
  return (
    <>
      <Instances blocks={boxes} geometry={box} material={material} />
      <Instances blocks={rounds} geometry={cylinder} material={material} />
      <Masts masts={masts} lit={lit} />
      <Streets lit={lit} />
    </>
  );
}

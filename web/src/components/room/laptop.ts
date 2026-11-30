import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useModel } from './shared';

/*
 * The laptop model with a working hinge and a screen we draw on. Shared by the Outreach station
 * in the room and the "open the lid" section on the landing page.
 */

// In the model's own units (metres): the hinge line and the screen, measured from the file.
const HINGE = new THREE.Vector3(0, 0, -0.107);
const SCREEN_CENTRE = new THREE.Vector3(0, 0.105, -0.1515);
const SCREEN_SIZE: [number, number] = [0.296, 0.192];
const SCREEN_LEAN = -0.35; // the lid as modelled leans back about 20°
/** Radians from open (as modelled) to shut. Set `pivot.rotation.x = base + amount`. */
export const LID_CLOSED = 1.88;
/** Screen texture size that matches the glass's 0.296 × 0.192 aspect. */
export const SCREEN_PX: [number, number] = [1200, 780];

type Hinge = { pivot: THREE.Group; glass: THREE.Mesh; base: number };

export function useLaptop(width: number, screen: THREE.Texture | null) {
  const model = useModel('/models/laptop.glb', { width });
  // Re-hang the lid on its hinge so it can swing, and lay our screen over the model's glass.
  // Built in the model's own space (metres), then re-parented with attach(), which keeps world
  // positions; the model's nodes carry their own scale, so local numbers wouldn't line up.
  const hinge = useMemo<Hinge>(() => {
    // Once per model: React may run this twice in development, and a second pass would hang a
    // second, blank screen inside the first hinge.
    const done = model.userData.hinge as Hinge | undefined;
    if (done) return done;
    const root = model.children[0]!;
    const lid = model.getObjectByName('RcexTyyhpuJYATQ');
    const p = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(...SCREEN_SIZE), new THREE.MeshBasicMaterial({ toneMapped: false }));
    if (!lid?.parent) return { pivot: p, glass, base: 0 };
    // The model's own screen is a plain glowing panel; ours replaces it.
    const own = model.getObjectByName('tfTbkkzhxqpKRgC');
    if (own) own.visible = false;
    model.updateMatrixWorld(true);
    p.position.copy(HINGE);
    root.add(p);
    p.updateMatrixWorld(true);
    lid.parent.attach(p);
    p.attach(lid);
    glass.position.copy(SCREEN_CENTRE);
    glass.rotation.x = SCREEN_LEAN;
    root.add(glass);
    glass.translateZ(0.0012);
    glass.updateMatrixWorld(true);
    p.attach(glass);
    // The file's inner nodes turn Z-up into Y-up, so the hinge starts with that turn baked in;
    // opening and closing is measured from it.
    model.userData.hinge = { pivot: p, glass, base: p.rotation.x } satisfies Hinge;
    return model.userData.hinge as Hinge;
  }, [model]);
  useEffect(() => {
    const m = hinge.glass.material as THREE.MeshBasicMaterial;
    m.map = screen;
    m.color.setScalar(screen ? 1 : 0.02);
    m.needsUpdate = true;
  }, [hinge, screen]);
  return { model, pivot: hinge.pivot, glass: hinge.glass, base: hinge.base };
}

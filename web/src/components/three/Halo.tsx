import { AdditiveBlending, type ColorRepresentation } from 'three';
import { glowTexture } from './util';

/** A soft additive glow sprite: cheap "bloom" that works inside a shared-canvas View. */
export function Halo({ position, size, color, opacity = 0.6 }: { position: [number, number, number]; size: number; color: ColorRepresentation; opacity?: number }) {
  return (
    <sprite position={position} scale={[size, size, 1]}>
      <spriteMaterial map={glowTexture()} color={color} transparent opacity={opacity} blending={AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} />
    </sprite>
  );
}

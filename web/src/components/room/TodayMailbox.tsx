import { useGLTF } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { RoomCard } from '../../lib/room-data';
import { Halo } from '../three/Halo';
import { labelTexture, tokenCss } from '../three/util';
import { canvasTexture, fit, roundRect, Table, useEnvelopeImage, useModel, type Actions, type Palette } from './shared';

/*
 * Today: the post box. Each morning's top matches arrive as airmail envelopes. When you arrive at
 * the station they come up out of the box one at a time and land on the desk, addressed with the
 * job. Click an envelope to open the job; drag it to the right edge to save it to your pipeline,
 * to the left edge to dismiss it. The edges light up while you drag so you can see where to drop.
 */

const ENV_W = 0.88;
const ENV_H = 0.62;
const DESK_Y = 0.94;
const SAVE_AT = 0.9; // how far you drag before letting go saves or dismisses
// Three at the back, two in front, so every address stays readable from the camera.
const SLOTS: Array<[number, number, number]> = [
  [-0.95, -0.33, 0.05],
  [0, -0.33, -0.03],
  [0.95, -0.33, 0.04],
  [-0.48, 0.42, -0.05],
  [0.48, 0.42, 0.03],
];
// A letter box standing at the back of the desk; the envelopes rise out of it towards you.
const BOX_AT = new THREE.Vector3(0, DESK_Y + 0.04, -0.92);
const BOX_HEIGHT = 0.7;
const BOX_TOP = BOX_AT.y + BOX_HEIGHT;
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/** The envelope's face: the airmail print with the job written on it, the fit score as the stamp. */
function useAddressTexture(card: RoomCard, image: HTMLImageElement) {
  return useMemo(
    () =>
      canvasTexture(1024, 722, (g, font) => {
        g.drawImage(image, 0, 0, 1024, 722);
        const ink = '#1f2638';
        // Stamp: the fit score, in signal orange with a perforated edge.
        if (card.score != null) {
          g.save();
          g.translate(838, 92);
          g.rotate(0.04);
          g.fillStyle = '#fffaf2';
          roundRect(g, -8, -8, 136, 164, 6);
          g.fill();
          g.fillStyle = tokenCss('--action', 'morning') || '#e8742c';
          roundRect(g, 4, 4, 112, 140, 4);
          g.fill();
          g.fillStyle = '#1b1f2c';
          g.textAlign = 'center';
          g.font = `700 22px ${font('mono')}`;
          g.fillText('FIT', 60, 40);
          g.font = `800 62px ${font('display')}`;
          g.fillText(String(card.score), 60, 104);
          g.restore();
          // Postmark rings across the stamp's corner.
          g.strokeStyle = 'rgba(31,38,56,0.45)';
          g.lineWidth = 3;
          g.beginPath();
          g.arc(812, 200, 58, 0, Math.PI * 2);
          g.stroke();
          g.font = `600 15px ${font('mono')}`;
          g.fillStyle = 'rgba(31,38,56,0.55)';
          g.textAlign = 'center';
          g.fillText('DUBAI', 812, 196);
          g.fillText('03:00', 812, 216);
        }
        // Address block.
        g.textAlign = 'left';
        g.fillStyle = ink;
        g.font = `700 64px ${font('display')}`;
        g.fillText(fit(g, card.title, 700), 110, 400);
        g.fillStyle = '#4a5068';
        g.font = `500 42px ${font('body')}`;
        g.fillText(fit(g, [card.company, card.city].filter(Boolean).join(' · '), 700), 110, 470);
        g.strokeStyle = 'rgba(31,38,56,0.25)';
        g.lineWidth = 2;
        for (const y of [500, 560]) {
          g.beginPath();
          g.moveTo(110, y + 30);
          g.lineTo(760, y + 30);
          g.stroke();
        }
      }),
    [card.title, card.company, card.city, card.score, image],
  );
}

/** The back: same paper, with the flap's fold lines. Shared by every envelope. */
function useBackTexture(image: HTMLImageElement) {
  return useMemo(
    () =>
      canvasTexture(1024, 722, (g) => {
        g.drawImage(image, 0, 0, 1024, 722);
        g.fillStyle = 'rgba(120,96,60,0.10)';
        g.beginPath();
        g.moveTo(40, 40);
        g.lineTo(512, 420);
        g.lineTo(984, 40);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(120,96,60,0.35)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(40, 40);
        g.lineTo(512, 420);
        g.lineTo(984, 40);
        g.moveTo(40, 682);
        g.lineTo(420, 380);
        g.moveTo(984, 682);
        g.lineTo(604, 380);
        g.stroke();
      }),
    [image],
  );
}

const deskPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(DESK_Y + 0.02));

function Envelope({
  card,
  slot,
  image,
  back,
  arrivedAt,
  act,
  active,
  onDrag,
}: {
  card: RoomCard;
  slot: number;
  image: HTMLImageElement;
  back: THREE.Texture;
  arrivedAt: MutableRefObject<number>;
  act: Actions;
  active: boolean;
  onDrag: (dx: number) => void;
}) {
  const face = useAddressTexture(card, image);
  const ref = useRef<THREE.Group>(null);
  const drag = useRef<{ x0: number; moved: boolean } | null>(null);
  const [dx, setDx] = useState(0);
  const [hover, setHover] = useState(false);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const [sx, sz, yaw] = SLOTS[slot]!;
  // Saved, dismissed or moved items leave the scene while the pointer is still on them.
  useEffect(() => () => void (document.body.style.cursor = ''), []);

  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    // Flight out of the post box: staggered, an arc up and over, flipping face-up as it lands.
    const t = Math.min(1, Math.max(0, (clock.elapsedTime - arrivedAt.current - slot * 0.22) / 0.95));
    if (t < 1) {
      const e = ease(t);
      g.position.set(
        THREE.MathUtils.lerp(BOX_AT.x, sx, e),
        THREE.MathUtils.lerp(BOX_TOP, DESK_Y + 0.012, e) + Math.sin(Math.PI * t) * 0.6,
        THREE.MathUtils.lerp(BOX_AT.z, sz, e),
      );
      g.rotation.set(0, THREE.MathUtils.lerp(-0.6, yaw, e), Math.PI * (1 - e));
      g.scale.setScalar(0.45 + 0.55 * e);
      return;
    }
    // On the desk: follow the drag, lift while held, tilt the way it's going.
    const k = Math.min(1, dt * 12);
    g.scale.setScalar(1);
    g.position.x += (sx + dx - g.position.x) * k;
    g.position.z += (sz - g.position.z) * k;
    g.position.y += (DESK_Y + 0.012 + (drag.current ? 0.22 : hover && active ? 0.04 : 0) - g.position.y) * k;
    g.rotation.x = 0;
    g.rotation.z += (-dx * 0.25 - g.rotation.z) * k;
    g.rotation.y += (yaw - g.rotation.y) * k;
  });

  const down = (e: ThreeEvent<PointerEvent>) => {
    if (!active) return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    e.ray.intersectPlane(deskPlane, hit);
    drag.current = { x0: hit.x, moved: false };
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current || !e.ray.intersectPlane(deskPlane, hit)) return;
    const d = hit.x - drag.current.x0;
    if (Math.abs(d) > 0.05) drag.current.moved = true;
    setDx(d);
    onDrag(d);
  };
  const up = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return;
    (e.target as Element).releasePointerCapture(e.pointerId);
    const moved = drag.current.moved;
    drag.current = null;
    onDrag(0);
    if (!moved) return act.open(card.jobId);
    if (dx > SAVE_AT) act.save(card);
    else if (dx < -SAVE_AT) act.dismiss(card);
    setDx(0);
  };

  return (
    <group ref={ref} position={[BOX_AT.x, BOX_TOP, BOX_AT.z]}>
      <mesh
        castShadow
        receiveShadow
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        // Keep the click here: opening the job changes station, and the station's own click handler
        // would otherwise see it and send you straight back to Today.
        onClick={(e) => e.stopPropagation()}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          if (active) document.body.style.cursor = 'grab';
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = '';
        }}
      >
        <boxGeometry args={[ENV_W, 0.008, ENV_H]} />
        <meshStandardMaterial color="#efe3cc" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.0045, 0]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[ENV_W, ENV_H]} />
        <meshStandardMaterial map={face} color="#e4ddd0" roughness={0.85} />
      </mesh>
      <mesh position={[0, -0.0045, 0]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[ENV_W, ENV_H]} />
        <meshStandardMaterial map={back} color="#e4ddd0" roughness={0.85} />
      </mesh>
    </group>
  );
}

/** Drop targets along the desk edges; they light up as you drag towards them. */
function DropZones({ c, dx }: { c: Palette; dx: number }) {
  const labels = useMemo(
    () => ({
      save: labelTexture([{ text: 'SAVE →', size: 22, weight: 700, color: '#ffffff', font: 'mono' }], 120, 40),
      dismiss: labelTexture([{ text: '← DISMISS', size: 22, weight: 700, color: '#ffffff', font: 'mono' }], 150, 40),
    }),
    [],
  );
  const toward = (sign: number) => Math.min(1, Math.max(0, (dx * sign) / SAVE_AT));
  return (
    <>
      {[
        { sign: 1, color: c.good, label: labels.save, w: 0.36 },
        { sign: -1, color: c.attention, label: labels.dismiss, w: 0.45 },
      ].map(({ sign, color, label, w }) => {
        const k = dx === 0 ? 0 : 0.25 + 0.75 * toward(sign);
        return (
          <group key={sign} position={[sign * 1.3, DESK_Y + 0.003, -0.1]} visible={dx !== 0}>
            <mesh rotation-x={-Math.PI / 2}>
              <planeGeometry args={[0.36, 2.0]} />
              <meshBasicMaterial color={color} transparent opacity={0.45 * k} toneMapped={false} depthWrite={false} />
            </mesh>
            <mesh position={[0, 0.002, 0.85]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[w, 0.12]} />
              <meshBasicMaterial map={label} transparent opacity={k} toneMapped={false} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

function DeskHint({ c }: { c: Palette }) {
  const tex = useMemo(
    () => labelTexture([{ text: 'click to open · drag to an edge to save or dismiss', size: 18, weight: 600, color: c.night ? '#c9c2b6' : '#5a6075', font: 'mono' }], 520, 34),
    [c.night],
  );
  return (
    <mesh position={[0, DESK_Y + 0.006, 0.95]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[2.3, 0.15]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} />
    </mesh>
  );
}

function PostBox({ c }: { c: Palette }) {
  const box = useModel('/models/mailbox.glb', { height: BOX_HEIGHT });
  // The file marks the whole box as bare metal, which reads as dull brown without strong
  // reflections. It's painted metal: mostly paint, a little sheen, so the red and gold show.
  useMemo(() => {
    box.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.isMeshStandardMaterial) {
        m.metalness = 0.25;
        m.roughness = 0.45;
        m.envMapIntensity = 1.4;
      }
    });
  }, [box]);
  return (
    <group position={BOX_AT}>
      <primitive object={box} />
      {c.night && <Halo position={[0, BOX_HEIGHT + 0.1, 0]} size={0.9} color="#ffb877" opacity={0.25} />}
    </group>
  );
}

export function TodayMailbox({ c, active, cards, act }: { c: Palette; active: boolean; cards: RoomCard[]; act: Actions }) {
  const image = useEnvelopeImage();
  const back = useBackTexture(image);
  const shown = cards.slice(0, 5);
  const [dx, setDx] = useState(0);
  // When you arrive, the envelopes fly again; elsewhere they simply sit on the desk.
  const arrivedAt = useRef(-100);
  const wasActive = useRef(false);
  useFrame(({ clock }) => {
    if (active && !wasActive.current) arrivedAt.current = clock.elapsedTime + 0.35;
    wasActive.current = active;
  });
  const empty = useMemo(
    () => labelTexture([{ text: 'Desk clear. New matches arrive here each morning.', size: 20, weight: 600, color: c.night ? '#f2ede4' : '#1f2638' }], 460, 40),
    [c.night],
  );

  return (
    <>
      <Table c={c} w={3} d={2.3} />
      <PostBox c={c} />
      {shown.map((card, i) => (
        <Envelope key={card.matchId} card={card} slot={i} image={image} back={back} arrivedAt={arrivedAt} act={act} active={active} onDrag={setDx} />
      ))}
      {shown.length === 0 && (
        <mesh position={[0, DESK_Y + 0.006, 0.1]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2.3, 0.2]} />
          <meshBasicMaterial map={empty} transparent toneMapped={false} />
        </mesh>
      )}
      {active && shown.length > 0 && (
        <>
          <DropZones c={c} dx={dx} />
          <DeskHint c={c} />
        </>
      )}
      {/* Lamp in the back-left corner, clear of the envelopes and the post box. */}
      <group position={[-1.38, 0.94, -1.0]} rotation-y={Math.PI}>
        <mesh position={[0, 0.4, 0]} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.8, 16]} />
          <meshStandardMaterial color={c.line} metalness={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[-0.12, 0.8, 0]} rotation-z={0.5} castShadow>
          <coneGeometry args={[0.18, 0.24, 24, 1, true]} />
          <meshStandardMaterial color={c.action} side={THREE.DoubleSide} metalness={0.3} roughness={0.4} />
        </mesh>
        <mesh position={[-0.17, 0.7, 0]}>
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshBasicMaterial color={[4, 2.6, 1.5]} toneMapped={false} />
        </mesh>
        <pointLight position={[-0.3, 0.65, 0.3]} color="#ffb877" intensity={c.night ? 2.2 : 1.2} distance={3.5} />
        {c.night && <Halo position={[-0.2, 0.62, 0.1]} size={1.1} color="#ffb877" opacity={0.6} />}
      </group>
    </>
  );
}

// Today is the room's first station, so start fetching its post box as soon as the room loads.
useGLTF.preload('/models/mailbox.glb');

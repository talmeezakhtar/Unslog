import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { RoomNote } from '../../lib/room-data';
import { Halo } from '../three/Halo';
import { labelTexture } from '../three/util';
import { LID_CLOSED, useLaptop } from './laptop';
import { canvasTexture, fit, roundRect, Table, useEnvelopeImage, type Palette } from './shared';

/*
 * Outreach: a laptop on the table. Its lid opens as you arrive and closes when you leave. The
 * screen shows your outbox: who you wrote to, and who replied. Replies sit beside it as a small
 * stack of airmail envelopes, one per reply.
 */

const TABLE_H = 0.9;
const LAPTOP_W = 1.3;
const CLOSE = LID_CLOSED;

const ago = (iso: string) => {
  const days = Math.round((Date.now() - new Date(iso).getTime()) / 86400000);
  return days <= 0 ? 'today' : days === 1 ? '1 day ago' : `${days} days ago`;
};

function useScreen(notes: RoomNote[], sent: number, replied: number) {
  return useMemo(
    () =>
      canvasTexture(1200, 780, (g, font) => {
        g.fillStyle = '#0d1220';
        g.fillRect(0, 0, 1200, 780);
        g.fillStyle = '#f2ede4';
        g.font = `700 56px ${font('display')}`;
        g.fillText('Outbox', 60, 100);
        g.fillStyle = '#9aa3bd';
        g.font = `500 30px ${font('body')}`;
        g.fillText(`${sent} sent · ${replied} replied`, 60, 150);
        if (notes.length === 0) {
          g.fillText('Nothing sent yet. Drafts wait for you under Outreach.', 60, 260);
          return;
        }
        notes.slice(0, 5).forEach((n, i) => {
          const y = 210 + i * 108;
          g.fillStyle = i % 2 ? '#121a2e' : '#161f36';
          roundRect(g, 40, y, 1120, 92, 14);
          g.fill();
          g.fillStyle = '#f2ede4';
          g.font = `600 34px ${font('body')}`;
          g.fillText(fit(g, n.name, 520), 70, y + 42);
          g.fillStyle = '#9aa3bd';
          g.font = `500 26px ${font('body')}`;
          g.fillText(fit(g, `${n.company} · ${ago(n.sentAt)}`, 640), 70, y + 76);
          const pill = n.status === 'replied' ? ['Replied', '#f08a3e', '#1b1f2c'] : n.status === 'no_reply' ? ['No reply', '#2a3350', '#9aa3bd'] : ['Sent', '#2a3350', '#d6dbe8'];
          g.font = `700 24px ${font('mono')}`;
          const w = g.measureText(pill[0]!).width + 40;
          g.fillStyle = pill[1]!;
          roundRect(g, 1120 - w, y + 26, w, 42, 21);
          g.fill();
          g.fillStyle = pill[2]!;
          g.fillText(pill[0]!, 1140 - w, y + 56);
        });
      }),
    [notes, sent, replied],
  );
}

function Laptop({ c, active, notes, sent, replied }: { c: Palette; active: boolean; notes: RoomNote[]; sent: number; replied: number }) {
  const screen = useScreen(notes, sent, replied);
  const { model, pivot, base } = useLaptop(LAPTOP_W, screen);
  const shut = useRef(active ? 0 : CLOSE);
  useFrame((_, dt) => {
    shut.current += ((active ? 0 : CLOSE) - shut.current) * Math.min(1, dt * 3);
    pivot.rotation.x = base + shut.current;
  });

  return (
    <group position={[-0.15, TABLE_H + 0.04, 0.05]} rotation-y={0.12}>
      <primitive object={model} />
      {/* Screen light on the table and on the person sitting there. */}
      {active && <pointLight position={[0, 0.6, 0.5]} color="#9fb3ff" intensity={c.night ? 1.4 : 0.4} distance={2.5} />}
    </group>
  );
}

function Replies({ c, replied }: { c: Palette; replied: number }) {
  const image = useEnvelopeImage();
  const face = useMemo(() => canvasTexture(512, 361, (g) => g.drawImage(image, 0, 0, 512, 361)), [image]);
  const n = Math.min(replied, 6);
  const label = useMemo(
    () => labelTexture([{ text: replied === 1 ? '1 reply' : `${replied} replies`, size: 22, weight: 700, color: c.night ? '#f2ede4' : '#1f2638', font: 'mono' }], 160, 36),
    [replied, c.night],
  );
  if (n === 0) return null;
  return (
    <group position={[0.85, TABLE_H + 0.045, 0.1]}>
      {Array.from({ length: n }, (_, i) => (
        <group key={i} position={[(i % 2) * 0.02, i * 0.012, (i % 3) * 0.015]} rotation-y={(i - n / 2) * 0.09}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.42, 0.006, 0.3]} />
            <meshStandardMaterial color="#efe3cc" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.0035, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[0.42, 0.3]} />
            <meshStandardMaterial map={face} roughness={0.85} />
          </mesh>
        </group>
      ))}
      {/* A wax seal on the top one. */}
      <mesh position={[0.02, n * 0.012 + 0.006, 0.02]}>
        <cylinderGeometry args={[0.035, 0.035, 0.008, 24]} />
        <meshStandardMaterial color={c.action} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.002, 0.26]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.42, 0.095]} />
        <meshBasicMaterial map={label} transparent toneMapped={false} />
      </mesh>
      {c.night && <Halo position={[0.02, n * 0.012 + 0.04, 0.02]} size={0.35} color={c.action} opacity={0.4} />}
    </group>
  );
}

export function OutreachLaptop({ c, active, notes, sent, replied }: { c: Palette; active: boolean; notes: RoomNote[]; sent: number; replied: number }) {
  return (
    <>
      <Table c={c} w={2.4} d={1.2} />
      <Laptop c={c} active={active} notes={notes} sent={sent} replied={replied} />
      <Replies c={c} replied={replied} />
    </>
  );
}

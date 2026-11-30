import { PerformanceMonitor, View } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useState } from 'react';

/** The shared canvas (see stage.tsx). Fixed behind nothing and above the page, transparent, and
 *  click-through: each <View> paints only inside its own element. Quality drops on slow GPUs. */
export default function Stage3D() {
  const [dpr, setDpr] = useState(1.5);
  return (
    <Canvas
      className="stage-canvas"
      aria-hidden="true"
      eventSource={document.getElementById('root')!}
      eventPrefix="client"
      dpr={dpr}
      gl={{ antialias: true, alpha: true }}
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 1 }}
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(1.5)} />
      <View.Port />
    </Canvas>
  );
}

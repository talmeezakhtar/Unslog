import { createContext, lazy, Suspense, useContext, useEffect, useState, type ReactNode } from 'react';

/*
 * One WebGL canvas for the whole app. Browsers cap live WebGL contexts (and each one costs
 * memory), so every 3D spot on a page draws into this single fixed, full-screen canvas through
 * drei's <View>, which scissors each scene into its own element's box.
 *
 * This file stays tiny and three-free: the canvas (and three.js with it) is only downloaded and
 * mounted while at least one 3D view is on screen. A view calls useStage() to register.
 */
const Stage3D = lazy(() => import('./Stage3D'));

const StageContext = createContext<(delta: number) => void>(() => {});

export function StageProvider({ children }: { children: ReactNode }) {
  const [views, setViews] = useState(0);
  return (
    <StageContext.Provider value={(delta) => setViews((n) => n + delta)}>
      {children}
      {views > 0 && (
        <Suspense fallback={null}>
          <Stage3D />
        </Suspense>
      )}
    </StageContext.Provider>
  );
}

/** Call from any component that renders a 3D <View>; keeps the shared canvas mounted while it lives. */
export function useStage(enabled = true) {
  const register = useContext(StageContext);
  useEffect(() => {
    if (!enabled) return;
    register(1);
    return () => register(-1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
}

/** Whether to render 3D at all: WebGL2 available and the visitor hasn't asked for less motion. */
export function canRender3d(): boolean {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

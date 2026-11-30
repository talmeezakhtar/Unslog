import { useEffect, useRef } from 'react';

/*
 * Night silk behind the sign-in card: a WebGL fragment shader, no libraries. The cloth is a
 * height field of slow, domain-warped folds; the shader works out each pixel's surface normal
 * and lights it like satin: a broad diffuse fold, a narrow sheen that runs along the weave
 * (anisotropic), a warm rim from below in signal orange, fine grain so it never bands, and a
 * vignette that keeps the card the brightest thing on screen.
 *
 * Renders at up to 1.5x pixel density, pauses while the tab is hidden, holds still when reduced
 * motion is on, and falls back to a plain night gradient (the page's own background) without
 * WebGL.
 */

const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
out vec4 outColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return v;
}

// The cloth: long diagonal folds, bent by slow warping so they never repeat.
float cloth(vec2 uv, float t) {
  // Noise only bends the folds (low frequency); the folds themselves are smooth waves, so the
  // light runs along them in long soft bands instead of breaking into veins.
  vec2 q = vec2(fbm(uv * 0.45 + t * 0.03), fbm(uv * 0.45 - t * 0.025 + 5.2));
  vec2 w = uv + 1.1 * q;
  return sin(w.x * 1.6 + w.y * 2.4 + t * 0.15) * 0.6
       + sin(w.x * -0.9 + w.y * 1.2 - t * 0.1 + 1.7) * 0.4
       + sin(w.x * 3.1 - w.y * 0.7 + t * 0.07) * 0.1;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = (frag - 0.5 * uRes) / uRes.y * 2.6;
  float t = uTime;

  // Surface normal from the height field.
  float e = 1.5 / uRes.y;
  float h = cloth(uv, t);
  float hx = cloth(uv + vec2(e, 0.0), t) - h;
  float hy = cloth(uv + vec2(0.0, e), t) - h;
  vec3 n = normalize(vec3(-hx / e * 0.55, -hy / e * 0.55, 1.0));

  vec3 light = normalize(vec3(-0.45, 0.6, 0.66));
  vec3 view = vec3(0.0, 0.0, 1.0);
  vec3 halfv = normalize(light + view);

  // Satin: soft diffuse, and a sheen stretched along the weave direction.
  float diff = clamp(dot(n, light) * 0.6 + 0.4, 0.0, 1.0); // wrapped: satin never goes fully black
  vec3 weave = normalize(vec3(0.82, 0.57, 0.0));
  float th = dot(halfv, weave) - dot(n, weave) * dot(halfv, n);
  float sheen = pow(clamp(1.0 - abs(th) * 1.0, 0.0, 1.0), 3.2) * smoothstep(0.25, 0.85, diff);
  float spec = pow(clamp(dot(n, halfv), 0.0, 1.0), 28.0);

  vec3 deep = vec3(0.006, 0.009, 0.026);
  vec3 body = vec3(0.040, 0.060, 0.160);
  vec3 lit = vec3(0.30, 0.38, 0.75);
  vec3 col = mix(deep, body, pow(diff, 2.6));
  col += lit * sheen * 0.3 + vec3(0.8, 0.85, 1.0) * spec * 0.08;

  // Warm rim from below: signal orange caught in the folds that face down.
  float rim = pow(clamp(-n.y * 1.6 + 0.1, 0.0, 1.0), 2.0) * smoothstep(0.9, -0.6, uv.y);
  col += vec3(1.0, 0.48, 0.16) * rim * 0.32;

  // Vignette, then grain so the gradients never band.
  vec2 c = frag / uRes - 0.5;
  col *= 1.0 - dot(c, c) * 1.15;
  col += (hash(frag + fract(t) * 91.0) - 0.5) * 0.018;

  // To sRGB.
  outColor = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), 1.0);
}`;

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
  return s;
}

export function SilkBackground({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!canvas || !gl) return; // CSS background shows instead

    let prog: WebGLProgram;
    try {
      prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
    } catch (err) {
      console.warn('Silk background unavailable:', err);
      return;
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uTime = gl.getUniformLocation(prog, 'uTime');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const start = performance.now() - 40000; // start mid-drift, not from a uniform first frame
    const draw = (now: number) => {
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, (now - start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const loop = (now: number) => {
      if (!document.hidden) draw(now);
      frame = requestAnimationFrame(loop);
    };
    if (still) draw(performance.now());
    else frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" style={{ width: '100%', height: '100%', display: 'block' }} />;
}

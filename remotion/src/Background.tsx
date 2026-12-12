import React from 'react';
import {AbsoluteFill, OffthreadVideo, random, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Background as Bg} from './types';

type Size = {w: number; h: number};

// ---------- helpers ----------
const shade = (hex: string, k: number, fogMix = 0, fog = '#9fd8ff') => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, b] = p(hex);
  const [fr, fg, fb] = p(fog);
  const m = (c: number, f: number) => Math.round(Math.min(255, c * k) * (1 - fogMix) + f * fogMix);
  return `rgb(${m(r, fr)},${m(g, fg)},${m(b, fb)})`;
};

// ---------- PARKOUR: original first-person voxel runner over floating blocks ----------
const PALETTE = ['#ff5ea8', '#5ee7ff', '#ffd23f', '#7cff6b', '#b18cff', '#ff8a3d', '#4dffd2'];
const SPACING = 5.2;
const blockAt = (i: number) => ({
  x: Math.sin(i * 0.9) * 2.2 + (random(`px${i}`) - 0.5) * 1.6,
  y: Math.sin(i * 0.37) * 0.9 + (random(`py${i}`) - 0.5) * 0.8,
  z: i * SPACING,
  w: 1.6 + random(`pw${i}`) * 1.2,
  d: 1.6 + random(`pd${i}`) * 1.0,
  color: PALETTE[Math.floor(random(`pc${i}`) * PALETTE.length)],
});

const Parkour: React.FC<Size> = ({w, h}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const speed = 7.5; // units per second
  const p = t * speed;
  const k = Math.floor(p / SPACING);
  const frac = p / SPACING - k;
  const a = blockAt(k);
  const b = blockAt(k + 1);
  const ease = frac * frac * (3 - 2 * frac);
  const camX = a.x + (b.x - a.x) * ease;
  const camY = a.y + (b.y - a.y) * frac + 1.7 + Math.sin(frac * Math.PI) * 1.4;
  const camZ = p - 1.2;
  const f = Math.min(w, h) * 1.05;
  const cx = w / 2 + Math.sin(t * 1.3) * 12;
  const cy = h * 0.36;
  const roll = (b.x - a.x) * 1.6 * Math.sin(frac * Math.PI);

  const proj = (x: number, y: number, z: number) => {
    const zr = Math.max(0.35, z - camZ);
    return [cx + (f * (x - camX)) / zr, cy - (f * (y - camY)) / zr] as const;
  };
  const poly = (pts: (readonly [number, number])[]) => pts.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ');

  const blocks = [];
  for (let i = k + 22; i >= k - 1; i--) {
    const bl = blockAt(i);
    const zn = bl.z - bl.d / 2;
    const zf = bl.z + bl.d / 2;
    if (zf - camZ < 0.4) continue;
    const l = bl.x - bl.w / 2;
    const r = bl.x + bl.w / 2;
    const top = bl.y;
    const bot = bl.y - 1.4;
    const dist = Math.min(1, Math.max(0, (bl.z - camZ) / (SPACING * 20)));
    const fog = dist * 0.85;
    const faces: React.ReactNode[] = [];
    // sides
    if (camX < l) faces.push(<polygon key="l" points={poly([proj(l, top, zn), proj(l, top, zf), proj(l, bot, zf), proj(l, bot, zn)])} fill={shade(bl.color, 0.55, fog)} />);
    if (camX > r) faces.push(<polygon key="r" points={poly([proj(r, top, zn), proj(r, top, zf), proj(r, bot, zf), proj(r, bot, zn)])} fill={shade(bl.color, 0.55, fog)} />);
    // front
    faces.push(<polygon key="f" points={poly([proj(l, top, zn), proj(r, top, zn), proj(r, bot, zn), proj(l, bot, zn)])} fill={shade(bl.color, 0.72, fog)} />);
    // top + voxel grid
    if (camY > top) {
      faces.push(<polygon key="t" points={poly([proj(l, top, zn), proj(r, top, zn), proj(r, top, zf), proj(l, top, zf)])} fill={shade(bl.color, 1.05, fog)} />);
      for (let g = 1; g < 4; g++) {
        const gx = l + ((r - l) * g) / 4;
        const gz = zn + ((zf - zn) * g) / 4;
        const s1 = proj(gx, top, zn), e1 = proj(gx, top, zf);
        const s2 = proj(l, top, gz), e2 = proj(r, top, gz);
        faces.push(<line key={`gx${g}`} x1={s1[0]} y1={s1[1]} x2={e1[0]} y2={e1[1]} stroke="rgba(0,0,0,0.18)" strokeWidth={2} />);
        faces.push(<line key={`gz${g}`} x1={s2[0]} y1={s2[1]} x2={e2[0]} y2={e2[1]} stroke="rgba(0,0,0,0.18)" strokeWidth={2} />);
      }
    }
    blocks.push(<g key={i}>{faces}</g>);
  }

  const islands = Array.from({length: 7}, (_, i) => {
    const x = ((random(`ix${i}`) * w * 1.6 - t * 6 * (i + 1)) % (w * 1.6) + w * 1.6) % (w * 1.6) - w * 0.3;
    const y = h * (0.12 + random(`iy${i}`) * 0.18);
    const s = 40 + random(`is${i}`) * 90;
    return <ellipse key={i} cx={x} cy={y} rx={s} ry={s * 0.28} fill="rgba(255,255,255,0.55)" />;
  });

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{position: 'absolute', inset: 0}}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b1c8c" />
          <stop offset="0.45" stopColor="#ff6fb5" />
          <stop offset="0.7" stopColor="#ffb86b" />
          <stop offset="1" stopColor="#2a0f4f" />
        </linearGradient>
        <radialGradient id="sun">
          <stop offset="0" stopColor="#fff6c9" />
          <stop offset="1" stopColor="#ffb86b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g transform={`rotate(${roll} ${w / 2} ${h / 2})`}>
        <rect x={-w} y={-h} width={w * 3} height={h * 3} fill="url(#sky)" />
        <circle cx={w * 0.7} cy={h * 0.3} r={Math.min(w, h) * 0.22} fill="url(#sun)" />
        {islands}
        {blocks}
      </g>
    </svg>
  );
};

// ---------- SATISFYING: hypnotic rotating rainbow squares ----------
const Satisfying: React.FC<Size> = ({w, h}) => {
  const frame = useCurrentFrame();
  const n = 46;
  const base = Math.hypot(w, h) * 0.62;
  return (
    <AbsoluteFill style={{background: '#0b0614'}}>
      <svg width={w} height={h} viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`}>
        {Array.from({length: n}, (_, i) => {
          const s = base * Math.pow(0.93, i);
          const rot = Math.sin(frame / 45 - i * 0.12) * 60 + frame * 0.4;
          const hue = (frame * 2 + i * 9) % 360;
          return (
            <rect key={i} x={-s / 2} y={-s / 2} width={s} height={s} rx={s * 0.18} fill="none"
              stroke={`hsl(${hue} 95% 62%)`} strokeWidth={Math.max(3, s * 0.03)} transform={`rotate(${rot})`} />
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

// ---------- HYPERSPACE: warp-speed star streaks ----------
const Hyperspace: React.FC<Size> = ({w, h}) => {
  const frame = useCurrentFrame();
  const stars = 260;
  const f = Math.min(w, h) * 0.6;
  const lines = [];
  for (let i = 0; i < stars; i++) {
    const x = (random(`sx${i}`) - 0.5) * 40;
    const y = (random(`sy${i}`) - 0.5) * 40;
    const z0 = random(`sz${i}`) * 60;
    const z = ((z0 - frame * 0.9) % 60 + 60) % 60 + 0.5;
    const zt = z + 3;
    const x1 = w / 2 + (x * f) / z, y1 = h / 2 + (y * f) / z;
    const x2 = w / 2 + (x * f) / zt, y2 = h / 2 + (y * f) / zt;
    const hue = 180 + random(`sh${i}`) * 120;
    lines.push(<line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={`hsl(${hue} 100% ${70 + 20 * (1 - z / 60)}%)`} strokeWidth={Math.max(1.5, 8 / z)} strokeLinecap="round" opacity={Math.min(1, 1.6 - z / 45)} />);
  }
  return (
    <AbsoluteFill style={{background: 'radial-gradient(circle at 50% 50%, #1a1060 0%, #05010f 70%)'}}>
      <svg width={w} height={h}>{lines}</svg>
    </AbsoluteFill>
  );
};

// ---------- LIQUID: morphing neon blobs ----------
const Liquid: React.FC<Size> = ({w, h}) => {
  const frame = useCurrentFrame();
  const t = frame / 30;
  const colors = ['#ff2d95', '#00e5ff', '#ffe600', '#7c4dff', '#00ff95'];
  return (
    <AbsoluteFill style={{background: '#12001f', overflow: 'hidden'}}>
      <svg width={w} height={h} style={{filter: 'blur(60px) saturate(1.4)'}}>
        {colors.map((c, i) => (
          <circle key={i} cx={w / 2 + Math.sin(t * (0.6 + i * 0.17) + i) * w * 0.35} cy={h / 2 + Math.cos(t * (0.5 + i * 0.13) + i * 2) * h * 0.35}
            r={Math.min(w, h) * (0.28 + 0.08 * Math.sin(t + i))} fill={c} opacity={0.85} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

// ---------- SPOOKY: drifting fog, flicker, red pulse ----------
const Spooky: React.FC<Size> = ({w, h}) => {
  const frame = useCurrentFrame();
  const t = frame / 30;
  const flicker = random(`fl${Math.floor(frame / 3)}`) > 0.93 ? 0.35 : 1;
  return (
    <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 60%, #2b0b12 0%, #050203 75%)', opacity: flicker}}>
      <svg width={w} height={h} style={{filter: 'blur(40px)'}}>
        {Array.from({length: 9}, (_, i) => (
          <ellipse key={i} cx={((random(`fx${i}`) * w + t * (20 + i * 8)) % (w * 1.4)) - w * 0.2} cy={h * (0.3 + random(`fy${i}`) * 0.6)}
            rx={w * 0.4} ry={h * 0.08} fill={`rgba(200,200,220,${0.08 + random(`fo${i}`) * 0.1})`} />
        ))}
      </svg>
      <AbsoluteFill style={{background: `rgba(160,0,0,${0.12 + 0.12 * Math.max(0, Math.sin(t * 1.7))})`, mixBlendMode: 'overlay'}} />
    </AbsoluteFill>
  );
};

export const Background: React.FC<{bg: Bg; w: number; h: number}> = ({bg, w, h}) => {
  if (bg.type === 'video') {
    return (
      <AbsoluteFill>
        <OffthreadVideo src={staticFile(bg.src)} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />
      </AbsoluteFill>
    );
  }
  const C = {parkour: Parkour, satisfying: Satisfying, hyperspace: Hyperspace, liquid: Liquid, spooky: Spooky}[bg.style] ?? Parkour;
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <C w={w} h={h} />
    </AbsoluteFill>
  );
};

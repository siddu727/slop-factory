import React from 'react';
import {AbsoluteFill, interpolate, random, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Scene} from '../types';
import {Car, Cat, Excavator, House, MoneyBag, Person, Tag, Tree} from './Cast';

const W = 1080;
const H = 1920;
const G = 860; // ground line
const PX0 = 200; // pit left
const PX1 = 880; // pit right
const PB = 1230; // pit bottom
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

const ME = {shirt: '#FF8A1F', hair: '#3B2416'};
const BRO = {shirt: '#3FA7E0', hair: '#1B1B1B', hairStyle: 'spiky' as const};

type Ctx = {t: number; lt: number; p: number; key: string; idx: number; keys: string[]};

// ---------- shared backdrops ----------
const Sky: React.FC<{mode: 'day' | 'night' | 'sunset'; t: number}> = ({mode, t}) => {
  const [a, b] = mode === 'night' ? ['#070C22', '#1E2A52'] : mode === 'sunset' ? ['#FF7A45', '#FFD07A'] : ['#7CC4F2', '#CDEBFB'];
  return (
    <>
      <defs><linearGradient id={`sky-${mode}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs>
      <rect width={W} height={G + 10} fill={`url(#sky-${mode})`} />
      {mode === 'night'
        ? Array.from({length: 60}).map((_, i) => (
            <circle key={i} cx={random(`sx${i}`) * W} cy={random(`sy${i}`) * G * 0.8} r={1.5 + random(`sr${i}`) * 2.5} fill="#fff" opacity={0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i))} />
          ))
        : [0, 1, 2].map((i) => {
            const cx = ((random(`c${i}`) * W + t * (18 + i * 8)) % (W + 400)) - 200;
            const cy = 200 + i * 130;
            return (
              <g key={i} opacity={0.9}>
                <ellipse cx={cx} cy={cy} rx={110} ry={34} fill="#fff" />
                <ellipse cx={cx - 50} cy={cy - 20} rx={60} ry={34} fill="#fff" />
                <ellipse cx={cx + 40} cy={cy - 26} rx={70} ry={40} fill="#fff" />
              </g>
            );
          })}
    </>
  );
};

const City: React.FC<{night?: boolean}> = ({night}) => (
  <g opacity={night ? 1 : 0.55}>
    {[[40, 330], [150, 460], [270, 380], [380, 520], [520, 300], [640, 440], [760, 360], [880, 480], [990, 340]].map(([x, h], i) => (
      <g key={i}>
        <rect x={x} y={G - h} width={105} height={h} fill={night ? '#1A2140' : '#8FA9C6'} />
        {night
          ? Array.from({length: Math.floor(h / 60)}).map((_, k) => (
              <rect key={k} x={x + 20 + (k % 2) * 40} y={G - h + 25 + k * 55} width={22} height={26} fill={random(`w${i}-${k}`) > 0.4 ? '#FFD45C' : '#2a3358'} />
            ))
          : null}
      </g>
    ))}
  </g>
);

const Soil: React.FC = () => (
  <g>
    <rect y={G} width={W} height={H - G} fill="#7B4A26" />
    <rect y={G + 300} width={W} height={H - G - 300} fill="#6A3D1E" />
    <rect y={G + 620} width={W} height={H - G - 620} fill="#57311A" />
    <rect y={H - 140} width={W} height={140} fill="#8E8E8E" />
    {Array.from({length: 46}).map((_, i) => (
      <ellipse key={i} cx={random(`st${i}`) * W} cy={G + 40 + random(`sty${i}`) * (H - G - 60)} rx={8 + random(`sw${i}`) * 16} ry={6 + random(`sh${i}`) * 9} fill="#4b2a14" opacity={0.55} />
    ))}
    {Array.from({length: 14}).map((_, i) => (
      <ellipse key={`b${i}`} cx={random(`bt${i}`) * W} cy={H - 110 + random(`bty${i}`) * 90} rx={30} ry={16} fill="#6f6f6f" />
    ))}
  </g>
);

const Grass: React.FC<{x0?: number; x1?: number; y?: number}> = ({x0 = 0, x1 = W, y = G}) => (
  <g>
    <rect x={x0} y={y - 14} width={x1 - x0} height={28} fill="#4CAF50" />
    <rect x={x0} y={y + 8} width={x1 - x0} height={8} fill="#3C8F40" />
  </g>
);

// ---------- build site (accumulating stages) ----------
type Build = {dig: number; slab: number; walls: number; wrap: number; glass: number; roof: number; mound: number; inside: number};

const BuildSite: React.FC<{b: Build; t: number; c: Ctx}> = ({b, t, c}) => {
  const depth = (PB - G) * b.dig;
  const wallTop = G + 40;
  const wallH = (PB - 60 - wallTop) * b.walls;
  const pile = Math.max(0, b.dig - b.wrap * 0.6 - b.mound * 0.4);
  return (
    <g>
      {/* pit cut */}
      {b.dig > 0 ? <rect x={PX0} y={G - 10} width={PX1 - PX0} height={depth + 10} fill="#2A190E" /> : null}
      {/* south yard cut (window side) */}
      {b.glass > 0 ? <path d={`M${PX1} ${PB - 60} L${W + 700} ${PB - 60} L${W + 700} ${G - 14} L${PX1 + 40 * (1 - b.glass)} ${G - 14} Z`} fill={c.key === 'next' ? '#1E2A52' : c.key === 'done' ? '#FFD07A' : '#CDEBFB'} opacity={b.glass} /> : null}
      {b.glass > 0 ? <rect x={PX1} y={PB - 70} width={W + 700 - PX1} height={16} fill="#4CAF50" opacity={b.glass} /> : null}
      {/* gravel + drains + slab */}
      {b.slab > 0 ? (
        <g>
          {Array.from({length: 40}).map((_, i) => (
            <circle key={i} cx={PX0 + 10 + random(`gv${i}`) * (PX1 - PX0 - 20)} cy={PB - 14 + random(`gvy${i}`) * 10} r={7} fill="#A7A7A7" opacity={Math.min(1, b.slab * 3)} />
          ))}
          <circle cx={PX0 + 22} cy={PB - 24} r={16} fill="#FF7A1A" stroke="#B64E00" strokeWidth={4} opacity={Math.min(1, b.slab * 2)} />
          <circle cx={PX1 - 22} cy={PB - 24} r={16} fill="#FF7A1A" stroke="#B64E00" strokeWidth={4} opacity={Math.min(1, b.slab * 2)} />
          <rect x={PX0 + 40} y={PB - 30 - 34 * ease(b.slab * 1.4 - 0.4)} width={PX1 - PX0 - 80} height={34 * ease(b.slab * 1.4 - 0.4)} fill="#B9BDC2" />
          {b.slab > 0.5 ? <line x1={PX0 + 50} x2={PX1 - 50} y1={PB - 48} y2={PB - 48} stroke="#C0392B" strokeWidth={4} strokeDasharray="18 10" /> : null}
        </g>
      ) : null}
      {/* walls */}
      {b.walls > 0 ? (
        <g>
          {[PX0, PX1 - 46].map((x, k) => (
            <g key={k}>
              <rect x={x} y={PB - 64 - wallH} width={46} height={wallH} fill={k === 1 && b.glass > 0.5 ? '#9AD4F5' : '#A5AAB0'} />
              {Array.from({length: Math.floor(wallH / 40)}).map((_, r) => (
                <line key={r} x1={x} x2={x + 46} y1={PB - 64 - r * 40} y2={PB - 64 - r * 40} stroke={k === 1 && b.glass > 0.5 ? '#fff' : '#7d8288'} strokeWidth={k === 1 && b.glass > 0.5 ? 0 : 3} />
              ))}
              {!(k === 1 && b.glass > 0.5) ? <line x1={x + 23} x2={x + 23} y1={PB - 64} y2={PB - 64 - wallH} stroke="#C0392B" strokeWidth={4} /> : null}
            </g>
          ))}
          {b.glass > 0.5 ? (
            <g>
              <rect x={PX1 - 46} y={PB - 64 - wallH} width={46} height={wallH} fill="none" stroke="#fff" strokeWidth={6} />
              <line x1={PX1 - 23} x2={PX1 - 23} y1={PB - 64 - wallH} y2={PB - 64} stroke="#fff" strokeWidth={5} />
              <path d={`M${PX1 - 40} ${wallTop + 40} L${PX1 - 10} ${wallTop + 10}`} stroke="#fff" strokeWidth={6} opacity={0.7} />
            </g>
          ) : null}
        </g>
      ) : null}
      {/* waterproof + foam wrap */}
      {b.wrap > 0 ? (
        <g>
          <rect x={PX0 - 12} y={PB - 64 - wallH * b.wrap} width={12} height={wallH * b.wrap} fill="#151515" />
          <rect x={PX0 - 30} y={PB - 64 - wallH * ease(b.wrap * 1.5 - 0.5)} width={18} height={wallH * ease(b.wrap * 1.5 - 0.5)} fill="#F7A9C4" />
          {b.glass < 0.5 ? (
            <>
              <rect x={PX1} y={PB - 64 - wallH * b.wrap} width={12} height={wallH * b.wrap} fill="#151515" />
              <rect x={PX1 + 12} y={PB - 64 - wallH * ease(b.wrap * 1.5 - 0.5)} width={18} height={wallH * ease(b.wrap * 1.5 - 0.5)} fill="#F7A9C4" />
            </>
          ) : null}
        </g>
      ) : null}
      {/* interior */}
      {b.inside > 0 ? <Interior t={t} o={b.inside} wallTop={wallTop} /> : null}
      {/* roof: beams, deck */}
      {b.roof > 0 ? (
        <g>
          {Array.from({length: 7}).map((_, i) => {
            const k = ease(b.roof * 2.2 - i * 0.12);
            const y = interpolate(k, [0, 1], [-200, wallTop - 4]);
            return k > 0 ? <rect key={i} x={PX0 + 20 + i * 100} y={y} width={36} height={22} fill="#566573" stroke="#2c3e50" strokeWidth={3} /> : null;
          })}
          <rect x={PX0 - 30} y={wallTop - 40} width={(PX1 - PX0 + 60) * ease(b.roof * 2 - 1)} height={36} fill="#B9BDC2" />
        </g>
      ) : null}
      {/* earth mound + living roof */}
      {b.mound > 0 ? (
        <g>
          <path d={`M${PX0 - 160} ${G} Q${(PX0 + PX1) / 2} ${wallTop - 40 - 260 * b.mound} ${PX1 + 20} ${wallTop - 40} L${PX1 + 20} ${wallTop - 4} L${PX0 - 160} ${G} Z`} fill="#7B4A26" />
          <path d={`M${PX0 - 160} ${G} Q${(PX0 + PX1) / 2} ${wallTop - 40 - 260 * b.mound} ${PX1 + 20} ${wallTop - 40}`} stroke="#4CAF50" strokeWidth={26} fill="none"
            strokeDasharray="2000" strokeDashoffset={2000 * (1 - ease(b.mound * 1.6 - 0.6))} />
        </g>
      ) : null}
      {/* dirt pile from the dig (shrinks as it's pushed back) */}
      {pile > 0.02 && b.glass < 0.5 ? <ellipse cx={985} cy={G} rx={150 * Math.min(1, pile * 1.2)} ry={170 * pile} fill="#8B5A2B" /> : null}
      {b.dig > 0 && c.key === 'dig' ? (
        <Tag x={985} y={G - 170 * pile - 50} text="KEEP IT" size={36} bg="#fff" s={Math.min(1, b.dig * 3)} />
      ) : null}
    </g>
  );
};

const Interior: React.FC<{t: number; o: number; wallTop: number}> = ({t, o, wallTop}) => {
  const top = wallTop + 4;
  const bot = PB - 64;
  const flame = 1 + Math.sin(t * 18) * 0.12 + Math.sin(t * 7) * 0.08;
  const catX = 330 + ((t * 60) % 420);
  return (
    <g opacity={o}>
      <rect x={PX0 + 46} y={top} width={PX1 - PX0 - 92} height={bot - top} fill="#F1DDB8" />
      <rect x={PX0 + 46} y={bot - 26} width={PX1 - PX0 - 92} height={26} fill="#B87A44" />
      {/* pantry */}
      <rect x={PX0 + 60} y={top + 40} width={130} height={bot - top - 70} fill="#C9935A" />
      {[0, 1, 2, 3].map((r) => (
        <g key={r}>
          <rect x={PX0 + 60} y={top + 80 + r * 60} width={130} height={8} fill="#8a5a2b" />
          {[0, 1, 2, 3].map((j) => <rect key={j} x={PX0 + 70 + j * 30} y={top + 52 + r * 60} width={20} height={28} rx={4} fill={['#E74C3C', '#F1C40F', '#27AE60', '#E67E22'][(r + j) % 4]} />)}
        </g>
      ))}
      {/* stove */}
      <rect x={510} y={bot - 130} width={90} height={104} rx={10} fill="#2d2d2d" />
      <rect x={545} y={top} width={22} height={bot - 130 - top} fill="#555" />
      <g transform={`translate(555 ${bot - 70}) scale(${flame})`}>
        <path d="M0 -36 Q22 -6 0 20 Q-22 -6 0 -36 Z" fill="#FF7A1A" />
        <path d="M0 -14 Q10 2 0 14 Q-10 2 0 -14 Z" fill="#FFD45C" />
      </g>
      {/* bed */}
      <rect x={650} y={bot - 70} width={170} height={44} rx={10} fill="#3FA7E0" />
      <rect x={650} y={bot - 84} width={50} height={28} rx={10} fill="#fff" />
      <Person x={300 + 0} y={bot - 26} s={0.42} t={t} {...ME} wave />
      <Person x={440} y={bot - 26} s={0.42} t={t + 1} {...BRO} />
      <Cat x={catX} y={bot - 26} s={0.45} t={t} walk />
    </g>
  );
};

const stagesFor = (keys: string[], idx: number, p: number): Build => {
  const at = (k: string) => {
    const i = keys.indexOf(k);
    if (i < 0) return idx >= keys.length ? 1 : 0;
    return idx > i ? 1 : idx === i ? ease(p * 1.35) : 0;
  };
  return {dig: at('dig'), slab: at('foundation'), walls: at('walls'), wrap: at('wrap'), glass: at('windows'), roof: Math.min(1, at('roof') * 1.0),
    mound: at('roof') > 0 ? Math.max(0, at('roof') * 2 - 1) : 0, inside: at('inside')};
};

// ---------- per-scene drawings ----------
const SceneArt: React.FC<{c: Ctx}> = ({c}) => {
  const {t, lt, p, key} = c;
  const build = stagesFor(c.keys, c.idx, p);
  switch (key) {
    case 'intro': {
      const pulse = 1 + Math.sin(t * 3) * 0.05;
      return (
        <>
          <Sky mode="night" t={t} />
          <g transform={`translate(800 560) scale(${pulse * 0.85})`}>
            {Array.from({length: 14}).map((_, i) => (
              <rect key={i} x={-6} y={-260 - Math.sin(t * 4 + i) * 30} width={12} height={90} fill="#FF5A2A" opacity={0.7} transform={`rotate(${i * (360 / 14) + t * 20})`} />
            ))}
            <circle r={150} fill="#FF3B1F" />
            <circle r={115} fill="#FF7A2A" />
            <circle r={70} fill="#FFB347" opacity={0.8} />
          </g>
          <City night />
          <Soil />
          <Grass />
          <House x={300} y={G} s={0.9} lit />
          <Person x={620} y={G + 2} s={0.8} t={t} {...ME} point />
          <Tag x={620} y={G - 280} text="!" size={60} bg="#FF3B30" fg="#fff" s={spring({frame: Math.round(lt * 30), fps: 30}) * (0.9 + Math.sin(t * 8) * 0.08)} />
        </>
      );
    }
    case 'money': {
      const bag = spring({frame: Math.round((lt - 1.2) * 30), fps: 30, config: {damping: 9}});
      const carX = interpolate(lt, [0, 3], [560, 1400], {extrapolateRight: 'clamp'});
      return (
        <>
          <Sky mode="day" t={t} />
          <City />
          <Soil />
          <Grass />
          <House x={180} y={G} s={0.75} sold={Math.min(1, lt * 2)} />
          <Car x={carX} y={G + 4} s={0.8} t={t} />
          <Person x={470} y={G + 2} s={0.85} t={t} {...ME} wave={lt > 1.5} />
          <Person x={640} y={G + 2} s={0.85} t={t + 0.5} {...BRO} jump={lt > 1.5} />
          <Cat x={820} y={G + 2} s={0.8} t={t} />
          <g opacity={bag > 0.01 ? 1 : 0}><MoneyBag x={560} y={G - 330} s={bag * 1.1} /></g>
          {bag > 0.3 ? <Tag x={560} y={G - 620} text="$500,000" size={64} s={bag} /> : null}
        </>
      );
    }
    case 'land': {
      const walk = interpolate(lt, [0, 3.5], [-150, 420], {extrapolateRight: 'clamp'});
      const walking = lt < 3.5;
      return (
        <>
          <Sky mode="day" t={t} />
          <path d={`M0 ${G - 260} Q270 ${G - 480} 560 ${G - 300} T1080 ${G - 340} L1080 ${G} L0 ${G} Z`} fill="#5DBB63" />
          <path d={`M0 ${G - 120} Q380 ${G - 300} 760 ${G - 140} T1080 ${G - 180} L1080 ${G} L0 ${G} Z`} fill="#4CAF50" />
          {[[120, G - 330], [210, G - 380], [690, G - 330], [800, G - 360], [900, G - 340], [980, G - 360]].map(([x, y], i) => <Tree key={i} x={x} y={y} s={0.55} t={t} />)}
          <Soil />
          <Grass />
          <path d={`M600 ${G - 8} Q760 ${G - 60} 1080 ${G - 40}`} stroke="#C8A06A" strokeWidth={26} fill="none" />
          {Array.from({length: 9}).map((_, i) => <rect key={i} x={20 + i * 60} y={G - 70} width={12} height={70} fill="#A0522D" />)}
          <rect x={20} y={G - 60} width={500} height={10} fill="#A0522D" />
          <g transform={`translate(860 ${G}) rotate(${Math.sin(t * 2) * 2})`}>
            <rect x={-8} y={-190} width={16} height={190} fill="#7A4B2A" />
            <rect x={-120} y={-260} width={240} height={110} rx={10} fill="#fff" stroke="#111" strokeWidth={6} />
            <text x={0} y={-212} textAnchor="middle" fontFamily="Anton" fontSize={44} fill="#E5322D">SOLD</text>
            <text x={0} y={-166} textAnchor="middle" fontFamily="Anton" fontSize={36} fill="#111">40 ACRES</text>
          </g>
          <Person x={walk} y={G + 2} s={0.7} t={t} {...ME} walk={walking} />
          <Person x={walk - 130} y={G + 2} s={0.7} t={t + 0.3} {...BRO} walk={walking} />
          <Cat x={walk + 110} y={G + 2} s={0.6} t={t} walk={walking} />
        </>
      );
    }
    case 'site': {
      const slope = `M0 ${G - 420} Q300 ${G - 430} 620 ${G - 200} T1080 ${G - 20} L1080 ${G} L0 ${G} Z`;
      return (
        <>
          <Sky mode="day" t={t} />
          <g transform={`translate(930 230)`}>
            {Array.from({length: 12}).map((_, i) => <rect key={i} x={-5} y={-170} width={10} height={60} fill="#FFD23F" transform={`rotate(${i * 30 + t * 25})`} />)}
            <circle r={90} fill="#FFD23F" />
          </g>
          {[0, 1, 2].map((i) => (
            <line key={i} x1={880 - i * 60} y1={300 + i * 40} x2={520 - i * 120} y2={G - 300 + i * 80} stroke="#FFE680" strokeWidth={14} opacity={0.35 + 0.25 * Math.sin(t * 3 + i)} strokeLinecap="round" />
          ))}
          <path d={slope} fill="#4CAF50" />
          <Soil />
          <Grass />
          <Tree x={90} y={G - 420} s={0.7} t={t} />
          <Tree x={220} y={G - 425} s={0.6} t={t} />
          <ellipse cx={330} cy={G - 400} rx={60} ry={34} fill="#8E9AA3" />
          <path d={`M330 ${G - 390} Q420 ${G - 330} 500 ${G - 260} T700 ${G - 120} T820 ${G - 40}`} stroke="#4FB3F0" strokeWidth={22} fill="none" strokeLinecap="round" />
          <path d={`M330 ${G - 390} Q420 ${G - 330} 500 ${G - 260} T700 ${G - 120} T820 ${G - 40}`} stroke="#BFE6FA" strokeWidth={8} fill="none" strokeDasharray="30 40" strokeDashoffset={-t * 120} strokeLinecap="round" />
          <ellipse cx={850} cy={G - 26} rx={90} ry={22} fill="#4FB3F0" />
          <Tag x={360} y={G - 500} text="SPRING" size={36} bg="#fff" s={Math.min(1, lt * 2)} />
          <Tag x={760} y={G - 470} text="SOUTH SLOPE" size={36} bg="#fff" s={Math.min(1, Math.max(0, lt - 1) * 2)} />
          <Person x={560} y={G - 205} s={0.6} t={t} {...ME} point />
          <Cat x={650} y={G - 150} s={0.5} t={t} />
        </>
      );
    }
    case 'dig': case 'temp': case 'foundation': case 'walls': case 'wrap': case 'windows': case 'roof': case 'inside': case 'done': case 'next': {
      const night = key === 'next';
      const sunset = key === 'done';
      return (
        <>
          <Sky mode={night ? 'night' : sunset ? 'sunset' : 'day'} t={t} />
          {night ? (
            <g opacity={0.75}>
              {[0, 1, 2].map((i) => (
                <path key={i} d={`M-100 ${260 + i * 70} Q270 ${180 + i * 60 + Math.sin(t * 1.6 + i) * 60} 540 ${280 + i * 50} T1180 ${240 + i * 70}`} stroke={['#FF3B5C', '#7CFF8A', '#FF6A3D'][i]} strokeWidth={46 - i * 8} fill="none" opacity={0.5} strokeLinecap="round" />
              ))}
            </g>
          ) : null}
          {key === 'windows' || sunset ? (
            <g transform={`translate(960 ${sunset ? 520 : 260})`}>
              {Array.from({length: 12}).map((_, i) => <rect key={i} x={-5} y={-160} width={10} height={50} fill="#FFD23F" transform={`rotate(${i * 30 + t * 25})`} />)}
              <circle r={85} fill={sunset ? '#FF8C3A' : '#FFD23F'} />
            </g>
          ) : null}
          {key !== 'dig' ? <Tree x={70} y={G - 4} s={0.7} t={t} /> : null}
          <Soil />
          <Grass x0={0} x1={PX0 - 10} />
          <Grass x0={PX1 + 10} x1={W} />
          <BuildSite b={build} t={t} c={c} />
          {key === 'dig' ? <Excavator x={100} y={G - 4} s={0.85} t={t} dig={p < 0.85} /> : null}
          {key === 'dig' && p < 0.85 ? (
            // clods of dirt flying from the pit to the pile, timed to the bucket swing
            [0, 1, 2].map((i) => {
              const k = ((t * 2.6) / (Math.PI * 2) + i * 0.33) % 1;
              return <circle key={i} cx={interpolate(k, [0, 1], [540, 985])} cy={G - 40 - Math.sin(k * Math.PI) * 220} r={14 - i * 2} fill="#8B5A2B" />;
            })
          ) : null}
          {key === 'dig' ? <Tag x={540} y={G + (PB - G) * build.dig * 0.5 + 10} text={`${Math.round(12 * build.dig)} FT DEEP`} size={40} bg="#fff" /> : null}
          {key === 'temp' ? <Thermo t={t} lt={lt} /> : null}
          {key === 'temp' ? Array.from({length: 40}).map((_, i) => (
            <circle key={i} cx={(random(`sn${i}`) * W + Math.sin(t + i) * 20) % W} cy={((random(`sny${i}`) * G + t * 140) % G)} r={6} fill="#fff" />
          )) : null}
          {key === 'windows' ? [0, 1, 2].map((i) => (
            <path key={i} d={`M${900 - i * 30} ${330 + i * 30} L${PX1 - 30} ${G + 80 + i * 60} L${PX1 - 260} ${G + 200 + i * 60}`} stroke="#FFE680" strokeWidth={18} fill="none" opacity={0.25 + 0.2 * Math.sin(t * 3 + i)} />
          )) : null}
          {key === 'foundation' ? <Person x={PX0 + 140} y={PB - 30 - 34 * ease(build.slab)} s={0.5} t={t} {...BRO} point /> : null}
          {key === 'walls' || key === 'wrap' ? <Person x={PX0 + 160} y={PB - 64} s={0.5} t={t} {...ME} wave={key === 'walls'} /> : null}
          {key === 'roof' ? <Person x={PX1 + 90} y={G - 6} s={0.55} t={t} {...BRO} point flip /> : null}
          {sunset || night ? (
            <rect x={PX1 - 46} y={G + 44} width={46} height={PB - 64 - G - 44} fill="#FFD45C" opacity={0.25 + 0.15 * Math.sin(t * 4)} />
          ) : null}
          {sunset ? (
            <>
              <Person x={PX1 + 60} y={G - 6} s={0.6} t={t} {...ME} jump />
              <Person x={PX1 + 150} y={G - 6} s={0.6} t={t + 0.4} {...BRO} jump flip />
              <Cat x={PX0 - 120} y={G - 6} s={0.55} t={t} />
              {Array.from({length: 30}).map((_, i) => (
                <rect key={i} x={random(`cf${i}`) * W} y={(random(`cfy${i}`) * 600 + lt * 260) % 900} width={14} height={22} fill={['#FF3B30', '#FFC400', '#3FA7E0', '#4CAF50'][i % 4]} transform={`rotate(${lt * 200 + i * 30} ${random(`cf${i}`) * W} ${(random(`cfy${i}`) * 600 + lt * 260) % 900})`} />
              ))}
            </>
          ) : null}
          {night ? <Faucet t={t} lt={lt} /> : null}
        </>
      );
    }
    case 'hidden': {
      // zoomed-out view: the finished cabin is just a hill
      const z = interpolate(p, [0, 1], [1, 0.72]);
      const carX = interpolate(lt, [0, 4], [-200, 1300], {extrapolateRight: 'clamp'});
      return (
        <>
          <Sky mode="day" t={t} />
          <rect y={G} width={W} height={H - G} fill="#7B4A26" />
          <g transform={`translate(${W / 2} ${G}) scale(${z}) translate(${-W / 2} ${-G})`}>
            <g transform={`translate(-600 0)`}><Soil /></g>
            <g transform={`translate(600 0)`}><Soil /></g>
            <Soil />
            <Grass x0={-700} x1={W + 700} />
            <BuildSite b={{...build, glass: 0, inside: 0}} t={t} c={c} />
            {[-420, -250, 1250, 1420].map((x, i) => <Tree key={i} x={x} y={G - 4} s={0.9} t={t} />)}
            <Tree x={300} y={G - 200} s={0.6} t={t} />
            <Tree x={700} y={G - 160} s={0.5} t={t} />
          </g>
          <Car x={carX} y={G + 2} s={0.6} t={t} color="#E74C3C" />
          <Tag x={540} y={G - 380} text="JUST A HILL?" size={52} bg="#fff" s={Math.min(1, lt * 2)} />
        </>
      );
    }
    default:
      return <Sky mode="day" t={t} />;
  }
};

const Thermo: React.FC<{t: number; lt: number}> = ({t, lt}) => {
  const fill = ease(lt / 1.5);
  return (
    <g transform={`translate(540 ${G + 120})`}>
      <rect x={-34} y={-10} width={68} height={260} rx={34} fill="#fff" stroke="#111" strokeWidth={6} />
      <rect x={-16} y={230 - 200 * fill * 0.6} width={32} height={200 * fill * 0.6 + 10} rx={16} fill="#E74C3C" />
      <circle cx={0} cy={260} r={46} fill="#E74C3C" stroke="#111" strokeWidth={6} />
      <Tag x={190} y={110} text="55°F ALL YEAR" size={42} s={fill} />
      <Tag x={-200} y={-150} text="-5°F" size={38} bg="#BFE6FA" s={Math.min(1, lt * 2)} />
    </g>
  );
};

const Faucet: React.FC<{t: number; lt: number}> = ({t, lt}) => {
  const dropY = (lt * 300) % 260;
  return (
    <g transform={`translate(140 ${G - 300})`}>
      <rect x={-6} y={-10} width={22} height={310} fill="#7f8c8d" />
      <rect x={0} y={0} width={140} height={44} rx={10} fill="#BDC3C7" stroke="#555" strokeWidth={5} />
      <rect x={100} y={30} width={40} height={60} rx={8} fill="#BDC3C7" stroke="#555" strokeWidth={5} />
      <rect x={30} y={-40} width={40} height={40} rx={6} fill="#E74C3C" />
      {lt < 2 ? <path d={`M120 ${100 + dropY} q-12 18 0 26 q12 -8 0 -26z`} fill="#4FB3F0" /> : null}
      {lt > 2 ? <Tag x={120} y={220} text="NO WATER?" size={44} bg="#FF3B30" fg="#fff" s={Math.min(1, (lt - 2) * 2)} /> : null}
    </g>
  );
};

export const BlackoutWorld: React.FC<{scenes: Scene[]}> = ({scenes}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  let idx = 0;
  for (let i = 0; i < scenes.length; i++) if (scenes[i].start <= t) idx = i;
  const s = scenes[idx];
  const lt = t - s.start;
  const p = Math.min(1, lt / Math.max(0.5, (s.end - s.start) * 0.8));
  const keys = scenes.map((x) => x.anim || '');
  const key = keys[idx];
  // a hard cut gets a quick pop; continuous build scenes get none
  const prev = keys[idx - 1] || '';
  const buildKeys = ['dig', 'temp', 'foundation', 'walls', 'wrap', 'windows', 'roof', 'inside'];
  const continuous = buildKeys.includes(key) && buildKeys.includes(prev);
  const pop = continuous ? 1 : interpolate(lt, [0, 0.25], [1.08, 1], {extrapolateRight: 'clamp'});
  const flash = continuous ? 0 : interpolate(lt, [0, 0.18], [0.5, 0], {extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{background: '#7CC4F2'}}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{transform: `scale(${pop})`}}>
        <SceneArt c={{t, lt, p, key, idx, keys}} />
      </svg>
      {flash > 0 ? <AbsoluteFill style={{background: '#fff', opacity: flash}} /> : null}
    </AbsoluteFill>
  );
};

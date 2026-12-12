import React from 'react';

// Flat-cartoon cast and props, drawn in SVG. All parts are animated by plain numbers passed in (t = seconds).

export type PersonProps = {
  x: number; y: number; s?: number; t: number;
  shirt?: string; hair?: string; pants?: string; skin?: string;
  walk?: boolean; wave?: boolean; jump?: boolean; point?: boolean; flip?: boolean; hairStyle?: 'short' | 'spiky';
};

export const Person: React.FC<PersonProps> = ({x, y, s = 1, t, shirt = '#FF8A1F', hair = '#3B2416', pants = '#2E3A59', skin = '#F2C79B', walk, wave, jump, point, flip, hairStyle = 'short'}) => {
  const swing = walk ? Math.sin(t * 9) * 28 : 0;
  const bob = walk ? Math.abs(Math.sin(t * 9)) * -6 : Math.sin(t * 2.2) * 2;
  const hop = jump ? -Math.abs(Math.sin(t * 6)) * 60 : 0;
  const blink = (t % 3.1) < 0.12 ? 0.1 : 1;
  const armR = wave ? -150 + Math.sin(t * 10) * 25 : point ? -95 : -swing * 0.8;
  const armL = jump ? 160 + Math.sin(t * 6) * 10 : swing * 0.8;
  const armR2 = jump ? -160 - Math.sin(t * 6) * 10 : armR;
  return (
    <g transform={`translate(${x} ${y + bob + hop}) scale(${flip ? -s : s} ${s})`}>
      <ellipse cx={0} cy={4 - hop / s} rx={42} ry={9} fill="rgba(0,0,0,0.18)" />
      {/* legs */}
      <g transform={`rotate(${swing} 0 -92)`}><rect x={-22} y={-96} width={22} height={92} rx={9} fill={pants} /><rect x={-26} y={-12} width={30} height={14} rx={7} fill="#1d1d1d" /></g>
      <g transform={`rotate(${-swing} 0 -92)`}><rect x={0} y={-96} width={22} height={92} rx={9} fill={pants} /><rect x={-2} y={-12} width={30} height={14} rx={7} fill="#1d1d1d" /></g>
      {/* back arm */}
      <g transform={`rotate(${armL} -30 -165)`}><rect x={-40} y={-168} width={19} height={78} rx={9} fill={shirt} /><circle cx={-30} cy={-88} r={11} fill={skin} /></g>
      {/* body */}
      <rect x={-36} y={-182} width={72} height={96} rx={24} fill={shirt} />
      <rect x={-36} y={-110} width={72} height={20} fill="rgba(0,0,0,0.08)" />
      {/* front arm */}
      <g transform={`rotate(${armR2} 30 -165)`}><rect x={21} y={-168} width={19} height={78} rx={9} fill={shirt} /><circle cx={30} cy={-88} r={11} fill={skin} /></g>
      {/* head */}
      <rect x={-10} y={-196} width={20} height={18} fill={skin} />
      <circle cx={0} cy={-232} r={42} fill={skin} />
      {hairStyle === 'spiky' ? (
        <path d="M-44 -238 L-40 -270 L-26 -258 L-16 -286 L0 -264 L14 -290 L24 -262 L40 -276 L44 -236 Q0 -262 -44 -238 Z" fill={hair} />
      ) : (
        <path d="M-44 -232 Q-46 -282 0 -280 Q46 -282 44 -232 Q30 -252 0 -252 Q-30 -252 -44 -232 Z" fill={hair} />
      )}
      <ellipse cx={-14} cy={-228} rx={5} ry={7 * blink} fill="#222" />
      <ellipse cx={14} cy={-228} rx={5} ry={7 * blink} fill="#222" />
      <circle cx={-26} cy={-212} r={7} fill="#F59C8A" opacity={0.6} />
      <circle cx={26} cy={-212} r={7} fill="#F59C8A" opacity={0.6} />
      <path d="M-13 -208 Q0 -196 13 -208" stroke="#7a3b2a" strokeWidth={4} fill="none" strokeLinecap="round" />
    </g>
  );
};

export const Cat: React.FC<{x: number; y: number; s?: number; t: number; walk?: boolean; flip?: boolean}> = ({x, y, s = 1, t, walk, flip}) => {
  const wag = Math.sin(t * 4) * 18;
  const step = walk ? Math.sin(t * 12) * 10 : 0;
  const blink = (t % 2.7) < 0.12 ? 0.1 : 1;
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <ellipse cx={0} cy={2} rx={46} ry={8} fill="rgba(0,0,0,0.18)" />
      <path d={`M-40 -34 Q-80 ${-60 - wag} ${-66 + wag / 2} -100`} stroke="#E8892B" strokeWidth={13} fill="none" strokeLinecap="round" />
      <rect x={-30 + step / 2} y={-26} width={12} height={26} rx={6} fill="#D9771C" />
      <rect x={20 - step / 2} y={-26} width={12} height={26} rx={6} fill="#D9771C" />
      <ellipse cx={0} cy={-36} rx={46} ry={26} fill="#F39A34" />
      <path d="M-20 -58 L-14 -14 M0 -61 L4 -12 M18 -58 L20 -16" stroke="#D9771C" strokeWidth={6} />
      <g transform="translate(46 -60)">
        <path d="M-18 -10 L-14 -38 L-2 -18 Z M18 -10 L14 -38 L2 -18 Z" fill="#F39A34" />
        <circle r={25} fill="#F39A34" />
        <ellipse cx={-9} cy={-3} rx={3.5} ry={5 * blink} fill="#222" />
        <ellipse cx={9} cy={-3} rx={3.5} ry={5 * blink} fill="#222" />
        <path d="M-4 7 L4 7 L0 11 Z" fill="#E86A7A" />
      </g>
    </g>
  );
};

export const Excavator: React.FC<{x: number; y: number; s?: number; t: number; dig: boolean}> = ({x, y, s = 1, t, dig}) => {
  // dig cycle: boom swings down into the pit, bucket curls, swings back to dump
  const c = dig ? (Math.sin(t * 2.6) + 1) / 2 : 0.3;
  const boom = -35 + c * 55;
  const stick = 40 + c * 50;
  const bucket = 20 - c * 70;
  return (
    <g transform={`translate(${x} ${y}) scale(${-s} ${s})`}>
      <rect x={-120} y={-50} width={240} height={50} rx={25} fill="#2b2b2b" />
      {[-90, -45, 0, 45, 90].map((k) => <circle key={k} cx={k} cy={-25} r={15} fill="#555" />)}
      <rect x={-100} y={-120} width={200} height={70} rx={10} fill="#FFC21A" />
      <rect x={-100} y={-120} width={200} height={14} fill="#E3A800" />
      <rect x={-20} y={-215} width={110} height={100} rx={10} fill="#FFC21A" />
      <rect x={-6} y={-200} width={82} height={58} rx={6} fill="#9BD3F2" />
      <rect x={-90} y={-160} width={18} height={40} fill="#444" />
      <g transform={`translate(-60 -130) rotate(${-boom})`}>
        <rect x={-220} y={-20} width={230} height={36} rx={14} fill="#FFC21A" />
        <g transform={`translate(-210 0) rotate(${-stick})`}>
          <rect x={-170} y={-14} width={180} height={28} rx={12} fill="#F0B000" />
          <g transform={`translate(-165 0) rotate(${bucket})`}>
            <path d="M0 -10 L-60 -30 L-70 30 L-10 40 Z" fill="#555" />
            <path d="M-70 30 L-78 40 M-55 34 L-60 46 M-40 37 L-42 49" stroke="#333" strokeWidth={6} />
          </g>
        </g>
      </g>
    </g>
  );
};

export const Tree: React.FC<{x: number; y: number; s?: number; t: number}> = ({x, y, s = 1, t}) => (
  <g transform={`translate(${x} ${y}) scale(${s}) rotate(${Math.sin(t * 1.5 + x) * 2})`}>
    <rect x={-12} y={-90} width={24} height={90} fill="#7A4B2A" />
    <circle cx={0} cy={-140} r={70} fill="#3E9B4F" />
    <circle cx={-40} cy={-110} r={45} fill="#4BAF5C" />
    <circle cx={40} cy={-112} r={45} fill="#358A45" />
  </g>
);

export const House: React.FC<{x: number; y: number; s?: number; lit?: boolean; sold?: number}> = ({x, y, s = 1, lit, sold = 0}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x={-150} y={-220} width={300} height={220} fill="#C9784A" />
    <path d="M-180 -210 L0 -350 L180 -210 Z" fill="#7A3E2B" />
    <rect x={60} y={-330} width={40} height={80} fill="#7A3E2B" />
    <rect x={-110} y={-170} width={70} height={60} fill={lit ? '#FFD45C' : '#9BD3F2'} stroke="#5a2e1e" strokeWidth={6} />
    <rect x={40} y={-170} width={70} height={60} fill={lit ? '#FFD45C' : '#9BD3F2'} stroke="#5a2e1e" strokeWidth={6} />
    <rect x={-30} y={-110} width={60} height={110} fill="#5a2e1e" />
    {sold > 0 ? (
      <g transform={`translate(0 -150) rotate(-14) scale(${0.6 + sold * 0.4})`} opacity={sold}>
        <rect x={-150} y={-45} width={300} height={90} rx={10} fill="none" stroke="#E5322D" strokeWidth={10} />
        <text x={0} y={30} textAnchor="middle" fontFamily="Anton" fontSize={78} fill="#E5322D">SOLD</text>
      </g>
    ) : null}
  </g>
);

export const Car: React.FC<{x: number; y: number; s?: number; t: number; color?: string}> = ({x, y, s = 1, t, color = '#3D7BE0'}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x={-120} y={-80} width={240} height={55} rx={18} fill={color} />
    <path d="M-70 -80 L-40 -125 L50 -125 L80 -80 Z" fill={color} />
    <path d="M-55 -84 L-34 -116 L0 -116 L0 -84 Z M10 -84 L10 -116 L44 -116 L66 -84 Z" fill="#BFE6FA" />
    {[-70, 70].map((k) => (
      <g key={k} transform={`translate(${k} -22) rotate(${t * 600})`}><circle r={26} fill="#222" /><rect x={-4} y={-18} width={8} height={36} fill="#777" /></g>
    ))}
  </g>
);

export const MoneyBag: React.FC<{x: number; y: number; s?: number}> = ({x, y, s = 1}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx={0} cy={-80} rx={95} ry={85} fill="#E8B23A" />
    <path d="M-40 -150 L-60 -200 L60 -200 L40 -150 Z" fill="#E8B23A" />
    <rect x={-50} y={-165} width={100} height={18} rx={8} fill="#B57F12" />
    <text x={0} y={-50} textAnchor="middle" fontFamily="Anton" fontSize={110} fill="#8A5A00">$</text>
  </g>
);

export const Tag: React.FC<{x: number; y: number; text: string; s?: number; bg?: string; fg?: string; size?: number}> = ({x, y, text, s = 1, bg = '#FFC400', fg = '#111', size = 46}) => {
  const w = text.length * size * 0.52 + 44;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-w / 2 + 6} y={-size * 0.75 + 6} width={w} height={size * 1.5} rx={12} fill="#111" />
      <rect x={-w / 2} y={-size * 0.75} width={w} height={size * 1.5} rx={12} fill={bg} stroke="#111" strokeWidth={5} />
      <text x={0} y={size * 0.36} textAnchor="middle" fontFamily="Anton" fontSize={size} fill={fg}>{text}</text>
    </g>
  );
};

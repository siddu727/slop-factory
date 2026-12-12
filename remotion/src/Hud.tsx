import React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {fontFor} from './fonts';
import type {HudConfig, Scene, SceneHud, Theme} from './types';

const Box: React.FC<{title: string; value: string; color: string; align: 'left' | 'right'; pop: number}> = ({title, value, color, align, pop}) => (
  <div
    style={{
      position: 'absolute', top: 70, [align]: 44, background: '#141414', border: `5px solid ${color}`, borderRadius: 18,
      padding: '10px 22px 12px', textAlign: 'center', boxShadow: '0 8px 0 rgba(0,0,0,0.45)', transform: `scale(${1 + 0.12 * pop})`,
      transformOrigin: align === 'left' ? 'top left' : 'top right',
    }}
  >
    <div style={{color: '#fff', fontFamily: 'Montserrat, sans-serif', fontWeight: 800, fontSize: 22, letterSpacing: 2}}>{title}</div>
    <div style={{color, fontFamily: 'Anton, sans-serif', fontSize: 56, lineHeight: 1.05}}>{value}</div>
  </div>
);

export const Hud: React.FC<{cfg: HudConfig; scenes: Scene[]; theme: Theme}> = ({cfg, scenes, theme}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  // resolve carried-over state and the time each value last changed
  let cur: SceneHud = {};
  const changed = {left: -9, right: -9, label: -9, delta: -9};
  let deltaText = '';
  for (const s of scenes) {
    if (s.start > t) break;
    const h = s.hud || {};
    (['left', 'right', 'label'] as const).forEach((k) => {
      if (h[k] && h[k] !== cur[k]) changed[k] = s.start;
    });
    if (h.delta) {
      changed.delta = s.start;
      deltaText = h.delta;
    }
    cur = {...cur, ...h};
  }
  const pop = (at: number) => Math.max(0, 1 - (t - at) * 4);
  const lab = spring({frame: Math.round((t - changed.label) * fps), fps, config: {damping: 12}});
  const deltaAge = t - changed.delta;
  const deltaOpacity = interpolate(deltaAge, [0, 0.2, 2.2, 2.8], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <>
      {cur.left ? <Box title={cfg.leftTitle} value={cur.left} color="#FF3B30" align="left" pop={pop(changed.left)} /> : null}
      {cur.right ? <Box title={cfg.rightTitle} value={cur.right} color="#FFC400" align="right" pop={pop(changed.right)} /> : null}
      {deltaText ? (
        <div style={{position: 'absolute', top: 210, right: 50, color: '#FF3B30', fontFamily: 'Anton, sans-serif', fontSize: 44, opacity: deltaOpacity,
          transform: `translateY(${deltaAge * 10}px)`, textShadow: '3px 3px 0 #000'}}>{deltaText}</div>
      ) : null}
      {cur.label ? (
        <div style={{position: 'absolute', top: 300, width: '100%', display: 'flex', justifyContent: 'center'}}>
          <div style={{background: '#fff', color: '#111', fontFamily: fontFor(theme.font), fontSize: 46, padding: '6px 26px', borderRadius: 10,
            border: '4px solid #111', boxShadow: '6px 6px 0 #111', transform: `scale(${lab})`}}>{cur.label}</div>
        </div>
      ) : null}
    </>
  );
};

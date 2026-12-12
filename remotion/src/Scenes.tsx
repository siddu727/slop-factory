import React from 'react';
import {AbsoluteFill, Img, interpolate, OffthreadVideo, random, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Scene} from './types';

const SceneLayer: React.FC<{scene: Scene; idx: number; durFrames: number}> = ({scene, idx, durFrames}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = Math.min(1, frame / Math.max(1, durFrames));
  const motion = scene.motion ?? 'zoomIn';
  const transition = scene.transition ?? 'punch';

  // Ken Burns style motion
  let scale = 1.08;
  let tx = 0;
  let ty = 0;
  let rot = 0;
  if (motion === 'zoomIn') scale = interpolate(p, [0, 1], [1.05, 1.28]);
  if (motion === 'zoomOut') scale = interpolate(p, [0, 1], [1.3, 1.06]);
  if (motion === 'panLeft') { scale = 1.25; tx = interpolate(p, [0, 1], [7, -7]); }
  if (motion === 'panRight') { scale = 1.25; tx = interpolate(p, [0, 1], [-7, 7]); }
  if (motion === 'rotateZoom') { scale = interpolate(p, [0, 1], [1.1, 1.35]); rot = interpolate(p, [0, 1], [-3, 3]); }
  if (motion === 'shakeZoom') {
    scale = interpolate(p, [0, 1], [1.12, 1.3]);
    tx = (random(`sx${idx}-${frame}`) - 0.5) * 1.6;
    ty = (random(`sy${idx}-${frame}`) - 0.5) * 1.6;
  }

  // Entrance transitions (first ~8 frames)
  let enterX = 0;
  let enterScale = 1;
  let blur = 0;
  let flash = 0;
  let glitch = 0;
  if (transition === 'whip') {
    enterX = interpolate(frame, [0, 7], [100, 0], {extrapolateRight: 'clamp', easing: (x) => 1 - Math.pow(1 - x, 3)});
    blur = interpolate(frame, [0, 7], [24, 0], {extrapolateRight: 'clamp'});
  } else if (transition === 'punch') {
    enterScale = 1 + 0.45 * (1 - spring({frame, fps, config: {damping: 11, stiffness: 180}}));
    flash = interpolate(frame, [0, 5], [0.65, 0], {extrapolateRight: 'clamp'});
  } else if (transition === 'flash') {
    flash = interpolate(frame, [0, 8], [1, 0], {extrapolateRight: 'clamp'});
  } else if (transition === 'glitch') {
    glitch = frame < 8 ? 1 : 0;
  }
  const jitter = glitch ? (random(`g${idx}-${frame}`) - 0.5) * 60 : 0;

  const media = scene.video ? (
    <OffthreadVideo src={staticFile(scene.video)} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />
  ) : scene.image ? (
    <Img src={staticFile(scene.image)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
  ) : null;

  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <AbsoluteFill
        style={{
          transform: `translateX(${enterX + tx + jitter / 10}%) translateY(${ty}%) scale(${scale * enterScale}) rotate(${rot}deg)`,
          filter: `${blur ? `blur(${blur}px)` : ''} ${glitch ? `hue-rotate(${random(`h${frame}`) * 360}deg) contrast(1.6) saturate(2)` : ''}`.trim() || undefined,
        }}
      >
        {media}
      </AbsoluteFill>
      {glitch ? (
        <AbsoluteFill style={{transform: `translateX(${jitter}px)`, mixBlendMode: 'screen', opacity: 0.6}}>
          <AbsoluteFill style={{background: 'linear-gradient(transparent 40%, rgba(255,0,80,0.6) 45%, transparent 50%, rgba(0,255,255,0.5) 70%, transparent 74%)'}} />
        </AbsoluteFill>
      ) : null}
      {flash > 0 ? <AbsoluteFill style={{background: 'white', opacity: flash}} /> : null}
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.45) 100%)'}} />
    </AbsoluteFill>
  );
};

export const Scenes: React.FC<{scenes: Scene[]}> = ({scenes}) => {
  const {fps} = useVideoConfig();
  // carry forward the last visual if a scene has no media
  let last: Scene | null = null;
  const resolved = scenes.map((s) => {
    if (s.image || s.video) { last = s; return s; }
    return last ? {...s, image: last.image, video: last.video, transition: 'none' as const} : s;
  });
  return (
    <AbsoluteFill style={{background: '#000'}}>
      {resolved.map((s, i) => {
        const from = Math.round(s.start * fps);
        const dur = Math.max(1, Math.round((s.end - s.start) * fps));
        if (!s.image && !s.video) return null;
        return (
          <Sequence key={i} from={from} durationInFrames={dur} layout="none">
            <SceneLayer scene={s} idx={i} durFrames={dur} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

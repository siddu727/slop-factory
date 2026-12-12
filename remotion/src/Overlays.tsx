import React from 'react';
import {AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {emojiFamily, fontFor} from './fonts';
import type {HookCard as Hook, Sticker, Theme} from './types';

// ---------- Stickers: emoji + meme text pops ----------
const StickerView: React.FC<{s: Sticker; theme: Theme; durFrames: number}> = ({s, theme, durFrames}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const sc = spring({frame, fps, config: {damping: 8, stiffness: 200}});
  const out = interpolate(frame, [durFrames - 5, durFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const wobble = Math.sin(frame / 3) * 4;
  const meme = s.kind === 'meme';
  return (
    <div
      style={{
        position: 'absolute',
        left: `${s.x ?? 50}%`,
        top: `${s.y ?? 30}%`,
        transform: `translate(-50%, -50%) scale(${sc * out}) rotate(${(s.rot ?? 0) + wobble}deg)`,
        fontSize: meme ? 86 : 210,
        fontFamily: meme ? fontFor(theme.font) : `${emojiFamily}, sans-serif`,
        color: '#fff',
        background: meme ? theme.accent : 'transparent',
        padding: meme ? '10px 30px' : 0,
        borderRadius: 20,
        border: meme ? '6px solid #000' : 'none',
        boxShadow: meme ? '10px 10px 0 #000' : 'none',
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
        filter: meme ? undefined : 'drop-shadow(0 12px 18px rgba(0,0,0,0.55))',
        textShadow: meme ? '4px 4px 0 #000' : undefined,
      }}
    >
      {s.text}
    </div>
  );
};

export const Stickers: React.FC<{stickers: Sticker[]; theme: Theme}> = ({stickers, theme}) => {
  const {fps} = useVideoConfig();
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {stickers.map((s, i) => {
        const d = Math.max(6, Math.round(s.dur * fps));
        return (
          <Sequence key={i} from={Math.round(s.at * fps)} durationInFrames={d} layout="none">
            <StickerView s={s} theme={theme} durFrames={d} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------- Hook card (story-post style or big title) ----------
export const HookCard: React.FC<{hook: Hook; theme: Theme; titleTop?: string}> = ({hook, theme, titleTop = '9%'}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const endF = Math.round(hook.until * fps);
  if (frame > endF + 8) return null;
  const inS = spring({frame, fps, config: {damping: 12, stiffness: 160}});
  const outS = interpolate(frame, [endF, endF + 8], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const s = inS * outS;

  if (hook.type === 'title') {
    return (
      <AbsoluteFill style={{alignItems: 'center', top: titleTop}}>
        <div
          style={{
            transform: `scale(${s}) rotate(-2deg)`,
            background: theme.highlight,
            color: '#000',
            fontFamily: fontFor(theme.font),
            fontSize: 78,
            padding: '18px 34px',
            borderRadius: 22,
            border: '7px solid #000',
            boxShadow: '12px 12px 0 #000',
            textTransform: 'uppercase',
            maxWidth: '86%',
            textAlign: 'center',
            lineHeight: 1.05,
            height: 'fit-content',
          }}
        >
          {hook.text}
        </div>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center'}}>
      <div
        style={{
          transform: `translateY(-14%) scale(${s})`,
          width: '86%',
          background: '#fff',
          borderRadius: 34,
          padding: '34px 38px',
          boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
          fontFamily: 'Segoe UI, Arial, sans-serif',
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', gap: 20}}>
          <div style={{width: 84, height: 84, borderRadius: 42, background: theme.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 50, fontFamily: emojiFamily}}>
            🤫
          </div>
          <div>
            <div style={{fontWeight: 800, fontSize: 38, color: '#111'}}>{hook.subreddit}</div>
            <div style={{fontSize: 30, color: '#777'}}>{hook.username} · 4h</div>
          </div>
        </div>
        <div style={{fontWeight: 800, fontSize: 52, color: '#111', marginTop: 24, lineHeight: 1.18}}>{hook.title}</div>
        <div style={{display: 'flex', gap: 40, marginTop: 26, fontSize: 34, color: '#555', fontWeight: 700}}>
          <span>⬆ {hook.upvotes ?? '24.6k'}</span>
          <span>💬 {hook.comments ?? '3.1k'}</span>
          <span>↗ Share</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const ProgressBar: React.FC<{color: string}> = ({color}) => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  return (
    <div style={{position: 'absolute', top: 0, left: 0, height: 12, width: `${(frame / durationInFrames) * 100}%`, background: color, boxShadow: `0 0 18px ${color}`}} />
  );
};

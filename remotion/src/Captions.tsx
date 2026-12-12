import React, {useMemo} from 'react';
import {AbsoluteFill, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {fontFor} from './fonts';
import type {Theme, Word} from './types';

type Page = {words: Word[]; start: number; end: number};

const buildPages = (words: Word[], perPage: number): Page[] => {
  const pages: Page[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (cur.length) pages.push({words: cur, start: cur[0].start, end: cur[cur.length - 1].end});
    cur = [];
  };
  words.forEach((w, i) => {
    const prev = words[i - 1];
    const gap = prev ? w.start - prev.end : 0;
    const sentenceBreak = prev && /[.!?…]$/.test(prev.text);
    if (cur.length >= perPage || (cur.length && (gap > 0.35 || sentenceBreak))) flush();
    cur.push(w);
    if (w.hl && cur.length > 1 && perPage > 1) {
      // keep emphasised words on their own page for punch
      const last = cur.pop()!;
      flush();
      cur.push(last);
      flush();
    }
  });
  flush();
  return pages;
};

const stroke = (px: number) => {
  const s: string[] = [];
  for (let a = 0; a < 16; a++) {
    const r = (a / 16) * Math.PI * 2;
    s.push(`${(Math.cos(r) * px).toFixed(1)}px ${(Math.sin(r) * px).toFixed(1)}px 0 #000`);
  }
  s.push(`0 ${px + 6}px ${px * 2}px rgba(0,0,0,0.6)`);
  return s.join(',');
};

export const Captions: React.FC<{
  words: Word[];
  theme: Theme;
  perPage: number;
  style: 'pop' | 'box';
  top: number; // % from top for the caption block centre
}> = ({words, theme, perPage, style, top}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const pages = useMemo(() => buildPages(words, perPage), [words, perPage]);

  const idx = pages.findIndex((p, i) => t >= p.start && t < (pages[i + 1]?.start ?? p.end + 0.5));
  if (idx < 0) return null;
  const page = pages[idx];
  const enter = spring({frame: frame - Math.round(page.start * fps), fps, config: {damping: 12, stiffness: 220}});
  const single = page.words.length === 1;
  const baseSize = single ? 118 : page.words.length === 2 ? 100 : 88;

  return (
    <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', pointerEvents: 'none'}}>
      <div
        style={{
          position: 'absolute',
          top: `${top}%`,
          left: '5%',
          width: '90%',
          transform: `translateY(-50%) scale(${0.75 + 0.25 * enter})`,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: '0 22px',
          fontFamily: fontFor(theme.font),
          textTransform: 'uppercase',
          textAlign: 'center',
          lineHeight: 1.08,
        }}
      >
        {page.words.map((w, i) => {
          const next = page.words[i + 1];
          const active = t >= w.start && t < (next ? next.start : page.end + 0.5);
          const pop = active ? spring({frame: frame - Math.round(w.start * fps), fps, config: {damping: 10, stiffness: 260}}) : 0;
          const size = baseSize * (w.hl ? 1.18 : 1) * (1 + 0.14 * pop);
          const color = w.hl ? theme.accent : active ? theme.highlight : theme.captionColor;
          const boxed = style === 'box' && active;
          return (
            <span
              key={i}
              style={{
                fontSize: size,
                color: boxed ? '#000' : color,
                textShadow: boxed ? 'none' : stroke(size > 100 ? 7 : 6),
                background: boxed ? theme.highlight : 'transparent',
                borderRadius: 18,
                padding: boxed ? '0 16px' : 0,
                transform: `rotate(${w.hl ? -3 : 0}deg)`,
                display: 'inline-block',
                letterSpacing: theme.font === 'Anton' || theme.font === 'BebasNeue' ? 1 : 0,
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

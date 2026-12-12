import React from 'react';
import {AbsoluteFill, Html5Audio, random, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from './Background';
import {Captions} from './Captions';
import {HookCard, ProgressBar, Stickers} from './Overlays';
import {Scenes} from './Scenes';
import {Hud} from './Hud';
import {BlackoutWorld} from './anim/Blackout';
import type {SlopProps} from './types';

export const slopDefaults: SlopProps = {
  durationSec: 8,
  layout: 'split',
  background: {type: 'procedural', style: 'parkour'},
  sfx: [],
  words: [
    {text: 'this', start: 0.2, end: 0.5},
    {text: 'is', start: 0.5, end: 0.7},
    {text: 'SLOP', start: 0.7, end: 1.4, hl: true},
    {text: 'factory', start: 1.5, end: 2.2},
    {text: 'preview', start: 2.2, end: 3},
  ],
  scenes: [],
  stickers: [{at: 1, dur: 1.5, text: '💀', x: 75, y: 30, rot: 10}],
  punches: [{at: 0.7, strength: 0.08, shake: true}],
  hookCard: {type: 'title', text: 'Preview mode', until: 2.5},
  theme: {font: 'Anton', highlight: '#FFE600', accent: '#FF2D55', captionColor: '#FFFFFF'},
  captionWordsPerPage: 3,
  captionStyle: 'pop',
  progressBar: true,
};

const usePunch = (punches: SlopProps['punches']) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  let scale = 1;
  let sx = 0;
  let sy = 0;
  for (const p of punches) {
    const dt = t - p.at;
    if (dt < 0 || dt > 0.6) continue;
    const decay = Math.exp(-dt * 9);
    scale += (p.strength ?? 0.06) * decay;
    if (p.shake) {
      sx += (random(`psx${frame}`) - 0.5) * 34 * decay;
      sy += (random(`psy${frame}`) - 0.5) * 34 * decay;
    }
  }
  return `translate(${sx}px, ${sy}px) scale(${scale})`;
};

export const SlopVideo: React.FC<SlopProps> = (props) => {
  const {width, height, fps} = useVideoConfig();
  const transform = usePunch(props.punches);
  const {layout} = props;

  const visuals =
    layout === 'split' ? (
      <>
        <div style={{position: 'absolute', top: 0, left: 0, width, height: height / 2, overflow: 'hidden'}}>
          <Scenes scenes={props.scenes} />
        </div>
        <div style={{position: 'absolute', top: height / 2, left: 0, width, height: height / 2, overflow: 'hidden'}}>
          <Background bg={props.background} w={width} h={height / 2} />
        </div>
        <div style={{position: 'absolute', top: height / 2 - 4, left: 0, width, height: 8, background: '#000'}} />
      </>
    ) : layout === 'anim' ? (
      <BlackoutWorld scenes={props.scenes} />
    ) : layout === 'full' ? (
      <>
        <Background bg={props.background} w={width} h={height} />
        <Scenes scenes={props.scenes} />
      </>
    ) : (
      <Background bg={props.background} w={width} h={height} />
    );

  const captionTop = layout === 'split' ? 50 : layout === 'full' ? 66 : layout === 'anim' ? 74 : 52;

  return (
    <AbsoluteFill style={{background: '#000'}}>
      <AbsoluteFill style={{transform}}>{visuals}</AbsoluteFill>
      {props.hookCard ? <HookCard hook={props.hookCard} theme={props.theme} titleTop={layout === 'split' ? '60%' : '9%'} /> : null}
      {props.hud ? <Hud cfg={props.hud} scenes={props.scenes} theme={props.theme} /> : null}
      <Captions words={props.words} theme={props.theme} perPage={props.captionWordsPerPage} style={props.captionStyle} top={captionTop} />
      <Stickers stickers={props.stickers} theme={props.theme} />
      {props.progressBar ? <ProgressBar color={props.theme.highlight} /> : null}

      {props.narration ? <Html5Audio src={staticFile(props.narration)} volume={props.narrationVolume ?? 1} /> : null}
      {props.music ? <Html5Audio src={staticFile(props.music.src)} volume={props.music.volume} /> : null}
      {props.sfx.map((s, i) => (
        <Sequence key={i} from={Math.max(0, Math.round(s.at * fps))} layout="none">
          <Html5Audio src={staticFile(s.src)} volume={s.volume ?? 0.6} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

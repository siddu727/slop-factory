import React from 'react';
import {Composition} from 'remotion';
import {SlopVideo, slopDefaults} from './SlopVideo';
import type {SlopProps} from './types';

export const RemotionRoot: React.FC = () => (
  <Composition
    id="SlopVideo"
    component={SlopVideo}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={240}
    defaultProps={slopDefaults}
    calculateMetadata={({props}: {props: SlopProps}) => ({
      durationInFrames: Math.max(30, Math.ceil(props.durationSec * 30)),
    })}
  />
);

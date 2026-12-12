export type Word = {text: string; start: number; end: number; hl?: boolean};

export type Scene = {
  start: number;
  end: number;
  image?: string; // path relative to public dir
  video?: string; // path relative to public dir
  motion?: 'zoomIn' | 'zoomOut' | 'panLeft' | 'panRight' | 'rotateZoom' | 'shakeZoom';
  transition?: 'whip' | 'punch' | 'flash' | 'glitch' | 'none';
  hud?: SceneHud | null;
  anim?: string | null; // scene key for code-drawn animation (layout 'anim')
};

// Persistent counters (countdown + budget) and a step label; missing fields carry over from earlier scenes.
export type SceneHud = {left?: string; right?: string; delta?: string; label?: string};
export type HudConfig = {leftTitle: string; rightTitle: string};

export type SfxEvent = {src: string; at: number; volume?: number};

export type Sticker = {
  at: number;
  dur: number;
  text: string;
  kind?: 'emoji' | 'meme';
  x?: number; // 0-100 (% of width, center)
  y?: number; // 0-100 (% of height, center)
  rot?: number;
};

export type Punch = {at: number; strength?: number; shake?: boolean};

export type HookCard =
  | {
      type: 'reddit';
      subreddit: string;
      username: string;
      title: string;
      upvotes?: string;
      comments?: string;
      until: number;
    }
  | {type: 'title'; text: string; until: number};

export type Background =
  | {type: 'video'; src: string}
  | {type: 'procedural'; style: 'parkour' | 'satisfying' | 'hyperspace' | 'liquid' | 'spooky'};

export type Theme = {
  font: 'Anton' | 'Bangers' | 'Montserrat' | 'LuckiestGuy' | 'BebasNeue';
  highlight: string;
  accent: string;
  captionColor: string;
};

export type SlopProps = {
  durationSec: number;
  layout: 'split' | 'full' | 'bgOnly' | 'anim';
  background: Background;
  narration?: string;
  narrationVolume?: number;
  music?: {src: string; volume: number} | null;
  sfx: SfxEvent[];
  words: Word[];
  scenes: Scene[];
  stickers: Sticker[];
  punches: Punch[];
  hookCard?: HookCard | null;
  theme: Theme;
  captionWordsPerPage: number;
  captionStyle: 'pop' | 'box';
  progressBar: boolean;
  hud?: HudConfig | null;
};

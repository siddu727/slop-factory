import {loadFont as anton} from '@remotion/google-fonts/Anton';
import {loadFont as bangers} from '@remotion/google-fonts/Bangers';
import {loadFont as montserrat} from '@remotion/google-fonts/Montserrat';
import {loadFont as luckiest} from '@remotion/google-fonts/LuckiestGuy';
import {loadFont as bebas} from '@remotion/google-fonts/BebasNeue';
import {loadFont as emoji} from '@remotion/google-fonts/NotoColorEmoji';
import type {Theme} from './types';

const opts = {subsets: ['latin'] as ['latin']};

const families: Record<Theme['font'], string> = {
  Anton: anton('normal', {weights: ['400'], ...opts}).fontFamily,
  Bangers: bangers('normal', {weights: ['400'], ...opts}).fontFamily,
  Montserrat: montserrat('normal', {weights: ['900'], ...opts}).fontFamily,
  LuckiestGuy: luckiest('normal', {weights: ['400'], ...opts}).fontFamily,
  BebasNeue: bebas('normal', {weights: ['400'], ...opts}).fontFamily,
};

export const emojiFamily = emoji().fontFamily;

export const fontFor = (f: Theme['font']) => `${families[f] ?? families.Anton}, ${emojiFamily}, sans-serif`;

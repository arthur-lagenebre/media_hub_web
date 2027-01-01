import type { PlayOrder, PlayPlan, StateView } from '../api/types';

type Abilities = NonNullable<PlayOrder['caps']>;

const VIDEO = {
  h264: 'video/mp4; codecs="avc1.640029"',
  hevc: 'video/mp4; codecs="hvc1.1.6.L120.90"',
  hevc10: 'video/mp4; codecs="hvc1.2.4.L120.90"',
  vp9: 'video/webm; codecs="vp9"',
  vp910: 'video/webm; codecs="vp09.02.10.10"',
  av1: 'video/mp4; codecs="av01.0.08M.08"',
};
const AUDIO = {
  aac: 'audio/mp4; codecs="mp4a.40.2"',
  mp3: 'audio/mpeg',
  opus: 'audio/webm; codecs="opus"',
  vorbis: 'audio/webm; codecs="vorbis"',
  flac: 'audio/flac',
};
const CONTAINERS = { webm: 'video/webm', mkv: 'video/x-matroska' };

/** Ce que ce navigateur dit savoir lire. Après un échec on en annonce moins : 1, le MP4 seul ; 2, aucune image, donc tout est converti. */
export function abilities(can: (type: string) => boolean, hdr: boolean, level: number): Abilities {
  const readable = (types: Record<string, string>) => Object.keys(types).filter((x) => can(types[x]));

  return {
    video: level < 2 ? readable(VIDEO) : [],
    audio: readable(AUDIO),
    containers: level < 1 ? ['mp4', ...readable(CONTAINERS)] : ['mp4'],
    channels: 2,
    hdr,
  };
}

/** Garde un instant dans le film, un peu avant sa fin : s'y placer ne doit pas le terminer. */
export function within(time: number, duration: number): number {
  return Math.max(0, duration > 0 ? Math.min(time, duration - 2) : time);
}

/** Le titre et la ligne du dessous. Un épisode pas commencé peut avoir un titre à masquer. */
export function headingOf(plan: PlayPlan, hiding: StateView['settings']['hide_spoilers']): { title: string; detail: string } {
  if (!plan.show) return { title: plan.title, detail: '' };

  const number = plan.number === null ? '' : `épisode ${plan.number}`;
  const place = [plan.season ? `saison ${plan.season}` : '', number].filter(Boolean).join(', ');
  const detail = [place, hiding === 'all' && !plan.progress ? '' : plan.title].filter(Boolean).join(' : ');

  return { title: plan.show, detail: detail.charAt(0).toLocaleUpperCase('fr') + detail.slice(1) };
}

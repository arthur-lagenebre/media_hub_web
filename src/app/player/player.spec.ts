import type { PlayPlan } from '../api/types';
import { abilities, headingOf, within } from './player';

describe('abilities', () => {
  it('annonce moins à chaque échec', () => {
    const levels = [0, 1, 2].map((x) => abilities(() => true, false, x));

    expect(levels.map((x) => x.containers)).toEqual([['mp4', 'webm', 'mkv'], ['mp4'], ['mp4']]);
    expect(levels.map((x) => x.video!.length > 0)).toEqual([true, true, false]);
  });

  it('n’annonce que ce que le navigateur lit', () => {
    expect(abilities((x) => x.includes('avc1') || x === 'audio/mpeg', false, 0)).toMatchObject({
      video: ['h264'],
      audio: ['mp3'],
      containers: ['mp4'],
    });
  });
});

describe('within', () => {
  it('reste dans le film, même de durée inconnue', () => {
    expect([within(-5, 100), within(50, 100), within(500, 100), within(50, 0)]).toEqual([0, 50, 98, 50]);
  });
});

describe('headingOf', () => {
  const plan = { show: 'Dark', title: 'Suite', season: 1, number: 2 } as PlayPlan;

  it('cache le titre d’un épisode pas commencé avec « all », et lui seul', () => {
    expect(headingOf(plan, 'all')).toEqual({ title: 'Dark', detail: 'Saison 1, épisode 2' });
    expect(headingOf(plan, 'image').detail).toBe('Saison 1, épisode 2 : Suite');
    expect(headingOf({ ...plan, progress: { position: 30, duration: 60, done: false, updated: 0 } }, 'all').detail).toBe(
      'Saison 1, épisode 2 : Suite',
    );
    expect(headingOf({ ...plan, show: '', title: 'Inception' }, 'all')).toEqual({ title: 'Inception', detail: '' });
  });
});

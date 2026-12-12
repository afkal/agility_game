import { describe, expect, it } from 'vitest';
import { dogLook, legPose } from './dogs.ts';

describe('dog looks', () => {
  it('draws Elmo and Laku black and Alma white', () => {
    expect(dogLook('elmo').texture).toBe('dog-black');
    expect(dogLook('laku').texture).toBe('dog-black');
    expect(dogLook('alma').texture).toBe('dog-white');
  });

  it('falls back to Elmo for an unknown dog', () => {
    expect(dogLook('rex')).toEqual(dogLook('elmo'));
    expect(dogLook(undefined).name).toBe('Elmo');
  });
});

describe('legPose', () => {
  it('stretches the front legs forward and the hind legs back in the air', () => {
    const pose = legPose({ airborne: true, running: false, phase: 0 });
    expect(pose.front).toBeLessThan(0);
    expect(pose.hind).toBeGreaterThan(0);
  });

  it('stands straight when not running', () => {
    expect(legPose({ airborne: false, running: false, phase: 1 })).toEqual({ front: 0, hind: 0 });
  });

  it('swings both pairs out and then back under the body in a gallop', () => {
    const out = legPose({ airborne: false, running: true, phase: Math.PI / 2 });
    const under = legPose({ airborne: false, running: true, phase: -Math.PI / 2 });
    expect(out.front).toBeLessThan(0);
    expect(out.hind).toBeGreaterThan(0);
    expect(under.front).toBeGreaterThan(0);
    expect(under.hind).toBeLessThan(0);
  });
});

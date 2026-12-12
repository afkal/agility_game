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
    const pose = legPose(true);
    expect(pose.front).toBeLessThan(0);
    expect(pose.hind).toBeGreaterThan(0);
  });

  it('stands straight on the ground', () => {
    expect(legPose(false)).toEqual({ front: 0, hind: 0 });
  });
});

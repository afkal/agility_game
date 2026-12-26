import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COURSE_PRICES, LEVELS, SUMMIT, WINTER, cookieCount } from '../shared/levels/registry.ts';
import { createApp } from './app.ts';
import { Store } from './db.ts';

const TEST_KEY = 'secret';

function setup(date: string, staticRoot?: string) {
  const app = createApp({ store: new Store(':memory:'), now: () => new Date(date), testKey: TEST_KEY, staticRoot });
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(path, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text.startsWith('{') ? JSON.parse(text) : text, headers: res.headers };
  };
  const register = async (name: string, dog = 'elmo') => (await call('POST', '/api/players', { name, dog })).body;
  const postRun = (playerId: string, gingerbread: number, hearts: number, day = 1) =>
    call('POST', '/api/runs', { playerId, day, gingerbread, hearts });
  return { call, register, postRun };
}

// Noon in Finland on the given December 2026 day.
const december = (day: number) => `2026-12-${String(day).padStart(2, '0')}T10:00:00Z`;

describe('players', () => {
  it('creates a new player with its own sign-in code even when the name is taken', async () => {
    const { register } = setup(december(3));
    const first = await register('Marjaana');
    const second = await register('Marjaana', 'alma');
    expect(second.id).not.toBe(first.id);
    expect(first.pin).toMatch(/^\d{6}$/);
    expect(second.pin).not.toBe(first.pin);
  });

  it('signs a player in on another device with their code', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo', 'laku');
    expect((await call('POST', '/api/players/sign-in', { pin: ` ${player.pin.slice(0, 3)} ${player.pin.slice(3)} ` })).body).toEqual(player);
    const wrong = player.pin === '000000' ? '111111' : '000000';
    expect((await call('POST', '/api/players/sign-in', { pin: wrong })).status).toBe(404);
    expect((await call('POST', '/api/players/sign-in', { pin: '12ab' })).status).toBe(404);
  });

  it('stops answering sign-ins from an address after too many wrong codes', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const wrong = player.pin === '000000' ? '111111' : '000000';
    const from = { 'x-forwarded-for': '10.0.0.9' };
    for (let i = 0; i < 10; i++) await call('POST', '/api/players/sign-in', { pin: wrong }, from);
    expect((await call('POST', '/api/players/sign-in', { pin: player.pin }, from)).status).toBe(429);
    expect((await call('POST', '/api/players/sign-in', { pin: player.pin }, { 'x-forwarded-for': '10.0.0.10' })).status).toBe(200);
  });

  it('renames a player without changing who they are', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const renamed = await call('PATCH', `/api/players/${player.id}`, { name: '  Timppa ' });
    expect(renamed.body).toEqual({ ...player, name: 'Timppa' });
    expect((await call('PATCH', `/api/players/${player.id}`, { name: '' })).status).toBe(400);
    expect((await call('PATCH', '/api/players/nobody', { name: 'X' })).status).toBe(404);
  });

  it('rejects empty, blank and too long names and unknown dogs', async () => {
    const { call } = setup(december(3));
    for (const name of ['', '   ', 'x'.repeat(21)]) {
      expect((await call('POST', '/api/players', { name, dog: 'elmo' })).status).toBe(400);
    }
    expect((await call('POST', '/api/players', { name: 'Timo', dog: 'rex' })).status).toBe(400);
    expect((await call('POST', '/api/players', { name: 'x'.repeat(20), dog: 'elmo' })).status).toBe(200);
  });

  it('keeps the player and their best scores when the dog changes', async () => {
    const { call, register, postRun } = setup(december(3));
    const player = await register('Timo');
    await postRun(player.id, 20, 3);
    const changed = await call('PATCH', `/api/players/${player.id}`, { dog: 'laku' });
    expect(changed.body).toEqual({ ...player, dog: 'laku' });
    const calendar = await call('GET', `/api/calendar?player=${player.id}`);
    expect(calendar.body.doors[0].best).toBe(350);
  });
});

describe('calendar', () => {
  it('opens door 1 on 1 December by the Finnish date and keeps later doors closed', async () => {
    const { call } = setup('2026-11-30T22:30:00Z');
    const { body } = await call('GET', '/api/calendar');
    expect(body.today).toEqual({ year: 2026, month: 12, day: 1 });
    expect(body.doors[0].state).toBe('open');
    expect(body.doors[1].state).toBe('closed');
  });

  it('keeps every door closed before December', async () => {
    const { call } = setup('2026-11-30T10:00:00Z');
    const { body } = await call('GET', '/api/calendar');
    expect(body.doors.every((d: { state: string }) => d.state === 'closed')).toBe(true);
  });
});

describe('runs and leaderboards', () => {
  it('lists each player once with their best score, highest first', async () => {
    const { call, register, postRun } = setup(december(3));
    const eveliina = await register('Eveliina');
    const timo = await register('Timo', 'laku');
    for (const [cookies, hearts] of [
      [20, 1],
      [28, 1],
      [23, 1],
    ] as const) {
      await postRun(eveliina.id, cookies, hearts);
    }
    await postRun(timo.id, 10, 3);
    const { body } = await call('GET', '/api/levels/1/leaderboard');
    expect(body.entries).toEqual([
      { name: 'Eveliina', dog: 'elmo', score: 330, star: false },
      { name: 'Timo', dog: 'laku', score: 250, star: false },
    ]);
  });

  it('stores the score computed from cookies and hearts, whatever the client claims', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const res = await call('POST', '/api/runs', { playerId: player.id, day: 1, gingerbread: 23, hearts: 2, score: 99_999 });
    expect(res.body).toEqual({
      saved: true,
      test: false,
      score: 330,
      best: 330,
      newItem: { id: 'santa-hat', name: 'Tonttulakki' },
      outfit: { neck: 'collar' },
    });
  });

  it('rejects a run for a door that is not open', async () => {
    const { register, postRun, call } = setup('2026-11-30T10:00:00Z');
    const player = await register('Timo');
    expect((await postRun(player.id, 5, 3)).status).toBe(400);
    expect((await postRun(player.id, 5, 3, 4)).status).toBe(400);
    expect((await call('GET', '/api/levels/1/leaderboard')).body.entries).toEqual([]);
  });

  it('rejects impossible cookie counts and hearts, and unknown players', async () => {
    const { register, postRun } = setup(december(3));
    const player = await register('Timo');
    const total = LEVELS[0]!.build().cookies.length;
    expect((await postRun(player.id, total + 1, 3)).status).toBe(400);
    expect((await postRun(player.id, total, 4)).status).toBe(400);
    expect((await postRun(player.id, 5, 0)).status).toBe(400);
    expect((await postRun('nobody', 5, 3)).status).toBe(400);
    expect((await postRun(player.id, total, 3)).status).toBe(200);
  });

  it('keeps test-mode runs in their own list, apart from real results', async () => {
    const { call, register, postRun } = setup('2026-11-30T10:00:00Z');
    const player = await register('Timo');
    const test = { 'x-test-key': TEST_KEY };
    const res = await call('POST', '/api/runs', { playerId: player.id, day: 1, gingerbread: 5, hearts: 3 }, test);
    expect(res.body).toMatchObject({ saved: true, test: true, score: 200, best: 200 });
    expect((await call('GET', '/api/levels/1/leaderboard', undefined, test)).body.entries).toEqual([
      { name: 'Timo', dog: 'elmo', score: 200, star: false },
    ]);
    expect((await call('GET', `/api/calendar?player=${player.id}`, undefined, test)).body.doors[0].best).toBe(200);
    expect((await call('GET', '/api/levels/1/leaderboard')).body.entries).toEqual([]);
    expect((await postRun(player.id, 5, 3)).status).toBe(400);
  });

  it('opens released doors early in test mode only with the right key', async () => {
    const { call } = setup('2026-11-30T10:00:00Z');
    expect((await call('GET', '/api/calendar', undefined, { 'x-test-key': TEST_KEY })).body.doors[0].state).toBe('open');
    expect((await call('GET', '/api/calendar', undefined, { 'x-test-key': 'wrong' })).body.doors[0].state).toBe('closed');
  });

  it('stores runs after New Year in the previous season', async () => {
    const { call, register, postRun } = setup('2027-01-02T10:00:00Z');
    const player = await register('Timo');
    expect((await call('GET', '/api/calendar')).body.season).toBe(2026);
    expect((await postRun(player.id, 5, 3)).status).toBe(200);
    expect((await call('GET', '/api/levels/1/leaderboard')).body.entries).toHaveLength(1);
  });
});

describe('warm-up course', () => {
  it('is free practice: its runs are never saved', async () => {
    const { call, register, postRun } = setup(december(3));
    const player = await register('Timo');
    expect((await postRun(player.id, 10, 3, 0)).status).toBe(400);
    expect((await call('GET', '/api/levels/0/leaderboard')).status).toBe(400);
  });
});

describe('Winter Wonderland', () => {
  it('saves no runs, not even in test mode', async () => {
    const { call, register } = setup(december(26));
    const player = await register('Timo');
    const run = { playerId: player.id, day: WINTER.day, gingerbread: 10, hearts: 3 };
    expect((await call('POST', '/api/runs', run)).status).toBe(400);
    expect((await call('POST', '/api/runs', run, { 'x-test-key': TEST_KEY })).status).toBe(400);
  });
});

describe('starting line', () => {
  it('lists who has joined with their dog dressed, without codes or ids', async () => {
    const { call, register, postRun } = setup(december(3));
    const timo = await register('Timo', 'laku');
    await register('Eveliina', 'alma');
    await postRun(timo.id, 5, 3);
    await call('PUT', `/api/players/${timo.id}/outfit`, { dog: 'laku', slot: 'head', item: 'santa-hat' });
    const { body } = await call('GET', '/api/roster');
    const none = { heart: 0, cookie: 0, star: 0, tree: 0 };
    expect(body.players).toEqual([
      { ref: expect.any(String), name: 'Timo', dog: 'laku', outfit: { neck: 'collar', head: 'santa-hat' }, star: false, reactions: none, mine: null, self: false },
      { ref: expect.any(String), name: 'Eveliina', dog: 'alma', outfit: { neck: 'collar' }, star: false, reactions: none, mine: null, self: false },
    ]);
    expect(JSON.stringify(body)).not.toContain(timo.id);
    expect(JSON.stringify(body)).not.toContain(timo.pin);
  });

  it('shows the test-mode outfits in test mode', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const test = { 'x-test-key': TEST_KEY };
    await call('PUT', `/api/players/${player.id}/outfit`, { dog: 'elmo', slot: 'head', item: 'antlers' }, test);
    expect((await call('GET', '/api/roster', undefined, test)).body.players[0].outfit).toEqual({ neck: 'collar', head: 'antlers' });
    expect((await call('GET', '/api/roster')).body.players[0].outfit).toEqual({ neck: 'collar' });
  });
});

describe('reactions', () => {
  it('lets a player give each other dog one reaction a day, changeable that day', async () => {
    const { call, register } = setup(december(3));
    const timo = await register('Timo', 'laku');
    const eveliina = await register('Eveliina', 'alma');
    const roster = async (viewer: string) => (await call('GET', `/api/roster?player=${viewer}`)).body.players;
    const almaRef = (await roster(timo.id))[1].ref;
    expect((await roster(timo.id))[0].self).toBe(true);

    expect((await call('PUT', '/api/reactions', { from: timo.id, to: almaRef, kind: 'heart' })).body).toEqual({
      reactions: { heart: 1, cookie: 0, star: 0, tree: 0 },
      mine: 'heart',
    });
    // A second one the same day replaces the first.
    await call('PUT', '/api/reactions', { from: timo.id, to: almaRef, kind: 'cookie' });
    const seen = (await roster(timo.id))[1];
    expect(seen.reactions).toEqual({ heart: 0, cookie: 1, star: 0, tree: 0 });
    expect(seen.mine).toBe('cookie');
    // Others see the count but not who gave it.
    expect((await roster(eveliina.id))[1].mine).toBeNull();

    await call('PUT', '/api/reactions', { from: timo.id, to: almaRef, kind: null });
    expect((await roster(timo.id))[1].reactions.cookie).toBe(0);
  });

  it('counts each day apart and refuses reacting to your own dog or with an unknown reaction', async () => {
    const days = [3, 4];
    let day = days[0]!;
    const store = new Store(':memory:');
    const app = createApp({ store, now: () => new Date(december(day)), testKey: TEST_KEY });
    const call = async (method: string, path: string, body?: unknown) => {
      const res = await app.request(path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: res.status, body: await res.json() };
    };
    const timo = (await call('POST', '/api/players', { name: 'Timo', dog: 'laku' })).body;
    await call('POST', '/api/players', { name: 'Eveliina', dog: 'alma' });
    const [own, alma] = (await call('GET', `/api/roster?player=${timo.id}`)).body.players;
    await call('PUT', '/api/reactions', { from: timo.id, to: alma.ref, kind: 'star' });
    day = days[1]!;
    expect((await call('PUT', '/api/reactions', { from: timo.id, to: alma.ref, kind: 'star' })).body.reactions.star).toBe(2);
    expect((await call('PUT', '/api/reactions', { from: timo.id, to: own.ref, kind: 'star' })).status).toBe(400);
    expect((await call('PUT', '/api/reactions', { from: timo.id, to: alma.ref, kind: 'thumb' })).status).toBe(400);
    expect((await call('PUT', '/api/reactions', { from: 'nobody', to: alma.ref, kind: 'star' })).status).toBe(404);
  });

  it('tells the owner once about new reactions to their dogs', async () => {
    const { call, register } = setup(december(3));
    const timo = await register('Timo', 'laku');
    const eveliina = await register('Eveliina', 'alma');
    const aino = await register('Aino', 'elmo');
    const almaRef = (await call('GET', '/api/roster')).body.players[1].ref;
    await call('PUT', '/api/reactions', { from: timo.id, to: almaRef, kind: 'heart' });
    await call('PUT', '/api/reactions', { from: aino.id, to: almaRef, kind: 'heart' });
    const news = (await call('POST', `/api/players/${eveliina.id}/reactions/news`)).body.news;
    expect(news).toEqual([{ dog: 'alma', kind: 'heart', count: 2 }]);
    expect((await call('POST', `/api/players/${eveliina.id}/reactions/news`)).body.news).toEqual([]);
  });

  it('keeps test-mode reactions apart from real ones', async () => {
    const { call, register } = setup(december(3));
    const timo = await register('Timo', 'laku');
    await register('Eveliina', 'alma');
    const test = { 'x-test-key': TEST_KEY };
    const almaRef = (await call('GET', '/api/roster')).body.players[1].ref;
    await call('PUT', '/api/reactions', { from: timo.id, to: almaRef, kind: 'tree' }, test);
    expect((await call('GET', '/api/roster', undefined, test)).body.players[1].reactions.tree).toBe(1);
    expect((await call('GET', '/api/roster')).body.players[1].reactions.tree).toBe(0);
  });
});

describe('doors in order', () => {
  it('locks a door until every earlier door is finished, and refuses runs out of order', async () => {
    const { call, register, postRun } = setup(december(4));
    const player = await register('Timo');
    const states = async () => (await call('GET', `/api/calendar?player=${player.id}`)).body.doors.slice(0, 5).map((d: { state: string }) => d.state);
    expect(await states()).toEqual(['open', 'locked', 'locked', 'locked', 'closed']);
    expect((await postRun(player.id, 5, 3, 3)).body).toEqual({ error: 'earlier-doors-first' });
    await postRun(player.id, 5, 3, 1);
    expect(await states()).toEqual(['open', 'open', 'locked', 'locked', 'closed']);
    await postRun(player.id, 5, 3, 2);
    await postRun(player.id, 5, 3, 3);
    expect(await states()).toEqual(['open', 'open', 'open', 'open', 'closed']);
  });

  it('opens every released door in test mode, whatever has been finished', async () => {
    const { call, register } = setup(december(4));
    const player = await register('Timo');
    const { body } = await call('GET', `/api/calendar?player=${player.id}`, undefined, { 'x-test-key': TEST_KEY });
    expect(body.doors.slice(0, 4).every((d: { state: string }) => d.state === 'open')).toBe(true);
  });

  it('gives the golden star to whoever finishes Christmas Eve, shown on the starting line and leaderboards', async () => {
    const store = new Store(':memory:');
    const app = createApp({ store, now: () => new Date(december(24)) });
    const timo = store.createPlayer('Timo', 'elmo');
    const eveliina = store.createPlayer('Eveliina', 'alma');
    for (const player of [timo, eveliina]) store.addRun({ playerId: player.id, dog: player.dog, season: 2026, day: 1, gingerbread: 1, hearts: 3, score: 160, test: false });
    // Door 24 is not released yet, so its finish goes straight into the store.
    store.addRun({ playerId: timo.id, dog: 'elmo', season: 2026, day: 24, gingerbread: 0, hearts: 3, score: 150, test: false });
    const roster = await (await app.request('/api/roster')).json();
    expect(roster.players.map((p: { name: string; star: boolean }) => [p.name, p.star])).toEqual([
      ['Timo', true],
      ['Eveliina', false],
    ]);
    const board = await (await app.request('/api/levels/1/leaderboard')).json();
    expect(board.entries.map((e: { name: string; star: boolean }) => [e.name, e.star])).toEqual([
      ['Eveliina', false],
      ['Timo', true],
    ]);
  });
});

describe('wardrobe', () => {
  it('starts every dog in its collar', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const { body } = await call('GET', `/api/players/${player.id}/wardrobe`);
    expect(body.dogs.elmo).toEqual({ unlocked: ['collar'], outfit: { neck: 'collar' } });
    expect(body.dogs.alma.outfit).toEqual({ neck: 'collar' });
  });

  it('wins a door item once, for the dog that finished it, without putting it on', async () => {
    const { call, register, postRun } = setup(december(3));
    const player = await register('Timo', 'laku');
    const first = (await postRun(player.id, 5, 3)).body;
    expect(first.newItem).toEqual({ id: 'santa-hat', name: 'Tonttulakki' });
    expect(first.outfit).toEqual({ neck: 'collar' });
    expect((await postRun(player.id, 6, 3)).body.newItem).toBeNull();
    const { body } = await call('GET', `/api/players/${player.id}/wardrobe`);
    expect(body.dogs.laku.unlocked).toContain('santa-hat');
    expect(body.dogs.elmo.unlocked).not.toContain('santa-hat');

    await call('PATCH', `/api/players/${player.id}`, { dog: 'alma' });
    expect((await postRun(player.id, 5, 3)).body.newItem).toEqual({ id: 'santa-hat', name: 'Tonttulakki' });
  });

  it('dresses a dog only in items it has won, and keeps something on its neck', async () => {
    const { call, register, postRun } = setup(december(3));
    const player = await register('Timo');
    const put = (body: unknown) => call('PUT', `/api/players/${player.id}/outfit`, body);
    expect((await put({ dog: 'elmo', slot: 'head', item: 'santa-hat' })).status).toBe(400);
    await postRun(player.id, 5, 3);
    expect((await put({ dog: 'elmo', slot: 'neck', item: 'santa-hat' })).status).toBe(400);
    expect((await put({ dog: 'elmo', slot: 'head', item: null })).body.dogs.elmo.outfit).toEqual({ neck: 'collar' });
    expect((await put({ dog: 'elmo', slot: 'neck', item: null })).body.dogs.elmo.outfit).toEqual({ neck: 'collar' });
    expect((await put({ dog: 'elmo', slot: 'head', item: 'santa-hat' })).body.dogs.elmo.outfit).toEqual({ neck: 'collar', head: 'santa-hat' });
    expect((await call('GET', `/api/players/${player.id}/wardrobe`)).body.dogs.laku.outfit).toEqual({ neck: 'collar' });
  });
});

describe('wardrobe in test mode', () => {
  it('lets every dog wear every item, without touching what real play has won', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const test = { 'x-test-key': TEST_KEY };
    const wardrobe = (await call('GET', `/api/players/${player.id}/wardrobe`, undefined, test)).body;
    expect(wardrobe.dogs.alma.unlocked).toContain('star-band');
    const put = await call('PUT', `/api/players/${player.id}/outfit`, { dog: 'alma', slot: 'head', item: 'star-band' }, test);
    expect(put.body.dogs.alma.outfit.head).toBe('star-band');
    const real = (await call('GET', `/api/players/${player.id}/wardrobe`)).body;
    expect(real.dogs.alma.unlocked).toEqual(['collar']);
    expect(real.dogs.alma.outfit).toEqual({ neck: 'collar' });
  });
});

describe('test mode switched off', () => {
  it('saves runs and reports no test mode when no test key is configured', async () => {
    const app = createApp({ store: new Store(':memory:'), now: () => new Date(december(3)) });
    const json = { 'content-type': 'application/json' };
    const player = await (await app.request('/api/players', { method: 'POST', headers: json, body: JSON.stringify({ name: 'Timo', dog: 'elmo' }) })).json();
    const calendar = await (await app.request('/api/calendar')).json();
    expect(calendar.testMode).toBe(false);
    const run = await app.request('/api/runs', { method: 'POST', headers: { ...json, 'x-test-key': '' }, body: JSON.stringify({ playerId: player.id, day: 1, gingerbread: 5, hearts: 3 }) });
    expect(await run.json()).toMatchObject({ saved: true });
  });
});

describe('static files', () => {
  it('serves the page uncached and hashed build files as immutable', async () => {
    const root = mkdtempSync(join(tmpdir(), 'agility-static-'));
    writeFileSync(join(root, 'index.html'), '<!doctype html><title>Agility Camp</title>');
    mkdirSync(join(root, 'assets'));
    writeFileSync(join(root, 'assets', 'index-abc123.js'), 'console.log(1)');
    const { call } = setup(december(3), root);
    const page = await call('GET', '/');
    expect(page.headers.get('cache-control')).toBe('no-cache');
    const deepLink = await call('GET', '/calendar');
    expect(deepLink.body).toContain('Agility Camp');
    const asset = await call('GET', '/assets/index-abc123.js');
    expect(asset.headers.get('cache-control')).toContain('immutable');
    expect((await call('GET', '/assets/startGame-gone.js')).status).toBe(404);
  });
});

describe('the new game', () => {
  it('keeps a dog for each player apart from the calendar dogs, named and coloured', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo', 'alma');
    expect((await call('GET', `/api/camp/players/${player.id}`)).body.dog).toBeNull();
    const made = await call('PUT', `/api/camp/players/${player.id}/dog`, { name: '  Pörrö ', colour: 'black', collar: 'blue' });
    expect(made.body).toEqual({ dog: { name: 'Pörrö', colour: 'black', collar: 'blue' } });
    await call('PUT', `/api/camp/players/${player.id}/dog`, { name: 'Pörrö', colour: 'grey', collar: 'pink' });
    expect((await call('GET', `/api/camp/players/${player.id}`)).body.dog).toEqual({ name: 'Pörrö', colour: 'grey', collar: 'pink' });
    // The calendar player and their dog are untouched.
    expect((await call('GET', `/api/players/${player.id}`)).body.dog).toBe('alma');
  });

  it('refuses unknown players, empty names and unknown colours', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    expect((await call('GET', '/api/camp/players/nobody')).status).toBe(404);
    expect((await call('PUT', '/api/camp/players/nobody/dog', { name: 'Pörrö', colour: 'black', collar: 'red' })).status).toBe(404);
    expect((await call('PUT', `/api/camp/players/${player.id}/dog`, { name: ' ', colour: 'black', collar: 'red' })).status).toBe(400);
    expect((await call('PUT', `/api/camp/players/${player.id}/dog`, { name: 'Pörrö', colour: 'pink', collar: 'red' })).status).toBe(400);
    expect((await call('PUT', `/api/camp/players/${player.id}/dog`, { name: 'Pörrö', colour: 'black', collar: 'plaid' })).status).toBe(400);
  });

  it('never lets a calendar dog wear the new game\'s collars', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const res = await call('PUT', `/api/players/${player.id}/outfit`, { dog: 'elmo', slot: 'neck', item: 'collar-blue' }, { 'x-test-key': TEST_KEY });
    expect(res.status).toBe(400);
  });

  it('keeps finished runs, adds up biscuits and runs, and keeps each course at its record', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const empty = (await call('GET', `/api/camp/players/${player.id}`)).body.stats;
    expect(empty).toEqual({ treats: 0, runs: 0, best: {}, owned: [] });
    const total = cookieCount(WINTER);
    // A first finish is a record.
    const first = await call('POST', '/api/camp/runs', { playerId: player.id, course: WINTER.day, treats: total, hearts: 2 });
    expect(first.body).toMatchObject({ points: total * 10 + 100, record: true });
    // Fewer points: the biscuits still add up, but it is no record.
    const second = await call('POST', '/api/camp/runs', { playerId: player.id, course: WINTER.day, treats: 5, hearts: 3 });
    expect(second.body).toMatchObject({ points: 5 * 10 + 150, record: false });
    const stats = (await call('GET', `/api/camp/players/${player.id}`)).body.stats;
    expect(stats).toEqual({ treats: total + 5, runs: 2, best: { [WINTER.day]: { points: total * 10 + 100 } }, owned: [] });
  });

  it('counts treats from unfinished runs towards biscuits, never runs or records', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    // Out of hearts with 12 treats: they count.
    expect((await call('POST', '/api/camp/treats', { playerId: player.id, course: WINTER.day, treats: 12 })).body.stats).toEqual({ treats: 12, runs: 0, best: {}, owned: [] });
    // A run whose first 7 treats were counted when the game was hidden, then finished with 20.
    await call('POST', '/api/camp/treats', { playerId: player.id, course: WINTER.day, treats: 7 });
    const finished = await call('POST', '/api/camp/runs', { playerId: player.id, course: WINTER.day, treats: 20, hearts: 3, banked: 7 });
    expect(finished.body).toMatchObject({ points: 20 * 10 + 150, record: true });
    expect(finished.body.stats).toEqual({ treats: 12 + 20, runs: 1, best: { [WINTER.day]: { points: 20 * 10 + 150 } }, owned: [] });
  });

  it('refuses impossible unfinished treats', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const treats = (body: object) => call('POST', '/api/camp/treats', { playerId: player.id, course: WINTER.day, treats: 1, ...body });
    expect((await treats({})).status).toBe(200);
    expect((await treats({ treats: 0 })).status).toBe(400);
    expect((await treats({ treats: 2.5 })).status).toBe(400);
    expect((await treats({ treats: cookieCount(WINTER) + 1 })).status).toBe(400);
    expect((await treats({ course: 1 })).status).toBe(400);
    expect((await treats({ playerId: 'nobody' })).status).toBe(400);
    const run = (body: object) => call('POST', '/api/camp/runs', { playerId: player.id, course: WINTER.day, treats: 5, hearts: 3, ...body });
    expect((await run({ banked: 6 })).status).toBe(400);
    expect((await run({ banked: -1 })).status).toBe(400);
  });

  /** Finish Winter Wonderland until there are enough biscuits, and buy Winter Summit. */
  const buySummit = async (call: ReturnType<typeof setup>['call'], playerId: string) => {
    const price = COURSE_PRICES[SUMMIT.day]!;
    const each = cookieCount(WINTER);
    for (let got = 0; got < price; got += each) await call('POST', '/api/camp/runs', { playerId, course: WINTER.day, treats: each, hearts: 3 });
    return call('POST', '/api/camp/courses', { playerId, course: SUMMIT.day });
  };

  it('sells Winter Summit for biscuits, once, and keeps the change', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const buy = (body: object = {}) => call('POST', '/api/camp/courses', { playerId: player.id, course: SUMMIT.day, ...body });
    const price = COURSE_PRICES[SUMMIT.day]!;
    // Too few biscuits: nothing changes.
    await call('POST', '/api/camp/treats', { playerId: player.id, course: WINTER.day, treats: 100 });
    expect(await buy()).toMatchObject({ status: 409, body: { error: 'too-few-treats' } });
    expect((await call('GET', `/api/camp/players/${player.id}`)).body.stats).toMatchObject({ treats: 100, owned: [] });
    const runs = Math.ceil(price / cookieCount(WINTER));
    const left = 100 + runs * cookieCount(WINTER) - price;
    expect((await buySummit(call, player.id)).body.stats).toMatchObject({ treats: left, runs, owned: [SUMMIT.day] });
    // Buying again costs nothing.
    expect(await buy()).toMatchObject({ status: 200, body: { stats: { treats: left, owned: [SUMMIT.day] } } });
    // Free courses, calendar doors and unknown players buy nothing.
    expect((await buy({ course: WINTER.day })).status).toBe(400);
    expect((await buy({ course: 1 })).status).toBe(400);
    expect((await buy({ playerId: 'nobody' })).status).toBe(400);
    // One player's course is not another's.
    const other = await register('Maija');
    expect((await call('GET', `/api/camp/players/${other.id}`)).body.stats.owned).toEqual([]);
  });

  it('takes no runs or treats from a course that is not bought', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    expect((await call('POST', '/api/camp/runs', { playerId: player.id, course: SUMMIT.day, treats: 5, hearts: 3 })).status).toBe(403);
    expect((await call('POST', '/api/camp/treats', { playerId: player.id, course: SUMMIT.day, treats: 5 })).status).toBe(403);
    expect((await call('GET', `/api/camp/players/${player.id}`)).body.stats).toEqual({ treats: 0, runs: 0, best: {}, owned: [] });
  });

  it('opens every course in test mode without buying', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const test = { 'x-test-key': TEST_KEY };
    expect((await call('GET', `/api/camp/players/${player.id}`, undefined, test)).body.stats).toMatchObject({ treats: 0, owned: [SUMMIT.day] });
    expect((await call('POST', '/api/camp/runs', { playerId: player.id, course: SUMMIT.day, treats: 5, hearts: 3 }, test)).status).toBe(200);
    // Without the key the same player still has to buy it.
    expect((await call('GET', `/api/camp/players/${player.id}`)).body.stats.owned).toEqual([]);
  });

  it('keeps Winter Summit records apart from Winter Wonderland', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    await buySummit(call, player.id);
    const summit = await call('POST', '/api/camp/runs', { playerId: player.id, course: SUMMIT.day, treats: cookieCount(SUMMIT), hearts: 1, tricks: 1000 });
    expect(summit.body).toMatchObject({ points: cookieCount(SUMMIT) * 10 + 1000 + 50, record: true });
    const stats = (await call('GET', `/api/camp/players/${player.id}`)).body.stats;
    expect(Object.keys(stats.best).sort()).toEqual([String(WINTER.day), String(SUMMIT.day)].sort());
    // The prize bone counts at its worth: more treats than there are treat spots is a valid run.
    expect(cookieCount(SUMMIT)).toBeGreaterThan(SUMMIT.build().cookies.length);
    const over = await call('POST', '/api/camp/runs', { playerId: player.id, course: SUMMIT.day, treats: cookieCount(SUMMIT) + 1, hearts: 1 });
    expect(over.status).toBe(400);
  });

  it('refuses runs on courses outside the new game and impossible runs', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const run = (body: object) => call('POST', '/api/camp/runs', { playerId: player.id, course: WINTER.day, treats: 1, hearts: 3, ...body });
    expect((await run({ course: 1 })).status).toBe(400);
    expect((await run({ treats: cookieCount(WINTER) + 1 })).status).toBe(400);
    expect((await run({ hearts: 0 })).status).toBe(400);
    expect((await run({ playerId: 'nobody' })).status).toBe(400);
    expect((await run({ tricks: 150 })).status).toBe(400);
    expect((await run({ tricks: -100 })).status).toBe(400);
  });

  it('counts trick points towards the points', async () => {
    const { call, register } = setup(december(3));
    const player = await register('Timo');
    const res = await call('POST', '/api/camp/runs', { playerId: player.id, course: WINTER.day, treats: 0, hearts: 2, tricks: 300 });
    expect(res.body).toMatchObject({ points: 300 + 100 });
  });

  it('serves its own page at /game/', async () => {
    const root = mkdtempSync(join(tmpdir(), 'agility-static-'));
    writeFileSync(join(root, 'index.html'), '<!doctype html><title>Joulupeli</title>');
    mkdirSync(join(root, 'game'));
    writeFileSync(join(root, 'game', 'index.html'), '<!doctype html><title>Agility Camp game</title>');
    const { call } = setup(december(3), root);
    expect((await call('GET', '/game/')).body).toContain('Agility Camp game');
    expect((await call('GET', '/game/courses')).body).toContain('Agility Camp game');
    expect((await call('GET', '/game')).body).toContain('Agility Camp game');
    expect((await call('GET', '/')).body).toContain('Joulupeli');
  });
});

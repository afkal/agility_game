// Calls to the game server. A test key given in the page address
// (`?testi=<key>`) is kept for the browser session and sent with every call.

import type { CalendarDate, DoorState } from '../shared/calendar.ts';
import type { CampDog, CampStats } from '../shared/camp.ts';
import type { DogId, LeaderboardEntry, Player } from '../shared/profiles.ts';
import { type Reaction, type ReactionCounts, noReactions } from '../shared/reactions.ts';
import type { Outfit, Slot } from '../shared/wardrobe.ts';

export type { LeaderboardEntry, Player };

export interface CalendarDoor {
  day: number;
  state: DoorState;
  best: number | null;
}

export interface Calendar {
  today: CalendarDate;
  season: number | null;
  testMode: boolean;
  doors: CalendarDoor[];
}

/** Someone who has joined, with their dog as it is dressed. */
export interface RosterEntry {
  /** Names the player when reacting to their dog; not their id. */
  ref: string;
  name: string;
  dog: DogId;
  outfit: Outfit;
  /** Has run the whole calendar, up to Christmas Eve. */
  star: boolean;
  /** The reactions the dog has had. */
  reactions: ReactionCounts;
  /** The reaction the asking player gave this dog today. */
  mine: Reaction | null;
  /** The asking player's own dog. */
  self: boolean;
}

export interface ReactionNews {
  dog: DogId;
  kind: Reaction;
  count: number;
}

/** For each dog: the items it has won and what it wears. */
export interface Wardrobe {
  dogs: Record<DogId, { unlocked: string[]; outfit: Outfit }>;
}

export interface RunPost {
  playerId: string;
  day: number;
  gingerbread: number;
  hearts: number;
}

export interface Api {
  register(name: string, dog: DogId): Promise<Player>;
  /** The player with this sign-in code, or null if there is none. */
  signIn(pin: string): Promise<Player | null>;
  getPlayer(id: string): Promise<Player | null>;
  updatePlayer(id: string, changes: { dog?: DogId; name?: string }): Promise<Player>;
  calendar(playerId: string): Promise<Calendar>;
  leaderboard(day: number): Promise<LeaderboardEntry[]>;
  postRun(run: RunPost): Promise<{ saved: boolean; test?: boolean; newItem?: { id: string; name: string } | null; outfit?: Outfit }>;
  wardrobe(playerId: string): Promise<Wardrobe>;
  /** Everyone on the starting line, with the reactions `playerId` gave today. */
  roster(playerId?: string): Promise<RosterEntry[]>;
  /** React to a dog on the starting line for today, or take it back with null. */
  react(playerId: string, to: string, kind: Reaction | null): Promise<{ reactions: ReactionCounts; mine: Reaction | null }>;
  /** Reactions the player's dogs have had since last asked. */
  reactionNews(playerId: string): Promise<ReactionNews[]>;
  /** Put an item on a dog, or take the slot's item off with null. */
  setOutfitItem(playerId: string, dog: DogId, slot: Slot, item: string | null): Promise<Wardrobe>;
  /** The player's dog in the new game (null before they have made one) and their totals and records. */
  campProfile(playerId: string): Promise<{ dog: CampDog | null; stats: CampStats }>;
  /** Save a finished run in the new game; resolves to the player's new stats. */
  postCampRun(run: { playerId: string; course: number; treats: number; hearts: number; tricks: number; banked: number }): Promise<{ record: boolean; stats: CampStats }>;
  /** Count treats from a run that did not finish; the request outlives the page if it is closing. */
  postCampTreats(treats: { playerId: string; course: number; treats: number }): Promise<{ stats: CampStats }>;
  /** Buy a course with biscuits; resolves to the player's new stats. Fails with status 409 when there are too few. */
  buyCampCourse(playerId: string, course: number): Promise<{ stats: CampStats }>;
  /** Make or change the player's dog in the new game. */
  setCampDog(playerId: string, dog: CampDog): Promise<CampDog>;
}

const TEST_KEY_STORAGE = 'agility-camp.test-key';
/** A request that has not answered by then counts as failed, so the player can retry. */
const REQUEST_TIMEOUT_MS = 10_000;

function testKey(): string | null {
  try {
    const fromUrl = new URLSearchParams(location.search).get('testi');
    if (fromUrl) {
      sessionStorage.setItem(TEST_KEY_STORAGE, fromUrl);
      // Keep the secret out of the address bar, history and shared links.
      const url = new URL(location.href);
      url.searchParams.delete('testi');
      history.replaceState(history.state, '', url);
    }
    return sessionStorage.getItem(TEST_KEY_STORAGE);
  } catch {
    return new URLSearchParams(location.search).get('testi');
  }
}

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call<T>(method: string, path: string, body?: unknown, keepalive = false): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const key = testKey();
  if (key) headers['x-test-key'] = key;
  const res = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    keepalive,
  });
  if (!res.ok) throw new HttpError(res.status, `${method} ${path} failed with ${res.status}`);
  return (await res.json()) as T;
}

export const api: Api = {
  register: (name, dog) => call('POST', '/api/players', { name, dog }),
  async getPlayer(id) {
    const res = await fetch(`/api/players/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GET player failed with ${res.status}`);
    return (await res.json()) as Player;
  },
  async signIn(pin) {
    try {
      return await call<Player>('POST', '/api/players/sign-in', { pin });
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return null;
      throw error;
    }
  },
  updatePlayer: (id, changes) => call('PATCH', `/api/players/${encodeURIComponent(id)}`, changes),
  calendar: (playerId) => call('GET', `/api/calendar?player=${encodeURIComponent(playerId)}`),
  leaderboard: async (day) => (await call<{ entries: LeaderboardEntry[] }>('GET', `/api/levels/${day}/leaderboard`)).entries,
  postRun: (run) => call('POST', '/api/runs', run),
  wardrobe: (playerId) => call('GET', `/api/players/${encodeURIComponent(playerId)}/wardrobe`),
  roster: async (playerId) => {
    const { players } = await call<{ players: Partial<RosterEntry>[] }>(
      'GET',
      `/api/roster${playerId ? `?player=${encodeURIComponent(playerId)}` : ''}`,
    );
    // A server from before reactions sends none; the dogs then show without them.
    return players.map((p) => ({ ref: '', reactions: noReactions(), mine: null, self: true, ...p }) as RosterEntry);
  },
  react: (playerId, to, kind) => call('PUT', '/api/reactions', { from: playerId, to, kind }),
  reactionNews: async (playerId) =>
    (await call<{ news: ReactionNews[] }>('POST', `/api/players/${encodeURIComponent(playerId)}/reactions/news`)).news,
  setOutfitItem: (playerId, dog, slot, item) =>
    call('PUT', `/api/players/${encodeURIComponent(playerId)}/outfit`, { dog, slot, item }),
  campProfile: (playerId) => call('GET', `/api/camp/players/${encodeURIComponent(playerId)}`),
  postCampRun: (run) => call('POST', '/api/camp/runs', run),
  postCampTreats: (treats) => call('POST', '/api/camp/treats', treats, true),
  buyCampCourse: (playerId, course) => call('POST', '/api/camp/courses', { playerId, course }),
  setCampDog: async (playerId, dog) =>
    (await call<{ dog: CampDog }>('PUT', `/api/camp/players/${encodeURIComponent(playerId)}/dog`, dog)).dog,
};

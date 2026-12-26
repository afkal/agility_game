// Every database query lives here, so the SQLite driver can be swapped in one
// place.

import type { CampDog, CampStats, CourseBest } from '../shared/camp.ts';
import { randomInt, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { type DogId, type LeaderboardEntry, PIN_LENGTH, type Player } from '../shared/profiles.ts';
import { type Reaction, type ReactionCounts, isReaction, noReactions } from '../shared/reactions.ts';
import type { Outfit, Slot } from '../shared/wardrobe.ts';

/** Christmas Eve's door: finishing it earns the golden star. */
const LAST_DOOR = 24;

export interface RunRecord {
  playerId: string;
  /** The dog that ran; finishing a door with a dog wins that door's item for it. */
  dog: DogId;
  season: number;
  day: number;
  gingerbread: number;
  hearts: number;
  score: number;
  /** Played in test mode; kept apart from real results. */
  test: boolean;
}

export class Store {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.migrateFromNamedPlayers();
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        dog TEXT NOT NULL,
        pin TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id TEXT NOT NULL REFERENCES players(id),
        season INTEGER NOT NULL,
        day INTEGER NOT NULL,
        gingerbread INTEGER NOT NULL,
        hearts INTEGER NOT NULL,
        score INTEGER NOT NULL,
        test INTEGER NOT NULL DEFAULT 0,
        dog TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS runs_by_level ON runs (season, day);
      CREATE TABLE IF NOT EXISTS outfits (
        player_id TEXT NOT NULL REFERENCES players(id),
        dog TEXT NOT NULL,
        slot TEXT NOT NULL,
        item TEXT NOT NULL,
        PRIMARY KEY (player_id, dog, slot)
      );
      CREATE TABLE IF NOT EXISTS reactions (
        from_player TEXT NOT NULL REFERENCES players(id),
        to_player TEXT NOT NULL REFERENCES players(id),
        dog TEXT NOT NULL,
        date TEXT NOT NULL,
        kind TEXT NOT NULL,
        test INTEGER NOT NULL DEFAULT 0,
        seen INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (from_player, to_player, dog, date, test)
      );
      CREATE INDEX IF NOT EXISTS reactions_to ON reactions (to_player, dog, test);
      CREATE TABLE IF NOT EXISTS camp_runs (
        player_id TEXT NOT NULL REFERENCES players(id),
        course INTEGER NOT NULL,
        treats INTEGER NOT NULL,
        hearts INTEGER NOT NULL,
        points INTEGER NOT NULL,
        stars INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS camp_runs_player ON camp_runs (player_id, course);
      CREATE TABLE IF NOT EXISTS camp_treats (
        player_id TEXT NOT NULL REFERENCES players(id),
        course INTEGER NOT NULL,
        treats INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS camp_treats_player ON camp_treats (player_id);
      CREATE TABLE IF NOT EXISTS camp_courses (
        player_id TEXT NOT NULL REFERENCES players(id),
        course INTEGER NOT NULL,
        price INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (player_id, course)
      );
      CREATE TABLE IF NOT EXISTS camp_dogs (
        player_id TEXT PRIMARY KEY REFERENCES players(id),
        name TEXT NOT NULL,
        colour TEXT NOT NULL,
        collar TEXT NOT NULL DEFAULT 'red',
        created_at TEXT NOT NULL
      );
    `);
    // Runs from before the wardrobe did not record the dog.
    const runColumns = this.db.prepare("SELECT name FROM pragma_table_info('runs')").all() as { name: string }[];
    if (!runColumns.some((c) => c.name === 'dog')) this.db.exec('ALTER TABLE runs ADD COLUMN dog TEXT;');
    // New-game dogs made before collars could be chosen wear red.
    const campColumns = this.db.prepare("SELECT name FROM pragma_table_info('camp_dogs')").all() as { name: string }[];
    if (!campColumns.some((c) => c.name === 'collar')) this.db.exec("ALTER TABLE camp_dogs ADD COLUMN collar TEXT NOT NULL DEFAULT 'red';");
    // Treats of a run already counted before it finished, from before they were.
    const campRunColumns = this.db.prepare("SELECT name FROM pragma_table_info('camp_runs')").all() as { name: string }[];
    if (!campRunColumns.some((c) => c.name === 'banked')) this.db.exec('ALTER TABLE camp_runs ADD COLUMN banked INTEGER NOT NULL DEFAULT 0;');
  }

  /**
   * Databases from before sign-in codes matched players by name. Give every
   * player a code and drop the one-player-per-name rule, keeping all results.
   */
  private migrateFromNamedPlayers(): void {
    const columns = this.db.prepare("SELECT name FROM pragma_table_info('players')").all() as { name: string }[];
    if (columns.length === 0 || columns.some((c) => c.name === 'pin')) return;
    const players = this.db.prepare('SELECT id, name, dog, created_at FROM players').all() as {
      id: string;
      name: string;
      dog: string;
      created_at: string;
    }[];
    const hasTestColumn = (this.db.prepare("SELECT name FROM pragma_table_info('runs')").all() as { name: string }[]).some(
      (c) => c.name === 'test',
    );
    // Results point at players by id; the ids stay the same while the table is rebuilt.
    this.db.exec('PRAGMA foreign_keys = OFF; BEGIN;');
    try {
      this.db.exec(`
        CREATE TABLE players_new (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          dog TEXT NOT NULL,
          pin TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);
      const insert = this.db.prepare('INSERT INTO players_new (id, name, dog, pin, created_at) VALUES (?, ?, ?, ?, ?)');
      const used = new Set<string>();
      for (const p of players) {
        let pin = newPin();
        while (used.has(pin)) pin = newPin();
        used.add(pin);
        insert.run(p.id, p.name, p.dog, pin, p.created_at);
      }
      this.db.exec('DROP TABLE players; ALTER TABLE players_new RENAME TO players;');
      if (!hasTestColumn) this.db.exec('ALTER TABLE runs ADD COLUMN test INTEGER NOT NULL DEFAULT 0;');
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    } finally {
      this.db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  /** A new player with a fresh sign-in code. Names need not be unique. */
  createPlayer(name: string, dog: DogId): Player {
    const id = randomUUID();
    const trimmed = name.trim();
    const insert = this.db.prepare('INSERT INTO players (id, name, dog, pin) VALUES (?, ?, ?, ?)');
    for (;;) {
      const pin = newPin();
      try {
        insert.run(id, trimmed, dog, pin);
        return { id, name: trimmed, dog, pin };
      } catch (error) {
        // Another player already has this code; draw again.
        if (!String(error).includes('UNIQUE')) throw error;
      }
    }
  }

  getPlayer(id: string): Player | undefined {
    return this.db.prepare('SELECT id, name, dog, pin FROM players WHERE id = ?').get(id) as Player | undefined;
  }

  /** Every player, earliest first. */
  listPlayers(): Player[] {
    return this.db.prepare('SELECT id, name, dog, pin FROM players ORDER BY created_at, rowid').all() as unknown as Player[];
  }

  playerByPin(pin: string): Player | undefined {
    return this.db.prepare('SELECT id, name, dog, pin FROM players WHERE pin = ?').get(pin) as Player | undefined;
  }

  updatePlayer(id: string, changes: { dog?: DogId; name?: string }): boolean {
    let changed = false;
    if (changes.dog) changed = this.db.prepare('UPDATE players SET dog = ? WHERE id = ?').run(changes.dog, id).changes > 0;
    if (changes.name) changed = this.db.prepare('UPDATE players SET name = ? WHERE id = ?').run(changes.name.trim(), id).changes > 0;
    return changed;
  }

  addRun(run: RunRecord): void {
    this.db
      .prepare('INSERT INTO runs (player_id, season, day, gingerbread, hearts, score, test, dog) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(run.playerId, run.season, run.day, run.gingerbread, run.hearts, run.score, run.test ? 1 : 0, run.dog);
  }

  /** Doors each of the player's dogs has finished, in any season, from real or from test runs. */
  finishedDays(playerId: string, test = false): Map<DogId, number[]> {
    const rows = this.db
      .prepare('SELECT DISTINCT dog, day FROM runs WHERE player_id = ? AND test = ? AND dog IS NOT NULL')
      .all(playerId, test ? 1 : 0) as { dog: DogId; day: number }[];
    const days = new Map<DogId, number[]>();
    for (const row of rows) days.set(row.dog, [...(days.get(row.dog) ?? []), row.day]);
    return days;
  }

  /** The outfit choices stored for one of the player's dogs; slots never changed are missing. */
  storedOutfit(playerId: string, dog: DogId): Outfit {
    const rows = this.db.prepare('SELECT slot, item FROM outfits WHERE player_id = ? AND dog = ?').all(playerId, dog) as {
      slot: Slot;
      item: string;
    }[];
    return Object.fromEntries(rows.map((r) => [r.slot, r.item]));
  }

  /** Dress a dog: `item` in `slot`, or an empty string for nothing there. */
  setOutfitItem(playerId: string, dog: DogId, slot: Slot, item: string): void {
    this.db
      .prepare('INSERT INTO outfits (player_id, dog, slot, item) VALUES (?, ?, ?, ?) ON CONFLICT (player_id, dog, slot) DO UPDATE SET item = excluded.item')
      .run(playerId, dog, slot, item);
  }

  /**
   * Give a dog a reaction for the day, `date` as YYYY-MM-DD, or take back the
   * day's reaction with null. A changed reaction counts as new for the owner.
   */
  /** The player's dog in the new game, if they have made one. */
  campDog(playerId: string): CampDog | undefined {
    const row = this.db.prepare('SELECT name, colour, collar FROM camp_dogs WHERE player_id = ?').get(playerId) as CampDog | undefined;
    return row ? { name: row.name, colour: row.colour, collar: row.collar } : undefined;
  }

  /**
   * Keep a finished run in the new game. `banked` is how many of its treats
   * were already counted while it was under way (see addCampTreats).
   */
  addCampRun(run: { playerId: string; course: number; treats: number; hearts: number; points: number; banked?: number }): void {
    this.db
      .prepare('INSERT INTO camp_runs (player_id, course, treats, hearts, points, stars, banked, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      // Stars were dropped (2026-12-13); the column stays for old rows and new ones store 0.
      .run(run.playerId, run.course, run.treats, run.hearts, run.points, 0, run.banked ?? 0, new Date().toISOString());
  }

  /** Count treats from a run that has not finished: out of hearts, stopped, or the game closed. */
  addCampTreats(playerId: string, course: number, treats: number): void {
    this.db
      .prepare('INSERT INTO camp_treats (player_id, course, treats, created_at) VALUES (?, ?, ?, ?)')
      .run(playerId, course, treats, new Date().toISOString());
  }

  /**
   * The player's totals in the new game: every treat collected, finished or
   * not, less those spent; the finished runs; each course's best; and the
   * courses bought.
   */
  campTotals(playerId: string): CampStats {
    const totals = this.db
      .prepare(
        `SELECT COALESCE(SUM(treats - banked), 0) AS treats, COUNT(*) AS runs FROM camp_runs WHERE player_id = ?`,
      )
      .get(playerId) as { treats: number; runs: number };
    const unfinished = this.db
      .prepare('SELECT COALESCE(SUM(treats), 0) AS treats FROM camp_treats WHERE player_id = ?')
      .get(playerId) as { treats: number };
    const bought = this.db.prepare('SELECT course, price FROM camp_courses WHERE player_id = ? ORDER BY course').all(playerId) as {
      course: number;
      price: number;
    }[];
    const spent = bought.reduce((sum, b) => sum + b.price, 0);
    const rows = this.db
      .prepare('SELECT course, MAX(points) AS points FROM camp_runs WHERE player_id = ? GROUP BY course')
      .all(playerId) as { course: number; points: number }[];
    const best: Record<number, CourseBest> = {};
    for (const row of rows) best[row.course] = { points: row.points };
    return { treats: totals.treats + unfinished.treats - spent, runs: totals.runs, best, owned: bought.map((b) => b.course) };
  }

  /**
   * Buy a course with the player's treats. Nothing here waits, so no other
   * request can spend the same treats between the check and the buy.
   */
  buyCampCourse(playerId: string, course: number, price: number): 'bought' | 'owned' | 'too-few-treats' {
    const { treats, owned } = this.campTotals(playerId);
    if (owned.includes(course)) return 'owned';
    if (treats < price) return 'too-few-treats';
    this.db
      .prepare('INSERT INTO camp_courses (player_id, course, price, created_at) VALUES (?, ?, ?, ?)')
      .run(playerId, course, price, new Date().toISOString());
    return 'bought';
  }

  /** Make or change the player's dog in the new game. */
  setCampDog(playerId: string, dog: CampDog): void {
    this.db
      .prepare(
        `INSERT INTO camp_dogs (player_id, name, colour, collar, created_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (player_id) DO UPDATE SET name = excluded.name, colour = excluded.colour, collar = excluded.collar`,
      )
      .run(playerId, dog.name, dog.colour, dog.collar, new Date().toISOString());
  }

  setReaction(from: string, to: string, dog: DogId, date: string, kind: Reaction | null, test = false): void {
    if (kind === null) {
      this.db
        .prepare('DELETE FROM reactions WHERE from_player = ? AND to_player = ? AND dog = ? AND date = ? AND test = ?')
        .run(from, to, dog, date, test ? 1 : 0);
      return;
    }
    this.db
      .prepare(
        `INSERT INTO reactions (from_player, to_player, dog, date, kind, test) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (from_player, to_player, dog, date, test) DO UPDATE SET kind = excluded.kind, seen = 0`,
      )
      .run(from, to, dog, date, kind, test ? 1 : 0);
  }

  /** How many of each reaction a player's dog has had, over all days. */
  reactionCounts(to: string, dog: DogId, test = false): ReactionCounts {
    const rows = this.db
      .prepare('SELECT kind, COUNT(*) AS count FROM reactions WHERE to_player = ? AND dog = ? AND test = ? GROUP BY kind')
      .all(to, dog, test ? 1 : 0) as { kind: string; count: number }[];
    const counts = noReactions();
    for (const row of rows) if (isReaction(row.kind)) counts[row.kind] = row.count;
    return counts;
  }

  /** The reaction one player has given another's dog on the day, if any. */
  reactionOf(from: string, to: string, dog: DogId, date: string, test = false): Reaction | null {
    const row = this.db
      .prepare('SELECT kind FROM reactions WHERE from_player = ? AND to_player = ? AND dog = ? AND date = ? AND test = ?')
      .get(from, to, dog, date, test ? 1 : 0) as { kind: string } | undefined;
    return row && isReaction(row.kind) ? row.kind : null;
  }

  /** Reactions the player's dogs have had since the player last looked, which now count as seen. */
  takeNewReactions(to: string, test = false): { dog: DogId; kind: Reaction; count: number }[] {
    const t = test ? 1 : 0;
    const rows = this.db
      .prepare('SELECT dog, kind, COUNT(*) AS count FROM reactions WHERE to_player = ? AND test = ? AND seen = 0 GROUP BY dog, kind')
      .all(to, t) as { dog: DogId; kind: string; count: number }[];
    this.db.prepare('UPDATE reactions SET seen = 1 WHERE to_player = ? AND test = ? AND seen = 0').run(to, t);
    return rows.filter((row): row is { dog: DogId; kind: Reaction; count: number } => isReaction(row.kind));
  }

  /** The player's best score per day in the season, from real or from test runs. */
  bestScores(playerId: string, season: number, test = false): Map<number, number> {
    const rows = this.db
      .prepare('SELECT day, MAX(score) AS best FROM runs WHERE player_id = ? AND season = ? AND test = ? GROUP BY day')
      .all(playerId, season, test ? 1 : 0) as { day: number; best: number }[];
    return new Map(rows.map((r) => [r.day, r.best]));
  }

  /** Every player's best score on the day, highest first, from real or from test runs. */
  leaderboard(season: number, day: number, test = false): LeaderboardEntry[] {
    return this.db
      .prepare(
        `SELECT p.name AS name, p.dog AS dog, MAX(r.score) AS score,
                EXISTS (SELECT 1 FROM runs s WHERE s.player_id = p.id AND s.season = r.season AND s.day = ? AND s.test = r.test) AS star
         FROM runs r JOIN players p ON p.id = r.player_id
         WHERE r.season = ? AND r.day = ? AND r.test = ?
         GROUP BY r.player_id
         ORDER BY score DESC, p.name ASC`,
      )
      .all(LAST_DOOR, season, day, test ? 1 : 0)
      .map((row) => ({ ...(row as unknown as LeaderboardEntry), star: Boolean((row as { star: number }).star) }));
  }

  /** The doors the player has run to the finish this season, with any dog. */
  finishedDoors(playerId: string, season: number, test = false): Set<number> {
    const rows = this.db
      .prepare('SELECT DISTINCT day FROM runs WHERE player_id = ? AND season = ? AND test = ? AND day >= 1')
      .all(playerId, season, test ? 1 : 0) as { day: number }[];
    return new Set(rows.map((r) => r.day));
  }
}

function newPin(): string {
  return String(randomInt(0, 10 ** PIN_LENGTH)).padStart(PIN_LENGTH, '0');
}

// Starts a level in a host element: the Phaser canvas plus the HTML parts
// around it (back button, rotate prompt and finish screen).

import { FINNISH, type GameTexts } from './texts.ts';
import type { CoatColour } from '../../shared/camp.ts';
import Phaser from 'phaser';
import { WORLD_WIDTH } from '../../shared/constants.ts';
import { type Level, levelTitle } from '../../shared/levels/registry.ts';
import { coursePoints } from '../../shared/coursePoints.ts';
import type { DogId } from '../../shared/profiles.ts';
import { score } from '../../shared/score.ts';
import type { Outfit } from '../../shared/wardrobe.ts';
import { dogPicture, itemPicture } from '../ui/dogPicture.ts';
import { el } from '../dom.ts';
import { dogLook } from './dogs.ts';
import { type Practice, PlayScene } from './PlayScene.ts';
import { enterFullscreen, exitFullscreen, followVisibleViewport, viewHeight } from './viewport.ts';
import './game.css';
import { ChristmasSounds } from './sound.ts';

export interface RunResult {
  day: number;
  gingerbread: number;
  hearts: number;
  score: number;
  /** Trick points, on courses with tricks. */
  tricks?: number;
  /** Treats of this run already counted through bankTreats before it finished. */
  banked?: number;
}

/** What happened to a finished run's result. */
export interface SaveOutcome {
  status: 'saved' | 'saved-test' | 'practice' | 'test-course' | 'failed';
  /** The item this run won for the dog, the first time it finishes the door. */
  newItem?: { id: string; name: string };
  /** The run beat the player's best on this course. */
  record?: boolean;
}

export interface StartGameOptions {
  level: Level;
  dogId: DogId;
  /** The coat colour, when it is not the calendar dog's own. */
  coat?: CoatColour;
  outfit: Outfit;
  /** Put a won item on the dog; resolves to its new outfit. */
  wearItem?: (itemId: string) => Promise<Outfit>;
  /** Called when the dog reaches the finish; resolves when saving is done. */
  saveResult: (result: RunResult) => Promise<SaveOutcome>;
  /**
   * Count treats from a run that has not finished, so none are lost: called
   * when the dog runs out of hearts, when the player stops, and when the game
   * is hidden or closed. Each call carries only treats not counted before.
   */
  bankTreats?: (treats: number) => void;
  /** Called when the player leaves for the calendar. */
  onExit: () => void;
  /** The dog's own name, when it is not one of the calendar's dogs. */
  dogName?: string;
  /** The finish screen's way back, if not to the calendar. */
  exitLabel?: string;
  /** The words on the game's screens: Finnish unless given. */
  texts?: GameTexts;
  /** Test play from the course editor. */
  practice?: Practice;
}

export interface GameHandle {
  destroy: () => void;
}

/** The finish screen accepts "play again" only after this long, so a tap at the line cannot skip it. */
const CELEBRATION_MIN_MS = 1000;
/** Seconds counted down before a paused run goes on. */
const RESUME_COUNTDOWN = 3;

const portrait = window.matchMedia('(orientation: portrait) and (pointer: coarse)');

export function startGame(host: HTMLElement, options: StartGameOptions): GameHandle {
  const t = options.texts ?? FINNISH;
  const root = el('div', 'game-root');
  const canvasHost = el('div', 'game-canvas');
  const pauseButton = el('button', 'game-back', '❚❚');
  pauseButton.setAttribute('aria-label', t.pause);
  const rotate = el('div', 'game-rotate', t.turnPhone);
  const finish = el('div', 'game-finish');
  finish.hidden = true;
  const pauseScreen = el('div', 'game-finish game-pause');
  pauseScreen.hidden = true;
  const countdown = el('div', 'game-countdown');
  countdown.hidden = true;
  root.append(canvasHost, pauseButton, rotate, finish, pauseScreen, countdown);
  // Christmas Eve and the camp's courses have sounds, with a button to turn them off.
  const camp = Boolean(options.level.ownPoints);
  const sounds = options.level.mood === 'village' || camp ? new ChristmasSounds() : undefined;
  if (sounds) {
    const soundButton = el('button', 'game-back game-sound', '');
    const show = () => {
      soundButton.textContent = camp ? (sounds.enabled ? '🔊' : '🔇') : sounds.enabled ? '🔔' : '🔕';
      soundButton.setAttribute('aria-label', sounds.enabled ? t.soundOff : t.soundOn);
    };
    show();
    soundButton.addEventListener('click', () => {
      sounds.setEnabled(!sounds.enabled);
      show();
    });
    root.append(soundButton);
    // Browsers play sound only after a touch, so the first one starts it.
    root.addEventListener('pointerdown', () => sounds.unlock(), { capture: true });
  }
  host.replaceChildren(root);

  let finishedAt = 0;
  let countdownTimer: ReturnType<typeof setTimeout> | null = null;
  // This run's treats counted so far through bankTreats, and whether the run is over.
  let banked = 0;
  let runOver = false;
  /** Count the run's treats not counted yet, while it is under way. */
  const bankTreats = () => {
    if (!options.bankTreats || runOver) return;
    const fresh = scene.treats() - banked;
    if (fresh <= 0) return;
    banked += fresh;
    options.bankTreats(fresh);
  };
  /** A new run on the same course. */
  const playAgain = () => {
    finish.hidden = true;
    banked = 0;
    runOver = false;
    scene.restart();
    startCountdown();
  };
  const scene = new PlayScene({
    level: options.level,
    dogId: options.dogId,
    coat: options.coat,
    outfit: options.outfit,
    isPaused: () => portrait.matches || !finish.hidden || !pauseScreen.hidden || !countdown.hidden,
    onFinish: (gingerbread, hearts, tricks) => {
      finishedAt = performance.now();
      pauseButton.hidden = true;
      runOver = true;
      showFinish({ ...runResult(options.level, gingerbread, hearts, tricks), banked });
    },
    sounds,
    ...(options.practice ? { practice: options.practice } : {}),
    onGameOver: () => {
      finishedAt = performance.now();
      pauseButton.hidden = true;
      bankTreats();
      runOver = true;
      showGameOver();
    },
  });
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: canvasHost,
    width: WORLD_WIDTH,
    height: viewHeight(window.innerWidth, window.innerHeight),
    backgroundColor: '#73adeb',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 1 },
    scene,
  });
  // The view is always the full course width; on wide screens it shows less
  // sky instead, so the course fills the screen and looks bigger on phones.
  const stopFollowing = followVisibleViewport(root, () => {
    const height = viewHeight(root.clientWidth, root.clientHeight);
    if (game.scale.height !== height) game.scale.setGameSize(WORLD_WIDTH, height);
    game.scale.refresh();
  });
  root.addEventListener('pointerdown', enterFullscreen, { once: true });

  const exit = () => {
    destroy();
    options.onExit();
  };

  /** Stop the run and ask whether to go on or stop. */
  function pause(): void {
    if (!finish.hidden || !pauseScreen.hidden) return;
    if (countdownTimer !== null) clearTimeout(countdownTimer);
    countdownTimer = null;
    countdown.hidden = true;
    pauseButton.hidden = true;
    pauseScreen.replaceChildren(
      el('h2', 'game-finish-title', t.pause),
      el('p', 'game-finish-score', levelTitle(options.level)),
    );
    const buttons = el('div', 'game-finish-buttons');
    const resume = el('button', 'game-button', t.resume);
    const stop = el('button', 'game-button game-button-secondary', t.stop);
    buttons.append(resume, stop);
    pauseScreen.append(buttons);
    pauseScreen.hidden = false;
    resume.addEventListener('click', () => {
      pauseScreen.hidden = true;
      countDown(RESUME_COUNTDOWN);
    });
    stop.addEventListener('click', () => {
      bankTreats();
      exit();
    });
  }

  /** Show 3, 2, 1 over the paused course, then let the run go on. */
  function countDown(n: number): void {
    if (n === 0) {
      countdown.hidden = true;
      countdownTimer = null;
      pauseButton.hidden = false;
      return;
    }
    countdown.textContent = String(n);
    countdown.hidden = false;
    countdownTimer = setTimeout(() => countDown(n - 1), 700);
  }

  pauseButton.addEventListener('click', pause);
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' || event.key === 'p' || event.key === 'P') pause();
  };
  // Leaving the game for another app or tab pauses it, and counts the treats
  // so far in case the game is never come back to.
  const onHidden = () => {
    if (!document.hidden) return;
    pause();
    bankTreats();
  };
  window.addEventListener('pagehide', bankTreats);
  window.addEventListener('keydown', onKey);

  /**
   * Every run starts with 3, 2, 1 and then full speed. With the phone upright
   * it waits until the phone is turned, so the count is seen.
   */
  function startCountdown(): void {
    pauseButton.hidden = true;
    if (!portrait.matches) {
      countDown(RESUME_COUNTDOWN);
      return;
    }
    // Hold the run still behind an empty countdown until the phone is turned.
    countdown.textContent = '';
    countdown.hidden = false;
    const turned = () => {
      if (portrait.matches) return;
      portrait.removeEventListener('change', turned);
      countDown(RESUME_COUNTDOWN);
    };
    portrait.addEventListener('change', turned);
  }
  startCountdown();
  document.addEventListener('visibilitychange', onHidden);

  /** Buttons appear after a moment, so a tap meant as a jump cannot press one. */
  function showButtonsSoon(buttons: HTMLElement): void {
    buttons.hidden = true;
    setTimeout(() => {
      buttons.hidden = false;
    }, Math.max(0, CELEBRATION_MIN_MS - (performance.now() - finishedAt)));
  }

  function showGameOver(): void {
    const again = el('button', 'game-button', t.tryAgain);
    const toCalendar = el('button', 'game-button game-button-secondary', t.stop);
    const buttons = el('div', 'game-finish-buttons');
    buttons.append(again, toCalendar);
    finish.replaceChildren(
      el('h2', 'game-finish-title', t.outOfHearts),
      el('p', 'game-finish-score', t.restartQuestion),
      buttons,
    );
    finish.hidden = false;
    showButtonsSoon(buttons);
    again.addEventListener('click', playAgain);
    toCalendar.addEventListener('click', exit);
  }

  /** The newly won item on its own, with a button to put it on straight away. */
  function showPrize(prize: HTMLElement, item: { id: string; name: string }): void {
    const picture = el('div', 'game-prize-picture');
    picture.append(itemPicture(item.id, options.dogId, 'game-prize-item'));
    const text = el('div', 'game-prize-text');
    const note = el('p', 'game-prize-note', t.inWardrobe);
    text.append(el('p', 'game-prize-title', t.newItem), el('p', 'game-prize-name', item.name), note);
    if (options.wearItem) {
      const wear = el('button', 'game-button game-prize-wear', t.wear);
      wear.addEventListener('click', async () => {
        wear.disabled = true;
        try {
          const outfit = await options.wearItem!(item.id);
          // The dog shows it on, and the next try on this course runs in it.
          picture.replaceChildren(dogPicture(options.dogId, outfit, 'game-prize-dog'));
          scene.setOutfit(outfit);
          wear.textContent = t.worn;
          note.textContent = t.changeInWardrobe;
        } catch {
          wear.disabled = false;
          note.textContent = t.wearFailed;
        }
      });
      text.append(wear);
    }
    prize.replaceChildren(picture, text);
    prize.hidden = false;
  }

  function showFinish(result: RunResult): void {
    const dogName = options.dogName ?? dogLook(options.dogId).name;
    const status = el('p', 'game-finish-status', t.saving);
    const prize = el('div', 'game-finish-prize');
    prize.hidden = true;
    const again = el('button', 'game-button', t.playAgain);
    const toCalendar = el('button', 'game-button game-button-secondary', options.exitLabel ?? t.backToCalendar);
    const buttons = el('div', 'game-finish-buttons');
    buttons.append(again, toCalendar);
    finish.replaceChildren(
      el('h2', 'game-finish-title', result.day === 24 ? t.merryChristmas(dogName) : t.wellDone(dogName)),
      el(
        'p',
        'game-finish-score',
        [
          t.treats(result.gingerbread, options.level.treat),
          t.hearts(result.hearts),
          ...(options.level.rules?.tricks ? [t.trickPoints(result.tricks ?? 0)] : []),
        ].join(' · '),
      ),
      el('p', 'game-finish-points', t.points(result.score)),
      prize,
      status,
      buttons,
    );
    finish.hidden = false;
    showButtonsSoon(buttons);

    const save = async () => {
      status.textContent = t.saving;
      const outcome = await options.saveResult(result).catch((): SaveOutcome => ({ status: 'failed' }));
      if (outcome.newItem) showPrize(prize, outcome.newItem);
      if (outcome.status === 'saved') {
        status.textContent = outcome.record ? t.newRecord : t.saved;
        if (outcome.record) status.classList.add('game-finish-record');
      } else if (outcome.status === 'test-course') {
        status.textContent = t.testCourse(options.level.name);
      } else if (outcome.status === 'practice') {
        status.textContent = t.practice;
      } else if (outcome.status === 'saved-test') {
        status.textContent = t.testSaved;
      } else {
        status.textContent = t.saveFailed;
        const retry = el('button', 'game-link', t.tryAgain);
        retry.addEventListener('click', () => void save());
        status.append(retry);
      }
    };
    void save();

    again.addEventListener('click', playAgain);
    toCalendar.addEventListener('click', exit);
  }

  let destroyed = false;
  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    if (countdownTimer !== null) clearTimeout(countdownTimer);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('pagehide', bankTreats);
    document.removeEventListener('visibilitychange', onHidden);
    stopFollowing();
    exitFullscreen();
    game.destroy(true);
    sounds?.close();
    root.remove();
  }

  return { destroy };
}

/** The result of a finished run: calendar points, or the new game's own points. */
export function runResult(level: Level, gingerbread: number, hearts: number, tricks = 0): RunResult {
  if (!level.ownPoints) return { day: level.day, gingerbread, hearts, score: score(gingerbread, hearts) };
  return { day: level.day, gingerbread, hearts, tricks, score: coursePoints({ treats: gingerbread, tricks, hearts }) };
}


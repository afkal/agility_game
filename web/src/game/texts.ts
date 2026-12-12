// The words around a run: pause, finish and game-over screens. The Advent
// calendar speaks Finnish; the new game, aimed at players everywhere, English.

import type { Treat } from '../../shared/levels/registry.ts';

export interface GameTexts {
  pause: string;
  turnPhone: string;
  soundOff: string;
  soundOn: string;
  resume: string;
  stop: string;
  tryAgain: string;
  outOfHearts: string;
  restartQuestion: string;
  newItem: string;
  inWardrobe: string;
  wear: string;
  worn: string;
  changeInWardrobe: string;
  wearFailed: string;
  saving: string;
  playAgain: string;
  backToCalendar: string;
  wellDone: (dog: string) => string;
  merryChristmas: (dog: string) => string;
  treats: (count: number, treat: Treat | undefined) => string;
  hearts: (count: number) => string;
  points: (count: number) => string;
  trickPoints: (count: number) => string;
  saved: string;
  testCourse: (course: string) => string;
  practice: string;
  testSaved: string;
  saveFailed: string;
  starFinish: string;
  starTreats: (share: number, treat: Treat | undefined) => string;
  starHearts: string;
  starHeartsOrTricks: (trickPoints: number) => string;
  starsLabel: (earned: number) => string;
}

export const FINNISH: GameTexts = {
  pause: 'Tauko',
  turnPhone: 'Käännä puhelin vaakatasoon',
  soundOff: 'Äänet pois',
  soundOn: 'Äänet päälle',
  resume: 'Jatka',
  stop: 'Lopeta',
  tryAgain: 'Yritä uudelleen',
  outOfHearts: 'Voi ei, sydämet loppuivat!',
  restartQuestion: 'Haluatko yrittää rataa uudelleen alusta?',
  newItem: '🎁 Uusi varuste!',
  inWardrobe: 'Löydät sen koiran vaatekaapista.',
  wear: 'Pue päälle',
  worn: 'Puettu ✓',
  changeInWardrobe: 'Vaihda varusteita koiran vaatekaapissa.',
  wearFailed: 'Pukeminen ei onnistunut. Yritä uudelleen.',
  saving: 'Tallennetaan tulosta…',
  playAgain: 'Pelaa uudelleen',
  backToCalendar: 'Takaisin kalenteriin',
  wellDone: (dog) => `Hienoa, ${dog}!`,
  merryChristmas: (dog) => `Hyvää joulua, ${dog}!`,
  treats: (count, treat) => `${count} ${treat === 'biscuit' ? 'keksiä' : 'piparia'}`,
  hearts: (count) => `${count} ${count === 1 ? 'sydän' : 'sydäntä'}`,
  points: (count) => `${count} pistettä`,
  trickPoints: (count) => `${count} temppupistettä`,
  saved: 'Tulos tallennettu!',
  testCourse: (course) => `${course} on testissä: tulosta ei vielä tallenneta.`,
  practice: 'Vapaa harjoittelu: tulosta ei tallenneta.',
  testSaved: 'Testitulos tallennettu testilistalle.',
  saveFailed: 'Tulosta ei saatu tallennettua. ',
  starFinish: 'Maalissa',
  starTreats: (share, treat) => `${share} % ${treat === 'biscuit' ? 'keksit' : 'piparit'}`,
  starHearts: 'Kaikki sydämet tallella',
  starHeartsOrTricks: (trickPoints) => `Kaikki sydämet tai ${trickPoints} temppupistettä`,
  starsLabel: (earned) => `${earned} tähteä kolmesta`,
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export const ENGLISH: GameTexts = {
  pause: 'Paused',
  turnPhone: 'Turn your phone sideways',
  soundOff: 'Sound off',
  soundOn: 'Sound on',
  resume: 'Resume',
  stop: 'Quit',
  tryAgain: 'Try again',
  outOfHearts: 'Oh no, out of hearts!',
  restartQuestion: 'Start the course again from the beginning?',
  newItem: '🎁 New item!',
  inWardrobe: "You'll find it in your dog's wardrobe.",
  wear: 'Put it on',
  worn: 'Wearing it ✓',
  changeInWardrobe: "Change items in your dog's wardrobe.",
  wearFailed: "Couldn't put it on. Try again.",
  saving: 'Saving your result…',
  playAgain: 'Play again',
  backToCalendar: 'Back',
  wellDone: (dog) => `Well done, ${dog}!`,
  merryChristmas: (dog) => `Merry Christmas, ${dog}!`,
  treats: (count, treat) => (treat === 'biscuit' ? plural(count, 'biscuit', 'biscuits') : plural(count, 'gingerbread', 'gingerbreads')),
  hearts: (count) => plural(count, 'heart', 'hearts'),
  points: (count) => plural(count, 'point', 'points'),
  trickPoints: (count) => plural(count, 'trick point', 'trick points'),
  saved: 'Result saved!',
  testCourse: (course) => `${course} is in testing: results are not saved yet.`,
  practice: 'Practice run: results are not saved.',
  testSaved: 'Test result saved to the test list.',
  saveFailed: "Couldn't save your result. ",
  starFinish: 'Finished',
  starTreats: (share, treat) => `${share}% of the ${treat === 'biscuit' ? 'biscuits' : 'gingerbread'}`,
  starHearts: 'Every heart kept',
  starHeartsOrTricks: (trickPoints) => `Every heart or ${trickPoints} trick points`,
  starsLabel: (earned) => `${earned} stars out of 3`,
};

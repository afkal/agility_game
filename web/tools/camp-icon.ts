/**
 * Draws the Agility Camp app icon: the schnauzer jumping a striped agility
 * bar in front of a yellow disc, on the game's navy. Nothing in it belongs to
 * one season or place, since courses will be indoors, at a factory, on a
 * beach and so on.
 *
 * Runs in the browser on the dev server, where the dog picture is served:
 *   const { drawCampIcon } = await import('/tools/camp-icon.ts');
 *   const canvas = await drawCampIcon(512);
 * The PNGs in public/icons/camp-*.png were saved from it at 512, 192 and 180.
 */

const NAVY = '#24456e';
const NAVY_LIGHT = '#3a6aa6';
const YELLOW = '#facc38';
const RED = '#e5484d';

/** Draw the icon at `size` pixels square. Everything sits inside the middle 80 %, so a round mask keeps it. */
export async function drawCampIcon(size: number): Promise<HTMLCanvasElement> {
  const dog = new Image();
  dog.src = '/jumping-right.png';
  await dog.decode();

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.scale(size / 512, size / 512);

  // Navy, a little lighter at the top.
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, NAVY_LIGHT);
  sky.addColorStop(1, NAVY);
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 512);

  // The yellow disc behind the dog, like a badge.
  g.fillStyle = YELLOW;
  g.beginPath();
  g.arc(256, 238, 150, 0, Math.PI * 2);
  g.fill();

  // The agility bar on its two uprights.
  const barY = 352;
  for (const x of [118, 394]) {
    g.fillStyle = '#ffffff';
    roundRect(g, x - 11, barY - 48, 22, 140, 8);
    g.fill();
    g.fillStyle = NAVY_LIGHT;
    for (let y = barY - 30; y < barY + 80; y += 34) g.fillRect(x - 11, y, 22, 14);
  }
  g.save();
  roundRect(g, 110, barY - 13, 292, 26, 13);
  g.clip();
  g.fillStyle = '#ffffff';
  g.fillRect(110, barY - 13, 292, 26);
  g.fillStyle = RED;
  for (let x = 110; x < 402; x += 52) g.fillRect(x, barY - 13, 26, 26);
  g.restore();

  // The dog, flying over the bar, nose a little up.
  g.save();
  g.translate(268, 226);
  g.rotate(-0.12);
  g.drawImage(dog, -205, -205, 410, 410);
  g.restore();

  return canvas;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

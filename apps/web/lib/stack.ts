// Sprite stacking: an object is a pile of thin top-down slices. Drawing them bottom to top, each a
// little higher on screen and all turned by the same angle, reads as a solid shape that can rotate.

/** Screen pixels between slices at scale 1. */
const LIFT = 1.5;
/** How much the camera's downward tilt flattens each slice. */
export const SQUASH = 0.5;

export class Stack {
  constructor(
    private image: HTMLCanvasElement,
    private size: number,
    private layers: number
  ) {}

  height(scale: number): number {
    return this.layers * LIFT * scale;
  }

  /** (x, y) is the centre of the bottom slice. `lean` shifts each slice sideways, for a wobble. */
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, angle: number, lean = 0) {
    const step = LIFT * scale;
    const half = this.size / 2;
    for (let i = 0; i < this.layers; i++) {
      // Slices more than a pixel apart are repeated in between, so no gaps show at large scale.
      for (let fill = 0; fill < step; fill += 1) {
        ctx.save();
        ctx.translate(x + lean * i, y - i * step - fill);
        ctx.scale(scale, scale * SQUASH);
        ctx.rotate(angle);
        ctx.drawImage(this.image, i * this.size, 0, this.size, this.size, -half, -half, this.size, this.size);
        ctx.restore();
      }
    }
  }
}

/** `paint` draws slice `i` (0 is the bottom) around the origin, with +x as the object's forward. */
export function makeStack(size: number, layers: number, paint: (c: CanvasRenderingContext2D, i: number) => void): Stack {
  const canvas = document.createElement("canvas");
  canvas.width = size * layers;
  canvas.height = size;
  const c = canvas.getContext("2d")!;
  for (let i = 0; i < layers; i++) {
    c.save();
    c.translate(i * size + size / 2, size / 2);
    paint(c, i);
    c.restore();
  }
  return new Stack(canvas, size, layers);
}

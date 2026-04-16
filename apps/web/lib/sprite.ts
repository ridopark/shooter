export class SpriteAtlas {
  constructor(
    public image: CanvasImageSource,
    public frameW: number,
    public frameH: number,
    public frameCount: number,
    public fps: number = 10,
    public anchorY: number = 0.75
  ) {}

  draw(ctx: CanvasRenderingContext2D, frame: number, x: number, y: number, scale = 1) {
    const i = ((Math.floor(frame) % this.frameCount) + this.frameCount) % this.frameCount;
    const w = this.frameW * scale;
    const h = this.frameH * scale;
    ctx.drawImage(
      this.image,
      i * this.frameW, 0, this.frameW, this.frameH,
      Math.round(x - w / 2), Math.round(y - h * this.anchorY), w, h
    );
  }
}

export async function loadExternalAtlas(
  url: string,
  frameW: number,
  frameH: number,
  frameCount: number,
  fps = 10,
  anchorY = 0.75
): Promise<SpriteAtlas> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  return new SpriteAtlas(img, frameW, frameH, frameCount, fps, anchorY);
}

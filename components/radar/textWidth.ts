let canvas: HTMLCanvasElement | null = null;

export function textWidth(text: string, font: string, letterSpacing = "0px"): number {
  canvas ??= document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return text.length * 7;
  context.font = font;
  context.letterSpacing = letterSpacing === "normal" ? "0px" : letterSpacing;
  return Math.ceil(context.measureText(text).width);
}

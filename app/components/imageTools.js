// Draws a (part of an) image onto a new canvas at the given width.
export function toCanvas(source, width, { x = 0, y = 0, w = source.width, h = source.height, filter = 'none' } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round((width * h) / w);
  const ctx = canvas.getContext('2d');
  ctx.filter = filter;
  ctx.drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// Returns a copy of the canvas turned clockwise by 90, 180 or 270 degrees.
export function rotateCanvas(source, degrees) {
  const sideways = degrees % 180 !== 0;
  const canvas = document.createElement('canvas');
  canvas.width = sideways ? source.height : source.width;
  canvas.height = sideways ? source.width : source.height;
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

export const ROTATIONS = [
  { degrees: 270, label: 'Rotate left', icon: 'undo' },
  { degrees: 90, label: 'Rotate right', icon: 'repeat' },
  { degrees: 180, label: 'Upside down', icon: 'refresh' },
];

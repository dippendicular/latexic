// Makes the sizes the app uses from the artwork in build/artwork/latexic_*.png: npx electron scripts/make-icons.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
// Each output: source, part of the source to use [x, y, width, height], size, and optional corner radius and margin (as fractions).
const TILE = [105, 105, 1044, 1044];
const OUTPUTS = [
  { from: 'logo_light', part: [90, 137, 2014, 467], width: 604, height: 140, to: ['public/brand/logo-light.png'] },
  { from: 'logo_dark', part: [90, 137, 2014, 467], width: 604, height: 140, to: ['public/brand/logo-dark.png'] },
  { from: 'icon_light', part: TILE, width: 128, height: 128, to: ['public/brand/icon-light.png'] },
  { from: 'icon_dark', part: TILE, width: 128, height: 128, radius: 0.2, to: ['public/brand/icon-dark.png'] },
  // The dark tile is readable on any taskbar or desktop.
  { from: 'icon_dark', part: TILE, width: 192, height: 192, radius: 0.2, to: ['public/brand/icon-192.png'] },
  { from: 'icon_dark', part: TILE, width: 512, height: 512, radius: 0.2, to: ['public/brand/icon-512.png', 'build/icon.png'] },
  // Phones may cut this one to a circle, so the letters stay well inside.
  { from: 'icon_dark', part: [0, 0, 1254, 1254], width: 512, height: 512, margin: 0.1, to: ['public/brand/icon-maskable.png'] },
];

app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false });
  await window.loadURL('data:text/html,<canvas></canvas>');
  for (const o of OUTPUTS) {
    const source = `data:image/png;base64,${fs.readFileSync(path.join(root, `build/artwork/latexic_${o.from}.png`)).toString('base64')}`;
    const url = await window.webContents.executeJavaScript(`(async () => {
      const o = ${JSON.stringify(o)};
      const image = new Image();
      image.src = ${JSON.stringify(source)};
      await image.decode();
      const small = await createImageBitmap(image, ...o.part, { resizeWidth: Math.round(o.width * (1 - 2 * (o.margin ?? 0))), resizeHeight: Math.round(o.height * (1 - 2 * (o.margin ?? 0))), resizeQuality: 'high' });
      const canvas = Object.assign(document.createElement('canvas'), { width: o.width, height: o.height });
      const c = canvas.getContext('2d');
      if (o.radius) { c.beginPath(); c.roundRect(0, 0, o.width, o.height, o.width * o.radius); c.clip(); }
      if (o.margin) { c.fillStyle = '#0a0e15'; c.fillRect(0, 0, o.width, o.height); }
      c.drawImage(small, Math.round(o.width * (o.margin ?? 0)), Math.round(o.height * (o.margin ?? 0)));
      return canvas.toDataURL('image/png');
    })()`);
    for (const to of o.to) {
      fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
      fs.writeFileSync(path.join(root, to), Buffer.from(url.split(',')[1], 'base64'));
    }
  }
  app.quit();
}).catch((e) => { console.error(e); app.exit(1); });

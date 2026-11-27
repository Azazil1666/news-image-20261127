import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';

// --- CONFIG & DIMENSIONS ---
const WIDTH = 1024;
const HEIGHT = 1024;
const outputDir = process.env.OUTPUT_DIR || './output';
fs.mkdirSync(outputDir, { recursive: true });
const outputPath = path.join(outputDir, 'entry.png');

// --- RGBA CANVAS BUFFER ---
const buffer = new Uint8Array(WIDTH * HEIGHT * 4);
buffer.fill(255); // White background

function setPixel(x: number, y: number, r: number, g: number, b: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || ix >= WIDTH || iy < 0 || iy >= HEIGHT) return;
  const idx = (iy * WIDTH + ix) * 4;
  buffer[idx] = r;
  buffer[idx + 1] = g;
  buffer[idx + 2] = b;
  buffer[idx + 3] = 255;
}

function fillRect(x: number, y: number, w: number, h: number, r: number, g: number, b: number) {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(WIDTH, Math.floor(x + w));
  const y1 = Math.min(HEIGHT, Math.floor(y + h));
  for (let py = y0; py < y1; py++) {
    const rowOffset = py * WIDTH * 4;
    for (let px = x0; px < x1; px++) {
      const idx = rowOffset + px * 4;
      buffer[idx] = r;
      buffer[idx + 1] = g;
      buffer[idx + 2] = b;
      buffer[idx + 3] = 255;
    }
  }
}

function strokeRect(x: number, y: number, w: number, h: number, r: number, g: number, b: number, lw = 1) {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const fw = Math.floor(w);
  const fh = Math.floor(h);
  fillRect(fx, fy, fw, lw, r, g, b); // top
  fillRect(fx, fy + fh - lw, fw, lw, r, g, b); // bottom
  fillRect(fx, fy, lw, fh, r, g, b); // left
  fillRect(fx + fw - lw, fy, lw, fh, r, g, b); // right
}

function drawLine(x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number, lw = 1) {
  let ix0 = Math.floor(x0);
  let iy0 = Math.floor(y0);
  const ix1 = Math.floor(x1);
  const iy1 = Math.floor(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    if (lw === 1) {
      setPixel(ix0, iy0, r, g, b);
    } else {
      fillRect(ix0 - Math.floor(lw / 2), iy0 - Math.floor(lw / 2), lw, lw, r, g, b);
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function fillCircle(cx: number, cy: number, radius: number, r: number, g: number, b: number) {
  const icx = Math.floor(cx);
  const icy = Math.floor(cy);
  const ir = Math.floor(radius);
  for (let y = -ir; y <= ir; y++) {
    for (let x = -ir; x <= ir; x++) {
      if (x * x + y * y <= ir * ir) {
        setPixel(icx + x, icy + y, r, g, b);
      }
    }
  }
}

// --- BITMAP FONT (5x7 standard ASCII subset) ---
const FONT_WIDTH = 5;
const FONT_HEIGHT = 7;

const FONT_DATA: Record<string, number[]> = {
  ' ': [0,0,0,0,0,0,0],
  '.': [0,0,0,0,0,96,96],
  ',': [0,0,0,0,0,96,32],
  '-': [0,0,0,126,0,0,0],
  ':': [0,96,96,0,96,96,0],
  '/': [2,4,8,16,32,64,128],
  '+': [0,8,8,62,8,8,0],
  '%': [34,68,8,16,32,17,34],
  '&': [28,34,28,42,89,70,29],
  '\'': [96,96,64,0,0,0,0],
  '"': [84,84,0,0,0,0,0],
  '?': [60,66,4,8,16,0,16],
  '!': [32,32,32,32,32,0,32],
  '(': [16,32,64,64,64,32,16],
  ')': [64,32,16,16,16,32,64],
  '$': [8,62,40,62,2,62,8],
  '#': [20,20,127,20,127,20,20],
  '°': [56,36,56,0,0,0,0],
  '0': [60,66,74,82,98,66,60],
  '1': [24,40,24,24,24,24,126],
  '2': [60,66,2,28,64,64,126],
  '3': [60,66,2,28,2,66,60],
  '4': [36,36,36,126,4,4,4],
  '5': [126,64,120,2,2,66,60],
  '6': [28,32,64,124,66,66,60],
  '7': [126,2,4,8,16,32,32],
  '8': [60,66,66,60,66,66,60],
  '9': [60,66,66,62,2,32,60],
  'A': [24,36,66,66,126,66,66],
  'B': [124,66,66,124,66,66,124],
  'C': [60,66,64,64,64,66,60],
  'D': [120,68,66,66,66,68,120],
  'E': [126,64,64,120,64,64,126],
  'F': [126,64,64,120,64,64,64],
  'G': [60,66,64,78,66,66,62],
  'H': [66,66,66,126,66,66,66],
  'I': [60,24,24,24,24,24,60],
  'J': [30,6,6,6,6,66,60],
  'K': [66,68,72,112,72,68,66],
  'L': [64,64,64,64,64,64,126],
  'M': [65,99,85,73,65,65,65],
  'N': [66,98,82,74,70,66,66],
  'O': [60,66,66,66,66,66,60],
  'P': [124,66,66,124,64,64,64],
  'Q': [60,66,66,66,74,68,58],
  'R': [124,66,66,124,72,68,66],
  'S': [60,66,64,28,2,66,60],
  'T': [126,24,24,24,24,24,24],
  'U': [66,66,66,66,66,66,60],
  'V': [66,66,66,66,36,36,24],
  'W': [65,65,65,73,85,99,65],
  'X': [66,36,24,24,24,36,66],
  'Y': [66,36,24,24,24,24,24],
  'Z': [126,2,4,8,16,32,126]
};

function normalizeText(str: string): string {
  return str
    .toUpperCase()
    .replace(/[·]/g, '.')
    .replace(/[—–−~]/g, '-')
    .replace(/[…]/g, '...')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, '\'');
}

function drawChar(char: string, x: number, y: number, scale: number, r: number, g: number, b: number) {
  const glyph = FONT_DATA[char] || FONT_DATA['?'];
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const is = Math.max(1, Math.floor(scale));

  for (let row = 0; row < FONT_HEIGHT; row++) {
    const bits = glyph[row] || 0;
    for (let col = 0; col < FONT_WIDTH; col++) {
      if ((bits & (1 << (4 - col))) !== 0) {
        fillRect(ix + col * is, iy + row * is, is, is, r, g, b);
      }
    }
  }
}

function drawText(text: string, x: number, y: number, scale = 1, r = 0, g = 0, b = 0) {
  const clean = normalizeText(text);
  const glyphWidth = FONT_WIDTH;
  const spacing = 1;
  const advance = glyphWidth * scale + spacing * scale;
  let cx = x;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    drawChar(ch, cx, y, scale, r, g, b);
    cx += advance;
  }
}

function wrapWords(text: string, maxWidth: number, scale = 1): string[] {
  const clean = normalizeText(text);
  const words = clean.split(/\s+/);
  const glyphWidth = FONT_WIDTH;
  const spacing = 1;
  const advance = glyphWidth * scale + spacing * scale;
  const maxCharsPerLine = Math.floor(maxWidth / advance);
  if (maxCharsPerLine <= 0) return [clean];

  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    if (!currentLine) {
      if (word.length > maxCharsPerLine) {
        lines.push(word.slice(0, maxCharsPerLine));
        currentLine = word.slice(maxCharsPerLine);
      } else {
        currentLine = word;
      }
    } else {
      if ((currentLine + ' ' + word).length <= maxCharsPerLine) {
        currentLine += ' ' + word;
      } else {
        lines.push(currentLine);
        currentLine = word;
      }
    }
  }
  if (currentLine) {
    lines.push(currentLine);
  }
  return lines;
}

// --- PROCEDURAL SCENE GENERATOR (clipped to card box) ---
function drawScene(id: number, x: number, y: number, w: number, h: number) {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const cw = Math.floor(w);
  const ch = Math.floor(h);

  fillRect(cx, cy, cw, ch, 240, 240, 245);
  strokeRect(cx, cy, cw, ch, 200, 200, 200, 1);

  switch (id) {
    case 1: { // Hypersonic fire over Kyiv
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 20, 25, 40);
      fillRect(cx + 10, cy + ch - 35, 30, 30, 40, 45, 60);
      fillRect(cx + 45, cy + ch - 50, 40, 45, 35, 40, 55);
      fillRect(cx + 90, cy + ch - 40, 35, 35, 40, 45, 60);
      fillRect(cx + 55, cy + ch - 70, 12, 25, 100, 100, 110);
      fillRect(cx + 60, cy + ch - 85, 20, 18, 120, 120, 130);
      drawLine(cx + 10, cy + 10, cx + 60, cy + ch - 50, 255, 100, 0, 2);
      drawLine(cx + 30, cy + 5, cx + 80, cy + ch - 40, 255, 200, 50, 2);
      fillCircle(cx + 75, cy + 30, 8, 255, 255, 200);
      break;
    }
    case 2: { // Gulf in flames / Houthi strike
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 70, 35, 25);
      fillRect(cx + 2, cy + ch - 25, cw - 4, 23, 20, 40, 60);
      fillRect(cx + 30, cy + ch - 30, 60, 12, 30, 30, 30);
      fillRect(cx + 100, cy + ch - 50, 15, 35, 50, 50, 50);
      fillCircle(cx + 107, cy + ch - 55, 10, 255, 100, 0);
      drawLine(cx + 20, cy + 20, cx + 40, cy + 20, 200, 200, 200, 2);
      drawLine(cx + 25, cy + 18, cx + 35, cy + 22, 200, 200, 200, 1);
      drawLine(cx + 10, cy + ch - 10, cx + 50, cy + 20, 255, 255, 0, 1);
      break;
    }
    case 3: { // Nor'easter drowns Thanksgiving
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 80, 90, 105);
      for (let i = 5; i < cw - 5; i += 8) {
        drawLine(cx + i, cy + 10, cx + i - 5, cy + ch - 10, 180, 190, 210, 1);
      }
      fillRect(cx + 20, cy + 20, 30, ch - 20, 50, 55, 65);
      fillRect(cx + 55, cy + 35, 25, ch - 35, 45, 50, 60);
      fillCircle(cx + 80, cy + ch - 15, 12, 220, 60, 60);
      break;
    }
    case 4: { // Markets bounce
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 240, 248, 240);
      drawLine(cx + 10, cy + ch - 15, cx + 30, cy + ch - 30, 0, 180, 0, 2);
      drawLine(cx + 30, cy + ch - 30, cx + 55, cy + ch - 20, 0, 180, 0, 2);
      drawLine(cx + 55, cy + ch - 20, cx + 80, cy + ch - 50, 0, 180, 0, 2);
      drawLine(cx + 80, cy + ch - 50, cx + 110, cy + ch - 70, 0, 180, 0, 2);
      fillRect(cx + cw - 30, cy + ch - 40, 8, 30, 100, 100, 100);
      fillRect(cx + cw - 20, cy + ch - 20, 16, 12, 210, 180, 50);
      break;
    }
    case 5: { // Bears stun Lions 39-35 (FILLED SCENE)
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 25, 80, 35); // Turf
      // Stadium lights glow
      fillCircle(cx + 15, cy + 15, 6, 255, 255, 220);
      fillCircle(cx + cw - 15, cy + 15, 6, 255, 255, 220);
      // Yard lines & goalposts
      drawLine(cx + 10, cy + ch / 2, cx + cw - 10, cy + ch / 2, 255, 255, 255, 1);
      drawLine(cx + cw / 2, cy + 10, cx + cw / 2, cy + ch - 10, 200, 200, 200, 1);
      // Goalpost structure in back
      fillRect(cx + cw / 2 - 2, cy + 20, 4, ch - 30, 220, 220, 50);
      drawLine(cx + cw / 2 - 12, cy + 25, cx + cw / 2 + 12, cy + 25, 220, 220, 50, 2);
      // Figures / players on field
      fillCircle(cx + 35, cy + ch - 30, 6, 200, 50, 50); // player 1
      fillCircle(cx + 55, cy + ch - 25, 6, 50, 50, 200); // player 2
      fillCircle(cx + cw - 35, cy + ch - 35, 7, 240, 240, 240); // QB
      // Football in flight
      fillCircle(cx + cw / 2, cy + 35, 3, 150, 75, 0);
      break;
    }
    case 6: { // Bournemouth European history
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 30, 40, 70);
      fillRect(cx + 25, cy + 25, cw - 50, 30, 10, 10, 10);
      strokeRect(cx + 25, cy + 25, cw - 50, 30, 255, 255, 255, 1);
      fillCircle(cx + 45, cy + 70, 8, 200, 50, 50);
      fillCircle(cx + 75, cy + 70, 8, 50, 50, 200);
      break;
    }
    case 7: { // Congo Ebola toll
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 50, 70, 50);
      fillRect(cx + 30, cy + ch - 45, 60, 35, 220, 220, 220);
      fillRect(cx + 55, cy + ch - 35, 10, 16, 200, 40, 40);
      fillRect(cx + 52, cy + ch - 32, 16, 10, 200, 40, 40);
      break;
    }
    case 8: { // UK net migration 77,000 (FILLED SCENE)
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 190, 210, 230); // Sky
      // Sea at bottom
      fillRect(cx + 2, cy + ch - 20, cw - 4, 18, 40, 80, 130);
      // White cliffs silhouette
      fillRect(cx + 10, cy + ch - 45, 55, 28, 245, 245, 245);
      // Airport terminal silhouette
      fillRect(cx + cw - 45, cy + ch - 50, 35, 32, 80, 85, 95);
      // Passport queue figures
      fillCircle(cx + cw - 30, cy + ch - 22, 5, 50, 50, 50);
      fillCircle(cx + cw - 18, cy + ch - 22, 5, 50, 50, 50);
      // Downward trend chart line
      drawLine(cx + 15, cy + 15, cx + cw - 15, cy + ch - 35, 220, 50, 50, 3);
      break;
    }
    case 9: { // Netanyahu bribery charge
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 245, 240, 230);
      fillRect(cx + 25, cy + 20, 12, ch - 30, 150, 140, 130);
      fillRect(cx + cw - 37, cy + 20, 12, ch - 30, 150, 140, 130);
      fillRect(cx + 45, cy + ch - 25, 30, 8, 120, 90, 60);
      break;
    }
    case 10: { // Solomon Islands & Australia treaty (FILLED SCENE)
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 210, 225, 240);
      // Parliament building pillars / roof
      fillRect(cx + 20, cy + 30, cw - 40, 12, 180, 180, 180);
      fillRect(cx + 30, cy + 42, 10, 25, 150, 150, 150);
      fillRect(cx + cw - 40, cy + 42, 10, 25, 150, 150, 150);
      // Two leaders shaking hands figures
      fillCircle(cx + 42, cy + ch - 28, 7, 50, 80, 150);
      fillCircle(cx + cw - 42, cy + ch - 28, 7, 150, 80, 50);
      drawLine(cx + 48, cy + ch - 25, cx + cw - 48, cy + ch - 25, 80, 80, 80, 2);
      // Flag symbols (dots)
      fillCircle(cx + 15, cy + 18, 4, 0, 0, 120);
      fillCircle(cx + cw - 15, cy + 18, 4, 0, 120, 0);
      break;
    }
    case 11: { // Gold-mine flood in Bogor (FILLED SCENE)
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 30, 45, 35); // Jungle dark
      // Rain streaks
      for (let i = 8; i < cw - 8; i += 10) {
        drawLine(cx + i, cy + 5, cx + i - 6, cy + ch - 5, 100, 150, 200, 1);
      }
      // Cave shaft opening (dark rectangle)
      fillRect(cx + 30, cy + ch - 45, 55, 38, 15, 18, 15);
      // Wooden support beams
      fillRect(cx + 30, cy + ch - 45, 6, 38, 90, 60, 30);
      fillRect(cx + 79, cy + ch - 45, 6, 38, 90, 60, 30);
      // Rescue workers with headlamp beams
      fillCircle(cx + 45, cy + ch - 20, 5, 200, 200, 200);
      fillCircle(cx + 62, cy + ch - 20, 5, 200, 200, 200);
      fillCircle(cx + 45, cy + ch - 22, 3, 255, 255, 150); // lamp
      fillCircle(cx + 62, cy + ch - 22, 3, 255, 255, 150); // lamp
      // Descending rope line
      drawLine(cx + 55, cy + ch - 45, cx + 55, cy + ch - 5, 220, 220, 220, 1);
      break;
    }
    case 12: { // Bangladesh garment protests
      fillRect(cx + 2, cy + 2, cw - 4, ch - 4, 240, 235, 225);
      fillRect(cx + 20, cy + ch - 50, 20, 40, 180, 70, 70);
      fillRect(cx + 50, cy + ch - 60, 25, 50, 70, 110, 180);
      fillRect(cx + 80, cy + ch - 45, 20, 35, 90, 140, 90);
      break;
    }
  }

  strokeRect(cx, cy, cw, ch, 150, 150, 150, 1);
}

// --- MAIN GENERATOR FUNCTION ---
function generateNewspaper() {
  console.log('Generating 1024x1024 newspaper front page...');

  // 1. Page Background & Masthead Header (y: 0 - 74)
  fillRect(0, 0, WIDTH, HEIGHT, 252, 250, 242);

  // Top banner line
  fillRect(0, 0, WIDTH, 8, 20, 20, 20);

  // Masthead Title & Date (Fixed clipping: shifted title right so 'T' fits)
  drawText('THE WORLD IN ONE PAGE', 60, 14, 3, 20, 20, 20);
  drawText('FRIDAY 27 NOVEMBER 2026', WIDTH - 280, 14, 2, 80, 80, 80);

  // Thin separator
  drawLine(20, 35, WIDTH - 20, 35, 50, 50, 50, 2);

  // Sub-headline / Dateline
  drawText('ALL STORIES DATED THURSDAY 26 NOVEMBER 2026 (UTC) - MORNING EDITION', 20, 42, 1, 120, 30, 30);
  drawText('35 STORIES · 7 REGIONS · ALL FROM THIS ONE DAY', 20, 56, 1, 60, 60, 60);

  drawLine(20, 72, WIDTH - 20, 72, 180, 180, 1);

  // 2. Timeline Strip (y: 75 - 112)
  fillRect(20, 75, WIDTH - 40, 35, 245, 243, 235);
  strokeRect(20, 75, WIDTH - 40, 35, 200, 200, 200, 1);
  drawText('UTC TIMELINE 26 NOV:', 28, 83, 1, 30, 30, 30);
  
  const timelineEvents = [
    '00:18 ZIRCON KYIV',
    '02:00 JIZAN STRIKE',
    '06:00 NOR\'EASTER',
    '09:00 POWER OUT',
    '12:00 MARKETS BOUNCE',
    '15:00 EBOLA 12K',
    '18:00 BEARS-LIONS',
    '21:00 NETANYAHU'
  ];
  let tx = 180;
  for (const ev of timelineEvents) {
    drawText(ev, tx, 83, 1, 60, 60, 60);
    tx += 102;
  }

  // 3. Top Row: Top 3 Lead Cards (y: 115 - 315)
  const topCards = [
    {
      id: 1,
      title: 'RUSSIA RAINS HYPERSONIC MISSILES ON KYIV',
      body: 'Zircon and S-400 hit CHP-4 and mall (7 wounded). Ukraine hits back. Two grain ships hit near Odesa.',
      source: 'REUTERS / AP · EUROPE · CONFIRMED'
    },
    {
      id: 2,
      title: 'HOUTHIS HIT SAUDI PORTS AS IRAN DRONE KILLS TWO IN KUWAIT',
      body: 'Houthi strike at Jizan port; coalition intercepts drones and missiles; drone in Kuwait kills two.',
      source: 'REUTERS / AP · MIDDLE EAST · CONFIRMED'
    },
    {
      id: 3,
      title: 'NOR\'EASTER DROWNS THANKSGIVING',
      body: 'Storm cuts power for 250k+ from NJ to NC; gusts to 65 mph in NYC; Macy\'s parade postponed.',
      source: 'REUTERS / WSJ / NWS · N. AMERICA · CONFIRMED'
    }
  ];

  const colW = 320;
  const colGap = 12;
  let curX = 20;
  const topY = 115;
  const topH = 200;

  topCards.forEach((card, idx) => {
    const cx = curX;
    fillRect(cx, topY, colW, topH, 255, 255, 255);
    strokeRect(cx, topY, colW, topH, 50, 50, 50, 2);

    // Scene on top of card
    drawScene(card.id, cx + 8, topY + 8, colW - 16, 110);

    // Headline (scale 1)
    let ty = topY + 122;
    const hLines = wrapWords(card.title, colW - 16, 1);
    for (const hl of hLines.slice(0, 2)) {
      drawText(hl, cx + 8, ty, 1, 10, 10, 10);
      ty += 9;
    }

    // Body text (scale 2, 3 lines to fill gap)
    ty += 2;
    const bLines = wrapWords(card.body, colW - 16, 2);
    for (const bl of bLines.slice(0, 3)) {
      drawText(bl, cx + 8, ty, 2, 70, 70, 70);
      ty += 15;
    }

    // Source moved up directly under body text
    drawText(card.source, cx + 8, ty + 2, 1, 120, 30, 30);

    curX += colW + colGap;
  });

  // 4. Middle Section: Stories 4 to 12 (9 cards in 3x3 grid) (y: 320 - 644)
  const midStories = [
    { id: 4, title: 'MARKETS BOUNCE AS WALL STREET CLOSES', body: 'Dow +0.33% at 50k; Asia/Europe rally; Brent $96.57.', src: 'REUTERS · GLOBAL · CONFIRMED' },
    { id: 5, title: 'BEARS STUN LIONS 39-35 IN THRILLER', body: 'Caleb Williams hits Rome Odunze with 3s left in Detroit.', src: 'AFP/NFL · N. AMERICA · CONFIRMED' },
    { id: 6, title: 'BOURNEMOUTH MAKE EUROPEAN HISTORY', body: 'Ten-man squad beats Celta Vigo 2-1 for 5th straight win.', src: 'UEFA/AP · EUROPE · CONFIRMED' },
    { id: 7, title: 'CONGO EBOLA TOLL CLIMBS PAST 12,000', body: 'Outbreak reaches 12,021 cases with 5,904 deaths recorded.', src: 'REUTERS · AFRICA · REPORTED' },
    { id: 8, title: 'UK NET MIGRATION FALLS TO 77,000', body: 'Lowest annual level recorded since 1997 outside pandemic.', src: 'ONS · EUROPE · OFFICIAL' },
    { id: 9, title: 'JUDGES URGE DROPPING NETANYAHU CHARGE', body: 'Trial judges recommend prosecutors drop Case 4000 bribery.', src: 'REUTERS · M. EAST · CONFIRMED' },
    { id: 10, title: 'SOLOMON ISLANDS NAME AUS TOP PARTNER', body: 'Treaty signed in Canberra rules out foreign military bases.', src: 'AP · PACIFIC · OFFICIAL' },
    { id: 11, title: 'GOLD-MINE FLOOD KILLS 13 IN BOGOR', body: 'Heavy rains flood illegal Java mine; 13 missing underground.', src: 'AP · ASIA · REPORTED' },
    { id: 12, title: 'BANGLADESH WAGE RISE SPARKS PROTESTS', body: 'Minimum-wage hike misses demands, triggering Dhaka marches.', src: 'REUTERS · ASIA · CONFIRMED' }
  ];

  const gridX = 20;
  let gridY = 320;
  const gW = 320;
  const gH = 104;
  const gGapX = 12;
  const gGapY = 3;

  midStories.forEach((st, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cx = gridX + col * (gW + gGapX);
    const cy = gridY + row * (gH + gGapY);

    fillRect(cx, cy, gW, gH, 255, 255, 255);
    strokeRect(cx, cy, gW, gH, 180, 180, 180, 1);

    // Mini scene on left
    drawScene(st.id, cx + 4, cy + 4, 90, gH - 8);

    // Text on right
    let tx = cx + 98;
    let ty = cy + 5;
    const hL = wrapWords(st.title, gW - 102, 1);
    for (const hl of hL.slice(0, 2)) {
      drawText(hl, tx, ty, 1, 20, 20, 20);
      ty += 8;
    }

    // Body text (scale 2 for legibility)
    ty += 2;
    const bL = wrapWords(st.body, gW - 102, 2);
    for (const bl of bL.slice(0, 2)) {
      drawText(bl, tx, ty, 2, 80, 80, 80);
      ty += 13;
    }

    drawText(st.src, tx, cy + gH - 11, 1, 120, 30, 30);
  });

  // 4b. World Map Strip with dotted continents, 12 numbered pins + legend (y: 648 - 720)
  fillRect(20, 648, WIDTH - 40, 72, 240, 245, 250);
  strokeRect(20, 648, WIDTH - 40, 72, 180, 180, 180, 1);
  drawText('WORLD MAP — 12 PICTURED STORIES (PINS 1–12):', 28, 654, 1, 20, 20, 20);

  // Map container box: x: 35 to 640, y: 668 to 715
  fillRect(35, 668, 605, 46, 220, 228, 238);
  strokeRect(35, 668, 605, 46, 190, 200, 210, 1);
  drawText('GLOBAL WIRE MAP', 45, 673, 1, 100, 110, 120);

  // Draw dotted continents inside map box
  const continentDots = [
    [75,681], [80,679], [85,678], [90,681], [95,678], [100,680], [105,683], [110,681], [115,685], [120,683], [80,688], [85,687], [90,691], [95,689], [100,688], [105,691], [110,689], [90,695], [95,697], [100,695],
    [125,698], [130,695], [135,698], [130,703], [135,701], [140,705], [135,708], [132,711],
    [235,678], [240,675], [245,678], [250,676], [255,679], [260,677], [240,683], [245,681], [250,684], [255,682], [265,678],
    [270,688], [275,686], [280,689], [285,687], [290,690], [275,695], [280,693], [285,696], [290,694], [295,698], [285,703], [290,701], [288,707],
    [330,678], [340,676], [350,678], [360,675], [370,678], [380,676], [390,679], [400,677], [410,680], [420,678], [430,676], [440,679], [450,677], [460,680],
    [335,685], [345,683], [355,686], [365,684], [375,687], [385,685], [395,688], [405,686], [415,689], [425,687], [435,690], [445,688], [455,691], [465,689], [475,686],
    [360,693], [370,695], [380,693], [390,696], [400,694], [410,697], [420,695], [430,698], [440,696], [450,693],
    [515,703], [520,701], [525,704], [530,702], [535,705], [520,708], [525,710], [530,708], [535,711]
  ];
  continentDots.forEach(pt => {
    setPixel(pt[0], pt[1], 160, 175, 195);
    setPixel(pt[0] + 1, pt[1], 160, 175, 195);
  });

  // 12 pin locations (x, y) inside map box (adjusted to match new map y: 668..715)
  const pins = [
    { n: 1, x: 280, y: 681, label: '1.KYIV' },
    { n: 2, x: 340, y: 698, label: '2.GULF' },
    { n: 3, x: 95, y: 683, label: '3.US' },
    { n: 4, x: 110, y: 683, label: '4.NYSE' },
    { n: 5, x: 80, y: 678, label: '5.DET' },
    { n: 6, x: 245, y: 675, label: '6.BOU' },
    { n: 7, x: 300, y: 705, label: '7.DRC' },
    { n: 8, x: 235, y: 673, label: '8.UK' },
    { n: 9, x: 325, y: 693, label: '9.ISR' },
    { n: 10, x: 540, y: 705, label: '10.SOL' },
    { n: 11, x: 470, y: 703, label: '11.IDN' },
    { n: 12, x: 430, y: 691, label: '12.BGD' }
  ];

  pins.forEach(p => {
    fillCircle(p.x, p.y, 5, 200, 30, 30);
    fillCircle(p.x, p.y, 2, 255, 255, 255);
    drawText(String(p.n), p.x + 7, p.y - 3, 1, 20, 20, 20);
  });

  // Legend on right of map strip
  let lx = 650;
  let ly = 670;
  pins.forEach(p => {
    drawText(p.label, lx, ly, 1, 40, 40, 40);
    lx += 62;
    if (lx > WIDTH - 50) {
      lx = 650;
      ly += 11;
    }
  });

  // 5. Also On Section: Stories 13 to 35 (y: 724 - 846)
  fillRect(20, 724, WIDTH - 40, 122, 248, 246, 240);
  strokeRect(20, 724, WIDTH - 40, 122, 180, 180, 180, 1);
  drawText('ALSO ON 26 NOVEMBER (STORIES 13–35):', 28, 730, 1, 20, 20, 20);

  const alsoStories = [
    '13. IRGC tanker mine claim near Khasab; UK reports blast near Dubai tanker. [CLAIM] (Reuters)',
    '14. Israeli strikes in Deir al-Balah kill 9 including deputy education minister. (AP)',
    '15. Iraq closes two border crossings in Kurdistan region with Syria and Iran. (Reuters)',
    '16. US urges citizens to leave Iran amid new departure warnings. (Reuters)',
    '17. Venezuela works on bridge loans with US Treasury and Qatar to clear arrears. (Reuters)',
    '18. Siemens Energy & $2B Eni/Repsol pledge into PDVSA ventures to revive power. (Reuters)',
    '19. Taiwan jails former navy sergeant for six years for spying for China. (AP)',
    '20. Philippine Coast Guard commissions three new patrol vessels (Patag, Pag-asa). (AP)',
    '21. Myanmar says it will not fully comply with ICJ genocide-related orders. (Reuters)',
    '22. India marks 18th anniversary of 26/11 Mumbai terror attacks at Taj Hotel. (AP)',
    '23. Altria considers all-cash takeover offer for Britain\'s Imperial Brands. (Reuters)',
    '24. Bank of England: hyperscalers financing exposure tops $4 trillion. (Reuters)',
    '25. Nvidia falls 3.9% to $149.30; S&P puts AA rating on CreditWatch negative. (Reuters)',
    '26. Copernicus: global temperatures run >2C above pre-industrial for 6 straight days. (Reuters)',
    '27. Airline Norse Atlantic flags bankruptcy risk as flight operations suspend. (Reuters)',
    '28. New York court upholds Mayor Mamdani\'s rent freeze policy. (Reuters)',
    '29. Elon Musk pledges two SpaceX shares for every American child. [REPORTED] (Reuters)',
    '30. GAO warns Pentagon munitions stockpiles will take years to rebuild after Iran war. (GAO)',
    '31. Treasury FinCEN confirms internal cyber breach; Switzerland reports AI cyberattacks. (Reuters)',
    '32. 1Password development environment hit in reported breach. [REPORTED] (Hamer)',
    '33. Guinea-Bissau delays presidential and legislative elections to November 2028. (Reuters)',
    '34. Kenyan cult leader Paul Mackenzie convicted of terrorism-related charges. (Reuters)',
    '35. Explosion and fire at Bangkok Bangchak oil refinery injures nine workers. (Reuters)'
  ];

  let ay = 759;
  let ax = 28;
  alsoStories.forEach((st, idx) => {
    drawText(st, ax, ay, 1, 40, 40, 40);
    ay += 9;
    if (idx === 11) {
      ax = 520;
      ay = 759;
    }
  });

  // 6. Requirement (3): The Day in Numbers Strip - Two rows fitting ALL 14 items without clipping (y: 868 - 926)
  fillRect(20, 868, WIDTH - 40, 58, 30, 35, 45);
  drawText('THE DAY IN NUMBERS (26 NOV):', 28, 873, 1, 255, 220, 100);

  const row1Stats = '7 WOUNDED · 112 DRONES · 15 REFINERIES · 100K TONS GRAIN · 12,021 EBOLA · 77K MIGRATION · 250K POWERLESS';
  const row2Stats = '65 MPH · 350 FLIGHTS · 50,182 DOW · $96.57 OIL · $3,580 GOLD · $60,900 BTC · 3.3% PCE';
  drawText(row1Stats, 28, 888, 1, 255, 255, 255);
  drawText(row2Stats, 28, 903, 1, 255, 255, 255);

  // 7. Date Check Footer & How Sure Legend (y: 929 - 1018)
  fillRect(20, 929, WIDTH - 40, 89, 240, 240, 245);
  strokeRect(20, 929, WIDTH - 40, 89, 180, 180, 180, 1);

  drawText('DATE CHECK FOOTER — EXCLUDED 25 NOV STORIES (NOT 26 NOV NEWS):', 28, 935, 1, 150, 30, 30);
  const exclusions = 'USTR tariffs (25 Nov), Shenzhou-24 launch (25 Nov), Cairo tanker fire toll (25 Nov), Kim Jong Un nuclear order (25 Nov), Samara refineries (25 Nov), Rams-Packers Wednesday game (25 Nov), Macy\'s parade decision (25 Nov), Iowa army detonation (25 Nov), Wall Street Wed reversal (25 Nov), COP31 collapse (21-22 Nov).';
  const exLines = wrapWords(exclusions, WIDTH - 60, 1);
  let fy = 947;
  for (const exl of exLines.slice(0, 2)) {
    drawText(exl, 28, fy, 1, 80, 80, 80);
    fy += 9;
  }

  fy += 3;
  drawText('HOW SURE: CONFIRMED = Wire Fact | OFFICIAL = Gov/Institution | REPORTED = Unconfirmed Detail | CLAIM = One Party Assertion', 28, fy, 1, 20, 20, 20);

  // Bottom edge line
  fillRect(0, HEIGHT - 6, WIDTH, 6, 20, 20, 20);

  // --- ENCODE PNG (Pure JS via zlib deflate) ---
  const pngBuffer = encodePNG(buffer, WIDTH, HEIGHT);
  fs.writeFileSync(outputPath, pngBuffer);
  console.log(`Successfully wrote ${outputPath} (${pngBuffer.length} bytes)`);
}

// --- PURE JS PNG ENCODER ---
function crc32(buf: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodePNG(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const stride = width * 4;
  const filteredData = new Uint8Array(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    filteredData[y * (stride + 1)] = 0;
    filteredData.set(
      rgba.subarray(y * stride, (y + 1) * stride),
      y * (stride + 1) + 1
    );
  }

  const compressed = zlib.deflateSync(filteredData, { level: 9 });

  const chunks: Uint8Array[] = [];

  // Signature
  chunks.push(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));

  // IHDR
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  chunks.push(createChunk('IHDR', ihdr));

  // IDAT
  chunks.push(createChunk('IDAT', compressed));

  // IEND
  chunks.push(createChunk('IEND', new Uint8Array(0)));

  let totalLength = 0;
  for (const c of chunks) totalLength += c.length;
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    result.set(c, offset);
    offset += c.length;
  }
  return result;
}

function createChunk(type: string, data: Uint8Array): Uint8Array {
  const length = data.length;
  const chunk = new Uint8Array(4 + 4 + length + 4);
  const view = new DataView(chunk.buffer);

  view.setUint32(0, length);
  chunk[4] = type.charCodeAt(0);
  chunk[5] = type.charCodeAt(1);
  chunk[6] = type.charCodeAt(2);
  chunk[7] = type.charCodeAt(3);

  chunk.set(data, 8);

  const crcBody = new Uint8Array(4 + length);
  crcBody.set(chunk.subarray(4, 8), 0);
  crcBody.set(data, 4);

  const crc = crc32(crcBody);
  view.setUint32(8 + length, crc);

  return chunk;
}

generateNewspaper();

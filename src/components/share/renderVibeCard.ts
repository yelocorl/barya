import {
  CATEGORY_META,
  type CurrencyCode,
  type PipitMood,
  type ShareCardTheme,
  type VibeSummary,
} from '@/types/ledger';
import { formatCurrency } from '@/components/layout/formatCurrency';

export interface VibeCardRenderOptions {
  summary: VibeSummary;
  currency: CurrencyCode;
  theme: ShareCardTheme;
  privacyShield: boolean;
  userName?: string;
}

interface CardPalette {
  canvas: string;
  surface: string;
  subtle: string;
  border: string;
  ruleLine: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  secondaryAccent: string;
  bambooBase: string;
  bambooShade: string;
  bambooHighlight: string;
  bambooStroke: string;
}

const CARD_PALETTES: Record<ShareCardTheme, CardPalette> = {
  terracotta_paper: {
    canvas: '#FAF7F2',
    surface: '#FFFFFF',
    subtle: '#F2ECE1',
    border: '#DDD2C0',
    ruleLine: '#EFE7DA',
    textPrimary: '#1C1917',
    textSecondary: '#57534E',
    textMuted: '#6E675F',
    accent: '#C2410C',
    accentText: '#9A3412',
    accentSoft: '#FDEEE7',
    secondaryAccent: '#0F766E',
    bambooBase: '#DFC79C',
    bambooShade: '#C7A772',
    bambooHighlight: '#F1E4C6',
    bambooStroke: '#8A6938',
  },
  warm_ink: {
    canvas: '#161412',
    surface: '#1F1C19',
    subtle: '#2A2520',
    border: '#3F3730',
    ruleLine: '#231F1B',
    textPrimary: '#F5F0E8',
    textSecondary: '#C4BAB0',
    textMuted: '#A3988C',
    accent: '#F97316',
    accentText: '#FDBA74',
    accentSoft: '#3B2014',
    secondaryAccent: '#14B8A6',
    bambooBase: '#D4B684',
    bambooShade: '#AE8D5A',
    bambooHighlight: '#E9D7B2',
    bambooStroke: '#785A2D',
  },
  bamboo_jade: {
    canvas: '#F2F7F4',
    surface: '#FFFFFF',
    subtle: '#E4EFE9',
    border: '#C6DCD0',
    ruleLine: '#E2EEE7',
    textPrimary: '#142621',
    textSecondary: '#3E574F',
    textMuted: '#536D65',
    accent: '#0F766E',
    accentText: '#115E59',
    accentSoft: '#DFF2EC',
    secondaryAccent: '#B45309',
    bambooBase: '#DFC79C',
    bambooShade: '#C7A772',
    bambooHighlight: '#F1E4C6',
    bambooStroke: '#7E6134',
  },
  brass_ledger: {
    canvas: '#FBF6EA',
    surface: '#FFFDF8',
    subtle: '#F3E8CE',
    border: '#E2CFA6',
    ruleLine: '#F1E6CC',
    textPrimary: '#241A10',
    textSecondary: '#5B4936',
    textMuted: '#735F49',
    accent: '#B45309',
    accentText: '#92400E',
    accentSoft: '#FEF3C7',
    secondaryAccent: '#9A3412',
    bambooBase: '#DFC79C',
    bambooShade: '#C4A26B',
    bambooHighlight: '#F3E7CB',
    bambooStroke: '#825F30',
  },
};

const MOOD_BADGE_TEXT: Record<PipitMood, string> = {
  calm: 'Steady pace',
  celebrating: 'Streak active',
  cautious: 'Watch pace',
  cheering: 'Utang settled',
  cozy: 'Evening check',
};

const DISPLAY_FONT = "'Fraunces', Georgia, 'Times New Roman', serif";
const SANS_FONT = "'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif";
const MONO_FONT = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fillAndStrokeCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string,
  stroke?: string,
  lineWidth = 2,
): void {
  traceRoundedRect(ctx, x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [''];
  }

  const limit = Math.max(1, maxLines);
  const lines: string[] = [];
  let current = words[0];

  if (limit > 1) {
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length === limit - 1) {
          break;
        }
      }
    }
  }

  if (lines.length < limit) {
    const consumedCount = lines.reduce((count, line) => count + line.split(' ').length, 0);
    let tail = words.slice(consumedCount).join(' ');
    if (ctx.measureText(tail).width > maxWidth) {
      while (tail.length > 3 && ctx.measureText(`${tail}...`).width > maxWidth) {
        tail = tail.slice(0, -1).trimEnd();
      }
      tail = `${tail}...`;
    }
    lines.push(tail);
  }

  return lines;
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  baseSize: number,
  fontFamily: string,
  weight: number,
  minSize: number,
): void {
  let size = baseSize;
  ctx.font = `${weight} ${size}px ${fontFamily}`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${fontFamily}`;
  }
  ctx.fillText(text, x, y, maxWidth);
}

function drawPipitIllustration(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  scale: number,
  mood: PipitMood,
  palette: CardPalette,
): void {
  ctx.save();
  ctx.translate(originX, originY);
  ctx.scale(scale, scale);

  // Soft neutral ground shadow
  ctx.fillStyle = 'rgba(28, 25, 23, 0.14)';
  ctx.beginPath();
  ctx.ellipse(80, 129, 55, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bamboo leaves tucked right
  ctx.fillStyle = mood === 'cheering' ? '#0F766E' : '#4D7C5D';
  ctx.beginPath();
  ctx.moveTo(126, 94);
  ctx.quadraticCurveTo(138, 82, 153, 81);
  ctx.quadraticCurveTo(147, 93, 128, 98);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = mood === 'cheering' ? '#14B8A6' : '#6B9678';
  ctx.beginPath();
  ctx.moveTo(125, 97);
  ctx.quadraticCurveTo(138, 95, 150, 101);
  ctx.quadraticCurveTo(140, 106, 124, 100);
  ctx.closePath();
  ctx.fill();

  if (mood === 'cheering') {
    ctx.fillStyle = '#0F766E';
    ctx.beginPath();
    ctx.moveTo(123, 84);
    ctx.quadraticCurveTo(133, 66, 148, 61);
    ctx.quadraticCurveTo(143, 76, 126, 87);
    ctx.closePath();
    ctx.fill();
  }

  // Horizontal bamboo alkansya cylinder
  fillAndStrokeCard(
    ctx,
    22,
    81,
    112,
    43,
    16,
    palette.bambooBase,
    palette.bambooStroke,
    2,
  );

  // Bamboo top highlight
  fillAndStrokeCard(ctx, 34, 85, 88, 6.5, 3.25, palette.bambooHighlight);

  // Bamboo node lines
  ctx.strokeStyle = palette.bambooStroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(58, 82);
  ctx.lineTo(58, 123);
  ctx.moveTo(113, 82);
  ctx.lineTo(113, 123);
  ctx.stroke();

  ctx.strokeStyle = palette.bambooHighlight;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(61, 83);
  ctx.lineTo(61, 122);
  ctx.moveTo(116, 83);
  ctx.lineTo(116, 122);
  ctx.stroke();

  // Left cut bamboo rim
  ctx.fillStyle = palette.bambooShade;
  ctx.strokeStyle = palette.bambooStroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(28, 102.5, 7, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = palette.bambooStroke;
  ctx.beginPath();
  ctx.ellipse(28, 102.5, 3.3, 10.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Carved coin slot
  fillAndStrokeCard(ctx, 37, 88, 26, 6, 3, '#3B1D0A');

  // Floating brass coin on calm, celebrating, cautious
  if (mood === 'celebrating' || mood === 'calm' || mood === 'cautious') {
    const coinY = mood === 'celebrating' ? 44 : mood === 'cautious' ? 74 : 56;
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(50, coinY, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FBBF24';
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(50, coinY, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.moveTo(50, coinY - 4);
    ctx.lineTo(52.8, coinY);
    ctx.lineTo(50, coinY + 4);
    ctx.lineTo(47.2, coinY);
    ctx.closePath();
    ctx.fill();
  }

  // Pipit bird group
  ctx.save();
  ctx.translate(0, mood === 'cozy' ? 4 : 0);

  // Feet
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(84, 74);
  ctx.lineTo(84, 83);
  ctx.moveTo(84, 82);
  ctx.lineTo(79, 84);
  ctx.moveTo(84, 82);
  ctx.lineTo(88, 84);
  ctx.moveTo(99, 74);
  ctx.lineTo(99, 83);
  ctx.moveTo(99, 82);
  ctx.lineTo(95, 84);
  ctx.moveTo(99, 82);
  ctx.lineTo(104, 84);
  ctx.stroke();

  // Far wing when cheering
  if (mood === 'cheering') {
    ctx.fillStyle = '#8A2C0E';
    ctx.strokeStyle = '#5C1D09';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(82, 54);
    ctx.quadraticCurveTo(68, 36, 58, 34);
    ctx.quadraticCurveTo(60, 50, 76, 62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Tail feathers
  ctx.save();
  ctx.translate(72, 67);
  const tailAngle =
    mood === 'celebrating' || mood === 'cheering'
      ? 0.28
      : mood === 'cozy'
        ? -0.17
        : 0.04;
  ctx.rotate(tailAngle);
  ctx.translate(-72, -67);
  ctx.fillStyle = '#7C2D12';
  ctx.strokeStyle = '#5C1D09';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(73, 63);
  ctx.lineTo(47, 59);
  ctx.lineTo(51, 67);
  ctx.lineTo(72, 71);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Plump chestnut body
  ctx.fillStyle = '#C2410C';
  ctx.strokeStyle = '#7C2D12';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(68, 62);
  ctx.bezierCurveTo(68, 45, 81, 34, 97, 34);
  ctx.bezierCurveTo(112, 34, 123, 45, 123, 59);
  ctx.bezierCurveTo(123, 72, 112, 78, 96, 78);
  ctx.bezierCurveTo(80, 78, 68, 72, 68, 62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm cream belly
  ctx.fillStyle = '#FAF3E7';
  ctx.beginPath();
  ctx.moveTo(78, 65);
  ctx.quadraticCurveTo(96, 78, 117, 64);
  ctx.quadraticCurveTo(98, 70, 78, 65);
  ctx.closePath();
  ctx.fill();

  // Dark Maya head hood
  ctx.fillStyle = '#292524';
  ctx.beginPath();
  ctx.moveTo(89, 35);
  ctx.bezierCurveTo(95, 27, 109, 27, 117, 34);
  ctx.bezierCurveTo(123, 39, 124, 47, 121, 53);
  ctx.bezierCurveTo(116, 57, 107, 58, 99, 54);
  ctx.bezierCurveTo(91, 50, 86, 42, 89, 35);
  ctx.closePath();
  ctx.fill();

  // Front wing per mood
  ctx.fillStyle = '#9A3412';
  ctx.strokeStyle = '#5C1D09';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (mood === 'celebrating') {
    ctx.moveTo(95, 57);
    ctx.quadraticCurveTo(78, 44, 64, 43);
    ctx.quadraticCurveTo(70, 58, 90, 66);
  } else if (mood === 'cheering') {
    ctx.moveTo(99, 56);
    ctx.quadraticCurveTo(113, 37, 127, 33);
    ctx.quadraticCurveTo(124, 52, 104, 64);
  } else if (mood === 'cautious') {
    ctx.moveTo(96, 55);
    ctx.quadraticCurveTo(78, 54, 72, 67);
    ctx.quadraticCurveTo(86, 71, 101, 63);
  } else {
    ctx.moveTo(77, 56);
    ctx.quadraticCurveTo(93, 51, 105, 61);
    ctx.quadraticCurveTo(90, 69, 74, 63);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden beak
  if (mood === 'cheering' || mood === 'celebrating') {
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(119, 40);
    ctx.lineTo(132, 37);
    ctx.lineTo(121, 44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.moveTo(120, 44);
    ctx.lineTo(130, 47);
    ctx.lineTo(118, 47);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(119, 41);
    ctx.lineTo(131, 44.5);
    ctx.lineTo(118, 48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Eyes per mood
  if (mood === 'calm') {
    ctx.fillStyle = '#FAF7F2';
    ctx.beginPath();
    ctx.arc(111, 41.5, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1C1917';
    ctx.beginPath();
    ctx.arc(112, 41.5, 1.9, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'celebrating' || mood === 'cheering') {
    ctx.strokeStyle = '#FAF7F2';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(107.2, 42.4);
    ctx.quadraticCurveTo(111.2, 38.4, 115.2, 42.4);
    ctx.stroke();

    if (mood === 'cheering') {
      ctx.strokeStyle = '#C2410C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(135, 35);
      ctx.lineTo(141, 32);
      ctx.moveTo(137, 42);
      ctx.lineTo(144, 41);
      ctx.stroke();
    }
  } else if (mood === 'cautious') {
    ctx.fillStyle = '#FAF7F2';
    ctx.beginPath();
    ctx.arc(110.5, 42.2, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1C1917';
    ctx.beginPath();
    ctx.arc(109.4, 42.2, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#E7E5E4';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(106, 37.2);
    ctx.lineTo(114.5, 35.8);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#E7E5E4';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(107.5, 42);
    ctx.quadraticCurveTo(111.2, 45.2, 114.8, 42);
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}

export function renderVibeCardToCanvas(
  canvas: HTMLCanvasElement,
  options: VibeCardRenderOptions,
): void {
  const { summary, currency, theme, privacyShield, userName } = options;
  const width = 1080;
  const height = 1920;

  if (canvas.width !== width) {
    canvas.width = width;
  }
  if (canvas.height !== height) {
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const palette = CARD_PALETTES[theme];

  // 1. Flat editorial paper background
  ctx.fillStyle = palette.canvas;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal notebook ledger lines
  ctx.strokeStyle = palette.ruleLine;
  ctx.lineWidth = 1.5;
  for (let y = 216; y < 1740; y += 64) {
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(width - 64, y);
    ctx.stroke();
  }

  // Top & bottom double editorial passbook rules
  ctx.fillStyle = palette.accent;
  ctx.fillRect(64, 60, width - 128, 6);
  ctx.fillStyle = palette.border;
  ctx.fillRect(64, 74, width - 128, 2);

  // 2. Header bar
  const cleanName = userName?.trim();
  const badgeText = MOOD_BADGE_TEXT[summary.mood];
  ctx.font = `600 26px ${SANS_FONT}`;
  const badgeMetrics = ctx.measureText(badgeText);
  const badgeWidth = Math.ceil(badgeMetrics.width) + 56;
  const badgeX = width - 68 - badgeWidth;

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 58px ${DISPLAY_FONT}`;
  ctx.fillText('barya', 68, 152);

  ctx.fillStyle = palette.textSecondary;
  ctx.font = `500 28px ${SANS_FONT}`;
  ctx.fillText(
    cleanName ? `${cleanName}'s monthly money snapshot` : 'Monthly money snapshot',
    68,
    194,
    Math.max(240, badgeX - 96),
  );

  // Mood status pill top-right
  fillAndStrokeCard(
    ctx,
    badgeX,
    112,
    badgeWidth,
    58,
    29,
    palette.accentSoft,
    palette.border,
    2,
  );
  ctx.font = `600 26px ${SANS_FONT}`;
  ctx.fillStyle = palette.accentText;
  ctx.fillText(badgeText, badgeX + 28, 150);

  // 3. Centerpiece Hero Card: Pipit + Budget Health Grade
  fillAndStrokeCard(ctx, 64, 244, width - 128, 520, 32, palette.surface, palette.border, 2);

  // Left: Pipit perched on bamboo alkansya (centered mathematically in left pane)
  drawPipitIllustration(ctx, 81, 284, 2.75, summary.mood, palette);

  // Quiet vertical hairline separating mascot and grade
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(560, 294);
  ctx.lineTo(560, 714);
  ctx.stroke();

  // Right: Health Grade + mood caption
  ctx.fillStyle = palette.textMuted;
  ctx.font = `600 28px ${SANS_FONT}`;
  ctx.fillText('Budget grade', 606, 344);

  const gradeSize = summary.healthGrade.length > 2 ? 116 : 168;
  ctx.fillStyle = palette.accent;
  ctx.font = `700 ${gradeSize}px ${DISPLAY_FONT}`;
  ctx.fillText(summary.healthGrade, 604, 512, 374);

  ctx.fillStyle = palette.textSecondary;
  ctx.font = `500 30px ${SANS_FONT}`;
  const captionLines = wrapTextLines(ctx, summary.moodCaption, 370, 3);
  captionLines.forEach((line, idx) => {
    ctx.fillText(line, 606, 580 + idx * 42);
  });

  // 4. Spending Personality Band
  fillAndStrokeCard(ctx, 64, 804, width - 128, 224, 28, palette.subtle, palette.border, 2);
  ctx.fillStyle = palette.textMuted;
  ctx.font = `600 26px ${SANS_FONT}`;
  ctx.fillText('Spending style', 108, 864);

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 50px ${DISPLAY_FONT}`;
  const personalityLines = wrapTextLines(ctx, summary.spendingPersonality, width - 216, 2);
  personalityLines.forEach((line, idx) => {
    ctx.fillText(line, 108, 932 + idx * 60);
  });

  // 5. Two-column editorial metrics row (Streak + Top Category)
  const colWidth = 456;
  const colInnerWidth = colWidth - 80;
  const colY = 1068;
  const colHeight = 310;

  // Left card: Logging streak
  fillAndStrokeCard(ctx, 64, colY, colWidth, colHeight, 28, palette.surface, palette.border, 2);
  ctx.fillStyle = palette.textMuted;
  ctx.font = `600 26px ${SANS_FONT}`;
  ctx.fillText('Logging streak', 104, colY + 62, colInnerWidth);

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `600 78px ${MONO_FONT}`;
  const streakLabel = `${summary.streakDays}`;
  ctx.fillText(streakLabel, 104, colY + 174, Math.min(220, colInnerWidth));
  const streakNumWidth = Math.min(ctx.measureText(streakLabel).width, 220);

  ctx.fillStyle = palette.textSecondary;
  ctx.font = `600 34px ${SANS_FONT}`;
  ctx.fillText(
    summary.streakDays === 1 ? 'day' : 'days',
    118 + streakNumWidth,
    colY + 174,
    Math.max(80, colInnerWidth - streakNumWidth - 14),
  );

  ctx.fillStyle = palette.textMuted;
  const entriesNote = `${summary.totalTransactionsThisMonth} ${
    summary.totalTransactionsThisMonth === 1 ? 'entry' : 'entries'
  } logged this month`;
  drawFittedText(ctx, entriesNote, 104, colY + 252, colInnerWidth, 25, SANS_FONT, 500, 20);

  // Right card: Top category & percentage share
  const rightColX = 64 + colWidth + 40;
  fillAndStrokeCard(
    ctx,
    rightColX,
    colY,
    colWidth,
    colHeight,
    28,
    palette.surface,
    palette.border,
    2,
  );
  ctx.fillStyle = palette.textMuted;
  ctx.font = `600 26px ${SANS_FONT}`;
  ctx.fillText('Top category', rightColX + 40, colY + 62, colInnerWidth);

  const topCategoryLabel = summary.topCategory
    ? CATEGORY_META[summary.topCategory].shortLabel
    : 'Balanced';
  ctx.fillStyle = palette.textPrimary;
  drawFittedText(
    ctx,
    topCategoryLabel,
    rightColX + 40,
    colY + 150,
    colInnerWidth,
    54,
    DISPLAY_FONT,
    700,
    34,
  );

  const sharePct = Math.max(0, Math.min(100, Math.round(summary.topCategorySharePct)));
  ctx.fillStyle = palette.accentText;
  drawFittedText(
    ctx,
    `${sharePct}% of monthly spend`,
    rightColX + 40,
    colY + 212,
    colInnerWidth,
    26,
    MONO_FONT,
    600,
    20,
  );

  // Crisp flat progress bar
  const barX = rightColX + 40;
  const barY = colY + 244;
  const barW = colInnerWidth;
  fillAndStrokeCard(ctx, barX, barY, barW, 18, 9, palette.subtle);
  if (sharePct > 0) {
    fillAndStrokeCard(
      ctx,
      barX,
      barY,
      Math.max(18, Math.round((barW * sharePct) / 100)),
      18,
      9,
      palette.secondaryAccent,
    );
  }

  // 6. Privacy-aware money strip
  const moneyY = 1418;
  const moneyH = 290;
  fillAndStrokeCard(
    ctx,
    64,
    moneyY,
    width - 128,
    moneyH,
    28,
    palette.surface,
    palette.border,
    2,
  );

  if (privacyShield) {
    // Minimalist drawn closed-eye / privacy lock emblem
    ctx.save();
    ctx.strokeStyle = palette.secondaryAccent;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(134, moneyY + 92, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(122, moneyY + 94);
    ctx.quadraticCurveTo(134, moneyY + 104, 146, moneyY + 94);
    ctx.moveTo(120, moneyY + 78);
    ctx.lineTo(148, moneyY + 106);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = palette.textPrimary;
    drawFittedText(
      ctx,
      'Protected by Privacy Shield',
      184,
      moneyY + 104,
      width - 292,
      40,
      DISPLAY_FONT,
      700,
      30,
    );

    ctx.fillStyle = palette.textSecondary;
    drawFittedText(
      ctx,
      'Exact balances and peso totals stay hidden on shared cards.',
      108,
      moneyY + 178,
      width - 216,
      27,
      SANS_FONT,
      500,
      22,
    );

    const secondaryNote =
      summary.settledUtangCount > 0
        ? `${summary.settledUtangCount} utang settled cleanly`
        : 'Amounts masked locally on device';
    ctx.fillStyle = palette.secondaryAccent;
    drawFittedText(ctx, secondaryNote, 108, moneyY + 236, width - 216, 26, SANS_FONT, 600, 22);
  } else {
    ctx.fillStyle = palette.textMuted;
    ctx.font = `600 26px ${SANS_FONT}`;
    ctx.fillText('Safe to spend today', 108, moneyY + 72, 390);
    ctx.fillText('Spent this month', 572, moneyY + 72, 390);

    ctx.fillStyle = palette.secondaryAccent;
    drawFittedText(
      ctx,
      formatCurrency(summary.safeToSpendToday, currency),
      108,
      moneyY + 162,
      390,
      56,
      MONO_FONT,
      600,
      34,
    );

    ctx.fillStyle = palette.textPrimary;
    drawFittedText(
      ctx,
      formatCurrency(summary.monthlySpent, currency),
      572,
      moneyY + 162,
      390,
      56,
      MONO_FONT,
      600,
      34,
    );

    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(534, moneyY + 46);
    ctx.lineTo(534, moneyY + 240);
    ctx.stroke();

    ctx.fillStyle = palette.textMuted;
    ctx.font = `500 24px ${SANS_FONT}`;
    ctx.fillText('Exact figures shown by choice', 108, moneyY + 238, 390);
    if (summary.settledUtangCount > 0) {
      ctx.fillText(
        `${summary.settledUtangCount} utang settled`,
        572,
        moneyY + 238,
        390,
      );
    }
  }

  // 7. Editorial Footer
  ctx.fillStyle = palette.border;
  ctx.fillRect(64, 1768, width - 128, 2);

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 38px ${DISPLAY_FONT}`;
  ctx.fillText('barya', 68, 1834, 240);

  ctx.fillStyle = palette.textMuted;
  ctx.font = `500 28px ${SANS_FONT}`;
  const footerNote = 'Tracked offline on Barya';
  const footerNoteWidth = Math.min(ctx.measureText(footerNote).width, 620);
  ctx.fillText(footerNote, width - 68 - footerNoteWidth, 1834, 620);

  ctx.fillStyle = palette.accent;
  ctx.fillRect(64, 1862, width - 128, 6);
}

import { jsPDF } from 'jspdf';
import { Customer, CustomerPayment, CustomerReturn, DashboardStats, Expense, Invoice, Language, Product, PurchaseRecord, Sale, UserTenant } from '../types';
import { currencySymbols } from '../translations';
import {
  getPdfLabels,
  resolvePdfLanguage,
  translatePdfCategory,
  translatePdfMethod,
  translatePdfScopeLabel,
  translatePdfStatus,
} from './pdfI18n';

export interface PdfReadyEventDetail {
  filename: string;
  blobUrl: string;
  dataUri: string;
  base64: string;
  blob: Blob;
}

export function safeNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function safeStr(val: unknown, fallback = ''): string {
  if (val === null || val === undefined) return fallback;
  const s = String(val);
  return s.trim().length > 0 ? s : fallback;
}

export function getPdfCurrencySymbol(currency?: string): string {
  if (!currency) return '$';
  const raw = currencySymbols[currency as keyof typeof currencySymbols];
  if (!raw) return currency;
  // Standard Helvetica does not include the Indian Rupee glyph (₹)
  if (raw === '₹') return 'INR ';
  return raw;
}

/**
 * Checks whether a string contains characters outside WinAnsiEncoding
 * (e.g. Arabic, Urdu, Hindi, Bengali, ₹, emojis).
 */
function hasUnicodeScript(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // Allow printable ASCII + Latin-1 supplement (excluding control chars) and Euro sign (8364)
    if (code > 255 && code !== 8364) {
      return true;
    }
  }
  return false;
}

function isRtlScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

export interface DrawTextOptions {
  align?: 'left' | 'right' | 'center';
  fontSize?: number;
  minFontSize?: number;
  fontStyle?: 'normal' | 'bold';
  color?: [number, number, number];
  maxWidthMm?: number;
  lineHeightMm?: number;
  maxLines?: number;
  truncate?: boolean;
}

const PDF_UNICODE_FONT_FAMILY =
  '"Noto Sans Arabic", "Noto Sans Devanagari", "Noto Sans Bengali", "Segoe UI", Arial, sans-serif';
const PX_TO_MM = 0.264583;

let sharedMeasureCtx: CanvasRenderingContext2D | null = null;
function getUnicodeMeasureCtx(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!sharedMeasureCtx) {
    const c = document.createElement('canvas');
    sharedMeasureCtx = c.getContext('2d');
  }
  return sharedMeasureCtx;
}

let sharedRenderCanvas: HTMLCanvasElement | null = null;
let sharedRenderCtx: CanvasRenderingContext2D | null = null;
function getUnicodeRenderCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  if (!sharedRenderCanvas) {
    sharedRenderCanvas = document.createElement('canvas');
    sharedRenderCtx = sharedRenderCanvas.getContext('2d');
  }
  if (!sharedRenderCtx) return null;
  return { canvas: sharedRenderCanvas, ctx: sharedRenderCtx };
}

interface CachedUnicodeSprite {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
  alias: string;
}

const unicodeSpriteCache = new Map<string, CachedUnicodeSprite>();
let unicodeSpriteSeq = 0;

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x4000; // 16KB chunks avoid call-stack limits in Safari & Chrome
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    parts.push(String.fromCharCode.apply(null, slice as unknown as number[]));
  }
  return btoa(parts.join(''));
}

export function measurePdfTextWidthMm(
  doc: jsPDF,
  rawText: unknown,
  fontSize = 10,
  fontStyle: 'normal' | 'bold' = 'normal'
): number {
  const text = safeStr(rawText, '');
  if (!text) return 0;

  if (!hasUnicodeScript(text) || typeof document === 'undefined') {
    doc.setFont('Helvetica', fontStyle);
    doc.setFontSize(fontSize);
    return doc.getTextWidth(text);
  }

  const ctx = getUnicodeMeasureCtx();
  if (!ctx) {
    doc.setFont('Helvetica', fontStyle);
    doc.setFontSize(fontSize);
    return doc.getTextWidth(text);
  }
  const fontPx = fontSize * 1.3333;
  ctx.font = `${fontStyle === 'bold' ? '700' : '400'} ${fontPx}px ${PDF_UNICODE_FONT_FAMILY}`;
  return ctx.measureText(text).width * PX_TO_MM;
}

export function fitPdfFontSize(
  doc: jsPDF,
  rawText: unknown,
  maxWidthMm: number,
  preferredFontSize: number,
  minFontSize = 6.2,
  fontStyle: 'normal' | 'bold' = 'normal'
): number {
  const text = safeStr(rawText, '');
  if (!text || maxWidthMm <= 0) return preferredFontSize;

  const firstW = measurePdfTextWidthMm(doc, text, preferredFontSize, fontStyle);
  if (firstW <= maxWidthMm) return preferredFontSize;

  // Jump close to the target size using linear width scaling, then refine locally
  let size = Math.max(minFontSize, Math.floor((preferredFontSize * (maxWidthMm / firstW)) * 10) / 10);
  while (size > minFontSize) {
    if (measurePdfTextWidthMm(doc, text, size, fontStyle) <= maxWidthMm) {
      return size;
    }
    size = Math.round((size - 0.3) * 10) / 10;
  }
  return minFontSize;
}

export function truncatePdfLine(
  doc: jsPDF,
  rawText: unknown,
  maxWidthMm: number,
  fontSize = 10,
  fontStyle: 'normal' | 'bold' = 'normal'
): string {
  const single = safeStr(rawText, '').replace(/\s+/g, ' ').trim();
  if (!single || maxWidthMm <= 0) return single;
  if (measurePdfTextWidthMm(doc, single, fontSize, fontStyle) <= maxWidthMm) {
    return single;
  }
  const ellipsis = '...';
  let lo = 0;
  let hi = single.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${single.slice(0, mid).trimEnd()}${ellipsis}`;
    if (measurePdfTextWidthMm(doc, candidate, fontSize, fontStyle) <= maxWidthMm) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? `${single.slice(0, lo).trimEnd()}${ellipsis}` : ellipsis;
}

export function wrapPdfLines(
  doc: jsPDF,
  rawText: unknown,
  maxWidthMm: number,
  fontSize = 10,
  fontStyle: 'normal' | 'bold' = 'normal',
  maxLines?: number
): string[] {
  const text = safeStr(rawText, '');
  if (!text) return [];
  const safeMaxW = Math.max(8, maxWidthMm);

  let lines: string[] = [];

  if (!hasUnicodeScript(text) || typeof document === 'undefined') {
    doc.setFont('Helvetica', fontStyle);
    doc.setFontSize(fontSize);
    const paragraphs = text.split(/\r?\n/);
    paragraphs.forEach((p) => {
      const trimmed = p.trim();
      if (!trimmed) return;
      const split = doc.splitTextToSize(trimmed, safeMaxW) as string[];
      lines.push(...split);
    });
  } else {
    const paragraphs = text.split(/\r?\n/);
    paragraphs.forEach((p) => {
      const trimmed = p.trim();
      if (!trimmed) return;
      const words = trimmed.split(/\s+/);
      let current = '';

      const pushWordPieces = (word: string) => {
        if (measurePdfTextWidthMm(doc, word, fontSize, fontStyle) <= safeMaxW) {
          lines.push(word);
          return;
        }
        let chunk = '';
        for (const ch of Array.from(word)) {
          const test = chunk + ch;
          if (chunk && measurePdfTextWidthMm(doc, test, fontSize, fontStyle) > safeMaxW) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = test;
          }
        }
        if (chunk) lines.push(chunk);
      };

      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (measurePdfTextWidthMm(doc, candidate, fontSize, fontStyle) <= safeMaxW) {
          current = candidate;
        } else {
          if (current) {
            lines.push(current);
            current = '';
          }
          if (measurePdfTextWidthMm(doc, word, fontSize, fontStyle) <= safeMaxW) {
            current = word;
          } else {
            pushWordPieces(word);
          }
        }
      }
      if (current) lines.push(current);
    });
  }

  if (lines.length === 0) lines = [text];

  if (maxLines && maxLines > 0 && lines.length > maxLines) {
    const sliced = lines.slice(0, maxLines);
    const lastIdx = maxLines - 1;
    sliced[lastIdx] = truncatePdfLine(doc, `${sliced[lastIdx]} ${lines[maxLines]}`, safeMaxW, fontSize, fontStyle);
    return sliced;
  }

  return lines;
}

function drawSinglePdfLine(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  opts: {
    align: 'left' | 'right' | 'center';
    fontSize: number;
    fontStyle: 'normal' | 'bold';
    color: [number, number, number];
    maxWidthMm?: number;
  }
): void {
  if (!text) return;
  const { align, fontSize, fontStyle, color, maxWidthMm } = opts;

  doc.setFont('Helvetica', fontStyle);
  doc.setFontSize(fontSize);
  doc.setTextColor(color[0], color[1], color[2]);

  if (!hasUnicodeScript(text) || typeof document === 'undefined') {
    doc.text(text, x, y, align !== 'left' ? { align } : undefined);
    return;
  }

  try {
    const maxWKey = maxWidthMm ? Math.round(maxWidthMm * 10) / 10 : 0;
    const cacheKey = `${text}\u0001${fontSize}\u0001${fontStyle}\u0001${color[0]},${color[1]},${color[2]}\u0001${align}\u0001${maxWKey}`;
    let sprite = unicodeSpriteCache.get(cacheKey);

    if (!sprite) {
      const renderSurface = getUnicodeRenderCanvas();
      if (!renderSurface) {
        doc.text(text, x, y, align !== 'left' ? { align } : undefined);
        return;
      }
      const { canvas, ctx } = renderSurface;
      const scale = 2.4; // Crisp retina text with ~36% fewer pixels than 3x for fast PNG encode
      const ptToPx = 1.3333;
      const fontPx = fontSize * ptToPx;
      const fontDecl = `${fontStyle === 'bold' ? '700' : '400'} ${fontPx}px ${PDF_UNICODE_FONT_FAMILY}`;

      ctx.font = fontDecl;
      const measured = ctx.measureText(text);
      const maxWpx = maxWidthMm ? maxWidthMm / PX_TO_MM : 680;
      const textWidthPx = Math.min(Math.max(Math.ceil(measured.width) + 12, 18), Math.max(28, maxWpx + 6));
      const textHeightPx = Math.ceil(fontPx * 1.85);

      canvas.width = Math.ceil(textWidthPx * scale);
      canvas.height = Math.ceil(textHeightPx * scale);

      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, textWidthPx, textHeightPx);
      ctx.font = fontDecl;
      ctx.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
      ctx.textBaseline = 'middle';

      const rtl = isRtlScript(text);
      ctx.direction = rtl ? 'rtl' : 'ltr';

      let drawX = 4;
      if (align === 'right' || (rtl && align === 'left')) {
        ctx.textAlign = 'right';
        drawX = textWidthPx - 4;
      } else if (align === 'center') {
        ctx.textAlign = 'center';
        drawX = textWidthPx / 2;
      } else {
        ctx.textAlign = 'left';
      }

      ctx.fillText(text, drawX, textHeightPx / 2, Math.max(12, textWidthPx - 8));

      const dataUrl = canvas.toDataURL('image/png');
      const alias = `us_${++unicodeSpriteSeq}`;
      sprite = {
        dataUrl,
        widthMm: textWidthPx * PX_TO_MM,
        heightMm: textHeightPx * PX_TO_MM,
        alias,
      };
      if (unicodeSpriteCache.size >= 900) {
        const oldest = unicodeSpriteCache.keys().next().value;
        if (oldest !== undefined) unicodeSpriteCache.delete(oldest);
      }
      unicodeSpriteCache.set(cacheKey, sprite);
    }

    let imgX = x;
    if (align === 'right') {
      imgX = x - sprite.widthMm;
    } else if (align === 'center') {
      imgX = x - sprite.widthMm / 2;
    }
    const imgY = y - sprite.heightMm * 0.66;

    doc.addImage(sprite.dataUrl, 'PNG', imgX, imgY, sprite.widthMm, sprite.heightMm, sprite.alias, 'FAST');
  } catch (err) {
    console.warn('Unicode PDF text fallback triggered:', err);
    const asciiFallback = text.replace(/[^\x20-\x7E]/g, '').trim() || '-';
    doc.text(asciiFallback, x, y, align !== 'left' ? { align } : undefined);
  }
}

export function drawPdfLines(
  doc: jsPDF,
  lines: string[],
  x: number,
  y: number,
  opts: DrawTextOptions = {}
): number {
  if (!lines || lines.length === 0) return y;
  const fontSize = opts.fontSize || 10;
  const fontStyle = opts.fontStyle || 'normal';
  const color = opts.color || [30, 41, 59];
  const align = opts.align || 'left';
  const lineHeightMm = opts.lineHeightMm || Math.max(3.3, fontSize * 0.44);

  let curY = y;
  lines.forEach((line) => {
    drawSinglePdfLine(doc, line, x, curY, {
      align,
      fontSize,
      fontStyle,
      color,
      maxWidthMm: opts.maxWidthMm,
    });
    curY += lineHeightMm;
  });
  return curY;
}

/**
 * Draws text onto a jsPDF document. Uses crisp native Helvetica for Latin text,
 * and falls back to high-DPI canvas rasterization for Arabic/Urdu/Hindi/Bengali/₹
 * so non-Latin scripts never turn into unreadable glyphs.
 */
export function drawPdfText(
  doc: jsPDF,
  rawText: unknown,
  x: number,
  y: number,
  opts: DrawTextOptions = {}
): void {
  const text = safeStr(rawText, '');
  if (!text) return;

  let fontSize = opts.fontSize || 10;
  const fontStyle = opts.fontStyle || 'normal';
  const color = opts.color || [30, 41, 59];
  const align = opts.align || 'left';
  const lineHeightMm = opts.lineHeightMm || Math.max(3.3, fontSize * 0.44);

  if (opts.maxWidthMm && opts.minFontSize) {
    fontSize = fitPdfFontSize(doc, text, opts.maxWidthMm, fontSize, opts.minFontSize, fontStyle);
    const fittedText = truncatePdfLine(doc, text, opts.maxWidthMm, fontSize, fontStyle);
    drawSinglePdfLine(doc, fittedText, x, y, {
      align,
      fontSize,
      fontStyle,
      color,
      maxWidthMm: opts.maxWidthMm,
    });
    return;
  }

  if (opts.maxWidthMm && opts.truncate) {
    const trimmed = truncatePdfLine(doc, text, opts.maxWidthMm, fontSize, fontStyle);
    drawSinglePdfLine(doc, trimmed, x, y, {
      align,
      fontSize,
      fontStyle,
      color,
      maxWidthMm: opts.maxWidthMm,
    });
    return;
  }

  if (opts.maxWidthMm) {
    const lines = wrapPdfLines(doc, text, opts.maxWidthMm, fontSize, fontStyle, opts.maxLines);
    drawPdfLines(doc, lines, x, y, {
      align,
      fontSize,
      fontStyle,
      color,
      maxWidthMm: opts.maxWidthMm,
      lineHeightMm,
    });
    return;
  }

  drawSinglePdfLine(doc, text, x, y, {
    align,
    fontSize,
    fontStyle,
    color,
  });
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  const lower = dataUrl.toLowerCase();
  if (lower.startsWith('data:image/jpeg') || lower.startsWith('data:image/jpg')) return 'JPEG';
  if (lower.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

interface CachedLogoEntry {
  pngDataUrl: string;
  width: number;
  height: number;
}

const logoRenderCache = new Map<string, CachedLogoEntry>();
const logoWarmInflight = new Map<string, Promise<CachedLogoEntry | null>>();

function decodeBase64Prefix(dataUrl: string, maxBytes = 65536): Uint8Array | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx).toLowerCase();
    const payload = dataUrl.slice(commaIdx + 1);
    if (!header.includes(';base64')) return null;
    const maxChars = Math.min(payload.length, Math.ceil((maxBytes * 4) / 3) + 4);
    const alignedLen = maxChars - (maxChars % 4);
    const bin = atob(payload.slice(0, alignedLen > 0 ? alignedLen : payload.length));
    const len = Math.min(bin.length, maxBytes);
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function extractImageDimensionsSync(dataUrl: string): { width: number; height: number } | null {
  try {
    const lower = dataUrl.slice(0, 80).toLowerCase();

    // SVG dimensions from viewBox or width/height
    if (lower.startsWith('data:image/svg+xml')) {
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx !== -1) {
        const raw = dataUrl.slice(commaIdx + 1);
        const svgText = lower.includes(';base64') ? atob(raw) : decodeURIComponent(raw);
        const vbMatch = svgText.match(/viewBox=["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
        if (vbMatch) {
          const w = parseFloat(vbMatch[1]);
          const h = parseFloat(vbMatch[2]);
          if (w > 0 && h > 0) return { width: w, height: h };
        }
        const wMatch = svgText.match(/\bwidth=["']\s*([\d.]+)/i);
        const hMatch = svgText.match(/\bheight=["']\s*([\d.]+)/i);
        if (wMatch && hMatch) {
          const w = parseFloat(wMatch[1]);
          const h = parseFloat(hMatch[1]);
          if (w > 0 && h > 0) return { width: w, height: h };
        }
      }
      return null;
    }

    const bytes = decodeBase64Prefix(dataUrl, 65536);
    if (!bytes || bytes.length < 24) return null;

    // PNG signature: 89 50 4E 47 0D 0A 1A 0A -> IHDR width@16, height@20 (big endian)
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      const w = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
      const h = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];
      if (w > 0 && h > 0) return { width: w, height: h };
    }

    // GIF signature: GIF8
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
      const w = bytes[6] | (bytes[7] << 8);
      const h = bytes[8] | (bytes[9] << 8);
      if (w > 0 && h > 0) return { width: w, height: h };
    }

    // JPEG signature: FF D8
    if (bytes[0] === 0xff && bytes[1] === 0xd8) {
      let offset = 2;
      while (offset + 8 < bytes.length) {
        if (bytes[offset] !== 0xff) {
          offset++;
          continue;
        }
        const marker = bytes[offset + 1];
        // Skip padding FF bytes or standalone markers
        if (marker === 0xff) {
          offset++;
          continue;
        }
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
          offset += 2;
          continue;
        }
        // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          const h = (bytes[offset + 5] << 8) | bytes[offset + 6];
          const w = (bytes[offset + 7] << 8) | bytes[offset + 8];
          if (w > 0 && h > 0) return { width: w, height: h };
          break;
        }
        const segLen = (bytes[offset + 2] << 8) | bytes[offset + 3];
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }

    // WEBP signature: RIFF....WEBP
    if (
      bytes.length >= 30 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
      if (chunk === 'VP8X') {
        const w = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
        const h = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
        if (w > 0 && h > 0) return { width: w, height: h };
      } else if (chunk === 'VP8L') {
        const b1 = bytes[21];
        const b2 = bytes[22];
        const b3 = bytes[23];
        const b4 = bytes[24];
        const w = 1 + (((b2 & 0x3f) << 8) | b1);
        const h = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6));
        if (w > 0 && h > 0) return { width: w, height: h };
      } else if (chunk === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
        const w = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
        const h = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
        if (w > 0 && h > 0) return { width: w, height: h };
      }
    }
  } catch {
    // Ignore dimension parse errors
  }
  return null;
}

export function warmLogoCache(logoUrl?: string): Promise<CachedLogoEntry | null> {
  if (!logoUrl || typeof document === 'undefined') return Promise.resolve(null);
  const existing = logoRenderCache.get(logoUrl);
  if (existing) return Promise.resolve(existing);
  const inflight = logoWarmInflight.get(logoUrl);
  if (inflight) return inflight;

  const promise = new Promise<CachedLogoEntry | null>((resolve) => {
    try {
      const img = new Image();
      if (/^https?:\/\//i.test(logoUrl)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        try {
          const syncDims = logoUrl.startsWith('data:') ? extractImageDimensionsSync(logoUrl) : null;
          const natW = img.naturalWidth || img.width || syncDims?.width || 400;
          const natH = img.naturalHeight || img.height || syncDims?.height || 400;
          const maxDim = 720;
          const scale = Math.min(1, maxDim / Math.max(natW, natH));
          // For crisp small/SVG logos, upscale lightly so PDF print stays razor sharp
          const minTarget = Math.max(natW, natH) < 320 ? Math.min(3, 480 / Math.max(natW, natH)) : scale;
          const outW = Math.max(1, Math.round(natW * (Math.max(natW, natH) > maxDim ? scale : minTarget)));
          const outH = Math.max(1, Math.round(natH * (Math.max(natW, natH) > maxDim ? scale : minTarget)));

          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.clearRect(0, 0, outW, outH);
          ctx.drawImage(img, 0, 0, outW, outH);
          const pngDataUrl = canvas.toDataURL('image/png');
          const entry: CachedLogoEntry = { pngDataUrl, width: outW, height: outH };
          logoRenderCache.set(logoUrl, entry);
          resolve(entry);
        } catch {
          resolve(null);
        } finally {
          logoWarmInflight.delete(logoUrl);
        }
      };
      img.onerror = () => {
        logoWarmInflight.delete(logoUrl);
        resolve(null);
      };
      img.src = logoUrl;
    } catch {
      logoWarmInflight.delete(logoUrl);
      resolve(null);
    }
  });

  logoWarmInflight.set(logoUrl, promise);
  return promise;
}

export async function normalizeLogoImageFile(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  if (!rawDataUrl) return '';
  const warmed = await warmLogoCache(rawDataUrl);
  if (warmed?.pngDataUrl) {
    logoRenderCache.set(warmed.pngDataUrl, warmed);
    return warmed.pngDataUrl;
  }
  return rawDataUrl;
}

export interface BuildInvoicePdfParams {
  invoice: Invoice;
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl' | 'invoiceNotes'> &
    Partial<Pick<UserTenant, 'language'>>;
  customer?: Customer;
  qrCodeBase64?: string | null;
  showLogo?: boolean;
  language?: Language;
  isReceipt?: boolean;
  title?: string;
  footerLeft?: string;
  footerRight?: string;
}

function formatMoneyNum(val: number): string {
  return safeNum(val, 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

interface PdfInstallmentEntry {
  date: string;
  method: string;
  note?: string;
  amount: number;
}

function appendInstallmentsSection(params: {
  doc: jsPDF;
  startY: number;
  pageWidth: number;
  pageHeight: number;
  marginX: number;
  symbol: string;
  payments: PdfInstallmentEntry[];
  totalTarget: number;
  totalPaid: number;
  balanceDue: number;
  sectionTitle: string;
  amountColumnLabel: string;
  language?: Language;
  drawContinuationTopBar: () => void;
}): number {
  const {
    doc,
    startY,
    pageWidth,
    pageHeight,
    marginX,
    symbol,
    payments,
    totalPaid,
    balanceDue,
    sectionTitle,
    amountColumnLabel,
    language = 'en',
    drawContinuationTopBar,
  } = params;

  if (payments.length === 0) return startY;

  const lang = resolvePdfLanguage(language);
  const L = getPdfLabels(lang);
  const rightX = pageWidth - marginX;
  const contentWidth = pageWidth - marginX * 2;
  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const darkNeutral: [number, number, number] = [15, 23, 42];
  const bodyText: [number, number, number] = [51, 65, 85];
  const grayText: [number, number, number] = [100, 116, 139];
  const cardBg: [number, number, number] = [248, 250, 252];
  const borderGray: [number, number, number] = [226, 232, 240];

  let currentY = startY;
  if (currentY + 28 > pageHeight - 20) {
    doc.addPage();
    drawContinuationTopBar();
    currentY = 16;
  }

  // Section heading bar (clean split between left title and right totals so they never collide)
  const headingText = `${sectionTitle} (${payments.length})`;
  const summaryText = `${L.settledColon} ${symbol} ${formatMoneyNum(totalPaid)}  |  ${L.remainingDueColon} ${symbol} ${formatMoneyNum(balanceDue)}`;
  const titleMaxW = contentWidth * 0.54;
  const summaryMaxW = contentWidth * 0.44;
  const titleLines = wrapPdfLines(doc, headingText, titleMaxW, 8.2, 'bold');
  drawPdfLines(doc, titleLines, marginX, currentY + 4, {
    fontSize: 8.2,
    fontStyle: 'bold',
    color: brandNavy,
    lineHeightMm: 3.8,
  });
  drawPdfText(doc, summaryText, rightX, currentY + 4, {
    fontSize: 7.8,
    minFontSize: 6.4,
    fontStyle: 'bold',
    color: balanceDue <= 0.005 ? [5, 150, 105] : [217, 119, 6],
    align: 'right',
    maxWidthMm: summaryMaxW,
  });
  currentY += Math.max(6.5, titleLines.length * 3.8 + 2.5);

  const headerH = 8;
  const colIdxX = marginX + 3;
  const colDateX = marginX + 12;
  const colMethodX = marginX + 37;
  const colNoteX = marginX + 60;
  const colAmtX = rightX - 38;
  const colCumX = rightX - 3.5;
  const noteMaxW = Math.max(30, colAmtX - colNoteX - 27);

  const drawInstHeader = (y: number) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.roundedRect(marginX, y, contentWidth, headerH, 1.5, 1.5, 'F');
    const ty = y + 5.3;
    drawPdfText(doc, L.thIndex, colIdxX, ty, { fontSize: 7.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 8 });
    drawPdfText(doc, L.thDate, colDateX, ty, { fontSize: 7.2, minFontSize: 5.5, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 23 });
    drawPdfText(doc, L.thMethod, colMethodX, ty, { fontSize: 7.2, minFontSize: 5.5, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 21 });
    drawPdfText(doc, L.thRefNote, colNoteX, ty, { fontSize: 7.2, minFontSize: 5.5, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: noteMaxW });
    drawPdfText(doc, amountColumnLabel, colAmtX, ty, { fontSize: 7.2, minFontSize: 5.5, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 26 });
    drawPdfText(doc, L.thCumulativePaid, colCumX, ty, { fontSize: 7.2, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 32 });
  };

  drawInstHeader(currentY);
  currentY += headerH;

  let runningPaid = 0;
  payments.forEach((p, idx) => {
    const amt = Math.max(0, safeNum(p.amount, 0));
    runningPaid += amt;

    const noteStr = safeStr(p.note, `${L.installmentWord} #${idx + 1}`);
    const noteLines = wrapPdfLines(doc, noteStr, noteMaxW, 8, 'normal');
    const methodStr = translatePdfMethod(p.method, lang);
    const rowLineH = 3.7;
    const rowH = Math.max(8, 4.6 + Math.max(1, noteLines.length - 1) * rowLineH + 3.2);

    if (currentY + rowH > pageHeight - 20) {
      doc.addPage();
      drawContinuationTopBar();
      currentY = 16;
      drawInstHeader(currentY);
      currentY += headerH;
    }

    if (idx % 2 === 1) {
      doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
      doc.rect(marginX, currentY, contentWidth, rowH, 'F');
    }

    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.setLineWidth(0.2);
    doc.line(marginX, currentY + rowH, rightX, currentY + rowH);
    doc.line(marginX, currentY, marginX, currentY + rowH);
    doc.line(rightX, currentY, rightX, currentY + rowH);

    const ty = noteLines.length > 1 ? currentY + 4.7 : currentY + 5.2;
    drawPdfText(doc, String(idx + 1).padStart(2, '0'), colIdxX, ty, { fontSize: 7.8, color: grayText });
    drawPdfText(doc, safeStr(p.date, L.noDateLabel), colDateX, ty, { fontSize: 7.8, color: bodyText, maxWidthMm: 23, truncate: true });
    drawPdfText(doc, methodStr, colMethodX, ty, {
      fontSize: 7.4,
      minFontSize: 5.8,
      fontStyle: 'bold',
      color: brandIndigo,
      maxWidthMm: 21,
    });
    drawPdfLines(doc, noteLines, colNoteX, ty, {
      fontSize: 8,
      color: darkNeutral,
      lineHeightMm: rowLineH,
      maxWidthMm: noteMaxW,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(amt)}`, colAmtX, ty, {
      fontSize: 8.2,
      minFontSize: 6.4,
      fontStyle: 'bold',
      color: [5, 150, 105],
      align: 'right',
      maxWidthMm: 25,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(runningPaid)}`, colCumX, ty, {
      fontSize: 8,
      minFontSize: 6.4,
      fontStyle: 'bold',
      color: brandNavy,
      align: 'right',
      maxWidthMm: 31,
    });

    currentY += rowH;
  });

  return currentY;
}

interface UnifiedBrandHeaderMetaRow {
  label: string;
  value: string;
  color?: [number, number, number];
  fontSize?: number;
}

function renderUnifiedBrandHeader(params: {
  doc: jsPDF;
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl'> &
    Partial<Pick<UserTenant, 'language'>>;
  docTitle: string;
  metaRows: UnifiedBrandHeaderMetaRow[];
  marginX: number;
  metaW: number;
  titleFontSize?: number;
  qrCodeBase64?: string | null;
  showLogo?: boolean;
  language?: Language;
  topBarPrimaryH?: number;
  topBarAccentH?: number;
}): number {
  const {
    doc,
    tenant,
    docTitle,
    metaRows,
    marginX,
    metaW,
    titleFontSize = 14.5,
    qrCodeBase64,
    showLogo = true,
    language,
    topBarPrimaryH = 5.5,
    topBarAccentH = 1.5,
  } = params;

  const lang = resolvePdfLanguage(language || tenant.language);
  const L = getPdfLabels(lang);
  const pageWidth = doc.internal.pageSize.getWidth();
  const rightX = pageWidth - marginX;
  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const bodyText: [number, number, number] = [51, 65, 85];
  const grayText: [number, number, number] = [100, 116, 139];
  const cardBg: [number, number, number] = [248, 250, 252];
  const borderGray: [number, number, number] = [226, 232, 240];
  const cardBorder: [number, number, number] = [203, 213, 225];

  const companyName = safeStr(tenant.companyName, L.businessNameFallback).toUpperCase();
  const addressLine = safeStr(tenant.address, L.adminAddressFallback);
  const phonePart = `${L.phoneLabel}: ${safeStr(tenant.phone, L.naLabel)}`;
  const emailPart = tenant.email ? `${L.emailLabel}: ${safeStr(tenant.email)}` : '';
  const taxPart = tenant.taxNumber ? `${L.taxRefLabel}: ${tenant.taxNumber}` : '';

  const rawLogoUrl = showLogo ? safeStr(tenant.logoUrl, '') : '';
  if (rawLogoUrl) {
    void warmLogoCache(rawLogoUrl);
  }
  const cachedLogo = rawLogoUrl ? logoRenderCache.get(rawLogoUrl) : undefined;
  const hasLogo = Boolean(
    rawLogoUrl &&
      (cachedLogo || (rawLogoUrl.startsWith('data:image/') && !rawLogoUrl.toLowerCase().startsWith('data:image/svg')))
  );
  const hasQr = Boolean(qrCodeBase64 && qrCodeBase64.startsWith('data:image/'));

  const metaX = rightX - metaW;
  const qrCardW = 24.5;
  const qrCardH = 29.5;
  const qrCardX = metaX - qrCardW - 4;
  const qrCardY = 12.5;

  // Keep right-aligned document title strictly clear of both QR box and left company column
  const maxTitleWidth = hasQr ? metaW : Math.min(82, Math.max(metaW + 12, pageWidth - marginX * 2 - 96));
  const resolvedTitleSize = fitPdfFontSize(doc, docTitle, maxTitleWidth, titleFontSize, 8.2, 'bold');
  const resolvedTitleWidth = Math.min(maxTitleWidth, measurePdfTextWidthMm(doc, docTitle, resolvedTitleSize, 'bold'));
  const titleBaselineY = 17.5;
  const metaY = 22;

  // Compute dynamic height of metadata rows so long scope/ref strings wrap cleanly without overflowing
  const metaValueMaxW = Math.max(24, metaW - 25);
  const measuredMetaRows = metaRows.map((r) => {
    const valFont = r.fontSize || 7.8;
    const lines = wrapPdfLines(doc, safeStr(r.value, '-'), metaValueMaxW, valFont, 'bold', 2);
    const rowHeight = Math.max(7.2, 2.8 + lines.length * Math.max(3.2, valFont * 0.43) + 1.8);
    return { ...r, valFont, lines, rowHeight };
  });
  const metaH = Math.max(22, measuredMetaRows.reduce((s, r) => s + r.rowHeight, 0) + 1);

  const leftRightBoundary = Math.min(hasQr ? qrCardX - 4 : metaX - 5, rightX - resolvedTitleWidth - 5);

  let logoBoxW = 0;
  const logoBoxY = 13.5;
  const logoBoxH = 22;
  let drawW = 0;
  let drawH = 0;
  let logoImgData = '';
  let logoImgFmt: 'PNG' | 'JPEG' | 'WEBP' = 'PNG';

  if (hasLogo && rawLogoUrl) {
    logoImgData = cachedLogo ? cachedLogo.pngDataUrl : rawLogoUrl;
    logoImgFmt = cachedLogo ? 'PNG' : detectImageFormat(rawLogoUrl);
    const dims = cachedLogo ? { width: cachedLogo.width, height: cachedLogo.height } : extractImageDimensionsSync(rawLogoUrl);
    const aspect = dims && dims.width > 0 && dims.height > 0 ? dims.width / dims.height : 1.4;
    logoBoxW = Math.min(36, Math.max(22, Math.round((logoBoxH - 3) * aspect + 4)));
    const innerMaxW = logoBoxW - 3.6;
    const innerMaxH = logoBoxH - 3.6;
    drawW = innerMaxW;
    drawH = innerMaxH;
    if (dims && dims.width > 0 && dims.height > 0) {
      const scale = Math.min(innerMaxW / dims.width, innerMaxH / dims.height);
      drawW = dims.width * scale;
      drawH = dims.height * scale;
    }
  }

  const textStartX = hasLogo ? marginX + logoBoxW + 4.5 : marginX;
  const textMaxW = Math.max(40, leftRightBoundary - textStartX);
  const compFontSize = fitPdfFontSize(doc, companyName, textMaxW, hasLogo ? 11.5 : 14.8, hasLogo ? 9.5 : 11, 'bold');
  const compLines = wrapPdfLines(doc, companyName, textMaxW, compFontSize, 'bold', 2);
  const compLineH = Math.max(4.4, compFontSize * 0.42);
  const addrFontSize = hasLogo ? 8 : 8.4;
  const addrLines = wrapPdfLines(doc, addressLine, textMaxW, addrFontSize, 'normal', 3);
  const contactText = !hasLogo && emailPart ? `${phonePart}  |  ${emailPart}` : phonePart;
  const contactLines = wrapPdfLines(doc, contactText, textMaxW, addrFontSize, 'normal', 2);
  const emailLines = hasLogo && emailPart ? wrapPdfLines(doc, emailPart, textMaxW, addrFontSize, 'normal', 2) : [];
  const taxLines = taxPart ? wrapPdfLines(doc, taxPart, textMaxW, addrFontSize, 'bold', 2) : [];

  let leftCurY = hasLogo ? 16.8 : 18.2;
  leftCurY += compLines.length * compLineH + 1.2;
  leftCurY += addrLines.length * 3.8 + 0.8;
  leftCurY += contactLines.length * 3.8 + 0.6;
  if (emailLines.length > 0) leftCurY += emailLines.length * 3.8 + 0.6;
  if (taxLines.length > 0) leftCurY += taxLines.length * 3.8 + 0.6;

  const leftBottomY = Math.max(hasLogo ? logoBoxY + logoBoxH : 0, leftCurY);
  const rightBottomY = Math.max(metaY + metaH, hasQr ? qrCardY + qrCardH : 0);
  const headerBottomY = Math.max(49, leftBottomY + 3.2, rightBottomY + 4);

  // Top dual-tone executive strip + soft tinted header band
  doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
  doc.rect(-1, -1, pageWidth + 2, topBarPrimaryH + 1, 'F');
  doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
  doc.rect(-1, topBarPrimaryH, pageWidth + 2, topBarAccentH, 'F');

  const bandTopY = topBarPrimaryH + topBarAccentH;
  doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
  doc.rect(-1, bandTopY, pageWidth + 2, headerBottomY - bandTopY, 'F');
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.line(-1, headerBottomY, pageWidth + 1, headerBottomY);

  // Render Title
  drawPdfText(doc, docTitle, rightX, titleBaselineY, {
    fontSize: resolvedTitleSize,
    fontStyle: 'bold',
    color: brandNavy,
    align: 'right',
    maxWidthMm: maxTitleWidth,
    truncate: true,
  });

  // Render Metadata Card
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(metaX, metaY, metaW, metaH, 2, 2, 'FD');

  const metaLabelX = metaX + 3.5;
  const metaValueX = rightX - 3.5;
  let metaRowTopY = metaY + 0.5;
  measuredMetaRows.forEach((mr, idx) => {
    if (idx > 0) {
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(metaX + 2.5, metaRowTopY, rightX - 2.5, metaRowTopY);
    }
    const labelY = metaRowTopY + 4.8;
    drawPdfText(doc, mr.label, metaLabelX, labelY, {
      fontSize: 6.8,
      minFontSize: 5.4,
      fontStyle: 'bold',
      color: grayText,
      maxWidthMm: 22,
    });
    drawPdfLines(doc, mr.lines, metaValueX, labelY, {
      fontSize: mr.valFont,
      fontStyle: 'bold',
      color: mr.color || bodyText,
      align: 'right',
      maxWidthMm: metaValueMaxW,
      lineHeightMm: Math.max(3.2, mr.valFont * 0.43),
    });
    metaRowTopY += mr.rowHeight;
  });

  // Render Optional QR Card
  if (hasQr && qrCodeBase64) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
    doc.setLineWidth(0.35);
    doc.roundedRect(qrCardX, qrCardY, qrCardW, qrCardH, 2, 2, 'FD');
    try {
      doc.addImage(qrCodeBase64, 'PNG', qrCardX + 1.75, qrCardY + 1.75, 21, 21, undefined, 'FAST');
    } catch (e) {
      console.warn('Failed to add QR to PDF:', e);
    }
    drawPdfText(doc, L.scanToVerify, qrCardX + qrCardW / 2, qrCardY + 26.8, {
      fontSize: 5.5,
      minFontSize: 4.5,
      fontStyle: 'bold',
      color: grayText,
      align: 'center',
      maxWidthMm: qrCardW - 2,
    });
  }

  // Render Logo Box
  if (hasLogo && rawLogoUrl) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
    doc.setLineWidth(0.35);
    doc.roundedRect(marginX, logoBoxY, logoBoxW, logoBoxH, 2, 2, 'FD');
    try {
      doc.addImage(
        logoImgData,
        logoImgFmt,
        marginX + (logoBoxW - drawW) / 2,
        logoBoxY + (logoBoxH - drawH) / 2,
        drawW,
        drawH,
        undefined,
        'FAST'
      );
    } catch (e) {
      console.warn('Skipped invalid company logo in PDF:', e);
    }
  }

  // Render Left Company Details sequentially so lines NEVER overlap
  let drawLeftY = hasLogo ? 16.8 : 18.2;
  drawLeftY = drawPdfLines(doc, compLines, textStartX, drawLeftY, {
    fontSize: compFontSize,
    fontStyle: 'bold',
    color: brandNavy,
    maxWidthMm: textMaxW,
    lineHeightMm: compLineH,
  });
  drawLeftY += 1.2;

  drawLeftY = drawPdfLines(doc, addrLines, textStartX, drawLeftY, {
    fontSize: addrFontSize,
    color: bodyText,
    maxWidthMm: textMaxW,
    lineHeightMm: 3.8,
  });
  drawLeftY += 0.8;

  drawLeftY = drawPdfLines(doc, contactLines, textStartX, drawLeftY, {
    fontSize: addrFontSize,
    color: grayText,
    maxWidthMm: textMaxW,
    lineHeightMm: 3.8,
  });
  drawLeftY += 0.6;

  if (emailLines.length > 0) {
    drawLeftY = drawPdfLines(doc, emailLines, textStartX, drawLeftY, {
      fontSize: addrFontSize,
      color: grayText,
      maxWidthMm: textMaxW,
      lineHeightMm: 3.8,
    });
    drawLeftY += 0.6;
  }

  if (taxLines.length > 0) {
    drawPdfLines(doc, taxLines, textStartX, drawLeftY, {
      fontSize: addrFontSize,
      fontStyle: 'bold',
      color: brandIndigo,
      maxWidthMm: textMaxW,
      lineHeightMm: 3.8,
    });
  }

  return headerBottomY + 5;
}

export function buildInvoicePdfDoc(params: BuildInvoicePdfParams): jsPDF {
  const {
    invoice: inv,
    tenant,
    customer,
    qrCodeBase64,
    showLogo = true,
    language,
    isReceipt = false,
    title,
    footerLeft,
    footerRight,
  } = params;

  const lang = resolvePdfLanguage(language || tenant.language);
  const L = getPdfLabels(lang);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;
  const rightX = pageWidth - marginX;
  const contentWidth = pageWidth - marginX * 2;

  const symbol = getPdfCurrencySymbol(tenant.currency);
  const brandNavy: [number, number, number] = [30, 27, 75];     // Deep Indigo-Navy #1E1B4B
  const brandIndigo: [number, number, number] = [79, 70, 229];  // Vibrant Indigo #4F46E5
  const softIndigoBg: [number, number, number] = [238, 242, 255]; // Indigo 50 #EEF2FF
  const darkNeutral: [number, number, number] = [15, 23, 42];   // Slate 900 #0F172A
  const bodyText: [number, number, number] = [51, 65, 85];      // Slate 700 #334155
  const grayText: [number, number, number] = [100, 116, 139];   // Slate 500 #64748B
  const cardBg: [number, number, number] = [248, 250, 252];     // Slate 50 #F8FAFC
  const borderGray: [number, number, number] = [226, 232, 240]; // Slate 200 #E2E8F0
  const cardBorder: [number, number, number] = [203, 213, 225]; // Slate 300 #CBD5E1

  const drawTopBrandBar = (primaryH = 5.5, accentH = 1.5) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, -1, pageWidth + 2, primaryH + 1, 'F');
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, primaryH, pageWidth + 2, accentH, 'F');
  };

  const taxRateVal = safeNum(inv.taxRate, 0);
  const taxAmtVal = safeNum(inv.taxAmount, 0);
  const resolvedTitle = title
    ? title
    : isReceipt
    ? taxAmtVal > 0
      ? L.taxReceiptTitle
      : L.receiptTitle
    : taxAmtVal > 0
    ? L.taxInvoiceTitle
    : L.invoiceTitle;
  const resolvedFooterLeftBase = footerLeft || (isReceipt ? L.receiptFooterLeft : L.invoiceFooterLeft);
  const resolvedFooterRight = footerRight || (isReceipt ? L.receiptFooterRight : L.invoiceFooterRight);
  const invNoStr = safeStr(inv.invoiceNumber, 'INV');
  const issueDateStr = safeStr(inv.date, new Date().toISOString().split('T')[0]);
  const dueDateStr = inv.dueDate ? safeStr(inv.dueDate) : '';

  const afterHeaderY = renderUnifiedBrandHeader({
    doc,
    tenant,
    docTitle: resolvedTitle,
    metaRows: [
      { label: L.invoiceNumberLabel, value: invNoStr, color: brandNavy, fontSize: 8.3 },
      { label: L.issueDateLabel, value: issueDateStr, color: bodyText, fontSize: 7.8 },
      dueDateStr
        ? { label: L.dueDateLabel, value: dueDateStr, color: bodyText, fontSize: 7.8 }
        : { label: L.currencyLabel, value: safeStr(tenant.currency, 'USD').toUpperCase(), color: brandIndigo, fontSize: 7.8 },
    ],
    marginX,
    metaW: 58,
    titleFontSize: 15,
    qrCodeBase64,
    showLogo,
    language: lang,
  });

  // Structured Two-Card Info Band: Billed To + Payment Status (dynamically measured so nothing overlaps)
  const billX = marginX;
  const billY = afterHeaderY;
  const billW = 112;
  const billTextMaxW = billW - 10;

  const billedName = safeStr(customer?.name || inv.customerName, L.walkInCustomer);
  const customerPhoneLine = customer?.phone ? `${L.phoneLabel}: ${customer.phone}` : '';
  const customerEmailLine = customer?.email ? `${L.emailLabel}: ${customer.email}` : '';
  const customerAddressText = customer?.address ? `${L.addrColon} ${customer.address}` : '';
  const fallbackSubline = !customer
    ? (inv.customerId === 'walk-in'
      ? L.counterWalkIn
      : inv.customerId === 'manual'
        ? L.directTemporaryCustomer
        : L.clientAccount)
    : '';

  const nameFont = fitPdfFontSize(doc, billedName, billTextMaxW, 11.2, 9.2, 'bold');
  const billedNameLines = wrapPdfLines(doc, billedName, billTextMaxW, nameFont, 'bold', 2);
  const phoneLines = customerPhoneLine ? wrapPdfLines(doc, customerPhoneLine, billTextMaxW, 8.3, 'normal', 2) : [];
  const emailLines = customerEmailLine ? wrapPdfLines(doc, customerEmailLine, billTextMaxW, 8.3, 'normal', 2) : [];
  const addressLines = customerAddressText ? wrapPdfLines(doc, customerAddressText, billTextMaxW, 8.3, 'normal', 3) : [];
  const subLines = !addressLines.length && fallbackSubline ? wrapPdfLines(doc, fallbackSubline, billTextMaxW, 8.3, 'normal', 2) : [];

  let billContentH = 11.5 + billedNameLines.length * 4.7 + 1;
  if (phoneLines.length) billContentH += phoneLines.length * 4.3 + 0.5;
  if (emailLines.length) billContentH += emailLines.length * 4.3 + 0.5;
  if (addressLines.length) billContentH += addressLines.length * 4.3 + 0.5;
  if (subLines.length) billContentH += subLines.length * 4.3 + 0.5;
  billContentH += 2.5;

  // Right Card: Payment Status Pill Card
  const isNormalInvoice = inv.status === 'normal';
  const totalVal = safeNum(inv.total, 0);
  const amtPaid = isNormalInvoice ? 0 : (inv.amountPaid !== undefined ? safeNum(inv.amountPaid, 0) : (inv.status === 'paid' ? totalVal : 0));
  const balDue = isNormalInvoice ? 0 : (inv.balanceDue !== undefined ? safeNum(inv.balanceDue, 0) : (inv.status === 'paid' ? 0 : Math.max(0, totalVal - amtPaid)));

  let statusLabel = L.statusUnpaid;
  let statusFill: [number, number, number] = [254, 242, 242];
  let statusBorder: [number, number, number] = [254, 202, 202];
  let pillBg: [number, number, number] = [225, 29, 72];
  let statusHeadline = `${L.balanceDueColon} ${symbol} ${formatMoneyNum(balDue)}`;

  if (isNormalInvoice) {
    statusLabel = L.statusStandardInvoice;
    statusFill = [248, 250, 252];
    statusBorder = [203, 213, 225];
    pillBg = [71, 85, 105];
    statusHeadline = `${L.totalColon} ${symbol} ${formatMoneyNum(totalVal)}`;
  } else if (inv.status === 'paid') {
    statusLabel = L.statusPaidFull;
    statusFill = [236, 253, 245];
    statusBorder = [167, 243, 208];
    pillBg = [5, 150, 105];
    statusHeadline = `${L.settledColon} ${symbol} ${formatMoneyNum(amtPaid || totalVal)}`;
  } else if (amtPaid > 0) {
    statusLabel = L.statusPartiallyPaid;
    statusFill = [255, 251, 235];
    statusBorder = [253, 230, 138];
    pillBg = [217, 119, 6];
    statusHeadline = `${L.balanceDueColon} ${symbol} ${formatMoneyNum(balDue)}`;
  } else if (inv.paymentMethod === 'credit') {
    statusLabel = L.methodCredit;
    statusFill = [254, 242, 242];
    statusBorder = [254, 202, 202];
    pillBg = [220, 38, 38];
    statusHeadline = `${L.balanceDueColon} ${symbol} ${formatMoneyNum(balDue)}`;
  } else if (inv.status === 'overdue') {
    statusLabel = L.statusOverdue;
    statusFill = [254, 242, 242];
    statusBorder = [254, 202, 202];
    pillBg = [220, 38, 38];
    statusHeadline = `${L.balanceDueColon} ${symbol} ${formatMoneyNum(balDue)}`;
  }

  const statX = billX + billW + 5;
  const statW = rightX - statX;
  const statY = billY;
  const statInnerMaxW = statW - 10;

  const methodText = inv.paymentMethod
    ? `${L.methodColon} ${translatePdfMethod(inv.paymentMethod, lang)}${!isNormalInvoice && amtPaid > 0 && balDue > 0.005 ? ` (${L.paidShort} ${symbol} ${formatMoneyNum(amtPaid)})` : ''}`
    : isNormalInvoice
      ? L.standardRecordLabel
      : '';
  const statHeadlineLines = wrapPdfLines(doc, statusHeadline, statInnerMaxW, 8.8, 'bold', 2);
  const statMethodLines = methodText ? wrapPdfLines(doc, methodText, statInnerMaxW, 7.6, 'normal', 2) : [];
  const statContentH = 18.5 + statHeadlineLines.length * 4.2 + statMethodLines.length * 3.8 + 2.5;

  const infoCardH = Math.max(30, billContentH, statContentH);

  // Left Card: Billed To with Indigo Accent Stripe
  doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(billX, billY, billW, infoCardH, 2, 2, 'FD');
  doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
  doc.rect(billX, billY + 2, 1.3, infoCardH - 4, 'F');

  drawPdfText(doc, L.billedToLabel, billX + 5, billY + 6, {
    fontSize: 7.5,
    fontStyle: 'bold',
    color: brandIndigo,
    maxWidthMm: billTextMaxW,
    truncate: true,
  });
  let billCurY = drawPdfLines(doc, billedNameLines, billX + 5, billY + 11.5, {
    fontSize: nameFont,
    fontStyle: 'bold',
    color: darkNeutral,
    maxWidthMm: billTextMaxW,
    lineHeightMm: 4.7,
  });
  billCurY += 0.8;

  if (phoneLines.length) {
    billCurY = drawPdfLines(doc, phoneLines, billX + 5, billCurY, { fontSize: 8.3, color: bodyText, maxWidthMm: billTextMaxW, lineHeightMm: 4.3 });
    billCurY += 0.4;
  }
  if (emailLines.length) {
    billCurY = drawPdfLines(doc, emailLines, billX + 5, billCurY, { fontSize: 8.3, color: bodyText, maxWidthMm: billTextMaxW, lineHeightMm: 4.3 });
    billCurY += 0.4;
  }
  if (addressLines.length) {
    drawPdfLines(doc, addressLines, billX + 5, billCurY, { fontSize: 8.3, color: bodyText, maxWidthMm: billTextMaxW, lineHeightMm: 4.3 });
  } else if (subLines.length) {
    drawPdfLines(doc, subLines, billX + 5, billCurY, { fontSize: 8.3, color: grayText, maxWidthMm: billTextMaxW, lineHeightMm: 4.3 });
  }

  // Right Card: Payment Status
  doc.setFillColor(statusFill[0], statusFill[1], statusFill[2]);
  doc.setDrawColor(statusBorder[0], statusBorder[1], statusBorder[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(statX, statY, statW, infoCardH, 2, 2, 'FD');

  drawPdfText(doc, L.paymentStatusLabel, statX + 5, statY + 6, {
    fontSize: 7.5,
    fontStyle: 'bold',
    color: grayText,
    maxWidthMm: statInnerMaxW,
    truncate: true,
  });

  const pillW = Math.min(statInnerMaxW, Math.max(32, measurePdfTextWidthMm(doc, statusLabel, 7.5, 'bold') + 10));
  const pillH = 6.5;
  const pillY = statY + 8.6;
  doc.setFillColor(pillBg[0], pillBg[1], pillBg[2]);
  doc.roundedRect(statX + 5, pillY, pillW, pillH, 1.5, 1.5, 'F');
  drawPdfText(doc, statusLabel, statX + 5 + pillW / 2, pillY + 4.4, {
    fontSize: 7.5,
    minFontSize: 5.8,
    fontStyle: 'bold',
    color: [255, 255, 255],
    align: 'center',
    maxWidthMm: pillW - 3,
  });

  let statCurY = drawPdfLines(doc, statHeadlineLines, statX + 5, pillY + 11.2, {
    fontSize: 8.8,
    fontStyle: 'bold',
    color: darkNeutral,
    maxWidthMm: statInnerMaxW,
    lineHeightMm: 4.2,
  });
  if (statMethodLines.length) {
    drawPdfLines(doc, statMethodLines, statX + 5, statCurY + 0.4, {
      fontSize: 7.6,
      color: bodyText,
      maxWidthMm: statInnerMaxW,
      lineHeightMm: 3.8,
    });
  }

  // Executive Line-Items Table
  let currentY = billY + infoCardH + 7;
  const colIndexX = marginX + 3.5;
  const colDescX = marginX + 13;
  const colQtyX = pageWidth - 88;
  const colPriceX = pageWidth - 52;
  const colTotalX = rightX - 3.5;
  const descMaxW = Math.max(55, colQtyX - colDescX - 18);
  const headerH = 9;

  const drawTableHeader = (y: number) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.roundedRect(marginX, y, contentWidth, headerH, 1.5, 1.5, 'F');
    const textY = y + 5.8;
    drawPdfText(doc, L.thIndex, colIndexX, textY, { fontSize: 8, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 8 });
    drawPdfText(doc, L.thDescParticulars, colDescX, textY, { fontSize: 8, minFontSize: 6.0, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: descMaxW });
    drawPdfText(doc, L.thQty, colQtyX, textY, { fontSize: 8, minFontSize: 5.8, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 16 });
    drawPdfText(doc, L.thUnitPrice, colPriceX, textY, { fontSize: 8, minFontSize: 5.8, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 32 });
    drawPdfText(doc, L.thLineTotal, colTotalX, textY, { fontSize: 8, minFontSize: 5.8, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 30 });
  };

  drawTableHeader(currentY);
  currentY += headerH;

  const items = Array.isArray(inv.items) && inv.items.length > 0
    ? inv.items
    : [{ productId: 'summary', productName: L.saleInvoiceParticulars, quantity: 1, price: totalVal, total: totalVal }];

  items.forEach((item, index) => {
    const descStr = safeStr(item.productName, L.saleInvoiceParticulars);
    const wrappedDesc = wrapPdfLines(doc, descStr, descMaxW, 8.8, 'bold');
    const lineH = 4.1;
    const itemRowH = Math.max(8.8, 4.9 + Math.max(1, wrappedDesc.length - 1) * lineH + 3.4);

    if (currentY + itemRowH > pageHeight - 36) {
      doc.addPage();
      drawTopBrandBar(5, 1);
      currentY = 16;
      drawTableHeader(currentY);
      currentY += headerH;
    }

    if (index % 2 === 1) {
      doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
      doc.rect(marginX, currentY, contentWidth, itemRowH, 'F');
    }

    // Crisp table row framing
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.setLineWidth(0.25);
    doc.line(marginX, currentY + itemRowH, rightX, currentY + itemRowH);
    doc.line(marginX, currentY, marginX, currentY + itemRowH);
    doc.line(rightX, currentY, rightX, currentY + itemRowH);

    const qty = safeNum(item.quantity, 1);
    const unitPrice = safeNum(item.price, 0);
    const rowTotal = item.total !== undefined ? safeNum(item.total, qty * unitPrice) : qty * unitPrice;
    const textY = wrappedDesc.length > 1 ? currentY + 5.1 : currentY + 5.6;

    drawPdfText(doc, String(index + 1).padStart(2, '0'), colIndexX, textY, { fontSize: 8.5, color: grayText });
    drawPdfLines(doc, wrappedDesc, colDescX, textY, {
      fontSize: 8.8,
      fontStyle: 'bold',
      color: darkNeutral,
      maxWidthMm: descMaxW,
      lineHeightMm: lineH,
    });
    drawPdfText(doc, String(qty), colQtyX, textY, { fontSize: 8.8, minFontSize: 6.5, color: bodyText, align: 'right', maxWidthMm: 14 });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(unitPrice)}`, colPriceX, textY, { fontSize: 8.8, minFontSize: 6.5, color: bodyText, align: 'right', maxWidthMm: 32 });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(rowTotal)}`, colTotalX, textY, {
      fontSize: 8.8,
      minFontSize: 6.5,
      fontStyle: 'bold',
      color: darkNeutral,
      align: 'right',
      maxWidthMm: 30,
    });

    currentY += itemRowH;
  });

  // Summary Breakdown + Notes Section (fully dynamic notes height so nothing clips or overlaps)
  const subtotalVal = safeNum(inv.subtotal, totalVal);
  const discountVal = safeNum(inv.discount, 0);

  let sumCardH = 22;
  if (taxAmtVal > 0) sumCardH += 6;
  if (discountVal > 0) sumCardH += 6;
  if (!isNormalInvoice) sumCardH += 13.5;

  const sumW = 80;
  const sumX = rightX - sumW;
  const sumLabelX = sumX + 4.5;
  const sumValueX = rightX - 4.5;

  const notesX = marginX;
  const notesW = sumX - marginX - 6;
  const remarks = safeStr(inv.notes || tenant.invoiceNotes, L.defaultInvoiceRemarks);
  const wrappedNotes = wrapPdfLines(doc, remarks, notesW - 10, 8.2, 'normal');
  const notesLineH = 4.0;
  const notesBoxH = Math.max(sumCardH, 13.5 + wrappedNotes.length * notesLineH + 7);

  const blockNeedH = Math.max(sumCardH, notesBoxH) + 10;
  if (currentY + blockNeedH > pageHeight - 20) {
    doc.addPage();
    drawTopBrandBar(5, 1);
    currentY = 16;
  } else {
    currentY += 7;
  }

  const sectionY = currentY;

  // Draw Left Card: Notes & Terms
  doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(notesX, sectionY, notesW, notesBoxH, 2, 2, 'FD');

  drawPdfText(doc, L.notesTermsLabel, notesX + 5, sectionY + 6, {
    fontSize: 7.5,
    fontStyle: 'bold',
    color: brandIndigo,
    maxWidthMm: notesW - 10,
    truncate: true,
  });
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.2);
  doc.line(notesX + 5, sectionY + 8.5, notesX + notesW - 5, sectionY + 8.5);

  drawPdfLines(doc, wrappedNotes, notesX + 5, sectionY + 13.5, {
    fontSize: 8.2,
    color: bodyText,
    maxWidthMm: notesW - 10,
    lineHeightMm: notesLineH,
  });

  drawPdfText(doc, L.authorizedElectronicInvoice, notesX + 5, sectionY + notesBoxH - 3.5, {
    fontSize: 6.8,
    color: [148, 163, 184],
    maxWidthMm: notesW - 10,
    truncate: true,
  });

  // Draw Right Card: Financial Summary Box
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(sumX, sectionY, sumW, sumCardH, 2, 2, 'FD');

  let sumCurY = sectionY + 6.5;
  drawPdfText(doc, L.subtotalLabel, sumLabelX, sumCurY, { fontSize: 8.8, minFontSize: 6.5, color: grayText, maxWidthMm: 34 });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(subtotalVal)}`, sumValueX, sumCurY, { fontSize: 8.8, minFontSize: 6.5, fontStyle: 'bold', color: bodyText, align: 'right', maxWidthMm: 38 });
  sumCurY += 6;

  if (taxAmtVal > 0) {
    drawPdfText(doc, `${L.taxLabel} (${taxRateVal}%)`, sumLabelX, sumCurY, { fontSize: 8.8, minFontSize: 6.5, color: grayText, maxWidthMm: 34 });
    drawPdfText(doc, `+ ${symbol} ${formatMoneyNum(taxAmtVal)}`, sumValueX, sumCurY, { fontSize: 8.8, minFontSize: 6.5, color: bodyText, align: 'right', maxWidthMm: 38 });
    sumCurY += 6;
  }

  if (discountVal > 0) {
    drawPdfText(doc, L.discountLabel, sumLabelX, sumCurY, { fontSize: 8.8, minFontSize: 6.5, color: [220, 38, 38], maxWidthMm: 34 });
    drawPdfText(doc, `- ${symbol} ${formatMoneyNum(discountVal)}`, sumValueX, sumCurY, { fontSize: 8.8, minFontSize: 6.5, color: [220, 38, 38], align: 'right', maxWidthMm: 38 });
    sumCurY += 6;
  }

  // Highlighted Total Payable Strip
  const totalBandY = sumCurY - 2.5;
  doc.setFillColor(softIndigoBg[0], softIndigoBg[1], softIndigoBg[2]);
  doc.rect(sumX + 0.5, totalBandY, sumW - 1, 9, 'F');
  doc.setDrawColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
  doc.setLineWidth(0.4);
  doc.line(sumX + 0.5, totalBandY, rightX - 0.5, totalBandY);

  drawPdfText(doc, L.totalPayableLabel, sumLabelX, totalBandY + 5.8, { fontSize: 9, minFontSize: 6.2, fontStyle: 'bold', color: brandNavy, maxWidthMm: 34 });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(totalVal)}`, sumValueX, totalBandY + 5.8, {
    fontSize: 10.2,
    minFontSize: 7.2,
    fontStyle: 'bold',
    color: brandNavy,
    align: 'right',
    maxWidthMm: 38,
  });

  if (!isNormalInvoice) {
    let postY = totalBandY + 13.5;
    drawPdfText(doc, L.amountPaidLabel, sumLabelX, postY, { fontSize: 8.8, minFontSize: 6.5, color: grayText, maxWidthMm: 34 });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(amtPaid)}`, sumValueX, postY, {
      fontSize: 8.8,
      minFontSize: 6.5,
      fontStyle: 'bold',
      color: [5, 150, 105],
      align: 'right',
      maxWidthMm: 38,
    });

    postY += 6;
    const balColor: [number, number, number] = balDue <= 0.005 ? [5, 150, 105] : [220, 38, 38];
    drawPdfText(doc, L.balanceDueTitleLabel, sumLabelX, postY, { fontSize: 9, minFontSize: 6.5, fontStyle: 'bold', color: balColor, maxWidthMm: 34 });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(balDue)}`, sumValueX, postY, {
      fontSize: 9.4,
      minFontSize: 6.8,
      fontStyle: 'bold',
      color: balColor,
      align: 'right',
      maxWidthMm: 38,
    });
  }

  // Append Payment Installments & Receipts Schedule ONLY for partial-payment invoices (never for full payment)
  const isPartialInvoice = !isNormalInvoice && inv.status !== 'paid' && amtPaid > 0 && balDue > 0.005;
  if (isPartialInvoice) {
    const rawHistory = Array.isArray(inv.paymentHistory) ? inv.paymentHistory : [];
    const instEntries: PdfInstallmentEntry[] =
      rawHistory.length > 0
        ? rawHistory.map((h) => ({
            date: safeStr(h.date, issueDateStr),
            method: safeStr(h.method, inv.paymentMethod || 'cash'),
            note: h.note || L.partialPaymentReceived,
            amount: safeNum(h.amount, 0),
          }))
        : [
            {
              date: issueDateStr,
              method: safeStr(inv.paymentMethod, 'cash'),
              note: L.initialPartialPayment,
              amount: amtPaid,
            },
          ];

    if (instEntries.length > 0) {
      const afterCardsY = Math.max(sectionY + notesBoxH, sectionY + sumCardH) + 8;
      appendInstallmentsSection({
        doc,
        startY: afterCardsY,
        pageWidth,
        pageHeight,
        marginX,
        symbol,
        payments: instEntries,
        totalTarget: totalVal,
        totalPaid: amtPaid,
        balanceDue: balDue,
        sectionTitle: L.paymentInstallmentsTitle,
        amountColumnLabel: L.thReceived,
        language: lang,
        drawContinuationTopBar: () => drawTopBrandBar(5, 1),
      });
    }
  }

  // Stamp symmetrical executive footer & bottom brand bar across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageHeight - 14.5, rightX, pageHeight - 14.5);

    const pageFooterLeft = `${L.pageLabel} ${p} ${L.ofLabel} ${totalPages} | ${resolvedFooterLeftBase}`;
    const footerY = pageHeight - 9.5;
    drawPdfText(doc, pageFooterLeft, marginX, footerY, { fontSize: 7.2, color: [148, 163, 184], maxWidthMm: contentWidth * 0.54, truncate: true });
    drawPdfText(doc, resolvedFooterRight, rightX, footerY, { fontSize: 7.2, color: [148, 163, 184], align: 'right', maxWidthMm: contentWidth * 0.44, truncate: true });

    // Bottom edge-to-edge accent + navy band
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, pageHeight - 2.6, pageWidth + 2, 0.9, 'F');
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, pageHeight - 1.7, pageWidth + 2, 2.7, 'F');
  }

  return doc;
}

export function getPurchasePaymentAmounts(purchase: PurchaseRecord): {
  totalCost: number;
  amountPaid: number;
  balanceDue: number;
} {
  const totalCost = Math.max(0, safeNum(purchase.totalCost, safeNum(purchase.quantity, 0) * safeNum(purchase.unitCost, 0)));
  let amountPaid = 0;

  if (purchase.paymentStatus === 'paid') {
    amountPaid = purchase.amountPaid !== undefined ? Math.min(totalCost, Math.max(0, safeNum(purchase.amountPaid, totalCost))) : totalCost;
    if (amountPaid <= 0 && totalCost > 0) amountPaid = totalCost;
  } else if (purchase.paymentStatus === 'partial') {
    amountPaid = Math.min(totalCost, Math.max(0, safeNum(purchase.amountPaid, 0)));
  } else {
    amountPaid = purchase.amountPaid !== undefined ? Math.min(totalCost, Math.max(0, safeNum(purchase.amountPaid, 0))) : 0;
  }

  const balanceDue = Math.max(0, totalCost - amountPaid);
  return { totalCost, amountPaid, balanceDue };
}

export interface BuildPurchasePdfParams {
  purchase: PurchaseRecord;
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl'> &
    Partial<Pick<UserTenant, 'language'>>;
  showLogo?: boolean;
  language?: Language;
  footerLeft?: string;
  footerRight?: string;
}

export function buildPurchasePdfDoc(params: BuildPurchasePdfParams): jsPDF {
  const {
    purchase: pur,
    tenant,
    showLogo = true,
    language,
    footerLeft,
    footerRight,
  } = params;

  const lang = resolvePdfLanguage(language || tenant.language);
  const L = getPdfLabels(lang);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;
  const rightX = pageWidth - marginX;
  const contentWidth = pageWidth - marginX * 2;

  const symbol = getPdfCurrencySymbol(tenant.currency);
  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const softIndigoBg: [number, number, number] = [238, 242, 255];
  const darkNeutral: [number, number, number] = [15, 23, 42];
  const bodyText: [number, number, number] = [51, 65, 85];
  const grayText: [number, number, number] = [100, 116, 139];
  const cardBg: [number, number, number] = [248, 250, 252];
  const borderGray: [number, number, number] = [226, 232, 240];
  const cardBorder: [number, number, number] = [203, 213, 225];

  const drawTopBrandBar = (primaryH = 5.5, accentH = 1.5) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, -1, pageWidth + 2, primaryH + 1, 'F');
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, primaryH, pageWidth + 2, accentH, 'F');
  };

  const purCode = `PUR-${safeStr(pur.id, '00000').replace(/^pur-/i, '').substring(0, 8).toUpperCase()}`;
  const purDate = safeStr(pur.date, new Date().toISOString().split('T')[0]);

  const afterHeaderY = renderUnifiedBrandHeader({
    doc,
    tenant,
    docTitle: L.purchaseDetailsTitle,
    metaRows: [
      { label: L.purchaseNumLabel, value: purCode, color: brandNavy, fontSize: 8.3 },
      { label: L.dateLabel, value: purDate, color: bodyText, fontSize: 7.8 },
      { label: L.currencyLabel, value: safeStr(tenant.currency, 'USD').toUpperCase(), color: brandIndigo, fontSize: 7.8 },
    ],
    marginX,
    metaW: 60,
    titleFontSize: 15,
    showLogo,
    language: lang,
  });

  // Two-Card Info Band: Supplier Details & Payment Status (dynamic height)
  const infoY = afterHeaderY;
  const supW = 110;
  const supTextMaxW = supW - 10;

  const supName = safeStr(pur.supplierName, L.wholesaleSupplier);
  const supNameFont = fitPdfFontSize(doc, supName, supTextMaxW, 11.5, 9.2, 'bold');
  const supNameLines = wrapPdfLines(doc, supName, supTextMaxW, supNameFont, 'bold', 2);
  const supPhoneLines = pur.supplierPhone ? wrapPdfLines(doc, `${L.phoneLabel}: ${pur.supplierPhone}`, supTextMaxW, 8.3, 'normal', 2) : [];
  const supSkuText = pur.sku ? `${L.catalogSkuLinked}: ${pur.sku}` : L.directInventoryAcq;
  const supSkuLines = wrapPdfLines(doc, supSkuText, supTextMaxW, 8.2, 'normal', 2);

  let supContentH = 12 + supNameLines.length * 4.7 + 0.8;
  if (supPhoneLines.length) supContentH += supPhoneLines.length * 4.2 + 0.5;
  supContentH += supSkuLines.length * 4.2 + 2.5;

  // Payment Status Card measurement
  const { totalCost, amountPaid, balanceDue } = getPurchasePaymentAmounts(pur);
  let statusLabel = L.statusUnpaidDue;
  let statusFill: [number, number, number] = [254, 242, 242];
  let statusBorder: [number, number, number] = [254, 202, 202];
  let pillBg: [number, number, number] = [225, 29, 72];
  let statusHeadline = `${L.balanceDueColon} ${symbol} ${formatMoneyNum(balanceDue)}`;

  if (pur.paymentStatus === 'paid') {
    statusLabel = L.statusPaidFull;
    statusFill = [236, 253, 245];
    statusBorder = [167, 243, 208];
    pillBg = [5, 150, 105];
    statusHeadline = `${L.settledColon} ${symbol} ${formatMoneyNum(amountPaid)}`;
  } else if (pur.paymentStatus === 'partial') {
    statusLabel = L.statusPartiallyPaid;
    statusFill = [255, 251, 235];
    statusBorder = [253, 230, 138];
    pillBg = [217, 119, 6];
    statusHeadline = `${L.balanceDueColon} ${symbol} ${formatMoneyNum(balanceDue)}`;
  } else if (pur.paymentStatus === 'pending') {
    statusLabel = L.statusPendingSettlement;
    statusFill = [255, 251, 235];
    statusBorder = [253, 230, 138];
    pillBg = [217, 119, 6];
    statusHeadline = `${L.pendingColon} ${symbol} ${formatMoneyNum(balanceDue)}`;
  }

  const statX = marginX + supW + 5;
  const statW = rightX - statX;
  const statInnerMaxW = statW - 10;
  const translatedMethod = translatePdfMethod(pur.paymentMethod, lang);
  const purMethodLine = `${L.methodColon} ${translatedMethod}${pur.paymentStatus === 'partial' ? ` (${L.paidShort} ${symbol} ${formatMoneyNum(amountPaid)})` : ''}`;
  const statHeadLines = wrapPdfLines(doc, statusHeadline, statInnerMaxW, 8.8, 'bold', 2);
  const statMethodLines = wrapPdfLines(doc, purMethodLine, statInnerMaxW, 7.6, 'normal', 2);
  const statContentH = 18.5 + statHeadLines.length * 4.2 + statMethodLines.length * 3.8 + 2.5;

  const infoCardH = Math.max(31, supContentH, statContentH);

  doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, infoY, supW, infoCardH, 2, 2, 'FD');
  doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
  doc.rect(marginX, infoY + 2, 1.3, infoCardH - 4, 'F');

  drawPdfText(doc, L.supplierVendorLabel, marginX + 5, infoY + 6.5, {
    fontSize: 7.5,
    fontStyle: 'bold',
    color: brandIndigo,
    maxWidthMm: supTextMaxW,
    truncate: true,
  });
  let supCurY = drawPdfLines(doc, supNameLines, marginX + 5, infoY + 12, {
    fontSize: supNameFont,
    fontStyle: 'bold',
    color: darkNeutral,
    maxWidthMm: supTextMaxW,
    lineHeightMm: 4.7,
  });
  supCurY += 0.8;
  if (supPhoneLines.length) {
    supCurY = drawPdfLines(doc, supPhoneLines, marginX + 5, supCurY, { fontSize: 8.3, color: bodyText, maxWidthMm: supTextMaxW, lineHeightMm: 4.2 });
    supCurY += 0.4;
  }
  drawPdfLines(doc, supSkuLines, marginX + 5, supCurY, { fontSize: 8.2, color: grayText, maxWidthMm: supTextMaxW, lineHeightMm: 4.2 });

  doc.setFillColor(statusFill[0], statusFill[1], statusFill[2]);
  doc.setDrawColor(statusBorder[0], statusBorder[1], statusBorder[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(statX, infoY, statW, infoCardH, 2, 2, 'FD');

  drawPdfText(doc, L.settlementStatusLabel, statX + 5, infoY + 6.5, {
    fontSize: 7.5,
    fontStyle: 'bold',
    color: grayText,
    maxWidthMm: statInnerMaxW,
    truncate: true,
  });

  const pillW = Math.min(statInnerMaxW, Math.max(34, measurePdfTextWidthMm(doc, statusLabel, 7.5, 'bold') + 10));
  const pillY = infoY + 9;
  doc.setFillColor(pillBg[0], pillBg[1], pillBg[2]);
  doc.roundedRect(statX + 5, pillY, pillW, 6.5, 1.5, 1.5, 'F');
  drawPdfText(doc, statusLabel, statX + 5 + pillW / 2, pillY + 4.4, {
    fontSize: 7.5,
    minFontSize: 5.8,
    fontStyle: 'bold',
    color: [255, 255, 255],
    align: 'center',
    maxWidthMm: pillW - 3,
  });

  const afterStatHeadY = drawPdfLines(doc, statHeadLines, statX + 5, pillY + 11.4, {
    fontSize: 8.8,
    fontStyle: 'bold',
    color: darkNeutral,
    maxWidthMm: statInnerMaxW,
    lineHeightMm: 4.2,
  });
  drawPdfLines(doc, statMethodLines, statX + 5, afterStatHeadY + 0.4, {
    fontSize: 7.6,
    color: bodyText,
    maxWidthMm: statInnerMaxW,
    lineHeightMm: 3.8,
  });

  // Item Table with generous SKU & numeric lanes and dynamic row height
  let currentY = infoY + infoCardH + 8;
  const headerH = 9;
  doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
  doc.roundedRect(marginX, currentY, contentWidth, headerH, 1.5, 1.5, 'F');

  const colIndexX = marginX + 3.5;
  const colDescX = marginX + 13;
  const colSkuX = marginX + 80;
  const colQtyX = pageWidth - 78;
  const colCostX = pageWidth - 46;
  const colTotalX = rightX - 3.5;
  const itemMaxW = 63;
  const skuMaxW = 24;

  const headerTextY = currentY + 5.8;
  drawPdfText(doc, L.thIndex, colIndexX, headerTextY, { fontSize: 8, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 8 });
  drawPdfText(doc, L.thMerchandiseItem, colDescX, headerTextY, { fontSize: 8, minFontSize: 5.8, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: itemMaxW });
  drawPdfText(doc, L.thSku, colSkuX, headerTextY, { fontSize: 8, minFontSize: 5.8, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: skuMaxW });
  drawPdfText(doc, L.thQty, colQtyX, headerTextY, { fontSize: 8, minFontSize: 5.8, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 16 });
  drawPdfText(doc, L.thUnitCost, colCostX, headerTextY, { fontSize: 8, minFontSize: 5.8, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 28 });
  drawPdfText(doc, L.thTotalCost, colTotalX, headerTextY, { fontSize: 8, minFontSize: 5.8, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 26 });

  currentY += headerH;

  const itemLines = wrapPdfLines(doc, safeStr(pur.itemName, L.merchandiseStock), itemMaxW, 9, 'bold');
  const skuLines = wrapPdfLines(doc, safeStr(pur.sku, '-'), skuMaxW, 8.2, 'normal');
  const maxItemLines = Math.max(1, itemLines.length, skuLines.length);
  const rowH = Math.max(11, 5.2 + (maxItemLines - 1) * 4.1 + 4);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.25);
  doc.rect(marginX, currentY, contentWidth, rowH, 'FD');

  const rowTextY = maxItemLines > 1 ? currentY + 5.5 : currentY + 6.8;
  drawPdfText(doc, '01', colIndexX, rowTextY, { fontSize: 8.5, color: grayText });
  drawPdfLines(doc, itemLines, colDescX, rowTextY, {
    fontSize: 9,
    fontStyle: 'bold',
    color: darkNeutral,
    maxWidthMm: itemMaxW,
    lineHeightMm: 4.1,
  });
  drawPdfLines(doc, skuLines, colSkuX, rowTextY, {
    fontSize: 8.2,
    color: brandIndigo,
    maxWidthMm: skuMaxW,
    lineHeightMm: 4.1,
  });
  drawPdfText(doc, `${safeNum(pur.quantity, 0)}`, colQtyX, rowTextY, { fontSize: 9, minFontSize: 6.5, fontStyle: 'bold', color: bodyText, align: 'right', maxWidthMm: 14 });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(pur.unitCost)}`, colCostX, rowTextY, { fontSize: 9, minFontSize: 6.5, color: bodyText, align: 'right', maxWidthMm: 28 });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(totalCost)}`, colTotalX, rowTextY, { fontSize: 9, minFontSize: 6.5, fontStyle: 'bold', color: darkNeutral, align: 'right', maxWidthMm: 26 });

  currentY += rowH + 8;

  // Summary Breakdown & Notes (dynamic notesBoxH so notes NEVER collide with Timestamp)
  const sumW = 82;
  const sumX = rightX - sumW;
  const sumLabelX = sumX + 4.5;
  const sumValueX = rightX - 4.5;
  const sumCardH = 34;

  const notesX = marginX;
  const notesW = sumX - marginX - 6;
  const remarks = safeStr(
    pur.notes,
    `${L.purchaseDefaultRemarksPrefix} ${purDate} ${L.fromWord} ${supName} ${L.viaWord} ${translatedMethod}.`
  );
  const remarkLines = wrapPdfLines(doc, remarks, notesW - 10, 8.2, 'normal');
  const notesBoxH = Math.max(sumCardH, 14 + remarkLines.length * 4.0 + 8);

  if (currentY + Math.max(sumCardH, notesBoxH) > pageHeight - 20) {
    doc.addPage();
    drawTopBrandBar(5, 1);
    currentY = 16;
  }

  doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(notesX, currentY, notesW, notesBoxH, 2, 2, 'FD');
  drawPdfText(doc, L.purchaseNotesAuditLabel, notesX + 5, currentY + 6, {
    fontSize: 7.5,
    fontStyle: 'bold',
    color: brandIndigo,
    maxWidthMm: notesW - 10,
    truncate: true,
  });
  doc.line(notesX + 5, currentY + 8.5, notesX + notesW - 5, currentY + 8.5);
  drawPdfLines(doc, remarkLines, notesX + 5, currentY + 13.8, { fontSize: 8.2, color: bodyText, maxWidthMm: notesW - 10, lineHeightMm: 4.0 });
  drawPdfText(doc, `${L.recordedTimestampColon} ${pur.createdAt ? new Date(pur.createdAt).toLocaleString() : purDate}`, notesX + 5, currentY + notesBoxH - 4, {
    fontSize: 6.8,
    color: [148, 163, 184],
    maxWidthMm: notesW - 10,
    truncate: true,
  });

  // Right Card: Financial Breakdown
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
  doc.roundedRect(sumX, currentY, sumW, sumCardH, 2, 2, 'FD');

  doc.setFillColor(softIndigoBg[0], softIndigoBg[1], softIndigoBg[2]);
  doc.rect(sumX + 0.5, currentY + 1.5, sumW - 1, 9.5, 'F');
  drawPdfText(doc, L.totalPurchaseCostLabel, sumLabelX, currentY + 7.5, { fontSize: 8.2, minFontSize: 6.2, fontStyle: 'bold', color: brandNavy, maxWidthMm: 38 });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(totalCost)}`, sumValueX, currentY + 7.5, {
    fontSize: 9.8,
    minFontSize: 6.8,
    fontStyle: 'bold',
    color: brandNavy,
    align: 'right',
    maxWidthMm: 35,
  });

  drawPdfText(doc, L.amountPaidLabel, sumLabelX, currentY + 18, { fontSize: 8.8, minFontSize: 6.5, color: grayText, maxWidthMm: 36 });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(amountPaid)}`, sumValueX, currentY + 18, {
    fontSize: 9,
    minFontSize: 6.8,
    fontStyle: 'bold',
    color: [5, 150, 105],
    align: 'right',
    maxWidthMm: 36,
  });

  const balColor: [number, number, number] = balanceDue <= 0.005 ? [5, 150, 105] : [220, 38, 38];
  drawPdfText(doc, L.balanceDueTitleLabel, sumLabelX, currentY + 26.5, { fontSize: 9.2, minFontSize: 6.5, fontStyle: 'bold', color: balColor, maxWidthMm: 36 });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(balanceDue)}`, sumValueX, currentY + 26.5, {
    fontSize: 9.6,
    minFontSize: 6.8,
    fontStyle: 'bold',
    color: balColor,
    align: 'right',
    maxWidthMm: 36,
  });

  // Append Supplier Payment Installments Schedule ONLY for partial-payment purchases
  const isPartialPurchase = pur.paymentStatus !== 'paid' && amountPaid > 0 && balanceDue > 0.005;
  if (isPartialPurchase) {
    const rawPurHistory = Array.isArray(pur.paymentHistory) ? pur.paymentHistory : [];
    const purInstallments: PdfInstallmentEntry[] =
      rawPurHistory.length > 0
        ? rawPurHistory.map((h) => ({
            date: safeStr(h.date, purDate),
            method: safeStr(h.method, pur.paymentMethod || 'cash'),
            note: h.note || L.partialSupplierPayment,
            amount: safeNum(h.amount, 0),
          }))
        : [
            {
              date: purDate,
              method: safeStr(pur.paymentMethod, 'cash'),
              note: L.initialPartialPayment,
              amount: amountPaid,
            },
          ];

    if (purInstallments.length > 0) {
      appendInstallmentsSection({
        doc,
        startY: currentY + Math.max(sumCardH, notesBoxH) + 8,
        pageWidth,
        pageHeight,
        marginX,
        symbol,
        payments: purInstallments,
        totalTarget: totalCost,
        totalPaid: amountPaid,
        balanceDue,
        sectionTitle: L.supplierInstallmentsTitle,
        amountColumnLabel: L.thAmountPaid,
        language: lang,
        drawContinuationTopBar: () => drawTopBrandBar(5, 1),
      });
    }
  }

  // Executive Multi-Page Footer
  const resolvedFooterLeft = footerLeft || L.purchaseFooterLeft;
  const resolvedFooterRight = footerRight || L.purchaseFooterRight;
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageHeight - 14.5, rightX, pageHeight - 14.5);
    const pageFooterLeft = `${L.pageLabel} ${p} ${L.ofLabel} ${totalPages} | ${resolvedFooterLeft}`;
    drawPdfText(doc, pageFooterLeft, marginX, pageHeight - 9.5, { fontSize: 7.2, color: [148, 163, 184], maxWidthMm: contentWidth * 0.54, truncate: true });
    drawPdfText(doc, resolvedFooterRight, rightX, pageHeight - 9.5, { fontSize: 7.2, color: [148, 163, 184], align: 'right', maxWidthMm: contentWidth * 0.44, truncate: true });

    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, pageHeight - 2.6, pageWidth + 2, 0.9, 'F');
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, pageHeight - 1.7, pageWidth + 2, 2.7, 'F');
  }

  return doc;
}

export interface BuildPurchasePaymentsStatementParams {
  purchases: PurchaseRecord[];
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl'> &
    Partial<Pick<UserTenant, 'language'>>;
  filterLabel?: string;
  showLogo?: boolean;
  language?: Language;
}

function renderStatementBrandHeader(params: {
  doc: jsPDF;
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl'> &
    Partial<Pick<UserTenant, 'language'>>;
  statementTitle: string;
  docRefLabel: string;
  docRefValue: string;
  filterLabel: string;
  showLogo?: boolean;
  language?: Language;
}): number {
  const { doc, tenant, statementTitle, docRefLabel, docRefValue, filterLabel, showLogo = true, language } = params;
  const lang = resolvePdfLanguage(language || tenant.language);
  const L = getPdfLabels(lang);
  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const bodyText: [number, number, number] = [51, 65, 85];
  const todayStr = new Date().toISOString().split('T')[0];

  return renderUnifiedBrandHeader({
    doc,
    tenant,
    docTitle: statementTitle,
    metaRows: [
      { label: docRefLabel, value: docRefValue, color: brandNavy, fontSize: 7.8 },
      { label: L.generatedLabel, value: todayStr, color: bodyText, fontSize: 7.8 },
      { label: L.scopeLabel, value: `${translatePdfScopeLabel(filterLabel, lang)} (${safeStr(tenant.currency, 'USD').toUpperCase()})`, color: brandIndigo, fontSize: 7.3 },
    ],
    marginX: 14,
    metaW: 66,
    titleFontSize: 12.2,
    showLogo,
    language: lang,
    topBarPrimaryH: 5.5,
    topBarAccentH: 1.5,
  });
}

function drawMethodBreakdownStrip(params: {
  doc: jsPDF;
  y: number;
  marginX: number;
  contentWidth: number;
  symbol: string;
  title: string;
  methodTotals: Record<string, number>;
  language?: Language;
}): number {
  const { doc, y, marginX, contentWidth, symbol, title, methodTotals, language = 'en' } = params;
  const lang = resolvePdfLanguage(language);
  const L = getPdfLabels(lang);
  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const grayText: [number, number, number] = [100, 116, 139];
  const cardBg: [number, number, number] = [248, 250, 252];
  const borderGray: [number, number, number] = [226, 232, 240];

  const methods = [
    { key: 'cash', label: L.methodCash, val: methodTotals.cash || 0 },
    { key: 'bank', label: L.methodBank, val: methodTotals.bank || 0 },
    { key: 'card', label: L.methodCardPos, val: methodTotals.card || 0 },
    { key: 'other', label: L.methodOtherAdv, val: methodTotals.other || 0 },
  ];

  const boxH = 15.5;
  doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, y, contentWidth, boxH, 2, 2, 'FD');

  drawPdfText(doc, title, marginX + 4, y + 4.8, { fontSize: 7, fontStyle: 'bold', color: brandIndigo, maxWidthMm: contentWidth - 8, truncate: true });

  const colW = (contentWidth - 8) / 4;
  methods.forEach((m, idx) => {
    const cx = marginX + 4 + idx * colW;
    if (idx > 0) {
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(cx - 2, y + 6.5, cx - 2, y + boxH - 2);
    }
    drawPdfText(doc, m.label, cx, y + 9.2, { fontSize: 6.5, minFontSize: 5.4, fontStyle: 'bold', color: grayText, maxWidthMm: colW - 4 });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(m.val)}`, cx, y + 13.5, {
      fontSize: 8.5,
      minFontSize: 6.2,
      fontStyle: 'bold',
      color: m.val > 0 ? brandNavy : [148, 163, 184],
      maxWidthMm: colW - 4,
    });
  });

  return y + boxH + 6;
}

export function buildPurchasePaymentsStatementPdfDoc(params: BuildPurchasePaymentsStatementParams): jsPDF {
  const { purchases, tenant, filterLabel = 'All Purchases', showLogo = true, language } = params;
  const lang = resolvePdfLanguage(language || tenant.language);
  const L = getPdfLabels(lang);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const rightX = pageWidth - marginX;
  const contentWidth = pageWidth - marginX * 2;
  const symbol = getPdfCurrencySymbol(tenant.currency);

  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const darkNeutral: [number, number, number] = [15, 23, 42];
  const bodyText: [number, number, number] = [51, 65, 85];
  const grayText: [number, number, number] = [100, 116, 139];
  const cardBg: [number, number, number] = [248, 250, 252];
  const borderGray: [number, number, number] = [226, 232, 240];

  const drawContBar = () => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, -1, pageWidth + 2, 6, 'F');
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, 5, pageWidth + 2, 1.3, 'F');
  };

  interface PurchasePaymentRow {
    date: string;
    voucher: string;
    supplier: string;
    method: string;
    note: string;
    amount: number;
  }

  let aggregateCost = 0;
  let aggregatePaid = 0;
  let aggregateDue = 0;
  const methodTotals: Record<string, number> = { cash: 0, bank: 0, card: 0, other: 0 };
  const paymentRows: PurchasePaymentRow[] = [];

  purchases.forEach((p) => {
    const amts = getPurchasePaymentAmounts(p);
    aggregateCost += amts.totalCost;
    aggregatePaid += amts.amountPaid;
    aggregateDue += amts.balanceDue;

    const purCode = `PUR-${safeStr(p.id, '00000').replace(/^pur-/i, '').substring(0, 6).toUpperCase()}`;
    const hist = Array.isArray(p.paymentHistory) ? p.paymentHistory : [];

    if (hist.length > 0) {
      hist.forEach((h, hIdx) => {
        const amt = Math.max(0, safeNum(h.amount, 0));
        if (amt <= 0) return;
        const mKey = (h.method || p.paymentMethod || 'cash').toLowerCase();
        if (mKey === 'cash' || mKey === 'bank' || mKey === 'card') {
          methodTotals[mKey] += amt;
        } else {
          methodTotals.other += amt;
        }
        paymentRows.push({
          date: safeStr(h.date, p.date),
          voucher: purCode,
          supplier: safeStr(p.supplierName, L.wholesaleSupplier),
          method: translatePdfMethod(mKey, lang),
          note: safeStr(h.note, `${safeStr(p.itemName, L.merchandiseStock)} (#${hIdx + 1})`),
          amount: amt,
        });
      });
    } else if (amts.amountPaid > 0) {
      const mKey = (p.paymentMethod || 'cash').toLowerCase();
      if (mKey === 'cash' || mKey === 'bank' || mKey === 'card') {
        methodTotals[mKey] += amts.amountPaid;
      } else {
        methodTotals.other += amts.amountPaid;
      }
      paymentRows.push({
        date: safeStr(p.date, '-'),
        voucher: purCode,
        supplier: safeStr(p.supplierName, L.wholesaleSupplier),
        method: translatePdfMethod(mKey, lang),
        note: safeStr(p.notes, safeStr(p.itemName, L.supplierSettlementDefault)),
        amount: amts.amountPaid,
      });
    }
  });

  paymentRows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  let currentY = renderStatementBrandHeader({
    doc,
    tenant,
    statementTitle: L.purchaseStatementTitle,
    docRefLabel: L.summaryLabel,
    docRefValue: `${purchases.length} ${L.ordersWord} / ${paymentRows.length} ${L.paymentsWord}`,
    filterLabel,
    showLogo,
    language: lang,
  });

  // 4-Card KPI Strip
  const kpiH = 15.5;
  const kpiW = (contentWidth - 9) / 4;
  const drawKpi = (idx: number, label: string, val: string, valColor: [number, number, number]) => {
    const x = marginX + idx * (kpiW + 3);
    doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.roundedRect(x, currentY, kpiW, kpiH, 1.8, 1.8, 'FD');
    drawPdfText(doc, label, x + 3.2, currentY + 5.2, {
      fontSize: 6.3,
      fontStyle: 'bold',
      color: grayText,
      maxWidthMm: kpiW - 6.4,
      truncate: true,
    });
    drawPdfText(doc, val, x + 3.2, currentY + 11.6, {
      fontSize: 9.2,
      minFontSize: 6.4,
      fontStyle: 'bold',
      color: valColor,
      maxWidthMm: kpiW - 6.4,
    });
  };

  drawKpi(0, L.kpiTotalPurchases, `${symbol} ${formatMoneyNum(aggregateCost)}`, brandNavy);
  drawKpi(1, L.kpiTotalPaidSuppliers, `${symbol} ${formatMoneyNum(aggregatePaid)}`, [5, 150, 105]);
  drawKpi(2, L.kpiPayableBalanceDue, `${symbol} ${formatMoneyNum(aggregateDue)}`, aggregateDue > 0.005 ? [220, 38, 38] : [5, 150, 105]);
  drawKpi(3, L.kpiPaymentTransactions, `${paymentRows.length} ${L.entriesWord}`, brandIndigo);

  currentY += kpiH + 5;

  // Payment Method Breakdown Strip
  currentY = drawMethodBreakdownStrip({
    doc,
    y: currentY,
    marginX,
    contentWidth,
    symbol,
    title: L.supplierPaymentsByMethod,
    methodTotals,
    language: lang,
  });

  // Section 1: Purchase Orders & Settlement Register
  drawPdfText(doc, `${L.sec1PurchaseOrders} (${purchases.length})`, marginX, currentY + 3.5, {
    fontSize: 8.5,
    fontStyle: 'bold',
    color: brandNavy,
    maxWidthMm: contentWidth,
    truncate: true,
  });
  currentY += 6;

  // Clear, strictly separated lane coordinates (Letter width = 215.9, marginX = 14, rightX = 201.9)
  const ordDateX = marginX + 2.5;
  const ordVouchX = marginX + 21;
  const ordSupX = marginX + 40;
  const ordItemX = marginX + 68;
  const ordTotalX = rightX - 67;
  const ordPaidX = rightX - 44;
  const ordDueX = rightX - 21;
  const ordStatusX = rightX - 2.5;

  const headerH = 8;
  const drawOrderHeader = (y: number) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.roundedRect(marginX, y, contentWidth, headerH, 1.5, 1.5, 'F');
    const ty = y + 5.3;
    drawPdfText(doc, L.thDate, ordDateX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 17 });
    drawPdfText(doc, L.thVoucher, ordVouchX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 18 });
    drawPdfText(doc, L.thSupplier, ordSupX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 26 });
    drawPdfText(doc, L.thItemMethod, ordItemX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 30 });
    drawPdfText(doc, L.thTotal, ordTotalX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 21 });
    drawPdfText(doc, L.thPaid, ordPaidX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 21 });
    drawPdfText(doc, L.thDue, ordDueX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 21 });
    drawPdfText(doc, L.thStatus, ordStatusX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 16 });
  };

  drawOrderHeader(currentY);
  currentY += headerH;

  if (purchases.length === 0) {
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.rect(marginX, currentY, contentWidth, 10, 'S');
    drawPdfText(doc, L.noPurchasesAvailable, pageWidth / 2, currentY + 6.3, {
      fontSize: 8,
      color: grayText,
      align: 'center',
      maxWidthMm: contentWidth - 10,
    });
    currentY += 12;
  } else {
    purchases.forEach((p, idx) => {
      const amts = getPurchasePaymentAmounts(p);
      const purCode = `PUR-${safeStr(p.id, '00000').replace(/^pur-/i, '').substring(0, 6).toUpperCase()}`;
      const supName = safeStr(p.supplierName, '-');
      const itemLabel = `${safeStr(p.itemName, '-')} (${safeNum(p.quantity, 0)}) • ${translatePdfMethod(p.paymentMethod, lang)}${p.notes ? ` — ${p.notes}` : ''}`;

      const supLines = wrapPdfLines(doc, supName, 26, 7.2, 'bold', 2);
      const itemLines = wrapPdfLines(doc, itemLabel, 30, 7.0, 'normal', 3);
      const maxLinesCount = Math.max(supLines.length, itemLines.length, 1);
      const rowH = Math.max(8.2, 3.6 + maxLinesCount * 3.3 + 2.0);

      if (currentY + rowH > pageHeight - 20) {
        doc.addPage();
        drawContBar();
        currentY = 14;
        drawOrderHeader(currentY);
        currentY += headerH;
      }
      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);

      const ty = currentY + 5.0;
      drawPdfText(doc, safeStr(p.date, '-'), ordDateX, ty, { fontSize: 7.0, color: grayText, maxWidthMm: 17, truncate: true });
      drawPdfText(doc, purCode, ordVouchX, ty, { fontSize: 6.9, fontStyle: 'bold', color: brandIndigo, maxWidthMm: 18, truncate: true });
      drawPdfLines(doc, supLines, ordSupX, ty, { fontSize: 7.2, fontStyle: 'bold', color: darkNeutral, maxWidthMm: 26, lineHeightMm: 3.3 });
      drawPdfLines(doc, itemLines, ordItemX, ty, { fontSize: 7.0, color: bodyText, maxWidthMm: 30, lineHeightMm: 3.3 });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(amts.totalCost)}`, ordTotalX, ty, {
        fontSize: 7.3,
        minFontSize: 5.5,
        fontStyle: 'bold',
        color: darkNeutral,
        align: 'right',
        maxWidthMm: 21,
      });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(amts.amountPaid)}`, ordPaidX, ty, {
        fontSize: 7.3,
        minFontSize: 5.5,
        color: [5, 150, 105],
        align: 'right',
        maxWidthMm: 21,
      });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(amts.balanceDue)}`, ordDueX, ty, {
        fontSize: 7.3,
        minFontSize: 5.5,
        fontStyle: 'bold',
        color: amts.balanceDue > 0.005 ? [220, 38, 38] : [5, 150, 105],
        align: 'right',
        maxWidthMm: 21,
      });
      const statusText = translatePdfStatus(p.paymentStatus === 'partial' ? 'PARTIAL' : p.paymentStatus, lang);
      drawPdfText(doc, statusText, ordStatusX, ty, {
        fontSize: 6.6,
        minFontSize: 5.2,
        fontStyle: 'bold',
        color: p.paymentStatus === 'paid' ? [5, 150, 105] : p.paymentStatus === 'partial' ? [217, 119, 6] : [220, 38, 38],
        align: 'right',
        maxWidthMm: 16,
      });

      currentY += rowH;
    });

    // Section 1 Totals Bar
    if (currentY + 9 > pageHeight - 20) {
      doc.addPage();
      drawContBar();
      currentY = 14;
    }
    doc.setFillColor(238, 242, 255);
    doc.rect(marginX, currentY, contentWidth, 8, 'F');
    drawPdfText(doc, L.purchaseRegisterTotals, ordDateX, currentY + 5.3, {
      fontSize: 7.2,
      minFontSize: 5.5,
      fontStyle: 'bold',
      color: brandNavy,
      maxWidthMm: 80,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(aggregateCost)}`, ordTotalX, currentY + 5.3, {
      fontSize: 7.4,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: brandNavy,
      align: 'right',
      maxWidthMm: 21,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(aggregatePaid)}`, ordPaidX, currentY + 5.3, {
      fontSize: 7.4,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: [5, 150, 105],
      align: 'right',
      maxWidthMm: 21,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(aggregateDue)}`, ordDueX, currentY + 5.3, {
      fontSize: 7.4,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: aggregateDue > 0.005 ? [220, 38, 38] : [5, 150, 105],
      align: 'right',
      maxWidthMm: 21,
    });
    currentY += 9;
  }

  // Section 2: Detailed Supplier Payment Installments & Transactions Log
  currentY += 8;
  if (currentY + 26 > pageHeight - 20) {
    doc.addPage();
    drawContBar();
    currentY = 14;
  }

  drawPdfText(doc, `${L.sec2SupplierPayLog} (${paymentRows.length})`, marginX, currentY + 3.5, {
    fontSize: 8.3,
    fontStyle: 'bold',
    color: brandNavy,
    maxWidthMm: contentWidth * 0.64,
    truncate: true,
  });
  drawPdfText(doc, `${L.totalPaidColon} ${symbol} ${formatMoneyNum(aggregatePaid)}`, rightX, currentY + 3.5, {
    fontSize: 8,
    minFontSize: 6.0,
    fontStyle: 'bold',
    color: [5, 150, 105],
    align: 'right',
    maxWidthMm: contentWidth * 0.34,
  });
  currentY += 6;

  const payIdxX = marginX + 2.5;
  const payDateX = marginX + 10.5;
  const payVouchX = marginX + 31;
  const paySupX = marginX + 54;
  const payMethX = marginX + 87;
  const payNoteX = marginX + 108;
  const payAmtX = rightX - 2.5;
  const payNoteMaxW = Math.max(28, payAmtX - payNoteX - 25);

  const drawPayLogHeader = (y: number) => {
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.roundedRect(marginX, y, contentWidth, headerH, 1.5, 1.5, 'F');
    const ty = y + 5.3;
    drawPdfText(doc, L.thIndex, payIdxX, ty, { fontSize: 6.7, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 7 });
    drawPdfText(doc, L.thPayDate, payDateX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 19 });
    drawPdfText(doc, L.thVoucherNum, payVouchX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 21 });
    drawPdfText(doc, L.thSupplier, paySupX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 31 });
    drawPdfText(doc, L.thMethod, payMethX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 19 });
    drawPdfText(doc, L.thNoteParticulars, payNoteX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: payNoteMaxW });
    drawPdfText(doc, L.thAmountPaid, payAmtX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 24 });
  };

  drawPayLogHeader(currentY);
  currentY += headerH;

  if (paymentRows.length === 0) {
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.rect(marginX, currentY, contentWidth, 10, 'S');
    drawPdfText(doc, L.noSupplierPayments, pageWidth / 2, currentY + 6.3, {
      fontSize: 8,
      color: grayText,
      align: 'center',
      maxWidthMm: contentWidth - 10,
    });
    currentY += 10;
  } else {
    paymentRows.forEach((row, idx) => {
      const supLines = wrapPdfLines(doc, row.supplier, 31, 7.2, 'bold', 2);
      const noteLines = wrapPdfLines(doc, row.note, payNoteMaxW, 7.1, 'normal', 3);
      const rowH = Math.max(7.8, 3.5 + Math.max(supLines.length, noteLines.length, 1) * 3.3 + 2.0);

      if (currentY + rowH > pageHeight - 20) {
        doc.addPage();
        drawContBar();
        currentY = 14;
        drawPayLogHeader(currentY);
        currentY += headerH;
      }
      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);

      const ty = currentY + 4.9;
      drawPdfText(doc, String(idx + 1).padStart(2, '0'), payIdxX, ty, { fontSize: 7.0, color: grayText });
      drawPdfText(doc, row.date, payDateX, ty, { fontSize: 7.0, color: bodyText, maxWidthMm: 18, truncate: true });
      drawPdfText(doc, row.voucher, payVouchX, ty, { fontSize: 6.9, fontStyle: 'bold', color: brandNavy, maxWidthMm: 21, truncate: true });
      drawPdfLines(doc, supLines, paySupX, ty, { fontSize: 7.2, fontStyle: 'bold', color: darkNeutral, maxWidthMm: 31, lineHeightMm: 3.3 });
      drawPdfText(doc, row.method, payMethX, ty, { fontSize: 6.9, minFontSize: 5.4, fontStyle: 'bold', color: brandIndigo, maxWidthMm: 19 });
      drawPdfLines(doc, noteLines, payNoteX, ty, { fontSize: 7.1, color: bodyText, maxWidthMm: payNoteMaxW, lineHeightMm: 3.3 });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(row.amount)}`, payAmtX, ty, {
        fontSize: 7.5,
        minFontSize: 5.8,
        fontStyle: 'bold',
        color: [5, 150, 105],
        align: 'right',
        maxWidthMm: 23,
      });

      currentY += rowH;
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.line(marginX, pageHeight - 13, rightX, pageHeight - 13);
    drawPdfText(doc, `${L.pageLabel} ${i} ${L.ofLabel} ${totalPages} | ${L.purchaseStmtFooterLeft}`, marginX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      maxWidthMm: contentWidth * 0.56,
      truncate: true,
    });
    drawPdfText(doc, L.purchaseStmtFooterRight, rightX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      align: 'right',
      maxWidthMm: contentWidth * 0.42,
      truncate: true,
    });
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, pageHeight - 2.4, pageWidth + 2, 0.8, 'F');
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, pageHeight - 1.6, pageWidth + 2, 2.6, 'F');
  }

  return doc;
}

export function buildPurchasesSummaryPdfDoc(params: {
  purchases: PurchaseRecord[];
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl'> &
    Partial<Pick<UserTenant, 'language'>>;
  filterLabel?: string;
  showLogo?: boolean;
  language?: Language;
}): jsPDF {
  return buildPurchasePaymentsStatementPdfDoc(params);
}

export interface BuildSalesPaymentsStatementParams {
  sales?: Sale[];
  invoices?: Invoice[];
  customerPayments?: CustomerPayment[];
  customers?: Customer[];
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl'> &
    Partial<Pick<UserTenant, 'language'>>;
  filterLabel?: string;
  showLogo?: boolean;
  language?: Language;
}

export function buildSalesPaymentsStatementPdfDoc(params: BuildSalesPaymentsStatementParams): jsPDF {
  const {
    sales = [],
    invoices = [],
    customerPayments = [],
    customers = [],
    tenant,
    filterLabel = 'All Sales & Receivables',
    showLogo = true,
    language,
  } = params;

  const lang = resolvePdfLanguage(language || tenant.language);
  const L = getPdfLabels(lang);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const rightX = pageWidth - marginX;
  const contentWidth = pageWidth - marginX * 2;
  const symbol = getPdfCurrencySymbol(tenant.currency);

  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const darkNeutral: [number, number, number] = [15, 23, 42];
  const bodyText: [number, number, number] = [51, 65, 85];
  const grayText: [number, number, number] = [100, 116, 139];
  const cardBg: [number, number, number] = [248, 250, 252];
  const borderGray: [number, number, number] = [226, 232, 240];

  const drawContBar = () => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, -1, pageWidth + 2, 6, 'F');
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, 5, pageWidth + 2, 1.3, 'F');
  };

  interface NormalizedSalesOrder {
    date: string;
    ref: string;
    customer: string;
    particulars: string;
    method: string;
    total: number;
    paid: number;
    due: number;
    statusKey: string;
    status: string;
  }

  interface SalesPaymentEntry {
    date: string;
    ref: string;
    customer: string;
    method: string;
    note: string;
    amount: number;
  }

  const formatItemsSummary = (items?: Invoice['items']): string => {
    if (!Array.isArray(items) || items.length === 0) return '';
    const preview = items
      .slice(0, 2)
      .map((it) => `${safeNum(it.quantity, 1)}x ${safeStr(it.productName, L.merchandiseStock)}`)
      .join(', ');
    return items.length > 2 ? `${preview} +${items.length - 2} ${L.moreWord}` : preview;
  };

  const invoiceMap = new Map<string, Invoice>();
  invoices.forEach((inv) => {
    if (inv?.id) invoiceMap.set(inv.id, inv);
  });

  const consumedInvoiceIds = new Set<string>();
  const orders: NormalizedSalesOrder[] = [];
  const paymentEntries: SalesPaymentEntry[] = [];
  const methodTotals: Record<string, number> = { cash: 0, bank: 0, card: 0, other: 0 };

  const recordMethodTotal = (methodRaw: string, amount: number) => {
    const mKey = (methodRaw || 'cash').toLowerCase();
    if (mKey === 'cash' || mKey === 'bank' || mKey === 'card') {
      methodTotals[mKey] += amount;
    } else {
      methodTotals.other += amount;
    }
  };

  const processInvoiceInstallments = (inv: Invoice, fallbackRef: string, fallbackCustomer: string, paidAmount: number) => {
    if (inv.status === 'normal' || paidAmount <= 0) return;
    const hist = Array.isArray(inv.paymentHistory) ? inv.paymentHistory : [];
    if (hist.length > 0) {
      hist.forEach((h, hIdx) => {
        const amt = Math.max(0, safeNum(h.amount, 0));
        if (amt <= 0) return;
        const mKey = (h.method || inv.paymentMethod || 'cash').toLowerCase();
        recordMethodTotal(mKey, amt);
        paymentEntries.push({
          date: safeStr(h.date, (inv.date || '').split(' ')[0] || '-'),
          ref: fallbackRef,
          customer: fallbackCustomer,
          method: translatePdfMethod(mKey, lang),
          note: safeStr(h.note, `${L.invoiceInstallmentDefault} #${hIdx + 1}`),
          amount: amt,
        });
      });
    } else {
      const mKey = (inv.paymentMethod && inv.paymentMethod !== 'credit' ? inv.paymentMethod : 'cash').toLowerCase();
      recordMethodTotal(mKey, paidAmount);
      paymentEntries.push({
        date: safeStr((inv.date || '').split(' ')[0], '-'),
        ref: fallbackRef,
        customer: fallbackCustomer,
        method: translatePdfMethod(mKey, lang),
        note: paidAmount >= safeNum(inv.total, 0) ? L.invoicePaidInFullNote : L.invoicePartialReceiptNote,
        amount: paidAmount,
      });
    }
  };

  // 1. Process Sales (and any linked Invoice)
  sales.forEach((sale) => {
    const linkedInv = sale.invoiceId ? invoiceMap.get(sale.invoiceId) : undefined;
    if (linkedInv) consumedInvoiceIds.add(linkedInv.id);

    const ref = safeStr(
      linkedInv?.invoiceNumber || sale.receiptNumber || sale.invoiceId,
      `REC-${safeStr(sale.id, '000000').substring(0, 6).toUpperCase()}`
    );
    const customer = safeStr(linkedInv?.customerName || sale.customerName, L.walkInCustomer);
    const total = Math.max(0, safeNum(sale.amount, linkedInv?.total || 0));

    let paid = 0;
    let due = 0;
    let statusKey = 'PAID';
    const rawMethod = linkedInv?.paymentMethod || sale.paymentMethod || 'cash';
    const method = translatePdfMethod(rawMethod, lang);
    const particulars = formatItemsSummary(linkedInv?.items) || safeStr(sale.description || (sale.category ? translatePdfCategory(sale.category, lang) : ''), '');

    if (linkedInv) {
      if (linkedInv.status === 'normal') {
        paid = 0;
        due = 0;
        statusKey = 'STANDARD';
      } else {
        paid = linkedInv.status === 'paid'
          ? total
          : linkedInv.amountPaid !== undefined
          ? Math.min(total, Math.max(0, safeNum(linkedInv.amountPaid, 0)))
          : 0;
        due = linkedInv.status === 'paid'
          ? 0
          : linkedInv.balanceDue !== undefined
          ? Math.max(0, safeNum(linkedInv.balanceDue, Math.max(0, total - paid)))
          : Math.max(0, total - paid);
        statusKey = due <= 0.005 ? 'PAID' : paid > 0 ? 'PARTIAL' : linkedInv.status === 'overdue' ? 'OVERDUE' : 'UNPAID';
      }
      processInvoiceInstallments(linkedInv, ref, customer, paid);
    } else {
      const isCredit = sale.paymentMethod === 'credit' || Boolean(sale.isCredit);
      paid = isCredit ? 0 : total;
      due = isCredit ? total : 0;
      statusKey = isCredit ? 'CREDIT DUE' : 'PAID';
      if (paid > 0) {
        const mKey = (sale.paymentMethod || 'cash').toLowerCase();
        recordMethodTotal(mKey, paid);
        paymentEntries.push({
          date: safeStr(sale.date, '-'),
          ref,
          customer,
          method: translatePdfMethod(mKey, lang),
          note: safeStr(sale.description, L.posReceiptSettlementNote),
          amount: paid,
        });
      }
    }

    orders.push({
      date: safeStr((sale.date || '').split(' ')[0], '-'),
      ref,
      customer,
      particulars,
      method,
      total,
      paid,
      due,
      statusKey,
      status: translatePdfStatus(statusKey, lang),
    });
  });

  // 2. Process standalone Invoices not linked to any Sale
  invoices.forEach((inv) => {
    if (!inv || consumedInvoiceIds.has(inv.id)) return;
    consumedInvoiceIds.add(inv.id);
    if (inv.status === 'normal') return;

    const total = Math.max(0, safeNum(inv.total, 0));
    const paid = inv.status === 'paid'
      ? total
      : inv.amountPaid !== undefined
      ? Math.min(total, Math.max(0, safeNum(inv.amountPaid, 0)))
      : 0;
    const due = inv.status === 'paid'
      ? 0
      : inv.balanceDue !== undefined
      ? Math.max(0, safeNum(inv.balanceDue, Math.max(0, total - paid)))
      : Math.max(0, total - paid);
    const statusKey = due <= 0.005 ? 'PAID' : paid > 0 ? 'PARTIAL' : inv.status === 'overdue' ? 'OVERDUE' : 'UNPAID';
    const ref = safeStr(inv.invoiceNumber, `INV-${safeStr(inv.id, '000000').substring(0, 6).toUpperCase()}`);
    const customer = safeStr(inv.customerName, L.clientAccount);

    orders.push({
      date: safeStr((inv.date || '').split(' ')[0], '-'),
      ref,
      customer,
      particulars: formatItemsSummary(inv.items) || safeStr(inv.notes, ''),
      method: translatePdfMethod(inv.paymentMethod || (due > 0 ? 'credit' : 'bank'), lang),
      total,
      paid,
      due,
      statusKey,
      status: translatePdfStatus(statusKey, lang),
    });

    processInvoiceInstallments(inv, ref, customer, paid);
  });

  const customerMap = new Map<string, Customer>();
  customers.forEach((c) => {
    if (c?.id) customerMap.set(c.id, c);
  });

  // 3. Process direct / unlinked CustomerPayments (FIFO surplus or manual receipts not linked to consumed invoice)
  customerPayments.forEach((cp) => {
    if (!cp) return;
    if (cp.invoiceId && consumedInvoiceIds.has(cp.invoiceId)) return;
    const amt = Math.max(0, safeNum(cp.amount, 0));
    if (amt <= 0) return;
    const mKey = (cp.paymentMethod || 'cash').toLowerCase();
    recordMethodTotal(mKey, amt);
    const resolvedPartyName = customerMap.get(cp.customerId)?.name || cp.customerId || L.customerAccountLabel;
    paymentEntries.push({
      date: safeStr(cp.date, '-'),
      ref: cp.invoiceId ? `INV-${cp.invoiceId.slice(0, 6).toUpperCase()}` : 'LEDGER-PAY',
      customer: safeStr(resolvedPartyName, L.customerAccountLabel),
      method: translatePdfMethod(mKey, lang),
      note: safeStr(cp.referenceNote, L.directAccountPaymentNote),
      amount: amt,
    });
  });

  orders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  paymentEntries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const totalBilled = orders.reduce((s, o) => s + o.total, 0);
  const totalCollectedFromOrders = orders.reduce((s, o) => s + o.paid, 0);
  const totalUnlinkedCollected = paymentEntries.reduce((s, p) => s + p.amount, 0);
  const totalReceived = Math.max(totalCollectedFromOrders, totalUnlinkedCollected);
  const totalDue = orders.reduce((s, o) => s + o.due, 0);

  let currentY = renderStatementBrandHeader({
    doc,
    tenant,
    statementTitle: L.salesStatementTitle,
    docRefLabel: L.summaryLabel,
    docRefValue: `${orders.length} ${L.ordersWord} / ${paymentEntries.length} ${L.receiptsWord}`,
    filterLabel,
    showLogo,
    language: lang,
  });

  // 4-Card KPI Strip
  const kpiH = 15.5;
  const kpiW = (contentWidth - 9) / 4;
  const drawKpi = (idx: number, label: string, val: string, valColor: [number, number, number]) => {
    const x = marginX + idx * (kpiW + 3);
    doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.roundedRect(x, currentY, kpiW, kpiH, 1.8, 1.8, 'FD');
    drawPdfText(doc, label, x + 3.2, currentY + 5.2, {
      fontSize: 6.3,
      fontStyle: 'bold',
      color: grayText,
      maxWidthMm: kpiW - 6.4,
      truncate: true,
    });
    drawPdfText(doc, val, x + 3.2, currentY + 11.6, {
      fontSize: 9.2,
      minFontSize: 6.4,
      fontStyle: 'bold',
      color: valColor,
      maxWidthMm: kpiW - 6.4,
    });
  };

  drawKpi(0, L.kpiTotalSalesBilled, `${symbol} ${formatMoneyNum(totalBilled)}`, brandNavy);
  drawKpi(1, L.kpiPaymentsCollected, `${symbol} ${formatMoneyNum(totalReceived)}`, [5, 150, 105]);
  drawKpi(2, L.kpiReceivablesDue, `${symbol} ${formatMoneyNum(totalDue)}`, totalDue > 0.005 ? [217, 119, 6] : [5, 150, 105]);
  drawKpi(3, L.kpiPaymentReceipts, `${paymentEntries.length} ${L.entriesWord}`, brandIndigo);

  currentY += kpiH + 5;

  // Payment Method Breakdown Strip
  currentY = drawMethodBreakdownStrip({
    doc,
    y: currentY,
    marginX,
    contentWidth,
    symbol,
    title: L.collectionsByMethod,
    methodTotals,
    language: lang,
  });

  // Section 1: Sales & Invoice Collection Ledger
  drawPdfText(doc, `${L.sec1SalesRegister} (${orders.length})`, marginX, currentY + 3.5, {
    fontSize: 8.5,
    fontStyle: 'bold',
    color: brandNavy,
    maxWidthMm: contentWidth,
    truncate: true,
  });
  currentY += 6;

  const sOrdDateX = marginX + 2.5;
  const sOrdRefX = marginX + 20.5;
  const sOrdCustX = marginX + 43;
  const sOrdMethX = marginX + 81;
  const sOrdTotalX = rightX - 67;
  const sOrdPaidX = rightX - 44;
  const sOrdDueX = rightX - 21;
  const sOrdStatusX = rightX - 2.5;

  const headerH = 8;
  const drawOrdersHeader = (y: number) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.roundedRect(marginX, y, contentWidth, headerH, 1.5, 1.5, 'F');
    const ty = y + 5.3;
    drawPdfText(doc, L.thDate, sOrdDateX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 16.5 });
    drawPdfText(doc, L.thRefInv, sOrdRefX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 21 });
    drawPdfText(doc, L.thCustomerItems, sOrdCustX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 36 });
    drawPdfText(doc, L.thMethod, sOrdMethX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 17 });
    drawPdfText(doc, L.thTotal, sOrdTotalX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 21 });
    drawPdfText(doc, L.thReceived, sOrdPaidX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 21 });
    drawPdfText(doc, L.thDue, sOrdDueX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 21 });
    drawPdfText(doc, L.thStatus, sOrdStatusX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 16 });
  };

  drawOrdersHeader(currentY);
  currentY += headerH;

  if (orders.length === 0) {
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.rect(marginX, currentY, contentWidth, 10, 'S');
    drawPdfText(doc, L.noSalesAvailable, pageWidth / 2, currentY + 6.3, {
      fontSize: 8,
      color: grayText,
      align: 'center',
      maxWidthMm: contentWidth - 10,
    });
    currentY += 12;
  } else {
    orders.forEach((o, idx) => {
      const custLines = wrapPdfLines(doc, o.customer, 36, 7.3, 'bold', 2);
      const partLines = o.particulars ? wrapPdfLines(doc, o.particulars, 36, 6.4, 'normal', 2) : [];
      const rowH = Math.max(
        8.2,
        3.6 + custLines.length * 3.3 + (partLines.length > 0 ? 0.5 + partLines.length * 2.9 : 0) + 2.0
      );

      if (currentY + rowH > pageHeight - 20) {
        doc.addPage();
        drawContBar();
        currentY = 14;
        drawOrdersHeader(currentY);
        currentY += headerH;
      }
      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);

      const ty = currentY + 4.9;
      drawPdfText(doc, o.date, sOrdDateX, ty, { fontSize: 7.0, color: grayText, maxWidthMm: 16.5, truncate: true });
      drawPdfText(doc, o.ref, sOrdRefX, ty, { fontSize: 6.9, fontStyle: 'bold', color: brandIndigo, maxWidthMm: 21, truncate: true });
      const nextCustY = drawPdfLines(doc, custLines, sOrdCustX, ty, {
        fontSize: 7.3,
        fontStyle: 'bold',
        color: darkNeutral,
        maxWidthMm: 36,
        lineHeightMm: 3.3,
      });
      if (partLines.length > 0) {
        drawPdfLines(doc, partLines, sOrdCustX, nextCustY + 0.3, {
          fontSize: 6.4,
          color: grayText,
          maxWidthMm: 36,
          lineHeightMm: 2.9,
        });
      }
      drawPdfText(doc, o.method, sOrdMethX, ty, { fontSize: 6.8, minFontSize: 5.4, fontStyle: 'bold', color: bodyText, maxWidthMm: 17 });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(o.total)}`, sOrdTotalX, ty, {
        fontSize: 7.3,
        minFontSize: 5.5,
        fontStyle: 'bold',
        color: darkNeutral,
        align: 'right',
        maxWidthMm: 21,
      });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(o.paid)}`, sOrdPaidX, ty, {
        fontSize: 7.3,
        minFontSize: 5.5,
        color: [5, 150, 105],
        align: 'right',
        maxWidthMm: 21,
      });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(o.due)}`, sOrdDueX, ty, {
        fontSize: 7.3,
        minFontSize: 5.5,
        fontStyle: 'bold',
        color: o.due > 0.005 ? [217, 119, 6] : [5, 150, 105],
        align: 'right',
        maxWidthMm: 21,
      });
      drawPdfText(doc, o.status, sOrdStatusX, ty, {
        fontSize: 6.6,
        minFontSize: 5.2,
        fontStyle: 'bold',
        color: o.statusKey === 'PAID' ? [5, 150, 105] : o.statusKey === 'PARTIAL' ? [217, 119, 6] : [220, 38, 38],
        align: 'right',
        maxWidthMm: 16,
      });

      currentY += rowH;
    });

    // Section 1 Totals Bar
    if (currentY + 9 > pageHeight - 20) {
      doc.addPage();
      drawContBar();
      currentY = 14;
    }
    doc.setFillColor(238, 242, 255);
    doc.rect(marginX, currentY, contentWidth, 8, 'F');
    drawPdfText(doc, L.salesRegisterTotals, sOrdDateX, currentY + 5.3, {
      fontSize: 7.2,
      minFontSize: 5.5,
      fontStyle: 'bold',
      color: brandNavy,
      maxWidthMm: 80,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(totalBilled)}`, sOrdTotalX, currentY + 5.3, {
      fontSize: 7.4,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: brandNavy,
      align: 'right',
      maxWidthMm: 21,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(totalCollectedFromOrders)}`, sOrdPaidX, currentY + 5.3, {
      fontSize: 7.4,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: [5, 150, 105],
      align: 'right',
      maxWidthMm: 21,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(totalDue)}`, sOrdDueX, currentY + 5.3, {
      fontSize: 7.4,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: totalDue > 0.005 ? [217, 119, 6] : [5, 150, 105],
      align: 'right',
      maxWidthMm: 21,
    });
    currentY += 9;
  }

  // Section 2: Detailed Payment Installments & Receipts Schedule
  currentY += 8;
  if (currentY + 26 > pageHeight - 20) {
    doc.addPage();
    drawContBar();
    currentY = 14;
  }

  drawPdfText(doc, `${L.sec2SalesPaySchedule} (${paymentEntries.length})`, marginX, currentY + 3.5, {
    fontSize: 8.3,
    fontStyle: 'bold',
    color: brandNavy,
    maxWidthMm: contentWidth * 0.64,
    truncate: true,
  });
  drawPdfText(doc, `${L.totalCollectedColon} ${symbol} ${formatMoneyNum(totalReceived)}`, rightX, currentY + 3.5, {
    fontSize: 8,
    minFontSize: 6.0,
    fontStyle: 'bold',
    color: [5, 150, 105],
    align: 'right',
    maxWidthMm: contentWidth * 0.34,
  });
  currentY += 6;

  const recIdxX = marginX + 2.5;
  const recDateX = marginX + 10.5;
  const recRefX = marginX + 31;
  const recCustX = marginX + 54;
  const recMethX = marginX + 87;
  const recNoteX = marginX + 108;
  const recAmtX = rightX - 2.5;
  const recNoteMaxW = Math.max(28, recAmtX - recNoteX - 25);

  const drawPayHeader = (y: number) => {
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.roundedRect(marginX, y, contentWidth, headerH, 1.5, 1.5, 'F');
    const ty = y + 5.3;
    drawPdfText(doc, L.thIndex, recIdxX, ty, { fontSize: 6.7, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 7 });
    drawPdfText(doc, L.thPayDate, recDateX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 19 });
    drawPdfText(doc, L.thRefInv, recRefX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 21 });
    drawPdfText(doc, L.thCustomer, recCustX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 31 });
    drawPdfText(doc, L.thMethod, recMethX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 19 });
    drawPdfText(doc, L.thNoteParticulars, recNoteX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: recNoteMaxW });
    drawPdfText(doc, L.thReceived, recAmtX, ty, { fontSize: 6.7, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 24 });
  };

  drawPayHeader(currentY);
  currentY += headerH;

  if (paymentEntries.length === 0) {
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.rect(marginX, currentY, contentWidth, 10, 'S');
    drawPdfText(doc, L.noReceivedPayments, pageWidth / 2, currentY + 6.3, {
      fontSize: 8,
      color: grayText,
      align: 'center',
      maxWidthMm: contentWidth - 10,
    });
    currentY += 10;
  } else {
    paymentEntries.forEach((row, idx) => {
      const custLines = wrapPdfLines(doc, row.customer, 31, 7.2, 'bold', 2);
      const noteLines = wrapPdfLines(doc, row.note, recNoteMaxW, 7.1, 'normal', 3);
      const rowH = Math.max(7.8, 3.5 + Math.max(custLines.length, noteLines.length, 1) * 3.3 + 2.0);

      if (currentY + rowH > pageHeight - 20) {
        doc.addPage();
        drawContBar();
        currentY = 14;
        drawPayHeader(currentY);
        currentY += headerH;
      }
      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);

      const ty = currentY + 4.9;
      drawPdfText(doc, String(idx + 1).padStart(2, '0'), recIdxX, ty, { fontSize: 7.0, color: grayText });
      drawPdfText(doc, row.date, recDateX, ty, { fontSize: 7.0, color: bodyText, maxWidthMm: 18, truncate: true });
      drawPdfText(doc, row.ref, recRefX, ty, { fontSize: 6.9, fontStyle: 'bold', color: brandNavy, maxWidthMm: 21, truncate: true });
      drawPdfLines(doc, custLines, recCustX, ty, { fontSize: 7.2, fontStyle: 'bold', color: darkNeutral, maxWidthMm: 31, lineHeightMm: 3.3 });
      drawPdfText(doc, row.method, recMethX, ty, { fontSize: 6.9, minFontSize: 5.4, fontStyle: 'bold', color: brandIndigo, maxWidthMm: 19 });
      drawPdfLines(doc, noteLines, recNoteX, ty, { fontSize: 7.1, color: bodyText, maxWidthMm: recNoteMaxW, lineHeightMm: 3.3 });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(row.amount)}`, recAmtX, ty, {
        fontSize: 7.5,
        minFontSize: 5.8,
        fontStyle: 'bold',
        color: [5, 150, 105],
        align: 'right',
        maxWidthMm: 23,
      });

      currentY += rowH;
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.line(marginX, pageHeight - 13, rightX, pageHeight - 13);
    drawPdfText(doc, `${L.pageLabel} ${i} ${L.ofLabel} ${totalPages} | ${L.salesStmtFooterLeft}`, marginX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      maxWidthMm: contentWidth * 0.56,
      truncate: true,
    });
    drawPdfText(doc, L.salesStmtFooterRight, rightX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      align: 'right',
      maxWidthMm: contentWidth * 0.42,
      truncate: true,
    });
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, pageHeight - 2.4, pageWidth + 2, 0.8, 'F');
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, pageHeight - 1.6, pageWidth + 2, 2.6, 'F');
  }

  return doc;
}

export interface BuildCustomerAccountStatementParams {
  customer: Customer;
  invoices: Invoice[];
  customerPayments?: CustomerPayment[];
  customerReturns?: CustomerReturn[];
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl'> &
    Partial<Pick<UserTenant, 'language'>>;
  showLogo?: boolean;
  language?: Language;
}

export function buildCustomerAccountStatementPdfDoc(params: BuildCustomerAccountStatementParams): jsPDF {
  const {
    customer,
    invoices,
    customerPayments = [],
    customerReturns = [],
    tenant,
    showLogo = true,
    language,
  } = params;

  const lang = resolvePdfLanguage(language || tenant.language);
  const L = getPdfLabels(lang);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const rightX = pageWidth - marginX;
  const contentWidth = pageWidth - marginX * 2;
  const symbol = getPdfCurrencySymbol(tenant.currency);

  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const bodyText: [number, number, number] = [51, 65, 85];
  const grayText: [number, number, number] = [100, 116, 139];
  const cardBg: [number, number, number] = [248, 250, 252];
  const borderGray: [number, number, number] = [226, 232, 240];

  const drawContBar = () => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, -1, pageWidth + 2, 5, 'F');
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, 4, pageWidth + 2, 1, 'F');
  };

  let currentY = renderStatementBrandHeader({
    doc,
    tenant,
    statementTitle: L.customerStmtTitle,
    docRefLabel: L.accountIdLabel,
    docRefValue: safeStr(customer.id, 'CUST').toUpperCase(),
    filterLabel: L.clientLedgerScope,
    showLogo,
    language: lang,
  });

  // Build deduplicated chronological ledger timeline
  type LedgerRow = {
    date: string;
    type: 'invoice' | 'invoice_payment' | 'direct_payment' | 'stock_return';
    description: string;
    debit: number;
    credit: number;
    runningBalance: number;
    rawObject?: any;
  };

  const timeline: LedgerRow[] = [];
  const methodTotals: Record<string, number> = { cash: 0, bank: 0, card: 0, other: 0 };
  const addMethodAmount = (methodRaw: string | undefined, amt: number) => {
    if (amt <= 0) return;
    const m = (methodRaw || 'cash').toLowerCase();
    if (m === 'cash' || m === 'bank' || m === 'card') {
      methodTotals[m] += amt;
    } else {
      methodTotals.other += amt;
    }
  };

  const consumedInvoiceIds = new Set<string>();
  const custInvoices = invoices.filter((inv) => inv.customerId === customer.id && inv.status !== 'normal');

  custInvoices.forEach((inv) => {
    consumedInvoiceIds.add(inv.id);
    const invTotal = Math.max(0, safeNum(inv.total, 0));
    const itemPreview = (inv.items || [])
      .slice(0, 2)
      .map((it) => `${safeNum(it.quantity, 1)}x ${safeStr(it.productName, L.merchandiseStock)}`)
      .join(', ');
    const extraCount = (inv.items || []).length > 2 ? ` +${(inv.items || []).length - 2} ${L.moreWord}` : '';
    const invDesc = `${L.invoiceShortPrefix} #${safeStr(inv.invoiceNumber, inv.id)}${itemPreview ? ` (${itemPreview}${extraCount})` : ''}`;

    timeline.push({
      date: safeStr(inv.date, new Date().toISOString().split('T')[0]).split(' ')[0],
      type: 'invoice',
      description: invDesc,
      debit: invTotal,
      credit: 0,
      runningBalance: 0,
      rawObject: inv,
    });

    const hist = Array.isArray(inv.paymentHistory) ? inv.paymentHistory : [];
    if (hist.length > 0) {
      hist.forEach((inst) => {
        const amt = Math.max(0, safeNum(inst.amount, 0));
        if (amt > 0) {
          addMethodAmount(inst.method, amt);
          timeline.push({
            date: safeStr(inst.date, inv.date).split(' ')[0],
            type: 'invoice_payment',
            description: `${L.paymentShortPrefix} #${inv.invoiceNumber} (${translatePdfMethod(inst.method, lang)})${inst.note ? ` — ${inst.note}` : ''}`,
            debit: 0,
            credit: amt,
            runningBalance: 0,
            rawObject: inv,
          });
        }
      });
    } else {
      const paid = inv.amountPaid !== undefined ? Math.max(0, safeNum(inv.amountPaid, 0)) : inv.status === 'paid' ? invTotal : 0;
      if (paid > 0) {
        addMethodAmount(inv.paymentMethod, paid);
        timeline.push({
          date: safeStr(inv.date, new Date().toISOString().split('T')[0]).split(' ')[0],
          type: 'invoice_payment',
          description: `${L.paymentShortPrefix} #${inv.invoiceNumber} (${translatePdfMethod(inv.paymentMethod, lang)})`,
          debit: 0,
          credit: paid,
          runningBalance: 0,
          rawObject: inv,
        });
      }
    }
  });

  customerPayments
    .filter((cp) => cp.customerId === customer.id && (!cp.invoiceId || !consumedInvoiceIds.has(cp.invoiceId)))
    .forEach((pay) => {
      const amt = Math.max(0, safeNum(pay.amount, 0));
      if (amt <= 0) return;
      addMethodAmount(pay.paymentMethod, amt);
      timeline.push({
        date: safeStr(pay.date, new Date().toISOString().split('T')[0]).split(' ')[0],
        type: 'direct_payment',
        description: `${L.directReceiptPrefix} (${translatePdfMethod(pay.paymentMethod, lang)})${pay.referenceNote ? ` — ${pay.referenceNote}` : ''}`,
        debit: 0,
        credit: amt,
        runningBalance: 0,
        rawObject: pay,
      });
    });

  customerReturns
    .filter((ret) => ret.customerId === customer.id)
    .forEach((ret) => {
      const amt = Math.max(0, safeNum(ret.totalAmount, 0));
      if (amt <= 0) return;
      const itemsStr = (ret.items || []).map((it) => `${it.quantity}x ${it.productName}`).join(', ');
      timeline.push({
        date: safeStr(ret.date, new Date().toISOString().split('T')[0]).split(' ')[0],
        type: 'stock_return',
        description: `${L.stockReturnCreditPrefix}${itemsStr ? ` [${itemsStr}]` : ''}${ret.notes ? ` — ${ret.notes}` : ''}`,
        debit: 0,
        credit: amt,
        runningBalance: 0,
        rawObject: ret,
      });
    });

  timeline.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let runningAcc = 0;
  let totalDebits = 0;
  let totalCredits = 0;
  timeline.forEach((row) => {
    runningAcc = Math.round((runningAcc + row.debit - row.credit) * 100) / 100;
    row.runningBalance = runningAcc;
    totalDebits += row.debit;
    totalCredits += row.credit;
  });
  const netBalance = Math.round((totalDebits - totalCredits) * 100) / 100;

  // Customer Profile & Balance Highlight Strip with Dynamic Height
  const leftCardW = contentWidth * 0.58;
  const rightCardW = contentWidth - leftCardW - 4;
  const rightCardX = marginX + leftCardW + 4;
  const cardInnerLeftW = leftCardW - 8;
  const cardInnerRightW = rightCardW - 8;

  const custNameLines = wrapPdfLines(doc, safeStr(customer.name, L.customerAccountLabel), cardInnerLeftW, 10.5, 'bold', 2);
  const contactLine = [
    customer.phone ? `${L.telColon} ${customer.phone}` : '',
    customer.email ? `${L.emailLabel}: ${customer.email}` : '',
  ]
    .filter(Boolean)
    .join('  |  ') || L.noPhoneEmailRegistered;
  const contactLines = wrapPdfLines(doc, contactLine, cardInnerLeftW, 7.4, 'normal', 2);
  const addrLines = customer.address ? wrapPdfLines(doc, `${L.addrColon} ${customer.address}`, cardInnerLeftW, 7.1, 'normal', 2) : [];

  const leftNeededH = 8.5 + custNameLines.length * 4.5 + contactLines.length * 3.5 + (addrLines.length > 0 ? addrLines.length * 3.4 + 1 : 0) + 3;
  const infoCardH = Math.max(26, leftNeededH);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, currentY, leftCardW, infoCardH, 2, 2, 'FD');

  drawPdfText(doc, L.statementIssuedFor, marginX + 4, currentY + 5.2, {
    fontSize: 6.8,
    fontStyle: 'bold',
    color: brandIndigo,
    maxWidthMm: cardInnerLeftW,
    truncate: true,
  });
  let cy = drawPdfLines(doc, custNameLines, marginX + 4, currentY + 10.4, {
    fontSize: 10.5,
    fontStyle: 'bold',
    color: brandNavy,
    maxWidthMm: cardInnerLeftW,
    lineHeightMm: 4.5,
  });
  cy = drawPdfLines(doc, contactLines, marginX + 4, cy + 0.6, {
    fontSize: 7.4,
    color: bodyText,
    maxWidthMm: cardInnerLeftW,
    lineHeightMm: 3.5,
  });
  if (addrLines.length > 0) {
    drawPdfLines(doc, addrLines, marginX + 4, cy + 0.4, {
      fontSize: 7.1,
      color: grayText,
      maxWidthMm: cardInnerLeftW,
      lineHeightMm: 3.4,
    });
  }

  // Right Highlight Card: Net Reconciled Balance
  const isSettledOrAdv = netBalance <= 0.005;
  const balFill: [number, number, number] = isSettledOrAdv ? [236, 253, 245] : [254, 242, 242];
  const balBorder: [number, number, number] = isSettledOrAdv ? [167, 243, 208] : [254, 202, 202];
  const balAccent: [number, number, number] = isSettledOrAdv ? [5, 150, 105] : [220, 38, 38];

  doc.setFillColor(balFill[0], balFill[1], balFill[2]);
  doc.setDrawColor(balBorder[0], balBorder[1], balBorder[2]);
  doc.roundedRect(rightCardX, currentY, rightCardW, infoCardH, 2, 2, 'FD');

  drawPdfText(doc, L.netOutstandingBalance, rightCardX + 4, currentY + 5.8, {
    fontSize: 7,
    fontStyle: 'bold',
    color: balAccent,
    maxWidthMm: cardInnerRightW,
    truncate: true,
  });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(Math.abs(netBalance))}`, rightCardX + 4, currentY + 14.5, {
    fontSize: 13.5,
    minFontSize: 8.5,
    fontStyle: 'bold',
    color: balAccent,
    maxWidthMm: cardInnerRightW,
  });
  const statusTag =
    netBalance > 0.005
      ? L.receivableBalanceDueTag
      : netBalance < -0.005
      ? L.customerAdvanceCreditTag
      : L.accountFullySettledTag;
  drawPdfText(doc, statusTag, rightCardX + 4, currentY + infoCardH - 4.5, {
    fontSize: 7,
    fontStyle: 'bold',
    color: bodyText,
    maxWidthMm: cardInnerRightW,
    truncate: true,
  });

  currentY += infoCardH + 5;

  // 4-Card KPI Strip
  const kpiGap = 3.5;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiH = 18;
  const kpis = [
    { label: L.kpiTotalBilledDebits, val: `${symbol} ${formatMoneyNum(totalDebits)}`, color: brandNavy, bg: cardBg },
    { label: L.kpiCreditsReceived, val: `${symbol} ${formatMoneyNum(totalCredits)}`, color: [5, 150, 105] as [number, number, number], bg: [236, 253, 245] as [number, number, number] },
    { label: L.kpiNetBalanceDue, val: `${symbol} ${formatMoneyNum(Math.max(0, netBalance))}`, color: netBalance > 0.005 ? [220, 38, 38] as [number, number, number] : [5, 150, 105] as [number, number, number], bg: netBalance > 0.005 ? [254, 242, 242] as [number, number, number] : [236, 253, 245] as [number, number, number] },
    { label: L.kpiInvoicesEntries, val: `${custInvoices.length} ${L.invShort} / ${timeline.length} ${L.logShort}`, color: brandIndigo, bg: cardBg },
  ];

  kpis.forEach((k, idx) => {
    const kx = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(k.bg[0], k.bg[1], k.bg[2]);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.setLineWidth(0.35);
    doc.roundedRect(kx, currentY, kpiW, kpiH, 2, 2, 'FD');
    drawPdfText(doc, k.label, kx + 3.2, currentY + 6.0, {
      fontSize: 6.2,
      fontStyle: 'bold',
      color: grayText,
      maxWidthMm: kpiW - 6.4,
      truncate: true,
    });
    drawPdfText(doc, k.val, kx + 3.2, currentY + 13.4, {
      fontSize: 9.2,
      minFontSize: 6.4,
      fontStyle: 'bold',
      color: k.color,
      maxWidthMm: kpiW - 6.4,
    });
  });

  currentY += kpiH + 5;

  // Payment Method Breakdown Strip
  currentY = drawMethodBreakdownStrip({
    doc,
    y: currentY,
    marginX,
    contentWidth,
    symbol,
    title: L.paymentsCollectedByMethod,
    methodTotals,
    language: lang,
  });

  // Section 1: Chronological Account Ledger
  drawPdfText(doc, L.sec1CustomerLedger, marginX, currentY, {
    fontSize: 8.8,
    fontStyle: 'bold',
    color: brandNavy,
    maxWidthMm: contentWidth,
    truncate: true,
  });
  currentY += 3.5;

  const colDateX = marginX + 3;
  const colDescX = marginX + 26;
  const colDebitX = marginX + 123;
  const colCreditX = marginX + 152;
  const colBalX = rightX - 3;
  const descMaxW = 69;

  const drawLedgerHeader = (y: number) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.roundedRect(marginX, y, contentWidth, 8.5, 1.5, 1.5, 'F');
    drawPdfText(doc, L.thDate, colDateX, y + 5.7, { fontSize: 7.1, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 21 });
    drawPdfText(doc, L.thVoucherTxDetails, colDescX, y + 5.7, { fontSize: 7.1, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: descMaxW });
    drawPdfText(doc, L.thDebit, colDebitX, y + 5.7, { fontSize: 7.1, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 26 });
    drawPdfText(doc, L.thCredit, colCreditX, y + 5.7, { fontSize: 7.1, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 26 });
    drawPdfText(doc, L.thBalance, colBalX, y + 5.7, { fontSize: 7.1, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 26 });
    return y + 9;
  };

  currentY = drawLedgerHeader(currentY);

  if (timeline.length === 0) {
    doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
    doc.rect(marginX, currentY, contentWidth, 12, 'F');
    drawPdfText(doc, L.noCustomerTimelineEntries, marginX + contentWidth / 2, currentY + 7.5, {
      fontSize: 8.5,
      color: grayText,
      align: 'center',
      maxWidthMm: contentWidth - 10,
    });
    currentY += 14;
  } else {
    timeline.forEach((item, idx) => {
      const descStyle: 'bold' | 'normal' = item.type === 'invoice' ? 'bold' : 'normal';
      const descLines = wrapPdfLines(doc, safeStr(item.description, L.entriesWord), descMaxW, 7.5, descStyle, 4);
      const rowH = Math.max(8.2, 3.6 + descLines.length * 3.4 + 2.0);

      if (currentY + rowH > pageHeight - 24) {
        doc.addPage();
        drawContBar();
        currentY = drawLedgerHeader(12);
      }

      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }

      const ty = currentY + 5.1;
      drawPdfText(doc, safeStr(item.date, '-'), colDateX, ty, { fontSize: 7.3, color: grayText, maxWidthMm: 21, truncate: true });
      drawPdfLines(doc, descLines, colDescX, ty, {
        fontSize: 7.5,
        fontStyle: descStyle,
        color: bodyText,
        maxWidthMm: descMaxW,
        lineHeightMm: 3.4,
      });

      if (item.debit > 0) {
        drawPdfText(doc, `+${symbol} ${formatMoneyNum(item.debit)}`, colDebitX, ty, {
          fontSize: 7.4,
          minFontSize: 5.6,
          fontStyle: 'bold',
          color: brandNavy,
          align: 'right',
          maxWidthMm: 26,
        });
      } else {
        drawPdfText(doc, '-', colDebitX, ty, { fontSize: 7.4, color: grayText, align: 'right' });
      }

      if (item.credit > 0) {
        drawPdfText(doc, `-${symbol} ${formatMoneyNum(item.credit)}`, colCreditX, ty, {
          fontSize: 7.4,
          minFontSize: 5.6,
          fontStyle: 'bold',
          color: [5, 150, 105],
          align: 'right',
          maxWidthMm: 26,
        });
      } else {
        drawPdfText(doc, '-', colCreditX, ty, { fontSize: 7.4, color: grayText, align: 'right' });
      }

      drawPdfText(doc, `${symbol} ${formatMoneyNum(item.runningBalance)}`, colBalX, ty, {
        fontSize: 7.5,
        minFontSize: 5.6,
        fontStyle: 'bold',
        color: item.runningBalance > 0.005 ? [220, 38, 38] : [5, 150, 105],
        align: 'right',
        maxWidthMm: 26,
      });

      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);
      currentY += rowH;
    });

    // Totals Bar
    if (currentY + 9 > pageHeight - 20) {
      doc.addPage();
      drawContBar();
      currentY = 12;
    }
    doc.setFillColor(238, 242, 255);
    doc.rect(marginX, currentY, contentWidth, 8.5, 'F');
    drawPdfText(doc, L.statementTotals, colDateX, currentY + 5.7, {
      fontSize: 7.6,
      minFontSize: 5.8,
      fontStyle: 'bold',
      color: brandNavy,
      maxWidthMm: 88,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(totalDebits)}`, colDebitX, currentY + 5.7, {
      fontSize: 7.6,
      minFontSize: 5.8,
      fontStyle: 'bold',
      color: brandNavy,
      align: 'right',
      maxWidthMm: 26,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(totalCredits)}`, colCreditX, currentY + 5.7, {
      fontSize: 7.6,
      minFontSize: 5.8,
      fontStyle: 'bold',
      color: [5, 150, 105],
      align: 'right',
      maxWidthMm: 26,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(netBalance)}`, colBalX, currentY + 5.7, {
      fontSize: 7.9,
      minFontSize: 5.8,
      fontStyle: 'bold',
      color: netBalance > 0.005 ? [220, 38, 38] : [5, 150, 105],
      align: 'right',
      maxWidthMm: 26,
    });
    currentY += 12;
  }

  // Section 2: Itemized Stock Returns Log (if applicable)
  const returnEntries = timeline.filter((r) => r.type === 'stock_return');
  if (returnEntries.length > 0) {
    if (currentY > pageHeight - 40) {
      doc.addPage();
      drawContBar();
      currentY = 14;
    }

    drawPdfText(doc, L.sec2StockReturns, marginX, currentY, {
      fontSize: 8.8,
      fontStyle: 'bold',
      color: brandIndigo,
      maxWidthMm: contentWidth,
      truncate: true,
    });
    currentY += 3.5;

    const productReturnedMap: Record<string, { productName: string; totalQty: number; avgPrice: number; totalAmount: number }> = {};
    returnEntries.forEach((r) => {
      const rawReturn = r.rawObject as CustomerReturn | undefined;
      (rawReturn?.items || []).forEach((item) => {
        const key = item.productId || item.productName;
        const qty = safeNum(item.quantity, 1);
        const tot = safeNum(item.total, 0);
        if (productReturnedMap[key]) {
          productReturnedMap[key].totalQty += qty;
          productReturnedMap[key].totalAmount += tot;
          productReturnedMap[key].avgPrice = productReturnedMap[key].totalQty > 0 ? productReturnedMap[key].totalAmount / productReturnedMap[key].totalQty : 0;
        } else {
          productReturnedMap[key] = {
            productName: safeStr(item.productName, L.returnedItemFallback),
            totalQty: qty,
            avgPrice: safeNum(item.price, 0),
            totalAmount: tot,
          };
        }
      });
    });

    const drawReturnHeader = (y: number) => {
      doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
      doc.roundedRect(marginX, y, contentWidth, 8, 1.5, 1.5, 'F');
      drawPdfText(doc, L.thReturnedItemDesc, marginX + 3, y + 5.3, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 84 });
      drawPdfText(doc, L.thQtyReturned, colDebitX, y + 5.3, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 24 });
      drawPdfText(doc, L.thRefundRate, colCreditX, y + 5.3, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 26 });
      drawPdfText(doc, L.thCreditedAmount, colBalX, y + 5.3, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 26 });
      return y + 8.5;
    };

    currentY = drawReturnHeader(currentY);

    Object.values(productReturnedMap).forEach((p, idx) => {
      const pLines = wrapPdfLines(doc, p.productName, 84, 7.5, 'normal', 3);
      const rowH = Math.max(7.8, 3.6 + pLines.length * 3.3 + 2.0);
      if (currentY + rowH > pageHeight - 24) {
        doc.addPage();
        drawContBar();
        currentY = drawReturnHeader(12);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      const ty = currentY + 5.0;
      drawPdfLines(doc, pLines, marginX + 3, ty, { fontSize: 7.5, color: bodyText, maxWidthMm: 84, lineHeightMm: 3.3 });
      drawPdfText(doc, String(p.totalQty), colDebitX, ty, { fontSize: 7.5, color: bodyText, align: 'right', maxWidthMm: 24 });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(p.avgPrice)}`, colCreditX, ty, {
        fontSize: 7.4,
        minFontSize: 5.8,
        color: grayText,
        align: 'right',
        maxWidthMm: 26,
      });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(p.totalAmount)}`, colBalX, ty, {
        fontSize: 7.5,
        minFontSize: 5.8,
        fontStyle: 'bold',
        color: [5, 150, 105],
        align: 'right',
        maxWidthMm: 26,
      });
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);
      currentY += rowH;
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.line(marginX, pageHeight - 13, rightX, pageHeight - 13);
    drawPdfText(doc, `${L.pageLabel} ${i} ${L.ofLabel} ${totalPages} | ${L.customerStmtFooterLeft}`, marginX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      maxWidthMm: contentWidth * 0.56,
      truncate: true,
    });
    drawPdfText(doc, `${safeStr(customer.name, L.clientAccount)} (${safeStr(customer.id)})`, rightX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      align: 'right',
      maxWidthMm: contentWidth * 0.42,
      truncate: true,
    });
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, pageHeight - 2.4, pageWidth + 2, 0.8, 'F');
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, pageHeight - 1.6, pageWidth + 2, 2.6, 'F');
  }

  return doc;
}

export interface BuildCustomersDirectoryStatementParams {
  customers: Customer[];
  invoices: Invoice[];
  customerPayments?: CustomerPayment[];
  customerReturns?: CustomerReturn[];
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl'> &
    Partial<Pick<UserTenant, 'language'>>;
  filterLabel?: string;
  showLogo?: boolean;
  language?: Language;
}

export function buildCustomersDirectoryStatementPdfDoc(params: BuildCustomersDirectoryStatementParams): jsPDF {
  const {
    customers,
    invoices,
    customerPayments = [],
    customerReturns = [],
    tenant,
    filterLabel = 'All Customers',
    showLogo = true,
    language,
  } = params;

  const lang = resolvePdfLanguage(language || tenant.language);
  const L = getPdfLabels(lang);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const rightX = pageWidth - marginX;
  const contentWidth = pageWidth - marginX * 2;
  const symbol = getPdfCurrencySymbol(tenant.currency);

  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const bodyText: [number, number, number] = [51, 65, 85];
  const grayText: [number, number, number] = [100, 116, 139];
  const cardBg: [number, number, number] = [248, 250, 252];
  const borderGray: [number, number, number] = [226, 232, 240];

  const drawContBar = () => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, -1, pageWidth + 2, 5, 'F');
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, 4, pageWidth + 2, 1, 'F');
  };

  const todayTag = new Date().toISOString().split('T')[0].replace(/-/g, '');
  let currentY = renderStatementBrandHeader({
    doc,
    tenant,
    statementTitle: L.customersDirTitle,
    docRefLabel: L.statementRefLabel,
    docRefValue: `CUST-${todayTag}`,
    filterLabel,
    showLogo,
    language: lang,
  });

  const methodTotals: Record<string, number> = { cash: 0, bank: 0, card: 0, other: 0 };
  const addMethodAmount = (methodRaw: string | undefined, amt: number) => {
    if (amt <= 0) return;
    const m = (methodRaw || 'cash').toLowerCase();
    if (m === 'cash' || m === 'bank' || m === 'card') {
      methodTotals[m] += amt;
    } else {
      methodTotals.other += amt;
    }
  };

  type CustomerSummaryRow = {
    customer: Customer;
    invoiceCount: number;
    billed: number;
    credits: number;
    balance: number;
  };

  const consumedInvoiceIds = new Set<string>();
  const rows: CustomerSummaryRow[] = customers.map((cust) => {
    const custInvoices = invoices.filter((inv) => inv.customerId === cust.id && inv.status !== 'normal');
    let billed = 0;
    let credits = 0;

    custInvoices.forEach((inv) => {
      consumedInvoiceIds.add(inv.id);
      const tot = Math.max(0, safeNum(inv.total, 0));
      billed += tot;

      const hist = Array.isArray(inv.paymentHistory) ? inv.paymentHistory : [];
      if (hist.length > 0) {
        hist.forEach((inst) => {
          const amt = Math.max(0, safeNum(inst.amount, 0));
          credits += amt;
          addMethodAmount(inst.method, amt);
        });
      } else {
        const paid = inv.amountPaid !== undefined ? Math.max(0, safeNum(inv.amountPaid, 0)) : inv.status === 'paid' ? tot : 0;
        credits += paid;
        addMethodAmount(inv.paymentMethod, paid);
      }
    });

    customerPayments
      .filter((cp) => cp.customerId === cust.id && (!cp.invoiceId || !consumedInvoiceIds.has(cp.invoiceId)))
      .forEach((pay) => {
        const amt = Math.max(0, safeNum(pay.amount, 0));
        credits += amt;
        addMethodAmount(pay.paymentMethod, amt);
      });

    customerReturns
      .filter((ret) => ret.customerId === cust.id)
      .forEach((ret) => {
        credits += Math.max(0, safeNum(ret.totalAmount, 0));
      });

    const balance = Math.round((billed - credits) * 100) / 100;
    return {
      customer: cust,
      invoiceCount: custInvoices.length,
      billed: Math.round(billed * 100) / 100,
      credits: Math.round(credits * 100) / 100,
      balance,
    };
  });

  rows.sort((a, b) => {
    if (b.balance !== a.balance) return b.balance - a.balance;
    return b.billed - a.billed;
  });

  const grandBilled = rows.reduce((s, r) => s + r.billed, 0);
  const grandCredits = rows.reduce((s, r) => s + r.credits, 0);
  const grandReceivable = rows.reduce((s, r) => s + Math.max(0, r.balance), 0);
  const customersWithDuesCount = rows.filter((r) => r.balance > 0.005).length;

  // 4-Card KPI Strip
  const kpiGap = 3.5;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiH = 18;
  const kpis = [
    { label: L.kpiTotalCustomers, val: `${rows.length} (${customersWithDuesCount} ${L.dueWord})`, color: brandIndigo, bg: cardBg },
    { label: L.kpiTotalBilledSales, val: `${symbol} ${formatMoneyNum(grandBilled)}`, color: brandNavy, bg: cardBg },
    { label: L.kpiCollectedCredits, val: `${symbol} ${formatMoneyNum(grandCredits)}`, color: [5, 150, 105] as [number, number, number], bg: [236, 253, 245] as [number, number, number] },
    { label: L.kpiReceivablesDue, val: `${symbol} ${formatMoneyNum(grandReceivable)}`, color: grandReceivable > 0.005 ? [220, 38, 38] as [number, number, number] : [5, 150, 105] as [number, number, number], bg: grandReceivable > 0.005 ? [254, 242, 242] as [number, number, number] : [236, 253, 245] as [number, number, number] },
  ];

  kpis.forEach((k, idx) => {
    const kx = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(k.bg[0], k.bg[1], k.bg[2]);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.setLineWidth(0.35);
    doc.roundedRect(kx, currentY, kpiW, kpiH, 2, 2, 'FD');
    drawPdfText(doc, k.label, kx + 3.2, currentY + 6.0, {
      fontSize: 6.2,
      fontStyle: 'bold',
      color: grayText,
      maxWidthMm: kpiW - 6.4,
      truncate: true,
    });
    drawPdfText(doc, k.val, kx + 3.2, currentY + 13.4, {
      fontSize: 9.2,
      minFontSize: 6.4,
      fontStyle: 'bold',
      color: k.color,
      maxWidthMm: kpiW - 6.4,
    });
  });

  currentY += kpiH + 5;

  currentY = drawMethodBreakdownStrip({
    doc,
    y: currentY,
    marginX,
    contentWidth,
    symbol,
    title: L.customerCollectionsByMethod,
    methodTotals,
    language: lang,
  });

  // Section 1: Customer Accounts Summary Table
  drawPdfText(doc, L.sec1CustomersRegister, marginX, currentY, {
    fontSize: 8.8,
    fontStyle: 'bold',
    color: brandNavy,
    maxWidthMm: contentWidth,
    truncate: true,
  });
  currentY += 3.5;

  // Separated lanes across A4 width (210mm, marginX=14, rightX=196)
  const colIdxX = marginX + 2.5;
  const colCustX = marginX + 10;
  const colInvX = marginX + 72;
  const colBilledX = marginX + 99;
  const colCreditsX = marginX + 127;
  const colBalX = marginX + 156;
  const colStatusX = rightX - 2.5;

  const drawDirHeader = (y: number) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.roundedRect(marginX, y, contentWidth, 8.5, 1.5, 1.5, 'F');
    drawPdfText(doc, L.thIndex, colIdxX, y + 5.7, { fontSize: 6.9, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 7 });
    drawPdfText(doc, L.thCustomerContact, colCustX, y + 5.7, { fontSize: 6.9, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 52 });
    drawPdfText(doc, L.thInvs, colInvX, y + 5.7, { fontSize: 6.9, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 14 });
    drawPdfText(doc, L.thBilled, colBilledX, y + 5.7, { fontSize: 6.9, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 25 });
    drawPdfText(doc, L.thCredits, colCreditsX, y + 5.7, { fontSize: 6.9, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 25 });
    drawPdfText(doc, L.thBalanceDue, colBalX, y + 5.7, { fontSize: 6.9, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 25 });
    drawPdfText(doc, L.thStatus, colStatusX, y + 5.7, { fontSize: 6.9, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 18 });
    return y + 9;
  };

  currentY = drawDirHeader(currentY);

  if (rows.length === 0) {
    doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
    doc.rect(marginX, currentY, contentWidth, 12, 'F');
    drawPdfText(doc, L.noCustomersFound, marginX + contentWidth / 2, currentY + 7.5, {
      fontSize: 8.5,
      color: grayText,
      align: 'center',
      maxWidthMm: contentWidth - 10,
    });
    currentY += 14;
  } else {
    rows.forEach((r, idx) => {
      const custNameLines = wrapPdfLines(doc, safeStr(r.customer.name, L.clientAccount), 52, 7.6, 'bold', 2);
      const contactParts = [r.customer.phone, r.customer.email].filter(Boolean);
      const contactText = contactParts.length > 0 ? contactParts.join(' | ') : safeStr(r.customer.id);
      const contactLines = wrapPdfLines(doc, contactText, 52, 6.4, 'normal', 2);

      const rowH = Math.max(9.5, 3.8 + custNameLines.length * 3.4 + contactLines.length * 2.9 + 2.0);
      if (currentY + rowH > pageHeight - 24) {
        doc.addPage();
        drawContBar();
        currentY = drawDirHeader(12);
      }

      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }

      const ty = currentY + 4.8;
      drawPdfText(doc, String(idx + 1), colIdxX, ty, { fontSize: 7.2, color: grayText });
      const nextCustY = drawPdfLines(doc, custNameLines, colCustX, ty - 0.3, {
        fontSize: 7.6,
        fontStyle: 'bold',
        color: brandNavy,
        maxWidthMm: 52,
        lineHeightMm: 3.4,
      });
      drawPdfLines(doc, contactLines, colCustX, nextCustY + 0.3, {
        fontSize: 6.4,
        color: grayText,
        maxWidthMm: 52,
        lineHeightMm: 2.9,
      });

      drawPdfText(doc, String(r.invoiceCount), colInvX, ty, { fontSize: 7.3, color: bodyText, align: 'right', maxWidthMm: 9 });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(r.billed)}`, colBilledX, ty, {
        fontSize: 7.3,
        minFontSize: 5.5,
        fontStyle: 'bold',
        color: brandNavy,
        align: 'right',
        maxWidthMm: 25,
      });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(r.credits)}`, colCreditsX, ty, {
        fontSize: 7.3,
        minFontSize: 5.5,
        fontStyle: 'bold',
        color: [5, 150, 105],
        align: 'right',
        maxWidthMm: 25,
      });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(r.balance)}`, colBalX, ty, {
        fontSize: 7.4,
        minFontSize: 5.5,
        fontStyle: 'bold',
        color: r.balance > 0.005 ? [220, 38, 38] : [5, 150, 105],
        align: 'right',
        maxWidthMm: 25,
      });

      const statusTxt = r.balance > 0.005 ? L.statusDue : r.balance < -0.005 ? L.statusAdvance : L.statusSettled;
      const statusCol: [number, number, number] = r.balance > 0.005 ? [220, 38, 38] : r.balance < -0.005 ? brandIndigo : [5, 150, 105];
      drawPdfText(doc, statusTxt, colStatusX, ty, {
        fontSize: 6.7,
        minFontSize: 5.2,
        fontStyle: 'bold',
        color: statusCol,
        align: 'right',
        maxWidthMm: 18,
      });

      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);
      currentY += rowH;
    });

    if (currentY + 9 > pageHeight - 20) {
      doc.addPage();
      drawContBar();
      currentY = 12;
    }
    doc.setFillColor(238, 242, 255);
    doc.rect(marginX, currentY, contentWidth, 8.5, 'F');
    drawPdfText(doc, L.totalsUpper, colIdxX, currentY + 5.7, { fontSize: 7.5, minFontSize: 5.6, fontStyle: 'bold', color: brandNavy, maxWidthMm: 60 });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(grandBilled)}`, colBilledX, currentY + 5.7, {
      fontSize: 7.5,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: brandNavy,
      align: 'right',
      maxWidthMm: 25,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(grandCredits)}`, colCreditsX, currentY + 5.7, {
      fontSize: 7.5,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: [5, 150, 105],
      align: 'right',
      maxWidthMm: 25,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(grandReceivable)}`, colBalX, currentY + 5.7, {
      fontSize: 7.7,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: grandReceivable > 0.005 ? [220, 38, 38] : [5, 150, 105],
      align: 'right',
      maxWidthMm: 25,
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.line(marginX, pageHeight - 13, rightX, pageHeight - 13);
    drawPdfText(doc, `${L.pageLabel} ${i} ${L.ofLabel} ${totalPages} | ${L.customersDirFooterLeft}`, marginX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      maxWidthMm: contentWidth * 0.56,
      truncate: true,
    });
    drawPdfText(doc, L.customersDirFooterRight, rightX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      align: 'right',
      maxWidthMm: contentWidth * 0.42,
      truncate: true,
    });
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, pageHeight - 2.4, pageWidth + 2, 0.8, 'F');
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, pageHeight - 1.6, pageWidth + 2, 2.6, 'F');
  }

  return doc;
}

export interface BuildDashboardProfitLossParams {
  tenant: Pick<UserTenant, 'id' | 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl'> &
    Partial<Pick<UserTenant, 'language'>>;
  stats: DashboardStats;
  sales: Sale[];
  invoices: Invoice[];
  expenses: Expense[];
  purchases: PurchaseRecord[];
  products: Product[];
  customers: Customer[];
  customerReturns?: CustomerReturn[];
  scopeLabel?: string;
  showLogo?: boolean;
  language?: Language;
}

export function buildDashboardProfitLossPdfDoc(params: BuildDashboardProfitLossParams): jsPDF {
  const {
    tenant,
    stats,
    sales,
    invoices,
    expenses,
    purchases,
    products,
    customers,
    customerReturns = [],
    scopeLabel = 'Business P&L Overview',
    showLogo = true,
    language,
  } = params;

  const lang = resolvePdfLanguage(language || tenant.language);
  const L = getPdfLabels(lang);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const rightX = pageWidth - marginX;
  const contentWidth = pageWidth - marginX * 2;
  const symbol = getPdfCurrencySymbol(tenant.currency);

  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const darkNeutral: [number, number, number] = [15, 23, 42];
  const bodyText: [number, number, number] = [51, 65, 85];
  const grayText: [number, number, number] = [100, 116, 139];
  const cardBg: [number, number, number] = [248, 250, 252];
  const borderGray: [number, number, number] = [226, 232, 240];

  const drawContBar = () => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, -1, pageWidth + 2, 5, 'F');
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, 4, pageWidth + 2, 1, 'F');
  };

  const ensureSpace = (neededMm: number, curY: number): number => {
    if (curY + neededMm > pageHeight - 20) {
      doc.addPage();
      drawContBar();
      return 12;
    }
    return curY;
  };

  const todayTag = new Date().toISOString().split('T')[0].replace(/-/g, '');
  let currentY = renderStatementBrandHeader({
    doc,
    tenant,
    statementTitle: L.pnlTitle,
    docRefLabel: L.reportRefLabel,
    docRefValue: `PNL-${todayTag}`,
    filterLabel: scopeLabel,
    showLogo,
    language: lang,
  });

  const totalSales = safeNum(stats.totalSales, 0);
  const totalExpenses = safeNum(stats.totalExpenses, 0);
  const netProfit = safeNum(stats.profit, totalSales - totalExpenses);
  const collectedSales = safeNum(stats.collectedSales, totalSales);
  const pendingReceivables = safeNum(stats.pendingReceivables, 0);
  const totalInvoiced = safeNum(stats.totalInvoiced, 0);
  const invoiceCount = safeNum(stats.invoiceCount, invoices.length);
  const unpaidInvoiceCount = safeNum(stats.unpaidInvoiceCount, 0);

  const isLoss = netProfit < -0.01;
  const isProfit = netProfit > 0.01;
  const marginPct =
    totalSales > 0
      ? ((netProfit / totalSales) * 100).toFixed(1)
      : totalExpenses > 0
      ? '-100.0'
      : '0.0';

  const totalPurchasesCost = purchases.reduce((sum, p) => sum + Math.max(0, safeNum(p.totalCost, 0)), 0);
  const totalPurchasesPaid = purchases.reduce((sum, p) => sum + getPurchasePaymentAmounts(p).amountPaid, 0);
  const totalPurchasesDue = purchases.reduce((sum, p) => sum + getPurchasePaymentAmounts(p).balanceDue, 0);
  const totalReturns = customerReturns.reduce((sum, r) => sum + Math.max(0, safeNum(r.totalAmount, 0)), 0);

  const inventoryCostValue = products.reduce(
    (sum, p) => sum + Math.max(0, safeNum(p.stock, 0)) * Math.max(0, safeNum(p.cost, 0)),
    0
  );
  const inventoryRetailValue = products.reduce(
    (sum, p) => sum + Math.max(0, safeNum(p.stock, 0)) * Math.max(0, safeNum(p.price, 0)),
    0
  );
  const criticalProducts = products.filter((p) => safeNum(p.stock, 0) <= safeNum(p.minStockAlert, 0));

  // Compute collected sales breakdown by payment method (deduplicating sales linked to invoices)
  const collectionMethodTotals: Record<string, number> = { cash: 0, bank: 0, card: 0, other: 0 };
  const addCollectionMethod = (rawMethod: string | undefined, amt: number) => {
    if (amt <= 0) return;
    const mKey = (rawMethod || 'cash').toLowerCase();
    if (mKey === 'cash' || mKey === 'bank' || mKey === 'card') {
      collectionMethodTotals[mKey] += amt;
    } else {
      collectionMethodTotals.other += amt;
    }
  };
  const invLookup = new Map<string, Invoice>();
  invoices.forEach((inv) => {
    if (inv?.id) invLookup.set(inv.id, inv);
  });
  const accountedInvIds = new Set<string>();

  const recordInvCollection = (inv: Invoice) => {
    if (accountedInvIds.has(inv.id) || inv.status === 'normal') return;
    accountedInvIds.add(inv.id);
    const hist = Array.isArray(inv.paymentHistory) ? inv.paymentHistory : [];
    if (hist.length > 0) {
      hist.forEach((h) => addCollectionMethod(h.method || inv.paymentMethod, Math.max(0, safeNum(h.amount, 0))));
    } else {
      const paid = inv.status === 'paid'
        ? Math.max(0, safeNum(inv.total, 0))
        : Math.max(0, safeNum(inv.amountPaid, 0));
      addCollectionMethod(inv.paymentMethod === 'credit' ? 'cash' : inv.paymentMethod, paid);
    }
  };

  sales.forEach((s) => {
    const linked = s.invoiceId ? invLookup.get(s.invoiceId) : undefined;
    if (linked) {
      recordInvCollection(linked);
    } else if (s.paymentMethod !== 'credit' && !s.isCredit) {
      addCollectionMethod(s.paymentMethod, Math.max(0, safeNum(s.amount, 0)));
    }
  });
  invoices.forEach((inv) => recordInvCollection(inv));

  // Executive Net Profit / Loss Banner (Dynamic height so left lines never collide with right figure)
  const bannerFill: [number, number, number] = isLoss
    ? [254, 242, 242]
    : isProfit
    ? [236, 253, 245]
    : [238, 242, 255];
  const bannerBorder: [number, number, number] = isLoss
    ? [254, 202, 202]
    : isProfit
    ? [167, 243, 208]
    : [199, 210, 254];
  const bannerAccent: [number, number, number] = isLoss
    ? [220, 38, 38]
    : isProfit
    ? [5, 150, 105]
    : brandIndigo;

  const leftBannerW = contentWidth * 0.60;
  const rightBannerW = contentWidth * 0.34;
  const statusTag = isLoss ? L.netOperatingLoss : isProfit ? L.netOperatingProfit : L.breakEvenPosition;
  const formulaStr = `${L.grossRevenueWord} (${symbol} ${formatMoneyNum(totalSales)}) ${L.minusOperatingExpensesWord} (${symbol} ${formatMoneyNum(totalExpenses)})`;
  const metaSubStr = `${L.operatingMarginColon} ${marginPct}%  |  ${L.activeCustomersColon} ${customers.length}  |  ${L.catalogSkusColon} ${products.length}`;

  const formulaLines = wrapPdfLines(doc, formulaStr, leftBannerW, 7.8, 'normal', 2);
  const metaSubLines = wrapPdfLines(doc, metaSubStr, leftBannerW, 7.1, 'normal', 2);
  const bannerH = Math.max(22, 10.5 + formulaLines.length * 3.5 + metaSubLines.length * 3.2 + 2.5);

  doc.setFillColor(bannerFill[0], bannerFill[1], bannerFill[2]);
  doc.setDrawColor(bannerBorder[0], bannerBorder[1], bannerBorder[2]);
  doc.setLineWidth(0.4);
  doc.roundedRect(marginX, currentY, contentWidth, bannerH, 2.2, 2.2, 'FD');
  doc.setFillColor(bannerAccent[0], bannerAccent[1], bannerAccent[2]);
  doc.rect(marginX, currentY + 2.5, 1.8, bannerH - 5, 'F');

  drawPdfText(doc, statusTag, marginX + 5.5, currentY + 6.4, {
    fontSize: 7.5,
    fontStyle: 'bold',
    color: bannerAccent,
    maxWidthMm: leftBannerW,
    truncate: true,
  });
  const afterFormulaY = drawPdfLines(doc, formulaLines, marginX + 5.5, currentY + 11.4, {
    fontSize: 7.8,
    color: bodyText,
    maxWidthMm: leftBannerW,
    lineHeightMm: 3.5,
  });
  drawPdfLines(doc, metaSubLines, marginX + 5.5, afterFormulaY + 0.6, {
    fontSize: 7.1,
    color: grayText,
    maxWidthMm: leftBannerW,
    lineHeightMm: 3.2,
  });

  const profitSign = isLoss ? '-' : isProfit ? '+' : '';
  drawPdfText(doc, `${profitSign}${symbol} ${formatMoneyNum(Math.abs(netProfit))}`, rightX - 4.5, currentY + bannerH * 0.5, {
    fontSize: 15,
    minFontSize: 8.5,
    fontStyle: 'bold',
    color: bannerAccent,
    align: 'right',
    maxWidthMm: rightBannerW,
  });
  drawPdfText(doc, isLoss ? L.inLossTag : isProfit ? L.inProfitTag : L.breakEvenTag, rightX - 4.5, currentY + bannerH - 4.5, {
    fontSize: 7.4,
    fontStyle: 'bold',
    color: bannerAccent,
    align: 'right',
    maxWidthMm: rightBannerW,
    truncate: true,
  });

  currentY += bannerH + 5;

  // 4-Card Executive KPI Strip
  const kpiGap = 3.5;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiH = 18.5;
  const kpis = [
    {
      label: L.kpiTotalSalesRevenue,
      val: `${symbol} ${formatMoneyNum(totalSales)}`,
      sub: `${sales.length} POS / ${invoiceCount} ${L.invShort}`,
      color: brandNavy,
      bg: cardBg,
    },
    {
      label: L.kpiTotalExpenses,
      val: `-${symbol} ${formatMoneyNum(totalExpenses)}`,
      sub: `${expenses.length} ${L.entriesWord}`,
      color: [220, 38, 38] as [number, number, number],
      bg: [254, 242, 242] as [number, number, number],
    },
    {
      label: L.kpiCollectedCashBank,
      val: `${symbol} ${formatMoneyNum(collectedSales)}`,
      sub: L.settledReceiptsSub,
      color: [5, 150, 105] as [number, number, number],
      bg: [236, 253, 245] as [number, number, number],
    },
    {
      label: L.kpiPendingReceivables,
      val: `${symbol} ${formatMoneyNum(pendingReceivables)}`,
      sub: `${unpaidInvoiceCount} ${L.unpaidBillsWord}`,
      color: pendingReceivables > 0.005 ? ([217, 119, 6] as [number, number, number]) : ([5, 150, 105] as [number, number, number]),
      bg: pendingReceivables > 0.005 ? ([255, 251, 235] as [number, number, number]) : cardBg,
    },
  ];

  kpis.forEach((k, idx) => {
    const kx = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(k.bg[0], k.bg[1], k.bg[2]);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.setLineWidth(0.35);
    doc.roundedRect(kx, currentY, kpiW, kpiH, 2, 2, 'FD');
    drawPdfText(doc, k.label, kx + 3.2, currentY + 5.6, {
      fontSize: 6.1,
      fontStyle: 'bold',
      color: grayText,
      maxWidthMm: kpiW - 6.4,
      truncate: true,
    });
    drawPdfText(doc, k.val, kx + 3.2, currentY + 11.4, {
      fontSize: 9,
      minFontSize: 6.2,
      fontStyle: 'bold',
      color: k.color,
      maxWidthMm: kpiW - 6.4,
    });
    drawPdfText(doc, k.sub, kx + 3.2, currentY + 16.0, {
      fontSize: 6.2,
      color: grayText,
      maxWidthMm: kpiW - 6.4,
      truncate: true,
    });
  });

  currentY += kpiH + 5;

  // Payment Method Collections Strip
  currentY = drawMethodBreakdownStrip({
    doc,
    y: currentY,
    marginX,
    contentWidth,
    symbol,
    title: L.salesReceiptsByMethod,
    methodTotals: collectionMethodTotals,
    language: lang,
  });

  // Section 1: Consolidated Profit & Loss Balance Sheet
  drawPdfText(doc, L.sec1ConsolidatedPnl, marginX, currentY, {
    fontSize: 8.8,
    fontStyle: 'bold',
    color: brandNavy,
    maxWidthMm: contentWidth,
    truncate: true,
  });
  currentY += 3.5;

  const pnlAccX = marginX + 3.5;
  const pnlDetX = marginX + 82;
  const pnlAmtX = rightX - 3.5;
  const pnlAccMaxW = 75;
  const pnlDetMaxW = 62;

  const drawSummaryHeader = (y: number) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.roundedRect(marginX, y, contentWidth, 8, 1.5, 1.5, 'F');
    drawPdfText(doc, L.thFinancialAccount, pnlAccX, y + 5.3, { fontSize: 7.2, minFontSize: 5.5, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: pnlAccMaxW });
    drawPdfText(doc, L.thDetailsVolume, pnlDetX, y + 5.3, { fontSize: 7.2, minFontSize: 5.5, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: pnlDetMaxW });
    drawPdfText(doc, L.thAmount, pnlAmtX, y + 5.3, { fontSize: 7.2, minFontSize: 5.5, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 34 });
    return y + 8.3;
  };

  currentY = drawSummaryHeader(currentY);

  const summaryRows: Array<{ label: string; detail: string; amount: string; color: [number, number, number]; highlight?: boolean }> = [
    {
      label: L.pnlRowGrossSales,
      detail: `${sales.length} ${L.pnlRowGrossSalesDet}`,
      amount: `${symbol} ${formatMoneyNum(totalSales)}`,
      color: brandNavy,
    },
    {
      label: L.pnlRowTotalInvoiced,
      detail: `${invoiceCount} ${L.pnlRowTotalInvoicedDet}`,
      amount: `${symbol} ${formatMoneyNum(totalInvoiced)}`,
      color: bodyText,
    },
    {
      label: L.pnlRowCollections,
      detail: L.pnlRowCollectionsDet,
      amount: `${symbol} ${formatMoneyNum(collectedSales)}`,
      color: [5, 150, 105],
    },
    {
      label: L.pnlRowPendingRec,
      detail: `${unpaidInvoiceCount} ${L.pnlRowPendingRecDet}`,
      amount: `${symbol} ${formatMoneyNum(pendingReceivables)}`,
      color: pendingReceivables > 0.005 ? [217, 119, 6] : grayText,
    },
    {
      label: L.pnlRowExpenses,
      detail: `${expenses.length} ${L.pnlRowExpensesDet}`,
      amount: `-${symbol} ${formatMoneyNum(totalExpenses)}`,
      color: [220, 38, 38],
    },
    {
      label: L.pnlRowPurchases,
      detail: `${purchases.length} ${L.ordersWord} (${L.thPaid}: ${symbol} ${formatMoneyNum(totalPurchasesPaid)} | ${L.thDue}: ${symbol} ${formatMoneyNum(totalPurchasesDue)})`,
      amount: `${symbol} ${formatMoneyNum(totalPurchasesCost)}`,
      color: brandIndigo,
    },
    {
      label: L.pnlRowReturns,
      detail: `${customerReturns.length} ${L.pnlRowReturnsDet}`,
      amount: `${symbol} ${formatMoneyNum(totalReturns)}`,
      color: bodyText,
    },
    {
      label: L.pnlRowInventory,
      detail: `${products.length} ${L.thSku} (${L.retailWord} ${symbol} ${formatMoneyNum(inventoryRetailValue)} | ${L.lowStockWord} ${criticalProducts.length})`,
      amount: `${symbol} ${formatMoneyNum(inventoryCostValue)}`,
      color: bodyText,
    },
    {
      label: isLoss ? L.netOperatingLoss : isProfit ? L.netOperatingProfit : L.netBreakEvenResult,
      detail: `${L.netMarginColon} ${marginPct}%`,
      amount: `${profitSign}${symbol} ${formatMoneyNum(Math.abs(netProfit))}`,
      color: bannerAccent,
      highlight: true,
    },
  ];

  summaryRows.forEach((row, idx) => {
    const labelFont = row.highlight ? 8.2 : 7.6;
    const labelLines = wrapPdfLines(doc, row.label, pnlAccMaxW, labelFont, 'bold', 2);
    const detailLines = wrapPdfLines(doc, row.detail, pnlDetMaxW, 7.1, 'normal', 3);
    const maxLinesCount = Math.max(labelLines.length, detailLines.length, 1);
    const rowH = Math.max(row.highlight ? 9.5 : 8.0, 3.6 + maxLinesCount * 3.3 + 2.2);

    if (currentY + rowH > pageHeight - 20) {
      doc.addPage();
      drawContBar();
      currentY = drawSummaryHeader(12);
    }

    if (row.highlight) {
      doc.setFillColor(bannerFill[0], bannerFill[1], bannerFill[2]);
      doc.rect(marginX, currentY, contentWidth, rowH, 'F');
    } else if (idx % 2 === 1) {
      doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
      doc.rect(marginX, currentY, contentWidth, rowH, 'F');
    }

    const ty = currentY + (row.highlight ? 5.6 : 5.1);
    drawPdfLines(doc, labelLines, pnlAccX, ty, {
      fontSize: labelFont,
      fontStyle: 'bold',
      color: row.highlight ? bannerAccent : darkNeutral,
      maxWidthMm: pnlAccMaxW,
      lineHeightMm: 3.4,
    });
    drawPdfLines(doc, detailLines, pnlDetX, ty, {
      fontSize: 7.1,
      color: grayText,
      maxWidthMm: pnlDetMaxW,
      lineHeightMm: 3.3,
    });
    drawPdfText(doc, row.amount, pnlAmtX, ty, {
      fontSize: row.highlight ? 8.7 : 7.8,
      minFontSize: 6.0,
      fontStyle: 'bold',
      color: row.color,
      align: 'right',
      maxWidthMm: 34,
    });
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.setLineWidth(0.2);
    doc.line(marginX, currentY + rowH, rightX, currentY + rowH);
    currentY += rowH;
  });

  currentY += 7;

  // Section 2: Expense Breakdown by Category
  const expCatMap: Record<string, { amount: number; count: number }> = {};
  expenses.forEach((exp) => {
    const cat = translatePdfCategory(exp.category || 'General Expenses', lang);
    if (!expCatMap[cat]) expCatMap[cat] = { amount: 0, count: 0 };
    expCatMap[cat].amount += Math.max(0, safeNum(exp.amount, 0));
    expCatMap[cat].count += 1;
  });
  const sortedCategories = Object.entries(expCatMap).sort((a, b) => b[1].amount - a[1].amount);

  if (sortedCategories.length > 0) {
    currentY = ensureSpace(24, currentY);
    drawPdfText(doc, `2. ${L.secExpenseBreakdown} (${sortedCategories.length})`, marginX, currentY, {
      fontSize: 8.8,
      fontStyle: 'bold',
      color: brandNavy,
      maxWidthMm: contentWidth,
      truncate: true,
    });
    currentY += 3.5;

    const catEntriesX = marginX + 102;
    const catShareX = marginX + 134;
    const catTotalX = rightX - 3.5;

    const drawCatHeader = (y: number) => {
      doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
      doc.roundedRect(marginX, y, contentWidth, 7.8, 1.5, 1.5, 'F');
      drawPdfText(doc, L.thCategory, marginX + 3.5, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 82 });
      drawPdfText(doc, L.thEntries, catEntriesX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 18 });
      drawPdfText(doc, L.thSharePct, catShareX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 24 });
      drawPdfText(doc, L.thTotalAmount, catTotalX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 40 });
      return y + 8;
    };

    currentY = drawCatHeader(currentY);

    sortedCategories.forEach(([cat, info], idx) => {
      const catLines = wrapPdfLines(doc, cat, 82, 7.5, 'bold', 2);
      const rowH = Math.max(7.6, 3.5 + catLines.length * 3.3 + 2.0);
      if (currentY + rowH > pageHeight - 20) {
        doc.addPage();
        drawContBar();
        currentY = drawCatHeader(12);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      const sharePct = totalExpenses > 0 ? ((info.amount / totalExpenses) * 100).toFixed(1) : '0.0';
      const ty = currentY + 4.9;
      drawPdfLines(doc, catLines, marginX + 3.5, ty, { fontSize: 7.5, fontStyle: 'bold', color: darkNeutral, maxWidthMm: 82, lineHeightMm: 3.3 });
      drawPdfText(doc, String(info.count), catEntriesX, ty, { fontSize: 7.5, color: bodyText, align: 'right', maxWidthMm: 16 });
      drawPdfText(doc, `${sharePct}%`, catShareX, ty, { fontSize: 7.5, color: grayText, align: 'right', maxWidthMm: 22 });
      drawPdfText(doc, `-${symbol} ${formatMoneyNum(info.amount)}`, catTotalX, ty, {
        fontSize: 7.5,
        minFontSize: 5.8,
        fontStyle: 'bold',
        color: [220, 38, 38],
        align: 'right',
        maxWidthMm: 40,
      });
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);
      currentY += rowH;
    });

    // Expense Category Totals Bar
    currentY = ensureSpace(9, currentY);
    doc.setFillColor(254, 242, 242);
    doc.rect(marginX, currentY, contentWidth, 8, 'F');
    drawPdfText(doc, L.totalOperatingExpenses, marginX + 3.5, currentY + 5.2, { fontSize: 7.3, minFontSize: 5.6, fontStyle: 'bold', color: [185, 28, 28], maxWidthMm: 82 });
    drawPdfText(doc, String(expenses.length), catEntriesX, currentY + 5.2, { fontSize: 7.4, fontStyle: 'bold', color: bodyText, align: 'right' });
    drawPdfText(doc, totalExpenses > 0 ? '100.0%' : '0.0%', catShareX, currentY + 5.2, { fontSize: 7.4, color: grayText, align: 'right' });
    drawPdfText(doc, `-${symbol} ${formatMoneyNum(totalExpenses)}`, catTotalX, currentY + 5.2, {
      fontSize: 7.7,
      minFontSize: 5.8,
      fontStyle: 'bold',
      color: [220, 38, 38],
      align: 'right',
      maxWidthMm: 40,
    });
    currentY += 11;
  }

  // Section 3: Best Selling Products Performance
  const productPerfMap: Record<string, { id: string; name: string; quantity: number; revenue: number }> = {};
  invoices.forEach((inv) => {
    (inv.items || []).forEach((it) => {
      const key = it.productId || it.productName;
      if (!key) return;
      if (!productPerfMap[key]) {
        productPerfMap[key] = {
          id: it.productId || key,
          name: safeStr(it.productName, L.merchandiseStock),
          quantity: 0,
          revenue: 0,
        };
      }
      productPerfMap[key].quantity += safeNum(it.quantity, 0);
      productPerfMap[key].revenue += safeNum(it.total, 0);
    });
  });
  const topProducts = Object.values(productPerfMap).sort((a, b) => b.quantity - a.quantity).slice(0, 10);

  let sectionNum = sortedCategories.length > 0 ? 3 : 2;

  if (topProducts.length > 0) {
    currentY = ensureSpace(24, currentY);
    drawPdfText(doc, `${sectionNum}. ${L.secTopProducts} (${topProducts.length})`, marginX, currentY, {
      fontSize: 8.8,
      fontStyle: 'bold',
      color: brandNavy,
      maxWidthMm: contentWidth,
      truncate: true,
    });
    currentY += 3.5;
    sectionNum += 1;

    const topQtyX = marginX + 115;
    const topStockX = marginX + 141;
    const topRevX = rightX - 3.5;

    const drawTopHeader = (y: number) => {
      doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
      doc.roundedRect(marginX, y, contentWidth, 7.8, 1.5, 1.5, 'F');
      drawPdfText(doc, L.thRank, marginX + 3.5, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 12 });
      drawPdfText(doc, L.thProductName, marginX + 17, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 81 });
      drawPdfText(doc, L.thQtySold, topQtyX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 20 });
      drawPdfText(doc, L.thInHand, topStockX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 20 });
      drawPdfText(doc, L.thRevenue, topRevX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 34 });
      return y + 8;
    };

    currentY = drawTopHeader(currentY);

    topProducts.forEach((tp, idx) => {
      const nameLines = wrapPdfLines(doc, tp.name, 81, 7.4, 'bold', 2);
      const rowH = Math.max(7.6, 3.5 + nameLines.length * 3.3 + 2.0);
      if (currentY + rowH > pageHeight - 20) {
        doc.addPage();
        drawContBar();
        currentY = drawTopHeader(12);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      const catalogProd = products.find((p) => p.id === tp.id || p.name === tp.name);
      const ty = currentY + 4.9;
      drawPdfText(doc, `#${idx + 1}`, marginX + 3.5, ty, { fontSize: 7.4, fontStyle: 'bold', color: brandIndigo });
      drawPdfLines(doc, nameLines, marginX + 17, ty, { fontSize: 7.4, fontStyle: 'bold', color: darkNeutral, maxWidthMm: 81, lineHeightMm: 3.3 });
      drawPdfText(doc, `${tp.quantity}`, topQtyX, ty, { fontSize: 7.4, color: bodyText, align: 'right', maxWidthMm: 16 });
      drawPdfText(doc, catalogProd ? `${catalogProd.stock}` : '-', topStockX, ty, { fontSize: 7.4, color: grayText, align: 'right', maxWidthMm: 20 });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(tp.revenue)}`, topRevX, ty, {
        fontSize: 7.5,
        minFontSize: 5.8,
        fontStyle: 'bold',
        color: [5, 150, 105],
        align: 'right',
        maxWidthMm: 34,
      });
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);
      currentY += rowH;
    });

    currentY += 7;
  }

  // Combined Recent Income Stream (Sales + Unlinked Non-Seed Invoices)
  const linkedInvIds = new Set(sales.map((s) => s.invoiceId).filter(Boolean) as string[]);
  const incomeRows = [
    ...sales.map((s) => ({
      date: safeStr((s.date || '').split(' ')[0], '-'),
      party: safeStr(s.customerName, L.walkInCustomer),
      desc: safeStr(s.description || (s.category ? translatePdfCategory(s.category, lang) : ''), L.saleFallback),
      method: translatePdfMethod(s.paymentMethod, lang),
      amount: safeNum(s.amount, 0),
    })),
    ...invoices
      .filter((inv) => {
        const idStr = safeStr(inv.id, '');
        const numStr = safeStr(inv.invoiceNumber, '');
        const isSeed = idStr.startsWith('INV-SEED-') || numStr.startsWith('INV-00');
        return !linkedInvIds.has(inv.id) && !isSeed;
      })
      .map((inv) => {
        const itemPreview = (inv.items || [])
          .slice(0, 2)
          .map((it) => `${safeNum(it.quantity, 1)}x ${safeStr(it.productName, L.merchandiseStock)}`)
          .join(', ');
        return {
          date: safeStr((inv.date || '').split(' ')[0], '-'),
          party: safeStr(inv.customerName, L.clientAccount),
          desc: `${L.invoiceShortPrefix} #${safeStr(inv.invoiceNumber, inv.id)}${itemPreview ? ` (${itemPreview})` : ''}`,
          method: translatePdfMethod(inv.paymentMethod || (inv.status === 'unpaid' || inv.status === 'overdue' ? 'credit' : 'bank'), lang),
          amount: safeNum(inv.total, 0),
        };
      }),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 20);

  if (incomeRows.length > 0) {
    currentY = ensureSpace(24, currentY);
    drawPdfText(doc, `${sectionNum}. ${L.secIncomeStream} (${L.latestWord} ${incomeRows.length})`, marginX, currentY, {
      fontSize: 8.8,
      fontStyle: 'bold',
      color: brandNavy,
      maxWidthMm: contentWidth,
      truncate: true,
    });
    currentY += 3.5;
    sectionNum += 1;

    const incDateX = marginX + 3;
    const incCustX = marginX + 24;
    const incDescX = marginX + 66;
    const incMethX = marginX + 121;
    const incAmtX = rightX - 3;

    const drawIncHeader = (y: number) => {
      doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
      doc.roundedRect(marginX, y, contentWidth, 7.8, 1.5, 1.5, 'F');
      drawPdfText(doc, L.thDate, incDateX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 19 });
      drawPdfText(doc, L.thCustomer, incCustX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 40 });
      drawPdfText(doc, L.thParticulars, incDescX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 52 });
      drawPdfText(doc, L.thMethod, incMethX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 20 });
      drawPdfText(doc, L.thAmount, incAmtX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 34 });
      return y + 8;
    };

    currentY = drawIncHeader(currentY);

    incomeRows.forEach((r, idx) => {
      const partyLines = wrapPdfLines(doc, r.party, 40, 7.3, 'bold', 2);
      const descLines = wrapPdfLines(doc, r.desc, 52, 7.1, 'normal', 2);
      const rowH = Math.max(7.6, 3.5 + Math.max(partyLines.length, descLines.length, 1) * 3.3 + 2.0);
      if (currentY + rowH > pageHeight - 20) {
        doc.addPage();
        drawContBar();
        currentY = drawIncHeader(12);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      const ty = currentY + 4.9;
      drawPdfText(doc, r.date, incDateX, ty, { fontSize: 7.0, color: grayText, maxWidthMm: 19, truncate: true });
      drawPdfLines(doc, partyLines, incCustX, ty, { fontSize: 7.3, fontStyle: 'bold', color: darkNeutral, maxWidthMm: 40, lineHeightMm: 3.3 });
      drawPdfLines(doc, descLines, incDescX, ty, { fontSize: 7.1, color: bodyText, maxWidthMm: 52, lineHeightMm: 3.3 });
      drawPdfText(doc, r.method, incMethX, ty, { fontSize: 6.8, minFontSize: 5.4, fontStyle: 'bold', color: brandIndigo, maxWidthMm: 20 });
      drawPdfText(doc, `+${symbol} ${formatMoneyNum(r.amount)}`, incAmtX, ty, {
        fontSize: 7.4,
        minFontSize: 5.8,
        fontStyle: 'bold',
        color: [5, 150, 105],
        align: 'right',
        maxWidthMm: 34,
      });
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);
      currentY += rowH;
    });

    currentY += 7;
  }

  // Recent Operating Expenses
  const recentExpenses = [...expenses]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 20);

  if (recentExpenses.length > 0) {
    currentY = ensureSpace(24, currentY);
    drawPdfText(doc, `${sectionNum}. ${L.secExpenseOutflows} (${L.latestWord} ${recentExpenses.length})`, marginX, currentY, {
      fontSize: 8.8,
      fontStyle: 'bold',
      color: brandNavy,
      maxWidthMm: contentWidth,
      truncate: true,
    });
    currentY += 3.5;
    sectionNum += 1;

    const expDateX = marginX + 3;
    const expVendX = marginX + 24;
    const expDescX = marginX + 70;
    const expAmtX = rightX - 3;

    const drawExpHeader = (y: number) => {
      doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
      doc.roundedRect(marginX, y, contentWidth, 7.8, 1.5, 1.5, 'F');
      drawPdfText(doc, L.thDate, expDateX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 19 });
      drawPdfText(doc, L.thRecipientVendor, expVendX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 44 });
      drawPdfText(doc, L.thCategoryDescMethod, expDescX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 72 });
      drawPdfText(doc, L.thAmount, expAmtX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 34 });
      return y + 8;
    };

    currentY = drawExpHeader(currentY);

    recentExpenses.forEach((e, idx) => {
      const vendStr = safeStr(e.recipient, L.vendorRecipient);
      const statusStr = translatePdfStatus(e.paymentStatus === 'partial' ? 'PARTIAL' : (e.paymentStatus || 'paid'), lang);
      const translatedCat = translatePdfCategory(e.category || 'General', lang);
      const translatedMeth = translatePdfMethod(e.paymentMethod, lang);
      const descStr = `${translatedCat}${e.description ? ` - ${e.description}` : ''} [${translatedMeth} • ${statusStr}]`;
      const vendLines = wrapPdfLines(doc, vendStr, 44, 7.3, 'bold', 2);
      const descLines = wrapPdfLines(doc, descStr, 72, 7.1, 'normal', 3);
      const rowH = Math.max(7.6, 3.5 + Math.max(vendLines.length, descLines.length, 1) * 3.3 + 2.0);

      if (currentY + rowH > pageHeight - 20) {
        doc.addPage();
        drawContBar();
        currentY = drawExpHeader(12);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      const ty = currentY + 4.9;
      drawPdfText(doc, safeStr(e.date, '-'), expDateX, ty, { fontSize: 7.0, color: grayText, maxWidthMm: 19, truncate: true });
      drawPdfLines(doc, vendLines, expVendX, ty, { fontSize: 7.3, fontStyle: 'bold', color: darkNeutral, maxWidthMm: 44, lineHeightMm: 3.3 });
      drawPdfLines(doc, descLines, expDescX, ty, { fontSize: 7.1, color: bodyText, maxWidthMm: 72, lineHeightMm: 3.3 });
      drawPdfText(doc, `-${symbol} ${formatMoneyNum(safeNum(e.amount, 0))}`, expAmtX, ty, {
        fontSize: 7.4,
        minFontSize: 5.8,
        fontStyle: 'bold',
        color: [220, 38, 38],
        align: 'right',
        maxWidthMm: 34,
      });
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);
      currentY += rowH;
    });

    currentY += 7;
  }

  // Pending Receivables Invoices (if any)
  const unpaidInvoicesList = invoices.filter((inv) => {
    if (inv.status === 'paid' || inv.status === 'normal') return false;
    const paid = inv.amountPaid !== undefined ? safeNum(inv.amountPaid, 0) : 0;
    const due = inv.balanceDue !== undefined ? safeNum(inv.balanceDue, 0) : Math.max(0, safeNum(inv.total, 0) - paid);
    return due > 0.005 || inv.status === 'unpaid' || inv.status === 'overdue';
  });

  if (unpaidInvoicesList.length > 0) {
    currentY = ensureSpace(24, currentY);
    drawPdfText(doc, `${sectionNum}. ${L.secPendingReceivables} (${unpaidInvoicesList.length})`, marginX, currentY, {
      fontSize: 8.8,
      fontStyle: 'bold',
      color: [180, 83, 9],
      maxWidthMm: contentWidth,
      truncate: true,
    });
    currentY += 3.5;
    sectionNum += 1;

    const unpInvX = marginX + 3;
    const unpCustX = marginX + 30;
    const unpDueDateX = marginX + 75;
    const unpTotalX = marginX + 120;
    const unpPaidX = marginX + 148;
    const unpBalX = rightX - 3;

    const drawUnpaidHeader = (y: number) => {
      doc.setFillColor(180, 83, 9);
      doc.roundedRect(marginX, y, contentWidth, 7.8, 1.5, 1.5, 'F');
      drawPdfText(doc, L.thInvNum, unpInvX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 25 });
      drawPdfText(doc, L.thCustomer, unpCustX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 43 });
      drawPdfText(doc, L.thDueDate, unpDueDateX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 22 });
      drawPdfText(doc, L.thTotal, unpTotalX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 24 });
      drawPdfText(doc, L.thPaid, unpPaidX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 24 });
      drawPdfText(doc, L.thBalanceDue, unpBalX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 29 });
      return y + 8;
    };

    currentY = drawUnpaidHeader(currentY);

    let unpSumTotal = 0;
    let unpSumPaid = 0;
    let unpSumDue = 0;

    unpaidInvoicesList.slice(0, 20).forEach((inv, idx) => {
      const custLines = wrapPdfLines(doc, safeStr(inv.customerName, L.clientAccount), 43, 7.3, 'bold', 2);
      const rowH = Math.max(7.6, 3.5 + custLines.length * 3.3 + 2.0);
      if (currentY + rowH > pageHeight - 20) {
        doc.addPage();
        drawContBar();
        currentY = drawUnpaidHeader(12);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      const tot = safeNum(inv.total, 0);
      const paid = inv.amountPaid !== undefined ? safeNum(inv.amountPaid, 0) : 0;
      const due = inv.balanceDue !== undefined ? safeNum(inv.balanceDue, 0) : Math.max(0, tot - paid);
      unpSumTotal += tot;
      unpSumPaid += paid;
      unpSumDue += due;

      const ty = currentY + 4.9;
      drawPdfText(doc, safeStr(inv.invoiceNumber, inv.id), unpInvX, ty, { fontSize: 7.1, fontStyle: 'bold', color: brandNavy, maxWidthMm: 25, truncate: true });
      drawPdfLines(doc, custLines, unpCustX, ty, { fontSize: 7.3, fontStyle: 'bold', color: darkNeutral, maxWidthMm: 43, lineHeightMm: 3.3 });
      drawPdfText(doc, safeStr(inv.dueDate || inv.date, '-').split(' ')[0], unpDueDateX, ty, { fontSize: 7.0, color: grayText, maxWidthMm: 20, truncate: true });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(tot)}`, unpTotalX, ty, {
        fontSize: 7.2,
        minFontSize: 5.5,
        color: bodyText,
        align: 'right',
        maxWidthMm: 24,
      });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(paid)}`, unpPaidX, ty, {
        fontSize: 7.2,
        minFontSize: 5.5,
        color: [5, 150, 105],
        align: 'right',
        maxWidthMm: 24,
      });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(due)}`, unpBalX, ty, {
        fontSize: 7.4,
        minFontSize: 5.5,
        fontStyle: 'bold',
        color: [220, 38, 38],
        align: 'right',
        maxWidthMm: 29,
      });
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);
      currentY += rowH;
    });

    currentY = ensureSpace(9, currentY);
    doc.setFillColor(255, 251, 235);
    doc.rect(marginX, currentY, contentWidth, 8, 'F');
    drawPdfText(doc, L.pendingReceivablesTotals, unpInvX, currentY + 5.2, { fontSize: 7.2, minFontSize: 5.5, fontStyle: 'bold', color: [180, 83, 9], maxWidthMm: 88 });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(unpSumTotal)}`, unpTotalX, currentY + 5.2, { fontSize: 7.3, minFontSize: 5.6, fontStyle: 'bold', color: bodyText, align: 'right', maxWidthMm: 24 });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(unpSumPaid)}`, unpPaidX, currentY + 5.2, { fontSize: 7.3, minFontSize: 5.6, fontStyle: 'bold', color: [5, 150, 105], align: 'right', maxWidthMm: 24 });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(unpSumDue)}`, unpBalX, currentY + 5.2, { fontSize: 7.5, minFontSize: 5.6, fontStyle: 'bold', color: [220, 38, 38], align: 'right', maxWidthMm: 29 });
    currentY += 11;
  }

  // Low Stock Replenishment Alerts (if any)
  if (criticalProducts.length > 0) {
    currentY = ensureSpace(24, currentY);
    drawPdfText(doc, `${sectionNum}. ${L.secLowStockAlerts} (${criticalProducts.length})`, marginX, currentY, {
      fontSize: 8.8,
      fontStyle: 'bold',
      color: [220, 38, 38],
      maxWidthMm: contentWidth,
      truncate: true,
    });
    currentY += 3.5;

    const stkSkuX = marginX + 3;
    const stkNameX = marginX + 32;
    const stkHandX = marginX + 125;
    const stkMinX = marginX + 151;
    const stkCostX = rightX - 3;

    const drawStockHeader = (y: number) => {
      doc.setFillColor(190, 18, 60);
      doc.roundedRect(marginX, y, contentWidth, 7.8, 1.5, 1.5, 'F');
      drawPdfText(doc, L.thSku, stkSkuX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 27 });
      drawPdfText(doc, L.thProductName, stkNameX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 76 });
      drawPdfText(doc, L.thInHand, stkHandX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 20 });
      drawPdfText(doc, L.thMinAlert, stkMinX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 24 });
      drawPdfText(doc, L.thUnitCost, stkCostX, y + 5.2, { fontSize: 7, minFontSize: 5.4, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 28 });
      return y + 8;
    };

    currentY = drawStockHeader(currentY);

    criticalProducts.slice(0, 15).forEach((prod, idx) => {
      const skuLines = wrapPdfLines(doc, safeStr(prod.sku, '-'), 27, 7.1, 'bold', 2);
      const nameLines = wrapPdfLines(doc, safeStr(prod.name, L.merchandiseStock), 76, 7.3, 'bold', 2);
      const rowH = Math.max(7.6, 3.5 + Math.max(skuLines.length, nameLines.length, 1) * 3.3 + 2.0);
      if (currentY + rowH > pageHeight - 20) {
        doc.addPage();
        drawContBar();
        currentY = drawStockHeader(12);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      const ty = currentY + 4.9;
      drawPdfLines(doc, skuLines, stkSkuX, ty, { fontSize: 7.1, fontStyle: 'bold', color: brandNavy, maxWidthMm: 27, lineHeightMm: 3.3 });
      drawPdfLines(doc, nameLines, stkNameX, ty, { fontSize: 7.3, fontStyle: 'bold', color: darkNeutral, maxWidthMm: 76, lineHeightMm: 3.3 });
      drawPdfText(doc, `${safeNum(prod.stock, 0)}`, stkHandX, ty, { fontSize: 7.4, fontStyle: 'bold', color: [220, 38, 38], align: 'right', maxWidthMm: 16 });
      drawPdfText(doc, `${safeNum(prod.minStockAlert, 0)}`, stkMinX, ty, { fontSize: 7.2, color: grayText, align: 'right', maxWidthMm: 20 });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(safeNum(prod.cost, 0))}`, stkCostX, ty, {
        fontSize: 7.2,
        minFontSize: 5.8,
        color: bodyText,
        align: 'right',
        maxWidthMm: 28,
      });
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);
      currentY += rowH;
    });
  }

  // Stamp symmetrical executive footer across all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.line(marginX, pageHeight - 13, rightX, pageHeight - 13);
    drawPdfText(doc, `${L.pageLabel} ${i} ${L.ofLabel} ${totalPages} | ${L.dashboardFooterLeft}`, marginX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      maxWidthMm: contentWidth * 0.56,
      truncate: true,
    });
    drawPdfText(doc, `${safeStr(tenant.companyName, L.businessNameFallback)} (${safeStr(tenant.currency, 'USD')})`, rightX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      align: 'right',
      maxWidthMm: contentWidth * 0.42,
      truncate: true,
    });
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, pageHeight - 2.4, pageWidth + 2, 0.8, 'F');
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, pageHeight - 1.6, pageWidth + 2, 2.6, 'F');
  }

  return doc;
}

export function getExpensePaymentAmounts(expense: Expense): {
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  status: 'paid' | 'partial' | 'unpaid' | 'pending';
} {
  const totalAmount = Math.max(0, safeNum(expense.amount, 0));
  const status = expense.paymentStatus || 'paid';
  let amountPaid = 0;

  if (status === 'paid') {
    amountPaid = expense.amountPaid !== undefined ? Math.min(totalAmount, Math.max(0, safeNum(expense.amountPaid, totalAmount))) : totalAmount;
    if (amountPaid <= 0 && totalAmount > 0) amountPaid = totalAmount;
  } else if (status === 'partial') {
    amountPaid = Math.min(totalAmount, Math.max(0, safeNum(expense.amountPaid, 0)));
  } else {
    amountPaid = expense.amountPaid !== undefined ? Math.min(totalAmount, Math.max(0, safeNum(expense.amountPaid, 0))) : 0;
  }

  const balanceDue = Math.max(0, totalAmount - amountPaid);
  return { totalAmount, amountPaid, balanceDue, status };
}

export interface BuildExpensePdfParams {
  expense: Expense;
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl'> &
    Partial<Pick<UserTenant, 'language'>>;
  showLogo?: boolean;
  footerLeft?: string;
  footerRight?: string;
  language?: Language;
}

export function buildExpensePdfDoc(params: BuildExpensePdfParams): jsPDF {
  const {
    expense: exp,
    tenant,
    showLogo = true,
    footerLeft,
    footerRight,
    language,
  } = params;

  const lang = resolvePdfLanguage(language || tenant.language);
  const L = getPdfLabels(lang);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;
  const rightX = pageWidth - marginX;
  const contentWidth = pageWidth - marginX * 2;

  const symbol = getPdfCurrencySymbol(tenant.currency);
  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const softIndigoBg: [number, number, number] = [238, 242, 255];
  const darkNeutral: [number, number, number] = [15, 23, 42];
  const bodyText: [number, number, number] = [51, 65, 85];
  const grayText: [number, number, number] = [100, 116, 139];
  const cardBg: [number, number, number] = [248, 250, 252];
  const borderGray: [number, number, number] = [226, 232, 240];
  const cardBorder: [number, number, number] = [203, 213, 225];

  const drawTopBrandBar = (primaryH = 5.5, accentH = 1.5) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, -1, pageWidth + 2, primaryH + 1, 'F');
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, primaryH, pageWidth + 2, accentH, 'F');
  };

  const expCode = `EXP-${safeStr(exp.id, '00000').replace(/^exp-/i, '').substring(0, 8).toUpperCase()}`;
  const expDate = safeStr(exp.date, new Date().toISOString().split('T')[0]);

  const headerBottomY = renderUnifiedBrandHeader({
    doc,
    tenant,
    docTitle: L.expenseDetailsTitle,
    metaRows: [
      { label: L.expenseNumLabel, value: expCode, color: brandNavy, fontSize: 8.2 },
      { label: L.dateLabel, value: expDate, color: bodyText, fontSize: 7.8 },
      { label: L.currencyLabel, value: safeStr(tenant.currency, 'USD').toUpperCase(), color: brandIndigo, fontSize: 7.8 },
    ],
    marginX,
    metaW: 60,
    titleFontSize: 14.5,
    showLogo,
    language: lang,
    topBarPrimaryH: 5.5,
    topBarAccentH: 1.5,
  });

  // Two-Card Info Band: Recipient Details & Payment Status (Dynamic heights)
  const infoY = headerBottomY + 6;
  const recW = 108;
  const recInnerW = recW - 10;
  const statX = marginX + recW + 5;
  const statW = rightX - statX;
  const statInnerW = statW - 10;

  const translatedCategory = translatePdfCategory(exp.category || 'Operations', lang);
  const recipientLines = wrapPdfLines(doc, safeStr(exp.recipient, L.vendorRecipient), recInnerW, 11.2, 'bold', 2);
  const phoneLines = exp.recipientPhone ? wrapPdfLines(doc, `${L.phoneLabel}: ${exp.recipientPhone}`, recInnerW, 8.2, 'normal', 2) : [];
  const catInfoLines = wrapPdfLines(doc, `${L.categoryColon} ${translatedCategory}`, recInnerW, 8.0, 'normal', 2);
  const leftCardNeededH =
    10 +
    recipientLines.length * 4.7 +
    (phoneLines.length > 0 ? phoneLines.length * 3.7 + 1 : 0) +
    catInfoLines.length * 3.6 +
    4;

  const { totalAmount, amountPaid, balanceDue, status } = getExpensePaymentAmounts(exp);
  let statusLabel = L.statusUnpaidDue;
  let statusFill: [number, number, number] = [254, 242, 242];
  let statusBorder: [number, number, number] = [254, 202, 202];
  let pillBg: [number, number, number] = [225, 29, 72];
  let statusHeadline = `${L.balanceDueColon} ${symbol} ${formatMoneyNum(balanceDue)}`;

  if (status === 'paid') {
    statusLabel = L.statusPaidFull;
    statusFill = [236, 253, 245];
    statusBorder = [167, 243, 208];
    pillBg = [5, 150, 105];
    statusHeadline = `${L.settledColon} ${symbol} ${formatMoneyNum(amountPaid)}`;
  } else if (status === 'partial') {
    statusLabel = L.statusPartiallyPaid;
    statusFill = [255, 251, 235];
    statusBorder = [253, 230, 138];
    pillBg = [217, 119, 6];
    statusHeadline = `${L.dueWord}: ${symbol} ${formatMoneyNum(balanceDue)} (${L.paidShort} ${symbol} ${formatMoneyNum(amountPaid)})`;
  } else if (status === 'pending') {
    statusLabel = L.statusPendingSettlement;
    statusFill = [255, 251, 235];
    statusBorder = [253, 230, 138];
    pillBg = [217, 119, 6];
    statusHeadline = `${L.pendingColon} ${symbol} ${formatMoneyNum(balanceDue)}`;
  }

  const headlineLines = wrapPdfLines(doc, statusHeadline, statInnerW, 8.5, 'bold', 2);
  const rightCardNeededH = 20 + headlineLines.length * 3.8 + 7;
  const infoCardH = Math.max(31, leftCardNeededH, rightCardNeededH);

  doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, infoY, recW, infoCardH, 2, 2, 'FD');
  doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
  doc.rect(marginX, infoY + 2, 1.3, infoCardH - 4, 'F');

  drawPdfText(doc, L.paidToRecipient, marginX + 5, infoY + 6.5, {
    fontSize: 7.5,
    fontStyle: 'bold',
    color: brandIndigo,
    maxWidthMm: recInnerW,
    truncate: true,
  });
  let rY = drawPdfLines(doc, recipientLines, marginX + 5, infoY + 12.2, {
    fontSize: 11.2,
    fontStyle: 'bold',
    color: darkNeutral,
    maxWidthMm: recInnerW,
    lineHeightMm: 4.7,
  });
  if (phoneLines.length > 0) {
    rY = drawPdfLines(doc, phoneLines, marginX + 5, rY + 0.8, {
      fontSize: 8.2,
      color: bodyText,
      maxWidthMm: recInnerW,
      lineHeightMm: 3.7,
    });
  }
  drawPdfLines(doc, catInfoLines, marginX + 5, rY + 0.8, {
    fontSize: 8.0,
    color: grayText,
    maxWidthMm: recInnerW,
    lineHeightMm: 3.6,
  });

  // Payment Status Card
  doc.setFillColor(statusFill[0], statusFill[1], statusFill[2]);
  doc.setDrawColor(statusBorder[0], statusBorder[1], statusBorder[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(statX, infoY, statW, infoCardH, 2, 2, 'FD');

  drawPdfText(doc, L.settlementStatusLabel, statX + 5, infoY + 6.5, {
    fontSize: 7.5,
    fontStyle: 'bold',
    color: grayText,
    maxWidthMm: statInnerW,
    truncate: true,
  });

  const pillW = Math.min(statInnerW, Math.max(36, measurePdfTextWidthMm(doc, statusLabel, 7.4, 'bold') + 10));
  const pillY = infoY + 9;
  doc.setFillColor(pillBg[0], pillBg[1], pillBg[2]);
  doc.roundedRect(statX + 5, pillY, pillW, 6.5, 1.5, 1.5, 'F');
  drawPdfText(doc, statusLabel, statX + 5 + pillW / 2, pillY + 4.4, {
    fontSize: 7.4,
    minFontSize: 5.6,
    fontStyle: 'bold',
    color: [255, 255, 255],
    align: 'center',
    maxWidthMm: pillW - 3,
  });

  const afterStatY = drawPdfLines(doc, headlineLines, statX + 5, pillY + 11.2, {
    fontSize: 8.5,
    fontStyle: 'bold',
    color: darkNeutral,
    maxWidthMm: statInnerW,
    lineHeightMm: 3.8,
  });
  drawPdfText(doc, `${L.methodColon} ${translatePdfMethod(exp.paymentMethod, lang)}`, statX + 5, afterStatY + 1.0, {
    fontSize: 7.7,
    color: bodyText,
    maxWidthMm: statInnerW,
    truncate: true,
  });

  // Expense Particulars Table
  let currentY = infoY + infoCardH + 8;
  const headerH = 9;
  doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
  doc.roundedRect(marginX, currentY, contentWidth, headerH, 1.5, 1.5, 'F');

  const colIndexX = marginX + 4;
  const colCatX = marginX + 14;
  const colDescX = marginX + 54;
  const colAmtX = rightX - 4;
  const descColMaxW = Math.max(55, colAmtX - colDescX - 38);

  const headerTextY = currentY + 5.8;
  drawPdfText(doc, L.thIndex, colIndexX, headerTextY, { fontSize: 8, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 8 });
  drawPdfText(doc, L.thCategory, colCatX, headerTextY, { fontSize: 8, minFontSize: 6.0, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 38 });
  drawPdfText(doc, L.thDescParticulars, colDescX, headerTextY, { fontSize: 8, minFontSize: 6.0, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: descColMaxW });
  drawPdfText(doc, L.thExpenseAmount, colAmtX, headerTextY, { fontSize: 8, minFontSize: 5.8, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 36 });

  currentY += headerH;

  const descText = safeStr(exp.description, `${translatedCategory} ${L.expenseForWord} ${safeStr(exp.recipient, L.vendorRecipient)}`);
  const catLines = wrapPdfLines(doc, translatedCategory, 36, 8.3, 'bold', 3);
  const tblDescLines = wrapPdfLines(doc, descText, descColMaxW, 8.5, 'bold', 6);
  const rowH = Math.max(14, 5.2 + Math.max(catLines.length, tblDescLines.length, 1) * 3.8 + 4.0);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.25);
  doc.rect(marginX, currentY, contentWidth, rowH, 'FD');

  const rowTextY = currentY + 7.2;
  drawPdfText(doc, '01', colIndexX, rowTextY, { fontSize: 8.5, color: grayText });
  drawPdfLines(doc, catLines, colCatX, rowTextY, {
    fontSize: 8.3,
    fontStyle: 'bold',
    color: brandIndigo,
    maxWidthMm: 36,
    lineHeightMm: 3.7,
  });
  drawPdfLines(doc, tblDescLines, colDescX, rowTextY, {
    fontSize: 8.5,
    fontStyle: 'bold',
    color: darkNeutral,
    maxWidthMm: descColMaxW,
    lineHeightMm: 3.8,
  });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(totalAmount)}`, colAmtX, rowTextY, {
    fontSize: 9.2,
    minFontSize: 6.5,
    fontStyle: 'bold',
    color: darkNeutral,
    align: 'right',
    maxWidthMm: 34,
  });

  currentY += rowH + 8;

  // Summary Breakdown & Notes (Dynamic height for Notes so it never overlaps Recorded Timestamp)
  const sumW = 82;
  const sumX = rightX - sumW;
  const sumLabelX = sumX + 4.5;
  const sumValueX = rightX - 4.5;
  const sumCardH = 34;

  const notesX = marginX;
  const notesW = sumX - marginX - 6;
  const noteInnerW = notesW - 10;
  const noteLines = wrapPdfLines(doc, descText, noteInnerW, 8.2, 'normal');
  const notesNeededH = 13.5 + noteLines.length * 3.6 + 8.5;
  const notesBoxH = Math.max(sumCardH, notesNeededH);

  if (currentY + Math.max(sumCardH, notesBoxH) > pageHeight - 22) {
    doc.addPage();
    drawTopBrandBar(5, 1);
    currentY = 16;
  }

  doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(notesX, currentY, notesW, notesBoxH, 2, 2, 'FD');
  drawPdfText(doc, L.expenseNotesAudit, notesX + 5, currentY + 6, { fontSize: 7.5, fontStyle: 'bold', color: brandIndigo, maxWidthMm: noteInnerW, truncate: true });
  doc.line(notesX + 5, currentY + 8.5, notesX + notesW - 5, currentY + 8.5);
  drawPdfLines(doc, noteLines, notesX + 5, currentY + 13.5, {
    fontSize: 8.2,
    color: bodyText,
    maxWidthMm: noteInnerW,
    lineHeightMm: 3.6,
  });
  drawPdfText(doc, `${L.recordedTimestampColon} ${exp.createdAt ? new Date(exp.createdAt).toLocaleString() : expDate}`, notesX + 5, currentY + notesBoxH - 4, {
    fontSize: 6.8,
    color: [148, 163, 184],
    maxWidthMm: noteInnerW,
    truncate: true,
  });

  // Right Card: Financial Breakdown
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
  doc.roundedRect(sumX, currentY, sumW, sumCardH, 2, 2, 'FD');

  doc.setFillColor(softIndigoBg[0], softIndigoBg[1], softIndigoBg[2]);
  doc.rect(sumX + 0.5, currentY + 1.5, sumW - 1, 9.5, 'F');
  drawPdfText(doc, L.totalExpenseAmountLabel, sumLabelX, currentY + 7.5, { fontSize: 7.9, minFontSize: 6.0, fontStyle: 'bold', color: brandNavy, maxWidthMm: 42 });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(totalAmount)}`, sumValueX, currentY + 7.5, {
    fontSize: 10,
    minFontSize: 6.8,
    fontStyle: 'bold',
    color: brandNavy,
    align: 'right',
    maxWidthMm: 32,
  });

  drawPdfText(doc, L.amountPaidLabel, sumLabelX, currentY + 18, { fontSize: 8.6, minFontSize: 6.4, color: grayText, maxWidthMm: 36 });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(amountPaid)}`, sumValueX, currentY + 18, {
    fontSize: 9,
    minFontSize: 6.8,
    fontStyle: 'bold',
    color: [5, 150, 105],
    align: 'right',
    maxWidthMm: 36,
  });

  const balColor: [number, number, number] = balanceDue <= 0.005 ? [5, 150, 105] : [220, 38, 38];
  drawPdfText(doc, L.balanceDueTitleLabel, sumLabelX, currentY + 26.5, { fontSize: 9, minFontSize: 6.4, fontStyle: 'bold', color: balColor, maxWidthMm: 36 });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(balanceDue)}`, sumValueX, currentY + 26.5, {
    fontSize: 9.6,
    minFontSize: 6.8,
    fontStyle: 'bold',
    color: balColor,
    align: 'right',
    maxWidthMm: 36,
  });

  // Append Expense Payment Installments Schedule ONLY for partial-payment expenses
  const isPartialExpense = status !== 'paid' && amountPaid > 0 && balanceDue > 0.005;
  if (isPartialExpense) {
    const rawExpHistory = Array.isArray(exp.paymentHistory) ? exp.paymentHistory : [];
    const expInstallments: PdfInstallmentEntry[] =
      rawExpHistory.length > 0
        ? rawExpHistory.map((h) => ({
            date: safeStr(h.date, expDate),
            method: safeStr(h.method, exp.paymentMethod || 'cash'),
            note: h.note || L.partialExpensePayment,
            amount: safeNum(h.amount, 0),
          }))
        : [
            {
              date: expDate,
              method: safeStr(exp.paymentMethod, 'cash'),
              note: L.initialPartialPayment,
              amount: amountPaid,
            },
          ];

    if (expInstallments.length > 0) {
      appendInstallmentsSection({
        doc,
        startY: currentY + Math.max(sumCardH, notesBoxH) + 8,
        pageWidth,
        pageHeight,
        marginX,
        symbol,
        payments: expInstallments,
        totalTarget: totalAmount,
        totalPaid: amountPaid,
        balanceDue,
        sectionTitle: L.expenseInstallmentsTitle,
        amountColumnLabel: L.thAmountPaid,
        language: lang,
        drawContinuationTopBar: () => drawTopBrandBar(5, 1),
      });
    }
  }

  // Executive Multi-Page Footer
  const resolvedFooterLeft = footerLeft || L.expenseFooterLeft;
  const resolvedFooterRight = footerRight || L.expenseFooterRight;
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageHeight - 14.5, rightX, pageHeight - 14.5);
    const pageFooterLeft = `${L.pageLabel} ${p} ${L.ofLabel} ${totalPages} | ${resolvedFooterLeft}`;
    drawPdfText(doc, pageFooterLeft, marginX, pageHeight - 9.5, {
      fontSize: 7.2,
      color: [148, 163, 184],
      maxWidthMm: contentWidth * 0.54,
      truncate: true,
    });
    drawPdfText(doc, resolvedFooterRight, rightX, pageHeight - 9.5, {
      fontSize: 7.2,
      color: [148, 163, 184],
      align: 'right',
      maxWidthMm: contentWidth * 0.44,
      truncate: true,
    });

    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, pageHeight - 2.6, pageWidth + 2, 0.9, 'F');
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, pageHeight - 1.7, pageWidth + 2, 2.7, 'F');
  }

  return doc;
}

export function buildExpensesSummaryPdfDoc(params: {
  expenses: Expense[];
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'currency'> &
    Partial<Pick<UserTenant, 'taxNumber' | 'logoUrl' | 'language'>>;
  filterLabel?: string;
  showLogo?: boolean;
  language?: Language;
}): jsPDF {
  const { expenses, tenant, filterLabel = 'All Records', showLogo = true, language } = params;
  const lang = resolvePdfLanguage(language || tenant.language);
  const L = getPdfLabels(lang);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const rightX = pageWidth - marginX;
  const contentWidth = pageWidth - marginX * 2;
  const symbol = getPdfCurrencySymbol(tenant.currency);

  const brandNavy: [number, number, number] = [30, 27, 75];
  const brandIndigo: [number, number, number] = [79, 70, 229];
  const darkNeutral: [number, number, number] = [15, 23, 42];
  const bodyText: [number, number, number] = [51, 65, 85];
  const grayText: [number, number, number] = [100, 116, 139];
  const cardBg: [number, number, number] = [248, 250, 252];
  const borderGray: [number, number, number] = [226, 232, 240];

  const drawContBar = () => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, -1, pageWidth + 2, 6, 'F');
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, 5, pageWidth + 2, 1.3, 'F');
  };

  let aggregateCost = 0;
  let aggregatePaid = 0;
  let aggregateDue = 0;
  const methodTotals: Record<string, number> = { cash: 0, bank: 0, card: 0, other: 0 };

  const recordMethodAmt = (methodRaw: string | undefined, amt: number) => {
    if (amt <= 0) return;
    const mKey = (methodRaw || 'cash').toLowerCase();
    if (mKey === 'cash' || mKey === 'bank' || mKey === 'card') {
      methodTotals[mKey] += amt;
    } else {
      methodTotals.other += amt;
    }
  };

  expenses.forEach((e) => {
    const amts = getExpensePaymentAmounts(e);
    aggregateCost += amts.totalAmount;
    aggregatePaid += amts.amountPaid;
    aggregateDue += amts.balanceDue;

    const hist = Array.isArray(e.paymentHistory) ? e.paymentHistory : [];
    if (hist.length > 0) {
      hist.forEach((h) => recordMethodAmt(h.method || e.paymentMethod, Math.max(0, safeNum(h.amount, 0))));
    } else if (amts.amountPaid > 0) {
      recordMethodAmt(e.paymentMethod, amts.amountPaid);
    }
  });

  let currentY = renderStatementBrandHeader({
    doc,
    tenant,
    statementTitle: L.expenseStatementTitle,
    docRefLabel: L.recordsLabel,
    docRefValue: `${expenses.length} ${L.vouchersWord}`,
    filterLabel,
    showLogo,
    language: lang,
  });

  const kpiH = 15.5;
  const kpiW = (contentWidth - 8) / 3;

  const drawKpi = (x: number, label: string, val: string, valColor: [number, number, number]) => {
    doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.roundedRect(x, currentY, kpiW, kpiH, 1.8, 1.8, 'FD');
    drawPdfText(doc, label, x + 3.5, currentY + 5.2, {
      fontSize: 6.7,
      fontStyle: 'bold',
      color: grayText,
      maxWidthMm: kpiW - 7,
      truncate: true,
    });
    drawPdfText(doc, val, x + 3.5, currentY + 11.8, {
      fontSize: 9.8,
      minFontSize: 6.6,
      fontStyle: 'bold',
      color: valColor,
      maxWidthMm: kpiW - 7,
    });
  };

  drawKpi(marginX, L.kpiTotalExpenses, `${symbol} ${formatMoneyNum(aggregateCost)}`, brandNavy);
  drawKpi(marginX + kpiW + 4, L.thAmountPaid, `${symbol} ${formatMoneyNum(aggregatePaid)}`, [5, 150, 105]);
  drawKpi(marginX + (kpiW + 4) * 2, L.thBalanceDue, `${symbol} ${formatMoneyNum(aggregateDue)}`, aggregateDue > 0.005 ? [220, 38, 38] : [5, 150, 105]);

  currentY += kpiH + 5;

  currentY = drawMethodBreakdownStrip({
    doc,
    y: currentY,
    marginX,
    contentWidth,
    symbol,
    title: L.expensePaymentsByMethod,
    methodTotals,
    language: lang,
  });

  drawPdfText(doc, `${L.sec1ExpenseRegister} (${expenses.length})`, marginX, currentY + 3.5, {
    fontSize: 8.5,
    fontStyle: 'bold',
    color: brandNavy,
    maxWidthMm: contentWidth,
    truncate: true,
  });
  currentY += 6;

  // Strictly separated lanes across Letter width (215.9, marginX=14, rightX=201.9)
  const expDateX = marginX + 2.5;
  const expRecX = marginX + 21;
  const expCatX = marginX + 55;
  const expTotX = rightX - 67;
  const expPaidX = rightX - 44;
  const expDueX = rightX - 21;
  const expStatusX = rightX - 2.5;

  const headerH = 8;
  const drawTableHeader = (y: number) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.roundedRect(marginX, y, contentWidth, headerH, 1.5, 1.5, 'F');
    const ty = y + 5.3;
    drawPdfText(doc, L.thDate, expDateX, ty, { fontSize: 6.8, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 17 });
    drawPdfText(doc, L.thRecipientVendor, expRecX, ty, { fontSize: 6.8, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 32 });
    drawPdfText(doc, L.thCategoryDescMethod, expCatX, ty, { fontSize: 6.8, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], maxWidthMm: 43 });
    drawPdfText(doc, L.thTotal, expTotX, ty, { fontSize: 6.8, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 21 });
    drawPdfText(doc, L.thPaid, expPaidX, ty, { fontSize: 6.8, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 21 });
    drawPdfText(doc, L.thDue, expDueX, ty, { fontSize: 6.8, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 21 });
    drawPdfText(doc, L.thStatus, expStatusX, ty, { fontSize: 6.8, minFontSize: 5.2, fontStyle: 'bold', color: [255, 255, 255], align: 'right', maxWidthMm: 16 });
  };

  drawTableHeader(currentY);
  currentY += headerH;

  if (expenses.length === 0) {
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.rect(marginX, currentY, contentWidth, 10, 'S');
    drawPdfText(doc, L.noExpenseVouchers, pageWidth / 2, currentY + 6.3, {
      fontSize: 8,
      color: grayText,
      align: 'center',
      maxWidthMm: contentWidth - 10,
    });
    currentY += 10;
  } else {
    expenses.forEach((e, idx) => {
      const amts = getExpensePaymentAmounts(e);
      const recStr = safeStr(e.recipient, '-');
      const translatedCat = translatePdfCategory(e.category || 'Operations', lang);
      const translatedMeth = translatePdfMethod(e.paymentMethod, lang);
      const catDescStr = `${translatedCat}${e.description ? ` - ${e.description}` : ''} • ${translatedMeth}`;

      const recLines = wrapPdfLines(doc, recStr, 32, 7.3, 'bold', 2);
      const catLines = wrapPdfLines(doc, catDescStr, 43, 7.1, 'normal', 3);
      const rowH = Math.max(8.2, 3.6 + Math.max(recLines.length, catLines.length, 1) * 3.3 + 2.0);

      if (currentY + rowH > pageHeight - 20) {
        doc.addPage();
        drawContBar();
        currentY = 14;
        drawTableHeader(currentY);
        currentY += headerH;
      }

      if (idx % 2 === 1) {
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.rect(marginX, currentY, contentWidth, rowH, 'F');
      }
      doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, currentY + rowH, rightX, currentY + rowH);

      const ty = currentY + 5.0;
      drawPdfText(doc, safeStr(e.date, '-'), expDateX, ty, { fontSize: 7.0, color: grayText, maxWidthMm: 17, truncate: true });
      drawPdfLines(doc, recLines, expRecX, ty, { fontSize: 7.3, fontStyle: 'bold', color: darkNeutral, maxWidthMm: 32, lineHeightMm: 3.3 });
      drawPdfLines(doc, catLines, expCatX, ty, { fontSize: 7.1, color: bodyText, maxWidthMm: 43, lineHeightMm: 3.3 });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(amts.totalAmount)}`, expTotX, ty, {
        fontSize: 7.3,
        minFontSize: 5.5,
        fontStyle: 'bold',
        color: darkNeutral,
        align: 'right',
        maxWidthMm: 21,
      });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(amts.amountPaid)}`, expPaidX, ty, {
        fontSize: 7.3,
        minFontSize: 5.5,
        color: [5, 150, 105],
        align: 'right',
        maxWidthMm: 21,
      });
      drawPdfText(doc, `${symbol} ${formatMoneyNum(amts.balanceDue)}`, expDueX, ty, {
        fontSize: 7.3,
        minFontSize: 5.5,
        fontStyle: 'bold',
        color: amts.balanceDue > 0.005 ? [220, 38, 38] : [5, 150, 105],
        align: 'right',
        maxWidthMm: 21,
      });
      const statusText = translatePdfStatus(amts.status === 'partial' ? 'PARTIAL' : amts.status, lang);
      drawPdfText(doc, statusText, expStatusX, ty, {
        fontSize: 6.7,
        minFontSize: 5.2,
        fontStyle: 'bold',
        color: amts.status === 'paid' ? [5, 150, 105] : amts.status === 'partial' ? [217, 119, 6] : [220, 38, 38],
        align: 'right',
        maxWidthMm: 16,
      });

      currentY += rowH;
    });

    // Totals Bar
    if (currentY + 9 > pageHeight - 20) {
      doc.addPage();
      drawContBar();
      currentY = 14;
    }
    doc.setFillColor(238, 242, 255);
    doc.rect(marginX, currentY, contentWidth, 8, 'F');
    drawPdfText(doc, L.expenseRegisterTotals, expDateX, currentY + 5.3, {
      fontSize: 7.2,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: brandNavy,
      maxWidthMm: 80,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(aggregateCost)}`, expTotX, currentY + 5.3, {
      fontSize: 7.4,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: brandNavy,
      align: 'right',
      maxWidthMm: 21,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(aggregatePaid)}`, expPaidX, currentY + 5.3, {
      fontSize: 7.4,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: [5, 150, 105],
      align: 'right',
      maxWidthMm: 21,
    });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(aggregateDue)}`, expDueX, currentY + 5.3, {
      fontSize: 7.4,
      minFontSize: 5.6,
      fontStyle: 'bold',
      color: aggregateDue > 0.005 ? [220, 38, 38] : [5, 150, 105],
      align: 'right',
      maxWidthMm: 21,
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.line(marginX, pageHeight - 13, rightX, pageHeight - 13);
    drawPdfText(doc, `${L.pageLabel} ${i} ${L.ofLabel} ${totalPages} | ${L.expenseStmtFooterLeft}`, marginX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      maxWidthMm: contentWidth * 0.56,
      truncate: true,
    });
    drawPdfText(doc, L.expenseStmtFooterRight, rightX, pageHeight - 8, {
      fontSize: 7.2,
      color: [148, 163, 184],
      align: 'right',
      maxWidthMm: contentWidth * 0.42,
      truncate: true,
    });
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, pageHeight - 2.4, pageWidth + 2, 0.8, 'F');
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, pageHeight - 1.6, pageWidth + 2, 2.6, 'F');
  }

  return doc;
}

export interface PdfPreviewPayload {
  filename: string;
  blob: Blob;
  blobUrl: string;
  base64: string;
  dataBytes: Uint8Array;
}

export function createPdfPreviewPayload(doc: jsPDF, rawFilename: string): PdfPreviewPayload {
  const safeFilename = (rawFilename || 'Invoice.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  const finalFilename = safeFilename.toLowerCase().endsWith('.pdf') ? safeFilename : `${safeFilename}.pdf`;
  // Serialize once from jsPDF and derive bytes, blob, and base64 cleanly
  const arrayBuffer = doc.output('arraybuffer');
  const dataBytes = new Uint8Array(arrayBuffer);
  const blob = new Blob([dataBytes], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);
  const base64 = uint8ToBase64(dataBytes);

  return {
    filename: finalFilename,
    blob,
    blobUrl,
    base64,
    dataBytes,
  };
}

export function triggerBlobAnchorDownload(blob: Blob, filename: string): string | null {
  try {
    const freshBlobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = freshBlobUrl;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      try {
        document.body.removeChild(link);
      } catch {}
    }, 300);
    setTimeout(() => {
      try {
        URL.revokeObjectURL(freshBlobUrl);
      } catch {}
    }, 120000);
    return freshBlobUrl;
  } catch (err) {
    console.warn('Anchor blob download trigger failed:', err);
    return null;
  }
}

export async function downloadPdfPayload(payload: {
  filename: string;
  blob: Blob;
  base64: string;
}): Promise<{ method: 'server' | 'blob'; viewUrl?: string; downloadUrl?: string }> {
  const safeFilename = (payload.filename || 'Invoice.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  const finalFilename = safeFilename.toLowerCase().endsWith('.pdf') ? safeFilename : `${safeFilename}.pdf`;
  triggerBlobAnchorDownload(payload.blob, finalFilename);
  return { method: 'blob' };
}

/**
 * Generates Blob/DataURI from jsPDF, triggers synchronous blob download immediately
 * while preserving user gesture, and dispatches 'pdf-export-ready' so UI can also
 * provide a pre-uploaded server link for sandboxed iframes / mobile fallbacks.
 */
export function saveOrPreviewPdf(doc: jsPDF, rawFilename: string, returnUrl = false): string | null {
  const safeFilename = (rawFilename || 'Invoice.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  const finalFilename = safeFilename.toLowerCase().endsWith('.pdf') ? safeFilename : `${safeFilename}.pdf`;

  const arrayBuffer = doc.output('arraybuffer');
  const dataBytes = new Uint8Array(arrayBuffer);
  const blob = new Blob([dataBytes], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);

  if (returnUrl) {
    return blobUrl;
  }

  const base64 = uint8ToBase64(dataBytes);
  const dataUri = `data:application/pdf;base64,${base64}`;

  // Always try synchronous blob download immediately inside the user's click gesture
  triggerBlobAnchorDownload(blob, finalFilename);

  // Keep blob URL valid for 2 minutes
  setTimeout(() => {
    try {
      URL.revokeObjectURL(blobUrl);
    } catch {}
  }, 120000);

  // Emit global event so App.tsx can display confirmation + pre-uploaded server Download/Open/Share links
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<PdfReadyEventDetail>('pdf-export-ready', {
        detail: {
          filename: finalFilename,
          blobUrl,
          dataUri,
          base64,
          blob,
        },
      })
    );
  }

  return blobUrl;
}

export async function uploadTempPdf(base64: string, filename: string): Promise<{ viewUrl: string; downloadUrl: string } | null> {
  try {
    const res = await fetch('/api/pdf-temp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ base64, filename }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      viewUrl: data.viewUrl,
      downloadUrl: data.downloadUrl,
    };
  } catch {
    return null;
  }
}

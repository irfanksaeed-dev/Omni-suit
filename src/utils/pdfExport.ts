import { jsPDF } from 'jspdf';
import { Customer, Invoice, UserTenant } from '../types';
import { currencySymbols } from '../translations';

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
  fontStyle?: 'normal' | 'bold';
  color?: [number, number, number];
  maxWidthMm?: number;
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

  const fontSize = opts.fontSize || 10;
  const fontStyle = opts.fontStyle || 'normal';
  const color = opts.color || [30, 41, 59];
  const align = opts.align || 'left';

  doc.setFont('Helvetica', fontStyle);
  doc.setFontSize(fontSize);
  doc.setTextColor(color[0], color[1], color[2]);

  if (!hasUnicodeScript(text) || typeof document === 'undefined') {
    if (opts.maxWidthMm && align === 'left') {
      const wrapped = doc.splitTextToSize(text, opts.maxWidthMm);
      doc.text(wrapped, x, y);
    } else if (opts.maxWidthMm) {
      doc.text(text, x, y, { align, maxWidth: opts.maxWidthMm });
    } else {
      doc.text(text, x, y, align !== 'left' ? { align } : undefined);
    }
    return;
  }

  try {
    const scale = 3; // High-DPI for crisp PDF text
    const ptToPx = 1.3333;
    const fontPx = fontSize * ptToPx;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      doc.text(text, x, y, align !== 'left' ? { align } : undefined);
      return;
    }

    const fontFamily = '"Segoe UI", "Noto Naskh Arabic", "Noto Sans Arabic", "Noto Sans Devanagari", "Noto Sans Bengali", Arial, sans-serif';
    ctx.font = `${fontStyle === 'bold' ? '700' : '400'} ${fontPx}px ${fontFamily}`;
    const measured = ctx.measureText(text);
    const maxWpx = opts.maxWidthMm ? (opts.maxWidthMm / 0.264583) : 650;
    const textWidthPx = Math.min(Math.max(Math.ceil(measured.width) + 8, 20), maxWpx);
    const textHeightPx = Math.ceil(fontPx * 1.55);

    canvas.width = textWidthPx * scale;
    canvas.height = textHeightPx * scale;

    ctx.scale(scale, scale);
    ctx.clearRect(0, 0, textWidthPx, textHeightPx);
    ctx.font = `${fontStyle === 'bold' ? '700' : '400'} ${fontPx}px ${fontFamily}`;
    ctx.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
    ctx.textBaseline = 'middle';

    const rtl = isRtlScript(text);
    if (rtl) {
      ctx.direction = 'rtl';
    }

    let drawX = 2;
    if (align === 'right' || (rtl && align === 'left')) {
      ctx.textAlign = 'right';
      drawX = textWidthPx - 2;
    } else if (align === 'center') {
      ctx.textAlign = 'center';
      drawX = textWidthPx / 2;
    } else {
      ctx.textAlign = 'left';
    }

    ctx.fillText(text, drawX, textHeightPx / 2, textWidthPx - 4);

    const dataUrl = canvas.toDataURL('image/png');
    const pxToMm = 0.264583;
    const widthMm = textWidthPx * pxToMm;
    const heightMm = textHeightPx * pxToMm;

    let imgX = x;
    if (align === 'right') {
      imgX = x - widthMm;
    } else if (align === 'center') {
      imgX = x - widthMm / 2;
    }
    const imgY = y - heightMm * 0.72;

    doc.addImage(dataUrl, 'PNG', imgX, imgY, widthMm, heightMm, undefined, 'FAST');
  } catch (err) {
    console.warn('Unicode PDF text fallback triggered:', err);
    const asciiFallback = text.replace(/[^\x20-\x7E]/g, '').trim() || '-';
    doc.text(asciiFallback, x, y, align !== 'left' ? { align } : undefined);
  }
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
  tenant: Pick<UserTenant, 'companyName' | 'address' | 'phone' | 'email' | 'taxNumber' | 'currency' | 'logoUrl' | 'invoiceNotes'>;
  customer?: Customer;
  qrCodeBase64?: string | null;
  showLogo?: boolean;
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

export function buildInvoicePdfDoc(params: BuildInvoicePdfParams): jsPDF {
  const {
    invoice: inv,
    tenant,
    customer,
    qrCodeBase64,
    showLogo = true,
    title = 'TAX INVOICE',
    footerLeft = 'Page 1 | Invoice generated via Omni-Suite console.',
    footerRight = 'Thank you for your business! We appreciate your trust.',
  } = params;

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
    // Bleed -1..pageWidth+2 so Letter & A4 viewers never leave a hairline white gap on the right edge
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, -1, pageWidth + 2, primaryH + 1, 'F');
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, primaryH, pageWidth + 2, accentH, 'F');
  };

  // Top dual-tone executive strip + soft tinted header band
  drawTopBrandBar(5.5, 1.5);
  doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
  doc.rect(-1, 7, pageWidth + 2, 42, 'F');
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.line(-1, 49, pageWidth + 1, 49);

  const companyName = safeStr(tenant.companyName, 'Business Name').toUpperCase();
  const addressLine = safeStr(tenant.address, 'Company Administrative Address');
  const phonePart = `Phone: ${safeStr(tenant.phone, 'N/A')}`;
  const emailPart = tenant.email ? `Email: ${safeStr(tenant.email)}` : '';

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

  const taxRateVal = safeNum(inv.taxRate, 0);
  const taxAmtVal = safeNum(inv.taxAmount, 0);
  const resolvedTitle = title === 'TAX INVOICE' && taxAmtVal <= 0 ? 'INVOICE' : title;

  // Right column: Title + Invoice Metadata Card
  const metaW = 58;
  const metaX = rightX - metaW;
  const metaY = 22.5;
  const metaH = 22;

  drawPdfText(doc, resolvedTitle, rightX, 18.2, {
    fontSize: 15.5,
    fontStyle: 'bold',
    color: brandNavy,
    align: 'right',
  });

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(metaX, metaY, metaW, metaH, 2, 2, 'FD');

  const metaLabelX = metaX + 3.5;
  const metaValueX = rightX - 3.5;
  const invNoStr = safeStr(inv.invoiceNumber, 'INV');
  const issueDateStr = safeStr(inv.date, new Date().toISOString().split('T')[0]);
  const dueDateStr = inv.dueDate ? safeStr(inv.dueDate) : '';

  drawPdfText(doc, 'INVOICE #', metaLabelX, metaY + 5.8, { fontSize: 7, fontStyle: 'bold', color: grayText });
  drawPdfText(doc, invNoStr, metaValueX, metaY + 5.8, { fontSize: 8.5, fontStyle: 'bold', color: brandNavy, align: 'right', maxWidthMm: 34 });

  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.2);
  doc.line(metaX + 2.5, metaY + 8.3, rightX - 2.5, metaY + 8.3);

  drawPdfText(doc, 'ISSUE DATE', metaLabelX, metaY + 12.8, { fontSize: 7, fontStyle: 'bold', color: grayText });
  drawPdfText(doc, issueDateStr, metaValueX, metaY + 12.8, { fontSize: 8, fontStyle: 'bold', color: bodyText, align: 'right' });

  doc.line(metaX + 2.5, metaY + 15.3, rightX - 2.5, metaY + 15.3);

  if (dueDateStr) {
    drawPdfText(doc, 'DUE DATE', metaLabelX, metaY + 19.6, { fontSize: 7, fontStyle: 'bold', color: grayText });
    drawPdfText(doc, dueDateStr, metaValueX, metaY + 19.6, { fontSize: 8, fontStyle: 'bold', color: bodyText, align: 'right' });
  } else {
    drawPdfText(doc, 'CURRENCY', metaLabelX, metaY + 19.6, { fontSize: 7, fontStyle: 'bold', color: grayText });
    drawPdfText(doc, safeStr(tenant.currency, 'USD').toUpperCase(), metaValueX, metaY + 19.6, { fontSize: 8, fontStyle: 'bold', color: brandIndigo, align: 'right' });
  }

  // Optional Framed QR Card cleanly separated from both company info and metadata card
  const qrCardW = 24.5;
  const qrCardH = 29.5;
  const qrCardX = metaX - qrCardW - 4;
  const qrCardY = 12.5;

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
    drawPdfText(doc, 'SCAN TO VERIFY', qrCardX + qrCardW / 2, qrCardY + 26.8, {
      fontSize: 5.5,
      fontStyle: 'bold',
      color: grayText,
      align: 'center',
    });
  }

  // Left side: Company Logo Badge + Company Identity constrained before QR/Metadata boundary
  const leftRightBoundary = hasQr ? (qrCardX - 4) : (metaX - 5);

  if (hasLogo && rawLogoUrl) {
    const logoImgData = cachedLogo ? cachedLogo.pngDataUrl : rawLogoUrl;
    const logoImgFmt = cachedLogo ? 'PNG' : detectImageFormat(rawLogoUrl);
    const dims = cachedLogo
      ? { width: cachedLogo.width, height: cachedLogo.height }
      : extractImageDimensionsSync(rawLogoUrl);

    const aspect = dims && dims.width > 0 && dims.height > 0 ? dims.width / dims.height : 1.4;
    const logoBoxY = 13.5;
    const logoBoxH = 22;
    const logoBoxW = Math.min(38, Math.max(24, Math.round((logoBoxH - 3) * aspect + 4)));
    const boxPadding = 1.8;
    const innerMaxW = logoBoxW - boxPadding * 2;
    const innerMaxH = logoBoxH - boxPadding * 2;

    let drawW = innerMaxW;
    let drawH = innerMaxH;
    if (dims && dims.width > 0 && dims.height > 0) {
      const scale = Math.min(innerMaxW / dims.width, innerMaxH / dims.height);
      drawW = dims.width * scale;
      drawH = dims.height * scale;
    }

    const drawX = marginX + (logoBoxW - drawW) / 2;
    const drawY = logoBoxY + (logoBoxH - drawH) / 2;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
    doc.setLineWidth(0.35);
    doc.roundedRect(marginX, logoBoxY, logoBoxW, logoBoxH, 2, 2, 'FD');

    try {
      doc.addImage(logoImgData, logoImgFmt, drawX, drawY, drawW, drawH, undefined, 'FAST');
    } catch (e) {
      console.warn('Skipped invalid company logo in PDF:', e);
    }

    const textStartX = marginX + logoBoxW + 4.5;
    const textMaxW = Math.max(42, leftRightBoundary - textStartX);
    drawPdfText(doc, companyName, textStartX, 17, { fontSize: 11.5, fontStyle: 'bold', color: brandNavy, maxWidthMm: textMaxW });

    let nextHeaderY = 22.3;
    if (!hasUnicodeScript(addressLine)) {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      const addrLines = doc.splitTextToSize(addressLine, textMaxW).slice(0, 2);
      doc.setTextColor(bodyText[0], bodyText[1], bodyText[2]);
      addrLines.forEach((ln: string) => {
        doc.text(ln, textStartX, nextHeaderY);
        nextHeaderY += 3.8;
      });
      nextHeaderY += 0.7;
    } else {
      drawPdfText(doc, addressLine, textStartX, nextHeaderY, { fontSize: 8, color: bodyText, maxWidthMm: textMaxW });
      nextHeaderY += 4.6;
    }

    drawPdfText(doc, phonePart, textStartX, nextHeaderY, { fontSize: 8, color: grayText, maxWidthMm: textMaxW });
    nextHeaderY += 4.5;
    if (emailPart) {
      drawPdfText(doc, emailPart, textStartX, nextHeaderY, { fontSize: 8, color: grayText, maxWidthMm: textMaxW });
      nextHeaderY += 4.5;
    }
    if (tenant.taxNumber) {
      drawPdfText(doc, `TRN / Tax Ref: ${tenant.taxNumber}`, textStartX, nextHeaderY, { fontSize: 8, fontStyle: 'bold', color: brandIndigo, maxWidthMm: textMaxW });
    }
  } else {
    const textMaxW = Math.max(60, leftRightBoundary - marginX);
    drawPdfText(doc, companyName, marginX, 19.5, { fontSize: 16, fontStyle: 'bold', color: brandNavy, maxWidthMm: textMaxW });
    drawPdfText(doc, addressLine, marginX, 26, { fontSize: 8.5, color: bodyText, maxWidthMm: textMaxW });
    drawPdfText(doc, emailPart ? `${phonePart}  |  ${emailPart}` : phonePart, marginX, 31.2, { fontSize: 8.5, color: grayText, maxWidthMm: textMaxW });
    if (tenant.taxNumber) {
      drawPdfText(doc, `TRN / Tax Ref: ${tenant.taxNumber}`, marginX, 37.2, { fontSize: 8.5, fontStyle: 'bold', color: brandIndigo, maxWidthMm: textMaxW });
    }
  }

  // Structured Two-Card Info Band: Billed To + Payment Status
  const billX = marginX;
  const billY = 54;
  const billW = 112;
  const billTextMaxW = billW - 10;

  const billedName = safeStr(customer?.name || inv.customerName, 'Walk-In Customer');
  const customerPhoneLine = customer?.phone ? `Phone: ${customer.phone}` : '';
  const customerEmailLine = customer?.email ? `Email: ${customer.email}` : '';
  const customerAddressText = customer?.address ? `Address: ${customer.address}` : '';
  const fallbackSubline = !customer
    ? (inv.customerId === 'walk-in'
      ? 'Counter Walk-In Customer'
      : inv.customerId === 'manual'
        ? 'Direct / Temporary Customer'
        : 'Client Account')
    : '';

  let addressLines: string[] = [];
  if (customerAddressText) {
    if (hasUnicodeScript(customerAddressText)) {
      addressLines = [customerAddressText];
    } else {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      addressLines = doc.splitTextToSize(customerAddressText, billTextMaxW);
    }
  }

  let extraLineCount = 0;
  if (customerPhoneLine) extraLineCount += 1;
  if (customerEmailLine) extraLineCount += 1;
  if (addressLines.length > 0) extraLineCount += Math.min(3, addressLines.length);
  if (fallbackSubline) extraLineCount += 1;

  const infoCardH = Math.max(29, 16 + extraLineCount * 4.6 + 2);

  // Left Card: Billed To with Indigo Accent Stripe
  doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(billX, billY, billW, infoCardH, 2, 2, 'FD');
  doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
  doc.rect(billX, billY + 2, 1.3, infoCardH - 4, 'F');

  drawPdfText(doc, 'BILLED TO', billX + 5, billY + 6, { fontSize: 7.5, fontStyle: 'bold', color: brandIndigo });
  drawPdfText(doc, billedName, billX + 5, billY + 11.8, { fontSize: 11.5, fontStyle: 'bold', color: darkNeutral, maxWidthMm: billTextMaxW });

  let billCurY = billY + 16.8;
  if (customerPhoneLine) {
    drawPdfText(doc, customerPhoneLine, billX + 5, billCurY, { fontSize: 8.5, color: bodyText, maxWidthMm: billTextMaxW });
    billCurY += 4.6;
  }
  if (customerEmailLine) {
    drawPdfText(doc, customerEmailLine, billX + 5, billCurY, { fontSize: 8.5, color: bodyText, maxWidthMm: billTextMaxW });
    billCurY += 4.6;
  }
  if (addressLines.length > 0) {
    if (hasUnicodeScript(customerAddressText)) {
      drawPdfText(doc, customerAddressText, billX + 5, billCurY, { fontSize: 8.5, color: bodyText, maxWidthMm: billTextMaxW });
    } else {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(bodyText[0], bodyText[1], bodyText[2]);
      addressLines.slice(0, 3).forEach((ln) => {
        doc.text(ln, billX + 5, billCurY);
        billCurY += 4.4;
      });
    }
  } else if (fallbackSubline) {
    drawPdfText(doc, fallbackSubline, billX + 5, billCurY, { fontSize: 8.5, color: grayText, maxWidthMm: billTextMaxW });
  }

  // Right Card: Payment Status Pill Card
  const isNormalInvoice = inv.status === 'normal';
  const totalVal = safeNum(inv.total, 0);
  const amtPaid = isNormalInvoice ? 0 : (inv.amountPaid !== undefined ? safeNum(inv.amountPaid, 0) : (inv.status === 'paid' ? totalVal : 0));
  const balDue = isNormalInvoice ? 0 : (inv.balanceDue !== undefined ? safeNum(inv.balanceDue, 0) : (inv.status === 'paid' ? 0 : Math.max(0, totalVal - amtPaid)));

  let statusLabel = 'UNPAID';
  let statusFill: [number, number, number] = [254, 242, 242];
  let statusBorder: [number, number, number] = [254, 202, 202];
  let pillBg: [number, number, number] = [225, 29, 72];
  let statusHeadline = `Due: ${symbol} ${formatMoneyNum(balDue)}`;

  if (isNormalInvoice) {
    statusLabel = 'STANDARD INVOICE';
    statusFill = [248, 250, 252];
    statusBorder = [203, 213, 225];
    pillBg = [71, 85, 105];
    statusHeadline = `Total: ${symbol} ${formatMoneyNum(totalVal)}`;
  } else if (inv.status === 'paid') {
    statusLabel = 'PAID IN FULL';
    statusFill = [236, 253, 245];
    statusBorder = [167, 243, 208];
    pillBg = [5, 150, 105];
    statusHeadline = `Settled: ${symbol} ${formatMoneyNum(amtPaid || totalVal)}`;
  } else if (amtPaid > 0) {
    statusLabel = 'PARTIALLY PAID';
    statusFill = [255, 251, 235];
    statusBorder = [253, 230, 138];
    pillBg = [217, 119, 6];
    statusHeadline = `Balance Due: ${symbol} ${formatMoneyNum(balDue)}`;
  } else if (inv.paymentMethod === 'credit') {
    statusLabel = 'CREDIT';
    statusFill = [254, 242, 242];
    statusBorder = [254, 202, 202];
    pillBg = [220, 38, 38];
    statusHeadline = `Balance Due: ${symbol} ${formatMoneyNum(balDue)}`;
  } else if (inv.status === 'overdue') {
    statusLabel = 'OVERDUE';
    statusFill = [254, 242, 242];
    statusBorder = [254, 202, 202];
    pillBg = [220, 38, 38];
    statusHeadline = `Balance Due: ${symbol} ${formatMoneyNum(balDue)}`;
  }

  const statX = billX + billW + 5;
  const statW = rightX - statX;
  const statY = billY;

  doc.setFillColor(statusFill[0], statusFill[1], statusFill[2]);
  doc.setDrawColor(statusBorder[0], statusBorder[1], statusBorder[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(statX, statY, statW, infoCardH, 2, 2, 'FD');

  drawPdfText(doc, 'PAYMENT STATUS', statX + 5, statY + 6, { fontSize: 7.5, fontStyle: 'bold', color: grayText });

  const pillW = Math.min(statW - 10, Math.max(32, statusLabel.length * 2.35 + 10));
  const pillH = 6.5;
  const pillY = statY + 8.6;
  doc.setFillColor(pillBg[0], pillBg[1], pillBg[2]);
  doc.roundedRect(statX + 5, pillY, pillW, pillH, 1.5, 1.5, 'F');
  drawPdfText(doc, statusLabel, statX + 5 + pillW / 2, pillY + 4.4, {
    fontSize: 7.5,
    fontStyle: 'bold',
    color: [255, 255, 255],
    align: 'center',
  });

  drawPdfText(doc, statusHeadline, statX + 5, pillY + 11.4, {
    fontSize: 9,
    fontStyle: 'bold',
    color: darkNeutral,
    maxWidthMm: statW - 10,
  });

  if (inv.paymentMethod) {
    drawPdfText(doc, `Method: ${String(inv.paymentMethod).toUpperCase()}`, statX + 5, pillY + 16.2, {
      fontSize: 7.8,
      color: bodyText,
      maxWidthMm: statW - 10,
    });
  } else if (isNormalInvoice) {
    drawPdfText(doc, 'Standard Record', statX + 5, pillY + 16.2, {
      fontSize: 7.8,
      color: grayText,
      maxWidthMm: statW - 10,
    });
  }

  // Executive Line-Items Table
  let currentY = billY + infoCardH + 7;
  const colIndexX = marginX + 4;
  const colDescX = marginX + 13.5;
  const colQtyX = pageWidth - 92;
  const colPriceX = pageWidth - 55;
  const colTotalX = rightX - 4;
  const headerH = 9;

  const drawTableHeader = (y: number) => {
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.roundedRect(marginX, y, contentWidth, headerH, 1.5, 1.5, 'F');
    const textY = y + 5.8;
    drawPdfText(doc, '#', colIndexX, textY, { fontSize: 8, fontStyle: 'bold', color: [255, 255, 255] });
    drawPdfText(doc, 'DESCRIPTION / PARTICULARS', colDescX, textY, { fontSize: 8, fontStyle: 'bold', color: [255, 255, 255] });
    drawPdfText(doc, 'QTY', colQtyX, textY, { fontSize: 8, fontStyle: 'bold', color: [255, 255, 255], align: 'right' });
    drawPdfText(doc, 'UNIT PRICE', colPriceX, textY, { fontSize: 8, fontStyle: 'bold', color: [255, 255, 255], align: 'right' });
    drawPdfText(doc, 'LINE TOTAL', colTotalX, textY, { fontSize: 8, fontStyle: 'bold', color: [255, 255, 255], align: 'right' });
  };

  drawTableHeader(currentY);
  currentY += headerH;

  const items = Array.isArray(inv.items) && inv.items.length > 0
    ? inv.items
    : [{ productId: 'summary', productName: 'Sale / Invoice Particulars', quantity: 1, price: totalVal, total: totalVal }];

  items.forEach((item, index) => {
    const descStr = safeStr(item.productName, 'Item');
    let wrappedDesc: string[] = [descStr];
    if (!hasUnicodeScript(descStr)) {
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9);
      wrappedDesc = doc.splitTextToSize(descStr, 78).slice(0, 2);
    }
    const itemRowH = wrappedDesc.length > 1 ? 11.5 : 8.5;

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
    const textY = currentY + 5.6;

    drawPdfText(doc, String(index + 1).padStart(2, '0'), colIndexX, textY, { fontSize: 8.5, color: grayText });
    if (hasUnicodeScript(descStr) || wrappedDesc.length === 1) {
      drawPdfText(doc, descStr, colDescX, textY, {
        fontSize: 9,
        fontStyle: 'bold',
        color: darkNeutral,
        maxWidthMm: 78,
      });
    } else {
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(darkNeutral[0], darkNeutral[1], darkNeutral[2]);
      doc.text(wrappedDesc[0], colDescX, currentY + 4.7);
      doc.text(wrappedDesc[1], colDescX, currentY + 8.9);
    }
    drawPdfText(doc, String(qty), colQtyX, textY, { fontSize: 9, color: bodyText, align: 'right' });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(unitPrice)}`, colPriceX, textY, { fontSize: 9, color: bodyText, align: 'right' });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(rowTotal)}`, colTotalX, textY, {
      fontSize: 9,
      fontStyle: 'bold',
      color: darkNeutral,
      align: 'right',
    });

    currentY += itemRowH;
  });

  // Summary Breakdown + Notes Section
  if (currentY > pageHeight - 68) {
    doc.addPage();
    drawTopBrandBar(5, 1);
    currentY = 16;
  }

  currentY += 7;
  const sectionY = currentY;

  const subtotalVal = safeNum(inv.subtotal, totalVal);
  const discountVal = safeNum(inv.discount, 0);

  // Calculate Summary Card height dynamically
  let sumCardH = 22; // top padding (4) + Subtotal (6) + Total Payable band (9) + bottom padding (3)
  if (taxAmtVal > 0) sumCardH += 6;
  if (discountVal > 0) sumCardH += 6;
  if (!isNormalInvoice) sumCardH += 13.5; // Amount Paid (6) + Balance Due (7.5)

  const sumW = 78;
  const sumX = rightX - sumW;
  const sumLabelX = sumX + 4.5;
  const sumValueX = rightX - 4.5;

  // Prepare Notes text & Card dimensions on the left
  const notesX = marginX;
  const notesW = sumX - marginX - 6;
  const remarks = safeStr(inv.notes || tenant.invoiceNotes, 'Thank you for your business! Please complete payments within due date.');
  let wrappedNotes: string[] = [];
  if (!hasUnicodeScript(remarks)) {
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8.2);
    wrappedNotes = doc.splitTextToSize(remarks, notesW - 10);
  }
  const notesTextRows = hasUnicodeScript(remarks) ? 2 : Math.max(2, wrappedNotes.length);
  const notesBoxH = Math.max(sumCardH, Math.min(52, 18 + notesTextRows * 4.2));

  // Draw Left Card: Notes & Terms
  doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(notesX, sectionY, notesW, notesBoxH, 2, 2, 'FD');

  drawPdfText(doc, 'NOTES & TERMS', notesX + 5, sectionY + 6, { fontSize: 7.5, fontStyle: 'bold', color: brandIndigo });
  doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
  doc.setLineWidth(0.2);
  doc.line(notesX + 5, sectionY + 8.5, notesX + notesW - 5, sectionY + 8.5);

  if (hasUnicodeScript(remarks)) {
    drawPdfText(doc, remarks, notesX + 5, sectionY + 13.5, { fontSize: 8.5, color: bodyText, maxWidthMm: notesW - 10 });
  } else {
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(bodyText[0], bodyText[1], bodyText[2]);
    let ny = sectionY + 13.5;
    wrappedNotes.slice(0, 7).forEach((ln) => {
      doc.text(ln, notesX + 5, ny);
      ny += 4.1;
    });
  }

  drawPdfText(doc, 'Authorized electronic invoice document.', notesX + 5, sectionY + notesBoxH - 3.5, {
    fontSize: 6.8,
    color: [148, 163, 184],
  });

  // Draw Right Card: Financial Summary Box
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(sumX, sectionY, sumW, sumCardH, 2, 2, 'FD');

  let sumCurY = sectionY + 6.5;
  drawPdfText(doc, 'Subtotal', sumLabelX, sumCurY, { fontSize: 9, color: grayText });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(subtotalVal)}`, sumValueX, sumCurY, { fontSize: 9, fontStyle: 'bold', color: bodyText, align: 'right' });
  sumCurY += 6;

  if (taxAmtVal > 0) {
    drawPdfText(doc, `Tax (${taxRateVal}%)`, sumLabelX, sumCurY, { fontSize: 9, color: grayText });
    drawPdfText(doc, `+ ${symbol} ${formatMoneyNum(taxAmtVal)}`, sumValueX, sumCurY, { fontSize: 9, color: bodyText, align: 'right' });
    sumCurY += 6;
  }

  if (discountVal > 0) {
    drawPdfText(doc, 'Discount', sumLabelX, sumCurY, { fontSize: 9, color: [220, 38, 38] });
    drawPdfText(doc, `- ${symbol} ${formatMoneyNum(discountVal)}`, sumValueX, sumCurY, { fontSize: 9, color: [220, 38, 38], align: 'right' });
    sumCurY += 6;
  }

  // Highlighted Total Payable Strip
  const totalBandY = sumCurY - 2.5;
  doc.setFillColor(softIndigoBg[0], softIndigoBg[1], softIndigoBg[2]);
  doc.rect(sumX + 0.5, totalBandY, sumW - 1, 9, 'F');
  doc.setDrawColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
  doc.setLineWidth(0.4);
  doc.line(sumX + 0.5, totalBandY, rightX - 0.5, totalBandY);

  drawPdfText(doc, 'TOTAL PAYABLE', sumLabelX, totalBandY + 5.8, { fontSize: 9.5, fontStyle: 'bold', color: brandNavy });
  drawPdfText(doc, `${symbol} ${formatMoneyNum(totalVal)}`, sumValueX, totalBandY + 5.8, {
    fontSize: 10.5,
    fontStyle: 'bold',
    color: brandNavy,
    align: 'right',
  });

  if (!isNormalInvoice) {
    let postY = totalBandY + 13.5;
    drawPdfText(doc, 'Amount Paid', sumLabelX, postY, { fontSize: 8.8, color: grayText });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(amtPaid)}`, sumValueX, postY, {
      fontSize: 8.8,
      fontStyle: 'bold',
      color: [5, 150, 105],
      align: 'right',
    });

    postY += 6;
    const balColor: [number, number, number] = balDue <= 0.005 ? [5, 150, 105] : [220, 38, 38];
    drawPdfText(doc, 'Balance Due', sumLabelX, postY, { fontSize: 9.2, fontStyle: 'bold', color: balColor });
    drawPdfText(doc, `${symbol} ${formatMoneyNum(balDue)}`, sumValueX, postY, {
      fontSize: 9.5,
      fontStyle: 'bold',
      color: balColor,
      align: 'right',
    });
  }

  // Stamp symmetrical executive footer & bottom brand bar across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(borderGray[0], borderGray[1], borderGray[2]);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageHeight - 14.5, rightX, pageHeight - 14.5);

    const pageFooterLeft = totalPages > 1
      ? footerLeft.replace(/^Page\s*\d+/i, `Page ${p} of ${totalPages}`)
      : footerLeft;
    const footerY = pageHeight - 9.5;
    drawPdfText(doc, pageFooterLeft, marginX, footerY, { fontSize: 7.2, color: [148, 163, 184] });
    drawPdfText(doc, footerRight, rightX, footerY, { fontSize: 7.2, color: [148, 163, 184], align: 'right' });

    // Bottom edge-to-edge accent + navy band
    doc.setFillColor(brandIndigo[0], brandIndigo[1], brandIndigo[2]);
    doc.rect(-1, pageHeight - 2.6, pageWidth + 2, 0.9, 'F');
    doc.setFillColor(brandNavy[0], brandNavy[1], brandNavy[2]);
    doc.rect(-1, pageHeight - 1.7, pageWidth + 2, 2.7, 'F');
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
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const dataUri = doc.output('datauristring');
  const base64 = dataUri.includes(',') ? dataUri.split(',')[1] : dataUri;
  const arrayBuffer = doc.output('arraybuffer');
  const dataBytes = new Uint8Array(arrayBuffer);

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

  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);

  if (returnUrl) {
    return blobUrl;
  }

  const dataUri = doc.output('datauristring');
  const base64 = dataUri.includes(',') ? dataUri.split(',')[1] : dataUri;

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

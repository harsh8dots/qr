import QRCode from 'qrcode';
import {
  DEFAULT_QR_DESIGN_CONFIG,
  type CornerDotStyle,
  type CornerSquareStyle,
  type ErrorCorrectionLevel,
  type FrameFontFamily,
  type FrameFontSize,
  type GradientDirection,
  type ModuleStyle,
  type PresetIconId,
  type QRDesignConfig,
} from '../types/qr';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Returns WCAG contrast ratio (1..21) between foreground and background colors.
 */
export function getContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface ScanabilityAssessment {
  contrastRatio: number;
  isContrastLow: boolean;
  effectiveErrorCorrection: ErrorCorrectionLevel;
  warnings: string[];
}

export function assessScanability(config: Partial<QRDesignConfig>): ScanabilityAssessment {
  const merged = mergeDesignConfig(config);
  const bgHex = merged.background.transparent ? '#FFFFFF' : merged.background.color;
  const fgRatio = getContrastRatio(merged.foreground.color, bgHex);
  const endRatio =
    merged.foreground.type === 'gradient' && merged.foreground.gradientEnd
      ? getContrastRatio(merged.foreground.gradientEnd, bgHex)
      : fgRatio;
  const eyeFrameRatio = merged.foreground.eyeFrameColor
    ? getContrastRatio(merged.foreground.eyeFrameColor, bgHex)
    : fgRatio;
  const eyeDotRatio = merged.foreground.eyeDotColor
    ? getContrastRatio(merged.foreground.eyeDotColor, bgHex)
    : fgRatio;

  const minRatio = Math.min(fgRatio, endRatio, eyeFrameRatio, eyeDotRatio);
  const hasLogo = Boolean(merged.logo?.url || merged.logo?.presetIcon);
  const effectiveErrorCorrection: ErrorCorrectionLevel = hasLogo
    ? 'H'
    : merged.errorCorrectionLevel;

  const warnings: string[] = [];
  if (minRatio < 3.0) {
    warnings.push(
      `Low foreground-to-background contrast (${minRatio}:1). Dark foreground on light background (>= 4.5:1) scans most reliably.`
    );
  }
  if (relativeLuminance(merged.foreground.color) > relativeLuminance(bgHex)) {
    warnings.push(
      'Inverted QR colors detected (light modules on dark background). Some older mobile scanners prefer dark modules on a light background.'
    );
  }
  if (merged.margin < 2) {
    warnings.push('Quiet zone margin is below recommended minimum (2 modules).');
  }

  return {
    contrastRatio: minRatio,
    isContrastLow: minRatio < 3.0,
    effectiveErrorCorrection,
    warnings,
  };
}

export function mergeDesignConfig(partial?: Partial<QRDesignConfig> | null): QRDesignConfig {
  const d = partial ?? {};
  return {
    errorCorrectionLevel: d.errorCorrectionLevel ?? DEFAULT_QR_DESIGN_CONFIG.errorCorrectionLevel,
    size: d.size ?? DEFAULT_QR_DESIGN_CONFIG.size,
    margin: d.margin ?? DEFAULT_QR_DESIGN_CONFIG.margin,
    foreground: {
      ...DEFAULT_QR_DESIGN_CONFIG.foreground,
      ...(d.foreground ?? {}),
    },
    background: {
      ...DEFAULT_QR_DESIGN_CONFIG.background,
      ...(d.background ?? {}),
    },
    moduleStyle: d.moduleStyle ?? DEFAULT_QR_DESIGN_CONFIG.moduleStyle,
    cornerSquareStyle: d.cornerSquareStyle ?? DEFAULT_QR_DESIGN_CONFIG.cornerSquareStyle,
    cornerDotStyle: d.cornerDotStyle ?? DEFAULT_QR_DESIGN_CONFIG.cornerDotStyle,
    frame: {
      ...DEFAULT_QR_DESIGN_CONFIG.frame,
      ...(d.frame ?? {}),
    },
    logo: d.logo ? { ...d.logo } : null,
  };
}

const PRESET_ICON_PATHS: Record<PresetIconId, { bg: string; fg: string; path: string }> = {
  whatsapp: {
    bg: '#16A34A',
    fg: '#FFFFFF',
    path: 'M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm4.8 13.7c-.2.6-1.2 1.1-1.7 1.2-.5.1-1 .1-1.7-.1-.4-.1-.9-.3-1.6-.6-2.8-1.2-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.4l.8 1.9c.1.2.1.4 0 .5-.1.2-.2.3-.3.5l-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.2.5.1.6-.1l.8-1c.2-.2.4-.2.6-.1l1.8.8c.2.1.4.2.5.3.1.2.1.7-.1 1.3z',
  },
  instagram: {
    bg: '#E11D48',
    fg: '#FFFFFF',
    path: 'M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm5 5.8A4.2 4.2 0 1 0 16.2 12 4.2 4.2 0 0 0 12 7.8zm0 6.9A2.7 2.7 0 1 1 14.7 12 2.7 2.7 0 0 1 12 14.7zm5.4-7.9a1 1 0 1 0 1 1 1 1 0 0 0-1-1z',
  },
  youtube: {
    bg: '#DC2626',
    fg: '#FFFFFF',
    path: 'M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5a2.7 2.7 0 0 0-1.9 1.9C2 8.9 2 12 2 12s0 3.1.4 4.8a2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9c.4-1.7.4-4.8.4-4.8s0-3.1-.4-4.8zM10 15.2V8.8L15.6 12 10 15.2z',
  },
  wifi: {
    bg: '#0284C7',
    fg: '#FFFFFF',
    path: 'M12 18.5a1.5 1.5 0 1 0 1.5 1.5A1.5 1.5 0 0 0 12 18.5zm-4.2-3a6 6 0 0 1 8.4 0l1.4-1.4a8 8 0 0 0-11.2 0zm-3.5-3.6a11 11 0 0 1 15.4 0l1.4-1.4a13 13 0 0 0-18.2 0z',
  },
  mail: {
    bg: '#4F46E5',
    fg: '#FFFFFF',
    path: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm8 7.5L4.5 7.5v9.5h15V7.5L12 12.5zm0-2L19 6H5l7 4.5z',
  },
  phone: {
    bg: '#059669',
    fg: '#FFFFFF',
    path: 'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.2 11.4 11.4 0 0 0 3.6.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.4a1 1 0 0 1 1 1 11.4 11.4 0 0 0 .6 3.6 1 1 0 0 1-.2 1z',
  },
  map: {
    bg: '#EA580C',
    fg: '#FFFFFF',
    path: 'M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 14.5 9 2.5 2.5 0 0 1 12 11.5z',
  },
  pdf: {
    bg: '#B91C1C',
    fg: '#FFFFFF',
    path: 'M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm8 1.5V8h4.5L14 3.5zM8 13h8v1.8H8V13zm0 3.5h6v1.8H8v-1.8z',
  },
  link: {
    bg: '#0F172A',
    fg: '#FFFFFF',
    path: 'M10.6 13.4a1 1 0 0 1 0-1.4l3.5-3.5a3 3 0 0 1 4.2 4.2l-2.1 2.1a3 3 0 0 1-4.2 0 1 1 0 0 1 1.4-1.4 1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 1 0-1.4-1.4l-3.5 3.5a1 1 0 0 1-1.4 0zm2.8-2.8a1 1 0 0 1 0 1.4l-3.5 3.5a3 3 0 1 1-4.2-4.2l2.1-2.1a3 3 0 0 1 4.2 0 1 1 0 0 1-1.4 1.4 1 1 0 0 0-1.4 0L7.1 12.7a1 1 0 0 0 1.4 1.4l3.5-3.5a1 1 0 0 1 1.4 0z',
  },
  star: {
    bg: '#D97706',
    fg: '#FFFFFF',
    path: 'M12 2l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 16.9 6.1 20l1.2-6.5L2.5 8.9 9.1 8z',
  },
};

function buildPresetIconDataUri(iconId: PresetIconId, bgOverride?: string | null): string {
  const icon = PRESET_ICON_PATHS[iconId] ?? PRESET_ICON_PATHS.link;
  const fillBg = bgOverride || icon.bg;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="${fillBg}"/><path d="${icon.path}" fill="${icon.fg}"/></svg>`;
  // Encode UTF-8 SVG cleanly as base64 in both browser and Node.js
  if (typeof Buffer !== 'undefined') {
    return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf-8').toString('base64')}`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function isFinderModule(row: number, col: number, count: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= count - 7;
  const inBottomLeft = row >= count - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function renderDataModule(
  x: number,
  y: number,
  size: number,
  style: ModuleStyle,
  fill: string
): string {
  switch (style) {
    case 'dots': {
      const r = (size * 0.42).toFixed(2);
      const cx = (x + size / 2).toFixed(2);
      const cy = (y + size / 2).toFixed(2);
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
    }
    case 'rounded': {
      const rx = (size * 0.3).toFixed(2);
      const inset = size * 0.04;
      const s = (size - inset * 2).toFixed(2);
      return `<rect x="${(x + inset).toFixed(2)}" y="${(y + inset).toFixed(2)}" width="${s}" height="${s}" rx="${rx}" ry="${rx}" fill="${fill}"/>`;
    }
    case 'classy': {
      const inset = size * 0.03;
      const x0 = x + inset;
      const y0 = y + inset;
      const s = size - inset * 2;
      const r = s * 0.42;
      return `<path d="M${(x0 + r).toFixed(2)} ${y0.toFixed(2)} H${(x0 + s).toFixed(2)} V${(y0 + s - r).toFixed(2)} A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${(x0 + s - r).toFixed(2)} ${(y0 + s).toFixed(2)} H${x0.toFixed(2)} V${(y0 + r).toFixed(2)} A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${(x0 + r).toFixed(2)} ${y0.toFixed(2)} Z" fill="${fill}"/>`;
    }
    case 'classy-rounded': {
      const inset = size * 0.04;
      const s = (size - inset * 2).toFixed(2);
      const rx = (size * 0.44).toFixed(2);
      return `<rect x="${(x + inset).toFixed(2)}" y="${(y + inset).toFixed(2)}" width="${s}" height="${s}" rx="${rx}" ry="${rx}" fill="${fill}"/>`;
    }
    case 'star': {
      const cx = x + size / 2;
      const cy = y + size / 2;
      const outer = size * 0.49;
      const inner = size * 0.25;
      const pts: string[] = [];
      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI / 4) * i - Math.PI / 2;
        const rad = i % 2 === 0 ? outer : inner;
        pts.push(`${(cx + rad * Math.cos(angle)).toFixed(2)},${(cy + rad * Math.sin(angle)).toFixed(2)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="${fill}"/>`;
    }
    case 'diamond': {
      const cx = x + size / 2;
      const cy = y + size / 2;
      const half = size * 0.48;
      return `<polygon points="${cx.toFixed(2)},${(cy - half).toFixed(2)} ${(cx + half).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(cy + half).toFixed(2)} ${(cx - half).toFixed(2)},${cy.toFixed(2)}" fill="${fill}"/>`;
    }
    case 'square':
    default: {
      const s = (size + 0.04).toFixed(2);
      return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${s}" height="${s}" fill="${fill}"/>`;
    }
  }
}

function renderFinderEye(
  x: number,
  y: number,
  moduleSize: number,
  squareStyle: CornerSquareStyle,
  dotStyle: CornerDotStyle,
  eyeFrameFill: string,
  eyeDotFill: string,
  cutoutBg: string
): string {
  const outerSize = moduleSize * 7;
  const innerGapSize = moduleSize * 5;
  const dotSize = moduleSize * 3;
  const innerOffset = moduleSize;
  const dotOffset = moduleSize * 2;

  let outerSvg = '';
  if (squareStyle === 'leaf') {
    const r = outerSize * 0.34;
    const ir = innerGapSize * 0.32;
    const x1 = x;
    const y1 = y;
    const ix = x + innerOffset;
    const iy = y + innerOffset;
    outerSvg = [
      `<path d="M${(x1 + r).toFixed(2)} ${y1.toFixed(2)} H${(x1 + outerSize).toFixed(2)} V${(y1 + outerSize - r).toFixed(2)} A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${(x1 + outerSize - r).toFixed(2)} ${(y1 + outerSize).toFixed(2)} H${x1.toFixed(2)} V${(y1 + r).toFixed(2)} A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${(x1 + r).toFixed(2)} ${y1.toFixed(2)} Z" fill="${eyeFrameFill}"/>`,
      `<path d="M${(ix + ir).toFixed(2)} ${iy.toFixed(2)} H${(ix + innerGapSize).toFixed(2)} V${(iy + innerGapSize - ir).toFixed(2)} A${ir.toFixed(2)} ${ir.toFixed(2)} 0 0 1 ${(ix + innerGapSize - ir).toFixed(2)} ${(iy + innerGapSize).toFixed(2)} H${ix.toFixed(2)} V${(iy + ir).toFixed(2)} A${ir.toFixed(2)} ${ir.toFixed(2)} 0 0 1 ${(ix + ir).toFixed(2)} ${iy.toFixed(2)} Z" fill="${cutoutBg}"/>`,
    ].join('');
  } else {
    let outerRx = 0;
    let innerRx = 0;
    if (squareStyle === 'rounded') {
      outerRx = moduleSize * 1.1;
      innerRx = moduleSize * 0.7;
    } else if (squareStyle === 'extra-rounded') {
      outerRx = moduleSize * 2.1;
      innerRx = moduleSize * 1.4;
    } else if (squareStyle === 'dots') {
      outerRx = outerSize / 2;
      innerRx = innerGapSize / 2;
    }

    outerSvg = [
      `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${outerSize.toFixed(2)}" height="${outerSize.toFixed(2)}" rx="${outerRx.toFixed(2)}" ry="${outerRx.toFixed(2)}" fill="${eyeFrameFill}"/>`,
      `<rect x="${(x + innerOffset).toFixed(2)}" y="${(y + innerOffset).toFixed(2)}" width="${innerGapSize.toFixed(2)}" height="${innerGapSize.toFixed(2)}" rx="${innerRx.toFixed(2)}" ry="${innerRx.toFixed(2)}" fill="${cutoutBg}"/>`,
    ].join('');
  }

  let dotSvg = '';
  if (dotStyle === 'dot') {
    const r = (dotSize / 2).toFixed(2);
    const cx = (x + dotOffset + dotSize / 2).toFixed(2);
    const cy = (y + dotOffset + dotSize / 2).toFixed(2);
    dotSvg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${eyeDotFill}"/>`;
  } else if (dotStyle === 'diamond') {
    const cx = x + dotOffset + dotSize / 2;
    const cy = y + dotOffset + dotSize / 2;
    const half = dotSize / 2;
    dotSvg = `<polygon points="${cx.toFixed(2)},${(cy - half).toFixed(2)} ${(cx + half).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(cy + half).toFixed(2)} ${(cx - half).toFixed(2)},${cy.toFixed(2)}" fill="${eyeDotFill}"/>`;
  } else {
    const dotRx = dotStyle === 'rounded' ? (moduleSize * 0.75).toFixed(2) : '0';
    dotSvg = `<rect x="${(x + dotOffset).toFixed(2)}" y="${(y + dotOffset).toFixed(2)}" width="${dotSize.toFixed(2)}" height="${dotSize.toFixed(2)}" rx="${dotRx}" ry="${dotRx}" fill="${eyeDotFill}"/>`;
  }

  return outerSvg + dotSvg;
}

function buildGradientDef(
  id: string,
  c1: string,
  c2: string,
  direction: GradientDirection = 'linear-45'
): string {
  if (direction === 'radial') {
    return `<radialGradient id="${id}" cx="50%" cy="50%" r="65%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></radialGradient>`;
  }
  if (direction === 'linear-90') {
    return `<linearGradient id="${id}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>`;
  }
  if (direction === 'linear-135') {
    return `<linearGradient id="${id}" x1="100%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>`;
  }
  return `<linearGradient id="${id}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>`;
}

function resolveFontFamilyCss(family: FrameFontFamily = 'sans'): string {
  switch (family) {
    case 'serif':
      return 'Georgia, Times New Roman, serif';
    case 'mono':
      return 'Courier New, monospace';
    case 'rounded':
      return 'Trebuchet MS, Arial Rounded MT Bold, sans-serif';
    case 'sans':
    default:
      return 'Arial, Helvetica, sans-serif';
  }
}

function resolveFontSizeScale(size: FrameFontSize = 'md'): number {
  switch (size) {
    case 'sm':
      return 0.34;
    case 'lg':
      return 0.52;
    case 'md':
    default:
      return 0.43;
  }
}

export interface RenderQrSvgOptions {
  /** Override size in pixels (e.g., 1024, 2048, 4096 for high-res downloads). */
  sizeOverride?: number;
  /** Resolved data URI (e.g., data:image/png;base64,...) for self-contained SVG/PNG/PDF exports. */
  resolvedLogoDataUri?: string | null;
}

export interface RenderedQrResult {
  svg: string;
  width: number;
  height: number;
  moduleCount: number;
  effectiveErrorCorrection: ErrorCorrectionLevel;
}

/**
 * Deterministically renders any payload and design configuration to standalone SVG 1.1.
 * Shared across frontend live preview and backend PNG/SVG/WebP/PDF export.
 */
export function renderQrSvg(
  payload: string,
  partialDesign?: Partial<QRDesignConfig> | null,
  options: RenderQrSvgOptions = {}
): RenderedQrResult {
  const design = mergeDesignConfig(partialDesign);
  const presetUri = design.logo?.presetIcon
    ? buildPresetIconDataUri(design.logo.presetIcon, design.logo.bgColor)
    : null;
  const logoSrc = options.resolvedLogoDataUri ?? design.logo?.url ?? presetUri ?? null;
  const hasLogo = Boolean(logoSrc);
  const effectiveECL: ErrorCorrectionLevel = hasLogo ? 'H' : design.errorCorrectionLevel;

  const qr = QRCode.create(payload || ' ', {
    errorCorrectionLevel: effectiveECL,
  });

  const moduleCount = qr.modules.size;
  const qrCanvasSize = options.sizeOverride ?? design.size;
  const marginModules = design.margin;
  const totalModules = moduleCount + marginModules * 2;
  const moduleSize = qrCanvasSize / totalModules;

  const frameStyle = design.frame.style;
  const framePadding = frameStyle === 'none' ? 0 : Math.round(qrCanvasSize * 0.06);
  const hasBanner =
    frameStyle === 'bottom-label' ||
    frameStyle === 'top-label' ||
    frameStyle === 'badge' ||
    frameStyle === 'ribbon' ||
    frameStyle === 'card-caption';
  const bannerHeight = hasBanner ? Math.round(qrCanvasSize * 0.14) : 0;

  const totalWidth = qrCanvasSize + framePadding * 2;
  const totalHeight = qrCanvasSize + framePadding * 2 + bannerHeight;
  const qrOffsetX = framePadding;
  const qrOffsetY = frameStyle === 'top-label' ? framePadding + bannerHeight : framePadding;

  const defs: string[] = [];

  let bgPaint = design.background.transparent ? 'none' : design.background.color;
  if (
    !design.background.transparent &&
    design.background.type === 'gradient' &&
    design.background.gradientEnd
  ) {
    defs.push(
      buildGradientDef(
        'qrBgGrad',
        design.background.color,
        design.background.gradientEnd,
        design.background.gradientDirection
      )
    );
    bgPaint = 'url(#qrBgGrad)';
  }
  const cutoutBg = design.background.transparent ? '#FFFFFF' : design.background.color;

  let fgPaint = design.foreground.color;
  if (design.foreground.type === 'gradient' && design.foreground.gradientEnd) {
    defs.push(
      buildGradientDef(
        'qrFgGrad',
        design.foreground.color,
        design.foreground.gradientEnd,
        design.foreground.gradientDirection
      )
    );
    fgPaint = 'url(#qrFgGrad)';
  }

  const eyeFramePaint = design.foreground.eyeFrameColor || fgPaint;
  const eyeDotPaint = design.foreground.eyeDotColor || fgPaint;

  const logoRatio = Math.min(Math.max(design.logo?.sizeRatio ?? 0.2, 0.1), 0.24);
  const logoBoxModules = hasLogo ? Math.ceil(moduleCount * logoRatio) : 0;
  const logoStartModule = Math.floor((moduleCount - logoBoxModules) / 2);
  const logoEndModule = logoStartModule + logoBoxModules;

  const elements: string[] = [];

  const frameColor = design.frame.color ?? '#0F172A';
  const frameTextColor = design.frame.textColor ?? '#FFFFFF';
  const frameLabel = escapeXml((design.frame.label ?? 'SCAN ME').trim() || 'SCAN ME');

  if (frameStyle === 'none') {
    if (bgPaint !== 'none') {
      elements.push(
        `<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="${bgPaint}"/>`
      );
    }
  } else {
    const outerRadius = Math.round(qrCanvasSize * 0.045);
    const innerRadius = Math.round(qrCanvasSize * 0.03);
    const innerFill = bgPaint === 'none' ? cutoutBg : bgPaint;

    if (frameStyle === 'simple') {
      elements.push(
        `<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" rx="${outerRadius}" ry="${outerRadius}" fill="${innerFill}" stroke="${frameColor}" stroke-width="${Math.max(4, Math.round(qrCanvasSize * 0.014))}"/>`
      );
    } else if (frameStyle === 'ribbon') {
      elements.push(
        `<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" rx="${outerRadius}" ry="${outerRadius}" fill="${innerFill}" stroke="${frameColor}" stroke-width="${Math.max(3, Math.round(qrCanvasSize * 0.01))}"/>`
      );
      const pillW = Math.round(totalWidth * 0.72);
      const pillH = Math.round(bannerHeight * 0.78);
      const pillX = Math.round((totalWidth - pillW) / 2);
      const pillY = Math.round(framePadding + qrCanvasSize + (bannerHeight - pillH) * 0.35);
      elements.push(
        `<rect x="${pillX}" y="${pillY}" width="${pillW}" height="${pillH}" rx="${Math.round(pillH / 2)}" ry="${Math.round(pillH / 2)}" fill="${frameColor}"/>`
      );
    } else if (frameStyle === 'card-caption') {
      elements.push(
        `<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" rx="${outerRadius}" ry="${outerRadius}" fill="${cutoutBg}" stroke="${frameColor}" stroke-width="${Math.max(3, Math.round(qrCanvasSize * 0.01))}"/>`
      );
      if (bgPaint !== 'none' && bgPaint !== cutoutBg) {
        elements.push(
          `<rect x="${qrOffsetX}" y="${qrOffsetY}" width="${qrCanvasSize}" height="${qrCanvasSize}" rx="${innerRadius}" ry="${innerRadius}" fill="${innerFill}"/>`
        );
      }
    } else {
      elements.push(
        `<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" rx="${outerRadius}" ry="${outerRadius}" fill="${frameColor}"/>`
      );
      elements.push(
        `<rect x="${qrOffsetX}" y="${qrOffsetY}" width="${qrCanvasSize}" height="${qrCanvasSize}" rx="${innerRadius}" ry="${innerRadius}" fill="${innerFill}"/>`
      );
    }
  }

  const matrixOriginX = qrOffsetX + marginModules * moduleSize;
  const matrixOriginY = qrOffsetY + marginModules * moduleSize;

  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (!qr.modules.get(row, col)) continue;
      if (isFinderModule(row, col, moduleCount)) continue;
      if (
        hasLogo &&
        row >= logoStartModule &&
        row < logoEndModule &&
        col >= logoStartModule &&
        col < logoEndModule
      ) {
        continue;
      }
      const x = matrixOriginX + col * moduleSize;
      const y = matrixOriginY + row * moduleSize;
      elements.push(renderDataModule(x, y, moduleSize, design.moduleStyle, fgPaint));
    }
  }

  const finderCoords: Array<[number, number]> = [
    [0, 0],
    [0, moduleCount - 7],
    [moduleCount - 7, 0],
  ];
  for (const [fRow, fCol] of finderCoords) {
    elements.push(
      renderFinderEye(
        matrixOriginX + fCol * moduleSize,
        matrixOriginY + fRow * moduleSize,
        moduleSize,
        design.cornerSquareStyle,
        design.cornerDotStyle,
        eyeFramePaint,
        eyeDotPaint,
        cutoutBg
      )
    );
  }

  if (hasLogo && logoSrc) {
    const cutoutSize = logoBoxModules * moduleSize;
    const cutoutX = matrixOriginX + logoStartModule * moduleSize;
    const cutoutY = matrixOriginY + logoStartModule * moduleSize;
    const logoPadding = Math.min(design.logo?.margin ?? 6, cutoutSize * 0.22);
    const imgX = cutoutX + logoPadding;
    const imgY = cutoutY + logoPadding;
    const imgSize = Math.max(8, cutoutSize - logoPadding * 2);

    const shape = design.logo?.shape ?? 'rounded';
    const cutoutRadius =
      shape === 'circle' ? cutoutSize / 2 : shape === 'rounded' ? cutoutSize * 0.18 : 0;
    const imgRadius =
      shape === 'circle' ? imgSize / 2 : shape === 'rounded' ? imgSize * 0.16 : 0;

    const logoCutoutBg = design.logo?.bgColor || cutoutBg;
    const logoBorderColor = design.logo?.borderColor || null;
    const logoBorderWidth = design.logo?.borderWidth ?? 0;

    defs.push(
      `<clipPath id="qrLogoClip"><rect x="${imgX.toFixed(2)}" y="${imgY.toFixed(2)}" width="${imgSize.toFixed(2)}" height="${imgSize.toFixed(2)}" rx="${imgRadius.toFixed(2)}" ry="${imgRadius.toFixed(2)}"/></clipPath>`
    );

    elements.push(
      `<rect x="${cutoutX.toFixed(2)}" y="${cutoutY.toFixed(2)}" width="${cutoutSize.toFixed(2)}" height="${cutoutSize.toFixed(2)}" rx="${cutoutRadius.toFixed(2)}" ry="${cutoutRadius.toFixed(2)}" fill="${logoCutoutBg}"${
        logoBorderColor && logoBorderWidth > 0
          ? ` stroke="${logoBorderColor}" stroke-width="${logoBorderWidth}"`
          : ''
      }/>`
    );
    elements.push(
      `<image href="${escapeXml(logoSrc)}" x="${imgX.toFixed(2)}" y="${imgY.toFixed(2)}" width="${imgSize.toFixed(2)}" height="${imgSize.toFixed(2)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#qrLogoClip)"/>`
    );
  }

  if (bannerHeight > 0) {
    const fontSize = Math.max(
      14,
      Math.round(bannerHeight * resolveFontSizeScale(design.frame.fontSize))
    );
    const fontFamily = resolveFontFamilyCss(design.frame.fontFamily);
    const textX = Math.round(totalWidth / 2);
    const textY =
      frameStyle === 'top-label'
        ? Math.round(framePadding + bannerHeight * 0.54)
        : frameStyle === 'ribbon'
          ? Math.round(framePadding + qrCanvasSize + bannerHeight * 0.56)
          : Math.round(framePadding + qrCanvasSize + bannerHeight * 0.6);

    const captionColor =
      frameStyle === 'card-caption' ? design.frame.textColor ?? frameColor : frameTextColor;

    elements.push(
      `<text x="${textX}" y="${textY}" text-anchor="middle" dominant-baseline="middle" fill="${captionColor}" font-family="${fontFamily}" font-weight="700" font-size="${fontSize}" letter-spacing="1.4">${frameLabel}</text>`
    );
  }

  const defsBlock = defs.length > 0 ? `<defs>${defs.join('')}</defs>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}" role="img" aria-label="QR Code">${defsBlock}${elements.join('')}</svg>`;

  return {
    svg,
    width: totalWidth,
    height: totalHeight,
    moduleCount,
    effectiveErrorCorrection: effectiveECL,
  };
}

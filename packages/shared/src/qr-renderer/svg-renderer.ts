import QRCode from 'qrcode';
import {
  DEFAULT_QR_DESIGN_CONFIG,
  type CornerDotStyle,
  type CornerSquareStyle,
  type ErrorCorrectionLevel,
  type ModuleStyle,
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
  const minRatio = Math.min(fgRatio, endRatio);
  const hasLogo = Boolean(merged.logo?.url);
  const effectiveErrorCorrection: ErrorCorrectionLevel = hasLogo
    ? 'H'
    : merged.errorCorrectionLevel;

  const warnings: string[] = [];
  if (minRatio < 3.0) {
    warnings.push(
      `Low foreground-to-background contrast (${minRatio}:1). Dark foreground on light background (>= 4.5:1) scans most reliably.`
    );
  }
  if (
    relativeLuminance(merged.foreground.color) > relativeLuminance(bgHex)
  ) {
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
    case 'diamond': {
      const cx = x + size / 2;
      const cy = y + size / 2;
      const half = size * 0.48;
      return `<polygon points="${cx.toFixed(2)},${(cy - half).toFixed(2)} ${(cx + half).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(cy + half).toFixed(2)} ${(cx - half).toFixed(2)},${cy.toFixed(2)}" fill="${fill}"/>`;
    }
    case 'square':
    default: {
      // Slight +0.04 overlap avoids hairline anti-aliasing seams between adjacent squares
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
  fill: string,
  cutoutBg: string
): string {
  const outerSize = moduleSize * 7;
  const innerGapSize = moduleSize * 5;
  const dotSize = moduleSize * 3;
  const innerOffset = moduleSize;
  const dotOffset = moduleSize * 2;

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

  let dotSvg = '';
  if (dotStyle === 'dot') {
    const r = (dotSize / 2).toFixed(2);
    const cx = (x + dotOffset + dotSize / 2).toFixed(2);
    const cy = (y + dotOffset + dotSize / 2).toFixed(2);
    dotSvg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
  } else {
    const dotRx = dotStyle === 'rounded' ? (moduleSize * 0.75).toFixed(2) : '0';
    dotSvg = `<rect x="${(x + dotOffset).toFixed(2)}" y="${(y + dotOffset).toFixed(2)}" width="${dotSize.toFixed(2)}" height="${dotSize.toFixed(2)}" rx="${dotRx}" ry="${dotRx}" fill="${fill}"/>`;
  }

  return [
    `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${outerSize.toFixed(2)}" height="${outerSize.toFixed(2)}" rx="${outerRx.toFixed(2)}" ry="${outerRx.toFixed(2)}" fill="${fill}"/>`,
    `<rect x="${(x + innerOffset).toFixed(2)}" y="${(y + innerOffset).toFixed(2)}" width="${innerGapSize.toFixed(2)}" height="${innerGapSize.toFixed(2)}" rx="${innerRx.toFixed(2)}" ry="${innerRx.toFixed(2)}" fill="${cutoutBg}"/>`,
    dotSvg,
  ].join('');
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
 * Shared across frontend live preview and backend PNG/SVG/PDF export.
 */
export function renderQrSvg(
  payload: string,
  partialDesign?: Partial<QRDesignConfig> | null,
  options: RenderQrSvgOptions = {}
): RenderedQrResult {
  const design = mergeDesignConfig(partialDesign);
  const logoSrc = options.resolvedLogoDataUri ?? design.logo?.url ?? null;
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
  const bannerHeight =
    frameStyle === 'bottom-label' || frameStyle === 'top-label' || frameStyle === 'badge'
      ? Math.round(qrCanvasSize * 0.14)
      : 0;

  const totalWidth = qrCanvasSize + framePadding * 2;
  const totalHeight = qrCanvasSize + framePadding * 2 + bannerHeight;
  const qrOffsetX = framePadding;
  const qrOffsetY = frameStyle === 'top-label' ? framePadding + bannerHeight : framePadding;

  const bgColor = design.background.transparent ? 'none' : design.background.color;
  const cutoutBg = design.background.transparent ? '#FFFFFF' : design.background.color;

  const defs: string[] = [];
  let fgPaint = design.foreground.color;

  if (design.foreground.type === 'gradient' && design.foreground.gradientEnd) {
    const gradId = 'qrFgGrad';
    const c1 = design.foreground.color;
    const c2 = design.foreground.gradientEnd;
    if (design.foreground.gradientDirection === 'radial') {
      defs.push(
        `<radialGradient id="${gradId}" cx="50%" cy="50%" r="65%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></radialGradient>`
      );
    } else if (design.foreground.gradientDirection === 'linear-90') {
      defs.push(
        `<linearGradient id="${gradId}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>`
      );
    } else {
      defs.push(
        `<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>`
      );
    }
    fgPaint = `url(#${gradId})`;
  }

  // Logo cutout bounds in matrix module coordinates
  const logoRatio = Math.min(Math.max(design.logo?.sizeRatio ?? 0.2, 0.1), 0.24);
  const logoBoxModules = hasLogo ? Math.ceil(moduleCount * logoRatio) : 0;
  // Ensure centered odd/even symmetry around matrix center
  const logoStartModule = Math.floor((moduleCount - logoBoxModules) / 2);
  const logoEndModule = logoStartModule + logoBoxModules;

  const elements: string[] = [];

  // Outer canvas background / frame container
  const frameColor = design.frame.color ?? '#0F172A';
  const frameTextColor = design.frame.textColor ?? '#FFFFFF';
  const frameLabel = escapeXml((design.frame.label ?? 'SCAN ME').trim() || 'SCAN ME');

  if (frameStyle === 'none') {
    if (bgColor !== 'none') {
      elements.push(`<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="${bgColor}"/>`);
    }
  } else {
    const outerRadius = Math.round(qrCanvasSize * 0.045);
    const innerRadius = Math.round(qrCanvasSize * 0.03);
    if (frameStyle === 'simple') {
      elements.push(
        `<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" rx="${outerRadius}" ry="${outerRadius}" fill="${cutoutBg}" stroke="${frameColor}" stroke-width="${Math.max(4, Math.round(qrCanvasSize * 0.014))}"/>`
      );
    } else if (frameStyle === 'badge') {
      elements.push(
        `<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" rx="${outerRadius}" ry="${outerRadius}" fill="${frameColor}"/>`
      );
      elements.push(
        `<rect x="${qrOffsetX}" y="${qrOffsetY}" width="${qrCanvasSize}" height="${qrCanvasSize}" rx="${innerRadius}" ry="${innerRadius}" fill="${cutoutBg}"/>`
      );
    } else {
      // top-label or bottom-label
      elements.push(
        `<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" rx="${outerRadius}" ry="${outerRadius}" fill="${frameColor}"/>`
      );
      elements.push(
        `<rect x="${qrOffsetX}" y="${qrOffsetY}" width="${qrCanvasSize}" height="${qrCanvasSize}" rx="${innerRadius}" ry="${innerRadius}" fill="${cutoutBg}"/>`
      );
    }
  }

  // QR data modules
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

  // Finder eyes (top-left, top-right, bottom-left)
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
        fgPaint,
        cutoutBg
      )
    );
  }

  // Center logo overlay
  if (hasLogo && logoSrc) {
    const cutoutSize = logoBoxModules * moduleSize;
    const cutoutX = matrixOriginX + logoStartModule * moduleSize;
    const cutoutY = matrixOriginY + logoStartModule * moduleSize;
    const logoPadding = Math.min(design.logo?.margin ?? 6, cutoutSize * 0.2);
    const imgX = cutoutX + logoPadding;
    const imgY = cutoutY + logoPadding;
    const imgSize = Math.max(8, cutoutSize - logoPadding * 2);

    const shape = design.logo?.shape ?? 'rounded';
    const cutoutRadius =
      shape === 'circle' ? cutoutSize / 2 : shape === 'rounded' ? cutoutSize * 0.18 : 0;
    const imgRadius =
      shape === 'circle' ? imgSize / 2 : shape === 'rounded' ? imgSize * 0.16 : 0;

    defs.push(
      `<clipPath id="qrLogoClip"><rect x="${imgX.toFixed(2)}" y="${imgY.toFixed(2)}" width="${imgSize.toFixed(2)}" height="${imgSize.toFixed(2)}" rx="${imgRadius.toFixed(2)}" ry="${imgRadius.toFixed(2)}"/></clipPath>`
    );

    elements.push(
      `<rect x="${cutoutX.toFixed(2)}" y="${cutoutY.toFixed(2)}" width="${cutoutSize.toFixed(2)}" height="${cutoutSize.toFixed(2)}" rx="${cutoutRadius.toFixed(2)}" ry="${cutoutRadius.toFixed(2)}" fill="${cutoutBg}"/>`
    );
    elements.push(
      `<image href="${escapeXml(logoSrc)}" x="${imgX.toFixed(2)}" y="${imgY.toFixed(2)}" width="${imgSize.toFixed(2)}" height="${imgSize.toFixed(2)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#qrLogoClip)"/>`
    );
  }

  // Frame banner text
  if (bannerHeight > 0) {
    const fontSize = Math.max(14, Math.round(bannerHeight * 0.44));
    const textX = Math.round(totalWidth / 2);
    const textY =
      frameStyle === 'top-label'
        ? Math.round(framePadding + bannerHeight * 0.56)
        : Math.round(framePadding + qrCanvasSize + bannerHeight * 0.62);

    elements.push(
      `<text x="${textX}" y="${textY}" text-anchor="middle" dominant-baseline="middle" fill="${frameTextColor}" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${fontSize}" letter-spacing="1.5">${frameLabel}</text>`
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

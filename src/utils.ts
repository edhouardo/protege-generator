// Convert hex color to RGB
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : null;
}

// Linear interpolation between two colors
export function lerpColor(
  color1: { r: number; g: number; b: number },
  color2: { r: number; g: number; b: number },
  t: number
): { r: number; g: number; b: number } {
  return {
    r: Math.round(color1.r + (color2.r - color1.r) * t),
    g: Math.round(color1.g + (color2.g - color1.g) * t),
    b: Math.round(color1.b + (color2.b - color1.b) * t),
  };
}

// 4-stop palette ramp: maps t [0,1] across 4 color stops with piecewise interpolation
// segment 1: [0.00-0.33] Dark -> Mid1
// segment 2: [0.33-0.66] Mid1 -> Mid2
// segment 3: [0.66-1.00] Mid2 -> Light
export function paletteRamp(
  dark: { r: number; g: number; b: number },
  mid1: { r: number; g: number; b: number },
  mid2: { r: number; g: number; b: number },
  light: { r: number; g: number; b: number },
  t: number
): { r: number; g: number; b: number } {
  // Clamp t to [0, 1]
  t = Math.max(0, Math.min(1, t));

  if (t <= 0.33) {
    // Segment 1: Dark -> Mid1
    const localT = t / 0.33;
    return lerpColor(dark, mid1, localT);
  } else if (t <= 0.66) {
    // Segment 2: Mid1 -> Mid2
    const localT = (t - 0.33) / 0.33;
    return lerpColor(mid1, mid2, localT);
  } else {
    // Segment 3: Mid2 -> Light
    const localT = (t - 0.66) / 0.34;
    return lerpColor(mid2, light, localT);
  }
}

// Apply gamma and contrast adjustments to normalized luminance
export function applyGammaAndContrast(t: number, gamma: number, contrast: number): number {
  // Apply gamma correction
  let adjusted = Math.pow(t, 1 / gamma);
  
  // Apply contrast adjustment (simple curve around 0.5)
  // Contrast of 0 = no change, positive = more contrast, negative = less contrast
  adjusted = 0.5 + (adjusted - 0.5) * (1 + contrast);
  
  // Clamp to [0, 1]
  return Math.max(0, Math.min(1, adjusted));
}

// Calculate crop rectangle to center-crop image to square
export function cropToSquare(
  imgWidth: number,
  imgHeight: number
): { x: number; y: number; size: number } {
  const size = Math.min(imgWidth, imgHeight);
  const x = (imgWidth - size) / 2;
  const y = (imgHeight - size) / 2;
  return { x, y, size };
}

// Calculate luminance using Rec. 709 formula
export function calculateLuminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

# Pixel Grid Mapper

A web tool that converts uploaded images into pixel-grid mosaics rendered as a 1080x1080 square canvas. The mosaic uses luminance-based color mapping to create artistic grid-based representations of images.

## Features

- Upload any image and convert it to a pixel grid mosaic
- Adjustable grid resolution (10-200 cells)
- Customizable color palette (background, shadow, highlight, grid lines)
- Gamma and contrast controls for fine-tuning the luminance mapping
- Export as PNG at 1080x1080 resolution

## Getting Started

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

The app will be available at `http://localhost:5173` (or the port Vite assigns).

### Build

```bash
npm run build
```

## How It Works

### Luminance Mapping

The tool converts each pixel in your image to a color in the mosaic by:

1. **Center-cropping**: The uploaded image is center-cropped to a square to ensure it fills the 1080x1080 canvas properly.

2. **Sampling**: The cropped square is sampled down to an N×N grid (where N is the grid size you choose). Each cell in the final mosaic corresponds to one sampled pixel.

3. **Luminance Calculation**: For each sampled pixel, the luminance is calculated using the Rec. 709 standard formula:
   ```
   L = 0.2126 × R + 0.7152 × G + 0.0722 × B
   ```
   This gives a value between 0 (black) and 255 (white), which is then normalized to a value `t` between 0 and 1.

4. **Transparency Handling**: If a pixel has low alpha (transparency < 10), it's treated as background and not colored, allowing the background color to show through.

5. **Color Interpolation**: The normalized luminance value is used to interpolate between the shadow color (for dark areas) and highlight color (for bright areas).

### Gamma and Contrast

The luminance mapping can be adjusted using two controls:

- **Gamma**: Applies gamma correction to the luminance curve. Values < 1.0 brighten the image, values > 1.0 darken it. The formula is: `t = t^(1/gamma)`. Default: 1.2

- **Contrast**: Adjusts the contrast around the midpoint (0.5). Positive values increase contrast (darker darks, brighter brights), negative values decrease it. The formula is: `adjusted = 0.5 + (t - 0.5) × (1 + contrast)`. Default: 0.15

These adjustments are applied to the normalized luminance before color interpolation, giving you fine control over how the image maps to your chosen color palette.

### Export

Click "Download PNG (1080x1080)" to export the current canvas as a PNG file. The exported image is exactly 1080×1080 pixels, matching the internal canvas resolution.

## Controls

- **Grid Size (N)**: Number of cells per side (10-200). Larger values show more detail but smaller cells.
- **Background Color**: Hex color for the canvas background (default: #1B0830)
- **Shadow Color**: Hex color for dark areas (default: #6A1BB8)
- **Highlight Color**: Hex color for bright areas (default: #D8B6FF)
- **Grid Line Color**: Hex color for the grid overlay (default: #2C1446)
- **Grid Line Width**: Thickness of grid lines in pixels (0-8, default: 2)
- **Gamma**: Gamma correction value (0.3-3.0, default: 1.2)
- **Contrast**: Contrast adjustment (-1.0 to 1.0, default: 0.15)

## Technical Details

- Built with Vite + React + TypeScript
- Uses HTML5 Canvas for rendering
- All processing happens client-side
- No external dependencies beyond React

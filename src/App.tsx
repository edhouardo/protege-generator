import { useState, useRef, useEffect } from 'react';
import './App.css';
import {
  hexToRgb,
  paletteRamp,
  applyGammaAndContrast,
  cropToSquare,
  calculateLuminance,
} from './utils';

const OUTPUT_SIZE = 1080;

function App() {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [gridSize, setGridSize] = useState(40);
  const [backgroundColor, setBackgroundColor] = useState('#2E044A');
  const [paletteDark, setPaletteDark] = useState('#9C3EE6');
  const [paletteMid1, setPaletteMid1] = useState('#B052FA');
  const [paletteMid2, setPaletteMid2] = useState('#C171FF');
  const [paletteLight, setPaletteLight] = useState('#D7A4FF');
  const [gridLineColor, setGridLineColor] = useState('#431D5C');
  const [gridLineWidth, setGridLineWidth] = useState(2.0);
  const [gamma, setGamma] = useState(1.2);
  const [contrast, setContrast] = useState(0.15);
  const [ignoreBackground, setIgnoreBackground] = useState(true);
  const [bgTolerance, setBgTolerance] = useState(20);
  const [imageScale, setImageScale] = useState(1.0);
  const [invertTones, setInvertTones] = useState(false);
  const [useSourceGrid, setUseSourceGrid] = useState(false);
  const [sourceGridSize, setSourceGridSize] = useState(10);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);

  // Process sampled ImageData: apply background removal if enabled
  const processImageData = (
    imageData: ImageData,
    ignoreBg: boolean,
    tolerance: number
  ): ImageData => {
    if (!ignoreBg) {
      return imageData;
    }

    const data = new Uint8ClampedArray(imageData.data);
    const N = imageData.width;
    const threshold = (tolerance / 100) * 255;

    // Compute background seed color from corners
    const corners = [
      { x: 0, y: 0 },
      { x: N - 1, y: 0 },
      { x: 0, y: N - 1 },
      { x: N - 1, y: N - 1 },
    ];

    let bgR = 0;
    let bgG = 0;
    let bgB = 0;

    for (const corner of corners) {
      const idx = (corner.y * N + corner.x) * 4;
      bgR += data[idx];
      bgG += data[idx + 1];
      bgB += data[idx + 2];
    }

    bgR = Math.round(bgR / 4);
    bgG = Math.round(bgG / 4);
    bgB = Math.round(bgB / 4);

    // Process each pixel
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const idx = (y * N + x) * 4;
        const a = data[idx + 3];

        // Skip already transparent pixels
        if (a < 10) continue;

        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        // Compute Euclidean distance to background color
        const dist = Math.sqrt(
          Math.pow(r - bgR, 2) + Math.pow(g - bgG, 2) + Math.pow(b - bgB, 2)
        );

        // If within threshold, make transparent
        if (dist <= threshold) {
          data[idx + 3] = 0;
        }
      }
    }

    return new ImageData(data, N, N);
  };

  // Expand S×S ImageData to N×N using nearest-neighbor
  const expandImageData = (sourceData: ImageData, targetN: number): ImageData => {
    const S = sourceData.width;
    const targetData = new Uint8ClampedArray(targetN * targetN * 4);

    for (let y = 0; y < targetN; y++) {
      for (let x = 0; x < targetN; x++) {
        const sx = Math.floor(x * S / targetN);
        const sy = Math.floor(y * S / targetN);
        const sourceIdx = (sy * S + sx) * 4;
        const targetIdx = (y * targetN + x) * 4;

        targetData[targetIdx] = sourceData.data[sourceIdx];
        targetData[targetIdx + 1] = sourceData.data[sourceIdx + 1];
        targetData[targetIdx + 2] = sourceData.data[sourceIdx + 2];
        targetData[targetIdx + 3] = sourceData.data[sourceIdx + 3];
      }
    }

    return new ImageData(targetData, targetN, targetN);
  };

  // Sample and process image: returns final N×N ImageData ready for rendering
  const sampleAndProcessImage = (
    img: HTMLImageElement,
    outputN: number,
    useSource: boolean,
    sourceS: number
  ): ImageData => {
    const crop = cropToSquare(img.width, img.height);
    
    if (useSource) {
      // Path 1: Sample to S×S, then expand to N×N
      const sourceCanvas = document.createElement('canvas');
      sourceCanvas.width = sourceS;
      sourceCanvas.height = sourceS;
      const sourceCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
      
      if (!sourceCtx) throw new Error('Could not get 2d context');

      // Clear to transparent
      sourceCtx.clearRect(0, 0, sourceS, sourceS);

      // Apply scale
      const destSize = sourceS * imageScale;
      const destX = (sourceS - destSize) / 2;
      const destY = (sourceS - destSize) / 2;

      // Draw to S×S
      sourceCtx.drawImage(
        img,
        crop.x,
        crop.y,
        crop.size,
        crop.size,
        destX,
        destY,
        destSize,
        destSize
      );

      // Get S×S pixel data
      const rawSourceData = sourceCtx.getImageData(0, 0, sourceS, sourceS);
      
      // Apply background removal on S×S
      const processedSourceData = processImageData(rawSourceData, ignoreBackground, bgTolerance);
      
      // Expand S×S to N×N
      return expandImageData(processedSourceData, outputN);
    } else {
      // Path 2: Sample directly to N×N (current behavior)
      const offscreen = document.createElement('canvas');
      offscreen.width = outputN;
      offscreen.height = outputN;
      const offscreenCtx = offscreen.getContext('2d', { willReadFrequently: true });
      
      if (!offscreenCtx) throw new Error('Could not get 2d context');

      // Clear to transparent
      offscreenCtx.clearRect(0, 0, outputN, outputN);

      // Apply scale
      const destSize = outputN * imageScale;
      const destX = (outputN - destSize) / 2;
      const destY = (outputN - destSize) / 2;

      // Draw to N×N
      offscreenCtx.drawImage(
        img,
        crop.x,
        crop.y,
        crop.size,
        crop.size,
        destX,
        destY,
        destSize,
        destSize
      );

      // Get N×N pixel data
      const rawImageData = offscreenCtx.getImageData(0, 0, outputN, outputN);
      
      // Apply background removal
      return processImageData(rawImageData, ignoreBackground, bgTolerance);
    }
  };

  // Load source image when file changes
  useEffect(() => {
    if (!imageFile) {
      setSourceImage(null);
      return;
    }

    const img = new Image();
    let blobUrl: string | null = null;
    
    img.onload = () => {
      setSourceImage(img);
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };

    blobUrl = URL.createObjectURL(imageFile);
    img.src = blobUrl;

    // Cleanup blob URL
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [imageFile]);

  // Single render pipeline: re-sample and render on any dependency change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    // Set canvas size
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;

    // Debug: log backgroundColor value
    console.log("[render] backgroundColor =", backgroundColor);

    // Get palette colors (needed for background inversion)
    const darkRgb = hexToRgb(paletteDark);
    const mid1Rgb = hexToRgb(paletteMid1);
    const mid2Rgb = hexToRgb(paletteMid2);
    const lightRgb = hexToRgb(paletteLight);
    if (!darkRgb || !mid1Rgb || !mid2Rgb || !lightRgb) return;

    // Fill background FIRST - explicit clear and fill
    // When invert is ON, use paletteLight as background; otherwise use backgroundColor
    const backgroundFillColor = invertTones ? paletteLight : backgroundColor;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    ctx.fillStyle = backgroundFillColor;
    ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    ctx.restore();

    if (!sourceImage) return;

    // Sample and process image to get final N×N ImageData
    const imageData = sampleAndProcessImage(sourceImage, gridSize, useSourceGrid, sourceGridSize);

    const cellSize = OUTPUT_SIZE / gridSize;

    // Draw mosaic cells
    for (let y = 0; y < gridSize; y++) {
      for (let x = 0; x < gridSize; x++) {
        const index = (y * gridSize + x) * 4;
        const r = imageData.data[index];
        const g = imageData.data[index + 1];
        const b = imageData.data[index + 2];
        const a = imageData.data[index + 3];

        // If pixel is transparent, skip (use background)
        if (a < 10) continue;

        // Calculate luminance
        const luminance = calculateLuminance(r, g, b);
        const normalizedLuminance = luminance / 255;

        // Apply gamma and contrast
        let adjustedLuminance = applyGammaAndContrast(
          normalizedLuminance,
          gamma,
          contrast
        );

        // Apply tone inversion if enabled
        if (invertTones) {
          adjustedLuminance = 1 - adjustedLuminance;
        }

        // Map through 4-stop palette ramp
        const color = paletteRamp(darkRgb, mid1Rgb, mid2Rgb, lightRgb, adjustedLuminance);

        // Draw cell
        ctx.fillStyle = `rgb(${color.r}, ${color.g}, ${color.b})`;
        ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
      }
    }

    // Draw grid lines
    if (gridLineWidth > 0) {
      const gridRgb = hexToRgb(gridLineColor);
      if (gridRgb) {
        ctx.strokeStyle = `rgb(${gridRgb.r}, ${gridRgb.g}, ${gridRgb.b})`;
        ctx.lineWidth = gridLineWidth;
        
        // Use half-pixel alignment for crisp lines
        ctx.translate(0.5, 0.5);

        for (let i = 0; i <= gridSize; i++) {
          const pos = i * cellSize;
          // Vertical lines
          ctx.beginPath();
          ctx.moveTo(pos, 0);
          ctx.lineTo(pos, OUTPUT_SIZE);
          ctx.stroke();

          // Horizontal lines
          ctx.beginPath();
          ctx.moveTo(0, pos);
          ctx.lineTo(OUTPUT_SIZE, pos);
          ctx.stroke();
        }

        ctx.translate(-0.5, -0.5);
      }
    }
  }, [
    sourceImage,
    gridSize,
    backgroundColor,
    paletteDark,
    paletteMid1,
    paletteMid2,
    paletteLight,
    gridLineColor,
    gridLineWidth,
    gamma,
    contrast,
    ignoreBackground,
    bgTolerance,
    imageScale,
    useSourceGrid,
    sourceGridSize,
    invertTones,
  ]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      setImageFile(file);
    }
  };

  const handleDownload = () => {
    if (!sourceImage) return;

    const darkRgb = hexToRgb(paletteDark);
    const mid1Rgb = hexToRgb(paletteMid1);
    const mid2Rgb = hexToRgb(paletteMid2);
    const lightRgb = hexToRgb(paletteLight);
    const gridRgb = hexToRgb(gridLineColor);
    
    if (!darkRgb || !mid1Rgb || !mid2Rgb || !lightRgb || !gridRgb) return;

    // Sample and process image to get final N×N ImageData (same as render pipeline)
    const imageData = sampleAndProcessImage(sourceImage, gridSize, useSourceGrid, sourceGridSize);
    const cellSize = OUTPUT_SIZE / gridSize;

    // Build SVG with grouped layers
    let svg = `<svg width="${OUTPUT_SIZE}" height="${OUTPUT_SIZE}" viewBox="0 0 ${OUTPUT_SIZE} ${OUTPUT_SIZE}" xmlns="http://www.w3.org/2000/svg">\n`;
    
    // Background group - use paletteLight when invert is ON, otherwise backgroundColor
    const svgBackgroundFill = invertTones ? paletteLight : backgroundColor;
    svg += `  <g id="Background" data-layer="Background">\n`;
    svg += `    <rect x="0" y="0" width="${OUTPUT_SIZE}" height="${OUTPUT_SIZE}" fill="${svgBackgroundFill}"/>\n`;
    svg += `  </g>\n`;
    
    // Pixels group - collect cells by shade bucket
    const pixelBuckets: { [key: string]: string[] } = {
      'Dark': [],
      'Mid1': [],
      'Mid2': [],
      'Light': []
    };

    for (let y = 0; y < gridSize; y++) {
      for (let x = 0; x < gridSize; x++) {
        const index = (y * gridSize + x) * 4;
        const r = imageData.data[index];
        const g = imageData.data[index + 1];
        const b = imageData.data[index + 2];
        const a = imageData.data[index + 3];

        if (a < 10) continue;

        const luminance = calculateLuminance(r, g, b);
        const normalizedLuminance = luminance / 255;
        let adjustedLuminance = applyGammaAndContrast(normalizedLuminance, gamma, contrast);
        
        // Apply tone inversion if enabled
        if (invertTones) {
          adjustedLuminance = 1 - adjustedLuminance;
        }
        
        const color = paletteRamp(darkRgb, mid1Rgb, mid2Rgb, lightRgb, adjustedLuminance);

        // Determine shade bucket based on adjusted luminance (after inversion)
        let bucket: string;
        if (adjustedLuminance <= 0.33) {
          bucket = 'Dark';
        } else if (adjustedLuminance <= 0.66) {
          bucket = 'Mid1';
        } else if (adjustedLuminance <= 0.83) {
          bucket = 'Mid2';
        } else {
          bucket = 'Light';
        }

        const xPos = x * cellSize;
        const yPos = y * cellSize;
        const rect = `    <rect x="${xPos}" y="${yPos}" width="${cellSize}" height="${cellSize}" fill="rgb(${color.r},${color.g},${color.b})"/>\n`;
        pixelBuckets[bucket].push(rect);
      }
    }

    svg += `  <g id="Pixels" data-layer="Pixels">\n`;
    svg += `    <g id="Pixels—Dark" data-shade="Palette Dark">\n`;
    svg += pixelBuckets['Dark'].join('');
    svg += `    </g>\n`;
    svg += `    <g id="Pixels—Mid1" data-shade="Palette Mid 1">\n`;
    svg += pixelBuckets['Mid1'].join('');
    svg += `    </g>\n`;
    svg += `    <g id="Pixels—Mid2" data-shade="Palette Mid 2">\n`;
    svg += pixelBuckets['Mid2'].join('');
    svg += `    </g>\n`;
    svg += `    <g id="Pixels—Light" data-shade="Palette Light">\n`;
    svg += pixelBuckets['Light'].join('');
    svg += `    </g>\n`;
    svg += `  </g>\n`;
    
    // Grid lines group
    if (gridLineWidth > 0) {
      const strokeWidth = gridLineWidth;
      const strokeColor = `rgb(${gridRgb.r},${gridRgb.g},${gridRgb.b})`;
      
      svg += `  <g id="Grid" data-layer="Grid">\n`;
      
      // Vertical lines
      for (let i = 0; i <= gridSize; i++) {
        const pos = i * cellSize;
        svg += `    <line x1="${pos}" y1="0" x2="${pos}" y2="${OUTPUT_SIZE}" stroke="${strokeColor}" stroke-width="${strokeWidth}" shape-rendering="crispEdges"/>\n`;
      }
      
      // Horizontal lines
      for (let i = 0; i <= gridSize; i++) {
        const pos = i * cellSize;
        svg += `    <line x1="0" y1="${pos}" x2="${OUTPUT_SIZE}" y2="${pos}" stroke="${strokeColor}" stroke-width="${strokeWidth}" shape-rendering="crispEdges"/>\n`;
      }
      
      svg += `  </g>\n`;
    }
    
    svg += `</svg>`;

    // Create blob and download
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pixel-grid.svg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="app">
      <div className="controls">
        <div className="control-group">
          <label htmlFor="image-upload">Image Upload</label>
          <input
            id="image-upload"
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
          />
        </div>

        <div className="control-group">
          <label htmlFor="grid-size">Grid Size (N)</label>
          <div className="slider-container">
            <input
              id="grid-size"
              type="range"
              min="10"
              max="200"
              value={gridSize}
              onChange={(e) => setGridSize(Number(e.target.value))}
            />
            <span className="slider-value">{gridSize}</span>
          </div>
        </div>

        <div className="control-group">
          <label htmlFor="use-source-grid">
            <input
              id="use-source-grid"
              type="checkbox"
              checked={useSourceGrid}
              onChange={(e) => setUseSourceGrid(e.target.checked)}
              style={{ marginRight: '8px' }}
            />
            Use source grid
          </label>
        </div>

        {useSourceGrid && (
          <div className="control-group" style={{ marginLeft: '20px' }}>
            <label htmlFor="source-grid-size">Source grid (S)</label>
            <div className="slider-container">
              <input
                id="source-grid-size"
                type="range"
                min="2"
                max="100"
                value={sourceGridSize}
                onChange={(e) => setSourceGridSize(Number(e.target.value))}
              />
              <span className="slider-value">{sourceGridSize}</span>
            </div>
            <div style={{ fontSize: '12px', color: '#888', marginTop: '4px' }}>
              For clean blocks, set N to a multiple of S.
            </div>
            {gridSize % sourceGridSize !== 0 && (
              <div style={{ fontSize: '12px', color: '#ff6b6b', marginTop: '4px' }}>
                N is not divisible by S; blocks may be uneven.
              </div>
            )}
          </div>
        )}

        <div className="control-group">
          <label htmlFor="background-color">Background Color</label>
          <div className="color-picker-container">
            <input
              id="background-color"
              type="color"
              value={backgroundColor}
              onChange={(e) => setBackgroundColor(e.target.value)}
            />
            <span className="color-hex-value">{backgroundColor}</span>
          </div>
          <div style={{ fontSize: '12px', color: '#888', marginTop: '4px' }}>
            BG used in render: {backgroundColor}
          </div>
        </div>

        <div className="control-group">
          <label htmlFor="palette-dark">Palette Dark</label>
          <div className="color-picker-container">
            <input
              id="palette-dark"
              type="color"
              value={paletteDark}
              onChange={(e) => setPaletteDark(e.target.value)}
            />
            <span className="color-hex-value">{paletteDark}</span>
          </div>
        </div>

        <div className="control-group">
          <label htmlFor="palette-mid1">Palette Mid 1</label>
          <div className="color-picker-container">
            <input
              id="palette-mid1"
              type="color"
              value={paletteMid1}
              onChange={(e) => setPaletteMid1(e.target.value)}
            />
            <span className="color-hex-value">{paletteMid1}</span>
          </div>
        </div>

        <div className="control-group">
          <label htmlFor="palette-mid2">Palette Mid 2</label>
          <div className="color-picker-container">
            <input
              id="palette-mid2"
              type="color"
              value={paletteMid2}
              onChange={(e) => setPaletteMid2(e.target.value)}
            />
            <span className="color-hex-value">{paletteMid2}</span>
          </div>
        </div>

        <div className="control-group">
          <label htmlFor="palette-light">Palette Light</label>
          <div className="color-picker-container">
            <input
              id="palette-light"
              type="color"
              value={paletteLight}
              onChange={(e) => setPaletteLight(e.target.value)}
            />
            <span className="color-hex-value">{paletteLight}</span>
          </div>
        </div>

        <div className="control-group">
          <label htmlFor="grid-line-color">Grid Line Color</label>
          <div className="color-picker-container">
            <input
              id="grid-line-color"
              type="color"
              value={gridLineColor}
              onChange={(e) => setGridLineColor(e.target.value)}
            />
            <span className="color-hex-value">{gridLineColor}</span>
          </div>
        </div>

        <div className="control-group">
          <label htmlFor="grid-line-width">Grid Line Width</label>
          <div className="slider-container">
            <input
              id="grid-line-width"
              type="range"
              min="0"
              max="8"
              step="0.5"
              value={gridLineWidth}
              onChange={(e) => setGridLineWidth(Number(e.target.value))}
            />
            <span className="slider-value">{gridLineWidth.toFixed(1)}px</span>
          </div>
        </div>

        <div className="control-group">
          <label htmlFor="gamma">Gamma</label>
          <div className="slider-container">
            <input
              id="gamma"
              type="range"
              min="0.3"
              max="3.0"
              step="0.1"
              value={gamma}
              onChange={(e) => setGamma(Number(e.target.value))}
            />
            <span className="slider-value">{gamma.toFixed(1)}</span>
          </div>
        </div>

        <div className="control-group">
          <label htmlFor="contrast">Contrast</label>
          <div className="slider-container">
            <input
              id="contrast"
              type="range"
              min="-1.0"
              max="1.0"
              step="0.05"
              value={contrast}
              onChange={(e) => setContrast(Number(e.target.value))}
            />
            <span className="slider-value">{contrast.toFixed(2)}</span>
          </div>
        </div>

        <div className="control-group">
          <label htmlFor="invert-tones">
            <input
              id="invert-tones"
              type="checkbox"
              checked={invertTones}
              onChange={(e) => setInvertTones(e.target.checked)}
              style={{ marginRight: '8px' }}
            />
            Invert tones
          </label>
        </div>

        <div className="control-group">
          <label htmlFor="ignore-background">
            <input
              id="ignore-background"
              type="checkbox"
              checked={ignoreBackground}
              onChange={(e) => setIgnoreBackground(e.target.checked)}
              style={{ marginRight: '8px' }}
            />
            Ignore image background
          </label>
        </div>

        {ignoreBackground && (
          <div className="control-group">
            <label htmlFor="bg-tolerance">BG tolerance</label>
            <div className="slider-container">
              <input
                id="bg-tolerance"
                type="range"
                min="0"
                max="100"
                value={bgTolerance}
                onChange={(e) => setBgTolerance(Number(e.target.value))}
              />
              <span className="slider-value">{bgTolerance}</span>
            </div>
          </div>
        )}

        <div className="control-group">
          <label htmlFor="image-scale">Image scale</label>
          <div className="slider-container">
            <input
              id="image-scale"
              type="range"
              min="0.2"
              max="1.0"
              step="0.01"
              value={imageScale}
              onChange={(e) => setImageScale(Number(e.target.value))}
            />
            <span className="slider-value">{imageScale.toFixed(2)}</span>
          </div>
        </div>

        <button className="button" onClick={handleDownload}>
          Download SVG (1080×1080)
        </button>
      </div>

      <div className="canvas-container">
        {sourceImage ? (
          <div className="canvas-wrapper">
            <canvas ref={canvasRef} />
          </div>
        ) : (
          <div className="placeholder">
            Upload an image to generate a pixel grid mosaic
          </div>
        )}
      </div>
    </div>
  );
}

export default App;

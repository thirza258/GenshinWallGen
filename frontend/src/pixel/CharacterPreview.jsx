import { useEffect, useRef } from "react";

const SILHOUETTE = "#314c36";
const ADDED = "#c96f4a";
const REMOVED = "#cfd8c4";

function grey(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const value = Math.round(r * 0.2126 + g * 0.7152 + b * 0.0722);
  return `rgb(${value},${value},${value})`;
}

// One finished frame, always enlarged by whole pixels when a scale is given.
// mode: "color", "values" (greyscale) or "silhouette". `against` marks what a
// second silhouette adds and removes. `crop` shows a part of the frame.
export default function CharacterPreview({ image, mode = "color", against = null, crop = null, scale = null, label }) {
  const ref = useRef(null);
  const area = crop || { x: 0, y: 0, width: image?.width || 1, height: image?.height || 1 };
  const { x: left, y: top, width, height } = area;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !image) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, width, height);
    const colors = mode === "values" ? image.palette.map(grey) : image.palette;
    image.pixels.forEach((value, index) => {
      const x = (index % image.width) - left;
      const y = Math.floor(index / image.width) - top;
      const missing = against && against.pixels[index] < 0;
      if (value >= 0) ctx.fillStyle = mode === "silhouette" ? (missing ? ADDED : SILHOUETTE) : colors[value];
      else if (mode === "silhouette" && against && !missing) ctx.fillStyle = REMOVED;
      else return;
      ctx.fillRect(x, y, 1, 1);
    });
  }, [image, mode, against, left, top, width, height]);
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      role="img"
      aria-label={label}
      style={scale ? { width: width * scale, height: height * scale } : undefined}
    />
  );
}

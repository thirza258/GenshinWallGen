import type { Layer, WallpaperProject } from "@gwg/core";
import {
  EyeOff,
  Focus,
  Loader2,
  Lock,
  Minus,
  Monitor,
  Plus,
  Sparkles,
  Type,
  Wand2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { renderProjectToCanvas } from "@gwg/core";
import { createCanvas, loadAssetImage } from "../lib/render";
import { studio, useStudio } from "../lib/store";
import { IconButton } from "./ui";

type DragMode = "move" | "resize" | "rotate";

interface DragState {
  mode: DragMode;
  handle?: string;
  layerId: string;
  startX: number;
  startY: number;
  startLayer: Layer;
  centerX: number;
  centerY: number;
}

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;

interface SnapGuides {
  vertical: number | null;
  horizontal: number | null;
}

function isEditableTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  return Boolean(element?.closest("input, textarea, select, [contenteditable='true']"));
}

/**
 * Snap a moving layer to canvas and sibling-layer edges/centers.
 * Returns the adjusted position plus the guide coordinates to draw.
 */
function snapLayerPosition(
  project: WallpaperProject,
  layer: Layer,
  x: number,
  y: number,
  threshold: number,
): { x: number; y: number; guides: SnapGuides } {
  const movingX = [x, x + layer.width / 2, x + layer.width];
  const movingY = [y, y + layer.height / 2, y + layer.height];
  const xTargets = [0, project.canvas.width / 2, project.canvas.width];
  const yTargets = [0, project.canvas.height / 2, project.canvas.height];
  for (const other of project.layers) {
    if (other.id === layer.id || other.type === "effect" || !other.visible) continue;
    xTargets.push(other.x, other.x + other.width / 2, other.x + other.width);
    yTargets.push(other.y, other.y + other.height / 2, other.y + other.height);
  }
  let bestX: { delta: number; target: number } | null = null;
  let bestY: { delta: number; target: number } | null = null;
  for (const target of xTargets) {
    for (const edge of movingX) {
      const delta = target - edge;
      if (Math.abs(delta) <= threshold && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) {
        bestX = { delta, target };
      }
    }
  }
  for (const target of yTargets) {
    for (const edge of movingY) {
      const delta = target - edge;
      if (Math.abs(delta) <= threshold && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) {
        bestY = { delta, target };
      }
    }
  }
  return {
    x: Math.round(x + (bestX?.delta ?? 0)),
    y: Math.round(y + (bestY?.delta ?? 0)),
    guides: {
      vertical: bestX ? bestX.target : null,
      horizontal: bestY ? bestY.target : null,
    },
  };
}

export function CanvasStage() {
  const state = useStudio();
  const project = state.project;
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 900, height: 600 });
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [fontEpoch, setFontEpoch] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const [guides, setGuides] = useState<SnapGuides>({ vertical: null, horizontal: null });
  const dragRef = useRef<DragState | null>(null);
  const panRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const spaceRef = useRef(false);
  const displayScaleRef = useRef(1);
  const canvasRef = useRef<HTMLDivElement>(null);

  const canvasWidth = project?.canvas.width ?? 1920;
  const canvasHeight = project?.canvas.height ?? 1080;
  const fitScale = Math.max(0.02, Math.min((viewport.width - 112) / canvasWidth, (viewport.height - 112) / canvasHeight, 1.5));
  const displayScale = fitScale * state.zoom;
  displayScaleRef.current = displayScale;
  const displayWidth = Math.round(canvasWidth * displayScale);
  const displayHeight = Math.round(canvasHeight * displayScale);

  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setViewport({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(node);
    setViewport({ width: node.clientWidth, height: node.clientHeight });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (!cancelled) setFontEpoch((value) => value + 1);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setGuides({ vertical: null, horizontal: null });
    setPanning(false);
    panRef.current = null;
    spaceRef.current = false;
  }, [project?.id]);

  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const factor = Math.exp(-event.deltaY * 0.0015);
        studio.setZoom(studio.getSnapshot().zoom * factor);
        return;
      }
      event.preventDefault();
      if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        const delta = event.deltaX || event.deltaY;
        setPan((current) => ({ ...current, x: current.x - delta }));
      } else {
        setPan((current) => ({ ...current, y: current.y - event.deltaY }));
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space" && !isEditableTarget(event.target)) spaceRef.current = true;
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") spaceRef.current = false;
    };
    const onBlur = () => {
      spaceRef.current = false;
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      node.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setRendering(true);
      setRenderError(null);
      const dpr = window.devicePixelRatio || 1;
      const pixelBudget = Math.sqrt(12_000_000 / Math.max(1, canvasWidth * canvasHeight));
      const scale = Math.max(0.12, Math.min(1.5, displayScale * dpr, pixelBudget));
      renderProjectToCanvas(project, {
        createCanvas,
        loadImage: (assetId) => loadAssetImage(assetId),
        scale,
        signal: controller.signal,
      })
        .then((canvas) => {
          if (cancelled || !canvasHostRef.current) return;
          canvasHostRef.current.replaceChildren(canvas as unknown as HTMLCanvasElement);
        })
        .catch((error) => {
          if (cancelled) return;
          if ((error as Error).name !== "AbortError") {
            console.warn("Preview render failed", error);
            setRenderError(error instanceof Error ? error.message : "Preview render failed");
          }
        })
        .finally(() => {
          if (!cancelled) setRendering(false);
        });
    }, 140);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [project, displayScale, canvasWidth, canvasHeight, fontEpoch]);

  const updateDrag = useCallback((event: PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const scale = displayScaleRef.current;
    const dx = (event.clientX - drag.startX) / scale;
    const dy = (event.clientY - drag.startY) / scale;
    const start = drag.startLayer;
    if (drag.mode === "move") {
      let x = start.x + dx;
      let y = start.y + dy;
      const snapProject = studio.getSnapshot().project;
      if (!event.altKey && snapProject) {
        const snapped = snapLayerPosition(snapProject, start, x, y, 8 / scale);
        x = snapped.x;
        y = snapped.y;
        setGuides(snapped.guides);
      } else {
        setGuides({ vertical: null, horizontal: null });
      }
      studio.updateLayer(drag.layerId, {
        x: Math.round(x),
        y: Math.round(y),
      }, { history: false });
      return;
    }
    setGuides({ vertical: null, horizontal: null });
    if (drag.mode === "resize") {
      let x = start.x;
      let y = start.y;
      let width = start.width;
      let height = start.height;
      const handle = drag.handle ?? "se";
      if (handle.includes("e")) width = Math.max(8, start.width + dx);
      if (handle.includes("s")) height = Math.max(8, start.height + dy);
      if (handle.includes("w")) {
        width = Math.max(8, start.width - dx);
        x = start.x + (start.width - width);
      }
      if (handle.includes("n")) {
        height = Math.max(8, start.height - dy);
        y = start.y + (start.height - height);
      }
      if (event.shiftKey && handle.length === 2) {
        const ratio = start.width / Math.max(1, start.height);
        if (Math.abs(dx) > Math.abs(dy)) height = width / ratio;
        else width = height * ratio;
        if (handle.includes("w")) x = start.x + (start.width - width);
        if (handle.includes("n")) y = start.y + (start.height - height);
      }
      studio.updateLayer(drag.layerId, {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
      }, { history: false });
      return;
    }
    if (drag.mode === "rotate") {
      const angle = (Math.atan2(event.clientY - drag.centerY, event.clientX - drag.centerX) * 180) / Math.PI + 90;
      const snapped = event.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle);
      studio.updateLayer(drag.layerId, { rotation: snapped }, { history: false });
    }
  }, []);

  useEffect(() => {
    const onMove = (event: PointerEvent) => updateDrag(event);
    const onUp = () => {
      if (panRef.current) {
        panRef.current = null;
        setPanning(false);
      }
      if (!dragRef.current) return;
      dragRef.current = null;
      setGuides({ vertical: null, horizontal: null });
      studio.endTransform();
      document.body.classList.remove("is-dragging");
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [updateDrag]);

  if (!project) return null;

  const beginDrag = (event: ReactPointerEvent, layer: Layer, mode: DragMode, handle?: string) => {
    if (spaceRef.current) return;
    if (layer.locked || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    studio.selectLayer(layer.id, event.shiftKey);
    studio.beginTransform();
    const centerX = canvasRef.current
      ? canvasRef.current.getBoundingClientRect().left + (layer.x + layer.width / 2) * displayScale
      : event.clientX;
    const centerY = canvasRef.current
      ? canvasRef.current.getBoundingClientRect().top + (layer.y + layer.height / 2) * displayScale
      : event.clientY;
    dragRef.current = {
      mode,
      handle,
      layerId: layer.id,
      startX: event.clientX,
      startY: event.clientY,
      startLayer: { ...layer, effects: JSON.parse(JSON.stringify(layer.effects)) } as Layer,
      centerX,
      centerY,
    };
    document.body.classList.add("is-dragging");
  };

  const selected = new Set(state.selection);
  const missing = new Set<string>();
  for (const layer of project.layers) {
    if (layer.type === "image" && !state.library?.assets.some((asset) => asset.id === layer.assetId)) missing.add(layer.assetId);
  }
  const fitView = () => {
    setPan({ x: 0, y: 0 });
    studio.setZoom(1, true);
  };

  return (
    <div className="stage-column">
      <div className="stage-toolbar">
        <div className="stage-tools">
          <button type="button" className="tool-chip" onClick={() => studio.addTextLayer()}>
            <Type size={14} /> Text
          </button>
          <button type="button" className="tool-chip" onClick={() => studio.addShapeLayer("rect")}>
            <Plus size={14} /> Shape
          </button>
          <button type="button" className="tool-chip" onClick={() => studio.addWidgetLayer("clock")}>
            <Monitor size={14} /> Widget
          </button>
          <button type="button" className="tool-chip" onClick={() => studio.addEffectLayer("vignette")}>
            <Sparkles size={14} /> Effect
          </button>
          <button
            type="button"
            className="tool-chip"
            onClick={() => {
              studio.setLeftTab("assets");
              studio.setAssetTab("characters");
            }}
          >
            <Wand2 size={14} /> Assets
          </button>
        </div>
        <div className="stage-zoom">
          <IconButton label="Zoom out" onClick={() => studio.setZoom(state.zoom / 1.2)}>
            <Minus size={15} />
          </IconButton>
          <button type="button" className="zoom-value" onClick={fitView} title="Fit to window">
            {Math.round(displayScale * 100)}%
          </button>
          <IconButton label="Zoom in" onClick={() => studio.setZoom(state.zoom * 1.2)}>
            <Plus size={15} />
          </IconButton>
          <IconButton label="Fit to window" onClick={fitView} active={state.zoom === 1 && pan.x === 0 && pan.y === 0}>
            <Focus size={15} />
          </IconButton>
        </div>
      </div>

      {missing.size > 0 ? (
        <div className="stage-warning">
          <EyeOff size={15} />
          <span>{missing.size} missing asset{missing.size === 1 ? "" : "s"} will render as empty placeholders. Locate them in Library → Assets.</span>
          <button type="button" className="text-action" onClick={() => studio.setPage("library")}>
            Open library
          </button>
        </div>
      ) : null}

      <div
        className={`stage-viewport ${panning ? "is-panning" : ""}`}
        ref={viewportRef}
        onPointerDown={(event) => {
          if (event.button === 1 || (event.button === 0 && spaceRef.current)) {
            event.preventDefault();
            panRef.current = { startX: event.clientX, startY: event.clientY, originX: pan.x, originY: pan.y };
            setPanning(true);
            event.currentTarget.setPointerCapture(event.pointerId);
            return;
          }
          if (!(event.target as HTMLElement).closest(".stage-layer")) studio.select([]);
        }}
        onPointerMove={(event) => {
          const drag = panRef.current;
          if (!drag) return;
          setPan({
            x: drag.originX + event.clientX - drag.startX,
            y: drag.originY + event.clientY - drag.startY,
          });
        }}
        onPointerUp={(event) => {
          if (!panRef.current) return;
          panRef.current = null;
          setPanning(false);
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
        onPointerCancel={() => {
          panRef.current = null;
          setPanning(false);
        }}
      >
        <div
          className="stage-canvas"
          style={{ width: displayWidth, height: displayHeight, transform: `translate3d(${pan.x}px, ${pan.y}px, 0)` }}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) studio.select([]);
          }}
        >
          <div className="stage-canvas-host" ref={canvasHostRef} style={{ width: displayWidth, height: displayHeight }} />
          {guides.vertical !== null ? (
            <span className="stage-guide is-vertical" style={{ left: `${(guides.vertical / canvasWidth) * 100}%` }} />
          ) : null}
          {guides.horizontal !== null ? (
            <span className="stage-guide is-horizontal" style={{ top: `${(guides.horizontal / canvasHeight) * 100}%` }} />
          ) : null}
          <div className="stage-overlay" ref={canvasRef}>
            {project.layers.map((layer) => {
              if (!layer.visible) return null;
              const isSelected = selected.has(layer.id);
              const isEffect = layer.type === "effect";
              return (
                <div
                  key={layer.id}
                  className={`stage-layer ${isSelected ? "is-selected" : ""} ${layer.locked ? "is-locked" : ""} ${isEffect ? "is-effect" : ""}`}
                  style={{
                    left: `${(layer.x / canvasWidth) * 100}%`,
                    top: `${(layer.y / canvasHeight) * 100}%`,
                    width: `${(layer.width / canvasWidth) * 100}%`,
                    height: `${(layer.height / canvasHeight) * 100}%`,
                    transform: `rotate(${layer.rotation}deg)`,
                    opacity: isEffect ? 1 : undefined,
                  }}
                  onPointerDown={(event) => {
                    if (isEffect) {
                      studio.selectLayer(layer.id, event.shiftKey);
                      return;
                    }
                    beginDrag(event, layer, "move");
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (isEffect) studio.selectLayer(layer.id, event.shiftKey);
                  }}
                >
                  {isSelected && !layer.locked && !isEffect ? (
                    <>
                      {HANDLES.map((handle) => (
                        <span
                          key={handle}
                          className={`resize-handle handle-${handle}`}
                          onPointerDown={(event) => beginDrag(event, layer, "resize", handle)}
                        />
                      ))}
                      <span className="rotate-stem" />
                      <span className="rotate-handle" onPointerDown={(event) => beginDrag(event, layer, "rotate")} />
                    </>
                  ) : null}
                  {isSelected && !isEffect ? (
                    <span className="layer-tag">
                      {layer.name}
                      {layer.locked ? <Lock size={10} /> : null}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
          {rendering ? (
            <div className="stage-rendering">
              <Loader2 size={18} className="spin" />
              Rendering preview
            </div>
          ) : null}
          {renderError ? <div className="stage-render-error">{renderError}</div> : null}
        </div>
      </div>
      <div className="stage-footer">
        <span>{project.canvas.width} × {project.canvas.height} px</span>
        <span>{project.layers.length} layers</span>
        <span className="stage-footer-hint">Drag to move · handles to resize · wheel or Space/Middle-drag to pan · Ctrl+wheel to zoom · Alt disables snapping</span>
      </div>
    </div>
  );
}

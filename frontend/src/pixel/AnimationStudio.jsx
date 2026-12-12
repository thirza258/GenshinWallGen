import { useEffect, useMemo, useState } from "react";
import {
  MAX_PIXELS,
  clone,
  frameAt,
  uid,
} from "./model.js";
import { Thumbnail } from "./PixelCanvas";
import {
  ANIMATIONS,
  POSE_PRESETS,
} from "./generators/animation/poses.js";
import {
  buildCharacterFrames,
  validateAnimation,
} from "./generators/animation/keyframes.js";
import { bakePuppetToSprite } from "./generators/apply.js";
import { ikChains, solveTwoBoneIK, tipPosition } from "./generators/animation/ik.js";

const ANIMATION_LABELS = {
  none: "Still pose",
  idle: "Idle",
  walk: "Walk",
  run: "Run",
  jump: "Jump",
  fall: "Fall",
  land: "Land",
  attack: "Attack",
  dodge: "Dodge",
  cast: "Cast spell",
  block: "Block",
  damage: "Take damage",
  victory: "Victory",
  defeat: "Defeat",
  wave: "Wave",
};

export default function AnimationStudio({
  project,
  frame,
  setFrameIndex,
  update,
  notify,
  onOpenProject,
  onExport,
  onCreateCharacter,
}) {
  const [animation, setAnimation] = useState("idle");
  const [fps, setFps] = useState(project.fps || 8);
  const [interpolation, setInterpolation] = useState(project.interpolation || "stepped");
  const [frameCount, setFrameCount] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [selectedPart, setSelectedPart] = useState(project.rig[0]?.id || "");
  const [chainId, setChainId] = useState("");
  const [targetX, setTargetX] = useState(0);
  const [targetY, setTargetY] = useState(0);

  useEffect(() => {
    if (!playing) return;
    let request;
    const started = performance.now();
    const tick = (now) => {
      setElapsed(now - started);
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [playing]);

  const chains = useMemo(() => ikChains(project.rig), [project.rig]);
  const animationFrame = playing ? frameAt(project, elapsed) : { index: frame, progress: 0 };
  const activeFrame = project.frames[Math.min(animationFrame.index, project.frames.length - 1)];
  const activePose = activeFrame?.pose || {};
  const selected = project.rig.find((part) => part.id === selectedPart) || project.rig[0];
  const issues = useMemo(
    () => validateAnimation(project.frames, project.rig),
    [project.frames, project.rig],
  );

  if (project.mode !== "puppet")
    return (
      <div className="pg-studio pg-animation-studio">
        <div className="pg-animation-empty">
          <span className="pg-eyebrow">ANIMATION STUDIO</span>
          <h2>Bring an articulated character to life</h2>
          <p>
            Animation Studio works with Pixel Studio character rigs. Generate a
            modular character first, then return here for poses, keyframes,
            secondary motion, IK and sprite baking.
          </p>
          <button type="button" className="pg-primary" onClick={onCreateCharacter}>
            Create a character →
          </button>
        </div>
      </div>
    );

  function applyPose(name) {
    const preset = POSE_PRESETS[name] || {};
    const ids = new Set(project.rig.map((part) => part.id));
    update((draft) => {
      draft.frames[frame].pose = Object.fromEntries(
        Object.entries(preset).filter(([id]) => ids.has(id)),
      );
    });
    setPlaying(false);
    notify(`${name[0].toUpperCase() + name.slice(1)} pose applied to frame ${frame + 1}.`);
  }

  function applyAnimation() {
    try {
      const generated = buildCharacterFrames(project.rig, {
        animation,
        fps,
        interpolation,
        frameCount,
        loop: true,
        seed: project.generator?.seed || 1,
        pose: "standing",
      });
      const needed =
        project.width * project.height * project.layers.length * generated.length;
      if (generated.length > 64 || needed > MAX_PIXELS) {
        notify("The animation needs too many frames for this project size.", true);
        return;
      }
      update((draft) => {
        const cels = clone(draft.frames[frame]?.cels || draft.frames[0].cels);
        draft.frames = generated.map((entry) => ({
          id: uid(),
          duration: entry.duration,
          tag: entry.tag,
          pose: entry.pose,
          events: entry.events,
          cels: clone(cels),
        }));
        draft.fps = fps;
        draft.interpolation = interpolation;
      });
      setFrameIndex(0);
      setPlaying(false);
      notify(`${ANIMATION_LABELS[animation]} applied as ${generated.length} keyframes.`);
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function setRotation(value) {
    if (!selected) return;
    update((draft) => {
      draft.frames[frame].pose[selected.id] = Number(value);
    });
  }

  function solveIK() {
    if (!chainId) return;
    const chain = chains.find((entry) => entry.id === chainId);
    if (!chain) return;
    try {
      const nextPose = solveTwoBoneIK(
        project.rig,
        project.frames[frame].pose,
        chain.upper,
        chain.lower,
        { x: Number(targetX), y: Number(targetY) },
      );
      update((draft) => {
        draft.frames[frame].pose = nextPose;
      });
      notify("IK solution applied to the current keyframe.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function useCurrentTip() {
    const chain = chains.find((entry) => entry.id === chainId);
    if (!chain) return;
    const position = tipPosition(project.rig, project.frames[frame].pose, chain.tip);
    if (position) {
      setTargetX(Math.round(position.x));
      setTargetY(Math.round(position.y));
    }
  }

  function bake() {
    try {
      const next = bakePuppetToSprite(project);
      onOpenProject(next, "Poses baked into sprite frames. The original rig stays in the project.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  return (
    <div className="pg-studio pg-animation-studio">
      <aside className="pg-left">
        <div className="pg-panel-heading">
          <div>
            <span className="pg-eyebrow">ANIMATION / LIBRARY</span>
            <h2>Pose & motion presets</h2>
          </div>
        </div>
        <section className="pg-panel">
          <h3>Static poses</h3>
          <div className="pg-pose-grid">
            {Object.keys(POSE_PRESETS).map((name) => (
              <button type="button" key={name} onClick={() => applyPose(name)}>
                {name[0].toUpperCase() + name.slice(1)}
              </button>
            ))}
          </div>
        </section>
        <section className="pg-panel">
          <h3>Animation library</h3>
          <div className="pg-animation-list">
            {ANIMATIONS.filter((name) => name !== "none").map((name) => (
              <button
                type="button"
                key={name}
                className={animation === name ? "active" : ""}
                onClick={() => setAnimation(name)}
              >
                <span>{ANIMATION_LABELS[name]}</span>
                <small>
                  {
                    {
                      idle: "6f loop",
                      walk: "6f loop",
                      run: "8f loop",
                      jump: "5f",
                      fall: "4f",
                      land: "4f",
                      attack: "6f",
                      dodge: "5f",
                      cast: "8f",
                      block: "4f",
                      damage: "3f",
                      victory: "7f",
                      defeat: "5f",
                      wave: "5f",
                    }[name]
                  }
                </small>
              </button>
            ))}
          </div>
          <div className="pg-form-row">
            <label>
              FPS
              <select value={fps} onChange={(e) => setFps(Number(e.target.value))}>
                {[8, 12, 24].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Interpolation
              <select
                value={interpolation}
                onChange={(e) => setInterpolation(e.target.value)}
              >
                <option value="stepped">Stepped</option>
                <option value="smooth">Smooth · 24 FPS</option>
              </select>
            </label>
          </div>
          <label>
            Frame count override (0 = preset)
            <input
              type="number"
              min={0}
              max={12}
              value={frameCount}
              onChange={(e) => setFrameCount(Number(e.target.value))}
            />
          </label>
          <button type="button" className="pg-primary pg-wide" onClick={applyAnimation}>
            ▶ Generate “{ANIMATION_LABELS[animation]}” keyframes
          </button>
          <p className="pg-small">
            Applying a preset replaces the timeline with keyframes. Layer artwork
            is copied into each frame, and undo is available.
          </p>
        </section>
        <section className="pg-panel">
          <h3>Two-bone IK</h3>
          <p className="pg-small">
            Solve an arm or leg toward a target. The result is written to the
            current keyframe as ordinary FK rotations.
          </p>
          <label>
            Chain
            <select value={chainId} onChange={(e) => setChainId(e.target.value)}>
              <option value="">Choose a chain…</option>
              {chains.map((chain) => (
                <option key={chain.id} value={chain.id}>
                  {chain.label}
                </option>
              ))}
            </select>
          </label>
          <div className="pg-form-row">
            <label>
              Target X
              <input
                type="number"
                value={targetX}
                onChange={(e) => setTargetX(Number(e.target.value))}
              />
            </label>
            <label>
              Target Y
              <input
                type="number"
                value={targetY}
                onChange={(e) => setTargetY(Number(e.target.value))}
              />
            </label>
          </div>
          <div className="pg-inline-actions">
            <button type="button" onClick={useCurrentTip}>
              Use current tip
            </button>
            <button type="button" onClick={solveIK} disabled={!chainId}>
              Solve IK
            </button>
          </div>
        </section>
      </aside>

      <section className="pg-center">
        <div className="pg-toolbar">
          <div className="pg-toolbar-status">
            <span className={`pg-status-dot ${playing ? "busy" : "ready"}`} />
            {playing ? "Previewing animation" : `Frame ${frame + 1} of ${project.frames.length}`}
          </div>
          <div className="pg-toolbar-actions">
            <button type="button" onClick={() => setPlaying(!playing)}>
              {playing ? "Ⅱ Pause" : "▶ Play"}
            </button>
            <button type="button" onClick={bake}>
              Bake poses to sprite
            </button>
            <button type="button" className="pg-primary" onClick={onExport}>
              ↓ Sprite sheet export
            </button>
          </div>
        </div>
        <div className="pg-animation-stage">
          <Thumbnail
            project={project}
            frame={animationFrame.index}
            progress={animationFrame.progress}
            scale={4}
          />
        </div>
        <div className="pg-animation-timeline">
          {project.frames.map((entry, index) => (
            <button
              type="button"
              key={entry.id}
              className={`pg-animation-frame ${index === frame ? "active" : ""}`}
              onClick={() => {
                setFrameIndex(index);
                setPlaying(false);
              }}
            >
              <span>{String(index + 1).padStart(2, "0")}</span>
              <Thumbnail project={project} frame={index} />
              <small>
                {entry.tag} · {entry.duration} ms
              </small>
            </button>
          ))}
        </div>
        <section className="pg-panel">
          <div className="pg-section-heading">
            <h3>Animation validation</h3>
            <button type="button" onClick={() => onOpenProject(project, "Opened in Draw Studio for detailed editing.")}>
              Open Draw Studio →
            </button>
          </div>
          {issues.length ? (
            <ul className="pg-issues">
              {issues.map((issue, index) => (
                <li key={`${issue.message}-${index}`} className={issue.level}>
                  {issue.message}
                </li>
              ))}
            </ul>
          ) : (
            <p className="pg-ok">No broken bones, pivots or frame references detected.</p>
          )}
          <div className="pg-animation-events">
            {project.frames.map((entry, index) =>
              (entry.events || []).map((event) => (
                <span key={`${index}-${event.event}`} className="pg-event-chip">
                  f{index + 1} · {event.event}
                </span>
              )),
            )}
            {!project.frames.some((entry) => entry.events?.length) && (
              <span className="pg-small">No animation events on this timeline.</span>
            )}
          </div>
        </section>
      </section>

      <aside className="pg-right">
        <section className="pg-panel">
          <div className="pg-panel-heading">
            <div>
              <span className="pg-eyebrow">RIG</span>
              <h3>Bone controls</h3>
            </div>
            <span className="pg-badge">{project.rig.length}/32</span>
          </div>
          <div className="pg-bone-select-list">
            {project.rig.map((part) => (
              <button
                type="button"
                key={part.id}
                className={part.id === selected?.id ? "active" : ""}
                onClick={() => setSelectedPart(part.id)}
              >
                <span>{part.name}</span>
                <small>{part.id}</small>
              </button>
            ))}
          </div>
          {selected && (
            <>
              <label className="pg-range-label">
                Rotation <span>{Math.round(activePose[selected.id] || 0)}°</span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={activePose[selected.id] || 0}
                  onChange={(e) => setRotation(e.target.value)}
                />
              </label>
              <p className="pg-small">
                Parent: {selected.parent || "canvas root"} · Pivot{" "}
                {Math.round(selected.pivotX)}, {Math.round(selected.pivotY)} ·{" "}
                {selected.width}×{selected.height}
              </p>
            </>
          )}
        </section>
        <section className="pg-panel">
          <h3>Frame</h3>
          <label>
            Duration (ms)
            <input
              type="number"
              min={20}
              max={10000}
              value={project.frames[frame].duration}
              onChange={(e) =>
                update((draft) => {
                  draft.frames[frame].duration = Math.max(20, Number(e.target.value) || 20);
                })
              }
            />
          </label>
          <label>
            Tag
            <input
              type="text"
              maxLength={40}
              value={project.frames[frame].tag}
              onChange={(e) =>
                update((draft) => {
                  draft.frames[frame].tag = e.target.value;
                })
              }
            />
          </label>
          <p className="pg-small">
            Physics and secondary motion are generated deterministically from the
            clip seed: hair, cape and skirt lag behind the body.
          </p>
        </section>
      </aside>
    </div>
  );
}
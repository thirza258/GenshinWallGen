import { useEffect, useMemo, useRef, useState } from "react";
import ParameterControls from "./ParameterControls";
import { pixelCanvas } from "./render.js";
import { download } from "./export.js";
import { projectFromNodeImage } from "./generators/apply.js";
import {
  NODE_CATEGORIES,
  NODE_DEFINITIONS,
  createExampleGraph,
  createNode,
  edge,
  executeGraph,
  nodePreviewPalette,
  parseGraph,
  serializeGraph,
  validateGraph,
} from "./generators/nodegraph/engine.js";
import {
  deleteGraph,
  listGraphs,
  saveGraph,
} from "./generatorStore.js";

const NODE_WIDTH = 210;
const HEADER_HEIGHT = 30;
const PORT_TOP = 44;
const PORT_GAP = 22;

function socketPosition(node, side, index) {
  return {
    x: node.x + (side === "output" ? NODE_WIDTH : 0),
    y: node.y + PORT_TOP + index * PORT_GAP,
  };
}

function wirePath(from, to) {
  const dx = Math.max(40, Math.abs(to.x - from.x) * 0.5);
  return `M ${from.x} ${from.y} C ${from.x + dx} ${from.y}, ${to.x - dx} ${to.y}, ${to.x} ${to.y}`;
}

export default function NodeGraphStudio({ notify, onOpenProject }) {
  const [graph, setGraph] = useState(() => createExampleGraph());
  const [selectedId, setSelectedId] = useState("terrain");
  const [pending, setPending] = useState(null);
  const [result, setResult] = useState(null);
  const [palette, setPalette] = useState(() => nodePreviewPalette(createExampleGraph(), {}));
  const [error, setError] = useState("");
  const [context, setContext] = useState({
    width: 128,
    height: 128,
    seed: 42,
    paletteName: "Storybook",
  });
  const [addCategory, setAddCategory] = useState("Generation");
  const [addType, setAddType] = useState("noise");
  const [graphName, setGraphName] = useState("Height map study");
  const [savedGraphs, setSavedGraphs] = useState([]);
  const canvasRef = useRef(null);
  const drag = useRef(null);
  const importInput = useRef(null);
  const selected = graph.nodes.find((entry) => entry.id === selectedId) || null;
  const definition = selected ? NODE_DEFINITIONS[selected.type] : null;
  const validation = useMemo(() => validateGraph(graph), [graph]);

  useEffect(() => {
    listGraphs().then(setSavedGraphs).catch(() => setSavedGraphs([]));
  }, []);

  useEffect(() => {
    if (!result?.images?.length || !canvasRef.current) return;
    const image = result.images[0].image;
    const canvas = pixelCanvas(image.toArray(), image.width, image.height, palette);
    const target = canvasRef.current;
    target.width = image.width;
    target.height = image.height;
    const ctx = target.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(canvas, 0, 0);
  }, [palette, result]);

  function updateNode(id, mutate) {
    setGraph((previous) => ({
      ...previous,
      nodes: previous.nodes.map((entry) =>
        entry.id === id ? { ...entry, ...mutate(entry) } : entry,
      ),
    }));
    setResult(null);
  }

  function updateParam(key, value) {
    if (!selected) return;
    updateNode(selected.id, (entry) => ({
      params: { ...entry.params, [key]: value },
    }));
  }

  function startDrag(event, id) {
    if (event.button !== 0) return;
    const node = graph.nodes.find((entry) => entry.id === id);
    if (!node) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id,
      pointerId: event.pointerId,
      offsetX: event.clientX - node.x,
      offsetY: event.clientY - node.y,
    };
    setSelectedId(id);
  }

  function moveDrag(event) {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    updateNode(state.id, () => ({
      x: Math.max(0, Math.round(event.clientX - state.offsetX)),
      y: Math.max(0, Math.round(event.clientY - state.offsetY)),
    }));
  }

  function endDrag(event) {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    drag.current = null;
  }

  function clickSocket(node, side, port) {
    if (side === "output") {
      setPending({ node: node.id, port });
      return;
    }
    if (!pending) {
      notify("Choose an output port first, then an input port.", true);
      return;
    }
    if (pending.node === node.id) {
      notify("A node cannot connect to itself.", true);
      return;
    }
    setGraph((previous) => ({
      ...previous,
      edges: [
        ...previous.edges.filter(
          (entry) =>
            !(entry.to.node === node.id && entry.to.port === port),
        ),
        edge(pending.node, pending.port, node.id, port),
      ],
    }));
    setPending(null);
    setResult(null);
  }

  function addNode() {
    const definition = NODE_DEFINITIONS[addType];
    if (!definition) return;
    const node = createNode(addType, {
      x: 80 + Math.random() * 300,
      y: 80 + Math.random() * 260,
      id: `${addType}-${Date.now().toString(36)}`,
    });
    setGraph((previous) => ({ ...previous, nodes: [...previous.nodes, node] }));
    setSelectedId(node.id);
    setResult(null);
  }

  function removeNode(id) {
    setGraph((previous) => ({
      nodes: previous.nodes.filter((entry) => entry.id !== id),
      edges: previous.edges.filter(
        (entry) => entry.from.node !== id && entry.to.node !== id,
      ),
    }));
    if (selectedId === id) setSelectedId("");
    setResult(null);
  }

  function runGraph() {
    setError("");
    const check = validateGraph(graph);
    if (!check.valid) {
      setError(check.issues.find((issue) => issue.level === "error")?.message || "Invalid graph.");
      return;
    }
    try {
      const colors = nodePreviewPalette(graph, context);
      setPalette(colors);
      const executed = executeGraph(graph, context);
      setResult(executed);
      if (executed.errors.length) setError(executed.errors[0].message);
      else notify("Node graph executed.");
    } catch (problem) {
      setError(problem.message);
    }
  }

  function openOutputProject() {
    if (!result?.images?.length) return;
    try {
      const project = projectFromNodeImage(result.images[0].image, palette, {
        name: result.images[0].name,
      });
      onOpenProject(project, "Node graph output opened as an editable project.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function downloadOutput() {
    if (!result?.images?.length) return;
    const image = result.images[0].image;
    const canvas = pixelCanvas(image.toArray(), image.width, image.height, palette);
    canvas.toBlob((blob) => {
      if (blob) download(blob, `${result.images[0].name || "node-graph"}.png`);
    }, "image/png");
  }

  async function saveCurrentGraph() {
    try {
      const serialized = serializeGraph(graph);
      await saveGraph({ ...serialized, id: graph.id }, graphName);
      setSavedGraphs(await listGraphs());
      notify("Node graph saved locally.");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function loadGraphRecord(record) {
    try {
      setGraph(parseGraph(record.graph));
      setGraphName(record.name);
      setResult(null);
      setError("");
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function exportGraph() {
    try {
      const serialized = serializeGraph(graph);
      download(
        new Blob([JSON.stringify({ ...serialized, name: graphName }, null, 2)], {
          type: "application/json",
        }),
        `${graphName.replace(/\s+/g, "-").toLowerCase() || "node-graph"}.json`,
      );
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  function importGraph(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    file
      .text()
      .then((text) => {
        const imported = parseGraph(text);
        setGraph(imported);
        setResult(null);
        notify("Node graph imported.");
      })
      .catch((problem) => notify(problem.message, true));
  }

  function newGraph() {
    setGraph(createExampleGraph());
    setSelectedId("terrain");
    setResult(null);
    setError("");
  }

  return (
    <div className="pg-studio pg-node-studio">
      <aside className="pg-left">
        <div className="pg-panel-heading">
          <div>
            <span className="pg-eyebrow">NODE GRAPH</span>
            <h2>Procedural workflows</h2>
          </div>
          <button type="button" className="pg-icon" onClick={newGraph} title="New example graph">
            ＋
          </button>
        </div>
        <section className="pg-panel">
          <h3>Add node</h3>
          <label>
            Category
            <select value={addCategory} onChange={(e) => setAddCategory(e.target.value)}>
              {NODE_CATEGORIES.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
          <label>
            Node
            <select value={addType} onChange={(e) => setAddType(e.target.value)}>
              {Object.entries(NODE_DEFINITIONS)
                .filter(([, definition]) => definition.category === addCategory)
                .map(([type, definition]) => (
                  <option key={type} value={type}>
                    {definition.label}
                  </option>
                ))}
            </select>
          </label>
          <button type="button" className="pg-wide" onClick={addNode}>
            ＋ Add to graph
          </button>
        </section>
        <section className="pg-panel">
          <h3>Graph context</h3>
          <div className="pg-form-row">
            <label>
              Width
              <input
                type="number"
                min={8}
                max={512}
                value={context.width}
                onChange={(e) =>
                  setContext((previous) => ({
                    ...previous,
                    width: Math.max(8, Math.min(512, Number(e.target.value) || 128)),
                  }))
                }
              />
            </label>
            <label>
              Height
              <input
                type="number"
                min={8}
                max={512}
                value={context.height}
                onChange={(e) =>
                  setContext((previous) => ({
                    ...previous,
                    height: Math.max(8, Math.min(512, Number(e.target.value) || 128)),
                  }))
                }
              />
            </label>
          </div>
          <label>
            Master seed
            <input
              type="number"
              min={0}
              max={4294967295}
              value={context.seed}
              onChange={(e) =>
                setContext((previous) => ({
                  ...previous,
                  seed: Number(e.target.value) || 0,
                }))
              }
            />
          </label>
          <label>
            Palette
            <select
              value={context.paletteName}
              onChange={(e) =>
                setContext((previous) => ({
                  ...previous,
                  paletteName: e.target.value,
                }))
              }
            >
              {["Storybook", "PICO-8", "GameBoy", "NES 54"].map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <p className="pg-small">
            Each node inherits the master seed unless it defines an override.
            Node caches reuse deterministic intermediate results.
          </p>
        </section>
        <section className="pg-panel">
          <h3>Saved graphs</h3>
          <div className="pg-inline-row">
            <input
              type="text"
              value={graphName}
              onChange={(e) => setGraphName(e.target.value)}
            />
            <button type="button" onClick={() => void saveCurrentGraph()}>
              Save
            </button>
          </div>
          <div className="pg-preset-list">
            {savedGraphs.map((record) => (
              <div className="pg-preset-row" key={record.id}>
                <button type="button" onClick={() => loadGraphRecord(record)}>
                  {record.name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${record.name}`}
                  onClick={() =>
                    deleteGraph(record.id)
                      .then(listGraphs)
                      .then(setSavedGraphs)
                      .catch((problem) => notify(problem.message, true))
                  }
                >
                  ×
                </button>
              </div>
            ))}
            {!savedGraphs.length && <p className="pg-small">No saved graphs yet.</p>}
          </div>
          <div className="pg-inline-actions">
            <input
              type="file"
              accept=".json"
              hidden
              ref={importInput}
              onChange={importGraph}
            />
            <button type="button" onClick={() => importInput.current?.click()}>
              ↑ Import
            </button>
            <button type="button" onClick={exportGraph}>
              ↓ Export
            </button>
          </div>
        </section>
      </aside>

      <section className="pg-center ng-center">
        <div className="pg-toolbar">
          <div className="pg-toolbar-status">
            <span className={`pg-status-dot ${result ? "ready" : ""}`} />
            {graph.nodes.length} nodes · {graph.edges.length} connections
            {pending && ` · connecting from ${pending.node}:${pending.port}`}
          </div>
          <div className="pg-toolbar-actions">
            <button type="button" onClick={runGraph}>
              ▶ Run graph
            </button>
            <button
              type="button"
              className="pg-primary"
              onClick={openOutputProject}
              disabled={!result?.images?.length}
            >
              Open output as project
            </button>
            <button type="button" onClick={downloadOutput} disabled={!result?.images?.length}>
              ↓ PNG
            </button>
          </div>
        </div>
        {error && <p className="pg-error" role="alert">{error}</p>}
        {!validation.valid && (
          <p className="pg-error">
            {validation.issues.find((issue) => issue.level === "error")?.message}
          </p>
        )}
        <div className="ng-workspace">
          <svg className="ng-wires" aria-hidden="true">
            {graph.edges.map((connection, index) => {
              const fromNode = graph.nodes.find((entry) => entry.id === connection.from.node);
              const toNode = graph.nodes.find((entry) => entry.id === connection.to.node);
              if (!fromNode || !toNode) return null;
              const fromDef = NODE_DEFINITIONS[fromNode.type];
              const toDef = NODE_DEFINITIONS[toNode.type];
              const fromIndex = Math.max(0, fromDef.outputs.findIndex((port) => port.name === connection.from.port));
              const toIndex = Math.max(0, toDef.inputs.findIndex((port) => port.name === connection.to.port));
              return (
                <path
                  key={`${connection.from.node}-${connection.from.port}-${connection.to.node}-${connection.to.port}-${index}`}
                  d={wirePath(
                    socketPosition(fromNode, "output", fromIndex),
                    socketPosition(toNode, "input", toIndex),
                  )}
                  className="ng-wire"
                />
              );
            })}
          </svg>
          {graph.nodes.map((node) => {
            const nodeDefinition = NODE_DEFINITIONS[node.type];
            return (
              <article
                key={node.id}
                className={`ng-node ${node.id === selectedId ? "active" : ""} ${node.disabled ? "disabled" : ""}`}
                style={{ left: node.x, top: node.y, width: NODE_WIDTH }}
                onPointerDown={() => setSelectedId(node.id)}
              >
                <header
                  onPointerDown={(event) => startDrag(event, node.id)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="ng-node-header"
                >
                  <span>{node.label || nodeDefinition.label}</span>
                  <small>{nodeDefinition.category}</small>
                  <button
                    type="button"
                    aria-label={`Delete ${node.label}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      removeNode(node.id);
                    }}
                  >
                    ×
                  </button>
                </header>
                <div className="ng-ports">
                  <div className="ng-port-column">
                    {nodeDefinition.inputs.map((port, index) => (
                      <button
                        type="button"
                        key={port.name}
                        className={`ng-port input ${pending ? "pending" : ""}`}
                        style={{ top: PORT_TOP + index * PORT_GAP - HEADER_HEIGHT }}
                        onClick={() => clickSocket(node, "input", port.name)}
                        title={`${port.name} · ${port.type}${port.required ? " · required" : ""}`}
                      >
                        <i />
                        {port.name}
                      </button>
                    ))}
                  </div>
                  <div className="ng-port-column output">
                    {nodeDefinition.outputs.map((port, index) => (
                      <button
                        type="button"
                        key={port.name}
                        className="ng-port output"
                        style={{ top: PORT_TOP + index * PORT_GAP - HEADER_HEIGHT }}
                        onClick={() => clickSocket(node, "output", port.name)}
                        title={`${port.name} · ${port.type}`}
                      >
                        {port.name}
                        <i />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="ng-node-summary">
                  {Object.entries(node.params || {})
                    .slice(0, 3)
                    .map(([key, value]) => (
                      <span key={key}>
                        {key}: {String(value).slice(0, 18)}
                      </span>
                    ))}
                  {node.seedOverride !== null && (
                    <span className="ng-seed-override">seed {node.seedOverride}</span>
                  )}
                </div>
              </article>
            );
          })}
          {!graph.nodes.length && (
            <div className="pg-preview-empty">
              Add a node from the left panel to begin.
            </div>
          )}
        </div>
        <div className="ng-output">
          <div className="pg-section-heading">
            <h3>Output preview</h3>
            {result?.images?.length ? <span className="pg-badge">{result.images[0].name}</span> : null}
          </div>
          <div className="pg-reference-canvas">
            <canvas ref={canvasRef} aria-label="Node graph output preview" />
          </div>
          {result?.images?.length ? (
            <p className="pg-small">
              {result.images[0].image.width} × {result.images[0].image.height} px ·{" "}
              {palette.length} palette colors · {result.order.length} evaluated nodes
            </p>
          ) : (
            <p className="pg-small">Press Run graph to evaluate the workflow.</p>
          )}
        </div>
      </section>

      <aside className="pg-right">
        <section className="pg-panel">
          <div className="pg-panel-heading">
            <div>
              <span className="pg-eyebrow">INSPECTOR</span>
              <h3>{selected ? definition?.label : "No node selected"}</h3>
            </div>
            {selected && (
              <button
                type="button"
                className={selected.disabled ? "active" : ""}
                onClick={() =>
                  updateNode(selected.id, (entry) => ({ disabled: !entry.disabled }))
                }
              >
                {selected.disabled ? "Enable" : "Disable"}
              </button>
            )}
          </div>
          {selected && definition ? (
            <>
              <label>
                Node label
                <input
                  type="text"
                  value={selected.label || ""}
                  onChange={(e) => updateNode(selected.id, () => ({ label: e.target.value }))}
                />
              </label>
              <label>
                Seed override (blank = inherit)
                <input
                  type="number"
                  min={0}
                  max={4294967295}
                  value={selected.seedOverride ?? ""}
                  onChange={(e) =>
                    updateNode(selected.id, () => ({
                      seedOverride:
                        e.target.value === "" ? null : Number(e.target.value) || 0,
                    }))
                  }
                />
              </label>
              {definition.params.length ? (
                <ParameterControls
                  schema={definition.params}
                  values={selected.params}
                  locked={[]}
                  variations={{}}
                  onChange={updateParam}
                  onLock={() => {}}
                  onRandomize={(key) => {
                    const descriptor = definition.params.find((entry) => entry.key === key);
                    if (!descriptor) return;
                    let value = selected.params[key];
                    if (["range", "number"].includes(descriptor.type))
                      value = descriptor.min + Math.random() * (descriptor.max - descriptor.min);
                    else if (descriptor.type === "select")
                      value = descriptor.options[Math.floor(Math.random() * descriptor.options.length)];
                    else if (descriptor.type === "boolean") value = Math.random() > 0.5;
                    updateParam(key, value);
                  }}
                  onReset={(key) => {
                    const descriptor = definition.params.find((entry) => entry.key === key);
                    if (descriptor) updateParam(key, descriptor.default);
                  }}
                  onVariation={() => {}}
                  tier="expert"
                />
              ) : (
                <p className="pg-small">This node has no parameters.</p>
              )}
              <div className="pg-inline-actions">
                <button type="button" className="pg-danger" onClick={() => removeNode(selected.id)}>
                  Delete node
                </button>
              </div>
            </>
          ) : (
            <p className="pg-small">Select a node on the canvas to edit its parameters.</p>
          )}
        </section>
        <section className="pg-panel">
          <div className="pg-section-heading">
            <h3>Connections</h3>
            <span className="pg-badge">{graph.edges.length}</span>
          </div>
          <div className="ng-connection-list">
            {graph.edges.map((connection, index) => (
              <div className="ng-connection-row" key={`${connection.from.node}-${connection.to.node}-${index}`}>
                <span>
                  {connection.from.node}:{connection.from.port} →{" "}
                  {connection.to.node}:{connection.to.port}
                </span>
                <button
                  type="button"
                  aria-label="Remove connection"
                  onClick={() =>
                    setGraph((previous) => ({
                      ...previous,
                      edges: previous.edges.filter((_, i) => i !== index),
                    }))
                  }
                >
                  ×
                </button>
              </div>
            ))}
            {!graph.edges.length && <p className="pg-small">No connections yet.</p>}
          </div>
        </section>
        <section className="pg-panel">
          <h3>Execution</h3>
          {result?.errors?.length ? (
            <ul className="pg-issues">
              {result.errors.map((entry) => (
                <li key={entry.node} className="error">
                  {entry.node}: {entry.message}
                </li>
              ))}
            </ul>
          ) : (
            <p className="pg-small">
              Node types include noise, gradient, pattern, shape, distort, threshold,
              dither, outline, transform, blend, masks, palette conversion, tileset
              and image output. Graphs are validated for missing ports and cycles.
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}
import { DIAGNOSTIC_AREAS } from "./character-engine/diagnostics.js";
import { useDiagnosis } from "./characterPreviews.js";

function scoreTone(score) {
  if (score >= 78) return "good";
  if (score >= 55) return "fair";
  return "low";
}

const LEVELS = {
  error: { mark: "×", label: "Error" },
  warning: { mark: "!", label: "Warning" },
  info: { mark: "i", label: "Information" },
};

function Finding({ finding, controlLabel, onShowControl }) {
  const level = LEVELS[finding.level];
  const control = finding.action && controlLabel?.(finding.action.key);
  return (
    <li className={`pg-finding ${finding.level}`}>
      <span className="pg-finding-mark" role="img" aria-label={level.label} title={level.label}>{level.mark}</span>
      <div>
        <strong>{finding.title}</strong>
        <p>{finding.detail}</p>
        <small>{DIAGNOSTIC_AREAS[finding.area]}</small>
      </div>
      {control && (
        <button type="button" onClick={() => onShowControl(finding.action.key)}>Show {control}</button>
      )}
    </li>
  );
}

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

export default function CharacterQualityReport({ quality, result = null, controlLabel = null, onShowControl = () => {} }) {
  const diagnosis = useDiagnosis(result);
  if (!quality) return null;
  const problems = diagnosis?.findings.filter((finding) => finding.level !== "info") || [];
  const notes = diagnosis?.findings.filter((finding) => finding.level === "info") || [];
  return (
    <section className="pg-quality" aria-label="Character quality report">
      <div className="pg-quality-head">
        <div>
          <span className="pg-eyebrow">DESIGN CHECK</span>
          <h3>Character quality report</h3>
        </div>
        <div className={`pg-quality-overall ${scoreTone(quality.overall)}`}>
          <strong>{quality.overall}</strong>
          <span>/ 100</span>
        </div>
      </div>
      <div className="pg-quality-metrics">
        {quality.metrics.map((metric) => (
          <div className={`pg-quality-metric ${scoreTone(metric.score)}`} key={metric.key}>
            <div>
              <span>{metric.label}</span>
              <small>{metric.score}</small>
            </div>
            <div className="pg-quality-bar" aria-hidden="true">
              <i style={{ width: `${metric.score}%` }} />
            </div>
            <p>{metric.detail}</p>
          </div>
        ))}
      </div>
      {quality.errors?.length > 0 && (
        <div className="pg-quality-errors" role="alert">
          <strong>Structural issues</strong>
          <ul>
            {quality.errors.map((error) => <li key={error}>{error}</li>)}
          </ul>
        </div>
      )}
      {diagnosis && (
        <div className="pg-diagnosis">
          <div className="pg-diagnosis-head">
            <h4>Pixel diagnostics</h4>
            <span>
              {diagnosis.tier.label} size, {diagnosis.preset} preset:{" "}
              {[plural(diagnosis.counts.error, "error"), plural(diagnosis.counts.warning, "warning"), plural(diagnosis.counts.info, "note")].join(", ")}
            </span>
          </div>
          {problems.length ? (
            <ul>
              {problems.map((finding) => (
                <Finding key={finding.id} finding={finding} controlLabel={controlLabel} onShowControl={onShowControl} />
              ))}
            </ul>
          ) : (
            <p className="pg-small">No problems found in the pixels of this sprite.</p>
          )}
          {notes.length > 0 && (
            <details>
              <summary>What this size, preset and palette leave out ({notes.length})</summary>
              <ul>
                {notes.map((finding) => (
                  <Finding key={finding.id} finding={finding} controlLabel={controlLabel} onShowControl={onShowControl} />
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {diagnosis === null && quality.warnings?.length > 0 && (
        <details className="pg-quality-warnings">
          <summary>{quality.warnings.length} design warning{quality.warnings.length === 1 ? "" : "s"}</summary>
          <ul>
            {quality.warnings.slice(0, 8).map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        </details>
      )}
      <p className="pg-small">{quality.note}</p>
    </section>
  );
}

function scoreTone(score) {
  if (score >= 78) return "good";
  if (score >= 55) return "fair";
  return "low";
}

export default function CharacterQualityReport({ quality }) {
  if (!quality) return null;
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
      {quality.warnings?.length > 0 && (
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
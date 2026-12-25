export default function RunBar({ label, disabled, hint, status, stale, onRun }) {
  const busy = status.state === "busy";
  return (
    <div className="run-bar">
      <div className="run-row">
        <button type="button" className="button primary run-button" disabled={disabled || busy} onClick={onRun}>{busy ? "Working..." : label}</button>
        <span role="status" className="run-status">
          {busy && <><span className="spinner" aria-hidden="true" />Running in your browser</>}
          {status.state === "done" && !stale && `Done in ${status.seconds.toFixed(status.seconds < 1 ? 2 : 1)} s`}
          {status.state === "idle" && disabled && hint}
        </span>
      </div>
      {status.state === "failed" && <p className="alert" role="alert"><strong>Run failed.</strong> {status.message}</p>}
      {stale && <p className="stale-note" role="status">The input or settings have changed since this run. The results below are from the earlier run; run again to update them.</p>}
    </div>
  );
}

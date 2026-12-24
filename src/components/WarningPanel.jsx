import { groupWarnings } from "../lib/warnings.js";

const LIMIT = 12;

export default function WarningPanel({ warnings = [], caveats = [] }) {
  const grouped = groupWarnings(warnings);
  if (!grouped.length && !caveats.length) return null;
  return (
    <section className="warning-panel">
      {grouped.length > 0 && <>
        <h3>Warnings about this input</h3>
        <ul>{grouped.slice(0, LIMIT).map((w, i) => <li key={i}>{w}</li>)}</ul>
        {grouped.length > LIMIT && <p>And {grouped.length - LIMIT} more kinds of warning. The report export lists all of them.</p>}
      </>}
      {caveats.length > 0 && <>
        <h3>Scientific notes</h3>
        <ul>{caveats.map((w, i) => <li key={i}>{w}</li>)}</ul>
      </>}
    </section>
  );
}

export function Alerts({ alerts = [] }) {
  return alerts.map((alert, i) => <p key={i} className="alert" role="alert">{alert}</p>);
}

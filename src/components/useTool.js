import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "../context/WorkspaceContext.jsx";
import { sameSettings } from "../lib/settings.js";

// Input, settings and the last run of one tool. A run keeps the input and
// settings it was made from, so results are never shown as if they were new.
export function useTool(tool, { empty, defaults, engine, receive = (_, message) => message }) {
  const [input, setInput] = useState(empty);
  const [settings, setSettings] = useState(defaults);
  const [run, setRun] = useState(null);
  const [status, setStatus] = useState({ state: "idle" });
  const { inbox, clearInbox, updateWorkspace } = useWorkspace();
  const seen = useRef(new Set());
  const ticket = useRef(0);
  const messages = inbox[tool];

  useEffect(() => {
    if (!messages) return;
    for (const message of messages) {
      if (seen.current.has(message.id)) continue;
      seen.current.add(message.id);
      setInput((old) => receive(old, message));
    }
    clearInbox(tool);
  }, [messages]);

  async function start() {
    const mine = (ticket.current += 1);
    setStatus({ state: "busy" });
    // Let the busy state paint before the engine blocks the page.
    await new Promise((resolve) => setTimeout(resolve, 30));
    if (mine !== ticket.current) return;
    const began = performance.now();
    try {
      const out = engine(input, settings);
      setRun({ out, input, settings });
      setStatus({ state: "done", seconds: (performance.now() - began) / 1000 });
      updateWorkspace({ currentFileName: input.name ?? `${input.length} files`, currentSequenceType: out.sequenceType ?? "Auto" });
    } catch (error) {
      console.error(error);
      setRun(null);
      const tooBig = error instanceof RangeError || /allocation|memory|string length/i.test(error.message);
      setStatus({ state: "failed", message: tooBig ? "The input is too large for this browser. Split the file and run it in parts." : error.message });
    }
  }

  function clear() {
    ticket.current += 1;
    setInput(empty);
    setRun(null);
    setStatus({ state: "idle" });
  }

  return {
    input,
    setInput,
    settings,
    set: (patch) => setSettings((old) => ({ ...old, ...patch })),
    run,
    status,
    start,
    clear,
    stale: Boolean(run) && (run.input !== input || !sameSettings(run.settings, settings, defaults)),
  };
}

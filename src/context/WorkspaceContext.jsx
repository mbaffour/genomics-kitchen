import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

const WorkspaceContext = createContext(null);
const EMPTY = { currentFileName: "", currentSequenceType: "Auto" };
let nextId = 0;

export function WorkspaceProvider({ children }) {
  const [workspace, setWorkspace] = useState(EMPTY);
  // Outputs on their way from one tool to another, per destination.
  const [inbox, setInbox] = useState({});
  const updateWorkspace = useCallback((patch) => setWorkspace((old) => ({ ...old, ...patch })), []);
  const clearWorkspace = useCallback(() => setWorkspace(EMPTY), []);
  const send = useCallback((tool, payload) => {
    nextId += 1;
    const message = { ...payload, id: nextId };
    setInbox((old) => ({ ...old, [tool]: [...(old[tool] || []), message] }));
  }, []);
  const clearInbox = useCallback((tool) => setInbox((old) => ({ ...old, [tool]: undefined })), []);
  const value = useMemo(() => ({ workspace, inbox, send, clearInbox, updateWorkspace, clearWorkspace }), [workspace, inbox, send, clearInbox, updateWorkspace, clearWorkspace]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export const useWorkspace = () => useContext(WorkspaceContext);

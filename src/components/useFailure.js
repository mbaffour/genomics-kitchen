import { useState } from "react";

// A failure message belongs to the output it came from: after a new run it is
// gone with that output.
export function useFailure(source) {
  const [failure, setFailure] = useState({});
  const message = failure.source === source ? failure.message : "";
  return [message, (next) => setFailure({ source, message: next })];
}

"use client";

import { useEffect } from "react";
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("Application boundary error", error.digest); }, [error]);
  return <html lang="en"><body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "system-ui", background: "#f5f8f6", color: "#34483b" }}><main style={{ maxWidth: 430, padding: 30, textAlign: "center" }}><h1 style={{ fontSize: 23 }}>Something went wrong</h1><p style={{ color: "#7d8c83", lineHeight: 1.6 }}>The workspace hit an unexpected error. Your saved local records have not been intentionally cleared.</p><button onClick={reset} style={{ padding: "10px 16px", border: 0, borderRadius: 8, background: "#21765d", color: "white", cursor: "pointer" }}>Try again</button></main></body></html>;
}

// The editor must anchor the next scene to the *revised* preceding passage.
export function review(draft, ...changes) {
  const spreads = draft.spreads ?? draft.scenes;
  const scenes = spreads.map((_, index) => {
    const sceneNumber = index + 1;
    const change = changes.find((edit) => edit.sceneNumber === sceneNumber);
    return change ? { decision: "revise", ...change } : { sceneNumber, decision: "keep" };
  });
  const final = scenes.map((s, i) => (s.decision === "keep" ? spreads[i] : s));
  return {
    scenes,
    ...(draft.closingText && { closingText: draft.closingText }),
    continuity: final.map((spread, i) => ({
      sceneNumber: i + 1,
      previousCue: i ? final[i - 1].rightText || final[i - 1].leftText : "",
      action: "The child responds to the discovery in scene " + (i + 1),
      turn: "A new gesture sets up moment " + (i + 1),
      visualState: "The same character reaches for object " + (i + 1),
      unresolved: [],
    })),
    ready: true,
  };
}

/**
 * Only the stage's own crossfade animation may complete a scene transition.
 * Child portrait animations bubble animationend events through the stage.
 */
export function isSceneTransitionEnd(eventTarget, stage, animationName) {
  return eventTarget === stage && animationName === "atui-scene-crossfade";
}

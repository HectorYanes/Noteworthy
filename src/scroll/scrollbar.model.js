(function (global) {
  "use strict";

  const MIN_THUMB = 24;
  const FADE_MS = 800;

  function thumbGeometry({ viewport, content, scrollTop, track, minThumb = MIN_THUMB }) {
    if (content <= viewport || track <= 0) {
      return null;
    }
    const height = Math.min(track, Math.max(minThumb, (track * viewport) / content));
    const maxScroll = content - viewport;
    const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));
    return { height, top: progress * (track - height) };
  }

  const api = {
    FADE_MS,
    MIN_THUMB,
    thumbGeometry,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyScrollbarModel = api;
  }
})(typeof window !== "undefined" ? window : undefined);

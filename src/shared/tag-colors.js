// The palette the tag model validates. It lives in a browser-safe module so the
// renderer can build the swatch grid from the same list the main process checks.
(function (global) {
  "use strict";

  const TAG_COLORS = [
    "default",
    "red",
    "orange",
    "yellow",
    "olive",
    "green",
    "teal",
    "blue",
    "violet",
    "purple",
    "pink",
    "brown",
    "grey",
    "black",
  ];

  function capitalise(color) {
    const value = String(color ?? "");
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  // "default" means "no colour chosen", so it paints nothing instead of a hue.
  // Shaped for `element({ dataset })` and for `Object.assign(node.dataset, ...)`.
  function tagColorDataset(color) {
    return color && color !== "default" ? { tagColor: color } : {};
  }

  const api = { TAG_COLORS, capitalise, tagColorDataset };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyTagColors = api;
  }
})(typeof window !== "undefined" ? window : undefined);

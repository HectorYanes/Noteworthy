// @ts-check

// The palette the tag model validates. It lives in a browser-safe module so the
// renderer can build the swatch grid from the same list the main process checks.

/**
 * The namespace this module exposes as `noteworthyTagColors`.
 * @typedef {object} TagColorsApi
 * @property {readonly string[]} TAG_COLORS Colours a tag may hold, `default` included.
 * @property {(color: unknown) => string} capitalise Colour name with its first letter upper-cased.
 * @property {(color: string | null | undefined) => Record<string, string>} tagColorDataset Dataset patch for a colour, empty for `default`.
 */

// The namespace is installed on the browser global, and exported for Node.
(function (/** @type {Window & { noteworthyTagColors?: TagColorsApi } | undefined} */ global) {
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

  /**
   * @param {unknown} color
   * @returns {string} The colour name with its first letter upper-cased.
   */
  function capitalise(color) {
    const value = String(color ?? "");
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  // "default" means "no colour chosen", so it paints nothing instead of a hue.
  // Shaped for `element({ dataset })` and for `Object.assign(node.dataset, ...)`.
  /**
   * @param {string | null | undefined} color
   * @returns {Record<string, string>} The `data-tag-color` patch, empty for `default`.
   */
  function tagColorDataset(color) {
    return color && color !== "default" ? { tagColor: color } : {};
  }

  /** @type {TagColorsApi} */
  const api = { TAG_COLORS, capitalise, tagColorDataset };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyTagColors = api;
  }
})(typeof window !== "undefined" ? window : undefined);

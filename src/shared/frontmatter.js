// @ts-check

/**
 * Frontmatter keys mapped to their parsed value: a single string, or a list
 * when the source wrote an inline array.
 * @typedef {Record<string, string | string[]>} FrontmatterAttributes
 */

/**
 * @typedef {{ attributes: FrontmatterAttributes, body: string }} ParsedFrontmatter
 */

/**
 * @param {unknown} text
 * @returns {string} The text without surrounding whitespace or one quote pair.
 */
function unquote(text) {
  const trimmed = String(text ?? "").trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/**
 * @param {string} text Comma-separated list, quoted items kept whole.
 * @returns {string[]} Unquoted, non-empty items in source order.
 */
function splitList(text) {
  const items = [];
  let current = "";
  /** @type {string | null} */
  let quote = null;
  for (const character of text) {
    if (quote) {
      current += character;
      if (character === quote) {
        quote = null;
      }
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      current += character;
      continue;
    }
    if (character === ",") {
      items.push(current);
      current = "";
      continue;
    }
    current += character;
  }
  items.push(current);
  return items.map(unquote).filter((item) => item !== "");
}

/**
 * @param {unknown} raw
 * @returns {string | string[]} A list for `[a, b]`, otherwise the unquoted text.
 */
function parseValue(raw) {
  const text = String(raw ?? "").trim();
  if (text.startsWith("[") && text.endsWith("]")) {
    return splitList(text.slice(1, -1));
  }
  return unquote(text);
}

/**
 * @param {string} block Frontmatter lines, without the `---` fences.
 * @returns {FrontmatterAttributes | null} Null when a line is not `key: value`.
 */
function parseAttributes(block) {
  /** @type {FrontmatterAttributes} */
  const attributes = {};
  for (const line of block.split(/\r?\n/)) {
    if (line.trim() === "") {
      continue;
    }
    const entry = /^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(line);
    if (!entry) {
      return null;
    }
    attributes[entry[1]] = parseValue(entry[2]);
  }
  return attributes;
}

/**
 * @param {unknown} text Whole document, with or without a leading block.
 * @returns {ParsedFrontmatter} Parsed attributes plus the remaining body.
 */
function parseFrontmatter(text) {
  const source = String(text ?? "");
  const match = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/.exec(source);
  const attributes = match ? parseAttributes(match[1] ?? "") : null;
  if (match === null || attributes === null) {
    return { attributes: {}, body: source };
  }
  return {
    attributes,
    body: source.slice(match[0].length),
  };
}

module.exports = { parseFrontmatter };

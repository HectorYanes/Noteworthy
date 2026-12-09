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

function splitList(text) {
  const items = [];
  let current = "";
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

function parseValue(raw) {
  const text = String(raw ?? "").trim();
  if (text.startsWith("[") && text.endsWith("]")) {
    return splitList(text.slice(1, -1));
  }
  return unquote(text);
}

function parseAttributes(block) {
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

function parseFrontmatter(text) {
  const source = String(text ?? "");
  const match = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/.exec(source);
  const attributes = match ? parseAttributes(match[1] ?? "") : null;
  if (attributes === null) {
    return { attributes: {}, body: source };
  }
  return {
    attributes,
    body: source.slice(match[0].length),
  };
}

module.exports = { parseFrontmatter };

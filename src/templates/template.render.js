const { Liquid } = require("liquidjs");

const METADATA_KEYS = new Set(["title", "tags", "notebook", "status", "description"]);

function unquote(text) {
  const trimmed = text.trim();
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
  for (const char of text) {
    if (quote) {
      current += char;
      if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === ",") {
      items.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  items.push(current);
  return items.map(unquote).filter(Boolean);
}

function parseScalar(raw) {
  const text = raw.trim();
  if (text.startsWith("[") && text.endsWith("]")) {
    return splitList(text.slice(1, -1));
  }
  return unquote(text);
}

function parseFrontmatter(body = "") {
  const source = String(body ?? "");
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
  if (!match) {
    return { metadata: {}, content: source };
  }

  const metadata = {};
  const kept = [];
  for (const line of match[1].split(/\r?\n/)) {
    const entry = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (entry && METADATA_KEYS.has(entry[1])) {
      metadata[entry[1]] = parseScalar(entry[2]);
    } else {
      kept.push(line);
    }
  }

  const rest = source.slice(match[0].length);
  const content = kept.length > 0 ? `---\n${kept.join("\n")}\n---\n${rest}` : rest;
  return { metadata, content };
}

function createEngine({ uuid = () => globalThis.crypto.randomUUID() } = {}) {
  const engine = new Liquid({ strictVariables: true, ownPropertyOnly: true });
  engine.registerTag("uuid", {
    parse() {},
    render() {
      return uuid();
    },
  });
  return engine;
}

function toNames(value) {
  return Array.isArray(value) ? value.map((item) => String(item)) : [String(value)];
}

async function renderTemplate(template, { engine = createEngine(), ensureTags, resolveBookId } = {}) {
  const { metadata, content } = parseFrontmatter(template?.body ?? "");
  const title =
    metadata.title !== undefined
      ? String(await engine.parseAndRender(String(metadata.title), {}))
      : "";
  const tags =
    metadata.tags !== undefined
      ? await (ensureTags?.(toNames(metadata.tags)) ?? [])
      : [...(template?.tags ?? [])];
  const bookId = metadata.notebook
    ? await resolveBookId?.(String(metadata.notebook))
    : undefined;
  const status = metadata.status ?? template?.status ?? "none";
  const body = await engine.parseAndRender(content, {});

  return { title, tags, bookId, status, body, sourceTemplateId: template?._id };
}

module.exports = { createEngine, parseFrontmatter, renderTemplate };

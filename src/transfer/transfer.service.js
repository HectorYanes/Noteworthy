const { escapeHtml, renderMarkdown } = require("../shared/markdown");

const TITLE_MAX_LENGTH = 256;
const FILE_NAME_MAX_LENGTH = 120;

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "\u2013",
  mdash: "\u2014",
  hellip: "\u2026",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201c",
  rdquo: "\u201d",
};

const BLOCK_TAGS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "div",
  "dl",
  "dt",
  "dd",
  "figcaption",
  "figure",
  "footer",
  "header",
  "main",
  "nav",
  "p",
  "section",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
]);

const HEADING_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (match, entity) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#")) {
      const code =
        lower[1] === "x" ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[lower] ?? match;
  });
}

function parseAttributes(raw) {
  const attributes = {};
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match = pattern.exec(raw);
  while (match) {
    attributes[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
    match = pattern.exec(raw);
  }
  return attributes;
}

function clampTitle(text) {
  return String(text ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TITLE_MAX_LENGTH);
}

function stripInlineMarkdown(text) {
  return String(text ?? "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/_([^_]+)_/g, "$1");
}

function titleFromMarkdown(markdown, fallback = "Untitled") {
  const lines = String(markdown ?? "").split(/\r?\n/);
  let index = 0;

  while (index < lines.length && lines[index].trim() === "") {
    index += 1;
  }

  if (lines[index]?.trim() === "---") {
    index += 1;
    while (index < lines.length && lines[index].trim() !== "---") {
      index += 1;
    }
    index += 1;
    while (index < lines.length && lines[index].trim() === "") {
      index += 1;
    }
  }

  const heading = (lines[index] ?? "").match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/);
  if (!heading) {
    return clampTitle(fallback);
  }
  return clampTitle(stripInlineMarkdown(heading[1])) || clampTitle(fallback);
}

function titleFromFile(fileName, markdown, fallback = "Untitled") {
  const base = String(fileName ?? "")
    .split(/[\\/]/)
    .pop()
    .replace(/\.[^.]*$/, "");
  return titleFromMarkdown(markdown, base || fallback);
}

function textFromHtmlFragment(fragment) {
  return clampTitle(decodeEntities(String(fragment ?? "").replace(/<[^>]+>/g, " ")));
}

function titleFromHtml(html, fallback = "Untitled") {
  const source = String(html ?? "");
  const title = source.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (title) {
    const text = textFromHtmlFragment(title[1]);
    if (text) {
      return text;
    }
  }
  const heading = source.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (heading) {
    const text = textFromHtmlFragment(heading[1]);
    if (text) {
      return text;
    }
  }
  return clampTitle(fallback);
}

function sanitizeFileName(name, fallback = "Untitled") {
  const cleaned = String(name ?? "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, FILE_NAME_MAX_LENGTH)
    .replace(/[.\s]+$/g, "");
  return cleaned || fallback;
}

function htmlToMarkdown(html) {
  let source = String(html ?? "");
  source = source.replace(/<head[\s\S]*?<\/head>/gi, "");
  source = source.replace(/<title[^>]*>[\s\S]*?<\/title>/gi, "");
  source = source.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, "");
  source = source.replace(/<!--[\s\S]*?-->/g, "");

  const tagPattern =
    /<!DOCTYPE[^>]*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)>/g;

  let output = "";
  let lastIndex = 0;
  let pre = null;
  let inlineCode = null;
  const listStack = [];
  const linkStack = [];
  const quoteStarts = [];

  const ensureBlankLine = () => {
    output = output.replace(/[ \t]+$/gm, "");
    if (output === "" || output.endsWith("\n\n")) {
      return;
    }
    output += output.endsWith("\n") ? "\n" : "\n\n";
  };

  const appendText = (raw) => {
    if (!raw) {
      return;
    }
    if (pre) {
      pre.content += raw;
      return;
    }
    if (inlineCode !== null) {
      inlineCode += raw;
      return;
    }
    output += decodeEntities(raw).replace(/[ \t\r\n]+/g, " ");
  };

  const startLineItem = () => {
    const list = listStack[listStack.length - 1];
    if (!list) {
      return;
    }
    if (list.type === "ol") {
      list.index += 1;
    }
    const marker = list.type === "ul" ? "- " : `${list.index}. `;
    output = output.replace(/\n+$/, "");
    output += (output === "" ? "" : "\n") + marker;
  };

  const closeQuote = () => {
    const start = quoteStarts.pop();
    if (start === undefined) {
      return;
    }
    const inner = output.slice(start).replace(/\n+$/, "");
    output =
      output.slice(0, start) +
      inner
        .split("\n")
        .map((line) => `> ${line}`.trimEnd())
        .join("\n");
    ensureBlankLine();
  };

  let match = tagPattern.exec(source);
  while (match) {
    appendText(source.slice(lastIndex, match.index));
    lastIndex = tagPattern.lastIndex;

    const [raw, closeTag, openTag, attributeText] = match;

    if (raw.startsWith("<!DOCTYPE")) {
      match = tagPattern.exec(source);
      continue;
    }

    if (closeTag) {
      const tag = closeTag.toLowerCase();
      if (tag === "pre") {
        if (pre) {
          const language = pre.lang ? pre.lang : "";
          const code = decodeEntities(pre.content)
            .replace(/^\n+|\n+$/g, "")
            .replace(/[ \t]+$/gm, "");
          output += `\`\`\`${language}\n${code}\n\`\`\`\n\n`;
          pre = null;
          ensureBlankLine();
        }
      } else if (tag === "code") {
        if (inlineCode !== null) {
          output += `\`${decodeEntities(inlineCode).trim()}\``;
          inlineCode = null;
        }
      } else if (HEADING_TAGS.has(tag)) {
        ensureBlankLine();
      } else if (tag === "ul" || tag === "ol") {
        listStack.pop();
        ensureBlankLine();
      } else if (tag === "blockquote") {
        closeQuote();
      } else if (tag === "strong" || tag === "b") {
        output += "**";
      } else if (tag === "em" || tag === "i") {
        output += "*";
      } else if (tag === "a") {
        const href = linkStack.pop();
        output += href ? `](${href})` : "]";
      } else if (BLOCK_TAGS.has(tag)) {
        ensureBlankLine();
      }
      match = tagPattern.exec(source);
      continue;
    }

    const tag = openTag.toLowerCase();
    const attributes = parseAttributes(attributeText ?? "");
    const selfClosing = /\/\s*$/.test(raw);

    if (tag === "pre") {
      ensureBlankLine();
      pre = { lang: "", content: "" };
    } else if (tag === "code") {
      if (pre) {
        const languageClass = attributes.class ?? "";
        const language = languageClass.match(/language-([\w-]+)/);
        if (language) {
          pre.lang = language[1];
        }
      } else {
        inlineCode = "";
      }
    } else if (HEADING_TAGS.has(tag)) {
      ensureBlankLine();
      output += `${"#".repeat(Number(tag[1]))} `;
    } else if (tag === "ul" || tag === "ol") {
      ensureBlankLine();
      listStack.push({ type: tag, index: 0 });
    } else if (tag === "li") {
      startLineItem();
    } else if (tag === "blockquote") {
      ensureBlankLine();
      quoteStarts.push(output.length);
    } else if (tag === "strong" || tag === "b") {
      output += "**";
    } else if (tag === "em" || tag === "i") {
      output += "*";
    } else if (tag === "a") {
      linkStack.push(attributes.href ?? "");
      output += "[";
    } else if (tag === "img") {
      output += `![${attributes.alt ?? ""}](${attributes.src ?? ""})`;
    } else if (tag === "br") {
      output = output.replace(/[ \t]+$/, "");
      output += "\n";
    } else if (tag === "hr") {
      ensureBlankLine();
      output += "---";
      ensureBlankLine();
    } else if (BLOCK_TAGS.has(tag) && !selfClosing) {
      ensureBlankLine();
    }

    match = tagPattern.exec(source);
  }

  appendText(source.slice(lastIndex));

  return output
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function noteToMarkdown(note) {
  const body = String(note?.body ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n+$/, "");
  return body === "" ? "" : `${body}\n`;
}

function noteToHtml(note) {
  const title = clampTitle(note?.title) || "Untitled";
  const body = renderMarkdown(note?.body ?? "");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  body {
    margin: 2rem auto;
    max-width: 720px;
    padding: 0 1rem;
    color: #1d1d20;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    line-height: 1.6;
  }
  pre {
    background: #f4f4f6;
    border-radius: 6px;
    overflow-x: auto;
    padding: 0.75rem;
  }
  code {
    font-family: ui-monospace, "SFMono-Regular", monospace;
    font-size: 0.9em;
  }
  blockquote {
    border-left: 3px solid #dcdce1;
    color: #55555e;
    margin-left: 0;
    padding-left: 1rem;
  }
  img {
    max-width: 100%;
  }
  @media print {
    body {
      margin: 0;
      max-width: none;
    }
  }
</style>
</head>
<body>
<article>
<h1>${escapeHtml(title)}</h1>
${body}
</article>
</body>
</html>
`;
}

module.exports = {
  decodeEntities,
  htmlToMarkdown,
  noteToHtml,
  noteToMarkdown,
  sanitizeFileName,
  titleFromFile,
  titleFromHtml,
  titleFromMarkdown,
};

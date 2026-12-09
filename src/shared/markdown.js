(function (global) {
  "use strict";

  const fileUrlApi =
    typeof module !== "undefined" && module.exports
      ? require("../files/file-url")
      : global && global.noteworthyFileUrl;

  const ESCAPES = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (character) => ESCAPES[character]);
  }

  function safeHref(url) {
    const value = url.trim();
    if (/^(https?:|mailto:)/i.test(value)) {
      return value;
    }
    if (/^(\/|\.\/|\.\.\/|#)/.test(value)) {
      return value;
    }
    return null;
  }

  function safeImageSrc(url) {
    const value = url.trim();
    if (/^https:\/\//i.test(value)) {
      return value;
    }
    if (fileUrlApi && fileUrlApi.fileIdFromUrl(value)) {
      return value;
    }
    return null;
  }

  function renderInline(text) {
    const codeSpans = [];
    const literals = [];
    const tags = [];
    const protectTag = (tag) => {
      tags.push(tag);
      return `\u0002${tags.length - 1}\u0002`;
    };

    let html = escapeHtml(text).replace(/`([^`]+)`/g, (_match, code) => {
      codeSpans.push(`<code>${code}</code>`);
      return `\u0000${codeSpans.length - 1}\u0000`;
    });

    html = html.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (match, alt, src) => {
      const safe = safeImageSrc(src);
      if (!safe) {
        literals.push(match);
        return `\u0001${literals.length - 1}\u0001`;
      }
      return protectTag(`<img src="${safe}" alt="${alt}">`);
    });

    html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, href) => {
      const safe = safeHref(href);
      if (!safe) {
        return match;
      }
      return `${protectTag(`<a href="${safe}" rel="noreferrer noopener">`)}${label}${protectTag("</a>")}`;
    });

    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    html = html.replace(/_([^_]+)_/g, "<em>$1</em>");

    html = html.replace(/\u0001(\d+)\u0001/g, (_match, index) => literals[Number(index)]);
    html = html.replace(/\u0002(\d+)\u0002/g, (_match, index) => tags[Number(index)]);
    return html.replace(/\u0000(\d+)\u0000/g, (_match, index) => codeSpans[Number(index)]);
  }

  const CALLOUT_TYPES = {
    NOTE: "note",
    TIP: "tip",
    IMPORTANT: "important",
    WARNING: "warning",
    CAUTION: "caution",
  };

  const TASK_ITEM = /^\[([ xX])\]\s+(.+)$/;

  // GFM pipe tables. Cells are split on "|" after dropping one optional outer
  // pipe on each side, so both "| a | b |" and "a | b" describe the same row.
  function splitRow(line) {
    let text = String(line ?? "").trim();
    if (text.startsWith("|")) {
      text = text.slice(1);
    }
    if (text.endsWith("|")) {
      text = text.slice(0, -1);
    }
    return text.split("|").map((cell) => cell.trim());
  }

  // A delimiter row is the only thing that turns pipes into a table. The
  // returned alignments are a fixed allowlist, never taken from the input.
  function parseDelimiter(line) {
    const cells = splitRow(line);
    if (cells.length === 0) {
      return null;
    }

    const aligns = [];
    for (const cell of cells) {
      const match = cell.match(/^(:?)(-{3,})(:?)$/);
      if (!match) {
        return null;
      }
      const [, lead, , trail] = match;
      if (lead && trail) {
        aligns.push("center");
      } else if (trail) {
        aligns.push("right");
      } else if (lead) {
        aligns.push("left");
      } else {
        aligns.push(null);
      }
    }
    return aligns;
  }

  function tableStart(lines, index) {
    const header = lines[index];
    if (!header || !header.includes("|")) {
      return null;
    }
    if (/^(#{1,6})\s+|^>|^\s*[-*+]\s+|^\s*\d+\.\s+/.test(header)) {
      return null;
    }
    const aligns = parseDelimiter(lines[index + 1]);
    if (!aligns) {
      return null;
    }
    const cells = splitRow(header);
    if (cells.length !== aligns.length) {
      return null;
    }
    return { cells, aligns };
  }

  function tableRow(line) {
    if (typeof line !== "string" || !line.includes("|")) {
      return false;
    }
    if (/^\s*$/.test(line)) {
      return false;
    }
    return !(
      /^```/.test(line) ||
      /^(#{1,6})\s+/.test(line) ||
      /^>/.test(line) ||
      /^\s*[-*+]\s+/.test(line) ||
      /^\s*\d+\.\s+/.test(line) ||
      /^\s*(?:---+|\*\*\*+)\s*$/.test(line)
    );
  }

  function renderTable({ cells, aligns }, rows) {
    const cell = (tag, text, index) => {
      const align = aligns[index];
      const className = align ? ` class="align-${align}"` : "";
      return `<${tag}${className}>${renderInline(text)}</${tag}>`;
    };

    const html = [
      "<table>",
      "<thead>",
      `<tr>${cells.map((text, index) => cell("th", text, index)).join("")}</tr>`,
      "</thead>",
    ];
    if (rows.length > 0) {
      html.push("<tbody>");
      for (const row of rows) {
        html.push(`<tr>${cells.map((_, index) => cell("td", row[index] ?? "", index)).join("")}</tr>`);
      }
      html.push("</tbody>");
    }
    html.push("</table>");
    return html.join("\n");
  }

  // Consecutive ">" lines are one blockquote, and a blank ">" starts a new
  // paragraph. Grouping is what lets a callout carry a body at all. A quote
  // made only of blank lines keeps the empty paragraph it rendered before.
  function quoteParagraphs(parts) {
    const groups = [];
    let current = [];

    for (const part of parts) {
      if (part.trim() === "") {
        if (current.length > 0) {
          groups.push(current.join(" "));
          current = [];
        }
        continue;
      }
      current.push(part.trim());
    }
    if (current.length > 0) {
      groups.push(current.join(" "));
    }
    if (groups.length === 0 && parts.length > 0) {
      groups.push("");
    }

    return groups.map((text) => `<p>${renderInline(text)}</p>`).join("");
  }

  function renderQuote(parts) {
    const [first, ...rest] = parts;
    const callout = String(first ?? "").match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i);

    if (callout) {
      const type = callout[1].toUpperCase();
      const title = type[0] + type.slice(1).toLowerCase();
      return (
        `<blockquote class="callout callout-${CALLOUT_TYPES[type]}">` +
        `<p class="callout-title">${title}</p>${quoteParagraphs(rest)}</blockquote>`
      );
    }

    return `<blockquote>${quoteParagraphs(parts)}</blockquote>`;
  }

  function renderMarkdown(markdown) {
    const lines = String(markdown ?? "")
      .replace(/\r\n?/g, "\n")
      .split("\n");
    const blocks = [];
    let paragraph = [];
    let list = null;
    let inFence = false;
    let fenceLanguage = "";
    let fenceLines = [];

    const flushParagraph = () => {
      if (paragraph.length > 0) {
        blocks.push(`<p>${renderInline(paragraph.join(" "))}</p>`);
        paragraph = [];
      }
    };

    const flushList = () => {
      if (list) {
        const items = list.items
          .map((item) => {
            if (!item.task) {
              return `<li>${renderInline(item.text)}</li>`;
            }
            const checked = item.checked ? " checked" : "";
            return (
              `<li class="task-item"><label>` +
              `<input type="checkbox" disabled${checked}> ${renderInline(item.text)}` +
              `</label></li>`
            );
          })
          .join("");
        blocks.push(`<${list.type}>${items}</${list.type}>`);
        list = null;
      }
    };

    let index = 0;
    while (index < lines.length) {
      const line = lines[index];
      const fence = line.match(/^```(\w*)\s*$/);

      if (inFence) {
        if (fence) {
          const className = fenceLanguage ? ` class="language-${fenceLanguage}"` : "";
          blocks.push(
            `<pre><code${className}>${escapeHtml(fenceLines.join("\n"))}</code></pre>`,
          );
          inFence = false;
          fenceLanguage = "";
          fenceLines = [];
        } else {
          fenceLines.push(line);
        }
        index += 1;
        continue;
      }

      if (fence) {
        flushParagraph();
        flushList();
        inFence = true;
        fenceLanguage = fence[1];
        index += 1;
        continue;
      }

      if (/^\s*$/.test(line)) {
        flushParagraph();
        flushList();
        index += 1;
        continue;
      }

      const table = tableStart(lines, index);
      if (table) {
        flushParagraph();
        flushList();
        const rows = [];
        let cursor = index + 2;
        while (cursor < lines.length && tableRow(lines[cursor])) {
          rows.push(splitRow(lines[cursor]));
          cursor += 1;
        }
        blocks.push(renderTable(table, rows));
        index = cursor;
        continue;
      }

      const heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        flushParagraph();
        flushList();
        const level = heading[1].length;
        blocks.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
        index += 1;
        continue;
      }

      if (/^\s*(?:---+|\*\*\*+)\s*$/.test(line)) {
        flushParagraph();
        flushList();
        blocks.push("<hr>");
        index += 1;
        continue;
      }

      if (/^>/.test(line)) {
        flushParagraph();
        flushList();
        const parts = [];
        while (index < lines.length) {
          const next = lines[index].match(/^>\s?(.*)$/);
          if (!next) {
            break;
          }
          parts.push(next[1]);
          index += 1;
        }
        blocks.push(renderQuote(parts));
        continue;
      }

      const unordered = line.match(/^\s*[-*+]\s+(.*)$/);
      const ordered = line.match(/^\s*\d+\.\s+(.*)$/);
      if (unordered || ordered) {
        flushParagraph();
        const type = unordered ? "ul" : "ol";
        if (!list || list.type !== type) {
          flushList();
          list = { type, items: [] };
        }
        const content = (unordered ?? ordered)[1];
        const task = unordered ? content.match(TASK_ITEM) : null;
        if (task) {
          list.items.push({
            task: true,
            checked: task[1].toLowerCase() === "x",
            text: task[2],
          });
        } else {
          list.items.push({ text: content });
        }
        index += 1;
        continue;
      }

      flushList();
      paragraph.push(line.trim());
      index += 1;
    }

    if (inFence) {
      blocks.push(`<pre><code>${escapeHtml(fenceLines.join("\n"))}</code></pre>`);
    }
    flushParagraph();
    flushList();

    return blocks.join("\n");
  }

  const api = { escapeHtml, renderMarkdown };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.markdown = api;
  }
})(typeof window !== "undefined" ? window : undefined);

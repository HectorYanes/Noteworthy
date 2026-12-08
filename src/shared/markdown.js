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
        const items = list.items.map((item) => `<li>${renderInline(item)}</li>`).join("");
        blocks.push(`<${list.type}>${items}</${list.type}>`);
        list = null;
      }
    };

    for (const line of lines) {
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
        continue;
      }

      if (fence) {
        flushParagraph();
        flushList();
        inFence = true;
        fenceLanguage = fence[1];
        continue;
      }

      if (/^\s*$/.test(line)) {
        flushParagraph();
        flushList();
        continue;
      }

      const heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        flushParagraph();
        flushList();
        const level = heading[1].length;
        blocks.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
        continue;
      }

      if (/^\s*(?:---+|\*\*\*+)\s*$/.test(line)) {
        flushParagraph();
        flushList();
        blocks.push("<hr>");
        continue;
      }

      const quote = line.match(/^>\s?(.*)$/);
      if (quote) {
        flushParagraph();
        flushList();
        blocks.push(`<blockquote><p>${renderInline(quote[1])}</p></blockquote>`);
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
        list.items.push((unordered ?? ordered)[1]);
        continue;
      }

      flushList();
      paragraph.push(line.trim());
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

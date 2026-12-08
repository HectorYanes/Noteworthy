const IMAGE_PATTERN = /!\[([^\]]*)\]\(([^)\s]+)\)/g;

const CONTENT_TYPES = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  svg: "image/svg+xml",
  heic: "image/heic",
  heif: "image/heif",
};

function isRelativeSource(source) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(source)) {
    return false;
  }
  const normalized = source.replace(/\\/g, "/");
  if (normalized.startsWith("/")) {
    return false;
  }
  return !normalized.split("/").includes("..");
}

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/;
const INLINE_CODE = /(`+)[^`]*?\1/g;

function codeRanges(body) {
  const text = String(body ?? "");
  const ranges = [];
  let open = null;
  let openStart = 0;
  let offset = 0;

  for (const line of text.split("\n")) {
    const lineStart = offset;
    const lineEnd = lineStart + line.length;
    offset = lineEnd + 1;

    const marker = line.match(FENCE_OPEN);
    if (open) {
      if (marker && marker[1][0] === open[0] && marker[1].length >= open.length) {
        ranges.push([openStart, lineEnd]);
        open = null;
      }
      continue;
    }
    if (marker) {
      open = marker[1];
      openStart = lineStart;
      continue;
    }
    for (const match of line.matchAll(INLINE_CODE)) {
      ranges.push([lineStart + match.index, lineStart + match.index + match[0].length]);
    }
  }

  if (open) {
    ranges.push([openStart, text.length]);
  }
  return ranges;
}

function insideCode(index, ranges) {
  return ranges.some(([start, end]) => index >= start && index < end);
}

function extensionOf(source) {
  const clean = source.split(/[?#]/)[0];
  const match = clean.match(/\.([A-Za-z0-9]+)$/);
  return match ? match[1].toLowerCase() : "";
}

function contentTypeForSource(source) {
  return CONTENT_TYPES[extensionOf(source)];
}

function imageSources(body) {
  const text = String(body ?? "");
  const ranges = codeRanges(text);
  const found = [];
  for (const match of text.matchAll(IMAGE_PATTERN)) {
    if (insideCode(match.index, ranges)) {
      continue;
    }
    const source = match[2];
    if (isRelativeSource(source) && !found.includes(source)) {
      found.push(source);
    }
  }
  return found;
}

function applyImageUrls(body, urls) {
  const text = String(body ?? "");
  const ranges = codeRanges(text);
  return text.replace(IMAGE_PATTERN, (match, alt, source, offset) => {
    if (insideCode(offset, ranges)) {
      return match;
    }
    const url = urls.get(source);
    return url ? `![${alt}](${url})` : match;
  });
}

module.exports = {
  applyImageUrls,
  codeRanges,
  contentTypeForSource,
  imageSources,
  isRelativeSource,
};

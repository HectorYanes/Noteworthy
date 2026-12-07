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
  if (/^https:\/\//i.test(source)) {
    return false;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(source)) {
    return false;
  }
  return true;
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
  const found = [];
  for (const match of String(body ?? "").matchAll(IMAGE_PATTERN)) {
    const source = match[2];
    if (isRelativeSource(source) && !found.includes(source)) {
      found.push(source);
    }
  }
  return found;
}

function applyImageUrls(body, urls) {
  const lookup = urls instanceof Map ? (source) => urls.get(source) : (source) => urls[source];
  return String(body ?? "").replace(IMAGE_PATTERN, (match, alt, source) => {
    const url = lookup(source);
    return url ? `![${alt}](${url})` : match;
  });
}

module.exports = { applyImageUrls, contentTypeForSource, imageSources, isRelativeSource };

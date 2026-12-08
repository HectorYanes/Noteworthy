const assert = require("node:assert/strict");
const test = require("node:test");

const {
  applyImageUrls,
  contentTypeForSource,
  imageSources,
} = require("../../src/files/attachment-import");

const FILE_URL = "noteworthy-file:///file:8f2c7a1e-4b3d-4c5a-9e6f-1a2b3c4d5e6f";

test("refuses sources that are absolute or climb out of the folder", () => {
  const body = [
    "![abs](/etc/private.png)",
    "![up](../../private.png)",
    "![win](..\\..\\private.png)",
    "![drive](C:\\pics\\private.png)",
    "![ok](pics/private.png)",
  ].join("\n");

  assert.deepEqual(imageSources(body), ["pics/private.png"]);
});

test("collects only relative sources, once each", () => {
  const body = [
    "![cat](cat.png)",
    "![same](cat.png)",
    "![remote](https://example.com/x.png)",
    `![stored](${FILE_URL})`,
    "![data](data:image/png;base64,AAAA)",
    "![absolute](file:///etc/passwd)",
  ].join("\n");

  assert.deepEqual(imageSources(body), ["cat.png"]);
  assert.deepEqual(imageSources(""), []);
  assert.deepEqual(imageSources(undefined), []);
});

test("maps extensions to the allowed image types", () => {
  assert.equal(contentTypeForSource("cat.png"), "image/png");
  assert.equal(contentTypeForSource("cat.PNG"), "image/png");
  assert.equal(contentTypeForSource("dir/cat.jpg"), "image/jpeg");
  assert.equal(contentTypeForSource("cat.jpeg"), "image/jpeg");
  assert.equal(contentTypeForSource("cat.gif"), "image/gif");
  assert.equal(contentTypeForSource("cat.svg"), "image/svg+xml");
  assert.equal(contentTypeForSource("cat.heic"), "image/heic");
  assert.equal(contentTypeForSource("cat.heif"), "image/heif");
  assert.equal(contentTypeForSource("cat.webp"), undefined);
  assert.equal(contentTypeForSource("cat"), undefined);
});

test("rewrites only the sources it resolved", () => {
  const body = "![cat](cat.png)\n![gone](gone.png)\n![remote](https://example.com/x.png)";
  const rewritten = applyImageUrls(body, new Map([["cat.png", FILE_URL]]));

  assert.equal(
    rewritten,
    `![cat](${FILE_URL})\n![gone](gone.png)\n![remote](https://example.com/x.png)`,
  );
  assert.equal(applyImageUrls("no images here", new Map()), "no images here");
});

test("leaves image syntax inside code alone", () => {
  const fenced = "Docs:\n\n```md\n![sample](cat.png)\n```\n";
  assert.deepEqual(imageSources(fenced), []);
  assert.equal(applyImageUrls(fenced, new Map([["cat.png", FILE_URL]])), fenced);

  const tildes = "~~~\n![sample](cat.png)\n~~~\n";
  assert.deepEqual(imageSources(tildes), []);

  const inline = "Use `![sample](cat.png)` like this";
  assert.deepEqual(imageSources(inline), []);
  assert.equal(applyImageUrls(inline, new Map([["cat.png", FILE_URL]])), inline);

  const unclosed = "```\n![sample](cat.png)\n";
  assert.deepEqual(imageSources(unclosed), []);
});

test("still finds the images that sit outside code", () => {
  const body = "```\n![doc](doc.png)\n```\n![real](cat.png)\n";
  assert.deepEqual(imageSources(body), ["cat.png"]);
  assert.equal(
    applyImageUrls(body, new Map([["cat.png", FILE_URL]])),
    `\`\`\`\n![doc](doc.png)\n\`\`\`\n![real](${FILE_URL})\n`,
  );
});

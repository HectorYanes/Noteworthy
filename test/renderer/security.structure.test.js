const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(ROOT, "src", "app", "renderer.html"), "utf8");

function csp() {
  const match = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  assert.ok(match, "renderer.html declares a Content-Security-Policy");
  return match[1];
}

function directive(name) {
  const found = csp()
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name} `));
  assert.ok(found, `the policy declares ${name}`);
  return found.slice(name.length).trim();
}

test("scripts come only from the document itself", () => {
  const script = directive("script-src");
  assert.match(script, /'self'/);
  assert.doesNotMatch(script, /unsafe-inline/);
  assert.doesNotMatch(script, /unsafe-eval/);
});

test("images allow the attachment scheme and https, nothing broader", () => {
  const images = directive("img-src");
  assert.match(images, /noteworthy-file:/);
  assert.match(images, /https:/);
  assert.doesNotMatch(images, /\bdata:/);
});

test("every script tag loads a file", () => {
  const tags = html.match(/<script[^>]*>/g) ?? [];
  assert.ok(tags.length > 0, "renderer.html loads scripts");
  for (const tag of tags) {
    assert.match(tag, /\ssrc="/, `script tag loads a file: ${tag}`);
  }
});

test("no inline event handler or javascript url sneaks past script-src", () => {
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /javascript:/i);
});

test("the theme bootstrap is a file, so no inline script is blocked", () => {
  assert.doesNotMatch(html, /<script>\s/, "no inline script survives the policy");
  assert.match(html, /<script src="\.\.\/theme\/theme\.boot\.js"><\/script>/);
  const boot = path.join(ROOT, "src", "theme", "theme.boot.js");
  assert.ok(fs.existsSync(boot), "theme.boot.js exists");
  assert.match(fs.readFileSync(boot, "utf8"), /documentElement\.dataset\.theme/);
});

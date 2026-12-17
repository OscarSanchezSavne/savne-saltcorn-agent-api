"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const docs = path.join(root, "docs");

test("public agent resources match the canonical contract and skill", () => {
  for (const filename of ["openapi.json", "SKILL.md"]) {
    assert.deepEqual(fs.readFileSync(path.join(docs, filename)), fs.readFileSync(path.join(root, filename)), `${filename} is out of date`);
  }
});

test("site-local assets and machine-readable entry points are present", () => {
  for (const filename of ["index.html", "api-reference.html", "llms.txt", ".nojekyll"]) {
    assert.ok(fs.existsSync(path.join(docs, filename)), filename);
  }
  for (const page of ["index.html", "api-reference.html"]) {
    const html = fs.readFileSync(path.join(docs, page), "utf8");
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
    for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const target = match[1];
      if (target.startsWith("#")) assert.ok(ids.has(target.slice(1)), `${page}: missing ${target}`);
      else if (!/^(?:https?:|mailto:|\/\/)/.test(target)) assert.ok(fs.existsSync(path.resolve(docs, target)), `${page}: missing ${target}`);
    }
  }
});

test("public text does not contain the private instance address", () => {
  const privateAddress = ["10", "0", "100", "4"].join(".");
  for (const name of ["index.html", "api-reference.html", "llms.txt", "openapi.json", "SKILL.md"]) {
    assert.ok(!fs.readFileSync(path.join(docs, name), "utf8").includes(privateAddress), name);
  }
});

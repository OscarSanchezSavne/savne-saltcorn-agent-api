"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const plugin = require("../index");
const contract = require("../openapi.json");
const pkg = require("../package.json");

test("registered routes and OpenAPI operations match", () => {
  const routes = new Set(plugin.routes.map(({ method, url }) => `${method.toUpperCase()} ${url}`));
  const documented = new Set(Object.entries(contract.paths).flatMap(([url, methods]) =>
    Object.keys(methods).filter((method) => ["get", "post", "put", "patch", "delete"].includes(method))
      .map((method) => `${method.toUpperCase()} ${url}`)));
  assert.deepEqual([...routes].sort(), [...documented].sort());
  assert.equal(pkg.version, "3.0.2");
  assert.equal(contract.info.version, pkg.version);
});

test("OpenAPI has unique operation IDs and all local references resolve", () => {
  const ids = Object.values(contract.paths).flatMap((methods) => Object.values(methods).map((operation) => operation.operationId));
  assert.ok(ids.every((id) => typeof id === "string" && id.length));
  assert.equal(new Set(ids).size, ids.length);
  const visit = (value) => {
    if (!value || typeof value !== "object") return;
    if (typeof value.$ref === "string" && value.$ref.startsWith("#/")) {
      const path = value.$ref.slice(2).split("/").map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"));
      let target = contract;
      for (const key of path) {
        assert.ok(target && Object.hasOwn(target, key), `Unresolved reference: ${value.$ref}`);
        target = target[key];
      }
    }
    Object.values(value).forEach(visit);
  };
  visit(contract);
});

test("new endpoints reject unauthenticated requests before invoking their handlers", async () => {
  for (const suffix of ["manifest", "rows/query", "modules/plan", "modules/apply", "modules/inspect", "views/update", "pages/update"]) {
    const route = plugin.routes.find((candidate) => candidate.url === `/savne-saltcorn-agent-api/${suffix}`);
    assert.ok(route, suffix);
    const response = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return body; },
    };
    await route.callback({ headers: {}, body: {} }, response);
    assert.equal(response.statusCode, 401, suffix);
  }
});

test("the separate profile settings routes have been removed", () => {
  assert.ok(plugin.routes.every((route) => route.url !== "/savne-saltcorn-agent-api/profiles"));
});

"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const originalLoad = Module._load;
const pageWrites = [];
const queryCalls = [];
let minRole = 10;
const models = {
  "@saltcorn/data/models/user": {
    findByApiToken: async (token) => token === "admin" ? { id: 7, role_id: 1 } : token === "staff" ? { id: 8, role_id: 5 } : null,
  },
  "@saltcorn/data/models/table": {
    findOne: ({ name }) => name === "orders" ? {
      id: 12, name: "orders", pk_name: "id", min_role_read: minRole, fields: [{ name: "id" }, { name: "status" }],
      getRows: async (where, options) => { queryCalls.push({ where, options }); return [{ id: 1, status: "open" }]; },
    } : null,
  },
  "@saltcorn/data/models/page": {
    findOne: ({ name }) => name === "orders" ? { id: 10, name, title: "Orders" } : null,
    update: async (...args) => pageWrites.push(args),
  },
  "@saltcorn/data/db/state": { getState: () => ({ refresh_pages: async () => {} }) },
};
Module._load = function (request, parent, isMain) {
  if (Object.hasOwn(models, request)) return models[request];
  return originalLoad.call(this, request, parent, isMain);
};
const plugin = require("../index");

const invoke = async (suffix, token, body) => {
  const route = plugin.routes.find((entry) => entry.url === `/savne-saltcorn-agent-api/${suffix}`);
  const response = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.data = data; return data; },
  };
  await route.callback({ headers: { authorization: `Bearer ${token}` }, body }, response);
  return response;
};

test("user with Saltcorn read permission can query without a separate profile", async () => {
  const result = await invoke("rows/query", "staff", { table: "orders", filters: [{ field: "status", value: "open" }] });
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.data.rows, [{ id: 1, status: "open" }]);
  assert.equal(queryCalls.at(-1).options.forUser.id, 8);
  assert.equal(queryCalls.at(-1).where.status, "open");
  const manifest = await invoke("manifest", "staff", {});
  assert.equal(manifest.statusCode, 200);
  assert.equal(manifest.data.authentication.access, "saltcorn_table_read");
  assert.ok(manifest.data.commands.every((command) => !command.destructive));
});

test("Saltcorn table permissions and the admin-only write boundary are enforced", async () => {
  minRole = 1;
  const before = queryCalls.length;
  assert.equal((await invoke("rows/query", "staff", { table: "orders" })).statusCode, 403);
  assert.equal(queryCalls.length, before);
  assert.equal((await invoke("modules/apply", "staff", {})).statusCode, 403);
  assert.equal((await invoke("pages/update", "staff", { name: "orders", changes: { title: "Ventas" }, dry_run: false })).statusCode, 403);
  const preview = await invoke("pages/update", "admin", { name: "orders", changes: { title: "Ventas" } });
  assert.equal(preview.statusCode, 200);
  assert.equal(preview.data.dry_run, true);
  assert.deepEqual(pageWrites, []);
  const applied = await invoke("pages/update", "admin", { name: "orders", changes: { title: "Ventas" }, dry_run: false });
  assert.equal(applied.statusCode, 200);
  assert.deepEqual(pageWrites, [[10, { title: "Ventas" }]]);
});

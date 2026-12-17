"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createUpdater } = require("../lib/update");

const fixture = () => {
  const calls = [];
  const page = { id: 9, name: "sales", title: "Sales", layout: { type: "blank" }, min_role: 1 };
  const view = { id: 11, name: "sales_list", configuration: { old: true }, attributes: {}, min_role: 1 };
  const models = {
    "@saltcorn/data/models/page": {
      findOne: ({ name }) => name === page.name ? page : null,
      update: async (...args) => calls.push(["page", ...args]),
    },
    "@saltcorn/data/models/view": {
      findOne: ({ name }) => name === view.name ? view : null,
      update: async (...args) => calls.push(["view", ...args]),
    },
    "@saltcorn/data/db/state": {
      getState: () => ({ refresh_pages: async () => {}, refresh_views: async () => {} }),
    },
  };
  return { update: createUpdater((name) => models[name]), calls };
};

test("page updates default to preview and preserve unspecified fields", async () => {
  const { update, calls } = fixture();
  const result = await update("page", { name: "sales", changes: { title: "Ventas" } });
  assert.equal(result.dry_run, true);
  assert.deepEqual(result.before, { title: "Sales" });
  assert.deepEqual(result.changes, { title: "Ventas" });
  assert.deepEqual(calls, []);
});

test("page and view execution send only the explicitly requested changes", async () => {
  const { update, calls } = fixture();
  await update("page", { name: "sales", changes: { title: "Ventas" }, dry_run: false });
  await update("view", { name: "sales_list", changes: { configuration: { test: true } }, dry_run: false });
  assert.deepEqual(calls, [["page", 9, { title: "Ventas" }], ["view", { configuration: { test: true } }, 11]]);
});

test("rejects unknown resources, unsupported fields and malformed roles before update", async () => {
  const { update, calls } = fixture();
  await assert.rejects(update("page", { name: "missing", changes: { title: "x" } }), /not found/);
  await assert.rejects(update("page", { name: "sales", changes: { name: "other" } }), /Unsupported/);
  await assert.rejects(update("view", { name: "sales_list", changes: { min_role: "1" } }), /Invalid/);
  await assert.rejects(update("page", { name: "sales", changes: {} }), /non-empty/);
  assert.deepEqual(calls, []);
});

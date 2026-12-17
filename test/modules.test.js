"use strict";

const assert = require("assert");
const { buildModulePlan, inspectModule } = require("../lib/modules");

const inventory = {
  capabilities: { tables: true, views: true, pages: true },
  tables: [{ name: "customers", fields: [{ name: "email", type: "String" }] }],
  views: [{ name: "Customers", table_name: "customers" }],
  pages: [{ name: "customers_page", title: "Customers" }],
};

const plan = buildModulePlan({
  name: "Sales",
  tables: [
    { name: "orders", fields: [{ name: "customer_id", type: "Key", references: "customers" }] },
    { name: "customers", fields: [{ name: "phone", type: "String" }] },
  ],
  views: [
    { name: "Orders", table: "orders", viewtemplate: "List" },
    { name: "Customers", action: "update", configuration: { columns: [] } },
  ],
  pages: [{ name: "orders_page", title: "Orders", views: ["Orders"] }, { name: "customers_page", action: "update", changes: { title: "Clientes" } }],
}, inventory);
assert.strictEqual(plan.executable, false);
assert.deepStrictEqual(plan.steps.map((step) => step.action), ["create_table", "add_field", "add_field", "create_view", "update_view", "create_page", "update_page"]);
assert.ok(plan.steps.every((step) => step.body.dry_run === true));
assert.strictEqual(plan.steps[4].endpoint, "/savne-saltcorn-agent-api/views/update");
assert.deepStrictEqual(plan.steps[4].body, { name: "Customers", changes: { configuration: { columns: [] } }, dry_run: true });
assert.deepStrictEqual(plan.steps[5].body, { name: "orders_page", title: "Orders", views: ["Orders"], dry_run: true });
assert.strictEqual(plan.steps[6].endpoint, "/savne-saltcorn-agent-api/pages/update");
assert.deepStrictEqual(plan.steps[6].body, { name: "customers_page", changes: { title: "Clientes" }, dry_run: true });
assert.deepStrictEqual(plan.conflicts, []);

const conflictPlan = buildModulePlan({
  name: "Sales",
  tables: [{ name: "customers", fields: [
    { name: "email", type: "String" },
    { name: "ref", type: "Key", references: "missing" },
  ] }],
  views: [
    { name: "Customers", table: "customers", viewtemplate: "List" },
    { name: "Missing", table: "customers", viewtemplate: "List", action: "update" },
  ],
  pages: [{ name: "customers_page" }, { name: "new_page", views: ["Missing"] }, { name: "missing_page", action: "update", changes: { title: "X" } }],
}, inventory);
assert.strictEqual(conflictPlan.conflicts.length, 7);
assert.deepStrictEqual(conflictPlan.steps, []);

assert.throws(() => buildModulePlan({ name: "x", tables: [{ name: "users" }] }, inventory), /users table/);
assert.throws(() => buildModulePlan({ name: "x", tables: [{ name: "_internal" }] }, inventory), /must start with a letter/);
assert.throws(() => buildModulePlan({ name: "x", tables: [{ name: "a" }, { name: "A" }] }, inventory), /duplicate table/);
assert.throws(() => buildModulePlan({ name: "x", pages: [{ name: "p", action: "update", changes: { name: "unsafe" } }] }, inventory), /unsupported field/);
assert.throws(() => buildModulePlan({ name: "x", pages: [{ name: "p", action: "update", changes: { min_role: 0 } }] }, inventory), /invalid value/);
assert.throws(() => buildModulePlan({ name: "x", tables: Array.from({ length: 6 }, (_, i) => ({ name: `table_${i}`, fields: Array.from({ length: 100 }, (_, j) => ({ name: `field_${j}`, type: "String" })) })) }, inventory), /at most 500 fields in total/);
assert.throws(() => buildModulePlan({ name: "x" }, { capabilities: {} }), /inventory unavailable/);

inspectModule({ name: "Sales", tables: ["customers", "orders"], views: ["Customers"], pages: ["customers_page"] }, inventory)
  .then((result) => {
    assert.strictEqual(result.resources.tables[0].name, "customers");
    assert.deepStrictEqual(result.resources.tables[1], { name: "orders", missing: true });
    assert.strictEqual(result.resources.pages[0].title, "Customers");
    console.log("module planner tests passed");
  })
  .catch((error) => { console.error(error); process.exitCode = 1; });

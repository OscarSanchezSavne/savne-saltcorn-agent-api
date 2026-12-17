"use strict";

const assert = require("assert");
const { queryRows } = require("../lib/query");

const run = async () => {
  const calls = [];
  const table = {
    name: "orders",
    pk_name: "id",
    min_role_read: 10,
    fields: [{ name: "id" }, { name: "status" }, { name: "total" }, { name: "password_hash" }],
    getRows: async (where, options) => {
      calls.push({ where, options });
      return [
        { id: 1, status: "open", total: 25, password_hash: "secret" },
        { id: 2, status: "open", total: 30, password_hash: "secret" },
      ];
    },
  };
  const Table = { findOne: ({ name }) => name === "orders" ? table : null };
  const admin = { id: 12, role_id: 1 };
  const dependencies = { Table };
  const result = await queryRows({
    table: "orders", fields: ["id", "status"],
    filters: [{ field: "status", op: "eq", value: "open' OR 1=1 --" }, { field: "total", op: "gte", value: 20 }],
    order_by: "total", order_desc: true, limit: 1, offset: 3,
  }, admin, dependencies);
  assert.deepStrictEqual(result.rows, [{ id: 1, status: "open" }]);
  assert.strictEqual(result.has_more, true);
  assert.strictEqual(result.next_offset, 4);
  assert.strictEqual(calls[0].where.status, "open' OR 1=1 --");
  assert.deepStrictEqual(calls[0].where.total, { gt: 20, equal: true });
  assert.deepStrictEqual(calls[0].options, { fields: ["id", "status"], limit: 2, offset: 3, orderBy: "total", orderDesc: true, forUser: admin });

  const fails = async (body, user = admin, code = 400) => assert.rejects(queryRows(body, user, dependencies), (e) => e.status === code);
  await fails({ table: "users" }, admin, 403);
  await fails({ table: "_sc_users" });
  await fails({ table: "orders;DROP" });
  await fails({ table: "missing" }, admin, 404);
  await fails({ table: "orders", fields: ["password_hash"] });
  await fails({ table: "orders", fields: ["id", "id"] });
  await fails({ table: "orders", order_by: "id desc; drop" });
  await fails({ table: "orders", filters: [{ field: "status", op: "eq", value: { sql: "NOW()" } }] });
  await fails({ table: "orders", filters: [{ field: "status", op: "in", value: [] }] });
  await fails({ table: "orders", filters: [{ field: "status", op: "raw", value: "x" }] });
  await fails({ table: "orders", filters: [{ field: "status", value: "x" }, { field: "status", value: "y" }] });
  await fails({ table: "orders", limit: 0 });
  await fails({ table: "orders", limit: 101 });
  await fails({ table: "orders", offset: -1 });
  await fails({ table: "orders", order_desc: "false" });
  await fails({ table: "orders", sql: "select 1" });
  await fails({ table: "orders" }, null, 403);
  await fails({ table: "orders" }, { role_id: 20 }, 403);
  const staff = { id: 99, role_id: 5 };
  table.min_role_read = 1;
  table.ownership_formula = "owner_id === user.id";
  let joinedOptions;
  table.getJoinedRows = async (options) => {
    joinedOptions = options;
    // Saltcorn applies the ownership formula before returning rows.
    return [{ id: 3, status: "owned", total: 15, password_hash: "secret" }];
  };
  const owned = await queryRows({ table: "orders", fields: ["id", "status"] }, staff, dependencies);
  assert.deepStrictEqual(owned.rows, [{ id: 3, status: "owned" }]);
  assert.strictEqual(joinedOptions.forUser, staff);
  assert.ok(!Object.hasOwn(joinedOptions, "fields"));
  await queryRows({ table: "orders", fields: ["id"] }, { id: 99, roleId: 5 }, dependencies);
  assert.strictEqual(joinedOptions.forUser.role_id, 5);
  table.min_role_read = undefined;
  await fails({ table: "orders" }, staff, 403);
  table.min_role_read = 1;
  delete table.getJoinedRows;
  await fails({ table: "orders" }, staff, 403);
  delete table.ownership_formula;
  table.min_role_read = 10;
  const callsBeforeExternal = calls.length;
  table.external = true;
  await fails({ table: "orders" }, admin, 403);
  table.external = false;
  table.provider_name = "custom-provider";
  await fails({ table: "orders" }, admin, 403);
  delete table.provider_name;
  assert.strictEqual(calls.length, callsBeforeExternal);
  const defaultFields = await queryRows({ table: "orders" }, admin, dependencies);
  assert.deepStrictEqual(defaultFields.fields, ["id", "status", "total"]);
  assert.ok(!("password_hash" in defaultFields.rows[0]));
  assert.strictEqual(defaultFields.has_more, false);
};

module.exports = run;
if (require.main === module) run().then(() => console.log("query tests passed"), (e) => { console.error(e); process.exitCode = 1; });

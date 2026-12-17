"use strict";

// This endpoint intentionally accepts a small query language, not Saltcorn's
// complete where-expression syntax (which includes SQL-bearing constructs).
const { optionalRequire } = require("./state");

const NAME = /^[A-Za-z][A-Za-z0-9_]*$/;
const RESERVED = new Set(["and", "or", "not", "eq"]);
const SENSITIVE_TABLES = new Set(["users", "user", "roles", "role", "sessions", "session", "plugins", "plugin"]);
const SENSITIVE_FIELD = /(?:^|_)(?:password|passwd|pwd|token|secret|api_?key|private_?key|credential|salt|hash)(?:$|_)/i;
const SUPPORTED_OPS = new Set(["eq", "gt", "gte", "lt", "lte", "in", "contains"]);

const badRequest = (message, status = 400) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const name = (value, label) => {
  if (typeof value !== "string" || !NAME.test(value)) {
    throw badRequest(`${label} must be an identifier beginning with a letter`);
  }
  return value;
};

const boundedInteger = (value, fallback, min, max, label) => {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < min || value > max) {
    throw badRequest(`${label} must be an integer between ${min} and ${max}`);
  }
  return value;
};

const scalar = (value, label, allowNull = true) => {
  if (value === null && allowNull) return value;
  if (typeof value === "string" && value.length <= 4096) return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "boolean") return value;
  throw badRequest(`${label} must be a scalar value${allowNull ? " or null" : ""}`);
};

const roleIdOf = (user) => {
  const value = user?.role_id ?? user?.roleId;
  const role = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (!Number.isInteger(role) || role < 1) throw badRequest("An authenticated Saltcorn user is required", 403);
  return role;
};

const fieldReadable = (field, roleId) => {
  if (!field || typeof field.name !== "string" || !NAME.test(field.name) || SENSITIVE_FIELD.test(field.name)) return false;
  // Unstored calculated fields are not physical columns suitable for selection,
  // filtering or ordering via getRows; Saltcorn may calculate them afterwards.
  if (field.calculated && !field.stored) return false;
  const minimum = field.min_role_read ?? field.attributes?.min_role_read;
  return minimum == null || minimum === "" || (Number.isInteger(Number(minimum)) && roleId <= Number(minimum));
};

const findTable = async (Table, tableName) => {
  if (typeof Table.findOne === "function") {
    const found = await Table.findOne({ name: tableName });
    if (found) return found;
  }
  if (typeof Table.find === "function") {
    const found = await Table.find({ name: tableName });
    if (Array.isArray(found)) return found[0] || null;
  }
  return null;
};

/** Execute a bounded, read-only query through Saltcorn's registered Table model.
 * User input is restricted to primitive values and known fields; it is never SQL.
 * The optional dependency is for deterministic tests and is not read from requests.
 */
const queryRows = async (body, user, dependencies = {}) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw badRequest("A JSON object is required");
  const allowedKeys = new Set(["table", "fields", "filters", "limit", "offset", "order_by", "order_desc"]);
  for (const key of Object.keys(body)) if (!allowedKeys.has(key)) throw badRequest(`Unknown query property: ${key}`);
  const roleId = roleIdOf(user);
  const tableName = name(body.table, "table");
  if (SENSITIVE_TABLES.has(tableName.toLowerCase())) throw badRequest("This table cannot be queried", 403);
  const Table = dependencies.Table || optionalRequire("@saltcorn/data/models/table");
  if (!Table) throw badRequest("Saltcorn Table model is not available", 503);
  const table = await findTable(Table, tableName);
  if (!table || table.name !== tableName) throw badRequest(roleId === 1 ? "Table not found" : "The user cannot read this table", roleId === 1 ? 404 : 403);
  // Table.findOne also resolves in-memory external tables and registered table
  // providers. Their getRows is arbitrary provider code and need not enforce
  // filters or limits, so only query native database tables here.
  if (table.external || table.provider_name) throw badRequest("External or provider-backed tables cannot be queried", 403);
  const tableReadRole = Number(table.min_role_read);
  if (roleId !== 1 && (!Number.isInteger(tableReadRole) || tableReadRole < 1)) {
    throw badRequest("The user cannot read this table", 403);
  }
  const roleCanRead = Number.isInteger(tableReadRole) && roleId <= tableReadRole;
  const hasOwnership = !!user?.id && !!(table.ownership_field_id || table.ownership_formula);
  if (roleId !== 1 && !roleCanRead && !hasOwnership) {
    throw badRequest("The user cannot read this table", 403);
  }
  const ownershipOnly = roleId !== 1 && !roleCanRead && hasOwnership;
  if (ownershipOnly ? typeof table.getJoinedRows !== "function" : typeof table.getRows !== "function") {
    throw badRequest("Table does not support the required authorized row query", 403);
  }
  const tableFields = Array.isArray(table.fields) ? table.fields : await table.getFields?.();
  if (!Array.isArray(tableFields)) throw badRequest("Table fields are unavailable", 503);
  const available = new Set(tableFields.filter((field) => fieldReadable(field, roleId)).map((field) => field.name));
  const pk = table.pk_name || "id";
  if (NAME.test(pk) && !SENSITIVE_FIELD.test(pk) && !tableFields.some((field) => field.name === pk)) available.add(pk);
  const checkField = (field, label) => {
    name(field, label);
    if (!available.has(field)) throw badRequest(`${label} is not an available field`);
    return field;
  };
  let fields;
  if (body.fields === undefined) fields = [...available];
  else {
    if (!Array.isArray(body.fields) || body.fields.length === 0 || body.fields.length > 100) throw badRequest("fields must be a non-empty array of at most 100 fields");
    fields = body.fields.map((field) => checkField(field, "field"));
    if (new Set(fields).size !== fields.length) throw badRequest("fields must not contain duplicates");
  }
  if (!fields.length) throw badRequest("No readable fields are available", 403);
  const filters = body.filters === undefined ? [] : body.filters;
  if (!Array.isArray(filters) || filters.length > 20) throw badRequest("filters must be an array of at most 20 conditions");
  const where = Object.create(null);
  for (const filter of filters) {
    if (!filter || typeof filter !== "object" || Array.isArray(filter) || Object.keys(filter).some((k) => !["field", "op", "value"].includes(k))) throw badRequest("Each filter requires field, op, and value");
    const field = checkField(filter.field, "filter field");
    if (RESERVED.has(field.toLowerCase())) throw badRequest("This field name cannot be used in filters");
    if (Object.prototype.hasOwnProperty.call(where, field)) throw badRequest("Only one filter per field is supported");
    const op = filter.op || "eq";
    if (!SUPPORTED_OPS.has(op)) throw badRequest("Unsupported filter operator");
    if (op === "in") {
      if (!Array.isArray(filter.value) || filter.value.length === 0 || filter.value.length > 100) throw badRequest("in requires 1 to 100 scalar values");
      where[field] = { in: filter.value.map((v) => scalar(v, "filter value", false)) };
    } else if (op === "contains") {
      if (typeof filter.value !== "string" || filter.value.length > 4096) throw badRequest("contains requires a string");
      where[field] = { ilike: filter.value };
    } else {
      const value = scalar(filter.value, "filter value", op === "eq");
      where[field] = op === "eq" ? value : { [op === "gte" ? "gt" : op === "lte" ? "lt" : op]: value, ...(["gte", "lte"].includes(op) ? { equal: true } : {}) };
    }
  }
  const limit = boundedInteger(body.limit, 50, 1, 100, "limit");
  const offset = boundedInteger(body.offset, 0, 0, 100000, "offset");
  const orderBy = checkField(body.order_by === undefined ? pk : body.order_by, "order_by");
  if (body.order_desc !== undefined && typeof body.order_desc !== "boolean") throw badRequest("order_desc must be a boolean");
  // Match Saltcorn's own API when ownership rules grant row-level access:
  // getJoinedRows loads the data needed to evaluate ownership formulas. A
  // field-limited getRows call can otherwise evaluate an incomplete row.
  // Native Saltcorn row-ownership filtering reads forUser.role_id. Normalize
  // the accepted roleId alias so it cannot accidentally disable that filter.
  const forUser = user.role_id == null ? { ...user, role_id: roleId } : user;
  const options = { limit: limit + 1, offset, orderBy, orderDesc: body.order_desc === true, forUser };
  const rows = ownershipOnly
    ? await table.getJoinedRows({ where, ...options })
    : await table.getRows(where, { fields, ...options });
  if (!Array.isArray(rows)) throw badRequest("Saltcorn returned an invalid result", 502);
  const hasMore = rows.length > limit;
  const projected = rows.slice(0, limit).map((row) => Object.fromEntries(fields.filter((field) => Object.prototype.hasOwnProperty.call(row, field)).map((field) => [field, row[field]])));
  return { ok: true, table: tableName, fields, rows: projected, limit, offset, has_more: hasMore, next_offset: hasMore && offset + limit <= 100000 ? offset + limit : null };
};

module.exports = { queryRows };

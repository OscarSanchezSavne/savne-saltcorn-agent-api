# savne-saltcorn-agent-api

Administrative API plugin for operating Saltcorn safely from agents, scripts,
and automation tools.

Maintained by [Savne](https://savne.net). Support and security reports:
`info@savne.net`.

## Install From GitHub

In Saltcorn, open **Module store** -> **Add another plugin** and use:

```text
Nombre: savne-saltcorn-agent-api
Fuente: github
Ubicacion: OscarSanchezSavne/savne-saltcorn-agent-api
Version: main
```

For a fixed release, use:

```text
Nombre: savne-saltcorn-agent-api
Fuente: github
Ubicacion: OscarSanchezSavne/savne-saltcorn-agent-api
Version: v0.2.56
```

Do not put the full GitHub URL in `Nombre`. For Saltcorn's `github` source,
`Ubicacion` must be `owner/repository`.

## Documentation

After installing and restarting Saltcorn, open these authenticated endpoints with
a Saltcorn admin user API token:

```text
/savne-saltcorn-agent-api/docs
/savne-saltcorn-agent-api/openapi.json
```

The OpenAPI contract is also included in this repository as `openapi.json`.
Agent usage guidance is included as `SKILL.md`. The documentation routes are
not public. A logged-in administrator can access both in a browser; any
authenticated Saltcorn user can access the OpenAPI JSON using their user token.

A public documentation site is prepared in [`docs/`](docs/README.md) for
GitHub Pages. It includes a read-only API reference, `llms.txt`, and synchronized
copies of the OpenAPI contract and optional agent skill.

## Security

The plugin uses native Saltcorn user API tokens:

```http
Authorization: Bearer <saltcorn-user-api-token>
```

Administrative and write operations require an admin Saltcorn user token.
Non-admin users can query tables using their own Saltcorn permissions.
There is no fixed shared plugin token.

## Route Family

All plugin routes live under:

```text
/savne-saltcorn-agent-api/...
```

The plugin exposes operations for tables, fields, rows, relations, views, pages,
menus, Tabulator grids, Kanban boards, calendars, charts, attachments,
many-to-many relations, locale settings, and advanced form layouts.

## Version 3.0 discovery and module workflows

Start with the authenticated `GET /savne-saltcorn-agent-api/manifest` and
follow its OpenAPI link to discover commands, their request schemas and the
current authorization model. A separate skill file is optional: it provides
additional workflow guidance, not permissions. The plugin uses Saltcorn's own
table-read and row-ownership permissions; it does not maintain separate profiles.
Creating or editing modules remains restricted to administrators.

`POST /savne-saltcorn-agent-api/rows/query` reads registered application tables
through Saltcorn's table model, using bounded structured filters instead of raw
SQL. For example:

```json
{
  "table": "orders",
  "fields": ["id", "status"],
  "filters": [{ "field": "status", "op": "eq", "value": "open" }],
  "order_by": "id",
  "limit": 25
}
```

Available operators are `eq`, `gt`, `gte`, `lt`, `lte`, `in`, and `contains`.
Requests are limited to 100 results per page. Internal tables, the users table,
external/provider-backed tables, and fields with common credential names are excluded; this name-based filter is
not a classification system for all sensitive business data. A non-admin user
must have Saltcorn read permission, including ownership-based access where
configured. The endpoint does not accept SQL.
`contains` uses Saltcorn's case-insensitive SQL pattern matching, so `%` and `_`
act as wildcards. Offset pagination may repeat or skip rows if the data changes
or the requested sort field is not unique; use a unique field for stable order.

`POST /savne-saltcorn-agent-api/modules/plan` compares an explicit module
specification with the current inventory and returns preview steps and
conflicts. It does not execute changes or store a module definition.
It is a draft, not a guarantee that every generated step can be executed; a
step may depend on resources that do not exist until earlier steps are applied.
`POST /savne-saltcorn-agent-api/modules/inspect` inspects an explicitly named
set of resources; it does not determine or persist ownership of those resources.
Individual steps can be reviewed and applied through the existing endpoints, or
`POST /savne-saltcorn-agent-api/modules/apply` can regenerate and apply the
server-generated plan. This endpoint also defaults to preview; it executes only
when `dry_run` is false, the plan has no conflicts, and `expected_plan_hash`
matches the `plan_hash` returned by the reviewed preview. The hash detects
changes to generated steps, not concurrent edits to existing resource content.
Steps run sequentially
without automatic rollback: on failure, the response identifies completed and
failed steps so the instance can be inspected before retrying.

`POST /savne-saltcorn-agent-api/views/update` and `/pages/update` update only
explicitly supplied supported properties and default to `dry_run: true`. Object
properties such as view configuration or page layout replace the entire object,
so inspect the current resource and supply the complete desired value. These
endpoints do not rename resources or modify existing fields. Preview checks
request shape, not whether the resulting layout or configuration works; a
concurrent edit between preview and execution can also be overwritten.

"use strict";

/** Build discovery data for the caller's access level.
 *
 * The caller must authenticate before invoking this function. The command list
 * and capabilities are supplied by the same sources used by the HTTP routes,
 * so discovery does not maintain a second copy of those lists.
 */
const buildManifest = ({ pluginName, version, commands, capabilities, readOnlyUser = false }) => {
  if (typeof pluginName !== "string" || typeof version !== "string" || !Array.isArray(commands)) {
    throw new TypeError("pluginName, version and commands are required");
  }

  return {
    ok: true,
    manifest_version: "1.0",
    plugin: { name: pluginName, version },
    authentication: {
      scheme: "bearer",
      credential: "Saltcorn user API token",
      access: readOnlyUser ? "saltcorn_table_read" : "administrator_or_saltcorn_table_read",
      granular_permissions: false,
      access_scope: "Non-administrators can use discovery and query tables permitted by Saltcorn; mutation remains administrator-only.",
    },
    openapi: `/${pluginName}/openapi.json`,
    commands: commands.filter(({ name }) => !readOnlyUser || ["health", "manifest", "openapi", "query_rows"].includes(name)).map(({ name, method, url, description, destructive }) => ({
      name,
      method,
      url,
      description,
      destructive: destructive === true,
      permitted: true,
    })),
    capabilities: capabilities || null,
    guidance: {
      discover: "Consult the OpenAPI contract for request and response schemas.",
      changes: "Inspect existing resources and use dry_run where supported before applying changes.",
      authorization: "Each request is authenticated and authorized by the server.",
    },
  };
};

module.exports = { buildManifest };

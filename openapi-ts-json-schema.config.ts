import { generateSchemaWith$idPlugin } from 'openapi-ts-json-schema';
// The root module does not re-export Options in v3 (README is stale here);
// the type lives in the dist types module.
import type { Options } from 'openapi-ts-json-schema/dist/types.js';

// Part of the contract pipeline (`npm run contract`): the OpenAPI document is
// the single source of truth, this output is committed and never edited by
// hand. Schema ids are stripped to bare names ("Money") so Fastify's
// addSchema/getSchema and $ref lookups use short names, per the Fastify
// validation docs pattern. The id plugin re-exports every schema as with$id,
// carrying the $id field Fastify requires for cross-schema $ref resolution.
const config: Options = {
  openApiDocument: './contract/openapi.yaml',
  targets: {
    collections: ['components.schemas'],
  },
  outputPath: './shared/schemas',
  refHandling: 'keep',
  idMapper: ({ id }) => {
    const schemaPrefix = '/components/schemas/';
    if (id.startsWith(schemaPrefix)) {
      return id.slice(schemaPrefix.length);
    }
    // TypeSpec also emits named query models as reusable parameter
    // components (ProductsFilter.category and friends). They are not a
    // generation target — the querystring schema script consumes them
    // straight from the document — so their ids pass through untouched.
    if (id.startsWith('/components/parameters/')) {
      return id;
    }
    // Loud guard: an id outside the known collections would otherwise
    // silently poison $id/$ref values.
    throw new Error(
      `[contract] unexpected schema id "${id}": expected "/components/schemas/" or "/components/parameters/"; extend the idMapper in openapi-ts-json-schema.config.ts`,
    );
  },
  plugins: [generateSchemaWith$idPlugin()],
};

export default config;

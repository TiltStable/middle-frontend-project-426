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
    const prefix = '/components/schemas/';
    // Loud guard instead of a silent fallback: an id outside the collection
    // (a future targets.single entry, for example) would otherwise produce
    // raw pointer ids in $id/$ref and fail later in Fastify, far from the
    // cause.
    if (!id.startsWith(prefix)) {
      throw new Error(
        `[contract] unexpected schema id "${id}": expected the "/components/schemas/" prefix; extend the idMapper in openapi-ts-json-schema.config.ts`,
      );
    }
    return id.slice(prefix.length);
  },
  plugins: [generateSchemaWith$idPlugin()],
};

export default config;

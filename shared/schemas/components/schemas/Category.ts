const schema = {
  type: "object",
  required: ["id", "slug", "name"],
  properties: {
    id: {
      type: "string",
    },
    slug: {
      type: "string",
    },
    name: {
      type: "string",
    },
  },
} as const;
export default schema;

const with$id = { $id: "Category", ...schema } as const;
export { with$id };

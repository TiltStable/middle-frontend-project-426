const schema = {
  type: "object",
  required: [
    "id",
    "slug",
    "name",
    "description",
    "price",
    "categoryId",
    "available",
  ],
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
    description: {
      type: "string",
    },
    price: { $ref: "Money" },
    categoryId: {
      type: "string",
    },
    imageUrl: {
      type: "string",
    },
    available: {
      type: "boolean",
    },
  },
} as const;
export default schema;

const with$id = { $id: "Product", ...schema } as const;
export { with$id };

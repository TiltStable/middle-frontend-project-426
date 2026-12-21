const schema = {
  type: "object",
  required: ["id", "title", "text", "product"],
  properties: {
    id: {
      type: "string",
    },
    title: {
      type: "string",
    },
    text: {
      type: "string",
    },
    product: { $ref: "Product" },
  },
} as const;
export default schema;

const with$id = { $id: "Promo", ...schema } as const;
export { with$id };

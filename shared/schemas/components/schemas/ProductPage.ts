const schema = {
  type: "object",
  required: ["items", "meta"],
  properties: {
    items: {
      type: "array",
      items: { $ref: "Product" },
    },
    meta: { $ref: "PageMeta" },
  },
} as const;
export default schema;

const with$id = { $id: "ProductPage", ...schema } as const;
export { with$id };

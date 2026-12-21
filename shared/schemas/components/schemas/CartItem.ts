const schema = {
  type: "object",
  required: ["productId", "quantity"],
  properties: {
    productId: {
      type: "string",
    },
    quantity: {
      type: "integer",
      format: "int32",
      minimum: 1,
      maximum: 99,
    },
  },
} as const;
export default schema;

const with$id = { $id: "CartItem", ...schema } as const;
export { with$id };

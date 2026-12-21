const schema = {
  type: "object",
  required: ["productId", "productName", "priceAtPurchase", "quantity"],
  properties: {
    productId: {
      type: "string",
    },
    productName: {
      type: "string",
    },
    priceAtPurchase: { $ref: "Money" },
    quantity: {
      type: "integer",
      format: "int32",
      minimum: -2147483648,
      maximum: 2147483647,
    },
  },
} as const;
export default schema;

const with$id = { $id: "OrderItem", ...schema } as const;
export { with$id };

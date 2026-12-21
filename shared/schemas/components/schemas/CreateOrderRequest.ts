const schema = {
  type: "object",
  required: ["items", "shipping"],
  properties: {
    items: {
      type: "array",
      items: { $ref: "CartItem" },
      minItems: 1,
    },
    shipping: { $ref: "ShippingDetails" },
  },
} as const;
export default schema;

const with$id = { $id: "CreateOrderRequest", ...schema } as const;
export { with$id };

const schema = {
  type: "object",
  required: ["id", "status", "items", "shipping", "total", "createdAt"],
  properties: {
    id: {
      type: "string",
    },
    status: {
      type: "string",
      enum: ["paid"],
    },
    items: {
      type: "array",
      items: { $ref: "OrderItem" },
    },
    shipping: { $ref: "ShippingDetails" },
    total: { $ref: "Money" },
    createdAt: {
      type: "string",
      format: "date-time",
    },
  },
} as const;
export default schema;

const with$id = { $id: "Order", ...schema } as const;
export { with$id };

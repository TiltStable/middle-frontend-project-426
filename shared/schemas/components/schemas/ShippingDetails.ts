const schema = {
  type: "object",
  required: ["method", "recipientName", "phone"],
  properties: {
    method: {
      type: "string",
    },
    recipientName: {
      type: "string",
    },
    phone: {
      type: "string",
    },
    address: {
      type: "string",
    },
  },
} as const;
export default schema;

const with$id = { $id: "ShippingDetails", ...schema } as const;
export { with$id };

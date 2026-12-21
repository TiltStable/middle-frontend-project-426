const schema = {
  type: "object",
  required: ["amount", "currency"],
  properties: {
    amount: {
      type: "integer",
      format: "int32",
      minimum: -2147483648,
      maximum: 2147483647,
    },
    currency: {
      type: "string",
      enum: ["RUB"],
    },
  },
} as const;
export default schema;

const with$id = { $id: "Money", ...schema } as const;
export { with$id };

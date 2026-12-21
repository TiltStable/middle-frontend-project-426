const schema = {
  type: "object",
  required: ["status", "type", "title"],
  properties: {
    status: {
      type: "number",
      enum: [400],
    },
    type: {
      type: "string",
      enum: ["/problems/address-required"],
    },
    title: {
      type: "string",
    },
    detail: {
      type: "string",
    },
  },
} as const;
export default schema;

const with$id = { $id: "AddressRequiredProblem", ...schema } as const;
export { with$id };

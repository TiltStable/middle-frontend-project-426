const schema = {
  type: "object",
  required: ["status"],
  properties: {
    status: {
      type: "string",
      enum: ["ok"],
    },
  },
} as const;
export default schema;

const with$id = { $id: "HealthResponse", ...schema } as const;
export { with$id };

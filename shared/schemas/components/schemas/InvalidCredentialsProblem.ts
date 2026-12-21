const schema = {
  type: "object",
  required: ["status", "type", "title"],
  properties: {
    status: {
      type: "number",
      enum: [401],
    },
    type: {
      type: "string",
      enum: ["/problems/invalid-credentials"],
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

const with$id = { $id: "InvalidCredentialsProblem", ...schema } as const;
export { with$id };

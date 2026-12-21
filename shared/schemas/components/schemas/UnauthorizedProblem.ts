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
      enum: ["/problems/unauthorized"],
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

const with$id = { $id: "UnauthorizedProblem", ...schema } as const;
export { with$id };

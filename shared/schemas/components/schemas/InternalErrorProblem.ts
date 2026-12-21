const schema = {
  type: "object",
  required: ["status", "type", "title"],
  properties: {
    status: {
      type: "number",
      enum: [500],
    },
    type: {
      type: "string",
      enum: ["/problems/internal-error"],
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

const with$id = { $id: "InternalErrorProblem", ...schema } as const;
export { with$id };

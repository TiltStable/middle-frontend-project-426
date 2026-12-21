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
      enum: ["/problems/validation-error"],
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

const with$id = { $id: "ValidationErrorProblem", ...schema } as const;
export { with$id };

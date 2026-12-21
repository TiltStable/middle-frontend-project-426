const schema = {
  type: "object",
  required: ["status", "type", "title"],
  properties: {
    status: {
      type: "number",
      enum: [404],
    },
    type: {
      type: "string",
      enum: ["/problems/not-found"],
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

const with$id = { $id: "NotFoundProblem", ...schema } as const;
export { with$id };

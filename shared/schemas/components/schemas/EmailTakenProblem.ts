const schema = {
  type: "object",
  required: ["status", "type", "title"],
  properties: {
    status: {
      type: "number",
      enum: [409],
    },
    type: {
      type: "string",
      enum: ["/problems/email-taken"],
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

const with$id = { $id: "EmailTakenProblem", ...schema } as const;
export { with$id };

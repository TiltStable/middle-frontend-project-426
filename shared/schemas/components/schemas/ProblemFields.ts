const schema = {
  type: "object",
  required: ["title"],
  properties: {
    title: {
      type: "string",
    },
    detail: {
      type: "string",
    },
  },
} as const;
export default schema;

const with$id = { $id: "ProblemFields", ...schema } as const;
export { with$id };

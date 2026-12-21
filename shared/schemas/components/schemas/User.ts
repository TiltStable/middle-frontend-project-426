const schema = {
  type: "object",
  required: ["id", "email"],
  properties: {
    id: {
      type: "string",
    },
    email: {
      type: "string",
    },
  },
} as const;
export default schema;

const with$id = { $id: "User", ...schema } as const;
export { with$id };

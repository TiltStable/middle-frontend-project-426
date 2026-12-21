const schema = {
  type: "object",
  required: ["email", "password"],
  properties: {
    email: {
      type: "string",
      format: "email",
    },
    password: {
      type: "string",
      minLength: 6,
    },
  },
} as const;
export default schema;

const with$id = { $id: "Credentials", ...schema } as const;
export { with$id };

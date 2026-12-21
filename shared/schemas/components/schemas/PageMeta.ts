const schema = {
  type: "object",
  required: ["page", "perPage", "total", "totalPages"],
  properties: {
    page: {
      type: "integer",
      format: "int32",
      minimum: -2147483648,
      maximum: 2147483647,
    },
    perPage: {
      type: "integer",
      format: "int32",
      minimum: -2147483648,
      maximum: 2147483647,
    },
    total: {
      type: "integer",
      format: "int32",
      minimum: -2147483648,
      maximum: 2147483647,
    },
    totalPages: {
      type: "integer",
      format: "int32",
      minimum: -2147483648,
      maximum: 2147483647,
    },
  },
} as const;
export default schema;

const with$id = { $id: "PageMeta", ...schema } as const;
export { with$id };

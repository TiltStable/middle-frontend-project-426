const schema = {
  type: "object",
  required: ["status", "type", "title", "unavailableProductIds"],
  properties: {
    status: {
      type: "number",
      enum: [400],
    },
    type: {
      type: "string",
      enum: ["/problems/unavailable-items"],
    },
    title: {
      type: "string",
    },
    detail: {
      type: "string",
    },
    unavailableProductIds: {
      type: "array",
      items: {
        type: "string",
      },
    },
  },
} as const;
export default schema;

const with$id = { $id: "UnavailableItemsProblem", ...schema } as const;
export { with$id };

const schema = {
  type: "integer",
  format: "int32",
  minimum: 1,
  maximum: 48,
  default: 6,
} as const;
export default schema;

const with$id = {
  $id: "/components/parameters/ProductsFilter.perPage",
  ...schema,
} as const;
export { with$id };

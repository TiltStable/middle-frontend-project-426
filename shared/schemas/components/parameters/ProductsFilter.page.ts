const schema = {
  type: "integer",
  format: "int32",
  minimum: 1,
  maximum: 2147483647,
  default: 1,
} as const;
export default schema;

const with$id = {
  $id: "/components/parameters/ProductsFilter.page",
  ...schema,
} as const;
export { with$id };

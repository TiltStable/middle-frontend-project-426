const schema = {
  type: "integer",
  format: "int32",
  minimum: 0,
  maximum: 2147483647,
} as const;
export default schema;

const with$id = {
  $id: "/components/parameters/ProductsFilter.priceMin",
  ...schema,
} as const;
export { with$id };

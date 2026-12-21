import "@typespec/http";

using TypeSpec.Http;

@service(#{ title: "PC Parts Store API" })
namespace PcPartsStoreApi;

// ─── Data models ─────────────────────────────────────────────────────────────
// Identifiers are strings toward the client even if the database uses numbers;
// money is integer RUB; createdAt is UTC ISO 8601.

// Prices are whole rubles without kopecks: fractional money eventually
// produces rounding errors in the order total, so the contract has no
// fractional amounts at all.
@example(#{ amount: 59990, currency: "RUB" })
model Money {
  amount: int32;
  currency: "RUB";
}

model HealthResponse {
  status: "ok";
}

// The account is the buyer: the course has no separate "customer" entity,
// orders will attach to this user later.
model User {
  id: string;
  email: string;
}

// The registration and login form. The email is normalized server-side
// (trimmed, lowercased) before validation; the format check is the
// "looks like an email" rule, emptiness fails the same schema.
model Credentials {
  @format("email")
  email: string;

  @minLength(6)
  password: string;
}

// Catalog display model. The card shows name, price, description, image and
// availability; prices are whole rubles.
model Category {
  id: string;
  slug: string;
  name: string;
}

model Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  price: Money;
  categoryId: string;
  // Field-absent when the product has no image: the frontend draws a
  // placeholder instead of a broken <img>.
  imageUrl?: string;
  available: boolean;
}

model PageMeta {
  page: int32;
  perPage: int32;
  total: int32;
  totalPages: int32;
}

model ProductPage {
  items: Product[];
  meta: PageMeta;
}

// A promo block is stored content, not markup: retargeting the shop's
// highlight is a data edit, never a frontend rebuild. The product rides
// inside the block so the home page needs a single request.
model Promo {
  id: string;
  title: string;
  text: string;
  product: Product;
}

// ─── Problem Details (RFC 9457) ──────────────────────────────────────────────
// The `type` values are the closed dictionary the frontend keys user-facing
// text on: a new case starts with a contract edit, not a code change. The
// frontend matches by the last URI segment, so the literal must be exact.

model ProblemFields {
  title: string;
  detail?: string;
}

@error
model ValidationErrorProblem {
  @statusCode statusCode: 400;
  status: 400;
  type: "/problems/validation-error";
  ...ProblemFields;
}

@error
model NotFoundProblem {
  @statusCode statusCode: 404;
  status: 404;
  type: "/problems/not-found";
  ...ProblemFields;
}

@error
model InternalErrorProblem {
  @statusCode statusCode: 500;
  status: 500;
  type: "/problems/internal-error";
  ...ProblemFields;
}

@error
model EmailTakenProblem {
  @statusCode statusCode: 409;
  status: 409;
  type: "/problems/email-taken";
  ...ProblemFields;
}

@error
model InvalidCredentialsProblem {
  @statusCode statusCode: 401;
  status: 401;
  type: "/problems/invalid-credentials";
  ...ProblemFields;
}

@error
model UnauthorizedProblem {
  @statusCode statusCode: 401;
  status: 401;
  type: "/problems/unauthorized";
  ...ProblemFields;
}

// ─── Operations ──────────────────────────────────────────────────────────────

@route("/api/health")
interface Health {
  @get health(): HealthResponse;
}

@route("/api/users")
interface Users {
  // Registration opens a session; the default status for a @post union is
  // 200, so 201 must be stated explicitly.
  @post signup(@body body: Credentials): { @statusCode statusCode: 201; ...User }
    | EmailTakenProblem | ValidationErrorProblem;
}

@route("/api/session")
interface Session {
  @post login(@body body: Credentials): User | InvalidCredentialsProblem
    | ValidationErrorProblem;
  // Logout terminates the session on the server (deleting its row), not
  // only the browser state. Idempotent: an anonymous caller still gets 204.
  @delete logout(): NoContentResponse;
}

@route("/api/me")
interface Me {
  @get me(): User | UnauthorizedProblem;
}

@route("/api/categories")
interface Categories {
  @get list(): Category[];
}

@route("/api/promos")
interface Promos {
  @get list(): Promo[];
}

// The catalog filters are part of the contract: the schema validates them,
// nothing is parsed out of the query string by hand. The int32 ceilings are
// stated explicitly (the parameter converter does not materialize them),
// otherwise 2^31 values would reach PostgreSQL and overflow the columns.
model ProductsFilter {
  @query category?: string;
  @query q?: string;
  @query @minValue(0) @maxValue(2147483647) priceMin?: int32;
  @query @minValue(0) @maxValue(2147483647) priceMax?: int32;
  @query available?: boolean;
  @query @minValue(1) @maxValue(2147483647) page?: int32 = 1;
  // Without the ceiling one request pulls the whole catalog; a bigger page
  // is a contract violation and answers 400.
  @query @minValue(1) @maxValue(48) perPage?: int32 = 6;
}

@route("/api/products")
interface Products {
  @get list(...ProductsFilter): ProductPage | ValidationErrorProblem;
}

@route("/api/products/{productId}")
interface ProductById {
  @get get(@path productId: string): Product | NotFoundProblem;
}

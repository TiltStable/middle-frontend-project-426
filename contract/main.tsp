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

// ─── Operations ──────────────────────────────────────────────────────────────

@route("/api/health")
@get op health(): HealthResponse;

// Hand-written barrel over the generated schema modules: the generator
// wipes its output directory on every run, so nothing of ours may live
// inside shared/schemas. Fastify's ajv resolves { $ref: 'Name#' } against
// the $id values carried by these with$id variants.
import { with$id as credentialsWithId } from '../../shared/schemas/components/schemas/Credentials.js';
import { with$id as emailTakenWithId } from '../../shared/schemas/components/schemas/EmailTakenProblem.js';
import { with$id as healthWithId } from '../../shared/schemas/components/schemas/HealthResponse.js';
import { with$id as internalErrorWithId } from '../../shared/schemas/components/schemas/InternalErrorProblem.js';
import { with$id as invalidCredentialsWithId } from '../../shared/schemas/components/schemas/InvalidCredentialsProblem.js';
import { with$id as moneyWithId } from '../../shared/schemas/components/schemas/Money.js';
import { with$id as notFoundWithId } from '../../shared/schemas/components/schemas/NotFoundProblem.js';
import { with$id as problemFieldsWithId } from '../../shared/schemas/components/schemas/ProblemFields.js';
import { with$id as unauthorizedWithId } from '../../shared/schemas/components/schemas/UnauthorizedProblem.js';
import { with$id as userWithId } from '../../shared/schemas/components/schemas/User.js';
import { with$id as validationErrorWithId } from '../../shared/schemas/components/schemas/ValidationErrorProblem.js';
import { with$id as productsFilterWithId } from '../../shared/schemas/queryStrings.js';

export const contractSchemas = [
  credentialsWithId,
  userWithId,
  healthWithId,
  moneyWithId,
  emailTakenWithId,
  invalidCredentialsWithId,
  unauthorizedWithId,
  notFoundWithId,
  validationErrorWithId,
  internalErrorWithId,
  problemFieldsWithId,
  productsFilterWithId,
];

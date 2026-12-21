// Hand-written barrel over the generated schema modules: the generator
// wipes its output directory on every run, so nothing of ours may live
// inside shared/schemas. Fastify's ajv resolves { $ref: 'Name#' } against
// the $id values carried by these with$id variants — every generated schema
// is registered, including the ones only referenced from other schemas.
import { with$id as addressRequiredWithId } from '../../shared/schemas/components/schemas/AddressRequiredProblem.js';
import { with$id as cartItemWithId } from '../../shared/schemas/components/schemas/CartItem.js';
import { with$id as credentialsWithId } from '../../shared/schemas/components/schemas/Credentials.js';
import { with$id as createOrderRequestWithId } from '../../shared/schemas/components/schemas/CreateOrderRequest.js';
import { with$id as emailTakenWithId } from '../../shared/schemas/components/schemas/EmailTakenProblem.js';
import { with$id as healthWithId } from '../../shared/schemas/components/schemas/HealthResponse.js';
import { with$id as internalErrorWithId } from '../../shared/schemas/components/schemas/InternalErrorProblem.js';
import { with$id as invalidCredentialsWithId } from '../../shared/schemas/components/schemas/InvalidCredentialsProblem.js';
import { with$id as moneyWithId } from '../../shared/schemas/components/schemas/Money.js';
import { with$id as notFoundWithId } from '../../shared/schemas/components/schemas/NotFoundProblem.js';
import { with$id as orderWithId } from '../../shared/schemas/components/schemas/Order.js';
import { with$id as orderItemWithId } from '../../shared/schemas/components/schemas/OrderItem.js';
import { with$id as problemFieldsWithId } from '../../shared/schemas/components/schemas/ProblemFields.js';
import { with$id as shippingDetailsWithId } from '../../shared/schemas/components/schemas/ShippingDetails.js';
import { with$id as unauthorizedWithId } from '../../shared/schemas/components/schemas/UnauthorizedProblem.js';
import { with$id as unavailableItemsWithId } from '../../shared/schemas/components/schemas/UnavailableItemsProblem.js';
import { with$id as userWithId } from '../../shared/schemas/components/schemas/User.js';
import { with$id as validationErrorWithId } from '../../shared/schemas/components/schemas/ValidationErrorProblem.js';
import { with$id as productsFilterWithId } from '../../shared/schemas/queryStrings.js';

export const contractSchemas = [
  addressRequiredWithId,
  cartItemWithId,
  credentialsWithId,
  createOrderRequestWithId,
  emailTakenWithId,
  healthWithId,
  internalErrorWithId,
  invalidCredentialsWithId,
  moneyWithId,
  notFoundWithId,
  orderWithId,
  orderItemWithId,
  problemFieldsWithId,
  shippingDetailsWithId,
  unauthorizedWithId,
  unavailableItemsWithId,
  userWithId,
  validationErrorWithId,
  productsFilterWithId,
];

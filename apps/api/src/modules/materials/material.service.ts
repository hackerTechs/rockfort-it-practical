import { Types, type ClientSession } from 'mongoose';
import {
  ApprovalStatus,
  ApprovalType,
  AuditAction,
  MaterialRequestStatus,
  NotificationType,
  Role,
  SocketEvents,
  type CreateMaterialInput,
  type CreateMaterialRequestInput,
} from '@rockfort/shared';
import { MaterialModel, type MaterialDoc } from './material.model';
import { MaterialRequestModel, type MaterialRequestDoc } from './materialRequest.model';
import { ApprovalModel } from '../approvals/approval.model';
import { UserModel } from '../users/user.model';
import { AppError } from '../../common/errors/AppError';
import type { RequestScope } from '../../common/scope';
import { withTransaction } from '../../common/utils/transaction';
import { paginate, type ListOptions } from '../../common/utils/queryBuilder';
import { assertProjectAccess } from '../../common/policy';
import { recordActivity } from '../activity/activity.service';
import { notify, notifyMany } from '../notifications/notification.service';
import { emitToOrg } from '../../realtime/emit';

type ReadScope = Pick<RequestScope, 'user' | 'tenantFilter'>;

// ---- inventory CRUD ----

export async function listMaterials(scope: ReadScope, opts: Omit<ListOptions, 'filter'>) {
  return paginate(MaterialModel, {
    ...opts,
    searchFields: ['name', 'sku'],
    filter: { ...scope.tenantFilter },
  });
}

export async function createMaterial(scope: RequestScope, input: CreateMaterialInput) {
  const material = await MaterialModel.create({
    organizationId: scope.orgId,
    ...input,
    reservedQuantity: 0,
    consumedQuantity: 0,
    availableQuantity: input.totalQuantity, // all stock free initially
  });
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.CREATE,
    resourceType: 'Material',
    resourceId: material._id,
    summary: `Added material "${material.name}" (${material.totalQuantity} ${material.unit})`,
  });
  return material.toJSON();
}

/**
 * Adjust physical stock by `delta` (restock or write-off). Atomic and guarded so
 * a write-off can never pull available stock below zero.
 */
export async function adjustStock(scope: RequestScope, id: string, delta: number, reason?: string) {
  const guard = delta < 0 ? -delta : 0;
  const material = await MaterialModel.findOneAndUpdate(
    { _id: id, ...scope.tenantFilter, availableQuantity: { $gte: guard } },
    { $inc: { totalQuantity: delta, availableQuantity: delta } },
    { new: true },
  );
  if (!material) {
    const exists = await MaterialModel.exists({ _id: id, ...scope.tenantFilter });
    if (!exists) throw AppError.notFound('Material not found');
    throw AppError.unprocessable('Adjustment would make available stock negative');
  }
  emitToOrg(String(material.organizationId), SocketEvents.MATERIAL_UPDATED, material.toJSON());
  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.UPDATE,
    resourceType: 'Material',
    resourceId: material._id,
    summary: `Stock adjusted by ${delta} (${reason ?? 'no reason'})`,
  });
  return material.toJSON();
}

/**
 * Atomically reserve `qty` of a material. The conditional filter
 * `availableQuantity >= qty` plus `$inc` is a single-document atomic operation,
 * so when two requests race only one can win if stock is scarce — this is the
 * core guarantee against over-allocation. Returns null when stock is insufficient.
 */
async function reserveStock(
  orgFilter: Record<string, unknown>,
  materialId: Types.ObjectId | string,
  qty: number,
  session?: ClientSession,
): Promise<MaterialDoc | null> {
  return MaterialModel.findOneAndUpdate(
    { _id: materialId, ...orgFilter, availableQuantity: { $gte: qty } },
    { $inc: { availableQuantity: -qty, reservedQuantity: qty } },
    { new: true, session },
  );
}

/**
 * Create a material request. Reserves stock up front (so a request never
 * promises inventory that isn't there) and opens an approval. The reservation and
 * the request/approval records are written together in a transaction when the
 * deployment supports one; the reservation's correctness does not depend on it.
 */
export async function createMaterialRequest(
  scope: RequestScope,
  input: CreateMaterialRequestInput,
) {
  await assertProjectAccess(scope.user, input.projectId);

  const result = await withTransaction(async (session) => {
    const material = await reserveStock(scope.tenantFilter, input.materialId, input.quantity, session);
    if (!material) {
      throw AppError.unprocessable('Insufficient available stock for this request', {
        materialId: input.materialId,
        requested: input.quantity,
      });
    }

    const [request] = await MaterialRequestModel.create(
      [
        {
          organizationId: scope.orgId,
          materialId: new Types.ObjectId(input.materialId),
          projectId: new Types.ObjectId(input.projectId),
          requestedBy: new Types.ObjectId(scope.user.id),
          quantity: input.quantity,
          status: MaterialRequestStatus.PENDING,
          reservationHeld: true,
        },
      ],
      { session },
    );

    await ApprovalModel.create(
      [
        {
          organizationId: scope.orgId,
          type: ApprovalType.MATERIAL_REQUEST,
          resourceId: request._id,
          projectId: new Types.ObjectId(input.projectId),
          status: ApprovalStatus.PENDING,
          requestedBy: new Types.ObjectId(scope.user.id),
          history: [],
        },
      ],
      { session },
    );

    return { request, material };
  });

  emitToOrg(String(scope.orgId), SocketEvents.MATERIAL_UPDATED, result.material.toJSON());
  emitToOrg(String(scope.orgId), SocketEvents.MATERIAL_REQUEST_UPDATED, result.request.toJSON());

  // Notify approvers (org admins + project managers).
  const approvers = await UserModel.find({
    organizationId: scope.orgId,
    role: { $in: [Role.ORG_ADMIN, Role.PROJECT_MANAGER] },
  })
    .select('_id')
    .lean();
  await notifyMany(
    approvers.map((a) => a._id),
    {
      organizationId: scope.orgId,
      type: NotificationType.APPROVAL_REQUESTED,
      title: 'Material request needs approval',
      message: `${result.material.name} × ${input.quantity}`,
      link: `/approvals`,
    },
  );

  await recordActivity({
    organizationId: scope.orgId,
    actorId: scope.user.id,
    actorName: scope.user.name,
    action: AuditAction.CREATE,
    resourceType: 'MaterialRequest',
    resourceId: result.request._id,
    summary: `Requested ${input.quantity} × ${result.material.name}`,
  });

  return result.request.toJSON();
}

export async function listMaterialRequests(scope: ReadScope, opts: Omit<ListOptions, 'filter'>) {
  return paginate(MaterialRequestModel, {
    ...opts,
    filter: { ...scope.tenantFilter },
    populate: ['materialId', 'projectId'],
  });
}

// ---- hooks invoked by the approvals module ----

/**
 * Approve a material request: convert the held reservation into consumption.
 * Reserved → consumed (available is unchanged; the stock was already set aside).
 */
export async function finalizeMaterialRequest(
  orgId: Types.ObjectId | string,
  requestId: Types.ObjectId | string,
): Promise<MaterialRequestDoc> {
  const request = await MaterialRequestModel.findOne({ _id: requestId, organizationId: orgId });
  if (!request) throw AppError.notFound('Material request not found');
  if (request.status !== MaterialRequestStatus.PENDING) {
    throw AppError.conflict('This request has already been processed');
  }

  const material = await MaterialModel.findOneAndUpdate(
    { _id: request.materialId, organizationId: orgId, reservedQuantity: { $gte: request.quantity } },
    { $inc: { reservedQuantity: -request.quantity, consumedQuantity: request.quantity } },
    { new: true },
  );
  if (!material) throw AppError.conflict('Reservation is no longer valid');

  request.status = MaterialRequestStatus.FULFILLED;
  request.reservationHeld = false;
  await request.save();

  emitToOrg(String(orgId), SocketEvents.MATERIAL_UPDATED, material.toJSON());
  emitToOrg(String(orgId), SocketEvents.MATERIAL_REQUEST_UPDATED, request.toJSON());
  await notify({
    organizationId: orgId,
    userId: request.requestedBy,
    type: NotificationType.APPROVAL_DECIDED,
    title: 'Material request approved',
    message: `${material.name} × ${request.quantity}`,
    link: '/materials',
  });
  return request;
}

/**
 * Reject/cancel a material request: release the reservation back to available
 * stock. `reservationHeld` guards against a double release.
 */
export async function releaseMaterialRequest(
  orgId: Types.ObjectId | string,
  requestId: Types.ObjectId | string,
  newStatus: MaterialRequestStatus = MaterialRequestStatus.REJECTED,
): Promise<MaterialRequestDoc> {
  const request = await MaterialRequestModel.findOneAndUpdate(
    { _id: requestId, organizationId: orgId, reservationHeld: true },
    { $set: { reservationHeld: false, status: newStatus } },
    { new: true },
  );
  if (!request) {
    const existing = await MaterialRequestModel.findOne({ _id: requestId, organizationId: orgId });
    if (!existing) throw AppError.notFound('Material request not found');
    throw AppError.conflict('This request holds no active reservation');
  }

  const material = await MaterialModel.findOneAndUpdate(
    { _id: request.materialId, organizationId: orgId },
    { $inc: { availableQuantity: request.quantity, reservedQuantity: -request.quantity } },
    { new: true },
  );

  if (material) emitToOrg(String(orgId), SocketEvents.MATERIAL_UPDATED, material.toJSON());
  emitToOrg(String(orgId), SocketEvents.MATERIAL_REQUEST_UPDATED, request.toJSON());
  await notify({
    organizationId: orgId,
    userId: request.requestedBy,
    type: NotificationType.APPROVAL_DECIDED,
    title: `Material request ${newStatus.toLowerCase()}`,
    message: `Request for ${request.quantity} units was ${newStatus.toLowerCase()}`,
    link: '/materials',
  });
  return request;
}

/** Cancel one's own pending request (releases the reservation). */
export async function cancelMaterialRequest(scope: RequestScope, requestId: string) {
  const request = await MaterialRequestModel.findOne({ _id: requestId, ...scope.tenantFilter });
  if (!request) throw AppError.notFound('Material request not found');
  if (String(request.requestedBy) !== scope.user.id && scope.user.role === Role.SITE_ENGINEER) {
    throw AppError.forbidden('You can only cancel your own requests');
  }
  await releaseMaterialRequest(scope.orgId, requestId, MaterialRequestStatus.CANCELLED);
  // Close the associated approval.
  await ApprovalModel.updateOne(
    { organizationId: scope.orgId, resourceId: request._id, status: ApprovalStatus.PENDING },
    { $set: { status: ApprovalStatus.REJECTED } },
  );
}

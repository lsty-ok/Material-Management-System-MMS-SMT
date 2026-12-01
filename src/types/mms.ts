export type RoleCode = 'ADMIN' | 'PPIC' | 'WAREHOUSE' | 'LINE' | 'MANAGEMENT';

export type PrStatus = 'DRAFT' | 'SUBMITTED' | 'KITTING' | 'ISSUED' | 'CLOSED' | 'CANCELLED';
export type KittingStatus = 'DRAFT' | 'KITTED' | 'ISSUED' | 'CLOSED' | 'CANCELLED';
export type QrStatus = 'ACTIVE' | 'USED' | 'VOID';
export type IssueStatus = 'ISSUED' | 'RECEIVED';
export type MovementType =
  | 'INCOMING'
  | 'PUTAWAY'
  | 'KITTING'
  | 'ISSUE'
  | 'USAGE'
  | 'RETURN'
  | 'ADJUSTMENT'
  | 'TRANSFER';
export type LocationType = 'WAREHOUSE' | 'LINE' | 'AREA';
export type AlertType = 'SHORTAGE' | 'LOW_STOCK' | 'AGING' | 'QR_ERROR';
export type TraceEventType =
  | 'INCOMING'
  | 'STOCK'
  | 'KITTING'
  | 'ISSUE'
  | 'LINE'
  | 'MACHINE'
  | 'USAGE'
  | 'RETURN';

export type ErrorCode =
  | 'QTY_EXCEEDS_REQUEST'
  | 'PART_NOT_IN_BOM'
  | 'LOT_REQUIRED'
  | 'QR_ALREADY_USED'
  | 'QR_NOT_FOUND'
  | 'QR_VOID'
  | 'KITTING_NOT_READY'
  | 'ISSUE_WITHOUT_QR'
  | 'INSUFFICIENT_STOCK'
  | 'INVALID_STATUS_TRANSITION'
  | 'REASON_REQUIRED'
  | 'INVALID_LOCATION_TYPE'
  | 'LINE_SCOPE_MISMATCH'
  | 'MASTER_IN_USE'
  | 'FORBIDDEN'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONFLICT';

export interface ApiMeta {
  page?: number;
  limit?: number;
  total?: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: ApiMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: ErrorCode | string;
    message: string;
    details?: unknown[];
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface Role {
  id: string;
  code: RoleCode;
  name: string;
  permissions: string[];
}

export interface User {
  id: string;
  username: string;
  fullName: string;
  email: string;
  roleId: string;
  roleCode: RoleCode;
  assignedLineId?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface SessionUser extends User {
  roleName: string;
  permissions: string[];
  assignedLineName?: string | null;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

export interface Category {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  contact: string;
  isActive: boolean;
}

export interface Material {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  supplierId: string;
  uom: string;
  isActive: boolean;
}

export interface PartNumber {
  id: string;
  partNo: string;
  materialId: string;
  description: string;
  minStock: number;
  isSerialized: boolean;
  isActive: boolean;
}

export interface Location {
  id: string;
  code: string;
  name: string;
  type: LocationType;
  parentId?: string | null;
  isActive: boolean;
}

export interface Machine {
  id: string;
  code: string;
  name: string;
  lineLocationId: string;
  isActive: boolean;
}

export interface Model {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface BomItem {
  id: string;
  modelId: string;
  partNumberId: string;
  qtyPer: number;
  refDesignator: string;
}

export interface StockSummary {
  partNumberId: string;
  partNo: string;
  description: string;
  uom: string;
  minStock: number;
  qtyOnHand: number;
  qtyLocked: number;
  qtyAvailable: number;
  updatedAt: string;
}

export interface StockByLocation {
  id: string;
  partNumberId: string;
  locationId: string;
  lotNo: string;
  qty: number;
  receivedAt: string;
}

export interface StockLock {
  id: string;
  stockByLocationId: string;
  qty: number;
  reason: string;
  refType?: string;
  refId?: string;
  lockedAt: string;
  releasedAt?: string | null;
}

export interface StockSerial {
  id: string;
  partNumberId: string;
  serialNo: string;
  locationId?: string | null;
  status: 'IN_STOCK' | 'KITTED' | 'ISSUED' | 'USED' | 'RETURNED';
}

export interface IncomingRecord {
  id: string;
  docNo: string;
  supplierId: string;
  partNumberId: string;
  lotNo: string;
  qty: number;
  locationId: string;
  serialNos?: string[];
  receivedAt: string;
  createdBy: string;
}

export interface ProductionRequestItem {
  id: string;
  prId: string;
  partNumberId: string;
  qtyRequest: number;
}

export interface ProductionRequest {
  id: string;
  prNo: string;
  modelId: string;
  lineId: string;
  workOrder: string;
  qtyPlan: number;
  needDate: string;
  status: PrStatus;
  createdBy: string;
  createdAt: string;
  items: ProductionRequestItem[];
}

export interface KittingDetail {
  id: string;
  kittingId: string;
  partNumberId: string;
  lotNo: string;
  qtyKitted: number;
  uom: string;
  fromLocationId: string;
}

export interface KittingHeader {
  id: string;
  kittingNo: string;
  prId: string;
  warehouseId: string;
  status: KittingStatus;
  createdBy: string;
  createdAt: string;
  items: KittingDetail[];
}

export interface QrLabel {
  id: string;
  kittingId: string;
  qrCode: string;
  printCount: number;
  printedAt?: string | null;
  printedBy?: string | null;
  voidReason?: string | null;
  status: QrStatus;
  createdAt: string;
}

export interface IssueToLine {
  id: string;
  issueNo: string;
  kittingId: string;
  qrCode: string;
  lineId: string;
  issuedBy: string;
  issuedAt: string;
  receivedBy?: string | null;
  receivedAt?: string | null;
  status: IssueStatus;
}

export interface StockMovement {
  id: string;
  type: MovementType;
  partNumberId: string;
  lotNo?: string | null;
  qty: number;
  fromLocationId?: string | null;
  toLocationId?: string | null;
  refType?: string | null;
  refId?: string | null;
  qrCode?: string | null;
  createdBy: string;
  createdAt: string;
}

export interface UsageRecord {
  id: string;
  issueId: string;
  partNumberId: string;
  lotNo: string;
  qty: number;
  machineId: string;
  usedAt: string;
  createdBy: string;
}

export interface ReturnRecord {
  id: string;
  issueId: string;
  partNumberId: string;
  lotNo: string;
  qty: number;
  toLocationId: string;
  reason: string;
  returnedAt: string;
  createdBy: string;
}

export interface AdjustmentRecord {
  id: string;
  partNumberId: string;
  locationId: string;
  lotNo: string;
  qtyDiff: number;
  reason: string;
  approvedBy?: string | null;
  createdBy: string;
  createdAt: string;
}

export interface TraceHeader {
  id: string;
  qrLabelId: string;
  qrCode: string;
  currentLocationId?: string | null;
  currentStatus: string;
  createdAt: string;
}

export interface TraceDetail {
  id: string;
  traceId: string;
  event: TraceEventType;
  partNumberId?: string | null;
  lotNo?: string | null;
  qty?: number | null;
  locationId?: string | null;
  machineId?: string | null;
  userId?: string | null;
  eventAt: string;
  payload?: Record<string, unknown>;
}

export interface AlertRecord {
  id: string;
  type: AlertType;
  partNumberId?: string | null;
  message: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  isResolved: boolean;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  alertId?: string | null;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditTrail {
  id: number;
  userId: string;
  username: string;
  action: string;
  entity: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  at: string;
}

export interface DashboardSummary {
  totalOnHand: number;
  totalParts: number;
  shortageCount: number;
  openPrCount: number;
  issuedTodayCount: number;
  kittedReadyCount: number;
  usageByLine: Array<{
    lineCode: string;
    lineName: string;
    totalQty: number;
    issueCount: number;
  }>;
  agingBuckets: Array<{
    bucket: string;
    qty: number;
    lotCount: number;
  }>;
  shortageItems: StockSummary[];
  recentEvents: Array<{
    id: string;
    type: MovementType;
    partNo: string;
    qty: number;
    locationName: string;
    qrCode?: string | null;
    createdAt: string;
    userName: string;
  }>;
}

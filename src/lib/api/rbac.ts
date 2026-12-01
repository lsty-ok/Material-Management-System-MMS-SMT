import { RoleCode, SessionUser } from '../../types/mms';
import { AppError } from './errors';

export type ResourceAction =
  | 'master:read'
  | 'master:write'
  | 'incoming:read'
  | 'incoming:write'
  | 'stock:read'
  | 'stock:adjust'
  | 'stock:lock'
  | 'pr:read'
  | 'pr:write'
  | 'pr:submit'
  | 'kitting:read'
  | 'kitting:write'
  | 'kitting:qr'
  | 'issue:read'
  | 'issue:create'
  | 'issue:receive'
  | 'usage:read'
  | 'usage:write'
  | 'return:read'
  | 'return:write'
  | 'traceability:read'
  | 'admin:users'
  | 'admin:audit'
  | 'alerts:read'
  | 'alerts:resolve';

const ROLE_PERMISSIONS: Record<RoleCode, ResourceAction[]> = {
  ADMIN: [
    'master:read',
    'master:write',
    'incoming:read',
    'incoming:write',
    'stock:read',
    'stock:adjust',
    'stock:lock',
    'pr:read',
    'pr:write',
    'pr:submit',
    'kitting:read',
    'kitting:write',
    'kitting:qr',
    'issue:read',
    'issue:create',
    'issue:receive',
    'usage:read',
    'usage:write',
    'return:read',
    'return:write',
    'traceability:read',
    'admin:users',
    'admin:audit',
    'alerts:read',
    'alerts:resolve',
  ],
  PPIC: [
    'master:read',
    'incoming:read',
    'stock:read',
    'pr:read',
    'pr:write',
    'pr:submit',
    'kitting:read',
    'issue:read',
    'usage:read',
    'return:read',
    'traceability:read',
    'alerts:read',
  ],
  WAREHOUSE: [
    'master:read',
    'incoming:read',
    'incoming:write',
    'stock:read',
    'stock:adjust',
    'stock:lock',
    'pr:read',
    'kitting:read',
    'kitting:write',
    'kitting:qr',
    'issue:read',
    'issue:create',
    'usage:read',
    'return:read',
    'traceability:read',
    'alerts:read',
    'alerts:resolve',
  ],
  LINE: [
    'master:read',
    'pr:read',
    'kitting:read',
    'issue:read',
    'issue:receive',
    'usage:read',
    'usage:write',
    'return:read',
    'return:write',
    'traceability:read',
    'alerts:read',
  ],
  MANAGEMENT: [
    'master:read',
    'incoming:read',
    'stock:read',
    'pr:read',
    'kitting:read',
    'issue:read',
    'usage:read',
    'return:read',
    'traceability:read',
    'admin:audit',
    'alerts:read',
  ],
};

export function getPermissionsForRole(roleCode: RoleCode): ResourceAction[] {
  return ROLE_PERMISSIONS[roleCode] ?? [];
}

export function hasPermission(user: Pick<SessionUser, 'roleCode'>, action: ResourceAction): boolean {
  return ROLE_PERMISSIONS[user.roleCode]?.includes(action) ?? false;
}

export function assertPermission(user: SessionUser | null, action: ResourceAction): asserts user is SessionUser {
  if (!user) {
    throw new AppError('UNAUTHORIZED', 'Sesi login tidak ditemukan atau telah berakhir.', 401);
  }
  if (!hasPermission(user, action)) {
    throw new AppError(
      'FORBIDDEN',
      `Role ${user.roleCode} tidak memiliki izin untuk aksi (${action}).`,
      403
    );
  }
}

export function assertLineScope(user: SessionUser, targetLineId: string): void {
  // BR-71: Line Operator hanya melihat/mengakses data line yang ditugaskan
  if (user.roleCode === 'LINE' && user.assignedLineId && user.assignedLineId !== targetLineId) {
    throw new AppError(
      'LINE_SCOPE_MISMATCH',
      'Operator Line hanya diizinkan memproses material untuk line yang ditugaskan.',
      403
    );
  }
}

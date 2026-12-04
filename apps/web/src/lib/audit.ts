import prisma from './prisma';

export interface AuditLogInput {
  action: string;
  entity: string;
  entityId?: string | null;
  userId: string;
  details?: Record<string, unknown> | string | null;
  ipAddress?: string | null;
}

/**
 * Enregistre une entrée d'audit dans SQLite en sérialisant les détails JSON.
 */
export async function recordAuditLog(input: AuditLogInput) {
  const serializedDetails =
    input.details === undefined || input.details === null
      ? null
      : typeof input.details === 'string'
      ? input.details
      : JSON.stringify(input.details);

  return prisma.auditLog.create({
    data: {
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      userId: input.userId,
      details: serializedDetails,
      ipAddress: input.ipAddress ?? null,
    },
  });
}

/**
 * Désérialise de façon sûre la colonne details d'un AuditLog SQLite.
 */
export function parseAuditDetails(raw: string | null | undefined): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

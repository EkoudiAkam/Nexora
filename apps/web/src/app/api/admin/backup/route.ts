import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import prisma, { getResolvedSqliteFilePath } from '@/lib/prisma';
import { recordAuditLog } from '@/lib/audit';
import path from 'path';
import fs from 'fs';
import os from 'os';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }

    if (user.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Accès réservé aux administrateurs du système Nexora' },
        { status: 403 }
      );
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `nexora_backup_${timestamp}.db`;
    const tempFilePath = path.join(os.tmpdir(), `${timestamp}-${Math.random().toString(36).slice(2, 8)}.db`);

    let fileContent: Buffer;
    try {
      const escapedPath = tempFilePath.replace(/'/g, "''");
      await prisma.$executeRawUnsafe(`VACUUM INTO '${escapedPath}'`);
      fileContent = await fs.promises.readFile(tempFilePath);
    } catch {
      const dbPath = getResolvedSqliteFilePath();
      if (!dbPath || !fs.existsSync(dbPath)) {
        throw new Error('Fichier de base SQLite introuvable');
      }
      fileContent = await fs.promises.readFile(dbPath);
    } finally {
      await fs.promises.unlink(tempFilePath).catch(() => {});
    }

    await recordAuditLog({
      action: 'DATABASE_BACKUP_DOWNLOADED',
      entity: 'Database',
      entityId: 'nexora.db',
      userId: user.id,
      details: {
        filename,
        sizeBytes: fileContent.length,
        databaseEngine: 'SQLite Local',
        downloadedAt: new Date().toISOString(),
      },
    });

    return new NextResponse(new Uint8Array(fileContent), {
      status: 200,
      headers: {
        'Content-Type': 'application/x-sqlite3',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': fileContent.length.toString(),
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: `Erreur lors de la génération de la sauvegarde : ${(error as Error).message}` },
      { status: 500 }
    );
  }
}

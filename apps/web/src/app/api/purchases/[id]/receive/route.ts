import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export async function POST(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const purchase = await prisma.purchaseOrder.findUnique({
      where: { id: params.id },
      include: { items: true, supplier: true },
    });

    if (!purchase) {
      return NextResponse.json({ error: 'Commande fournisseur introuvable' }, { status: 404 });
    }
    if (!isDemoAccount(user.email) && purchase.userId && purchase.userId !== user.id) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }
    if (purchase.status === 'RECEPTIONNE') {
      return NextResponse.json({ error: 'Cette commande a déjà été réceptionnée en stock' }, { status: 409 });
    }
    if (purchase.status === 'ANNULE') {
      return NextResponse.json({ error: 'Une commande annulée ne peut pas être réceptionnée' }, { status: 409 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      for (const item of purchase.items) {
        const qty = Number(item.quantityOrdered);
        await tx.purchaseItem.update({
          where: { id: item.id },
          data: { quantityReceived: qty },
        });

        if (item.productId && qty > 0) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stockQuantity: { increment: qty } },
          });

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              type: 'PURCHASE',
              quantity: qty,
              reason: `Réception commande ${purchase.reference}`,
              reference: purchase.reference,
              userId: user.id,
            },
          });
        }
      }

      return await tx.purchaseOrder.update({
        where: { id: purchase.id },
        data: {
          status: 'RECEPTIONNE',
          receivedDate: new Date(),
        },
        include: { supplier: true, items: true },
      });
    });

    await recordAuditLog({
      action: 'RECEIVE_PURCHASE_STOCK',
      entity: 'PurchaseOrder',
      entityId: purchase.id,
      userId: user.id,
      details: {
        reference: purchase.reference,
        supplierName: purchase.supplier?.name,
        itemsCount: purchase.items.length,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

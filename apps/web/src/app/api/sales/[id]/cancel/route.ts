import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, getCompanySettingsForUser, isDemoAccount } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const reason = String(body?.reason || 'Annulation commerciale / Avoir client').trim();

    const sale = await prisma.sale.findUnique({
      where: { id: params.id },
      include: { items: true, customer: true },
    });

    if (!sale) {
      return NextResponse.json({ error: 'Vente introuvable' }, { status: 404 });
    }
    if (!isDemoAccount(user.email) && sale.userId !== user.id) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }
    if (sale.status === 'ANNULEE') {
      return NextResponse.json({ error: 'Cette facture est déjà annulée' }, { status: 409 });
    }

    const now = new Date();
    const isClosed = await prisma.monthlyClosing.findFirst({
      where: {
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        isLocked: true,
        ...(isDemoAccount(user.email) ? {} : { closedByUserId: user.id }),
      },
    });
    if (isClosed) {
      return NextResponse.json(
        { error: `Période comptable ${now.getMonth() + 1}/${now.getFullYear()} verrouillée.` },
        { status: 403 }
      );
    }

    const company = await getCompanySettingsForUser(user);
    const avPrefix = company?.creditNotePrefix || 'AV-';
    const count = await prisma.creditNote.count();
    const uniqueSuffix = `${String(count + 1).padStart(4, '0')}-${String(Date.now()).slice(-3)}`;
    const avRef = `${avPrefix}${now.getFullYear()}-${uniqueSuffix}`;

    const result = await prisma.$transaction(async (tx) => {
      const creditNote = await tx.creditNote.create({
        data: {
          reference: avRef,
          saleId: sale.id,
          customerId: sale.customerId,
          amount: sale.totalTTC,
          reason,
        },
      });

      const paid = Number(sale.paidAmount);
      if (paid > 0) {
        await tx.refund.create({
          data: {
            reference: `RMB-${now.getFullYear()}-${uniqueSuffix}`,
            saleId: sale.id,
            amount: paid,
            reason,
            creditNoteId: creditNote.id,
            userId: user.id,
          },
        });
      }

      for (const item of sale.items) {
        if (item.productId) {
          const qty = Number(item.quantity) || 0;
          if (qty > 0) {
            await tx.product.update({
              where: { id: item.productId },
              data: { stockQuantity: { increment: qty } },
            });
            await tx.stockMovement.create({
              data: {
                productId: item.productId,
                type: 'RETURN',
                quantity: qty,
                reason: `Annulation facture ${sale.invoiceNumber || sale.reference} (${avRef})`,
                reference: avRef,
                userId: user.id,
              },
            });
          }
        }
      }

      const updatedSale = await tx.sale.update({
        where: { id: sale.id },
        data: {
          status: 'ANNULEE',
          remainingBalance: 0,
        },
        include: { customer: true, items: true, payments: true, creditNotes: true },
      });

      return { sale: updatedSale, creditNote };
    });

    await recordAuditLog({
      action: 'CANCEL_SALE_WITH_CREDIT_NOTE',
      entity: 'Sale',
      entityId: sale.id,
      userId: user.id,
      details: {
        saleReference: sale.reference,
        creditNoteReference: result.creditNote.reference,
        reason,
      },
    });

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, getCompanySettingsForUser, isDemoAccount } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export async function POST(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const quote = await prisma.quote.findUnique({
      where: { id: params.id },
      include: { items: true, customer: true },
    });

    if (!quote) {
      return NextResponse.json({ error: 'Devis introuvable' }, { status: 404 });
    }
    if (!isDemoAccount(user.email) && quote.userId && quote.userId !== user.id) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }
    if (quote.status === 'CONVERTI' || quote.convertedSaleId) {
      return NextResponse.json({ error: 'Ce devis a déjà été converti en facture' }, { status: 409 });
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
    const vatRate = Number(company?.defaultVatRate ?? 18);
    const invPrefix = company?.invoicePrefix || 'FAC-';
    const year = now.getFullYear();

    const count = await prisma.sale.count();
    const uniqueSuffix = `${String(count + 1).padStart(4, '0')}-${String(Date.now()).slice(-3)}`;
    const reference = `VTE-${year}-${uniqueSuffix}`;
    const invoiceNumber = `${invPrefix}${year}-${uniqueSuffix}`;

    let subtotalHT = 0;
    let taxAmount = 0;
    let totalTTC = 0;

    const saleItems = quote.items.map((it) => {
      const qty = Number(it.quantity) || 1;
      const unitPrice = Number(it.unitPrice) || 0;
      const itemHT = qty * unitPrice;
      const itemTax = itemHT * (vatRate / 100);
      const itemTTC = itemHT + itemTax;
      subtotalHT += itemHT;
      taxAmount += itemTax;
      totalTTC += itemTTC;

      return {
        productId: it.productId,
        productName: it.productName,
        quantity: qty,
        unitPrice,
        taxRate: vatRate,
        totalHT: itemHT,
        totalTTC: itemTTC,
      };
    });

    const sale = await prisma.$transaction(async (tx) => {
      const createdSale = await tx.sale.create({
        data: {
          reference,
          invoiceNumber,
          customerId: quote.customerId,
          userId: user.id,
          subtotalHT,
          taxAmount,
          totalTTC,
          paidAmount: 0,
          remainingBalance: totalTTC,
          status: 'CONFIRMEE',
          notes: quote.notes
            ? `${quote.notes} (Converti depuis ${quote.reference})`
            : `Converti depuis devis ${quote.reference}`,
          items: { create: saleItems },
        },
        include: { customer: true, items: true },
      });

      for (const item of quote.items) {
        if (item.productId) {
          const qty = Number(item.quantity) || 0;
          if (qty > 0) {
            await tx.product.update({
              where: { id: item.productId },
              data: { stockQuantity: { decrement: qty } },
            });
            await tx.stockMovement.create({
              data: {
                productId: item.productId,
                type: 'SALE',
                quantity: -qty,
                reason: `Conversion devis ${quote.reference} -> ${invoiceNumber}`,
                reference: invoiceNumber,
                userId: user.id,
              },
            });
          }
        }
      }

      await tx.quote.update({
        where: { id: quote.id },
        data: {
          status: 'CONVERTI',
          convertedSaleId: createdSale.id,
        },
      });

      return createdSale;
    });

    await recordAuditLog({
      action: 'CONVERT_QUOTE_TO_SALE',
      entity: 'Quote',
      entityId: quote.id,
      userId: user.id,
      details: {
        quoteReference: quote.reference,
        saleId: sale.id,
        invoiceNumber: sale.invoiceNumber,
        totalTTC: Number(sale.totalTTC),
      },
    });

    return NextResponse.json(sale, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

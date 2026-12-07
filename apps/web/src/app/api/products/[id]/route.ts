import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const existing = await prisma.product.findUnique({ where: { id: params.id } });
    if (!existing) {
      return NextResponse.json({ error: 'Produit introuvable' }, { status: 404 });
    }
    if (!isDemoAccount(user.email) && existing.userId && existing.userId !== user.id) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    const body = await req.json();
    const {
      name,
      sku,
      description,
      category,
      type,
      purchasePrice,
      sellingPrice,
      alertThreshold,
      unit,
      active,
      stockAdjustment,
    } = body;

    const updated = await prisma.$transaction(async (tx) => {
      let nextStock = Number(existing.stockQuantity);
      let movementQty = 0;
      let movementType = 'ADJUSTMENT';

      if (stockAdjustment && stockAdjustment.quantity !== undefined) {
        const qty = Number(stockAdjustment.quantity) || 0;
        const mode = stockAdjustment.mode || 'ADD';
        if (mode === 'ADD') {
          movementQty = Math.abs(qty);
          nextStock = nextStock + movementQty;
          movementType = 'IN';
        } else if (mode === 'SUBTRACT') {
          movementQty = -Math.abs(qty);
          nextStock = Math.max(0, nextStock - Math.abs(qty));
          movementType = 'OUT';
        } else if (mode === 'SET') {
          movementQty = qty - nextStock;
          nextStock = Math.max(0, qty);
          movementType = 'ADJUSTMENT';
        }
      }

      const product = await tx.product.update({
        where: { id: params.id },
        data: {
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(sku !== undefined ? { sku: String(sku).trim() } : {}),
          ...(description !== undefined ? { description: description ? String(description).trim() : null } : {}),
          ...(category !== undefined ? { category: String(category).trim() } : {}),
          ...(type !== undefined ? { type } : {}),
          ...(purchasePrice !== undefined ? { purchasePrice: Number(purchasePrice) || 0 } : {}),
          ...(sellingPrice !== undefined ? { sellingPrice: Number(sellingPrice) || 0 } : {}),
          ...(alertThreshold !== undefined ? { alertThreshold: Number(alertThreshold) || 0 } : {}),
          ...(unit !== undefined ? { unit: String(unit).trim() || 'unité' } : {}),
          ...(active !== undefined ? { active: Boolean(active) } : {}),
          ...(stockAdjustment ? { stockQuantity: nextStock } : {}),
        },
      });

      if (stockAdjustment && movementQty !== 0) {
        await tx.stockMovement.create({
          data: {
            productId: product.id,
            type: movementType,
            quantity: movementQty,
            reason: stockAdjustment.reason ? String(stockAdjustment.reason).trim() : 'Ajustement manuel inventaire',
            userId: user.id,
          },
        });
      }

      return product;
    });

    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const existing = await prisma.product.findUnique({
      where: { id: params.id },
      include: {
        _count: { select: { saleItems: true, purchaseItems: true, quoteItems: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Produit introuvable' }, { status: 404 });
    }
    if (!isDemoAccount(user.email) && existing.userId && existing.userId !== user.id) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    if (
      existing._count.saleItems > 0 ||
      existing._count.purchaseItems > 0 ||
      existing._count.quoteItems > 0
    ) {
      await prisma.product.update({
        where: { id: params.id },
        data: { active: false },
      });
      return NextResponse.json({
        success: true,
        archived: true,
        message: 'Produit archivé car utilisé dans des documents existants.',
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.stockMovement.deleteMany({ where: { productId: params.id } });
      await tx.product.delete({ where: { id: params.id } });
    });

    return NextResponse.json({ success: true, archived: false });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

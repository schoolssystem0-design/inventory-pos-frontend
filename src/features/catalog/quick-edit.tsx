"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { AmountInput, Field, Select } from "@/components/ui/fields";
import { Skeleton } from "@/components/ui/layout";
import { ApiError, api, errorMessage, type Schemas } from "@/lib/api/client";
import { P, useCan, useShop } from "@/lib/shop-context";

type Product = Schemas["ProductView"];
type Stock = Schemas["ProductStockView"];
type Edits = { price?: string; cost?: string; qty?: string };

/**
 * Change a product's selling price, cost price and quantity in one place. Price and cost go to the product; the
 * quantity is set by posting the difference as a stock adjustment, so it shows in Movements.
 */
export function QuickEdit({ productId, name, onClose }: { productId: number; name: string; onClose: () => void }) {
  const can = useCan();
  const shop = useShop();
  const client = useQueryClient();
  const product = useQuery({ queryKey: ["product", productId], queryFn: () => api<Product>(`/products/${productId}`) });
  const stock = useQuery({
    queryKey: ["product-stock", productId],
    queryFn: () => api<Stock>(`/stock/products/${productId}`),
  });
  const canPrices = can(P.CATALOG_PRICES);
  const canCost = can(P.COST_VIEW) && canPrices;
  const canQty = can(P.STOCK_ADJUST);
  const [branchId, setBranchId] = React.useState(
    String(shop.branches.find((b) => b.isDefault)?.id ?? shop.branches[0]?.id ?? ""),
  );
  // Only what the user typed; everything else shows what is saved.
  const [edits, setEdits] = React.useState<Edits>({});
  const [error, setError] = React.useState<ApiError | null>(null);

  const p = product.data;
  // "10.000" from the server reads as "10".
  const there = String(Number(stock.data?.branches.find((b) => String(b.branchId) === branchId)?.qty ?? 0));
  const price = edits.price ?? p?.price ?? "";
  const cost = edits.cost ?? p?.costAvg ?? "";
  const qty = edits.qty ?? there;
  const tracked = p?.kind === "SERIAL" || p?.kind === "BATCH";

  const save = useMutation({
    mutationFn: async () => {
      if (!p) return;
      const body: Record<string, unknown> = { version: p.version };
      if (canPrices && edits.price !== undefined && price !== p.price) {
        body.price = price;
        body.priceChangeReason = "Quick edit";
      }
      if (canCost && edits.cost !== undefined && cost.trim() && cost !== p.costAvg) body.costPrice = cost.trim();
      if (Object.keys(body).length > 1) await api(`/products/${p.id}`, { method: "PATCH", body });
      const diff = Number(qty || 0) - Number(there);
      if (canQty && !tracked && edits.qty !== undefined && branchId && Math.abs(diff) > 1e-9) {
        // Reason OTHER takes its direction from the sign: plus brings stock in, minus takes it out.
        await api("/adjustments", {
          method: "POST",
          body: {
            branchId: Number(branchId),
            reason: "OTHER",
            note: "Quick edit",
            lines: [
              {
                productId: p.id,
                qty: String(Number(diff.toFixed(3))),
                unitCost: diff > 0 && canCost ? cost : undefined,
              },
            ],
          },
        });
      }
    },
    onSuccess: () => {
      toast.success("Saved");
      for (const key of ["products", "product", "stock", "product-stock"])
        client.invalidateQueries({ queryKey: [key] });
      onClose();
    },
    onError: (e) => {
      setError(e instanceof ApiError ? e : null);
      toast.error(errorMessage(e));
    },
  });

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Quick edit: ${name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!p || !stock.data}>
            Save
          </Button>
        </>
      }
    >
      {!p || !stock.data ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {canPrices && (
            <Field label="Selling price (Rs)" error={error?.field("price")}>
              <AmountInput value={price} onChange={(e) => setEdits({ ...edits, price: e.target.value })} />
            </Field>
          )}
          {canCost && (
            <Field
              label="Purchase (cost) price (Rs)"
              hint="Purchases update it by themselves; change it only to correct it"
              error={error?.field("costPrice")}
            >
              <AmountInput value={cost} onChange={(e) => setEdits({ ...edits, cost: e.target.value })} />
            </Field>
          )}
          {canQty && !tracked && p.kind !== "SERVICE" && (
            <>
              {shop.branches.length > 1 && (
                <Field label="Branch">
                  <Select
                    value={branchId}
                    onChange={(e) => {
                      setBranchId(e.target.value);
                      setEdits({ ...edits, qty: undefined });
                    }}
                  >
                    {shop.branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              <Field
                label={`Quantity on hand (${p.unitName})`}
                hint={`Now ${there}. Type what is really there; the difference is recorded as an adjustment.`}
              >
                <AmountInput value={qty} onChange={(e) => setEdits({ ...edits, qty: e.target.value })} />
              </Field>
            </>
          )}
          {canQty && tracked && (
            <p className="text-sm text-muted sm:col-span-2">
              This item is tracked by {p.kind === "SERIAL" ? "IMEI / serial number" : "batch"}. Add stock from Purchases
              or Opening stock instead.
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}

"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Badge, Empty, ErrorState, PageHeader, Panel, StatCard, Table, TableSkeleton, Td, Th } from "@/components/ui/layout";
import { api, errorMessage, type Schemas } from "@/lib/api/client";
import { date, money, plural } from "@/lib/format";
import { consoleHref } from "@/lib/routing";

type Invoice = Schemas["InvoiceView"];

/** BIL-06: every shop with an unpaid invoice past its due date, oldest first. */
export default function OverduePage() {
  const invoices = useQuery({
    queryKey: ["platform-open-invoices"],
    queryFn: () => api<Invoice[]>("/platform/subscription-invoices?status=OPEN"),
  });
  // The billing day runs on Pakistan time.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
  const shops = new Map<number, { id: number; code: string; name: string; invoices: number; balance: number; oldest: string }>();
  for (const i of invoices.data ?? []) {
    if (i.dueOn >= today) continue;
    const row = shops.get(i.shopId) ?? { id: i.shopId, code: i.shopCode, name: i.shopName, invoices: 0, balance: 0, oldest: i.dueOn };
    row.invoices += 1;
    row.balance += Number(i.balance);
    if (i.dueOn < row.oldest) row.oldest = i.dueOn;
    shops.set(i.shopId, row);
  }
  const rows = [...shops.values()].sort((a, b) => a.oldest.localeCompare(b.oldest));
  const total = rows.reduce((sum, r) => sum + r.balance, 0);
  const daysLate = (due: string) => Math.round((Date.parse(today) - Date.parse(due)) / 86_400_000);

  return (
    <>
      <PageHeader title="Overdue shops" description="Shops with an unpaid invoice past its due date. Open a shop to record the payment." />
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <StatCard label="Shops overdue" value={rows.length} tone={rows.length ? "warn" : undefined} />
        <StatCard label="Total unpaid" value={money(total.toFixed(2))} tone={rows.length ? "warn" : undefined} />
      </div>
      <Panel padded={false}>
        {invoices.isPending ? (
          <TableSkeleton />
        ) : invoices.isError ? (
          <ErrorState message={errorMessage(invoices.error)} onRetry={() => invoices.refetch()} />
        ) : rows.length === 0 ? (
          <Empty title="Nothing overdue" description="Every invoice past its due date has been paid." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Shop</Th>
                <Th>Oldest due</Th>
                <Th>Late by</Th>
                <Th align="right">Invoices</Th>
                <Th align="right">Unpaid</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-raised/40">
                  <Td>
                    <Link href={consoleHref(`/shops/${r.id}`)} className="font-medium hover:text-aqua">
                      {r.name}
                    </Link>
                    <p className="font-mono text-xs text-faint">{r.code}</p>
                  </Td>
                  <Td className="text-muted">{date(r.oldest)}</Td>
                  <Td>
                    <Badge tone={daysLate(r.oldest) > 7 ? "bad" : "warn"}>{plural(daysLate(r.oldest), "day")}</Badge>
                  </Td>
                  <Td align="right">{r.invoices}</Td>
                  <Td align="right">{money(r.balance.toFixed(2), false)}</Td>
                  <Td align="right">
                    <Link href={`${consoleHref(`/shops/${r.id}`)}?tab=invoices`} className="text-sm text-aqua hover:underline">
                      Record payment
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </>
  );
}

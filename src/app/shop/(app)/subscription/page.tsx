"use client";

import { useQuery } from "@tanstack/react-query";
import { Status } from "@/components/status";
import { Empty, ErrorState, PageHeader, Panel, Table, TableSkeleton, Td, Th } from "@/components/ui/layout";
import { api, errorMessage, type Schemas } from "@/lib/api/client";
import { BRAND } from "@/lib/brand";
import { date, label, money } from "@/lib/format";
import { useShop } from "@/lib/shop-context";

/** The shop's SelectCode invoices (BIL-05). Payment is made to SelectCode directly. */
export default function SubscriptionPage() {
  const shop = useShop();
  const invoices = useQuery({ queryKey: ["my-invoices"], queryFn: () => api<Schemas["InvoiceView"][]>("/subscription/invoices") });
  return (
    <>
      <PageHeader
        title="Subscription"
        description={`${label(shop.shop.status)}${shop.shop.trialEndsOn ? ` · trial ends ${date(shop.shop.trialEndsOn)}` : ""}`}
      />
      {shop.banners.map((b, i) => (
        <p key={i} className="mb-3 rounded-xl bg-warn/10 px-4 py-3 text-sm text-warn">
          {b.message}
        </p>
      ))}
      {shop.shop.status === "READ_ONLY" && (
        <p className="mb-4 rounded-xl bg-bad/10 px-4 py-3 text-sm text-bad">
          The shop is read-only: you can see and export everything, but new sales and changes are blocked until the invoice is paid.
        </p>
      )}
      <Panel
        padded={false}
        title="Invoices"
        description={`Pay by bank transfer, JazzCash or Easypaisa to ${BRAND.company}; we mark it paid and send a receipt.`}
      >
        {invoices.isPending ? (
          <TableSkeleton />
        ) : invoices.isError ? (
          <ErrorState message={errorMessage(invoices.error)} />
        ) : invoices.data.length === 0 ? (
          <Empty title="No invoices yet" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Invoice</Th>
                <Th>Period</Th>
                <Th>Due</Th>
                <Th align="right">Total</Th>
                <Th align="right">Balance</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {invoices.data.map((i) => (
                <tr key={i.id}>
                  <Td className="font-mono">{i.number}</Td>
                  <Td className="text-muted">
                    {date(i.periodFrom)} – {date(i.periodTo)}
                  </Td>
                  <Td className="text-muted">{date(i.dueOn)}</Td>
                  <Td align="right">{money(i.total, false)}</Td>
                  <Td align="right">{money(i.balance, false)}</Td>
                  <Td>
                    <Status value={i.status} />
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

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { AmountInput, Field, Input, Select } from "@/components/ui/fields";
import { Empty, ErrorState, Panel, Table, TableSkeleton, Td, Th } from "@/components/ui/layout";
import { ApiError, api, errorMessage, type Schemas } from "@/lib/api/client";
import { date, label, money } from "@/lib/format";

type Invoice = Schemas["InvoiceView"];
type Profile = Schemas["ShopProfile"];

const today = () => new Date().toISOString().slice(0, 10);

/** BIL-05..07: a shop's subscription invoices, payments received, extra invoices and the status override. */
export function BillingTab({ shop, canBill, canManage }: { shop: Profile; canBill: boolean; canManage: boolean }) {
  const client = useQueryClient();
  const [paying, setPaying] = React.useState<Invoice | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [overriding, setOverriding] = React.useState(false);
  const key = ["platform-shop-invoices", shop.id];
  const invoices = useQuery({
    queryKey: key,
    queryFn: () => api<Invoice[]>(`/platform/subscription-invoices?shopId=${shop.id}`),
  });
  // A payment can move the due date and status, so the shop profile is refreshed too.
  const refresh = () => {
    client.invalidateQueries({ queryKey: key });
    client.invalidateQueries({ queryKey: ["platform-shop", String(shop.id)] });
    client.invalidateQueries({ queryKey: ["platform-shops"] });
  };

  return (
    <>
      <Panel
        title="Invoices and payments"
        description={`Status ${label(shop.status)}${shop.subscription ? ` · next due ${date(shop.subscription.nextDueOn)}` : ""}. Renewal invoices are made automatically 7 days before the due date.`}
        padded={false}
        actions={
          <div className="flex gap-2">
            {canManage && (
              <Button size="sm" variant="ghost" onClick={() => setOverriding(true)}>
                Change status
              </Button>
            )}
            {canBill && (
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus /> New invoice
              </Button>
            )}
          </div>
        }
      >
        {invoices.isPending ? (
          <TableSkeleton />
        ) : invoices.isError ? (
          <ErrorState message={errorMessage(invoices.error)} onRetry={() => invoices.refetch()} />
        ) : invoices.data.length === 0 ? (
          <Empty title="No invoices yet" description="The first renewal invoice appears 7 days before the due date." />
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
                <Th />
              </tr>
            </thead>
            <tbody>
              {invoices.data.map((i) => (
                <tr key={i.id}>
                  <Td>
                    <span className="font-mono">{i.number}</span>
                    <p className="text-xs text-faint">
                      {label(i.kind)}
                      {i.note ? ` · ${i.note}` : ""}
                    </p>
                  </Td>
                  <Td className="text-muted">
                    {date(i.periodFrom)} – {date(i.periodTo)}
                  </Td>
                  <Td className="text-muted">{date(i.dueOn)}</Td>
                  <Td align="right">{money(i.total, false)}</Td>
                  <Td align="right">{money(i.balance, false)}</Td>
                  <Td>
                    <Status value={i.status} />
                  </Td>
                  <Td align="right">
                    {canBill && i.status === "OPEN" && (
                      <Button size="sm" variant="secondary" onClick={() => setPaying(i)}>
                        Record payment
                      </Button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
      {paying && <PaymentDialog invoice={paying} onClose={() => setPaying(null)} onDone={refresh} />}
      {creating && <InvoiceDialog shopId={shop.id} onClose={() => setCreating(false)} onDone={refresh} />}
      {overriding && <StatusDialog shop={shop} onClose={() => setOverriding(false)} onDone={refresh} />}
    </>
  );
}

function PaymentDialog({ invoice, onClose, onDone }: { invoice: Invoice; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = React.useState({ amount: invoice.balance, method: "CASH", reference: "", receivedOn: today() });
  const [error, setError] = React.useState<ApiError | null>(null);
  const save = useMutation({
    mutationFn: () => api<Invoice>(`/platform/subscription-invoices/${invoice.id}/payments`, { method: "POST", body: form }),
    onSuccess: (r) => {
      toast.success(r.status === "PAID" ? "Paid in full. The shop is active again." : "Payment recorded");
      onDone();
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
      title={`Payment for ${invoice.number}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending}>
            Save payment
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-muted">
        Total {money(invoice.total)} · balance {money(invoice.balance)}. Paying the whole renewal moves the next due date forward.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount received (Rs)" error={error?.field("amount")}>
          <AmountInput value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </Field>
        <Field label="Method" error={error?.field("method")}>
          <Select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
            <option value="CASH">Cash</option>
            <option value="BANK">Bank transfer</option>
            <option value="JAZZCASH">JazzCash</option>
            <option value="EASYPAISA">Easypaisa</option>
            <option value="CHEQUE">Cheque</option>
          </Select>
        </Field>
        <Field label="Reference" hint="Transaction or cheque number">
          <Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
        </Field>
        <Field label="Received on">
          <Input type="date" value={form.receivedOn} onChange={(e) => setForm({ ...form, receivedOn: e.target.value })} />
        </Field>
      </div>
    </Dialog>
  );
}

function InvoiceDialog({ shopId, onClose, onDone }: { shopId: number; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = React.useState({ amount: "", dueOn: today(), note: "" });
  const [error, setError] = React.useState<ApiError | null>(null);
  const save = useMutation({
    mutationFn: () => api<Invoice>(`/platform/shops/${shopId}/invoices`, { method: "POST", body: form }),
    onSuccess: (r) => {
      toast.success(`Invoice ${r.number} made`);
      onDone();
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
      title="New invoice"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!form.amount}>
            Make invoice
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (Rs)" error={error?.field("amount")}>
          <AmountInput value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </Field>
        <Field label="Due on">
          <Input type="date" value={form.dueOn} onChange={(e) => setForm({ ...form, dueOn: e.target.value })} />
        </Field>
        <Field label="What for" hint="e.g. Setup fee, extra training" className="sm:col-span-2">
          <Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </Field>
      </div>
    </Dialog>
  );
}

function StatusDialog({ shop, onClose, onDone }: { shop: Profile; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = React.useState({ status: shop.status === "ACTIVE" ? "READ_ONLY" : "ACTIVE", reason: "" });
  const [error, setError] = React.useState<ApiError | null>(null);
  const save = useMutation({
    mutationFn: () => api(`/platform/shops/${shop.id}/status`, { method: "POST", body: form }),
    onSuccess: () => {
      toast.success("Status changed");
      onDone();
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
      title="Change status"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!form.reason.trim()}>
            Change status
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-muted">
        Overrides the automatic status until the next nightly check. To stop a shop completely, use Suspend or close.
      </p>
      <div className="grid gap-4">
        <Field label="New status" error={error?.field("status")}>
          <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="TRIAL">Trial</option>
            <option value="ACTIVE">Active</option>
            <option value="GRACE">Grace</option>
            <option value="READ_ONLY">Read-only</option>
          </Select>
        </Field>
        <Field label="Reason" required error={error?.field("reason")}>
          <Input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
        </Field>
      </div>
    </Dialog>
  );
}

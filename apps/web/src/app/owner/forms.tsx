'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { login, createKiosk, updateKiosk, setPaper, rotateKey, orderAction, type ActionState } from './actions';

function Submit({ children, className = 'btn-primary' }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending}>
      {pending ? 'Working…' : children}
    </button>
  );
}

function Message({ state }: { state: ActionState }) {
  if (!state) return null;
  if (state.error) return <p role="alert" className="text-sm text-danger">{state.error}</p>;
  if (state.ok) return <p className="text-sm text-ok">{state.ok}</p>;
  return null;
}

export function LoginForm() {
  const [state, action] = useActionState(login, null);
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Owner password</span>
        <input className="input" type="password" name="password" autoComplete="current-password" required autoFocus />
      </label>
      <Message state={state} />
      <Submit className="btn-primary w-full">Sign in</Submit>
    </form>
  );
}

function DeviceKey({ code, deviceKey, appUrl }: { code: string; deviceKey: string; appUrl: string }) {
  const text = `PRINTQ_URL=${appUrl}\nPRINTQ_KIOSK_CODE=${code}\nPRINTQ_DEVICE_KEY=${deviceKey}`;
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-[12px] bg-ink p-5 text-white">
      <p className="font-semibold">Copy this onto the kiosk’s Raspberry Pi now</p>
      <p className="mt-1 text-sm text-white/60">
        Put it in <code>/etc/printq/agent.env</code>. The device key is shown only once.
      </p>
      <pre className="mt-4 overflow-x-auto rounded-xl bg-white/10 p-4 text-sm leading-relaxed">{text}</pre>
      <button
        type="button"
        className="btn btn-sm mt-3 bg-white text-ink"
        onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

export function CreateKioskForm({ appUrl }: { appUrl: string }) {
  const [state, action] = useActionState(createKiosk, null);
  if (state?.deviceKey && state.code)
    return (
      <div className="space-y-4 p-5">
        <p className="text-ok">
          Kiosk <strong>{state.code}</strong> created. Set its paper level and prices on its page.
        </p>
        <DeviceKey code={state.code} deviceKey={state.deviceKey} appUrl={appUrl} />
        <a href={`/owner/kiosks/${state.code}`} className="btn-primary">Open kiosk settings</a>
      </div>
    );
  return (
    <form action={action} className="grid gap-4 p-5 sm:grid-cols-2">
      <Field label="Name customers see" name="name" placeholder="Central Library" required />
      <Field label="Where it is" name="location" placeholder="Ground floor, near the entrance" />
      <Field label="Kiosk code (optional)" name="code" placeholder="Leave blank to generate" />
      <div className="flex flex-col justify-end gap-2 text-sm">
        <Check name="supports_colour" label="Colour printer" />
        <Check name="supports_duplex" label="Prints both sides" defaultChecked />
      </div>
      <div className="flex items-center gap-4 sm:col-span-2">
        <Submit>Create kiosk</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

export interface KioskFormValues {
  id: string;
  code: string;
  name: string;
  location: string;
  enabled: boolean;
  supports_colour: boolean;
  supports_duplex: boolean;
  rate_bw_paise: number;
  rate_colour_paise: number;
  duplex_discount_pct: number;
  cost_bw_paise: number;
  cost_colour_paise: number;
  paper_capacity: number;
  paper_level: number;
}

export function KioskSettingsForm({ k }: { k: KioskFormValues }) {
  const [state, action] = useActionState(updateKiosk, null);
  return (
    <form action={action} className="grid gap-4 p-5 sm:grid-cols-2">
      <input type="hidden" name="id" value={k.id} />
      <Field label="Name" name="name" defaultValue={k.name} required />
      <Field label="Location" name="location" defaultValue={k.location} />
      <Field label="Black and white price (₹ per page)" name="rate_bw" type="number" step="0.5" defaultValue={k.rate_bw_paise / 100} />
      <Field label="Colour price (₹ per page)" name="rate_colour" type="number" step="0.5" defaultValue={k.rate_colour_paise / 100} />
      <Field label="Both-sides discount (%)" name="duplex_discount_pct" type="number" defaultValue={k.duplex_discount_pct} />
      <Field label="Paper tray capacity (sheets)" name="paper_capacity" type="number" defaultValue={k.paper_capacity} />
      <Field label="Your cost, B&W (₹ per sheet)" name="cost_bw" type="number" step="0.05" defaultValue={k.cost_bw_paise / 100} hint="Paper and toner. Used for profit." />
      <Field label="Your cost, colour (₹ per sheet)" name="cost_colour" type="number" step="0.05" defaultValue={k.cost_colour_paise / 100} />
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm sm:col-span-2">
        <Check name="enabled" label="Taking orders" defaultChecked={k.enabled} />
        <Check name="supports_colour" label="Colour printer" defaultChecked={k.supports_colour} />
        <Check name="supports_duplex" label="Prints both sides" defaultChecked={k.supports_duplex} />
      </div>
      <div className="flex items-center gap-4 sm:col-span-2">
        <Submit>Save changes</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

export function PaperForm({ id, level }: { id: string; level: number }) {
  const [state, action] = useActionState(setPaper, null);
  return (
    <div className="space-y-3 p-5">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="full" value="1" />
        <Submit className="btn-accent">Tray refilled to full</Submit>
      </form>
      <form action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="id" value={id} />
        <Field label="Or set sheets left" name="paper_level" type="number" defaultValue={level} />
        <Submit className="btn-ghost">Set</Submit>
      </form>
      <Message state={state} />
    </div>
  );
}

export function RotateKeyForm({ id, appUrl }: { id: string; appUrl: string }) {
  const [state, action] = useActionState(rotateKey, null);
  return (
    <div className="space-y-4 p-5">
      {state?.deviceKey && state.code ? <DeviceKey code={state.code} deviceKey={state.deviceKey} appUrl={appUrl} /> : null}
      <form
        action={action}
        onSubmit={(e) => {
          if (!confirm('The kiosk will stop working until you copy the new key onto it. Continue?')) e.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={id} />
        <Submit className="btn-ghost">Create a new device key</Submit>
      </form>
      {state?.error ? <Message state={state} /> : null}
    </div>
  );
}

export function OrderActions({ id, canCancel, canRequeue, canRefund }: { id: string; canCancel: boolean; canRequeue: boolean; canRefund: boolean }) {
  const [state, action] = useActionState(orderAction, null);
  if (!canCancel && !canRequeue && !canRefund) return null;
  return (
    <form action={action} className="flex flex-wrap items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      {canRequeue ? (
        <button name="action" value="requeue" className="btn-ghost btn-sm">Print again</button>
      ) : null}
      {canCancel ? (
        <button
          name="action"
          value="cancel"
          className="btn-ghost btn-sm"
          onClick={(e) => !confirm('Cancel this order? If it was paid, the customer gets a full refund.') && e.preventDefault()}
        >
          Cancel
        </button>
      ) : null}
      {canRefund ? (
        <button
          name="action"
          value="refund"
          className="btn-ghost btn-sm"
          onClick={(e) => !confirm('Refund the rest of this payment to the customer?') && e.preventDefault()}
        >
          Refund
        </button>
      ) : null}
      {state?.error ? <span className="text-xs text-danger">{state.error}</span> : state?.ok ? <span className="text-xs text-ok">{state.ok}</span> : null}
    </form>
  );
}

function Field({ label, hint, ...props }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input className="input" {...props} />
      {hint ? <span className="mt-1 block text-xs text-faint">{hint}</span> : null}
    </label>
  );
}

function Check({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="inline-flex items-center gap-2">
      <input type="checkbox" className="size-4 accent-[#15171c]" {...props} />
      {label}
    </label>
  );
}

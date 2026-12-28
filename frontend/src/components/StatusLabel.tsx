import { AlertCircle, CheckCircle2, Clock, PackageCheck, XCircle } from 'lucide-react';

const STATUS_META: Record<
  string,
  { label: string; textClass: string; bgClass: string; Icon: typeof CheckCircle2 }
> = {
  PENDING: {
    label: 'Pending Review',
    textClass: 'text-amber-800',
    bgClass: 'bg-amber-50 border-amber-200',
    Icon: Clock,
  },
  CONFIRMED: {
    label: 'Confirmed',
    textClass: 'text-teal-800',
    bgClass: 'bg-teal-50 border-teal-200',
    Icon: CheckCircle2,
  },
  READY_FOR_PICKUP: {
    label: 'Ready for Pickup',
    textClass: 'text-emerald-800',
    bgClass: 'bg-emerald-50 border-emerald-200',
    Icon: PackageCheck,
  },
  PICKED_UP: {
    label: 'Picked Up',
    textClass: 'text-slate-700',
    bgClass: 'bg-slate-100 border-slate-200',
    Icon: CheckCircle2,
  },
  APPROVED: {
    label: 'Approved',
    textClass: 'text-emerald-800',
    bgClass: 'bg-emerald-50 border-emerald-200',
    Icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Rejected',
    textClass: 'text-red-800',
    bgClass: 'bg-red-50 border-red-200',
    Icon: XCircle,
  },
  CANCELLED: {
    label: 'Cancelled',
    textClass: 'text-slate-600',
    bgClass: 'bg-slate-100 border-slate-200',
    Icon: XCircle,
  },
  EXPIRED: {
    label: 'Expired',
    textClass: 'text-red-800',
    bgClass: 'bg-red-50 border-red-200',
    Icon: AlertCircle,
  },
  SUSPENDED: {
    label: 'Suspended',
    textClass: 'text-red-800',
    bgClass: 'bg-red-50 border-red-200',
    Icon: AlertCircle,
  },
};

export function StatusLabel({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? {
    label: status,
    textClass: 'text-slate-700',
    bgClass: 'bg-slate-100 border-slate-200',
    Icon: AlertCircle,
  };
  const Icon = meta.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border rounded-md whitespace-nowrap shrink-0 ${meta.bgClass} ${meta.textClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
} from "react";

import { cn } from "../lib/cn";
import { STATUS_LABEL, type UploadStatus } from "../types";

type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "danger";
type ButtonSize = "sm" | "md" | "lg" | "icon";

const buttonBase =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-[13px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.985]";

const buttonVariants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-white shadow-sm hover:bg-accent-ink",
  secondary: "border border-line bg-panel text-ink hover:bg-raised",
  ghost: "text-muted hover:bg-raised hover:text-ink",
  outline: "border border-line bg-transparent text-muted hover:border-accent/40 hover:text-ink",
  danger: "bg-danger text-white hover:bg-danger/90",
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3",
  md: "h-9 px-4",
  lg: "h-10 px-5 text-sm",
  icon: "h-9 w-9",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant = "secondary", size = "md", className, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonBase, buttonVariants[variant], buttonSizes[size], className)}
      {...props}
    />
  );
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-2xl border border-line bg-panel shadow-card transition-colors", className)}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 px-5 py-4", className)}>
      <div className="min-w-0">
        <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
        {description && <p className="mt-0.5 text-[11px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-lg border border-line bg-canvas px-3 text-[13px] text-ink placeholder:text-faint transition-colors focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/15 disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export function FieldLabel({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between">
      <label className="text-[12px] font-medium text-ink">{children}</label>
      {hint && <span className="font-mono text-[10px] text-faint">{hint}</span>}
    </div>
  );
}

export function Toggle({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={(event) => {
        event.stopPropagation();
        onChange();
      }}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full border border-transparent transition-colors",
        on ? "bg-accent" : "bg-line",
      )}
    >
      <span
        className={cn(
          "absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
          on && "translate-x-4",
        )}
      />
    </button>
  );
}

export function IconButton({
  children,
  onClick,
  title,
  active = false,
  disabled = false,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  title: string;
  active?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.();
      }}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-lg border text-muted transition-colors hover:bg-raised hover:text-ink disabled:pointer-events-none disabled:opacity-40",
        active ? "border-accent/40 bg-accent-soft/70 text-accent" : "border-line bg-panel",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function MiniPill({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 rounded-xl border border-line bg-canvas px-3 py-2">
      <div className="flex items-center gap-1.5 text-muted">
        {icon}
        <span className="truncate text-[10px]">{label}</span>
      </div>
      <div className="tabular truncate font-mono text-[17px] font-semibold leading-none text-ink">{value}</div>
    </div>
  );
}

export function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="truncate text-[13px] font-semibold text-ink">{title}</h3>
        {subtitle && <p className="mt-0.5 truncate text-[11px] text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

const statusStyles: Record<UploadStatus, string> = {
  queued: "border-line bg-raised text-muted",
  hashing: "border-warning/25 bg-warning/10 text-warning",
  uploading: "border-accent/25 bg-accent-soft text-accent",
  completed: "border-success/25 bg-success/10 text-success",
  canceled: "border-line bg-raised text-faint",
  paused: "border-warning/25 bg-warning/10 text-warning",
  failed: "border-danger/25 bg-danger/10 text-danger",
};

export function StatusBadge({ status }: { status: UploadStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        statusStyles[status],
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "uploading"
            ? "animate-pulse bg-accent"
            : status === "hashing"
              ? "animate-pulse bg-warning"
              : "bg-current",
        )}
      />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Progress({
  value,
  tone = "accent",
  className,
}: {
  value: number;
  tone?: "accent" | "success" | "danger" | "warning";
  className?: string;
}) {
  const color = {
    accent: "bg-accent",
    success: "bg-success",
    danger: "bg-danger",
    warning: "bg-warning",
  }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-line/70", className)}>
      <div
        className={cn("h-full rounded-full transition-[width] duration-300 ease-out", color)}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-line/60", className)} />;
}

import { ArrowUp, Database } from "lucide-react";
import { cn } from "../../lib/cn";

/** Accent tile with a dataset glyph and upload badge — sibling to the original app mark. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-accent text-white shadow-sm",
        className,
      )}
    >
      <Database className="h-[16px] w-[16px]" strokeWidth={2} />
      <span className="absolute -bottom-1 -right-1 flex h-3 w-3 items-center justify-center rounded-full bg-white text-accent shadow-sm">
        <ArrowUp className="h-2 w-2" strokeWidth={3.2} />
      </span>
    </div>
  );
}

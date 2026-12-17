"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

import styles from "./Sheet.module.css";

export { Dialog as Sheet, DialogDescription as SheetDescription, DialogTitle as SheetTitle, DialogTrigger as SheetTrigger } from "./Dialog";

export function SheetContent({ className, ...props }: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={cn(styles.overlay, "fixed inset-0 z-50 bg-black/50")} />
      <DialogPrimitive.Content {...props} className={cn(styles.panel, "fixed inset-y-0 right-0 z-50 flex w-full flex-col overflow-hidden border-l border-border bg-surface text-text shadow-elevated sm:max-w-[640px]", className)} />
    </DialogPrimitive.Portal>
  );
}

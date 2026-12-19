"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog/Dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";

export function PlanComparisonSheet({ children }: { children: ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button size="sm" variant="outline">Comparar planes</Button>
      </SheetTrigger>
      <SheetContent>
        <header className="shrink-0 p-4 sm:p-6">
          <SheetTitle>Comparar planes</SheetTitle>
          <SheetDescription className="mt-1">Consulta las tarifas y la capacidad de cada plan.</SheetDescription>
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-6 sm:px-6">{children}</div>
        <footer className="flex shrink-0 justify-end border-t border-border p-4 sm:px-6">
          <DialogClose asChild>
            <Button variant="outline">Cerrar</Button>
          </DialogClose>
        </footer>
      </SheetContent>
    </Sheet>
  );
}

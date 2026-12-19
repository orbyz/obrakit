"use client";

import { Pencil } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import {
  updateEmailAction,
  updatePasswordAction,
  updateProfileAction,
  type UserActionState,
} from "@/app/actions/user";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";
import { Input, Label } from "@/components/ui/forms";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { toast } from "@/components/ui/toast/toast";
import type { Profile } from "@/types";

function AccountEditor({ title, description, submitLabel, action, onSuccess, children }: {
  title: string;
  description: string;
  submitLabel: string;
  action: (state: UserActionState, data: FormData) => Promise<UserActionState>;
  onSuccess?: (message: string) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const dirty = useRef(false);
  const saving = useRef(false);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (confirm) {
      keepEditing.current?.focus();
    } else {
      previousFocus.current?.focus();
      previousFocus.current = null;
    }
  }, [confirm]);

  function close() {
    dirty.current = false;
    previousFocus.current = null;
    setOpen(false);
    setError("");
    setConfirm(false);
  }

  function requestClose() {
    if (saving.current) return;
    if (!dirty.current) {
      close();
    } else if (!confirm) {
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setConfirm(true);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const data = new FormData(event.currentTarget);
    saving.current = true;
    setPending(true);
    setError("");

    try {
      const result = await action({ error: null, success: null }, data);
      if (result.success) {
        onSuccess?.(result.success);
        toast.success(result.success);
        close();
      } else {
        setError(result.error ?? "No se pudieron guardar los cambios.");
      }
    } catch {
      setError("No se pudieron guardar los cambios. Vuelve a intentarlo.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => next ? setOpen(true) : requestClose()}>
      <SheetTrigger asChild>
        <Button size="sm" variant="outline"><Pencil size={15} aria-hidden="true" /> {title}</Button>
      </SheetTrigger>
      <SheetContent
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          if (confirm) setConfirm(false);
          else requestClose();
        }}
        onInteractOutside={(event) => { event.preventDefault(); requestClose(); }}
      >
        <header className="shrink-0 p-4 sm:p-6">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription className="mt-1">{description}</SheetDescription>
        </header>
        {confirm && (
          <div role="group" aria-label="Confirmación de descarte" className="mx-4 mb-4 shrink-0 space-y-3 rounded-lg border border-border bg-surface-muted p-3 sm:mx-6">
            <p className="text-sm font-semibold">¿Descartar los cambios sin guardar?</p>
            <div className="flex flex-wrap gap-2">
              <Button ref={keepEditing} size="sm" variant="outline" onClick={() => setConfirm(false)}>Seguir editando</Button>
              <Button size="sm" variant="danger" onClick={close}>Descartar cambios</Button>
            </div>
          </div>
        )}
        <form inert={confirm} onSubmit={submit}
          onChange={() => { dirty.current = true; }}
          className="flex min-h-0 flex-1 flex-col">
          <fieldset disabled={pending} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto px-4 pb-6 sm:px-6">
            {error && <Alert variant="error">{error}</Alert>}
            {children}
          </fieldset>
          <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border p-4 sm:px-6">
            <Button variant="outline" disabled={pending} onClick={requestClose}>Cancelar</Button>
            <Button type="submit" disabled={pending}>{pending ? "Guardando…" : submitLabel}</Button>
          </footer>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export default function UserForm({ profile, email }: { profile: Profile; email: string }) {
  const [emailNotice, setEmailNotice] = useState("");

  return (
    <>
      <PageSection title="Perfil personal" actions={
        <AccountEditor title="Editar perfil" description="Actualiza tu nombre y teléfono móvil."
          submitLabel="Guardar cambios" action={updateProfileAction}>
          <div className="space-y-1">
            <Label htmlFor="user-full-name">Nombre completo</Label>
            <Input id="user-full-name" name="full_name" defaultValue={profile.full_name ?? ""} autoComplete="name" maxLength={150} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="user-phone">Teléfono móvil</Label>
            <Input id="user-phone" name="phone" type="tel" defaultValue={profile.phone ?? ""} autoComplete="tel" maxLength={30} />
          </div>
        </AccountEditor>
      }>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-muted">Nombre completo</dt>
            <dd className="mt-1 break-words text-sm font-medium">{profile.full_name?.trim() || "Sin indicar"}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Teléfono móvil</dt>
            <dd className="mt-1 break-words text-sm font-medium">{profile.phone?.trim() || "Sin indicar"}</dd>
          </div>
        </dl>
      </PageSection>

      <PageSection title="Acceso y seguridad" actions={
        <>
          <AccountEditor title="Cambiar correo" description="El cambio requiere confirmación por correo."
            submitLabel="Solicitar cambio" action={updateEmailAction} onSuccess={setEmailNotice}>
            <p className="break-words text-sm text-muted">Correo actual <span className="font-medium text-text">{email || "Sin indicar"}</span></p>
            <div className="space-y-1">
              <Label htmlFor="user-email">Nuevo correo electrónico</Label>
              <Input id="user-email" name="email" type="email" autoComplete="email" maxLength={254} required />
            </div>
          </AccountEditor>
          <AccountEditor title="Cambiar contraseña" description="Introduce y confirma la nueva contraseña de tu cuenta."
            submitLabel="Guardar contraseña" action={updatePasswordAction}>
            <div className="space-y-1">
              <Label htmlFor="user-password">Nueva contraseña</Label>
              <Input id="user-password" name="password" type="password" autoComplete="new-password" minLength={6} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="user-confirm-password">Confirmar contraseña</Label>
              <Input id="user-confirm-password" name="confirmPassword" type="password" autoComplete="new-password" minLength={6} required />
            </div>
          </AccountEditor>
        </>
      }>
        <dl>
          <dt className="text-sm text-muted">Correo de acceso</dt>
          <dd className="mt-1 break-words text-sm font-medium">{email || "Sin indicar"}</dd>
        </dl>
        {emailNotice && <p role="status" className="mt-4 text-sm text-muted">{emailNotice}</p>}
      </PageSection>
    </>
  );
}

import { Mail, MapPin, Phone } from "lucide-react";

import { employeeEmailHref, employeePhoneHref } from "@/lib/employee-form-schema";
import type { Employee } from "@/types";

import { CopyEmployeeContact } from "./CopyEmployeeContact";

export function EmployeeContactDetails({ telefono, email, direccion }: Pick<Employee, "telefono" | "email" | "direccion">) {
  const phone = telefono?.trim() ?? "";
  const emailAddress = email?.trim() ?? "";
  const fields = [
    { label: "Teléfono", icon: Phone, value: phone, href: employeePhoneHref(phone), copyable: true },
    { label: "Correo electrónico", icon: Mail, value: emailAddress, href: employeeEmailHref(emailAddress), copyable: true },
    { label: "Dirección", icon: MapPin, value: direccion?.trim(), href: undefined, copyable: false },
  ];

  return (
    <section aria-label="Información de contacto" className="space-y-3 border-t border-border pt-5">
      <h2 className="text-sm font-semibold text-text">Contacto</h2>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map(({ label, icon: Icon, value, href, copyable }) => (
          <div key={label} className="flex min-w-0 items-start gap-2 rounded-lg bg-surface-muted p-3">
            <Icon size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <dt className="text-xs font-medium text-muted">{label}</dt>
              <dd className="mt-1 break-words text-sm text-text">
                {href ? <a href={href} className="rounded font-medium hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{value}</a>
                  : value || <span className="text-muted">Sin indicar</span>}
              </dd>
            </div>
            {copyable && value && <CopyEmployeeContact value={value} label={label} />}
          </div>
        ))}
      </dl>
    </section>
  );
}

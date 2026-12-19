import type { Tenant } from "@/types";

export type CompanyField = {
  name: keyof Tenant;
  label: string;
  type?: "email" | "tel" | "url";
  maxLength?: number;
  autoComplete?: string;
  wide?: boolean;
};

export const companySections: { id: string; title: string; fields: CompanyField[] }[] = [
  {
    id: "identidad",
    title: "Identidad",
    fields: [
      { name: "nombre_legal", label: "Nombre legal", maxLength: 150, autoComplete: "organization" },
      { name: "nombre_comercial", label: "Nombre comercial", maxLength: 150 },
      { name: "tipo_entidad", label: "Tipo de entidad" },
    ],
  },
  {
    id: "datos-fiscales",
    title: "Datos fiscales",
    fields: [
      { name: "nif", label: "NIF", maxLength: 30, autoComplete: "off" },
      { name: "direccion", label: "Dirección fiscal", maxLength: 200, autoComplete: "street-address", wide: true },
      { name: "codigo_postal", label: "Código postal", maxLength: 20, autoComplete: "postal-code" },
      { name: "ciudad", label: "Localidad", maxLength: 100, autoComplete: "address-level2" },
      { name: "provincia", label: "Provincia", maxLength: 100, autoComplete: "address-level1" },
      { name: "pais", label: "País", maxLength: 100, autoComplete: "country-name" },
    ],
  },
  {
    id: "contacto",
    title: "Contacto",
    fields: [
      { name: "telefono", label: "Teléfono", type: "tel", maxLength: 30, autoComplete: "tel" },
      { name: "email", label: "Correo electrónico", type: "email", maxLength: 150, autoComplete: "email" },
      { name: "website", label: "Sitio web", type: "url", maxLength: 200, autoComplete: "url" },
    ],
  },
];

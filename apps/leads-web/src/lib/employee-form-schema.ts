import { z } from "zod";

const optionalRateSchema = z.union([
  z.literal(""),
  z.coerce.number().finite("El importe debe ser un número válido").min(0, "El importe no puede ser negativo"),
]).transform((value) => value === "" ? null : value);

export const employeeContactFields = ["telefono", "email", "direccion"] as const;

export const employeeContactLimits = { telefono: 40, email: 254, direccion: 250 } as const;

function optionalContact(schema: z.ZodType<string, string>, limit: number) {
  return z.string().trim().max(limit, `Usa como máximo ${limit} caracteres.`)
    .transform((value) => value.replace(/\s+/gu, " "))
    .pipe(z.union([z.literal(""), schema]))
    .transform((value) => value || null)
    .optional();
}

const phone = z.string().refine((value) => {
  const digits = value.replace(/\D/g, "");
  const length = digits.startsWith("00") && !value.startsWith("+") ? digits.length - 2 : digits.length;
  return /^\+?[\d ().-]+$/.test(value) && length >= 6 && length <= 15;
}, "Introduce un teléfono válido, con prefijo internacional si corresponde.");

const email = z.email("Introduce un correo electrónico válido.");

export const employeeFormSchema = z.object({
  nombre: z.string().trim().min(2, "El nombre es obligatorio"),
  apellidos: z.string().trim().optional(),
  especialidad: z.string().trim().optional(),
  telefono: optionalContact(phone, employeeContactLimits.telefono),
  email: optionalContact(email, employeeContactLimits.email),
  direccion: optionalContact(z.string(), employeeContactLimits.direccion),
  tipo_contrato: z.enum(["empleado", "autonomo", "temporal", "subcontrata"]),
  pricing_model: z.enum(["hourly", "daily", "monthly", "fixed"]),
  hourly_rate: optionalRateSchema,
  daily_rate: optionalRateSchema,
  monthly_salary: optionalRateSchema,
  fixed_rate: optionalRateSchema,
});

export type EmployeeFormField = keyof z.input<typeof employeeFormSchema>;

export function employeePhoneHref(value: string) {
  if (!phone.safeParse(value).success) return undefined;
  const digits = value.replace(/\D/g, "");
  const number = value.startsWith("+") ? `+${digits}` : digits.startsWith("00") ? `+${digits.slice(2)}` : digits;
  return `tel:${number}`;
}

export function employeeEmailHref(value: string) {
  if (!email.safeParse(value).success) return undefined;
  return `mailto:${encodeURIComponent(value).replace("%40", "@")}`;
}

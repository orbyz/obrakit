import { createHash } from "node:crypto";

import { z } from "zod";

const namespace =
  "https://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/tike/cont/ws";
const centsLimit = BigInt("99999999999999");
const macroDataThreshold = BigInt("10000000000");
const hundred = BigInt(100);

const text = (length: number) => z.string().trim().min(1).max(length);
const nif = z.string().regex(/^[A-Z0-9]{9}$/);
const invoiceNumber = text(60)
  .regex(/^[ -~]+$/)
  .refine((value) => !/["'<>=]/.test(value));
const money = z.bigint().min(BigInt(0)).max(centsLimit);
const person = z.object({ nif, name: text(120) });
const invoiceId = z.object({
  issuerNif: nif,
  number: invoiceNumber,
  issueDate: z.iso.date(),
});

const registrationInput = z.object({
  issuer: person,
  customer: person,
  number: invoiceNumber,
  issueDate: z.iso.date(),
  operationDate: z.iso.date().optional(),
  description: text(500),
  generatedAt: z.date(),
  previous: invoiceId
    .extend({ hash: z.string().regex(/^[A-F0-9]{64}$/) })
    .nullable(),
  vat: z
    .array(
      z.object({
        rate: z.union([z.literal(4), z.literal(10), z.literal(21)]),
        baseCents: money,
        vatCents: money,
      }),
    )
    .min(1)
    .max(3),
  system: z.object({
    producer: person,
    name: text(30),
    id: z.string().regex(/^[A-Z0-9]{2}$/),
    version: text(50),
    installation: text(100),
    hasMultipleTaxpayers: z.boolean(),
  }),
});

export type VerifactuRegistrationInput = z.input<typeof registrationInput>;

type HashFields = {
  issuerNif: string;
  number: string;
  issueDate: string;
  vatTotal: string;
  total: string;
  previousHash: string;
  timestamp: string;
};

const madridClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZoneName: "longOffset",
});

function localTimestamp(date: Date) {
  const parts = Object.fromEntries(
    madridClock.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  const offset = parts.timeZoneName.replace(/^GMT/, "");
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
}

function fiscalDate(date: string) {
  return date.split("-").reverse().join("-");
}

function decimal(cents: bigint) {
  return `${cents / hundred}.${String(cents % hundred).padStart(2, "0")}`;
}

/** Field names and order match the AEAT specification for an F1 record. */
export function calculateVerifactuRegistrationHash(fields: HashFields): string {
  const values = {
    IDEmisorFactura: fields.issuerNif,
    NumSerieFactura: fields.number,
    FechaExpedicionFactura: fields.issueDate,
    TipoFactura: "F1",
    CuotaTotal: fields.vatTotal,
    ImporteTotal: fields.total,
    Huella: fields.previousHash,
    FechaHoraHusoGenRegistro: fields.timestamp,
  };
  const chain = Object.entries(values)
    .map(([field, value]) => `${field}=${value.trim()}`)
    .join("&");
  return createHash("sha256").update(chain, "utf8").digest("hex").toUpperCase();
}

function escapeXml(value: string) {
  if (
    /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(
      value,
    )
  ) {
    throw new Error(
      "Un dato del registro contiene caracteres incompatibles con XML.",
    );
  }
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\r", "&#13;");
}

function field(name: string, value: string) {
  return `<sf:${name}>${escapeXml(value)}</sf:${name}>`;
}

function identity({ name, nif: taxId }: z.output<typeof person>) {
  return field("NombreRazon", name) + field("NIF", taxId);
}

function invoiceIdentity({
  issuerNif,
  number,
  issueDate,
}: z.output<typeof invoiceId>) {
  return (
    field("IDEmisorFactura", issuerNif) +
    field("NumSerieFactura", number) +
    field("FechaExpedicionFactura", fiscalDate(issueDate))
  );
}

/** Builds the AEAT request document for one ordinary domestic VAT invoice. */
export function buildVerifactuRegistration(input: VerifactuRegistrationInput): {
  hash: string;
  xml: string;
} {
  const data = registrationInput.parse(input);
  const { issuer, customer, issueDate, operationDate, previous, system } = data;
  const timestamp = localTimestamp(data.generatedAt);
  const generationDate = timestamp.slice(0, 10);

  if (
    issueDate > generationDate ||
    (operationDate && operationDate > issueDate)
  ) {
    throw new Error(
      "Las fechas de la factura ordinaria y del registro no son coherentes.",
    );
  }
  if (
    previous &&
    (previous.issuerNif !== issuer.nif ||
      previous.issueDate > issueDate ||
      (previous.number === data.number && previous.issueDate === issueDate))
  ) {
    throw new Error(
      "El registro anterior debe corresponder a otra factura del mismo emisor.",
    );
  }
  if (new Set(data.vat.map(({ rate }) => rate)).size !== data.vat.length) {
    throw new Error(
      "El registro solo admite un desglose por cada tipo de IVA.",
    );
  }

  let vatTotal = BigInt(0);
  let total = BigInt(0);
  const breakdown = [...data.vat]
    .sort((a, b) => a.rate - b.rate)
    .map(({ rate, baseCents, vatCents }) => {
      if (vatCents !== (baseCents * BigInt(rate) + BigInt(50)) / hundred) {
        throw new Error(
          "La cuota de IVA no coincide con la base y el tipo del desglose.",
        );
      }
      vatTotal += vatCents;
      total += baseCents + vatCents;
      return [
        "<sf:DetalleDesglose>",
        field("Impuesto", "01"),
        field("ClaveRegimen", "01"),
        field("CalificacionOperacion", "S1"),
        field("TipoImpositivo", String(rate)),
        field("BaseImponibleOimporteNoSujeto", decimal(baseCents)),
        field("CuotaRepercutida", decimal(vatCents)),
        "</sf:DetalleDesglose>",
      ].join("");
    })
    .join("");

  if (total > centsLimit)
    throw new Error(
      "El importe total supera el máximo del esquema de la AEAT.",
    );

  const hash = calculateVerifactuRegistrationHash({
    issuerNif: issuer.nif,
    number: data.number,
    issueDate: fiscalDate(issueDate),
    vatTotal: decimal(vatTotal),
    total: decimal(total),
    previousHash: previous?.hash ?? "",
    timestamp,
  });
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<sfLR:RegFactuSistemaFacturacion xmlns:sfLR="${namespace}/SuministroLR.xsd" xmlns:sf="${namespace}/SuministroInformacion.xsd">`,
    "<sfLR:Cabecera><sf:ObligadoEmision>",
    identity(issuer),
    "</sf:ObligadoEmision></sfLR:Cabecera>",
    "<sfLR:RegistroFactura><sf:RegistroAlta>",
    field("IDVersion", "1.0"),
    "<sf:IDFactura>",
    invoiceIdentity({ issuerNif: issuer.nif, number: data.number, issueDate }),
    "</sf:IDFactura>",
    field("NombreRazonEmisor", issuer.name),
    field("TipoFactura", "F1"),
    operationDate ? field("FechaOperacion", fiscalDate(operationDate)) : "",
    field("DescripcionOperacion", data.description),
    total >= macroDataThreshold ? field("Macrodato", "S") : "",
    "<sf:Destinatarios><sf:IDDestinatario>",
    identity(customer),
    "</sf:IDDestinatario></sf:Destinatarios>",
    "<sf:Desglose>",
    breakdown,
    "</sf:Desglose>",
    field("CuotaTotal", decimal(vatTotal)),
    field("ImporteTotal", decimal(total)),
    "<sf:Encadenamiento>",
    previous
      ? "<sf:RegistroAnterior>" +
        invoiceIdentity(previous) +
        field("Huella", previous.hash) +
        "</sf:RegistroAnterior>"
      : field("PrimerRegistro", "S"),
    "</sf:Encadenamiento>",
    "<sf:SistemaInformatico>",
    identity(system.producer),
    field("NombreSistemaInformatico", system.name),
    field("IdSistemaInformatico", system.id),
    field("Version", system.version),
    field("NumeroInstalacion", system.installation),
    field("TipoUsoPosibleSoloVerifactu", "S"),
    field("TipoUsoPosibleMultiOT", "S"),
    field("IndicadorMultiplesOT", system.hasMultipleTaxpayers ? "S" : "N"),
    "</sf:SistemaInformatico>",
    field("FechaHoraHusoGenRegistro", timestamp),
    field("TipoHuella", "01"),
    field("Huella", hash),
    "</sf:RegistroAlta></sfLR:RegistroFactura></sfLR:RegFactuSistemaFacturacion>",
  ].join("");

  return { hash, xml };
}

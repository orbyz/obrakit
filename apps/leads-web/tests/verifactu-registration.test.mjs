import assert from "node:assert/strict";
import test from "node:test";

import { calculateInvoiceDraft } from "../src/lib/invoice-draft.ts";
import {
  buildVerifactuRegistration,
  calculateVerifactuRegistrationHash,
} from "../src/lib/verifactu/registration.ts";

const firstOfficialHash =
  "3C464DAF61ACB827C65FDA19F352A4E3BDC2C640E9E9FC4CC058073F38F12F60";
const nextOfficialHash =
  "F7B94CFD8924EDFF273501B01EE5153E4CE8F259766F88CF6ACB8935802A2B97";

test("reproduce los dos ejemplos de alta del documento de huella AEAT v0.1.2", () => {
  const values = {
    issuerNif: "89890001K",
    number: " 12345678/G33 ",
    issueDate: "01-01-2024",
    vatTotal: "12.35",
    total: "123.45",
    previousHash: "",
    timestamp: "2024-01-01T19:20:30+01:00",
  };
  assert.equal(calculateVerifactuRegistrationHash(values), firstOfficialHash);
  assert.equal(
    calculateVerifactuRegistrationHash({
      ...values,
      number: "12345679/G34",
      previousHash: firstOfficialHash,
      timestamp: "2024-01-01T19:20:35+01:00",
    }),
    nextOfficialHash,
  );
});

const fixture = {
  issuer: { nif: "89890001K", name: "Prueba & Reforma, S. L." },
  customer: { nif: "12345678Z", name: "Cliente de prueba" },
  number: "F-2026/01",
  issueDate: "2026-07-14",
  operationDate: "2026-07-13",
  description: "Colocación & remates <obra>",
  generatedAt: new Date("2026-07-14T08:30:00Z"),
  previous: null,
  vat: calculateInvoiceDraft({
    discountPercent: "5.55",
    lines: [
      { quantity: "3.125", unitPrice: "2.45", vatRate: "21" },
      { quantity: "1", unitPrice: "100", vatRate: "10" },
    ],
  }).vatBreakdown,
  system: {
    producer: { nif: "11111111H", name: "Productor de prueba" },
    name: "ObraKit",
    id: "OK",
    version: "0.0.0-prueba",
    installation: "pruebas-locales",
    hasMultipleTaxpayers: true,
  },
};

test("el registro usa el desglose de ObraKit, conserva el huso y escapa los datos XML", () => {
  const result = buildVerifactuRegistration(fixture);
  assert.match(result.xml, /<sf:PrimerRegistro>S<\/sf:PrimerRegistro>/);
  assert.match(
    result.xml,
    /<sf:FechaHoraHusoGenRegistro>2026-07-14T10:30:00\+02:00</,
  );
  assert.match(result.xml, /<sf:FechaOperacion>13-07-2026</);
  assert.match(result.xml, /<sf:CuotaTotal>10.97</);
  assert.match(result.xml, /<sf:ImporteTotal>112.65</);
  assert.match(result.xml, /Colocación &amp; remates &lt;obra&gt;/);
  assert.match(result.xml, /<sf:IndicadorMultiplesOT>S</);
  assert.match(result.xml, new RegExp(`<sf:Huella>${result.hash}<`));
  assert.deepEqual(buildVerifactuRegistration(fixture), result);
});

test("enlaza el registro anterior y aplica el cambio de día de Madrid", () => {
  const previous = buildVerifactuRegistration(fixture);
  const next = buildVerifactuRegistration({
    ...fixture,
    number: "F-2026/02",
    issueDate: "2026-12-17",
    generatedAt: new Date("2026-12-16T23:15:00Z"),
    previous: {
      issuerNif: fixture.issuer.nif,
      number: fixture.number,
      issueDate: fixture.issueDate,
      hash: previous.hash,
    },
  });
  assert.doesNotMatch(next.xml, /PrimerRegistro/);
  assert.match(next.xml, /<sf:RegistroAnterior>/);
  assert.match(next.xml, /2026-12-17T00:15:00\+01:00/);
  assert.match(next.xml, new RegExp(`<sf:Huella>${previous.hash}<`));
  assert.notEqual(next.hash, previous.hash);
});

test("rechaza datos fuera del alcance y cuotas inconsistentes", () => {
  assert.throws(() =>
    buildVerifactuRegistration({ ...fixture, number: "F=001" }),
  );
  assert.throws(
    () =>
      buildVerifactuRegistration({ ...fixture, operationDate: "2026-07-15" }),
    /fechas/,
  );
  assert.throws(
    () =>
      buildVerifactuRegistration({
        ...fixture,
        vat: [{ rate: 21, baseCents: 10000n, vatCents: 2101n }],
      }),
    /cuota de IVA/,
  );
  assert.throws(() =>
    buildVerifactuRegistration({
      ...fixture,
      vat: [{ rate: 0, baseCents: 10000n, vatCents: 0n }],
    }),
  );
  assert.throws(
    () =>
      buildVerifactuRegistration({
        ...fixture,
        previous: {
          issuerNif: "12345678Z",
          number: "Otro",
          issueDate: fixture.issueDate,
          hash: firstOfficialHash,
        },
      }),
    /mismo emisor/,
  );
  assert.throws(
    () =>
      buildVerifactuRegistration({ ...fixture, description: "Control \u0000" }),
    /incompatibles con XML/,
  );
});

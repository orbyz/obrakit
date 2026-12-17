import assert from "node:assert/strict";
import test from "node:test";

import {
  parseVerifactuTestResponse,
  readVerifactuTestRegistration,
} from "../src/lib/verifactu/agency-test-transport.ts";
import { buildVerifactuRegistration } from "../src/lib/verifactu/registration.ts";

const soap = "http://schemas.xmlsoap.org/soap/envelope/";
const base =
  "https://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/tike/cont/ws";
const identity = {
  issuer: "89890001K",
  number: "PRUEBA-2026-0001",
  issuedOn: "16-12-2026",
};

function envelope(body) {
  return `<s:Envelope xmlns:s="${soap}" xmlns:r="${base}/RespuestaSuministro.xsd" xmlns:i="${base}/SuministroInformacion.xsd"><s:Body>${body}</s:Body></s:Envelope>`;
}

function response(status, number = identity.number) {
  return envelope(`<r:RespuestaRegFactuSistemaFacturacion>
    <r:CSV>CSV-PRUEBA</r:CSV>
    <r:TiempoEsperaEnvio>45</r:TiempoEsperaEnvio>
    <r:RespuestaLinea>
      <r:IDFactura><i:IDEmisorFactura>${identity.issuer}</i:IDEmisorFactura><i:NumSerieFactura>${number}</i:NumSerieFactura><i:FechaExpedicionFactura>${identity.issuedOn}</i:FechaExpedicionFactura></r:IDFactura>
      <r:EstadoRegistro>${status}</r:EstadoRegistro>
      <r:CodigoErrorRegistro>2001</r:CodigoErrorRegistro>
      <r:DescripcionErrorRegistro>Prueba &amp; detalle</r:DescripcionErrorRegistro>
    </r:RespuestaLinea>
  </r:RespuestaRegFactuSistemaFacturacion>`);
}

test("interpreta los tres estados individuales, el CSV y el tiempo de espera", () => {
  for (const [actual, expected] of [
    ["Correcto", "aceptado"],
    ["AceptadoConErrores", "aceptado_con_errores"],
    ["Incorrecto", "rechazado"],
  ]) {
    assert.deepEqual(parseVerifactuTestResponse(response(actual), identity), {
      status: expected,
      code: "2001",
      detail: "Prueba & detalle",
      csv: "CSV-PRUEBA",
      waitSeconds: 45,
    });
  }
});

test("distingue un SOAP Fault de un rechazo individual y descarta respuestas ajenas", () => {
  assert.deepEqual(
    parseVerifactuTestResponse(
      envelope(
        "<s:Fault><faultcode>s:Server</faultcode><faultstring>Fallo en cabecera</faultstring></s:Fault>",
      ),
      identity,
    ),
    {
      status: "error_servicio",
      code: "s:Server",
      detail: "Fallo en cabecera",
    },
  );
  assert.equal(
    parseVerifactuTestResponse(
      envelope(
        "<r:RespuestaRegFactuSistemaFacturacion><r:EstadoEnvio>Incorrecto</r:EstadoEnvio></r:RespuestaRegFactuSistemaFacturacion>",
      ),
      identity,
    ).status,
    "error_servicio",
  );
  assert.throws(
    () =>
      parseVerifactuTestResponse(
        response("Correcto", "OTRO-REGISTRO"),
        identity,
      ),
    /no corresponde/,
  );
  assert.throws(
    () =>
      parseVerifactuTestResponse(
        `<!DOCTYPE s:Envelope SYSTEM "file:///test.xml">${response("Correcto")}`,
        identity,
      ),
    /DTD/,
  );
});

test("lee la identificación del XML de pruebas y rechaza una serie de emisión", () => {
  const draft = {
    issuer: { nif: identity.issuer, name: "Emisor de prueba" },
    customer: { nif: "12345678Z", name: "Cliente de prueba" },
    number: identity.number,
    issueDate: "2026-12-16",
    description: "Prueba de integración",
    generatedAt: new Date("2026-12-16T10:00:00Z"),
    previous: null,
    vat: [{ rate: 21, baseCents: 10000n, vatCents: 2100n }],
    system: {
      name: "ObraKit",
      id: "OK",
      version: "0.0.0-prueba",
      installation: "DEV",
      hasMultipleTaxpayers: true,
      producer: { name: "Productor de prueba", nif: "11111111H" },
    },
  };
  assert.deepEqual(
    readVerifactuTestRegistration(buildVerifactuRegistration(draft).xml),
    { ...identity, producerNif: "11111111H" },
  );
  assert.throws(
    () =>
      readVerifactuTestRegistration(
        buildVerifactuRegistration({ ...draft, number: "F-2026-001" }).xml,
      ),
    /serie de prueba/,
  );
});

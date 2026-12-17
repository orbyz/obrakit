import { request } from "node:https";
import { createSecureContext } from "node:tls";
import { SaxesParser } from "saxes";

const baseNamespace =
  "https://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/tike/cont/ws";
const supplyNamespace = `${baseNamespace}/SuministroLR.xsd`;
const infoNamespace = `${baseNamespace}/SuministroInformacion.xsd`;
const responseNamespace = `${baseNamespace}/RespuestaSuministro.xsd`;
const soapNamespace = "http://schemas.xmlsoap.org/soap/envelope/";
export const verifactuTestTimeoutMs = 12_000;
const maxResponseBytes = 256 * 1024;

type Element = { name: string; uri: string; text: string; children: Element[] };

function documentRoot(xml: string): Element {
  const elements: Element[] = [];
  let root: Element | undefined;
  const parser = new SaxesParser({ xmlns: true });
  parser.on("doctype", () => {
    throw new Error("Declaración DTD no admitida.");
  });
  parser.on("opentag", (tag) => {
    if (elements.length >= 32)
      throw new Error("La respuesta XML presenta demasiados niveles.");
    const node: Element = {
      name: tag.local,
      uri: tag.uri,
      text: "",
      children: [],
    };
    const parent = elements.at(-1);
    if (parent) parent.children.push(node);
    else root = node;
    elements.push(node);
  });
  function addText(text: string) {
    const node = elements.at(-1);
    if (node) node.text += text;
  }
  parser.on("text", addText);
  parser.on("cdata", addText);
  parser.on("closetag", () => {
    elements.pop();
  });
  parser.write(xml).close();
  if (!root) throw new Error("XML vacío.");
  return root;
}

function child(parent: Element | undefined, name: string, uri: string) {
  return parent?.children.find(
    (node) => node.name === name && node.uri === uri,
  );
}

function value(parent: Element | undefined, name: string, uri: string) {
  return child(parent, name, uri)?.text.trim() || "";
}

function identity(element: Element | undefined) {
  const issuer = value(element, "IDEmisorFactura", infoNamespace);
  const number = value(element, "NumSerieFactura", infoNamespace);
  const issuedOn = value(element, "FechaExpedicionFactura", infoNamespace);
  if (!issuer || !number || !issuedOn)
    throw new Error("Identidad incompleta del registro.");
  return { issuer, number, issuedOn };
}

export function readVerifactuTestRegistration(xml: string) {
  const root = documentRoot(xml);
  const item = child(
    child(root, "RegistroFactura", supplyNamespace),
    "RegistroAlta",
    infoNamespace,
  );
  const system = child(item, "SistemaInformatico", infoNamespace);
  if (
    root.name !== "RegFactuSistemaFacturacion" ||
    root.uri !== supplyNamespace ||
    value(item, "TipoFactura", infoNamespace) !== "F1"
  ) {
    throw new Error("El registro guardado no es un alta F1.");
  }
  const id = identity(child(item, "IDFactura", infoNamespace));
  if (!id.number.startsWith("PRUEBA-"))
    throw new Error("El registro no pertenece a la serie de prueba.");
  return { ...id, producerNif: value(system, "NIF", infoNamespace) };
}

const registrationStates = {
  Correcto: "aceptado",
  AceptadoConErrores: "aceptado_con_errores",
  Incorrecto: "rechazado",
} as const;

export type AgencyResponse = {
  status:
    | (typeof registrationStates)[keyof typeof registrationStates]
    | "error_servicio";
  code?: string;
  detail?: string;
  csv?: string;
  waitSeconds?: number;
};

export function parseVerifactuTestResponse(
  xml: string,
  expected: ReturnType<typeof identity>,
): AgencyResponse {
  const root = documentRoot(xml);
  if (root.name !== "Envelope" || root.uri !== soapNamespace)
    throw new Error("Respuesta SOAP no reconocida.");
  const body = child(root, "Body", soapNamespace);
  const fault = child(body, "Fault", soapNamespace);
  if (fault)
    return {
      status: "error_servicio",
      code: value(fault, "faultcode", "").slice(0, 100),
      detail: value(fault, "faultstring", "").slice(0, 1500),
    };

  const result = child(
    body,
    "RespuestaRegFactuSistemaFacturacion",
    responseNamespace,
  );
  const lines = result?.children.filter(
    (node) => node.name === "RespuestaLinea" && node.uri === responseNamespace,
  );
  if (
    result &&
    lines?.length === 0 &&
    value(result, "EstadoEnvio", responseNamespace) === "Incorrecto"
  ) {
    return {
      status: "error_servicio",
      detail: "La AEAT rechazó el envío sin devolver un resultado individual.",
    };
  }
  if (!result || lines?.length !== 1)
    throw new Error("Respuesta sin resultado individual del registro.");
  const line = lines[0];
  const id = identity(child(line, "IDFactura", responseNamespace));

  if (
    id.issuer !== expected.issuer ||
    id.number !== expected.number ||
    id.issuedOn !== expected.issuedOn
  ) {
    throw new Error("La respuesta no corresponde al registro enviado.");
  }

  const externalStatus = value(line, "EstadoRegistro", responseNamespace);
  if (!Object.hasOwn(registrationStates, externalStatus))
    throw new Error("Estado del registro no reconocido.");
  const wait = value(result, "TiempoEsperaEnvio", responseNamespace);

  return {
    status:
      registrationStates[externalStatus as keyof typeof registrationStates],
    code: value(line, "CodigoErrorRegistro", responseNamespace).slice(0, 100),
    detail: value(line, "DescripcionErrorRegistro", responseNamespace).slice(
      0,
      1500,
    ),
    csv: value(result, "CSV", responseNamespace).slice(0, 120),
    waitSeconds: /^\d{1,6}$/.test(wait) ? Number(wait) : undefined,
  };
}

type TestCertificate = {
  pfx: Buffer;
  passphrase?: string;
  type: "personal" | "sello";
};

export function createVerifactuTestConnection(certificate: TestCertificate) {
  createSecureContext({
    pfx: certificate.pfx,
    passphrase: certificate.passphrase,
    minVersion: "TLSv1.2",
  });
  const hostname =
    certificate.type === "sello" ? "prewww10.aeat.es" : "prewww1.aeat.es";
  return {
    async send(xml: string) {
      const expected = readVerifactuTestRegistration(xml);
      const envelope = `<?xml version="1.0" encoding="UTF-8"?><soap:Envelope xmlns:soap="${soapNamespace}"><soap:Body>${xml.replace(/^\s*<\?xml[^?]*\?>/, "")}</soap:Body></soap:Envelope>`;
      const responseXml = await new Promise<string>((resolve, reject) => {
        const req = request(
          {
            hostname,
            path: "/wlpl/TIKE-CONT/ws/SistemaFacturacion/VerifactuSOAP",
            method: "POST",
            pfx: certificate.pfx,
            passphrase: certificate.passphrase,
            minVersion: "TLSv1.2",
            agent: false,
            headers: {
              "Content-Type": "text/xml; charset=utf-8",
              SOAPAction: '""',
              "Content-Length": Buffer.byteLength(envelope),
            },
            signal: AbortSignal.timeout(verifactuTestTimeoutMs),
          },
          (response) => {
            const chunks: Buffer[] = [];
            let size = 0;
            response.on("data", (chunk: Buffer) => {
              size += chunk.length;
              if (size > maxResponseBytes) {
                response.destroy(
                  new Error(
                    "La respuesta del servicio supera el tamaño admitido.",
                  ),
                );
                return;
              }
              chunks.push(chunk);
            });
            response.on("error", reject);
            response.on("end", () =>
              resolve(Buffer.concat(chunks).toString("utf8")),
            );
          },
        );
        req.on("error", reject);
        req.end(envelope);
      });
      return parseVerifactuTestResponse(responseXml, expected);
    },
  };
}

import { z } from "zod";

import { storedInvoiceDraftSchema } from "@/lib/invoice-draft";
import { reviewInvoiceDraft } from "@/lib/invoice-draft-review";
import type { createAdminClient } from "@/lib/supabase/admin";

import {
  buildVerifactuRegistration,
  type VerifactuRegistrationInput,
} from "./registration";

const businessSnapshot = z.object({
  nombre_legal: z.string().nullable(),
  nif: z.string(),
  direccion: z.string().nullable(),
  codigo_postal: z.string().nullable(),
  ciudad: z.string().nullable(),
});

const resultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("conflict") }),
  z.object({
    status: z.literal("recorded"),
    revision: z.number(),
    number: z.string(),
    hash: z.string(),
  }),
]);

const readySchema = z.object({
  status: z.literal("ready"),
  draft: storedInvoiceDraftSchema,
  revision: z.number(),
  totalCents: z.string().regex(/^\d+$/),
  business: businessSnapshot,
  issueDate: z.iso.date(),
  number: z.string(),
  previous: z
    .object({
      issuerNif: z.string(),
      number: z.string(),
      issueDate: z.iso.date(),
      hash: z.string(),
    })
    .nullable(),
});

type TestIssuance = {
  tenantId: string;
  actorId: string;
  draftId: string;
  expectedRevision: number;
  system: Omit<VerifactuRegistrationInput["system"], "installation">;
};

export class VerifactuTestIssuanceError extends Error {}

function ensureRevision(current: number, expected: number) {
  if (current !== expected) {
    throw new VerifactuTestIssuanceError(
      "La versión del borrador ha cambiado. Vuelve a abrir la revisión.",
    );
  }
}

/** Internal rehearsal only. The RPCs write to the test ledger and never send a record. */
export async function recordVerifactuTestInvoice(
  database: ReturnType<typeof createAdminClient>,
  request: TestIssuance,
  clock = () => new Date(),
) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const generatedAt = clock();
    const params = {
      p_tenant_id: request.tenantId,
      p_actor_id: request.actorId,
      p_draft_id: request.draftId,
      p_generated_at: generatedAt.toISOString(),
    };
    const context = await database.rpc("get_verifactu_test_context", params);
    if (context.error) throw context.error;

    const previousAttempt = resultSchema.safeParse(context.data);
    if (previousAttempt.success) {
      if (previousAttempt.data.status === "conflict") continue;
      ensureRevision(previousAttempt.data.revision, request.expectedRevision);
      return previousAttempt.data;
    }

    const current = readySchema.parse(context.data);
    ensureRevision(current.revision, request.expectedRevision);
    const { draft, business } = current;
    const { pending, totals } = reviewInvoiceDraft(
      draft,
      business,
      current.totalCents,
      generatedAt,
    );
    if (pending.length || !business.nombre_legal) {
      throw new VerifactuTestIssuanceError(
        "Completa la revisión del borrador antes de realizar la prueba.",
      );
    }

    const vat = totals.vatBreakdown.map<
      VerifactuRegistrationInput["vat"][number]
    >((row) => {
      const rate = row.rate;
      if (rate !== 4 && rate !== 10 && rate !== 21) {
        throw new VerifactuTestIssuanceError(
          "Esta prueba admite facturas ordinarias con IVA del 4 %, 10 % o 21 %.",
        );
      }
      return { ...row, rate };
    });

    const description = [
      draft.title,
      ...draft.lines.map((line) => line.description),
    ].join(" · ");
    const { hash, xml } = buildVerifactuRegistration({
      issuer: { nif: business.nif, name: business.nombre_legal },
      customer: {
        nif: draft.clientTaxId.toUpperCase().replace(/[\s-]/g, ""),
        name: draft.clientName,
      },
      number: current.number,
      issueDate: current.issueDate,
      operationDate: draft.operationDate || undefined,
      description: Array.from(description).slice(0, 500).join(""),
      generatedAt,
      previous: current.previous,
      vat,
      system: { ...request.system, installation: `PRUEBA-${request.tenantId}` },
    });

    const saved = await database.rpc("record_verifactu_test_invoice", {
      ...params,
      // Preserve the exact context returned by Postgres for the comparison.
      p_expected: context.data,
      p_hash: hash,
      p_xml: xml,
    });
    if (saved.error) throw saved.error;
    const result = resultSchema.parse(saved.data);
    if (result.status === "conflict") continue;

    ensureRevision(result.revision, request.expectedRevision);
    return result;
  }

  throw new VerifactuTestIssuanceError(
    "Otro registro de prueba está en curso. Vuelve a intentarlo.",
  );
}

import { z } from "zod";

import { isVerifactuTestEnvironment } from "./test-records";

const configSchema = z.object({
  tenantId: z.uuid(),
  issuerNif: z.string().regex(/^[A-Z0-9]{9}$/),
  producerNif: z.string().regex(/^[A-Z0-9]{9}$/),
  producerName: z.string().trim().min(1).max(120),
  pfxBase64: z.string().min(1),
  passphrase: z.string().optional(),
  certificateType: z.enum(["personal", "sello"]).default("personal"),
});

export function getVerifactuTestAgencyConfig(tenantId: string) {
  if (
    !isVerifactuTestEnvironment() ||
    process.env.VERIFACTU_TEST_TENANT_ID !== tenantId
  )
    return null;
  const parsed = configSchema.safeParse({
    tenantId,
    issuerNif: process.env.VERIFACTU_TEST_ISSUER_NIF,
    producerNif: process.env.VERIFACTU_TEST_PRODUCER_NIF,
    producerName: process.env.VERIFACTU_TEST_PRODUCER_NAME,
    pfxBase64: process.env.VERIFACTU_TEST_PFX_BASE64,
    passphrase: process.env.VERIFACTU_TEST_PFX_PASSPHRASE,
    certificateType: process.env.VERIFACTU_TEST_CERTIFICATE_TYPE,
  });
  return parsed.success ? parsed.data : null;
}

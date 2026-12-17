This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Envío de prueba VERI*FACTU

Aplica en **obrakit-dev** la migración `20261216000003_add_verifactu_test_submissions.sql`. El envío se habilita en DEV para propietarios y administradores de la empresa configurada. Usa datos de prueba y un certificado autorizado para el NIF del emisor.

Configura estas variables en `apps/leads-web/.env.local` y reinicia el servidor:

```dotenv
VERIFACTU_TEST_TENANT_ID=uuid_de_la_empresa_de_pruebas
VERIFACTU_TEST_ISSUER_NIF=NIF_del_emisor_autorizado
VERIFACTU_TEST_PRODUCER_NIF=NIF_del_productor_del_programa
VERIFACTU_TEST_PRODUCER_NAME="Nombre legal del productor"
VERIFACTU_TEST_PFX_BASE64=contenido_del_pfx_en_base64
VERIFACTU_TEST_PFX_PASSPHRASE="contraseña del certificado"
VERIFACTU_TEST_CERTIFICATE_TYPE=personal
```

Para un certificado de sello, usa `VERIFACTU_TEST_CERTIFICATE_TYPE=sello`. Conserva el PFX y la contraseña en tu entorno privado. En Arch Linux, GNU `base64 -w0 /ruta/certificado.pfx` genera la codificación en una línea.

Desde un borrador de prueba nuevo, abre **Revisar antes de emitir → Prueba de VERI*FACTU**, genera el registro y pulsa **Enviar a la AEAT (pruebas)**. La respuesta queda guardada por registro. Si el intento queda sin confirmación, consulta su estado en el portal de pruebas antes de repetirlo. Los registros generados con el productor ficticio anterior requieren un borrador nuevo para preparar un XML con los datos configurados.

/** The qrcode package's encoder alone (no renderers), as src/lib/qr-art.ts uses it. */
declare module "qrcode/lib/core/qrcode" {
  export function create(
    text: string,
    options?: { errorCorrectionLevel?: "L" | "M" | "Q" | "H"; version?: number },
  ): { modules: { size: number; data: Uint8Array } };
}

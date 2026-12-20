// Erzeugt netlify/server/risorse-pdf.mjs: Schrift Archivo (OFL) und Originallogo als Base64 für die PDF-Angebote.
import fs from "node:fs";
const b = (p) => fs.readFileSync(p).toString("base64");
const out = `// Automatisch erzeugt von tools/risorse-pdf.mjs – nicht von Hand ändern.
export const ARCHIVO_400 = "${b("node_modules/@fontsource/archivo/files/archivo-latin-400-normal.woff")}";
export const ARCHIVO_700 = "${b("node_modules/@fontsource/archivo/files/archivo-latin-700-normal.woff")}";
export const LOGO_PNG = "${b("media/originali/cavaleri-it/logo.png")}";
`;
fs.writeFileSync("netlify/server/risorse-pdf.mjs", out);
console.log("risorse-pdf.mjs", Math.round(out.length / 1024), "KB");

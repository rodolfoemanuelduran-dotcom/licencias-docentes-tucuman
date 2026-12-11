import { PDFArray, PDFDict, PDFDocument, PDFName, type PDFPage, StandardFonts } from 'pdf-lib';
import type { Adjunto } from '../../types';
import { deBase64 } from '../cripto';
import { aLatin1 } from './plantillaParte';

const A4: [number, number] = [595.28, 841.89];
const MARGEN = 28;

/** Anotaciones que esconden contenido (archivos, sonidos, notas que se abren al tocar) o que no hacen falta en papel. */
const ANOTACIONES_QUITAR = new Set(['/FileAttachment', '/Sound', '/Movie', '/Screen', '/RichMedia', '/3D', '/Popup', '/Text']);

/**
 * Un PDF adjunto puede traer acciones que se ejecutan al abrir la página o tocar un enlace
 * (JavaScript, abrir archivos o páginas), archivos escondidos y datos ocultos de la página.
 * El parte solo necesita lo que se ve, así que se quitan. Se limpia la página original antes de copiarla:
 * así lo quitado ni siquiera viaja dentro del PDF nuevo.
 */
export function quitarAcciones(page: PDFPage): PDFPage {
  const node = page.node;
  for (const k of ['AA', 'Metadata', 'PieceInfo', 'Thumb', 'B']) node.delete(PDFName.of(k));
  const annots = node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (annots) {
    for (let i = annots.size() - 1; i >= 0; i--) {
      const annot = annots.lookupMaybe(i, PDFDict);
      if (!annot || ANOTACIONES_QUITAR.has(String(annot.get(PDFName.of('Subtype'))))) {
        annots.remove(i);
        continue;
      }
      annot.delete(PDFName.of('AA'));
      annot.delete(PDFName.of('Popup'));
      const accion = annot.lookupMaybe(PDFName.of('A'), PDFDict);
      const tipo = accion?.get(PDFName.of('S'))?.toString();
      if (accion && tipo !== '/URI' && tipo !== '/GoTo') annot.delete(PDFName.of('A'));
    }
  }
  return page;
}

/**
 * Quita de una foto JPEG los datos que no se ven (EXIF con lugar GPS, fecha, modelo de celular, comentarios).
 * Las fotos cargadas en la app ya se recomprimen sin esos datos; esto cubre las que llegan de una copia de seguridad.
 */
export function quitarExif(jpg: Uint8Array): Uint8Array {
  if (jpg[0] !== 0xff || jpg[1] !== 0xd8) return jpg;
  const partes: Uint8Array[] = [jpg.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= jpg.length && jpg[i] === 0xff) {
    const marca = jpg[i + 1];
    if (marca === 0xda) break; // empieza la imagen en sí: de acá en adelante se copia todo
    const largo = (jpg[i + 2] << 8) | jpg[i + 3];
    const fin = i + 2 + largo;
    if (largo < 2 || fin > jpg.length) return jpg;
    const oculto = (marca >= 0xe1 && marca <= 0xef) || marca === 0xfe;
    if (!oculto) partes.push(jpg.subarray(i, fin));
    i = fin;
  }
  partes.push(jpg.subarray(i));
  const out = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of partes) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Agrega los adjuntos como páginas siguientes, en el orden en que los cargó el docente. */
export async function agregarAdjuntos(doc: PDFDocument, adjuntos: Adjunto[]): Promise<void> {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const a of adjuntos) {
    const bytes = deBase64(a.datos);
    try {
      if (a.tipo === 'pdf') {
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
        src.getPages().forEach(quitarAcciones);
        const paginas = await doc.copyPages(src, src.getPageIndices());
        paginas.forEach((p) => doc.addPage(p));
      } else {
        const img = a.mime === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(quitarExif(bytes));
        // La foto ocupa toda la hoja: apaisada si la imagen es más ancha que alta.
        const [pw, ph] = img.width > img.height ? [A4[1], A4[0]] : A4;
        const page = doc.addPage([pw, ph]);
        const esc = Math.min((pw - MARGEN * 2) / img.width, (ph - MARGEN * 2) / img.height);
        const w = img.width * esc;
        const h = img.height * esc;
        page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
      }
    } catch {
      const page = doc.addPage(A4);
      page.drawText(aLatin1(`No se pudo incluir el adjunto: ${a.nombre}`), { x: 40, y: A4[1] - 60, size: 11, font });
    }
  }
}

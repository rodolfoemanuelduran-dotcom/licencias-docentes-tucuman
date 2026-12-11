/**
 * Ataques simulados contra la app, con datos inventados.
 * Cada prueba describe lo que intentaría alguien que quiere robar o dañar los datos.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { beforeEach, describe, expect, it } from 'vitest';
import { activarCifrado, bd, borrarTodo, exportarBackup, guardarRegistro, importarBackup, leerRegistro } from '../../src/lib/db';
import { problemaClave } from '../../src/lib/claves';
import { limpiarImportado } from '../../src/lib/importar';
import { quitarAcciones } from '../../src/lib/pdf/adjuntos';

const DOCENTE = { apellido: 'Prueba', nombres: 'Ana Inventada', dni: '30111222', domicilio: 'Calle Falsa 123', escuelas: [], firma: '' };

beforeEach(async () => {
  await borrarTodo();
});

describe('robo de la base guardada en el navegador', () => {
  it('sin contraseña, quien lea la base ve el DNI en texto claro', async () => {
    await guardarRegistro('docente', 'perfil', DOCENTE);
    expect(JSON.stringify(await bd.registros.toArray())).toContain('30111222');
  });

  it('con contraseña, la base solo tiene datos cifrados', async () => {
    await guardarRegistro('docente', 'perfil', DOCENTE);
    await guardarRegistro('licencia', 'lic-1', { id: 'lic-1', diagnostico: 'gripe inventada', adjuntos: [] });
    await activarCifrado('Ana-prueba-2026');
    const crudo = JSON.stringify(await bd.registros.toArray());
    expect(crudo).not.toContain('30111222');
    expect(crudo).not.toContain('gripe');
  });
});

describe('copia de seguridad trucada', () => {
  async function copiaCon(registros: unknown[]): Promise<string> {
    for (const r of registros as { tabla: 'docente' | 'licencia'; id: string; valor: unknown }[]) {
      await guardarRegistro(r.tabla, r.id, r.valor);
    }
    const texto = await exportarBackup('copia-de-prueba-1');
    await borrarTodo();
    return texto;
  }

  it('una copia modificada a mano se rechaza (el cifrado detecta el cambio)', async () => {
    const texto = await copiaCon([{ tabla: 'docente', id: 'perfil', valor: DOCENTE }]);
    const obj = JSON.parse(texto);
    const datos: string = obj.data;
    obj.data = (datos[0] === 'A' ? 'B' : 'A') + datos.slice(1);
    await expect(importarBackup(JSON.stringify(obj), 'copia-de-prueba-1')).rejects.toThrow();
  });

  it('una firma que no es una imagen se descarta al restaurar', async () => {
    const texto = await copiaCon([{ tabla: 'docente', id: 'perfil', valor: { ...DOCENTE, firma: '"><img src=x onerror=alert(1)>' } }]);
    await importarBackup(texto, 'copia-de-prueba-1');
    expect((await leerRegistro<typeof DOCENTE>('docente', 'perfil'))?.firma).toBe('');
  });

  it('los adjuntos que no son foto o PDF se descartan al restaurar', async () => {
    const adjuntos = [
      { id: 'a1', nombre: 'ok.pdf', tipo: 'pdf', mime: 'application/pdf', datos: 'JVBERi0=' },
      { id: 'a2', nombre: 'x.html', tipo: 'imagen', mime: 'text/html', datos: 'PGh0bWw+' },
      { id: 'a3', nombre: 'y.svg', tipo: 'imagen', mime: 'image/svg+xml', datos: 'PHN2Zz4=' },
      { id: 'a4', nombre: 'z.jpg', tipo: 'imagen', mime: 'image/jpeg', datos: 'no es base64 <script>' },
    ];
    const texto = await copiaCon([{ tabla: 'licencia', id: 'lic-1', valor: { id: 'lic-1', docente: DOCENTE, adjuntos } }]);
    await importarBackup(texto, 'copia-de-prueba-1');
    const lic = await leerRegistro<{ adjuntos: { id: string }[] }>('licencia', 'lic-1');
    expect(lic?.adjuntos.map((a) => a.id)).toEqual(['a1']);
  });

  it('identificadores raros en la copia no se guardan', async () => {
    const texto = await copiaCon([
      { tabla: 'licencia', id: '../otra', valor: { id: 'x', adjuntos: [] } },
      { tabla: 'licencia', id: 'lic-bien', valor: { id: 'lic-bien', adjuntos: [] } },
    ]);
    expect(await importarBackup(texto, 'copia-de-prueba-1')).toBe(1);
  });

  it('una clave __proto__ no contamina los objetos de la app', () => {
    const valor = JSON.parse('{"id":"lic-1","__proto__":{"admin":true},"adjuntos":[]}');
    const limpio = limpiarImportado('licencia', 'lic-1', valor) as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(limpio, '__proto__')).toBe(false);
    expect(({} as Record<string, unknown>).admin).toBeUndefined();
  });
});

describe('PDF adjunto con código escondido', () => {
  it('se quitan las acciones automáticas y los enlaces con JavaScript', async () => {
    const malo = await PDFDocument.create();
    const page = malo.addPage([200, 200]);
    const js = (codigo: string) => malo.context.obj({ Type: 'Action', S: 'JavaScript', JS: PDFString.of(codigo) });
    page.node.set(PDFName.of('AA'), malo.context.obj({ O: js('robar()') }));
    const enlaceJs = malo.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 50, 50], A: js('robar()') });
    const enlaceWeb = malo.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [60, 0, 110, 50], A: { S: 'URI', URI: PDFString.of('https://example.org') } });
    page.node.set(PDFName.of('Annots'), malo.context.obj([enlaceJs, enlaceWeb]));
    const bytes = await malo.save();

    const parte = await PDFDocument.create();
    const src = await PDFDocument.load(bytes);
    const [copia] = await parte.copyPages(src, [0]);
    parte.addPage(quitarAcciones(copia));
    const final = await PDFDocument.load(await parte.save());
    const nodo = final.getPage(0).node;
    expect(nodo.get(PDFName.of('AA'))).toBeUndefined();
    const annots = nodo.lookup(PDFName.of('Annots'), PDFArray);
    const acciones = annots.asArray().map((_, i) => annots.lookup(i, PDFDict).lookupMaybe(PDFName.of('A'), PDFDict)?.get(PDFName.of('S'))?.toString());
    expect(acciones).toEqual([undefined, '/URI']);
  });
});

describe('contraseñas fáciles de adivinar', () => {
  const datos = { dni: '30111222', apellido: 'Prueba', nombres: 'Ana Inventada' };
  it.each([
    ['corta', 'abc12'],
    ['solo números', '20251231'],
    ['muy usada', 'password1'],
    ['muy usada con números al final', 'boquita2026'],
    ['con el DNI', 'xx30111222'],
    ['con el apellido', 'prueba!2026'],
    ['solo letras y corta', 'casamarillo'],
  ])('rechaza una contraseña %s', (_, clave) => {
    expect(problemaClave(clave, datos)).not.toBeNull();
  });
  it.each(['tomate-azul-7', 'Bicicleta9Lunes', 'una frase larga sin numeros'])('acepta %s', (clave) => {
    expect(problemaClave(clave, datos)).toBeNull();
  });
});

describe('código insertado en pantallas', () => {
  it('ningún archivo de la app inserta HTML sin escapar', () => {
    const archivos: string[] = [];
    const recorrer = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const p = join(dir, n);
        if (statSync(p).isDirectory()) recorrer(p);
        else if (/\.(ts|tsx)$/.test(n)) archivos.push(p);
      }
    };
    recorrer(join(__dirname, '../../src'));
    const peligrosos = archivos.filter((f) => /dangerouslySetInnerHTML|\.innerHTML\s*=|insertAdjacentHTML|document\.write|\beval\(|new Function\(/.test(readFileSync(f, 'utf8')));
    expect(peligrosos).toEqual([]);
  });
});

// Genera CV FICTICIOS en PDF (texto real, legible por pdf.js) para demostraciones y pruebas.
// Todos los nombres, RUT, direcciones y empresas son inventados.

// Texto en WinAnsi: los acentos se escriben como escapes octales de PDF.
const WIN_ANSI = { á: '\\341', é: '\\351', í: '\\355', ó: '\\363', ú: '\\372', ñ: '\\361', Á: '\\301', É: '\\311', Í: '\\315', Ó: '\\323', Ú: '\\332', Ñ: '\\321', ü: '\\374', º: '\\272' }
const textoPdf = (s) => s.replace(/[\\()]/g, (c) => '\\' + c).replace(/[áéíóúñÁÉÍÓÚÑüº]/g, (c) => WIN_ANSI[c])

/**
 * @param {{ nombre: string, titulo: string, rut: string, direccion: string, telefono: string, correo: string,
 *           perfil: string[], experiencia: string[], formacion: string[], habilidades: string[] }} cv
 * @returns {Buffer} PDF de una página
 */
export function generarCvPdf(cv) {
  const lineas = [
    ['B', cv.nombre],
    ['', cv.titulo],
    ['', `RUT: ${cv.rut}   Dirección: ${cv.direccion}   Celular: ${cv.telefono}`],
    ['', `Email: ${cv.correo}`],
    ['', ''],
    ['B', 'PERFIL'], ...cv.perfil.map((l) => ['', l]), ['', ''],
    ['B', 'EXPERIENCIA'], ...cv.experiencia.map((l) => ['', l]), ['', ''],
    ['B', 'FORMACIÓN'], ...cv.formacion.map((l) => ['', l]), ['', ''],
    ['B', 'HABILIDADES'], ...cv.habilidades.map((l) => ['', l]),
  ]
  let y = 790
  const contenido = lineas.map(([estilo, texto]) => {
    const op = `BT ${estilo === 'B' ? '/F2 13' : '/F1 10'} Tf 50 ${y} Td (${textoPdf(texto)}) Tj ET`
    y -= estilo === 'B' ? 20 : 15
    return op
  }).join('\n')

  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(contenido, 'latin1')} >>\nstream\n${contenido}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = []
  objetos.forEach((o, i) => { offsets.push(Buffer.byteLength(pdf, 'latin1')); pdf += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = Buffer.byteLength(pdf, 'latin1')
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n` + offsets.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}

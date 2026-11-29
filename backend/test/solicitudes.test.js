import { beforeAll, describe, expect, test } from 'vitest'
import { existsSync, unlinkSync } from 'node:fs'
import ExcelJS from 'exceljs'
import { CV_PDF, ID, iniciar, sesiones } from './helpers.js'
import { rutaAbsoluta } from '../src/carpetas.js'

let app, db, s
beforeAll(async () => {
  ;({ app, db } = iniciar())
  s = await sesiones(app)
})

const leerCelda = async (ruta, nombreDefinido) => {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(ruta)
  const [hoja, celda] = wb.definedNames.model.find((d) => d.name === nombreDefinido).ranges[0].replace(/\$/g, '').replace(/'/g, '').split('!')
  return wb.getWorksheet(hoja).getCell(celda).value
}

describe('listado y detalle', () => {
  test('filtra por estado y texto', async () => {
    expect((await s.Evaluador.get('/api/solicitudes')).body).toHaveLength(5)
    const pendientes = await s.Evaluador.get('/api/solicitudes').query({ estado: 'Pendiente' })
    expect(pendientes.body.every((x) => x.estado === 'Pendiente')).toBe(true)
    expect((await s.Evaluador.get('/api/solicitudes').query({ q: 'Gruero' })).body.map((x) => x.candidato_nombre)).toEqual(['Pedro Soto'])
  })

  test('detalle con evaluación, documentos, competencias y antecedentes sugeridos', async () => {
    const r = await s.Evaluador.get('/api/solicitudes/1')
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ id: 1, candidato_nombre: 'Juan Pérez', estado: 'Finalizada', responsable_nombre: 'María Victoria' })
    expect(r.body.evaluacion.resultado).toBe('Recomendado')
    expect(r.body.competencias_familia.length).toBeGreaterThan(0)
    expect(typeof r.body.antecedentes_sugeridos).toBe('string')
    expect((await s.Evaluador.get('/api/solicitudes/99999')).status).toBe(404)
  })
})

describe('crear solicitud desde el panel', () => {
  const base = { candidatoId: 3, cargo: 'Gruero', familiaCargo: 'Operario Calificado' }

  test.each([
    [{ cargo: undefined }, /obligatorios/],
    [{ candidatoId: 99999 }, /Candidato no existe/],
    [{ estado: 'Cerrada' }, /Estado inválido/],
    [{ estado: 'Finalizada' }, /no puede crearse finalizada/],
    [{ responsableId: 99999 }, /responsable/],
  ])('400 con %o', async (cambio, mensaje) => {
    const r = await s.Analista.post('/api/solicitudes').send({ ...base, ...cambio })
    expect(r.status).toBe(400)
    expect(r.body.error).toMatch(mensaje)
  })

  test('403 para Evaluador', async () => {
    expect((await s.Evaluador.post('/api/solicitudes').send(base)).status).toBe(403)
  })

  test('201: crea carpeta con formulario, informe y pauta, y prellena el Excel', async () => {
    const r = await s.Analista.post('/api/solicitudes').send({ ...base, responsableId: ID.Evaluador, observaciones: 'Indagar trabajo en altura', fechaSolicitud: '2026-11-30' })
    expect(r.status).toBe(201)
    expect(r.body).toMatchObject({ estado: 'Pendiente', responsable_id: ID.Evaluador, fecha_solicitud: '2026-11-30' })
    const docs = db.prepare('SELECT tipo, ruta FROM documentos WHERE solicitud_id = ?').all(r.body.id)
    expect(docs.map((d) => d.tipo).sort()).toEqual(['formulario', 'informe', 'pauta'])
    const informe = rutaAbsoluta(docs.find((d) => d.tipo === 'informe').ruta)
    expect(await leerCelda(informe, 'Candidato')).toBe('Candidato/a: Pedro Soto')
    expect(db.prepare("SELECT COUNT(*) AS n FROM historial_solicitudes WHERE solicitud_id = ? AND accion = 'Solicitud creada'").get(r.body.id).n).toBe(1)
    expect(db.prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND titulo = 'Nueva evaluación asignada'").get(ID.Evaluador).n).toBe(1)
  })
})

describe('documentos de la solicitud', () => {
  test('404, 400 sin archivos y 403 para Evaluador', async () => {
    expect((await s.Analista.post('/api/solicitudes/99999/documentos').attach('cv', CV_PDF, 'cv.pdf')).status).toBe(404)
    expect((await s.Analista.post('/api/solicitudes/2/documentos').field('nada', 'x')).status).toBe(400)
    expect((await s.Evaluador.post('/api/solicitudes/2/documentos').attach('cv', CV_PDF, 'cv.pdf')).status).toBe(403)
  })

  test('una solicitud antigua sin carpeta la crea al adjuntar, y reemplaza el CV anterior', async () => {
    const r = await s.Analista.post('/api/solicitudes/2/documentos').attach('cv', CV_PDF, 'cv.pdf').attach('descriptor', CV_PDF, 'descriptor.pdf')
    expect(r.status).toBe(201)
    expect(r.body.map((d) => d.tipo).sort()).toEqual(['cv', 'descriptor', 'formulario', 'informe', 'pauta'])
    const carpeta = db.prepare('SELECT carpeta FROM solicitudes WHERE id = 2').get().carpeta
    expect(carpeta).toMatch(/^solicitudes\/0002_Maria_Gonzalez$/)

    const reemplazo = await s.Analista.post('/api/solicitudes/2/documentos').attach('cv', Buffer.from('%PDF-1.4\n% otro\n'), 'cv-nuevo.docx')
    expect(reemplazo.status).toBe(201)
    expect(reemplazo.body.filter((d) => d.tipo === 'cv')).toHaveLength(1)
    expect(db.prepare("SELECT accion FROM historial_solicitudes WHERE solicitud_id = 2 ORDER BY id DESC").get().accion).toBe('CV reemplazado')
  })

  test('descarga de documentos: 200, 404 inexistente y 404 si el archivo se borró', async () => {
    const doc = db.prepare("SELECT id, ruta FROM documentos WHERE solicitud_id = 2 AND tipo = 'descriptor'").get()
    expect((await s.Evaluador.get(`/api/documentos/${doc.id}/descargar`)).status).toBe(200)
    expect((await s.Evaluador.get('/api/documentos/99999/descargar')).status).toBe(404)
    unlinkSync(rutaAbsoluta(doc.ruta))
    expect((await s.Evaluador.get(`/api/documentos/${doc.id}/descargar`)).status).toBe(404)
  })
})

describe('cambios de estado y responsable', () => {
  test('PUT: 404, 400 estado y observaciones, 403 Evaluador ajeno o reasignando', async () => {
    expect((await s.Analista.put('/api/solicitudes/99999').send({ estado: 'En proceso' })).status).toBe(404)
    expect((await s.Analista.put('/api/solicitudes/3').send({ estado: 'Otro' })).status).toBe(400)
    expect((await s.Analista.put('/api/solicitudes/3').send({ observaciones: 123 })).status).toBe(400)
    // La solicitud 3 no tiene responsable: el evaluador no puede tocarla.
    expect((await s.Evaluador.put('/api/solicitudes/3').send({ estado: 'En proceso' })).status).toBe(403)
    // En la 4 sí es responsable, pero no puede reasignarla.
    expect((await s.Evaluador.put('/api/solicitudes/4').send({ responsableId: ID.Jefatura })).status).toBe(403)
    expect((await s.Analista.put('/api/solicitudes/3').send({ responsableId: 99999 })).status).toBe(400)
  })

  test('PUT: asigna responsable, cambia estado y observaciones, y deja historial', async () => {
    const r = await s.Analista.put('/api/solicitudes/3').send({ responsableId: ID.Evaluador, estado: 'En proceso', observaciones: 'Coordinar entrevista' })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ responsable_id: ID.Evaluador, estado: 'En proceso', observaciones: 'Coordinar entrevista' })
    const acciones = (await s.Analista.get('/api/solicitudes/3/historial')).body.map((h) => h.accion)
    expect(acciones).toEqual(expect.arrayContaining(['Cambio de estado', 'Observaciones actualizadas', 'Responsable actualizado']))
    const desasignar = await s.Analista.put('/api/solicitudes/3').send({ responsableId: null })
    expect(desasignar.body.responsable_id).toBeNull()
    expect((await s.Analista.get('/api/solicitudes/99999/historial')).status).toBe(404)
  })

  test('no se puede finalizar sin una evaluación final (409)', async () => {
    expect((await s.Analista.put('/api/solicitudes/5').send({ estado: 'Finalizada' })).status).toBe(409)
    expect((await s.Evaluador.patch('/api/solicitudes/5/estado').send({ estado: 'Finalizada' })).status).toBe(409)
  })

  test('PATCH estado: 400, 404, 403 y 200', async () => {
    expect((await s.Analista.patch('/api/solicitudes/4/estado').send({ estado: 'Cerrada' })).status).toBe(400)
    expect((await s.Analista.patch('/api/solicitudes/99999/estado').send({ estado: 'Pendiente' })).status).toBe(404)
    expect((await s.Evaluador.patch('/api/solicitudes/3/estado').send({ estado: 'Pendiente' })).status).toBe(403)
    const r = await s.Evaluador.patch('/api/solicitudes/4/estado').send({ estado: 'En proceso' })
    expect(r.status).toBe(200)
    expect(r.body.estado).toBe('En proceso')
  })
})

describe('evaluación psicolaboral', () => {
  test('GET evaluación: existente, nula y 404', async () => {
    expect((await s.Evaluador.get('/api/solicitudes/1/evaluacion')).body.resultado).toBe('Recomendado')
    expect((await s.Evaluador.get('/api/solicitudes/5/evaluacion')).body).toBeNull()
    expect((await s.Evaluador.get('/api/solicitudes/99999/evaluacion')).status).toBe(404)
  })

  test('validaciones y permisos', async () => {
    expect((await s.Evaluador.post('/api/solicitudes/99999/evaluacion').send({ resultado: 'x' })).status).toBe(404)
    expect((await s.Analista.post('/api/solicitudes/5/evaluacion').send({ resultado: 'x' })).status).toBe(403)
    expect((await s.Evaluador.post('/api/solicitudes/3/evaluacion').send({ resultado: 'x' })).status).toBe(403)
    const vacia = await s.Evaluador.post('/api/solicitudes/5/evaluacion').send({ competencias: { Liderazgo: 0 }, evidencias: { x: '  ' } })
    expect(vacia.status).toBe(400)
    expect(vacia.body.error).toMatch(/vacía/)
    expect((await s.Evaluador.post('/api/solicitudes/5/evaluacion').send({ borrador: false, resultado: 'Recomendable' })).status).toBe(400)
  })

  test('guarda un borrador y lo escribe en el informe Excel', async () => {
    // La solicitud 5 no tenía carpeta: se le crea al adjuntar el CV, con su informe.
    await s.Analista.post('/api/solicitudes/5/documentos').attach('cv', CV_PDF, 'cv.pdf')
    const competencias = (await s.Evaluador.get('/api/solicitudes/5')).body.competencias_familia.map((c) => c.nombre)
    const r = await s.Evaluador.post('/api/solicitudes/5/evaluacion').send({
      fechaEvaluacion: '2026-12-01', resultado: 'Recomendable con observaciones', observaciones: 'Buen manejo de equipos.',
      recomendaciones: 'Reforzar planificación.', competencias: { [competencias[0]]: 4 }, evidencias: { [competencias[0]]: 'Lideró un turno de 20 personas.' },
      motivacion: 'Crecer en la empresa.', fortalezas: 'Comunicación.', oportunidades: 'Delegar.',
    })
    expect(r.status).toBe(201)
    expect(r.body).toMatchObject({ borrador: 1, resultado: 'Recomendable con observaciones', advertencia_informe: null })
    const informe = db.prepare("SELECT ruta FROM documentos WHERE solicitud_id = 5 AND tipo = 'informe'").get().ruta
    expect(await leerCelda(rutaAbsoluta(informe), 'Recomendacion')).toBe('Recomendable con observaciones')
    expect(await leerCelda(rutaAbsoluta(informe), 'Evaluador')).toBe('María Victoria')
    expect(String(await leerCelda(rutaAbsoluta(informe), 'Titulo'))).toMatch(/\(BORRADOR\)$/)
  })

  test('finaliza la evaluación y cierra la solicitud', async () => {
    const r = await s.Evaluador.post('/api/solicitudes/5/evaluacion').send({ fechaEvaluacion: '2026-12-02', resultado: 'Recomendable', borrador: false, estado: 'Finalizada' })
    expect(r.status).toBe(201)
    expect(r.body.borrador).toBe(0)
    const sol = (await s.Evaluador.get('/api/solicitudes/5')).body
    expect(sol.estado).toBe('Finalizada')
    expect(sol.evaluacion.fecha_evaluacion).toBe('2026-12-02')
    // Con la evaluación final, la Jefatura puede volver a marcarla Finalizada sin conflicto.
    expect((await s.Jefatura.patch('/api/solicitudes/5/estado').send({ estado: 'Finalizada' })).status).toBe(200)
  })

  test('si el Excel no se puede escribir, la evaluación se guarda igual con una advertencia', async () => {
    const informe = db.prepare("SELECT ruta FROM documentos WHERE solicitud_id = 5 AND tipo = 'informe'").get().ruta
    unlinkSync(rutaAbsoluta(informe))
    const r = await s.Jefatura.post('/api/solicitudes/5/evaluacion').send({ observaciones: 'Actualización de jefatura' })
    expect(r.status).toBe(201)
    expect(r.body.advertencia_informe).toMatch(/no se pudo actualizar el informe/)
    expect(existsSync(rutaAbsoluta(informe))).toBe(false)
  })
})

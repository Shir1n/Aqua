import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { db } from './db.js'

export const sha = (s) => createHash('sha256').update(String(s)).digest('hex')
export function passwordHash(password) { const salt=randomBytes(16).toString('hex');return `scrypt:${salt}:${scryptSync(password,salt,64).toString('hex')}` }
export function verifyPassword(password,stored) {
  if (!stored) return false
  if (!stored.startsWith('scrypt:')) return timingSafeEqual(Buffer.from(sha(password)),Buffer.from(stored))
  const parts=stored.split(':');if(parts.length!==3||!/^[a-f0-9]{128}$/.test(parts[2]))return false
  return timingSafeEqual(scryptSync(password,parts[1],64),Buffer.from(parts[2],'hex'))
}

// ---------------------------------------------------------------------------
// Autenticación con JWT (JSON Web Token)
//
// - El token se firma con HS256 y la clave JWT_SECRET (backend/.env). Lleva el id del
//   usuario (sub), su rol, un identificador único (jti), emisor/audiencia y vencimiento.
// - Un JWT por sí solo no se puede "cerrar": seguiría siendo válido hasta vencer. Por eso
//   cada jti se registra en la tabla `sesiones`; cerrar sesión, cambiar la contraseña o
//   desactivar la cuenta borra ese registro y el token deja de servir de inmediato.
// - Los permisos se toman de la base de datos en cada petición (no solo del token), así
//   un cambio de rol hecho por un administrador aplica sin esperar a que el token venza.
// ---------------------------------------------------------------------------

export const JWT_ISSUER = 'sigma-aqua'
export const JWT_AUDIENCE = 'sigma-aqua-api'
export const JWT_DURACION_SEG = 12 * 60 * 60 // 12 horas

let secretoTemporal
function jwtSecret() {
  const secreto = process.env.JWT_SECRET
  if (secreto) {
    if (secreto.length < 32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres')
    return secreto
  }
  if (process.env.NODE_ENV === 'production') throw new Error('Falta JWT_SECRET en backend/.env')
  // Desarrollo sin configurar: clave aleatoria por proceso (las sesiones se pierden al reiniciar).
  if (!secretoTemporal) {
    secretoTemporal = randomBytes(48).toString('hex')
    console.warn('[SIGMA-Aqua] JWT_SECRET no está definido: se usa una clave temporal. Configúralo en backend/.env.')
  }
  return secretoTemporal
}

/** Crea la sesión del usuario y devuelve el JWT firmado. */
export function createSession(user) {
  const jti = randomUUID()
  const venceEn = new Date(Date.now() + JWT_DURACION_SEG * 1000).toISOString()
  db.prepare('INSERT INTO sesiones(token_hash,usuario_id,vence_en) VALUES(?,?,?)').run(sha(jti), user.id, venceEn)
  return jwt.sign(
    { rol: user.rol, nombre: user.nombre },
    jwtSecret(),
    { algorithm: 'HS256', subject: String(user.id), jwtid: jti, issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: JWT_DURACION_SEG },
  )
}

/** Cierra una sesión concreta (por su jti). */
export function closeSession(jti) {
  db.prepare('DELETE FROM sesiones WHERE token_hash=?').run(sha(jti))
}

/** Cierra las demás sesiones del usuario, conservando la actual. */
export function closeOtherSessions(userId, jtiActual) {
  db.prepare('DELETE FROM sesiones WHERE usuario_id=? AND token_hash<>?').run(userId, sha(jtiActual))
}

export function requireAuth(req,res,next) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '')
  if (!match) return res.status(401).json({error:'Inicia sesión para continuar'})
  let payload
  try {
    payload = jwt.verify(match[1], jwtSecret(), { algorithms: ['HS256'], issuer: JWT_ISSUER, audience: JWT_AUDIENCE })
  } catch (err) {
    const error = err?.name === 'TokenExpiredError' ? 'La sesión venció; inicia sesión nuevamente' : 'Token inválido; inicia sesión nuevamente'
    return res.status(401).json({error})
  }
  if (!payload.jti || !payload.sub) return res.status(401).json({error:'Token inválido; inicia sesión nuevamente'})
  const u = db.prepare(`SELECT u.id,u.nombre,u.correo,u.rol,u.activo FROM sesiones s JOIN usuarios u ON u.id=s.usuario_id WHERE s.token_hash=? AND s.vence_en>?`).get(sha(payload.jti),new Date().toISOString())
  if (!u || !u.activo || String(u.id) !== payload.sub) return res.status(401).json({error:'Sesión cerrada o cuenta desactivada'})
  req.user = u
  req.sessionId = payload.jti
  next()
}
export function requireRole(...roles) { return (req,res,next)=> roles.includes(req.user?.rol) ? next() : res.status(403).json({error:'No tienes permiso para esta acción'}) }
export function audit(req,accion,detalle='') {
  db.prepare('INSERT INTO auditoria(usuario_id,accion,detalle,creado_en) VALUES(?,?,?,?)').run(req.user?.id||null,accion,String(detalle).slice(0,500),new Date().toISOString())
}

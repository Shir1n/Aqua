// Límite simple de envíos por IP para rutas públicas (en memoria; suficiente para un monolito).
export function crearLimitador({ maximo, ventanaMs, mensaje = 'Demasiados envíos. Intenta nuevamente en unos minutos.' }) {
  const envios = new Map()
  return function limitar(req, res, next) {
    const ahora = Date.now()
    const lista = (envios.get(req.ip) || []).filter((t) => ahora - t < ventanaMs)
    if (lista.length >= maximo) return res.status(429).json({ error: mensaje })
    lista.push(ahora)
    envios.set(req.ip, lista)
    if (envios.size > 5000) for (const [k, v] of envios) if (!v.some((t) => ahora - t < ventanaMs)) envios.delete(k)
    next()
  }
}

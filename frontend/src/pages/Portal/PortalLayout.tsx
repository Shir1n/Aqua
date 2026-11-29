import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import logo from '../../assets/logo_pag_inicio.png'
import './portal.css'

/** Marco del portal público de empleos (sin sesión). */
export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="pt-shell">
      <header className="pt-topbar">
        <Link to="/empleos" className="pt-brand" aria-label="AquaChile, ofertas laborales">
          <img src={logo} alt="AquaChile" />
          <span className="pt-brand-divider" aria-hidden="true" />
          <span className="pt-brand-area">TRABAJA CON NOSOTROS</span>
        </Link>
        <Link to="/login" className="pt-staff-link">Acceso colaboradores</Link>
      </header>
      <main className="pt-main">{children}</main>
      <footer className="pt-footer">
        <span>AquaChile · Reclutamiento y Selección</span>
        <span>Tus datos se usan solo para este proceso de selección.</span>
      </footer>
    </div>
  )
}

/** Convierte un texto con una idea por línea en una lista. */
export function lineas(texto: string): string[] {
  return texto.split('\n').map((l) => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean)
}

export function fechaCorta(iso: string | null): string {
  if (!iso) return ''
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}-${m}-${a}`
}

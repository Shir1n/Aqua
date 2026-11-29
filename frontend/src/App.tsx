import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './AuthContext'
import Layout from './components/Layout'
import Login from './pages/Login/LoginPage'
import RegisterPage from './pages/Login/RegisterPage'
import Dashboard from './pages/Dashboard/DashboardPage'
import Candidatos from './pages/Candidatos/CandidatosPage'
import CandidatoForm from './pages/CandidatoForm/CandidatoFormPage'
import Solicitudes from './pages/Solicitudes/SolicitudesPage'
import SolicitudForm from './pages/SolicitudForm/SolicitudFormPage'
import SolicitudDetalle from './pages/SolicitudDetalle/SolicitudDetallePage'
import EstadisticasPage from './pages/Extra/EstadisticasPage'
import UsuariosPage from './pages/Extra/UsuariosPage'
import KanbanPage from './pages/Extra/KanbanPage'
import BusquedaPage from './pages/Extra/BusquedaPage'
import HistorialCandidatoPage from './pages/Extra/HistorialCandidatoPage'
import HerramientasPage from './pages/Extra/HerramientasPage'
import PortalPage from './pages/Portal/PortalPage'
import OfertaPublicaPage from './pages/Portal/OfertaPublicaPage'
import PostularPage from './pages/Portal/PostularPage'
import OfertasPage from './pages/Ofertas/OfertasPage'
import OfertaFormPage from './pages/Ofertas/OfertaFormPage'
import PostulacionesPage from './pages/Ofertas/PostulacionesPage'
import PostulacionDetallePage from './pages/Ofertas/PostulacionDetallePage'

function AdminOnly({children}:{children:ReactNode}) { const {user}=useAuth(); return user?.rol==='Administrador'?<>{children}</>:<Navigate to="/" replace/> }

// Ofertas y postulaciones: solo los roles que reclutan (la API aplica la misma regla).
export const ROLES_RECLUTAMIENTO = ['Administrador', 'Analista', 'Jefatura']
function Reclutamiento({children}:{children:ReactNode}) { const {user}=useAuth(); return ROLES_RECLUTAMIENTO.includes(user?.rol ?? '')?<>{children}</>:<Navigate to="/" replace/> }

function Protected({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  return user ? <>{children}</> : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<RegisterPage />} />
          {/* Portal público de empleos: sin sesión */}
          <Route path="/empleos" element={<PortalPage />} />
          <Route path="/empleos/:id" element={<OfertaPublicaPage />} />
          <Route path="/empleos/:id/postular" element={<PostularPage />} />
          <Route
            element={
              <Protected>
                <Layout />
              </Protected>
            }
          >
            <Route path="/" element={<Dashboard />} />
            <Route path="/candidatos" element={<Candidatos />} />
            <Route path="/candidatos/nuevo" element={<CandidatoForm />} />
            <Route path="/candidatos/:id/editar" element={<CandidatoForm />} />
            <Route path="/solicitudes" element={<Solicitudes />} />
            <Route path="/solicitudes/nueva" element={<SolicitudForm />} />
            <Route path="/solicitudes/:id" element={<SolicitudDetalle />} />
            <Route path="/kanban" element={<KanbanPage/>}/>
            <Route path="/buscar" element={<BusquedaPage/>}/>
            <Route path="/candidatos/:id/historial" element={<HistorialCandidatoPage/>}/>
            <Route path="/herramientas" element={<HerramientasPage/>}/>
            {/* La agenda vive en el Inicio; se mantiene /agenda para no romper enlaces antiguos. */}
            <Route path="/agenda" element={<Navigate to="/" replace />}/>
            <Route path="/estadisticas" element={<EstadisticasPage/>}/>
            <Route path="/usuarios" element={<AdminOnly><UsuariosPage/></AdminOnly>}/>
            <Route path="/ofertas" element={<Reclutamiento><OfertasPage/></Reclutamiento>}/>
            <Route path="/ofertas/nueva" element={<Reclutamiento><OfertaFormPage/></Reclutamiento>}/>
            <Route path="/ofertas/:id/editar" element={<Reclutamiento><OfertaFormPage/></Reclutamiento>}/>
            <Route path="/postulaciones" element={<Reclutamiento><PostulacionesPage/></Reclutamiento>}/>
            <Route path="/postulaciones/:id" element={<Reclutamiento><PostulacionDetallePage/></Reclutamiento>}/>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

import { useId, useState } from 'react'
import { LogOut, Menu, Plus, UserCheck, X } from 'lucide-react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import BrandMark from './BrandMark'

function AppNavbar() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const navId = useId()

  const handleSignOut = () => {
    setMenuOpen(false)
    signOut()
    navigate('/login', { replace: true })
  }

  const closeMenu = () => setMenuOpen(false)

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <div className="site-header-top">
          <Link
            className="dashboard-brand"
            to={user ? '/dashboard' : '/login'}
            aria-label="Rede Busca — Página inicial"
            onClick={closeMenu}
          >
            <BrandMark />
            <span>
              <span className="dashboard-brand-name">Rede Busca</span>
              <span className="site-brand-caption">Informação e apoio</span>
            </span>
          </Link>

          {user ? (
            <button
              type="button"
              className="site-menu-toggle"
              aria-expanded={menuOpen}
              aria-controls={navId}
              aria-label={menuOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'}
              onClick={() => setMenuOpen((current) => !current)}
            >
              {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
              <span>{menuOpen ? 'Fechar' : 'Menu'}</span>
            </button>
          ) : (
            <Link className="site-nav-cta" to="/login">
              Entrar na plataforma
            </Link>
          )}
        </div>

        {user && (
          <nav
            id={navId}
            className={`site-nav ${menuOpen ? 'is-open' : ''}`}
            aria-label="Navegação principal"
          >
            <ul className="site-nav-links">
              <li>
                <NavLink
                  to="/dashboard"
                  onClick={closeMenu}
                  className={({ isActive }) =>
                    `site-nav-link ${isActive ? 'is-active' : ''}`
                  }
                >
                  Início
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/minhas-publicacoes"
                  onClick={closeMenu}
                  className={({ isActive }) =>
                    `site-nav-link ${isActive ? 'is-active' : ''}`
                  }
                >
                  Minhas publicações
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/desaparecimentos/novo"
                  onClick={closeMenu}
                  className={({ isActive }) =>
                    `site-nav-cta ${isActive ? 'is-active' : ''}`
                  }
                >
                  <Plus size={14} aria-hidden="true" />
                  Registrar desaparecimento
                </NavLink>
              </li>
            </ul>

            <div className="site-nav-account">
              <div className="site-user-identity" title={user.email}>
                <UserCheck size={14} aria-hidden="true" />
                <div>
                  <span className="site-user-name">{user.name}</span>
                  <span className="site-user-email">{user.email}</span>
                </div>
              </div>
              <button
                className="dashboard-logout site-logout-button"
                type="button"
                onClick={handleSignOut}
              >
                <LogOut size={14} aria-hidden="true" />
                Sair
              </button>
            </div>
          </nav>
        )}
      </div>
    </header>
  )
}

export default AppNavbar

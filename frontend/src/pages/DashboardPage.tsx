import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertCircle, ArrowDownUp, LockKeyhole, Plus, RotateCcw, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import AppFooter from '../components/layout/AppFooter'
import AppNavbar from '../components/layout/AppNavbar'
import PublicationCard from '../components/publications/PublicationCard'
import PublicationStatusFilter from '../components/publications/PublicationStatusFilter'
import { useAuth } from '../contexts/AuthContext'
import { ApiError } from '../services/api'
import { listPublications } from '../services/publications.service'
import {
  BRAZILIAN_STATES,
  type PaginationMeta,
  type PublicationStatus,
  type PublicPublication,
} from '../types/publication'

const PAGE_SIZE = 9

function DashboardPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const demo = searchParams.get('demo') === 'true'
  const [demoAvailable, setDemoAvailable] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [cityInput, setCityInput] = useState('')
  const [appliedFilters, setAppliedFilters] = useState<{
    search: string
    state: string
    city: string
    sort: 'newest' | 'oldest'
    status: PublicationStatus | ''
  }>({
    search: '',
    state: '',
    city: '',
    sort: 'newest',
    status: '',
  })

  const [publications, setPublications] = useState<PublicPublication[]>([])
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
    hasMore: false,
  })
  const [availableCities, setAvailableCities] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const requestIdRef = useRef(0)

  const fetchFeed = useCallback(
    async (page: number, append: boolean) => {
      const requestId = ++requestIdRef.current
      if (append) {
        setLoadingMore(true)
      } else {
        setLoading(true)
      }
      setErrorMessage('')

      try {
        const result = await listPublications(
          {
            page, demo,
            limit: PAGE_SIZE,
            search: appliedFilters.search || undefined,
            state: appliedFilters.state || undefined,
            city: appliedFilters.city || undefined,
            sort: appliedFilters.sort,
            status: appliedFilters.status || undefined,
          },
        )

        if (requestId !== requestIdRef.current) return

        setPublications((current) =>
          append ? [...current, ...result.publications] : result.publications,
        )
        setPagination(result.pagination)
        setDemoAvailable(Boolean(result.meta.demoAvailable))
        setAvailableCities(result.meta.availableCities)
      } catch (error) {
        if (requestId !== requestIdRef.current) return
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'Não foi possível carregar as publicações no momento.',
        )
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [appliedFilters, demo],
  )

  useEffect(() => {
    const requestId = ++requestIdRef.current

    listPublications(
      {
        page: 1, demo,
        limit: PAGE_SIZE,
        search: appliedFilters.search || undefined,
        state: appliedFilters.state || undefined,
        city: appliedFilters.city || undefined,
        sort: appliedFilters.sort,
        status: appliedFilters.status || undefined,
      },
    )
      .then((result) => {
        if (requestId !== requestIdRef.current) return
        setPublications(result.publications)
        setPagination(result.pagination)
        setDemoAvailable(Boolean(result.meta.demoAvailable))
        setAvailableCities(result.meta.availableCities)
        setErrorMessage('')
      })
      .catch((error) => {
        if (requestId !== requestIdRef.current) return
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'Não foi possível carregar as publicações no momento.',
        )
      })
      .finally(() => {
        if (requestId === requestIdRef.current) {
          setLoading(false)
          setLoadingMore(false)
        }
      })

    return () => {
      requestIdRef.current += 1
    }
  }, [appliedFilters, demo])

  if (!user) return null

  const hasActiveFilters = Boolean(
    appliedFilters.search || appliedFilters.state || appliedFilters.city || appliedFilters.status,
  )

  const handleFilterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoading(true)
    setAppliedFilters((current) => ({
      ...current,
      search: searchInput.trim(),
      city: cityInput.trim(),
    }))
  }

  const handleClearFilters = () => {
    setSearchInput('')
    setCityInput('')
    setLoading(true)
    setAppliedFilters({
      search: '',
      state: '',
      city: '',
      sort: 'newest',
      status: '',
    })
  }

  return (
    <div className="app-shell">
      <AppNavbar />

      <main className="app-main">
        <section className="feed-hero" aria-labelledby="feed-title">
          <div className="feed-hero-copy">
            <p className="dashboard-eyebrow">Rede de apoio institucional</p>
            <h1 id="feed-title" className="feed-hero-title">
              Informação clara para apoiar buscas com responsabilidade.
            </h1>
            <p className="feed-hero-description">
              Consulte registros autorizados por nome ou localidade aproximada. Dados privados,
              condições de saúde, contatos particulares e endereços completos permanecem protegidos.
            </p>
          </div>
          <div className="feed-hero-actions">
            <Link className="dashboard-create-link feed-primary-cta" to="/desaparecimentos/novo">
              <Plus size={16} aria-hidden="true" />
              Registrar desaparecimento
            </Link>
            {user && <Link className="feed-secondary-cta" to="/minhas-publicacoes">Minhas publicações</Link>}
            {(demoAvailable || demo) && (
              <Link className="feed-secondary-cta" to={demo ? '/dashboard' : '/dashboard?demo=true'}
                onClick={() => setLoading(true)}>
                {demo ? 'Ver casos públicos' : 'Ver demonstração acadêmica'}
              </Link>
            )}
          </div>
        </section>

        {demo ? (
          <div className="feed-mode-notice" role="note">
            <LockKeyhole size={16} aria-hidden="true" />
            <p>
              <strong>Demonstração acadêmica:</strong> este feed compartilhado exibe
              exclusivamente registros fictícios autorizados, separados de dados reais.
            </p>
          </div>
        ) : (
          <div className="feed-mode-notice" role="note">
            <LockKeyhole size={16} aria-hidden="true" />
            <p>
              <strong>Aprovação obrigatória:</strong> registros não aprovados para
              divulgação pública ficam visíveis apenas para a conta que os cadastrou.
            </p>
          </div>
        )}

        <section className="feed-controls-section" aria-label="Pesquisa e filtros de publicações">
          <form className="feed-filters-form" onSubmit={handleFilterSubmit}>
            <div className="feed-filter-search">
              <label className="question-label" htmlFor="feed-search-input">
                Pesquisar por nome ou localização
              </label>
              <div className="feed-search-row">
                <span className="feed-search-icon" aria-hidden="true">
                  <Search size={16} />
                </span>
                <input
                  id="feed-search-input"
                  type="search"
                  className="question-control feed-search-control"
                  placeholder="Digite o nome, cidade ou UF"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </div>
            </div>

            <div className="feed-filter-field">
              <label className="question-label" htmlFor="feed-state-select">
                Estado (UF)
              </label>
              <select
                id="feed-state-select"
                className="question-control"
                value={appliedFilters.state}
                onChange={(event) => {
                  setLoading(true)
                  setAppliedFilters((current) => ({
                    ...current,
                    state: event.target.value,
                  }))
                }}
              >
                <option value="">Todos os estados</option>
                {BRAZILIAN_STATES.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </div>

            <div className="feed-filter-field">
              <label className="question-label" htmlFor="feed-city-input">
                Cidade
              </label>
              <input
                id="feed-city-input"
                type="text"
                list="feed-city-suggestions"
                className="question-control"
                placeholder="Filtrar por cidade"
                value={cityInput}
                onChange={(event) => setCityInput(event.target.value)}
              />
              {availableCities.length > 0 && (
                <datalist id="feed-city-suggestions">
                  {availableCities.map((city) => (
                    <option key={city} value={city} />
                  ))}
                </datalist>
              )}
            </div>

            <div className="feed-filter-field">
              <label className="question-label" htmlFor="feed-sort-select">
                Ordenar por data
              </label>
              <div className="feed-sort-wrap">
                <ArrowDownUp size={15} aria-hidden="true" />
                <select
                  id="feed-sort-select"
                  className="question-control feed-sort-control"
                  value={appliedFilters.sort}
                  onChange={(event) => {
                    setLoading(true)
                    setAppliedFilters((current) => ({
                      ...current,
                      sort: event.target.value as 'newest' | 'oldest',
                    }))
                  }}
                >
                  <option value="newest">Mais recentes</option>
                  <option value="oldest">Mais antigos</option>
                </select>
              </div>
            </div>

            <PublicationStatusFilter
              id="feed-status-select"
              value={appliedFilters.status}
              onChange={(status) => {
                setLoading(true)
                setAppliedFilters((current) => ({ ...current, status }))
              }}
            />
            <div className="feed-filter-actions">
              <button className="question-continue feed-apply-button" type="submit">
                Filtrar
              </button>
              {hasActiveFilters && (
                <button
                  className="question-back feed-clear-button"
                  type="button"
                  onClick={handleClearFilters}
                >
                  Limpar
                </button>
              )}
            </div>
          </form>
        </section>

        <section
          className="feed-results-section"
          aria-label="Listagem de publicações"
          aria-busy={loading || loadingMore}
        >
          <div className="feed-results-header">
            <h2 className="feed-results-title">Publicações</h2>
            {!loading && !errorMessage && pagination.total > 0 && (
              <p className="feed-results-count">
                Exibindo {publications.length} de {pagination.total}{' '}
                {pagination.total === 1 ? 'registro' : 'registros'}
              </p>
            )}
          </div>

          {loading ? (
            <div className="pub-grid" role="status" aria-label="Carregando publicações">
              {[1, 2, 3].map((item) => (
                <div key={item} className="pub-skeleton-card" aria-hidden="true">
                  <div className="pub-skeleton-media" />
                  <div className="pub-skeleton-line pub-skeleton-short" />
                  <div className="pub-skeleton-line pub-skeleton-title" />
                  <div className="pub-skeleton-line" />
                  <div className="pub-skeleton-line pub-skeleton-short" />
                </div>
              ))}
            </div>
          ) : errorMessage ? (
            <div className="feed-state-box is-error" role="alert">
              <AlertCircle size={20} aria-hidden="true" />
              <div>
                <h3>Não foi possível carregar as publicações</h3>
                <p>{errorMessage}</p>
                <button
                  className="question-back"
                  type="button"
                  onClick={() => void fetchFeed(1, false)}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Tentar novamente
                </button>
              </div>
            </div>
          ) : publications.length === 0 ? (
            <div className="feed-state-box" role="status">
              <div>
                <h3>
                  {hasActiveFilters
                    ? 'Nenhuma publicação corresponde aos filtros informados'
                    : 'Nenhuma publicação disponível nesta visualização'}
                </h3>
                <p>
                  {hasActiveFilters
                    ? 'Tente ajustar o termo pesquisado ou limpar os filtros de estado e cidade.'
                    : 'Você pode consultar seus registros em Minhas publicações ou iniciar um novo cadastro responsável.'}
                </p>
                <div className="feed-state-actions">
                  {hasActiveFilters ? (
                    <button
                      className="question-continue"
                      type="button"
                      onClick={handleClearFilters}
                    >
                      Limpar filtros
                    </button>
                  ) : (
                    <Link className="question-continue" to="/desaparecimentos/novo">
                      Registrar desaparecimento
                    </Link>
                  )}
                  <Link className="question-back" to="/minhas-publicacoes">
                    Ir para Minhas publicações
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="pub-grid">
                {publications.map((publication) => (
                  <PublicationCard
                    key={publication.id}
                    publication={publication}
                    from="feed"
                  />
                ))}
              </div>

              {pagination.hasMore && (
                <div className="feed-load-more">
                  <button
                    className="question-back feed-load-more-button"
                    type="button"
                    disabled={loadingMore}
                    aria-busy={loadingMore}
                    onClick={() => void fetchFeed(pagination.page + 1, true)}
                  >
                    {loadingMore ? 'Carregando mais…' : 'Carregar mais'}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      <AppFooter />
    </div>
  )
}

export default DashboardPage

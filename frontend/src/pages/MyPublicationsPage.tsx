import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowDownUp, LockKeyhole, Plus, RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import AppFooter from '../components/layout/AppFooter'
import AppNavbar from '../components/layout/AppNavbar'
import PublicationCard from '../components/publications/PublicationCard'
import PublicationStatusControl from '../components/publications/PublicationStatusControl'
import PublicationStatusFilter from '../components/publications/PublicationStatusFilter'
import { useAuth } from '../contexts/AuthContext'
import { ApiError } from '../services/api'
import { listMyPublications } from '../services/publications.service'
import type { PaginationMeta, PublicationStatus, PublicPublication } from '../types/publication'

const PAGE_SIZE = 9

function MyPublicationsPage() {
  const { token, signOut } = useAuth()
  const [status, setStatus] = useState<PublicationStatus | ''>('')
  const [canReview, setCanReview] = useState(false)
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest')
  const [publications, setPublications] = useState<PublicPublication[]>([])
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
    hasMore: false,
  })
  const [revision, setRevision] = useState(0)
  const [statusNotice, setStatusNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const requestIdRef = useRef(0)

  const fetchMine = useCallback(
    async (page: number, append: boolean) => {
      if (!token) return
      const requestId = ++requestIdRef.current
      if (append) {
        setLoadingMore(true)
      } else {
        setLoading(true)
      }
      setErrorMessage('')

      try {
        const result = await listMyPublications({ page, limit: PAGE_SIZE, sort, status: status || undefined }, token)
        if (requestId !== requestIdRef.current) return

        setPublications((current) =>
          append ? [...current, ...result.publications] : result.publications,
        )
        setPagination(result.pagination)
        setCanReview(Boolean(result.meta.canReview))
      } catch (error) {
        if (requestId !== requestIdRef.current) return
        if (error instanceof ApiError && error.status === 401) {
          signOut()
          return
        }
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'Não foi possível carregar suas publicações.',
        )
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [signOut, sort, status, token],
  )

  useEffect(() => {
    if (!token) return
    const requestId = ++requestIdRef.current

    listMyPublications({ page: 1, limit: PAGE_SIZE, sort, status: status || undefined }, token)
      .then((result) => {
        if (requestId !== requestIdRef.current) return
        setPublications(result.publications)
        setPagination(result.pagination)
        setCanReview(Boolean(result.meta.canReview))
        setErrorMessage('')
      })
      .catch((error) => {
        if (requestId !== requestIdRef.current) return
        if (error instanceof ApiError && error.status === 401) {
          signOut()
          return
        }
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'Não foi possível carregar suas publicações.',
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
  }, [revision, signOut, sort, status, token])

  return (
    <div className="app-shell">
      <AppNavbar />

      <main className="app-main">
        <section className="feed-hero mine-hero" aria-labelledby="mine-title">
          <div className="feed-hero-copy">
            <p className="dashboard-eyebrow">Área do responsável</p>
            <h1 id="mine-title" className="feed-hero-title">
              Minhas publicações
            </h1>
            <p className="feed-hero-description">
              Acompanhe os registros criados pela sua conta. Dados privados e respostas sensíveis
              permanecem isolados e não são exibidos nesta listagem.
            </p>
          </div>
          <div className="feed-hero-actions">
            {canReview && <Link className="feed-secondary-cta" to="/revisao-publicacoes">Revisar solicitações</Link>}
            <Link className="dashboard-create-link feed-primary-cta" to="/desaparecimentos/novo">
              <Plus size={16} aria-hidden="true" />
              Registrar desaparecimento
            </Link>
          </div>
        </section>

        <div className="feed-mode-notice" role="note">
          <LockKeyhole size={16} aria-hidden="true" />
          <p>
            Você pode atualizar o status dos seus registros nesta página.
          </p>
        </div>

        <section
          className="feed-results-section"
          aria-label="Registros do usuário autenticado"
          aria-busy={loading || loadingMore}
        >
          <div className="feed-results-header">
            <div>
              <h2 className="feed-results-title">Registros cadastrados</h2>
              {!loading && !errorMessage && pagination.total > 0 && (
                <p className="feed-results-count">
                  Exibindo {publications.length} de {pagination.total}{' '}
                  {pagination.total === 1 ? 'publicação' : 'publicações'}
                </p>
              )}
            </div>

            <PublicationStatusFilter
              id="mine-status-select"
              value={status}
              onChange={(value) => {
                setLoading(true)
                setStatus(value)
              }}
            />
            <div className="mine-sort-field">
              <label className="visually-hidden" htmlFor="mine-sort-select">
                Ordenar minhas publicações
              </label>
              <div className="feed-sort-wrap">
                <ArrowDownUp size={15} aria-hidden="true" />
                <select
                  id="mine-sort-select"
                  className="question-control feed-sort-control"
                  value={sort}
                  onChange={(event) => {
                    setLoading(true)
                    setSort(event.target.value as 'newest' | 'oldest')
                  }}
                >
                  <option value="newest">Mais recentes</option>
                  <option value="oldest">Mais antigos</option>
                </select>
              </div>
            </div>
          </div>

          {statusNotice && <p className="detail-feedback" role="status">{statusNotice}</p>}
          {loading ? (
            <div className="pub-grid" role="status" aria-label="Carregando suas publicações">
              {[1, 2].map((item) => (
                <div key={item} className="pub-skeleton-card" aria-hidden="true">
                  <div className="pub-skeleton-media" />
                  <div className="pub-skeleton-line pub-skeleton-short" />
                  <div className="pub-skeleton-line pub-skeleton-title" />
                  <div className="pub-skeleton-line" />
                </div>
              ))}
            </div>
          ) : errorMessage ? (
            <div className="feed-state-box is-error" role="alert">
              <AlertCircle size={20} aria-hidden="true" />
              <div>
                <h3>Erro ao carregar seus registros</h3>
                <p>{errorMessage}</p>
                <button
                  className="question-back"
                  type="button"
                  onClick={() => void fetchMine(1, false)}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Tentar novamente
                </button>
              </div>
            </div>
          ) : publications.length === 0 && status ? (
            <div className="feed-state-box" role="status">
              <h3>Nenhuma publicação com esse status</h3>
            </div>
          ) : publications.length === 0 ? (
            <div className="feed-state-box" role="status">
              <div>
                <h3>Você ainda não possui publicações registradas</h3>
                <p>
                  Quando registrar um caso pelo questionário guiado, ele aparecerá nesta área com
                  acesso exclusivo aos detalhes.
                </p>
                <div className="feed-state-actions">
                  <Link className="question-continue" to="/desaparecimentos/novo">
                    Registrar desaparecimento
                  </Link>
                  <Link className="question-back" to="/dashboard">
                    Voltar ao início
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
                    from="mine"
                    extraSection={
                      <PublicationStatusControl
                        publicationId={publication.id}
                        currentStatus={publication.status}
                        onUpdated={() => {
                          setStatusNotice('Status atualizado.')
                          setLoading(true)
                          setRevision((current) => current + 1)
                        }}
                      />
                    }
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
                    onClick={() => void fetchMine(pagination.page + 1, true)}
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

export default MyPublicationsPage

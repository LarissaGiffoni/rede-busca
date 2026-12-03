import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  LockKeyhole,
  PhoneCall,
  Share2,
} from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import AppFooter from '../components/layout/AppFooter'
import AppNavbar from '../components/layout/AppNavbar'
import PublicationLocationOverview from '../components/publications/PublicationLocationOverview'
import PublicationVisibilityControl from '../components/publications/PublicationVisibilityControl'
import PublicationStatusControl from '../components/publications/PublicationStatusControl'
import PublicationPhoto from '../components/publications/PublicationPhoto'
import { PublicationStatusBadge } from '../components/publications/PublicationStatusBadge'
import { useAuth } from '../contexts/AuthContext'
import { ApiError } from '../services/api'
import { getPublicationById } from '../services/publications.service'
import type { PublicPublication } from '../types/publication'

type DetailLocationState = {
  created?: boolean
  from?: 'feed' | 'mine'
} | null

function PublicationDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { token, user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const locationState = location.state as DetailLocationState

  const [loadedPublication, setPublication] = useState<{
    data: PublicPublication
    token: string | null
  } | null>(null)
  const publication = loadedPublication && loadedPublication.data.id === id &&
    (loadedPublication.data.visibility === 'PUBLIC_APPROVED' || loadedPublication.data.visibility === 'PUBLIC_DEMO' ||
      (loadedPublication.data.visibility === 'OWNER_ONLY' && token && loadedPublication.token === token))
    ? loadedPublication.data
    : null
  const canShare = publication?.visibility === 'PUBLIC_DEMO' || publication?.visibility === 'PUBLIC_APPROVED' || publication?.moderation === 'PUBLIC'
  const [loading, setLoading] = useState(true)
  const [errorStatus, setErrorStatus] = useState<number | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [feedback, setFeedback] = useState('')

  const loadPublication = useCallback(async () => {
    if (!id) {
      setErrorStatus(404)
      setErrorMessage('Publicação não encontrada.')
      setLoading(false)
      return
    }

    setLoading(true)
    setErrorStatus(null)
    setErrorMessage('')

    try {
      const result = await getPublicationById(id, token)
      setPublication({ data: result.publication, token })
    } catch (error) {
      setPublication(null)
      if (error instanceof ApiError) {
        setErrorStatus(error.status)
        setErrorMessage(error.message)
      } else {
        setErrorStatus(0)
        setErrorMessage('Não foi possível carregar os detalhes desta publicação.')
      }
    } finally {
      setLoading(false)
    }
  }, [id, token])

  useEffect(() => {
    if (!id) return
    let active = true

    getPublicationById(id, token)
      .then((result) => {
        if (!active) return
        setPublication({ data: result.publication, token })
        setErrorStatus(null)
        setErrorMessage('')
      })
      .catch((error) => {
        if (!active) return
        setPublication(null)
        if (error instanceof ApiError) {
          setErrorStatus(error.status)
          setErrorMessage(error.message)
        } else {
          setErrorStatus(0)
          setErrorMessage('Não foi possível carregar os detalhes desta publicação.')
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [id, token])

  const copyCurrentUrl = async () => {
    const shareUrl = window.location.href
    try {
      await navigator.clipboard.writeText(shareUrl)
      return true
    } catch {
      return false
    }
  }

  const handleCopyLink = async () => {
    const copied = await copyCurrentUrl()
    setFeedback(
      copied
        ? !canShare
          ? 'Link copiado. Este registro permanece restrito ao proprietário autenticado.'
          : 'Link copiado para a área de transferência.'
        : 'Não foi possível copiar automaticamente. Copie o endereço pela barra do navegador.',
    )
  }

  const handleShare = async () => {
    if (!publication || !canShare) return
    const shareUrl = window.location.href
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Rede Busca — ${publication.personName}`,
          text: `Registro de desaparecimento em ${publication.city}, ${publication.state}.`,
          url: shareUrl,
        })
        setFeedback('Compartilhamento concluído.')
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    await handleCopyLink()
  }

  const backTarget =
    locationState?.from === 'mine' && user ? '/minhas-publicacoes' : '/dashboard'
  const backLabel =
    locationState?.from === 'mine'
      ? 'Voltar para minhas publicações'
      : 'Voltar para publicações'

  return (
    <div className="app-shell">
      <AppNavbar />

      <main className="app-main detail-main">
        <div className="detail-topbar">
          <button
            className="question-back"
            type="button"
            onClick={() => navigate(backTarget)}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            {backLabel}
          </button>
        </div>

        {loading ? (
          <div className="feed-state-box" role="status" aria-busy="true">
            <p>Carregando detalhes da publicação…</p>
          </div>
        ) : errorStatus === 401 ? (
          <section className="feed-state-box detail-restricted-box" aria-labelledby="restricted-heading">
            <LockKeyhole size={22} aria-hidden="true" />
            <div>
              <h1 id="restricted-heading">Acesso restrito ao proprietário</h1>
              <p>
                Esta publicação não está autorizada para visualização pública. Entre com a conta
                responsável pelo registro para verificar permissão de acesso.
              </p>
              <div className="feed-state-actions">
                <Link
                  className="question-continue"
                  to="/login"
                  state={{ from: location }}
                >
                  Entrar para verificar acesso
                </Link>
              </div>
            </div>
          </section>
        ) : errorStatus === 404 || errorStatus === 400 ? (
          <section className="feed-state-box" aria-labelledby="not-found-heading">
            <div>
              <h1 id="not-found-heading">Publicação não encontrada</h1>
              <p>
                O registro solicitado não foi localizado ou o identificador informado é inválido.
              </p>
              <div className="feed-state-actions">
                <Link className="question-continue" to={user ? '/dashboard' : '/login'}>
                  {user ? 'Voltar para publicações' : 'Ir para o login'}
                </Link>
              </div>
            </div>
          </section>
        ) : errorMessage || !publication ? (
          <section className="feed-state-box is-error" role="alert">
            <div>
              <h1>Não foi possível abrir esta publicação</h1>
              <p>{errorMessage || 'Ocorreu um erro inesperado ao consultar os dados.'}</p>
              <button className="question-back" type="button" onClick={() => void loadPublication()}>
                Tentar novamente
              </button>
            </div>
          </section>
        ) : (
          <article className="detail-article">
            {locationState?.created && (
              <div className="detail-success-banner" role="status">
                <div className="detail-success-copy">
                  <Check size={18} aria-hidden="true" />
                  <div>
                    <strong>Publicação registrada com sucesso</strong>
                    <p>
                      O registro foi salvo e já pode ser consultado em Minhas publicações.
                    </p>
                  </div>
                </div>
                <div className="detail-success-actions">
                  <Link className="question-back" to="/dashboard">
                    Ir para o início
                  </Link>
                  <Link className="question-continue" to="/minhas-publicacoes">
                    Minhas publicações
                  </Link>
                </div>
              </div>
            )}

            <header className="detail-hero">
              <PublicationPhoto
                photoUrl={publication.photoUrl}
                personName={publication.personName}
                variant="detail"
              />

              <div className="detail-hero-info">
                <div className="detail-badges-row">
                  <PublicationStatusBadge status={publication.status} />
                  {publication.visibility === 'OWNER_ONLY' && publication.moderation !== 'PUBLIC' ? (
                    <span className="pub-visibility-tag">
                      <LockKeyhole size={12} aria-hidden="true" />
                      Visível apenas para o proprietário
                    </span>
                  ) : (
                    <span className="pub-visibility-tag is-demo">
                      {publication.visibility === 'PUBLIC_DEMO' ? 'Registro demonstrativo fictício' : 'Divulgação aprovada'}
                    </span>
                  )}
                </div>

                <h1 className="detail-title">{publication.personName}</h1>
                <p className="detail-subtitle">
                  {publication.age} anos · {publication.city}, {publication.state}
                </p>

                {publication.isOwner && (
                  <PublicationStatusControl
                    key={publication.id}
                    publicationId={publication.id}
                    currentStatus={publication.status}
                    onUpdated={(status) => {
                      setPublication((current) => current?.data.id === publication.id && current.token === token
                        ? { ...current, data: { ...current.data, status } }
                        : current)
                    }}
                  />
                )}
                {publication.isOwner && token && (
                  <PublicationVisibilityControl key={`visibility-${publication.id}`} publication={publication} token={token} onUpdated={loadPublication} />
                )}
                <div className="detail-share-actions">
                  {canShare && (
                    <button
                      className="question-continue"
                      type="button"
                      onClick={() => void handleShare()}
                    >
                      <Share2 size={15} aria-hidden="true" />
                      Compartilhar
                    </button>
                  )}
                  <button
                    className="question-back"
                    type="button"
                    onClick={() => void handleCopyLink()}
                  >
                    <Copy size={15} aria-hidden="true" />
                    Copiar link
                  </button>
                </div>

                {feedback && (
                  <p className="detail-feedback" role="status">
                    {feedback}
                  </p>
                )}
              </div>
            </header>
            {(publication.photoUrls?.length ?? 0) > 1 && (
              <section className="pub-grid" aria-label="Fotografias adicionais">
                {publication.photoUrls?.slice(1).map((path) => (
                  <PublicationPhoto key={path} photoUrl={path} personName={publication.personName} />
                ))}
              </section>
            )}


            {publication.visibility !== 'PUBLIC_APPROVED' && (
              <section className="detail-section" aria-labelledby="physical-characteristics-heading">
                <div className="detail-section-header">
                  <p className="question-step-kicker">Descrição autorizada</p>
                  <h2 id="physical-characteristics-heading">Características físicas</h2>
                </div>

                <dl className="detail-facts-grid">
                  <div className="detail-fact">
                    <dt>Altura aproximada</dt>
                    <dd>{publication.height ?? 'Não informada'}</dd>
                  </div>
                  <div className="detail-fact">
                    <dt>Vestimenta no último contato</dt>
                    <dd>{publication.clothing ?? 'Não informada'}</dd>
                  </div>
                  <div className="detail-fact detail-fact-wide">
                    <dt>Características físicas</dt>
                    <dd>{publication.physicalCharacteristics ?? 'Não informadas'}</dd>
                  </div>
                  <div className="detail-fact detail-fact-wide">
                    <dt>Sinais particulares</dt>
                    <dd>{publication.distinguishingMarks ?? 'Não informados'}</dd>
                  </div>
                </dl>
              </section>
            )}

            <PublicationLocationOverview publication={publication} />

            {publication.visibility !== 'PUBLIC_APPROVED' && (
              <section className="detail-section" aria-labelledby="circumstances-heading">
                <div className="detail-section-header">
                  <p className="question-step-kicker">Contexto público autorizado</p>
                  <h2 id="circumstances-heading">Circunstâncias do desaparecimento</h2>
                </div>
                <p className="detail-circumstances-text">
                  {publication.circumstances ?? 'Nenhuma circunstância adicional foi informada.'}
                </p>
              </section>
            )}

            <aside className="detail-authority-notice" aria-labelledby="authority-guidance-heading">
              <div className="detail-authority-icon" aria-hidden="true">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h2 id="authority-guidance-heading">Procure as autoridades competentes</h2>
                <p>
                  Caso tenha qualquer informação relevante sobre este caso, comunique
                  imediatamente às autoridades policiais competentes. Não é necessário aguardar
                  24 horas para registrar ou atualizar uma ocorrência.
                </p>
                <p className="detail-authority-channels">
                  <PhoneCall size={14} aria-hidden="true" />
                  <span>
                    Emergência Policial: <strong>190</strong> · Disque Direitos Humanos:{' '}
                    <strong>100</strong> · Delegacia de Polícia Civil mais próxima
                  </span>
                </p>
              </div>
            </aside>
          </article>
        )}
      </main>

      <AppFooter />
    </div>
  )
}

export default PublicationDetailPage

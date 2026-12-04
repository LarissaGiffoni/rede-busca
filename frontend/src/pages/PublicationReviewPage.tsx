import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppNavbar from '../components/layout/AppNavbar'
import AppFooter from '../components/layout/AppFooter'
import PublicationPhoto from '../components/publications/PublicationPhoto'
import { useAuth } from '../contexts/AuthContext'
import { ApiError } from '../services/api'
import { decidePublicationReview, listPublicationReviews } from '../services/publications.service'
import type { PublicPublication } from '../types/publication'

export default function PublicationReviewPage() {
  const { token, signOut } = useAuth()
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [records, setRecords] = useState<PublicPublication[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [verified, setVerified] = useState<Record<string, boolean>>({})
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    listPublicationReviews(page, token, controller.signal)
      .then(({ publications, pagination }) => {
        if (controller.signal.aborted) return
        setRecords(publications)
        setHasMore(pagination.hasMore)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) {
          signOut()
          return
        }
        setError(error instanceof ApiError && error.status === 404
          ? 'Sua conta não tem acesso às solicitações de divulgação.'
          : 'Não foi possível carregar as solicitações. Tente novamente.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [token, page, revision, signOut])

  async function decide(record: PublicPublication, decision: 'approve' | 'reject') {
    if (!token || !record.reviewRequestId || busy || (decision === 'approve' && !verified[record.reviewRequestId])) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await decidePublicationReview(record.id, record.reviewRequestId, decision, token)
      setNotice('Decisão registrada.')
      setLoading(true)
      setPage(1)
      setRevision(value => value + 1)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        signOut()
        return
      }
      setError(error instanceof ApiError ? error.message : 'Não foi possível registrar a decisão.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app-shell">
      <AppNavbar />
      <main className="app-main detail-main" aria-busy={loading || busy}>
        <Link className="question-back" to="/minhas-publicacoes">Voltar para Minhas publicações</Link>
        <h1 className="detail-title">Solicitações de divulgação</h1>
        <p>Confira a autorização e revise os campos e todas as fotos abaixo antes de aprovar. Se houver dados sensíveis ou autorização insuficiente, recuse a solicitação.</p>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {loading ? <p role="status">Carregando solicitações…</p> : (
          <>
            {!error && records.length === 0 && <p>Nenhuma solicitação nesta página.</p>}
            {!error && records.map(record => (
              <article className="detail-section" key={record.id}>
                <h2>{record.personName}</h2>
                <p>{record.age} anos · {record.city}, {record.state} · Último contato em {record.lastContactDate.split('-').reverse().join('/')}</p>
                <div className="pub-grid">
                  {record.photoUrls?.map(path => <PublicationPhoto key={path} photoUrl={path} personName={record.personName} />)}
                </div>
                {!record.photoUrls?.length && <p>Divulgação sem fotografias.</p>}
                <label className="question-check-line">
                  <input type="checkbox"
                    checked={Boolean(record.reviewRequestId && verified[record.reviewRequestId])}
                    onChange={event => {
                      if (!record.reviewRequestId) return
                      const requestId = record.reviewRequestId
                      const checked = event.target.checked
                      setVerified(current => ({ ...current, [requestId]: checked }))
                    }} />
                  <span>Conferi a autorização e todo o conteúdo que ficará público.</span>
                </label>
                <div className="detail-share-actions">
                  <button className="question-continue" type="button"
                    disabled={busy || !record.reviewRequestId || !verified[record.reviewRequestId]} onClick={() => void decide(record, 'approve')}>
                    Aprovar divulgação
                  </button>
                  <button className="question-back" type="button" disabled={busy} onClick={() => void decide(record, 'reject')}>
                    Recusar solicitação
                  </button>
                </div>
              </article>
            ))}
            {(page > 1 || hasMore) && <div className="detail-share-actions">
              <button type="button" className="question-back" disabled={page === 1 || busy} onClick={() => { setLoading(true); setPage(page - 1) }}>Página anterior</button>
              <button type="button" className="question-back" disabled={!hasMore || busy} onClick={() => { setLoading(true); setPage(page + 1) }}>Próxima página</button>
            </div>}
            {error && <button className="question-back" type="button" onClick={() => { setError(''); setLoading(true); setRevision(value => value + 1) }}>Atualizar solicitações</button>}
          </>
        )}
      </main>
      <AppFooter />
    </div>
  )
}

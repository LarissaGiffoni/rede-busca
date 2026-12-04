import type { ReactNode } from 'react'

type Props = {
  title: string
  error?: boolean
  children?: ReactNode
}

export default function ApplicationStatus({ title, error, children }: Props) {
  return (
    <main className="app-main detail-main" aria-labelledby="application-status">
      <h1 className="detail-title" id="application-status" role={error ? 'alert' : 'status'}>
        {title}
      </h1>
      {children && <div className="detail-share-actions">{children}</div>}
    </main>
  )
}

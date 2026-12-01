import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CalendarDays,
  CheckCircle2,
  HeartPulse,
  HelpingHand,
  Loader2,
  MapPin,
  MessageCircle,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react'
import {
  createServiceRequest,
  deleteMyCommunityServiceRequest,
  listCommunityActivities,
  listMyServiceRequests,
} from '../features/citizen/communityService'

const CATEGORIES = [
  { value: 'pemeriksaan', label: 'Pemeriksaan Kesehatan', desc: 'Ajukan pemeriksaan atau konsultasi kesehatan.', icon: HeartPulse },
  { value: 'informasi', label: 'Informasi Kegiatan', desc: 'Tanyakan jadwal kegiatan kesehatan desa.', icon: CalendarDays },
  { value: 'bantuan_akses', label: 'Bantuan Akses Layanan', desc: 'Laporkan kendala menggunakan layanan website.', icon: HelpingHand },
  { value: 'lainnya', label: 'Lainnya', desc: 'Sampaikan kebutuhan lain di luar kategori di atas.', icon: MessageCircle },
]

const STATUS_LABELS = {
  submitted: 'Dikirim',
  under_review: 'Diproses',
  accepted: 'Diterima',
  in_progress: 'Diproses',
  completed: 'Selesai',
  rejected: 'Ditolak',
}

const DELETE_STATUS = 'completed'
const EMPTY_RESULT = { status: 'idle', title: '', desc: '' }

function useLockedBody(active) {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined

    const body = document.body
    const scrollY = window.scrollY
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    const original = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      paddingRight: body.style.paddingRight,
    }

    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    body.style.overflow = 'hidden'
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`

    return () => {
      body.style.position = original.position
      body.style.top = original.top
      body.style.left = original.left
      body.style.right = original.right
      body.style.width = original.width
      body.style.overflow = original.overflow
      body.style.paddingRight = original.paddingRight
      window.scrollTo(0, scrollY)
    }
  }, [active])
}

function RequestOverlay({ submitting, result, loadingText, onClose, onRetry }) {
  const panelRef = useRef(null)
  const primaryRef = useRef(null)
  const isOpen = submitting || result.status !== 'idle'

  useEffect(() => {
    if (!isOpen) return undefined
    primaryRef.current?.focus()
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) {
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const focusables = panelRef.current?.querySelectorAll('button:not([disabled])')
      if (!focusables || focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, submitting, onClose])

  if (!isOpen) return null

  return createPortal(
    <div className="cc-loading-backdrop" role="dialog" aria-modal="true" aria-label="Status pengiriman permintaan" aria-busy={submitting}>
      {submitting ? (
        <div className="cc-loading-modal" ref={panelRef}>
          <span className="cc-loading-spinner-wrap">
            <span className="cc-loading-ring" />
          </span>
          <h2 className="cc-loading-title">{loadingText}</h2>
          <p className="cc-loading-desc">Mohon tunggu, permintaan Anda sedang diproses.</p>
        </div>
      ) : result.status === 'success' ? (
        <div className="cc-result-modal" ref={panelRef}>
          <div className="cc-result-icon-wrap">
            <div className="cc-result-base"><CheckCircle2 size={30} strokeWidth={1.9} /></div>
          </div>
          <span className="cc-status-pill cc-status-pill.accepted">Permintaan Berhasil Dikirim!</span>
          <h2 className="cc-result-title">{result.title}</h2>
          <p className="cc-result-desc">{result.desc}</p>
          <div className="cc-result-actions">
            <button type="button" className="btn btn-primary" ref={primaryRef} onClick={onClose}>Mengerti</button>
          </div>
        </div>
      ) : (
        <div className="cc-result-modal" ref={panelRef} role="alert">
          <div className="cc-result-icon-wrap">
            <div className="cc-result-base cc-result-base-error"><XCircle size={30} strokeWidth={1.9} /></div>
          </div>
          <span className="cc-status-pill cc-status-pill.error">Permintaan Gagal Dikirim</span>
          <h2 className="cc-result-title">{result.title}</h2>
          <p className="cc-result-desc">{result.desc || 'Mohon coba lagi nanti.'}</p>
          <div className="cc-result-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Tutup</button>
            <button type="button" className="btn btn-primary" ref={primaryRef} onClick={onRetry}>Coba Lagi</button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}

export function CommunityServicesPage() {
  const [activities, setActivities] = useState([])
  const [requests, setRequests] = useState([])
  const [values, setValues] = useState({ title: '', category: 'pemeriksaan', description: '' })
  const [submitting, setSubmitting] = useState(false)
  const [loadingText, setLoadingText] = useState('Mengirim Permintaan...')
  const [result, setResult] = useState(EMPTY_RESULT)
  const [error, setError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [deleteLoadingId, setDeleteLoadingId] = useState(null)
  const [deleteErrorId, setDeleteErrorId] = useState(null)

  useLockedBody(submitting || result.status !== 'idle')

  const load = async () => {
    try {
      const [nextActivities, nextRequests] = await Promise.all([listCommunityActivities(), listMyServiceRequests()])
      setActivities(nextActivities)
      setRequests(nextRequests)
    } catch (err) {
      setError(err?.message || 'Layanan belum dapat dimuat.')
    }
  }

  useEffect(() => { void load() }, [])

  const validateForm = () => {
    const title = values.title.trim()
    const description = values.description.trim()
    if (!title) return { ok: false, desc: 'Isi judul permintaan Anda.' }
    if (title.length < 3 || title.length > 160) return { ok: false, desc: 'Judul minimal 3 dan maksimal 160 karakter.' }
    if (!values.category || !CATEGORIES.some((c) => c.value === values.category)) return { ok: false, desc: 'Silakan pilih salah satu kategori permintaan.' }
    if (!description) return { ok: false, desc: 'Isi keterangan permintaan Anda.' }
    if (description.length < 10 || description.length > 2000) return { ok: false, desc: 'Keterangan minimal 10 dan maksimal 2000 karakter.' }
    return { ok: true }
  }

  const performSubmit = async () => {
    if (submitting) return
    const check = validateForm()
    if (!check.ok) {
      setError(check.desc)
      setResult(EMPTY_RESULT)
      return
    }

    setError('')
    setResult(EMPTY_RESULT)
    setSubmitting(true)
    setLoadingText('Mengirim Permintaan...')
    try {
      await createServiceRequest({
        title: values.title.trim(),
        category: values.category,
        description: values.description.trim(),
      })
      setValues({ title: '', category: 'pemeriksaan', description: '' })
      setResult({
        status: 'success',
        title: 'Permintaan Berhasil Dikirim!',
        desc: 'Terima kasih, permintaan Anda telah diterima oleh petugas. Silakan pantau status permintaan Anda di halaman ini.',
      })
    } catch (err) {
      const message = err?.message || 'Mohon coba lagi nanti.'
      setError(message)
      setResult({ status: 'error', title: 'Permintaan Gagal Dikirim', desc: message })
    } finally {
      setSubmitting(false)
    }
  }

  const submit = (event) => {
    event.preventDefault()
    void performSubmit()
  }

  const closeOverlay = () => {
    const wasSuccess = result.status === 'success'
    setResult(EMPTY_RESULT)
    if (wasSuccess) void load()
  }

  const retrySubmit = () => {
    setResult(EMPTY_RESULT)
    void performSubmit()
  }

  const confirmDelete = async (requestId) => {
    if (deleteLoadingId) return
    setDeleteLoadingId(requestId)
    setDeleteErrorId(null)
    setError('')
    try {
      await deleteMyCommunityServiceRequest(requestId)
      setConfirmDeleteId(null)
      await load()
    } catch (err) {
      setDeleteErrorId(requestId)
      setError(err?.message || 'Gagal menghapus permintaan.')
    } finally {
      setDeleteLoadingId(null)
    }
  }

  return (
    <div className="dashboard-page">
      <div className="container service-page">
        <header className="service-head">
          <p className="eyebrow">Layanan warga</p>
          <h1 className="display">Kegiatan dan bantuan layanan</h1>
          <p>Lihat kegiatan kesehatan desa atau kirim kebutuhan layanan kepada petugas.</p>
        </header>

        {error && (
          <div className="cc-status-pill cc-status-pill.error cc-page-error" style={{ display: 'flex' }} role="alert" aria-live="assertive">
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--cc-danger)' }} />
            {error}
          </div>
        )}

        <section>
          <h2>Kegiatan kesehatan mendatang</h2>
          {activities.length === 0 ? (
            <div className="cc-empty-state">
              <div className="cc-empty-icon">
                <CalendarDays size={26} strokeWidth={1.8} />
              </div>
              <strong>Belum ada kegiatan dipublikasikan.</strong>
              <span>Informasi kegiatan baru akan muncul di halaman ini.</span>
            </div>
          ) : (
            <div className="service-list">
              {activities.map((activity) => (
                <article className="service-card cc-request-card" key={activity.activity_id}>
                  <div>
                    <h3>{activity.title}</h3>
                    <p>{activity.description}</p>
                    <dl>
                      <div><dt><CalendarDays size={16} /> Waktu</dt><dd>{new Date(activity.starts_at).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' })}</dd></div>
                      <div><dt><MapPin size={16} /> Lokasi</dt><dd>{activity.location}</dd></div>
                    </dl>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="my-registration">
          <h2>Kirim permintaan layanan</h2>
          <form className="service-form staff-panel cc-request-form" onSubmit={submit} aria-label="Formulir permintaan layanan">
            <label className="service-form-label">Judul Permintaan
              <input required minLength="3" maxLength="160" value={values.title} disabled={submitting} onChange={(e) => setValues((v) => ({ ...v, title: e.target.value }))} placeholder="Contoh: Tanya jadwal pemeriksaan" />
            </label>

            <div className="service-form-label">
              <span id="cc-category-label">Kategori Permintaan</span>
              <div className="cc-category-grid" role="radiogroup" aria-labelledby="cc-category-label">
                {CATEGORIES.map((c) => {
                  const active = values.category === c.value
                  const Icon = c.icon
                  return (
                    <button
                      type="button"
                      key={c.value}
                      role="radio"
                      aria-checked={active}
                      className={`cc-category-card${active ? ' active' : ''}`}
                      disabled={submitting}
                      onClick={() => setValues((v) => ({ ...v, category: c.value }))}
                    >
                      <span className="cc-category-icon" aria-hidden="true"><Icon size={17} strokeWidth={1.8} /></span>
                      <span className="cc-category-card-body">
                        <span className="cc-category-card-label">{c.label}</span>
                        <span className="cc-category-card-desc">{c.desc}</span>
                      </span>
                      <span className="cc-category-check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg></span>
                    </button>
                  )
                })}
              </div>
            </div>

            <label className="service-form-label service-form-wide">Keterangan
              <textarea required minLength="10" maxLength="2000" value={values.description} disabled={submitting} onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))} placeholder="Jelaskan kebutuhan Anda tanpa menulis data medis sensitif." />
            </label>

            <button className="btn btn-primary cc-submit-btn" type="submit" disabled={submitting}>
              {submitting ? <Loader2 size={16} className="spin" /> : <Send size={16} strokeWidth={1.8} />}
              {submitting ? 'Mengirim Permintaan...' : 'Kirim Permintaan'}
            </button>
          </form>
        </section>

        <section className="my-registration">
          <h2>Status permintaan saya</h2>
          {requests.length === 0 ? (
            <div className="cc-empty-state">
              <div className="cc-empty-icon">
                <Send size={24} strokeWidth={1.5} />
              </div>
              <strong>Belum Ada Permintaan</strong>
              <span>Permintaan layanan yang Anda kirim akan muncul di sini.</span>
            </div>
          ) : (
            <div className="service-list">
              {requests.map((request) => {
                const statusLabel = STATUS_LABELS[request.status] || request.status
                const canDelete = request.status === DELETE_STATUS
                const cat = CATEGORIES.find((c) => c.value === request.category)
                const isConfirming = confirmDeleteId === request.request_id
                const isDeleting = deleteLoadingId === request.request_id
                const StatusIcon = request.status === 'completed' ? CheckCircle2 : request.status === 'rejected' ? XCircle : null
                return (
                  <article className={`service-card cc-request-card${isConfirming ? ' is-confirming' : ''}`} key={request.request_id}>
                    <div>
                      <h3>{request.title}</h3>
                      <div className="cc-request-sub">
                        <span>{cat ? cat.label : request.category}</span>
                        <span>{new Date(request.created_at).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' })}</span>
                      </div>
                      <p>{request.description}</p>
                      {request.response_note && <p style={{ color: 'var(--muted)' }}>Catatan petugas: {request.response_note}</p>}
                      <span className={`cc-status-pill ${request.status}`}>
                        {StatusIcon ? <StatusIcon size={13} strokeWidth={2.2} /> : null}
                        {statusLabel}
                      </span>

                      {canDelete && (
                        <div className="cc-delete-inline" role="group" aria-label={`Hapus permintaan ${request.title}`}>
                          {isConfirming ? (
                            <div className="cc-delete-confirm">
                              <div className="cc-delete-confirm-text">
                                <strong>Yakin ingin menghapus permintaan ini?</strong>
                                <small>Data permintaan yang dihapus tidak dapat dikembalikan.</small>
                                {deleteErrorId === request.request_id && (
                                  <span className="cc-delete-error" role="alert">{error}</span>
                                )}
                              </div>
                              <div className="cc-delete-confirm-actions">
                                <button type="button" className="btn btn-ghost" disabled={isDeleting} onClick={() => { setConfirmDeleteId(null); setDeleteErrorId(null) }}>Batal</button>
                                <button type="button" className="btn btn-danger" disabled={isDeleting} onClick={() => void confirmDelete(request.request_id)}>
                                  {isDeleting ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
                                  {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button type="button" className="btn btn-ghost cc-delete-trigger" onClick={() => { setConfirmDeleteId(request.request_id); setDeleteErrorId(null) }}>
                              <Trash2 size={14} /> Hapus
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </div>

      <RequestOverlay
        submitting={submitting}
        result={result}
        loadingText={loadingText}
        onClose={closeOverlay}
        onRetry={retrySubmit}
      />
    </div>
  )
}

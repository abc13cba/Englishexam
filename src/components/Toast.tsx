import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'

export type ToastKind = 'info' | 'success' | 'warn' | 'error'

export interface ToastItem {
  id: string
  kind: ToastKind
  message: string
}

export interface ToastContainerProps {
  toasts: ToastItem[]
  onDismiss: (id: string) => void
}

const KIND_CLASS: Record<ToastKind, string> = {
  info: 'info',
  success: 'ok',
  warn: 'warn',
  error: 'err',
}

function ToastIcon({ kind }: { kind: ToastKind }) {
  if (kind === 'success') return <CheckCircle2 size={16} strokeWidth={1.8} className="toast-icon" aria-hidden="true" />
  if (kind === 'warn') return <AlertTriangle size={16} strokeWidth={1.8} className="toast-icon" aria-hidden="true" />
  if (kind === 'error') return <AlertCircle size={16} strokeWidth={1.8} className="toast-icon" aria-hidden="true" />
  return <Info size={16} strokeWidth={1.8} className="toast-icon" aria-hidden="true" />
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div className="toast-wrap" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          className={`toast ${KIND_CLASS[toast.kind]}`}
        >
          <ToastIcon kind={toast.kind} />
          <span className="toast-msg">{toast.message}</span>
          <button
            type="button"
            className="toast-close"
            aria-label="알림 닫기"
            onClick={() => onDismiss(toast.id)}
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  )
}

export default ToastContainer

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

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null

  return (
    <div className="toast-wrap" role="status" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${KIND_CLASS[toast.kind]}`}>
          <span className="toast-msg">{toast.message}</span>
          <button
            type="button"
            className="toast-close"
            aria-label="알림 닫기"
            onClick={() => onDismiss(toast.id)}
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  )
}

export default ToastContainer

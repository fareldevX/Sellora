import { useEffect, useState } from 'react'
import { subscribeToast } from '../lib/toast.js'

const STYLE = {
  success: 'bg-emerald-600',
  error: 'bg-rose-600',
  info: 'bg-slate-900',
}

function Toaster() {
  const [items, setItems] = useState([])

  useEffect(() => {
    const unsubscribe = subscribeToast((item) => {
      setItems((current) => [...current, item])
      setTimeout(() => setItems((current) => current.filter((x) => x.id !== item.id)), 3500)
    })
    return unsubscribe
  }, [])

  if (items.length === 0) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4">
      {items.map((item) => (
        <p
          key={item.id}
          role="status"
          className={`pointer-events-auto w-full max-w-sm rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-lg ${STYLE[item.type] ?? STYLE.info}`}
        >
          {item.message}
        </p>
      ))}
    </div>
  )
}

export default Toaster

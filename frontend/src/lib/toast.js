// Toast global sederhana: satu bus event, satu komponen <Toaster/> di root app.
const listeners = new Set()

export function toast(message, type = 'info') {
  listeners.forEach((fn) => fn({ id: `${Date.now()}-${Math.random()}`, message, type }))
}

export function subscribeToast(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

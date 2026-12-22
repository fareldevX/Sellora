import { useState } from 'react'

function App() {
  const [count, setCount] = useState(0)

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-violet-600">
        Sellora Frontend
      </p>
      <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-6xl">
        Tailwind CSS siap digunakan
      </h1>
      <p className="max-w-xl text-lg text-slate-600">
        Konfigurasi Tailwind CSS v4 telah terpasang melalui plugin Vite.
      </p>
      <button
        type="button"
        className="rounded-lg bg-violet-600 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-violet-700 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2"
        onClick={() => setCount((value) => value + 1)}
      >
        Test interaksi: {count}
      </button>
    </main>
  )
}

export default App

import { usePath } from './router.js'
import PublicHome from './public/PublicHome.jsx'
import PublicExplore from './public/PublicExplore.jsx'
import PublicBusiness from './public/PublicBusiness.jsx'
import Dashboard from './dashboard/Dashboard.jsx'
import Admin from './admin/Admin.jsx'

function App() {
  const path = usePath()

  if (path.startsWith('/dashboard')) return <Dashboard path={path} />
  if (path === '/admin' || path.startsWith('/admin/')) return <Admin path={path} />
  if (path === '/umkm' || path === '/explore') return <PublicExplore />
  if (path.startsWith('/umkm/')) {
    return <PublicBusiness slug={decodeURIComponent(path.slice('/umkm/'.length))} />
  }
  if (path.startsWith('/toko/')) {
    return <PublicBusiness slug={decodeURIComponent(path.slice('/toko/'.length))} />
  }
  return <PublicHome />
}

export default App

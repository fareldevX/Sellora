import { usePath } from './router.js'
import PublicHome from './public/PublicHome.jsx'
import PublicBusiness from './public/PublicBusiness.jsx'
import Dashboard from './dashboard/Dashboard.jsx'

function App() {
  const path = usePath()

  if (path.startsWith('/dashboard')) return <Dashboard path={path} />
  if (path.startsWith('/toko/')) {
    return <PublicBusiness slug={decodeURIComponent(path.slice('/toko/'.length))} />
  }
  return <PublicHome />
}

export default App

import { useSyncExternalStore } from 'react'
import { OrdersPage } from './pages/orders-page'
import { PurchasePage } from './pages/purchase-page'
import { SalesPage } from './pages/sales-page'
import { SellPage } from './pages/sell-page'
import { SitesPage } from './pages/sites-page'
import { SkusPage } from './pages/skus-page'
import { UnitsPage } from './pages/units-page'

const NAV = [
  ['units', '個体'],
  ['skus', '品目'],
  ['orders', '取引'],
  ['sales', '売却益'],
  ['sites', 'サイト'],
] as const

const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l)
  return () => window.removeEventListener('hashchange', l)
}
const toId = (value: string | undefined) => (value && /^\d+$/.test(value) ? Number(value) : null)

const Page = ({ name, arg }: { name: string; arg: string | undefined }) => {
  switch (name) {
    case 'skus':
      return <SkusPage openId={arg === 'new' ? 'new' : toId(arg)} />
    case 'orders':
      return <OrdersPage openId={toId(arg)} />
    case 'sales':
      return <SalesPage />
    case 'sites':
      return <SitesPage openId={toId(arg)} />
    case 'purchase':
      return <PurchasePage />
    case 'sell':
      return <SellPage key={arg} ids={(arg ?? '').split(',').flatMap((id) => toId(id) ?? [])} />
    default:
      return <UnitsPage openId={toId(arg)} />
  }
}

export const App = () => {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  const [, name = '', arg] = hash.split('/')
  const current = NAV.some(([key]) => key === name) || name === 'purchase' || name === 'sell' ? name : 'units'
  return (
    <>
      <header>
        <h1>ヲタグッズ管理システム</h1>
        <nav>
          {NAV.map(([key, label]) => (
            <a key={key} href={`#/${key}`} aria-current={current === key ? 'page' : undefined}>
              {label}
            </a>
          ))}
        </nav>
      </header>
      <main>
        <Page name={current} arg={arg} />
      </main>
    </>
  )
}

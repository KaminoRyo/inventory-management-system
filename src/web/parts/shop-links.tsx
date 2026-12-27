import type { Sku } from '../../server/domains/sku/logic'
import { shopSearches } from '../lib/shops'

/** 各サイトの検索結果を開くリンク。システムからサイトへは読みに行かない */
export const ShopLinks = ({ sku }: { sku: Sku }) => (
  <>
    <h3>ほかのサイトで探す</h3>
    <p className="muted">
      {sku.jan === null ? 'JANが空なので、名前で探します' : 'JANで探します。オークションとフリマは名前で探します'}
    </p>
    <p className="shops">
      {shopSearches(sku).map((s) => (
        <a key={s.name} href={s.url} target="_blank" rel="noreferrer">
          {s.name}
        </a>
      ))}
    </p>
  </>
)

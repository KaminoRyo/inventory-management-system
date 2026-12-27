import type { Sku } from '../../server/domains/sku/logic'
import { searchKey } from './format'

type Input = { id: number | null; name: string; maker: string; jan: string }
export type SimilarSku = { sku: Sku; reason: 'jan' | 'makerAndName' | 'name' }

const RANK = { jan: 0, makerAndName: 1, name: 2 }
const janKey = (value: string) => value.normalize('NFKC').replace(/[^\d]/g, '')

/**
 * 入力中の品目と同じかもしれない品目を、確かな順に返す。
 * 両方にJANがあって違うなら別の品目（設計 4.4節）なので、名前が同じでも出さない
 */
export const findSimilarSkus = (skus: Sku[], input: Input): SimilarSku[] => {
  const [name, maker, jan] = [searchKey(input.name), searchKey(input.maker), janKey(input.jan)]
  return skus
    .flatMap((sku): SimilarSku[] => {
      if (sku.id === input.id) return []
      if (jan !== '' && sku.jan !== null) return sku.jan === jan ? [{ sku, reason: 'jan' }] : []
      if (name === '' || searchKey(sku.name) !== name) return []
      return [{ sku, reason: maker !== '' && searchKey(sku.maker ?? '') === maker ? 'makerAndName' : 'name' }]
    })
    .sort((a, b) => RANK[a.reason] - RANK[b.reason])
    .slice(0, 5)
}

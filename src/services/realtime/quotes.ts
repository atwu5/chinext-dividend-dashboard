import { INDEX_KEYS, INDEX_META } from '../../../shared/indices'

/** 单个指数的盘中快照（腾讯 qt.gtimg.cn） */
export interface IndexQuote {
  /** 实时价格 */
  price: number
  /** 昨日收盘价（涨跌幅基准） */
  prevClose: number
  /** 行情日期 YYYY-MM-DD */
  date: string
  /** 行情时间 HH:mm */
  time: string
}

/** 两个指数的实时快照与实时比值估算 */
export interface RealtimeQuotes {
  /** 本次拉取时间（页面本地毫秒时间戳） */
  fetchedAt: number
  chinext: IndexQuote
  dividend: IndexQuote
  /** 实时比值估算 = 创业板指实时价 ÷ 中证红利实时价 */
  ratio: number
}

function parseQuote(raw: string): IndexQuote | null {
  const m = raw.match(/="([^"]*)"/)
  if (!m) return null
  const parts = m[1].split('~')
  const price = Number(parts[3])
  const prevClose = Number(parts[4])
  if (!Number.isFinite(price) || price <= 0) return null
  if (!Number.isFinite(prevClose) || prevClose <= 0) return null
  // 字段 30：行情时间 yyyymmddhhmmss（收盘后为最后成交时刻，非交易时段为最近快照时间）
  const t = parts[30] ?? ''
  if (!/^\d{14}$/.test(t)) return null
  return {
    price,
    prevClose,
    date: `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`,
    time: `${t.slice(8, 10)}:${t.slice(10, 12)}`,
  }
}

/**
 * 拉取盘中实时快照（公开接口、无需密钥，浏览器可直接访问；失败时调用方保留旧值）。
 * 返回为 GBK 编码文本，其中文名称会乱码，但本函数只读数字字段，不受影响。
 */
export async function fetchRealtimeQuotes(): Promise<RealtimeQuotes> {
  const symbols = INDEX_KEYS.map((k) => INDEX_META[k].tencentSymbol)
  const res = await fetch(`https://qt.gtimg.cn/q=${symbols.join(',')}?t=${Date.now()}`, {
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`实时行情 HTTP ${res.status}`)
  const text = await res.text()
  const byCode = new Map<string, IndexQuote>()
  for (const line of text.split(';')) {
    const m = line.match(/v_(?:sz|sh)(\d{6})/)
    if (!m) continue
    const quote = parseQuote(line)
    if (quote) byCode.set(m[1], quote)
  }
  const chinext = byCode.get(INDEX_META.chinext.code)
  const dividend = byCode.get(INDEX_META.dividend.code)
  if (!chinext || !dividend) throw new Error('实时行情返回缺少标的字段')
  return { fetchedAt: Date.now(), chinext, dividend, ratio: chinext.price / dividend.price }
}

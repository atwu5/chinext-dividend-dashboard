import { useEffect, useState } from 'react'
import { fetchRealtimeQuotes, type RealtimeQuotes } from '../services/realtime/quotes'

/** 交易时段轮询间隔 */
const TRADING_INTERVAL_MS = 30_000
/** 非交易时段降频轮询间隔 */
const IDLE_INTERVAL_MS = 10 * 60_000

/** 北京时间是否处于 09:15–15:10（覆盖集合竞价到收盘快照收尾） */
function inTradingWindow(now = new Date()): boolean {
  const hm = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now)
  const [h, m] = hm.split(':').map(Number)
  const mins = h * 60 + m
  return mins >= 9 * 60 + 15 && mins <= 15 * 60 + 10
}

/**
 * 盘中实时行情轮询：
 * - 首次进入立即拉取，之后交易时段每 30 秒、非交易时段每 10 分钟
 * - 拉取失败保留上一次成功数据，下轮自动重试，不影响页面其余功能
 */
export function useRealtimeQuotes(): RealtimeQuotes | null {
  const [quotes, setQuotes] = useState<RealtimeQuotes | null>(null)

  useEffect(() => {
    let alive = true
    let timer: number | null = null
    const tick = async (): Promise<void> => {
      try {
        const fresh = await fetchRealtimeQuotes()
        if (alive) setQuotes(fresh)
      } catch {
        // 保留旧值
      } finally {
        if (alive) {
          timer = window.setTimeout(tick, inTradingWindow() ? TRADING_INTERVAL_MS : IDLE_INTERVAL_MS)
        }
      }
    }
    void tick()
    return () => {
      alive = false
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [])

  return quotes
}

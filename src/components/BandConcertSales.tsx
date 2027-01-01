import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Check, ReceiptText, RotateCcw, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

interface BandConcertSalesProps {
  currentUserId: string
  onGoToFinances?: () => void
}

type MerchCategory = 'tshirt' | 'tank' | 'cd' | 'pin' | 'pick' | 'keychain' | 'other'

interface MerchItemRow {
  id: string
  title: string
  category: MerchCategory
  variant: string | null
  stock_qty: number
  min_stock: number
  price_eur: number | string
}

interface EventOption {
  id: string
  title: string
  event_date: string
  location: string | null
}

interface FinanceTxRow {
  id: string
  type: 'income' | 'expense' | string
  amount: number | string
}

interface ConcertSaleRow {
  id: string
  event_title?: string | null
  total_amount?: number | string | null
  total_pieces?: number | null
  note?: string | null
  created_at?: string | null
}

interface LastReceipt {
  time: string
  summary: string
  total: number
  paid: number
  change: number
}

const CATEGORY_META: Array<{ id: MerchCategory; label: string; emoji: string }> = [
  { id: 'tshirt', label: 'Tričká', emoji: '👕' },
  { id: 'tank', label: 'Tielka', emoji: '🎽' },
  { id: 'cd', label: 'CD', emoji: '💿' },
  { id: 'pin', label: 'Odznaky', emoji: '🔴' },
  { id: 'pick', label: 'Brnkátka', emoji: '🎸' },
  { id: 'keychain', label: 'Kľúčenky', emoji: '🔑' },
  { id: 'other', label: 'Iné', emoji: '📦' },
]

const QUICK_BILLS = [10, 20, 50, 100]

function toNum(v: unknown): number {
  const n = Number(String(v ?? 0).replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

function formatEur(value: number): string {
  return value.toLocaleString('sk-SK', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

const CARD_STYLE: CSSProperties = {
  backgroundColor: 'rgba(18, 18, 24, 0.94)',
  border: '1px solid rgba(255, 255, 255, 0.14)',
  borderRadius: '16px',
  padding: '14px',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
}

const INPUT_STYLE: CSSProperties = {
  width: '100%',
  backgroundColor: 'rgba(0, 0, 0, 0.48)',
  border: '1px solid rgba(255, 255, 255, 0.16)',
  borderRadius: '12px',
  color: '#FFFFFF',
  padding: '10px 12px',
  fontSize: '14px',
  boxSizing: 'border-box',
}

export function BandConcertSales({ currentUserId, onGoToFinances }: BandConcertSalesProps) {
  const [items, setItems] = useState<MerchItemRow[]>([])
  const [events, setEvents] = useState<EventOption[]>([])
  const [transactions, setTransactions] = useState<FinanceTxRow[]>([])
  const [salesHistory, setSalesHistory] = useState<ConcertSaleRow[]>([])

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const [activeCategory, setActiveCategory] = useState<MerchCategory>('tshirt')
  const [cart, setCart] = useState<Record<string, number>>({})
  const [selectedEventId, setSelectedEventId] = useState<string>('')
  const [customEventTitle, setCustomEventTitle] = useState<string>('')
  const [paidInput, setPaidInput] = useState<string>('')
  const [lastReceipt, setLastReceipt] = useState<LastReceipt | null>(null)

  const [summaryOpen, setSummaryOpen] = useState(false)
  const [closingNote, setClosingNote] = useState('')

  const showToast = (msg: string) => {
    setToastMsg(msg)
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev))
    }, 3600)
  }

  const loadAll = useCallback(async () => {
    setErrorMsg(null)
    try {
      const [merchRes, eventsRes, txRes, salesRes] = await Promise.all([
        supabase
          .from('merch_items')
          .select('id, title, category, variant, stock_qty, min_stock, price_eur')
          .order('category', { ascending: true })
          .order('title', { ascending: true }),
        supabase
          .from('events')
          .select('id, title, event_date, location')
          .order('event_date', { ascending: false })
          .limit(30),
        supabase.from('band_transactions').select('id, type, amount').limit(300),
        supabase
          .from('concert_sales')
          .select('id, event_title, total_amount, total_pieces, note, created_at')
          .order('created_at', { ascending: false })
          .limit(20),
      ])

      if (merchRes.error) {
        throw new Error(`Sklad: ${merchRes.error.message}`)
      }
      setItems((merchRes.data ?? []) as MerchItemRow[])

      if (!eventsRes.error && eventsRes.data) {
        const evData = eventsRes.data as EventOption[]
        setEvents(evData)
        setSelectedEventId((prev) => prev || evData[0]?.id || '')
      } else {
        const bandEventsRes = await supabase
          .from('band_events')
          .select('id, title, event_date, location')
          .order('event_date', { ascending: false })
          .limit(30)
        if (!bandEventsRes.error && bandEventsRes.data) {
          const evData = bandEventsRes.data as EventOption[]
          setEvents(evData)
          setSelectedEventId((prev) => prev || evData[0]?.id || '')
        }
      }

      if (!txRes.error && txRes.data) {
        setTransactions(txRes.data as FinanceTxRow[])
      }

      if (!salesRes.error && salesRes.data) {
        setSalesHistory(salesRes.data as ConcertSaleRow[])
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nepodarilo sa načítať dáta pokladne.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const kasaBalance = useMemo(() => {
    return transactions.reduce((sum, tx) => {
      const amt = toNum(tx.amount)
      return tx.type === 'expense' ? sum - amt : sum + amt
    }, 0)
  }, [transactions])

  const categorizedItems = useMemo(() => {
    const map = {} as Record<MerchCategory, MerchItemRow[]>
    for (const c of CATEGORY_META) map[c.id] = []
    for (const item of items) {
      const cat = map[item.category] ? item.category : 'other'
      map[cat].push(item)
    }
    return map
  }, [items])

  const visibleItems = categorizedItems[activeCategory] ?? []

  const cartSummary = useMemo(() => {
    let pieces = 0
    let total = 0
    const lines: Array<{ item: MerchItemRow; qty: number; lineTotal: number }> = []

    for (const item of items) {
      const qty = cart[item.id] ?? 0
      if (qty > 0) {
        const price = toNum(item.price_eur)
        pieces += qty
        total += qty * price
        lines.push({ item, qty, lineTotal: qty * price })
      }
    }
    return { pieces, total, lines }
  }, [items, cart])

  const paidAmount = useMemo(() => {
    const parsed = toNum(paidInput)
    return parsed > 0 ? parsed : 0
  }, [paidInput])

  const diffAmount = Number((paidAmount - cartSummary.total).toFixed(2))
  const isUnderpaid = cartSummary.total > 0 && paidAmount > 0 && diffAmount < 0
  const changeDue = cartSummary.total > 0 && paidAmount >= cartSummary.total ? diffAmount : 0

  const activeEventLabel = useMemo(() => {
    const custom = customEventTitle.trim()
    if (custom) return custom
    const ev = events.find((e) => e.id === selectedEventId)
    if (!ev) return 'Koncert (bez výberu)'
    const dateStr = ev.event_date ? new Date(ev.event_date).toLocaleDateString('sk-SK') : ''
    return [dateStr, ev.location, ev.title].filter(Boolean).join(' · ')
  }, [customEventTitle, events, selectedEventId])

  const formatItemLabel = (item: MerchItemRow) =>
    item.variant ? `${item.title} (${item.variant})` : item.title

  const updateQty = (item: MerchItemRow, delta: number) => {
    const maxStock = Math.max(0, Math.floor(toNum(item.stock_qty)))
    setCart((prev) => {
      const current = prev[item.id] ?? 0
      const next = Math.max(0, Math.min(maxStock, current + delta))
      const copy = { ...prev }
      if (next === 0) delete copy[item.id]
      else copy[item.id] = next
      return copy
    })
  }

  const removeItemFromCart = (itemId: string) => {
    setCart((prev) => {
      const copy = { ...prev }
      delete copy[itemId]
      return copy
    })
  }

  const resetCart = () => {
    setCart({})
    setPaidInput('')
    setErrorMsg(null)
  }

  const handleCompleteSale = async () => {
    if (submitting || cartSummary.pieces === 0 || isUnderpaid) return

    setSubmitting(true)
    setErrorMsg(null)

    const effectivePaid = paidAmount > 0 ? paidAmount : cartSummary.total
    const change = Number((effectivePaid - cartSummary.total).toFixed(2))
    const summaryText = cartSummary.lines
      .map((l) => `${formatItemLabel(l.item)} ×${l.qty}`)
      .join(', ')

    try {
      const rpcItems = cartSummary.lines.map((l) => ({
        item_id: l.item.id,
        qty: l.qty,
        unit_price: toNum(l.item.price_eur),
      }))

      const { error: rpcError } = await supabase.rpc('finalize_concert_sale', {
        p_event_id: selectedEventId || null,
        p_event_title: activeEventLabel,
        p_items: rpcItems,
        p_total_amount: cartSummary.total,
        p_total_pieces: cartSummary.pieces,
        p_note: closingNote.trim() || null,
        p_user_id: currentUserId || null,
      })

      if (rpcError) {
        throw new Error(`Uzávierka zlyhala: ${rpcError.message}`)
      }

      setLastReceipt({
        time: new Date().toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' }),
        summary: `${summaryText} · ${formatEur(cartSummary.total)}`,
        total: cartSummary.total,
        paid: effectivePaid,
        change,
      })

      setCart({})
      setPaidInput('')
      showToast(`Predané za ${formatEur(cartSummary.total)} · Vydať: ${formatEur(change)}`)
      await loadAll()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nepodarilo sa dokončiť predaj.')
    } finally {
      setSubmitting(false)
    }
  }

  const sessionTotal = useMemo(
    () => salesHistory.reduce((sum, s) => sum + toNum(s.total_amount), 0),
    [salesHistory],
  )

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        padding: '14px 14px 110px',
        maxWidth: '780px',
        width: '100%',
        margin: '0 auto',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          ...CARD_STYLE,
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.12em', color: '#F87171' }}>
            COLDBLOODED · POKLADŇA
          </div>
          <div style={{ fontSize: '20px', fontWeight: 900 }}>Predaj na koncerte</div>
          <div style={{ fontSize: '12px', color: '#A1A1AA' }}>
            Kapelná kasa: <strong style={{ color: '#86EFAC' }}>{formatEur(kasaBalance)}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setSummaryOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid rgba(239, 68, 68, 0.65)',
              backgroundColor: 'rgba(153, 27, 27, 0.45)',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            <ReceiptText size={15} />
            Uzávierka ({salesHistory.length})
          </button>
          <button
            type="button"
            onClick={resetCart}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              backgroundColor: 'rgba(255, 255, 255, 0.06)',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={14} />
            Reset
          </button>
        </div>
      </div>

      {toastMsg && (
        <div
          style={{
            padding: '11px 14px',
            borderRadius: '12px',
            backgroundColor: 'rgba(34, 197, 94, 0.18)',
            border: '1px solid rgba(34, 197, 94, 0.5)',
            color: '#DCFCE7',
            fontWeight: 800,
            fontSize: '13px',
          }}
        >
          {toastMsg}
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            padding: '11px 14px',
            borderRadius: '12px',
            backgroundColor: 'rgba(153, 27, 27, 0.35)',
            border: '1px solid rgba(239, 68, 68, 0.6)',
            color: '#FECACA',
            fontWeight: 700,
            fontSize: '13px',
          }}
        >
          {errorMsg}
        </div>
      )}

      {lastReceipt && (
        <div
          style={{
            ...CARD_STYLE,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: 'rgba(34, 197, 94, 0.12)',
            borderColor: 'rgba(34, 197, 94, 0.4)',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: '#A1A1AA' }}>
              Posledný predaj ({lastReceipt.time})
            </div>
            <strong style={{ fontSize: '13.5px' }}>{lastReceipt.summary}</strong>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '12px', color: '#A1A1AA' }}>Vydané zákazníkovi</div>
            <strong style={{ fontSize: '18px', color: '#86EFAC' }}>
              {formatEur(lastReceipt.change)}
            </strong>
          </div>
        </div>
      )}

      <div style={CARD_STYLE}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            style={INPUT_STYLE}
          >
            <option value="">Vyber koncert z kalendára…</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {new Date(ev.event_date).toLocaleDateString('sk-SK')} · {ev.title}
                {ev.location ? ` (${ev.location})` : ''}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={customEventTitle}
            onChange={(e) => setCustomEventTitle(e.target.value)}
            placeholder="Vlastný názov večera (voliteľné)"
            style={INPUT_STYLE}
          />
        </div>
      </div>

      {/* 1. Vyber merch */}
      <div style={CARD_STYLE}>
        <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.08em', color: '#FCA5A5' }}>
          1. VYBER MERCH
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', gap: '8px' }}>
          {CATEGORY_META.map((cat) => {
            const catItems = categorizedItems[cat.id] ?? []
            const stockSum = catItems.reduce((s, i) => s + Math.max(0, Math.floor(toNum(i.stock_qty))), 0)
            const cartSum = catItems.reduce((s, i) => s + (cart[i.id] ?? 0), 0)
            const isActive = activeCategory === cat.id

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                style={{
                  position: 'relative',
                  padding: '12px 8px',
                  borderRadius: '14px',
                  border: isActive ? '1px solid #EF4444' : '1px solid rgba(255,255,255,0.14)',
                  background: isActive
                    ? 'linear-gradient(180deg, rgba(153, 27, 27, 0.38), rgba(18, 18, 24, 0.96))'
                    : 'rgba(255, 255, 255, 0.04)',
                  color: '#FFFFFF',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer',
                }}
              >
                {cartSum > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '6px',
                      right: '6px',
                      backgroundColor: '#EF4444',
                      color: '#FFFFFF',
                      fontSize: '10px',
                      fontWeight: 900,
                      padding: '2px 6px',
                      borderRadius: '999px',
                    }}
                  >
                    {cartSum} ks
                  </span>
                )}
                <span style={{ fontSize: '20px' }}>{cat.emoji}</span>
                <span style={{ fontSize: '12.5px', fontWeight: 800 }}>{cat.label}</span>
                <span style={{ fontSize: '11px', color: '#A1A1AA' }}>{stockSum} ks</span>
              </button>
            )
          })}
        </div>

        {loading ? (
          <div style={{ fontSize: '13px', color: '#A1A1AA' }}>Načítavam sklad…</div>
        ) : visibleItems.length === 0 ? (
          <div style={{ fontSize: '13px', color: '#A1A1AA' }}>V tejto kategórii nie sú položky.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {visibleItems.map((item) => {
              const stock = Math.max(0, Math.floor(toNum(item.stock_qty)))
              const qty = cart[item.id] ?? 0
              const after = Math.max(0, stock - qty)
              const price = toNum(item.price_eur)

              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: '14px',
                    border: '1px solid rgba(255,255,255,0.12)',
                    backgroundColor: 'rgba(255,255,255,0.03)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '14.5px' }}>
                      {item.title}
                      {item.variant ? ` · ${item.variant}` : ''}
                    </div>
                    <div style={{ fontSize: '12px', color: '#A1A1AA', marginTop: '2px' }}>
                      {formatEur(price)}/ks · sklad: {stock} ks
                      {qty > 0 && (
                        <span style={{ color: '#FCA5A5', fontWeight: 700 }}> · po odpise: {after} ks</span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => updateQty(item, -1)}
                      disabled={qty === 0}
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '11px',
                        border: '1px solid rgba(255,255,255,0.16)',
                        backgroundColor: 'rgba(255,255,255,0.08)',
                        color: '#FFFFFF',
                        fontSize: '19px',
                        fontWeight: 800,
                        cursor: qty === 0 ? 'not-allowed' : 'pointer',
                      }}
                    >
                      −
                    </button>
                    <span style={{ minWidth: '24px', textAlign: 'center', fontWeight: 900, fontSize: '16px' }}>
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(item, 1)}
                      disabled={qty >= stock}
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '11px',
                        border: '1px solid rgba(239, 68, 68, 0.65)',
                        backgroundColor: 'rgba(153, 27, 27, 0.4)',
                        color: '#FFFFFF',
                        fontSize: '19px',
                        fontWeight: 800,
                        cursor: qty >= stock ? 'not-allowed' : 'pointer',
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* 2. Košík a výdavok */}
      <div style={CARD_STYLE}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.08em', color: '#FCA5A5' }}>
            2. KOŠÍK A VÝDAVOK
          </div>
          <span style={{ fontSize: '12px', color: '#A1A1AA' }}>{cartSummary.pieces} ks</span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {cartSummary.lines.length === 0 ? (
            <span style={{ fontSize: '12px', color: '#A1A1AA' }}>Zatiaľ prázdny košík</span>
          ) : (
            cartSummary.lines.map(({ item, qty, lineTotal }) => (
              <span
                key={item.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 10px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(225, 29, 72, 0.18)',
                  border: '1px solid rgba(225, 29, 72, 0.45)',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {formatItemLabel(item)} × {qty} ({formatEur(lineTotal)})
                <button
                  type="button"
                  onClick={() => removeItemFromCart(item.id)}
                  aria-label={`Odobrať ${item.title}`}
                  style={{
                    border: 'none',
                    background: 'none',
                    color: '#FECDD3',
                    padding: 0,
                    display: 'inline-flex',
                    cursor: 'pointer',
                  }}
                >
                  <X size={13} />
                </button>
              </span>
            ))
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: '8px' }}>
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '14px',
              border: '1px solid rgba(255,255,255,0.14)',
              backgroundColor: 'rgba(255,255,255,0.04)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#A1A1AA' }}>SPOLU K ÚHRADE</span>
            <span style={{ fontSize: '24px', fontWeight: 900 }}>{formatEur(cartSummary.total)}</span>
          </div>

          <div
            style={{
              padding: '12px 14px',
              borderRadius: '14px',
              border: '1px solid rgba(255,255,255,0.14)',
              backgroundColor: 'rgba(255,255,255,0.04)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#A1A1AA' }}>ZAPLATIL ZÁKAZNÍK</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px' }}>
              <input
                type="number"
                min="0"
                step="0.5"
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                placeholder="0"
                style={{ ...INPUT_STYLE, padding: '8px 10px', fontSize: '18px', fontWeight: 900 }}
              />
              <button
                type="button"
                onClick={() => setPaidInput(cartSummary.total > 0 ? String(cartSummary.total) : '')}
                style={{
                  padding: '0 10px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.16)',
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Presne
              </button>
            </div>
          </div>

          <div
            style={{
              padding: '12px 14px',
              borderRadius: '14px',
              border: isUnderpaid
                ? '1px solid rgba(245, 158, 11, 0.6)'
                : '1px solid rgba(34, 197, 94, 0.55)',
              backgroundColor: isUnderpaid
                ? 'rgba(245, 158, 11, 0.16)'
                : 'rgba(34, 197, 94, 0.16)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                color: isUnderpaid ? '#FDE68A' : '#BBF7D0',
              }}
            >
              {isUnderpaid ? 'CHÝBA DOPLATIŤ' : 'VYDAŤ ZÁKAZNÍKOVI'}
            </span>
            <span
              style={{
                fontSize: '26px',
                fontWeight: 900,
                color: isUnderpaid ? '#FCD34D' : '#86EFAC',
              }}
            >
              {formatEur(isUnderpaid ? Math.abs(diffAmount) : changeDue)}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {QUICK_BILLS.map((bill) => (
            <button
              key={bill}
              type="button"
              onClick={() => setPaidInput(String(paidAmount + bill))}
              style={{
                padding: '8px 12px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.16)',
                backgroundColor: 'rgba(255,255,255,0.07)',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              + {bill} €
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPaidInput('')}
            style={{
              padding: '8px 12px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.16)',
              backgroundColor: 'rgba(255,255,255,0.05)',
              color: '#D4D4D8',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            Vynulovať
          </button>
        </div>
      </div>

      {/* 3. Dokončiť */}
      <div
        style={{
          position: 'sticky',
          bottom: '8px',
          zIndex: 15,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          padding: '12px 14px',
          borderRadius: '16px',
          border: '1px solid rgba(255,255,255,0.18)',
          backgroundColor: 'rgba(14, 14, 18, 0.96)',
          backdropFilter: 'blur(10px)',
        }}
      >
        <div>
          <div style={{ fontSize: '11.5px', color: '#A1A1AA' }}>
            3. Dokončiť · {cartSummary.pieces} ks
          </div>
          <div style={{ fontSize: '16px', fontWeight: 900 }}>
            {isUnderpaid ? `Chýba: ${formatEur(Math.abs(diffAmount))}` : `Vydať: ${formatEur(changeDue)}`}
          </div>
        </div>

        <button
          type="button"
          disabled={submitting || cartSummary.pieces === 0 || isUnderpaid}
          onClick={() => void handleCompleteSale()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '12px 20px',
            borderRadius: '12px',
            border: 'none',
            backgroundColor: '#E11D48',
            color: '#FFFFFF',
            fontWeight: 900,
            fontSize: '14.5px',
            cursor: submitting || cartSummary.pieces === 0 || isUnderpaid ? 'not-allowed' : 'pointer',
            opacity: submitting || cartSummary.pieces === 0 || isUnderpaid ? 0.45 : 1,
          }}
        >
          <Check size={17} />
          {submitting ? 'Ukladám…' : 'Dokončiť predaj'}
        </button>
      </div>

      {summaryOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            backgroundColor: 'rgba(0, 0, 0, 0.78)',
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              ...CARD_STYLE,
              width: '100%',
              maxWidth: '540px',
              maxHeight: '85dvh',
              overflowY: 'auto',
              backgroundColor: '#121218',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '16px' }}>Uzávierka večera</strong>
              <button
                type="button"
                onClick={() => setSummaryOpen(false)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: '1px solid rgba(255,255,255,0.16)',
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                }}
              >
                Zavrieť
              </button>
            </div>

            <div style={{ fontSize: '12px', color: '#A1A1AA' }}>{activeEventLabel}</div>

            {salesHistory.length === 0 ? (
              <div style={{ fontSize: '13px', color: '#A1A1AA' }}>
                Zatiaľ žiadne uložené uzávierky v `concert_sales`.
              </div>
            ) : (
              salesHistory.map((row) => (
                <div
                  key={row.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '8px 0',
                    borderBottom: '1px solid rgba(255,255,255,0.08)',
                    fontSize: '13px',
                  }}
                >
                  <div>
                    <strong>{row.event_title || 'Koncert'}</strong>
                    <div style={{ fontSize: '11.5px', color: '#A1A1AA' }}>
                      {row.total_pieces ?? 0} ks
                      {row.created_at ? ` · ${new Date(row.created_at).toLocaleString('sk-SK')}` : ''}
                    </div>
                  </div>
                  <strong style={{ color: '#86EFAC' }}>{formatEur(toNum(row.total_amount))}</strong>
                </div>
              ))
            )}

            <textarea
              rows={2}
              value={closingNote}
              onChange={(e) => setClosingNote(e.target.value)}
              placeholder="Poznámka k uzávierke (napr. provízia klubu)"
              style={INPUT_STYLE}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', color: '#A1A1AA' }}>Súčet uložených uzávierok</span>
              <strong style={{ fontSize: '18px', color: '#86EFAC' }}>{formatEur(sessionTotal)}</strong>
            </div>

            {onGoToFinances && (
              <button
                type="button"
                onClick={() => {
                  setSummaryOpen(false)
                  onGoToFinances()
                }}
                style={{
                  padding: '11px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#E11D48',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Otvoriť Financie
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

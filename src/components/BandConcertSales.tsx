import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Check, Lock, ReceiptText, RotateCcw, Trash2, X } from 'lucide-react'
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

interface ConcertSaleRow {
  id: string
  event_title?: string | null
  total_amount?: number | string | null
  total_pieces?: number | null
  note?: string | null
  closing_note?: string | null
  closed_at?: string | null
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
  borderRadius: '14px',
  padding: '10px 12px',
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
}

const INPUT_STYLE: CSSProperties = {
  width: '100%',
  backgroundColor: 'rgba(0, 0, 0, 0.5)',
  border: '1px solid rgba(255, 255, 255, 0.16)',
  borderRadius: '10px',
  color: '#FFFFFF',
  padding: '8px 10px',
  fontSize: '13.5px',
  boxSizing: 'border-box',
}

export function BandConcertSales({ currentUserId, onGoToFinances }: BandConcertSalesProps) {
  const [items, setItems] = useState<MerchItemRow[]>([])
  const [events, setEvents] = useState<EventOption[]>([])
  const [salesHistory, setSalesHistory] = useState<ConcertSaleRow[]>([])

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [closingBusy, setClosingBusy] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deletingAll, setDeletingAll] = useState(false)
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const [activeCategory, setActiveCategory] = useState<MerchCategory>('tshirt')
  const [cart, setCart] = useState<Record<string, number>>({})
  const [selectedEventId, setSelectedEventId] = useState<string>('')
  const [customEventTitle, setCustomEventTitle] = useState<string>('')
  const [paidInput, setPaidInput] = useState<string>('')
  const [lastReceipt, setLastReceipt] = useState<LastReceipt | null>(null)

  const [summaryOpen, setSummaryOpen] = useState(false)
  const [summaryTab, setSummaryTab] = useState<'current' | 'all'>('current')
  const [closingNote, setClosingNote] = useState('')

  const showToast = (msg: string) => {
    setToastMsg(msg)
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev))
    }, 3800)
  }

  const loadAll = useCallback(async () => {
    setErrorMsg(null)
    try {
      const [merchRes, eventsRes, salesRes] = await Promise.all([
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
        supabase
          .from('concert_sales')
          .select('id, event_title, total_amount, total_pieces, note, closing_note, closed_at, created_at')
          .order('created_at', { ascending: false })
          .limit(100),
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

      if (salesRes.error) {
        setErrorMsg((prev) => prev ?? `Uzávierky: ${salesRes.error.message}`)
      } else {
        setSalesHistory((salesRes.data ?? []) as ConcertSaleRow[])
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

  const openSales = useMemo(() => salesHistory.filter((s) => !s.closed_at), [salesHistory])
  const closedSales = useMemo(() => salesHistory.filter((s) => Boolean(s.closed_at)), [salesHistory])

  const openBalance = useMemo(
    () => openSales.reduce((sum, s) => sum + toNum(s.total_amount), 0),
    [openSales],
  )

  const allSalesTotal = useMemo(
    () => salesHistory.reduce((sum, s) => sum + toNum(s.total_amount), 0),
    [salesHistory],
  )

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

  const trimmedPaid = paidInput.replace(',', '.').trim()
  const hasPaidInput =
    trimmedPaid.length > 0 && Number.isFinite(Number(trimmedPaid)) && Number(trimmedPaid) > 0
  const paidAmount = hasPaidInput ? Number(trimmedPaid) : 0

  const diffAmount = Number((paidAmount - cartSummary.total).toFixed(2))
  const isMissingPayment = cartSummary.pieces > 0 && !hasPaidInput
  const isUnderpaid = cartSummary.total > 0 && hasPaidInput && diffAmount < 0
  const changeDue = cartSummary.total > 0 && hasPaidInput && diffAmount >= 0 ? diffAmount : 0
  const canCompleteSale = !submitting && cartSummary.pieces > 0 && hasPaidInput && !isUnderpaid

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
    if (!canCompleteSale) return

    setSubmitting(true)
    setErrorMsg(null)

    const change = Number((paidAmount - cartSummary.total).toFixed(2))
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
        p_note: null,
        p_user_id: currentUserId || null,
      })

      if (rpcError) {
        throw new Error(`Uloženie predaja zlyhalo: ${rpcError.message}`)
      }

      setLastReceipt({
        time: new Date().toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' }),
        summary: `${summaryText} · ${formatEur(cartSummary.total)}`,
        total: cartSummary.total,
        paid: paidAmount,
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

  const handleCloseSession = async () => {
    if (closingBusy || openSales.length === 0) return
    setClosingBusy(true)
    setErrorMsg(null)

    const openIds = openSales.map((s) => s.id)
    const closedAt = new Date().toISOString()

    try {
      const { error } = await supabase
        .from('concert_sales')
        .update({
          closed_at: closedAt,
          closing_note: closingNote.trim() || null,
        })
        .in('id', openIds)

      if (error) {
        throw new Error(`Uzávierka zlyhala: ${error.message}`)
      }

      setClosingNote('')
      setSummaryTab('all')
      showToast(`Uzávierka uložená (${formatEur(openBalance)}) · Kasa ide od 0,00 €`)
      await loadAll()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nepodarilo sa uložiť uzávierku.')
    } finally {
      setClosingBusy(false)
    }
  }

  const handleDeleteSale = async (row: ConcertSaleRow) => {
    if (deletingId || deletingAll) return
    setDeletingId(row.id)
    setErrorMsg(null)

    try {
      const { error } = await supabase.from('concert_sales').delete().eq('id', row.id)
      if (error) throw new Error(`Vymazanie zlyhalo: ${error.message}`)

      showToast(`Vymazané: ${formatEur(toNum(row.total_amount))}`)
      await loadAll()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nepodarilo sa vymazať uzávierku.')
    } finally {
      setDeletingId(null)
    }
  }

  const handleDeleteAllSales = async () => {
    if (deletingAll || salesHistory.length === 0) return
    setDeletingAll(true)
    setErrorMsg(null)

    try {
      const { error } = await supabase.from('concert_sales').delete().not('id', 'is', null)
      if (error) throw new Error(`Hromadné mazanie zlyhalo: ${error.message}`)

      setConfirmDeleteAll(false)
      showToast('Všetky uzávierky boli vymazané.')
      await loadAll()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nepodarilo sa vymazať všetky uzávierky.')
    } finally {
      setDeletingAll(false)
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '9px',
        padding: '10px 10px 92px',
        maxWidth: '780px',
        width: '100%',
        margin: '0 auto',
        boxSizing: 'border-box',
      }}
    >
      {/* Lišta aktuálneho úseku (po uzávierke ide od 0,00 €) */}
      <div
        style={{
          ...CARD_STYLE,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#A1A1AA', letterSpacing: '0.06em' }}>
            AKTUÁLNY ÚSEK · KASA
          </div>
          <div style={{ fontSize: '17px', fontWeight: 900, color: '#86EFAC' }}>
            {formatEur(openBalance)}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => {
              setConfirmDeleteAll(false)
              setSummaryOpen(true)
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '8px 10px',
              borderRadius: '9px',
              border: '1px solid rgba(239, 68, 68, 0.65)',
              backgroundColor: 'rgba(153, 27, 27, 0.45)',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            <ReceiptText size={14} />
            Uzávierky ({closedSales.length})
          </button>
          <button
            type="button"
            onClick={resetCart}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '8px 9px',
              borderRadius: '9px',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              backgroundColor: 'rgba(255, 255, 255, 0.06)',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={13} />
            Reset
          </button>
        </div>
      </div>

      {toastMsg && (
        <div
          style={{
            padding: '9px 12px',
            borderRadius: '11px',
            backgroundColor: 'rgba(34, 197, 94, 0.18)',
            border: '1px solid rgba(34, 197, 94, 0.5)',
            color: '#DCFCE7',
            fontWeight: 800,
            fontSize: '12.5px',
          }}
        >
          {toastMsg}
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            padding: '9px 12px',
            borderRadius: '11px',
            backgroundColor: 'rgba(153, 27, 27, 0.35)',
            border: '1px solid rgba(239, 68, 68, 0.6)',
            color: '#FECACA',
            fontWeight: 700,
            fontSize: '12.5px',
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
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '11px', color: '#A1A1AA' }}>Posledný predaj ({lastReceipt.time})</div>
            <strong style={{ fontSize: '12.5px' }}>{lastReceipt.summary}</strong>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontSize: '11px', color: '#A1A1AA' }}>Vydať</div>
            <strong style={{ fontSize: '16px', color: '#86EFAC' }}>
              {formatEur(lastReceipt.change)}
            </strong>
          </div>
        </div>
      )}

      {/* Koncert */}
      <div style={CARD_STYLE}>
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

      {/* 1. Kategórie + položky */}
      <div style={CARD_STYLE}>
        <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.08em', color: '#FCA5A5' }}>
          1. VYBER MERCH
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px' }}>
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
                  padding: '8px 4px',
                  borderRadius: '11px',
                  border: isActive ? '1px solid #EF4444' : '1px solid rgba(255,255,255,0.14)',
                  background: isActive
                    ? 'linear-gradient(180deg, rgba(153, 27, 27, 0.38), rgba(18, 18, 24, 0.96))'
                    : 'rgba(255, 255, 255, 0.04)',
                  color: '#FFFFFF',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '2px',
                  cursor: 'pointer',
                  minWidth: 0,
                }}
              >
                {cartSum > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '4px',
                      right: '4px',
                      backgroundColor: '#EF4444',
                      color: '#FFFFFF',
                      fontSize: '9.5px',
                      fontWeight: 900,
                      padding: '1px 5px',
                      borderRadius: '999px',
                    }}
                  >
                    {cartSum}
                  </span>
                )}
                <span style={{ fontSize: '16px', lineHeight: 1.1 }}>{cat.emoji}</span>
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: '100%',
                  }}
                >
                  {cat.label}
                </span>
                <span style={{ fontSize: '10px', color: '#A1A1AA' }}>{stockSum} ks</span>
              </button>
            )
          })}
        </div>

        {loading ? (
          <div style={{ fontSize: '12.5px', color: '#A1A1AA' }}>Načítavam sklad…</div>
        ) : visibleItems.length === 0 ? (
          <div style={{ fontSize: '12.5px', color: '#A1A1AA' }}>V tejto kategórii nie sú položky.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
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
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '11px',
                    border: '1px solid rgba(255,255,255,0.12)',
                    backgroundColor: 'rgba(255,255,255,0.03)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '13.5px' }}>
                      {item.title}
                      {item.variant ? ` · ${item.variant}` : ''}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#A1A1AA' }}>
                      {formatEur(price)}/ks · sklad: {stock} ks
                      {qty > 0 && (
                        <span style={{ color: '#FCA5A5', fontWeight: 700 }}> · po odpise: {after}</span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => updateQty(item, -1)}
                      disabled={qty === 0}
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '9px',
                        border: '1px solid rgba(255,255,255,0.16)',
                        backgroundColor: 'rgba(255,255,255,0.08)',
                        color: '#FFFFFF',
                        fontSize: '17px',
                        fontWeight: 800,
                        cursor: qty === 0 ? 'not-allowed' : 'pointer',
                      }}
                    >
                      −
                    </button>
                    <span style={{ minWidth: '20px', textAlign: 'center', fontWeight: 900, fontSize: '15px' }}>
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(item, 1)}
                      disabled={qty >= stock}
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '9px',
                        border: '1px solid rgba(239, 68, 68, 0.65)',
                        backgroundColor: 'rgba(153, 27, 27, 0.4)',
                        color: '#FFFFFF',
                        fontSize: '17px',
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

      {/* 2. Košík a povinná platba */}
      <div style={CARD_STYLE}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.08em', color: '#FCA5A5' }}>
            2. KOŠÍK A PLATBA ZÁKAZNÍKA
          </div>
          <span style={{ fontSize: '11.5px', color: '#A1A1AA' }}>{cartSummary.pieces} ks</span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
          {cartSummary.lines.length === 0 ? (
            <span style={{ fontSize: '12px', color: '#A1A1AA' }}>Zatiaľ prázdny košík</span>
          ) : (
            cartSummary.lines.map(({ item, qty, lineTotal }) => (
              <span
                key={item.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 9px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(225, 29, 72, 0.18)',
                  border: '1px solid rgba(225, 29, 72, 0.45)',
                  fontSize: '11.5px',
                  fontWeight: 700,
                }}
              >
                {formatItemLabel(item)} ×{qty} ({formatEur(lineTotal)})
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
                  <X size={12} />
                </button>
              </span>
            ))
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px' }}>
          <div
            style={{
              padding: '9px 11px',
              borderRadius: '11px',
              border: '1px solid rgba(255,255,255,0.14)',
              backgroundColor: 'rgba(255,255,255,0.04)',
            }}
          >
            <div style={{ fontSize: '10px', fontWeight: 800, color: '#A1A1AA' }}>SPOLU</div>
            <div style={{ fontSize: '19px', fontWeight: 900 }}>{formatEur(cartSummary.total)}</div>
          </div>

          <div
            style={{
              padding: '9px 11px',
              borderRadius: '11px',
              border: isUnderpaid
                ? '1px solid rgba(245, 158, 11, 0.6)'
                : hasPaidInput
                  ? '1px solid rgba(34, 197, 94, 0.55)'
                  : '1px solid rgba(255,255,255,0.14)',
              backgroundColor: isUnderpaid
                ? 'rgba(245, 158, 11, 0.16)'
                : hasPaidInput
                  ? 'rgba(34, 197, 94, 0.16)'
                  : 'rgba(255,255,255,0.03)',
            }}
          >
            <div
              style={{
                fontSize: '10px',
                fontWeight: 800,
                color: isUnderpaid ? '#FDE68A' : hasPaidInput ? '#BBF7D0' : '#A1A1AA',
              }}
            >
              {isUnderpaid ? 'CHÝBA' : 'VYDAŤ'}
            </div>
            <div
              style={{
                fontSize: '20px',
                fontWeight: 900,
                color: isUnderpaid ? '#FCD34D' : hasPaidInput ? '#86EFAC' : '#D4D4D8',
              }}
            >
              {formatEur(isUnderpaid ? Math.abs(diffAmount) : changeDue)}
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px' }}>
          <input
            type="number"
            min="0"
            step="0.5"
            value={paidInput}
            onChange={(e) => setPaidInput(e.target.value)}
            placeholder="Povinné: koľko zaplatil zákazník (€)"
            style={{
              ...INPUT_STYLE,
              fontSize: '16px',
              fontWeight: 900,
              border: isMissingPayment
                ? '1px solid rgba(239, 68, 68, 0.7)'
                : '1px solid rgba(255, 255, 255, 0.22)',
            }}
          />
          <button
            type="button"
            onClick={() => setPaidInput(cartSummary.total > 0 ? String(cartSummary.total) : '')}
            style={{
              padding: '0 11px',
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

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '5px' }}>
          {QUICK_BILLS.map((bill) => (
            <button
              key={bill}
              type="button"
              onClick={() => setPaidInput(String(paidAmount + bill))}
              style={{
                padding: '7px 4px',
                borderRadius: '9px',
                border: '1px solid rgba(255,255,255,0.16)',
                backgroundColor: 'rgba(255,255,255,0.07)',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '11.5px',
                cursor: 'pointer',
              }}
            >
              +{bill}€
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPaidInput('')}
            style={{
              padding: '7px 4px',
              borderRadius: '9px',
              border: '1px solid rgba(255,255,255,0.16)',
              backgroundColor: 'rgba(255,255,255,0.05)',
              color: '#D4D4D8',
              fontWeight: 700,
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            Clear
          </button>
        </div>
      </div>

      {/* 3. Dokončiť (zablokované bez zadanej platby) */}
      <div
        style={{
          position: 'sticky',
          bottom: '6px',
          zIndex: 15,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          padding: '9px 12px',
          borderRadius: '13px',
          border: '1px solid rgba(255,255,255,0.18)',
          backgroundColor: 'rgba(14, 14, 18, 0.96)',
          backdropFilter: 'blur(10px)',
        }}
      >
        <div>
          <div style={{ fontSize: '10.5px', color: '#A1A1AA' }}>{cartSummary.pieces} ks</div>
          <div style={{ fontSize: '13.5px', fontWeight: 900 }}>
            {cartSummary.pieces === 0
              ? 'Vyber položky'
              : isMissingPayment
                ? 'Zadaj sumu od zákazníka'
                : isUnderpaid
                  ? `Chýba: ${formatEur(Math.abs(diffAmount))}`
                  : `Vydať: ${formatEur(changeDue)}`}
          </div>
        </div>

        <button
          type="button"
          disabled={!canCompleteSale}
          onClick={() => void handleCompleteSale()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '10px 15px',
            borderRadius: '11px',
            border: 'none',
            backgroundColor: canCompleteSale ? '#E11D48' : '#3F3F46',
            color: '#FFFFFF',
            fontWeight: 900,
            fontSize: '13.5px',
            cursor: canCompleteSale ? 'pointer' : 'not-allowed',
            opacity: canCompleteSale ? 1 : 0.65,
          }}
        >
          {canCompleteSale ? <Check size={16} /> : <Lock size={15} />}
          {submitting ? 'Ukladám…' : 'Dokončiť'}
        </button>
      </div>

      {/* Modál: Aktuálny úsek + Všetky uzávierky */}
      {summaryOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            backgroundColor: 'rgba(0, 0, 0, 0.78)',
            display: 'grid',
            placeItems: 'center',
            padding: '14px',
          }}
        >
          <div
            style={{
              ...CARD_STYLE,
              width: '100%',
              maxWidth: '560px',
              maxHeight: '86dvh',
              overflowY: 'auto',
              backgroundColor: '#121218',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '15px' }}>Uzávierky</strong>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteAll(false)
                  setSummaryOpen(false)
                }}
                style={{
                  padding: '5px 9px',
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

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteAll(false)
                  setSummaryTab('current')
                }}
                style={{
                  padding: '8px',
                  borderRadius: '9px',
                  border: summaryTab === 'current' ? '1px solid #EF4444' : '1px solid rgba(255,255,255,0.14)',
                  backgroundColor:
                    summaryTab === 'current' ? 'rgba(153,27,27,0.4)' : 'rgba(255,255,255,0.04)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Aktuálny úsek ({openSales.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteAll(false)
                  setSummaryTab('all')
                }}
                style={{
                  padding: '8px',
                  borderRadius: '9px',
                  border: summaryTab === 'all' ? '1px solid #EF4444' : '1px solid rgba(255,255,255,0.14)',
                  backgroundColor: summaryTab === 'all' ? 'rgba(153,27,27,0.4)' : 'rgba(255,255,255,0.04)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Všetky uzávierky ({closedSales.length})
              </button>
            </div>

            {summaryTab === 'current' ? (
              <>
                <div style={{ fontSize: '11.5px', color: '#A1A1AA' }}>{activeEventLabel}</div>

                {openSales.length === 0 ? (
                  <div style={{ fontSize: '12.5px', color: '#A1A1AA' }}>
                    Žiadne neuzavreté predaje. Kasa je na 0,00 €.
                  </div>
                ) : (
                  openSales.map((row) => (
                    <div
                      key={row.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '7px 0',
                        borderBottom: '1px solid rgba(255,255,255,0.08)',
                        fontSize: '12.5px',
                      }}
                    >
                      <div>
                        <strong>{row.event_title || 'Koncert'}</strong>
                        <div style={{ fontSize: '11px', color: '#A1A1AA' }}>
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
                  <span style={{ fontSize: '12.5px', color: '#A1A1AA' }}>Súčet na uzavretie</span>
                  <strong style={{ fontSize: '17px', color: '#86EFAC' }}>{formatEur(openBalance)}</strong>
                </div>

                <button
                  type="button"
                  disabled={closingBusy || openSales.length === 0}
                  onClick={() => void handleCloseSession()}
                  style={{
                    padding: '11px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: openSales.length > 0 ? '#E11D48' : '#3F3F46',
                    color: '#FFFFFF',
                    fontWeight: 900,
                    cursor: openSales.length > 0 ? 'pointer' : 'not-allowed',
                  }}
                >
                  {closingBusy ? 'Ukladám uzávierku…' : 'Urobiť uzávierku a vynulovať kasu'}
                </button>
              </>
            ) : (
              <>
                {closedSales.length === 0 ? (
                  <div style={{ fontSize: '12.5px', color: '#A1A1AA' }}>
                    Zatiaľ nebola uložená žiadna uzávierka.
                  </div>
                ) : (
                  closedSales.map((row) => (
                    <div
                      key={row.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '8px 0',
                        borderBottom: '1px solid rgba(255,255,255,0.08)',
                        fontSize: '12.5px',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <strong>{row.event_title || 'Koncert'}</strong>
                        <div style={{ fontSize: '11px', color: '#A1A1AA' }}>
                          {row.total_pieces ?? 0} ks
                          {row.closed_at
                            ? ` · uzavreté ${new Date(row.closed_at).toLocaleString('sk-SK')}`
                            : ''}
                        </div>
                        {row.closing_note && (
                          <div style={{ fontSize: '11px', color: '#FDE68A' }}>{row.closing_note}</div>
                        )}
                      </div>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <strong style={{ color: '#86EFAC' }}>{formatEur(toNum(row.total_amount))}</strong>
                        <button
                          type="button"
                          disabled={deletingId === row.id || deletingAll}
                          onClick={() => void handleDeleteSale(row)}
                          aria-label="Vymazať uzávierku"
                          style={{
                            padding: '6px 8px',
                            borderRadius: '8px',
                            border: '1px solid rgba(239, 68, 68, 0.45)',
                            backgroundColor: 'rgba(153, 27, 27, 0.25)',
                            color: '#FECACA',
                            cursor: 'pointer',
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))
                )}

                {closedSales.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '4px' }}>
                    {!confirmDeleteAll ? (
                      <button
                        type="button"
                        disabled={deletingAll}
                        onClick={() => setConfirmDeleteAll(true)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          padding: '9px',
                          borderRadius: '10px',
                          border: '1px solid rgba(239, 68, 68, 0.55)',
                          backgroundColor: 'rgba(153, 27, 27, 0.28)',
                          color: '#FECACA',
                          fontWeight: 800,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                        }}
                      >
                        <Trash2 size={14} />
                        Vymazať všetky uzávierky ({closedSales.length})
                      </button>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                        <button
                          type="button"
                          disabled={deletingAll}
                          onClick={() => void handleDeleteAllSales()}
                          style={{
                            padding: '9px',
                            borderRadius: '10px',
                            border: 'none',
                            backgroundColor: '#E11D48',
                            color: '#FFFFFF',
                            fontWeight: 900,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          {deletingAll ? 'Mažem…' : 'Áno, zmazať všetko'}
                        </button>
                        <button
                          type="button"
                          disabled={deletingAll}
                          onClick={() => setConfirmDeleteAll(false)}
                          style={{
                            padding: '9px',
                            borderRadius: '10px',
                            border: '1px solid rgba(255,255,255,0.16)',
                            backgroundColor: 'rgba(255,255,255,0.06)',
                            color: '#FFFFFF',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Zrušiť
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12.5px', color: '#A1A1AA' }}>Celkový obrat (všetky záznamy)</span>
                  <strong style={{ fontSize: '17px', color: '#86EFAC' }}>{formatEur(allSalesTotal)}</strong>
                </div>
              </>
            )}

            {onGoToFinances && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteAll(false)
                  setSummaryOpen(false)
                  onGoToFinances()
                }}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.16)',
                  backgroundColor: 'rgba(255,255,255,0.06)',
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

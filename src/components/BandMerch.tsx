import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  Check,
  Minus,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Profile } from '../types'

interface BandMerchProps {
  currentUserId: string
}

type MerchCategory = 'tshirt' | 'tank' | 'cd' | 'pin' | 'pick' | 'keychain' | 'other'

interface MerchItem {
  id: string
  title: string
  category: MerchCategory
  variant: string
  stock_qty: number
  min_stock: number
  price_eur: number | string
  updated_by: string | null
  updated_at: string
}

interface EditDraft {
  title: string
  category: MerchCategory
  variant: string
  stockQty: string
  minStock: string
  priceEur: string
}

type ProfileRow = Profile & {
  display_name?: string | null
}

const CATEGORY_LABELS: Record<MerchCategory, string> = {
  tshirt: 'Tričká',
  tank: 'Tielka',
  cd: 'CD',
  pin: 'Odznaky',
  pick: 'Brnkátka',
  keychain: 'Kľúčenky',
  other: 'Iné',
}

const CATEGORY_SINGULAR: Record<MerchCategory, string> = {
  tshirt: 'Tričko',
  tank: 'Tielko',
  cd: 'CD',
  pin: 'Odznak',
  pick: 'Brnkátko',
  keychain: 'Kľúčenka',
  other: 'Iné',
}

const CATEGORY_COLORS: Record<MerchCategory, string> = {
  tshirt: '#EF4444',
  tank: '#F97316',
  cd: '#22C55E',
  pin: '#38BDF8',
  pick: '#A855F7',
  keychain: '#EAB308',
  other: '#94A3B8',
}

const CARD_BG = 'var(--bg-card, rgba(20, 20, 23, 0.92))'
const ELEVATED_BG = 'var(--bg-elevated, rgba(24, 24, 28, 0.96))'
const BORDER_STYLE = '1px solid var(--border-subtle, rgba(255, 255, 255, 0.14))'

const LABEL_STYLE = {
  display: 'block',
  fontSize: '11px',
  fontWeight: 600,
  color: 'var(--text-secondary, rgba(255, 255, 255, 0.72))',
  marginBottom: '4px',
} as const

const FIELD_STYLE = {
  width: '100%',
  boxSizing: 'border-box' as const,
  backgroundColor: ELEVATED_BG,
  border: BORDER_STYLE,
  borderRadius: '10px',
  padding: '9px 10px',
  color: '#fff',
}

function formatEur(value: number): string {
  return value.toLocaleString('sk-SK', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function BandMerch({ currentUserId }: BandMerchProps) {
  const [items, setItems] = useState<MerchItem[]>([])
  const [profiles, setProfiles] = useState<Record<string, ProfileRow>>({})
  const [categoryFilter, setCategoryFilter] = useState<'all' | MerchCategory>('all')
  const [onlyLowStock, setOnlyLowStock] = useState(false)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<MerchCategory>('tshirt')
  const [variant, setVariant] = useState('L')
  const [stockQty, setStockQty] = useState('0')
  const [minStock, setMinStock] = useState('3')
  const [priceEur, setPriceEur] = useState('12')
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null)

  const loadAll = async () => {
    setError(null)
    const [{ data: merchRows, error: mErr }, { data: profileRows }] = await Promise.all([
      supabase
        .from('merch_items')
        .select('id, title, category, variant, stock_qty, min_stock, price_eur, updated_by, updated_at')
        .order('category', { ascending: true })
        .order('title', { ascending: true }),
      supabase.from('profiles').select('id, full_name, display_name, role'),
    ])

    if (mErr) {
      setError(`Sklad sa nepodarilo načítať: ${mErr.message}`)
    } else if (merchRows) {
      setItems(merchRows as MerchItem[])
    }

    if (profileRows) {
      const map: Record<string, ProfileRow> = {}
      for (const p of profileRows as ProfileRow[]) map[p.id] = p
      setProfiles(map)
    }
    setLoading(false)
  }

  useEffect(() => {
    void loadAll()

    const channel = supabase
      .channel('band-hub-merch')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'merch_items' },
        () => void loadAll()
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [])

  const getAuthor = (userId: string | null) => {
    if (!userId) return 'Kapela'
    const p = profiles[userId]
    const name = p?.full_name?.trim() || p?.display_name?.trim()
    if (userId === currentUserId) return name ? `Ty · ${name}` : 'Ty'
    return name || 'Člen kapely'
  }

  const categoryStats = useMemo(() => {
    const map = {} as Record<MerchCategory, { pieces: number; value: number; low: number }>
    for (const cat of Object.keys(CATEGORY_LABELS) as MerchCategory[]) {
      map[cat] = { pieces: 0, value: 0, low: 0 }
    }
    for (const item of items) {
      const qty = Number(item.stock_qty) || 0
      const min = Number(item.min_stock) || 0
      const price = Number(item.price_eur) || 0
      const bucket = map[item.category]
      bucket.pieces += qty
      bucket.value += qty * price
      if (qty <= min) bucket.low += 1
    }
    return map
  }, [items])

  const summary = useMemo(() => {
    let totalPieces = 0
    let lowCount = 0
    let totalValue = 0

    for (const cat of Object.keys(CATEGORY_LABELS) as MerchCategory[]) {
      totalPieces += categoryStats[cat].pieces
      lowCount += categoryStats[cat].low
      totalValue += categoryStats[cat].value
    }
    return { totalPieces, lowCount, totalValue }
  }, [categoryStats])

  const activeBreakdown = useMemo(() => {
    if (categoryFilter !== 'all') {
      const s = categoryStats[categoryFilter]
      return {
        label: CATEGORY_LABELS[categoryFilter],
        value: s.value,
        pieces: s.pieces,
        low: s.low,
        sharePct: summary.totalValue > 0 ? Math.round((s.value / summary.totalValue) * 100) : 0,
      }
    }
    return {
      label: 'Celý merch',
      value: summary.totalValue,
      pieces: summary.totalPieces,
      low: summary.lowCount,
      sharePct: 100,
    }
  }, [categoryFilter, categoryStats, summary])

  const topValueChips = useMemo(() => {
    return (Object.keys(CATEGORY_LABELS) as MerchCategory[])
      .map((cat) => ({ cat, ...categoryStats[cat] }))
      .filter((entry) => entry.value > 0 || entry.pieces > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 4)
  }, [categoryStats])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (onlyLowStock && item.stock_qty > item.min_stock) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.variant.toLowerCase().includes(q) ||
        CATEGORY_SINGULAR[item.category].toLowerCase().includes(q) ||
        CATEGORY_LABELS[item.category].toLowerCase().includes(q)
      )
    })
  }, [items, categoryFilter, onlyLowStock, search])

  const handleAdjust = async (item: MerchItem, delta: number) => {
    const nextQty = Math.max(0, item.stock_qty + delta)
    if (nextQty === item.stock_qty) return

    setBusyId(item.id)
    setError(null)

    const { error: uErr } = await supabase
      .from('merch_items')
      .update({
        stock_qty: nextQty,
        updated_by: currentUserId || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item.id)

    if (uErr) {
      setError(`Zmena stavu zlyhala: ${uErr.message}`)
    } else {
      await supabase.from('merch_movements').insert({
        item_id: item.id,
        user_id: currentUserId || null,
        delta: nextQty - item.stock_qty,
        reason: delta > 0 ? 'doskladnenie' : 'výdaj / predaj',
      })
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? { ...row, stock_qty: nextQty, updated_by: currentUserId || null }
            : row
        )
      )
    }
    setBusyId(null)
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || saving) return

    setSaving(true)
    setError(null)

    const { error: iErr } = await supabase.from('merch_items').insert({
      title: title.trim(),
      category,
      variant: variant.trim(),
      stock_qty: Math.max(0, Number(stockQty) || 0),
      min_stock: Math.max(0, Number(minStock) || 0),
      price_eur: Math.max(0, Number(priceEur.replace(',', '.')) || 0),
      updated_by: currentUserId || null,
    })

    if (iErr) {
      setError(`Položku sa nepodarilo pridať: ${iErr.message}`)
    } else {
      setTitle('')
      setVariant('')
      setStockQty('0')
      await loadAll()
    }
    setSaving(false)
  }

  const startEdit = (item: MerchItem) => {
    setConfirmDeleteId(null)
    setEditingId(item.id)
    setEditDraft({
      title: item.title,
      category: item.category,
      variant: item.variant || '',
      stockQty: String(item.stock_qty),
      minStock: String(item.min_stock),
      priceEur: String(item.price_eur),
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditDraft(null)
  }

  const handleSaveEdit = async (item: MerchItem) => {
    if (!editDraft || !editDraft.title.trim()) return

    const nextQty = Math.max(0, Number(editDraft.stockQty) || 0)
    const nextMin = Math.max(0, Number(editDraft.minStock) || 0)
    const nextPrice = Math.max(0, Number(editDraft.priceEur.replace(',', '.')) || 0)
    const nextTitle = editDraft.title.trim()
    const nextVariant = editDraft.variant.trim()
    const updatedAt = new Date().toISOString()

    setBusyId(item.id)
    setError(null)

    const { error: uErr } = await supabase
      .from('merch_items')
      .update({
        title: nextTitle,
        category: editDraft.category,
        variant: nextVariant,
        stock_qty: nextQty,
        min_stock: nextMin,
        price_eur: nextPrice,
        updated_by: currentUserId || null,
        updated_at: updatedAt,
      })
      .eq('id', item.id)

    if (uErr) {
      setError(`Úprava položky zlyhala: ${uErr.message}`)
    } else {
      const diff = nextQty - item.stock_qty
      if (diff !== 0) {
        await supabase.from('merch_movements').insert({
          item_id: item.id,
          user_id: currentUserId || null,
          delta: diff,
          reason: 'úprava stavu',
        })
      }

      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? {
                ...row,
                title: nextTitle,
                category: editDraft.category,
                variant: nextVariant,
                stock_qty: nextQty,
                min_stock: nextMin,
                price_eur: nextPrice,
                updated_by: currentUserId || null,
                updated_at: updatedAt,
              }
            : row
        )
      )
      setEditingId(null)
      setEditDraft(null)
    }
    setBusyId(null)
  }

  const handleDelete = async (id: string) => {
    setBusyId(id)
    setError(null)
    const { error: dErr } = await supabase.from('merch_items').delete().eq('id', id)
    if (dErr) {
      setError(`Vymazanie zlyhalo: ${dErr.message}`)
    } else {
      setItems((prev) => prev.filter((row) => row.id !== id))
      setConfirmDeleteId(null)
      if (editingId === id) {
        setEditingId(null)
        setEditDraft(null)
      }
    }
    setBusyId(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px' }}>
      {/* 1. Vrchný výber kategórií + kompaktný 2-riadkový grafický prehľad */}
      <section
        style={{
          background:
            'linear-gradient(160deg, rgba(127, 29, 29, 0.24) 0%, rgba(20, 20, 23, 0.96) 58%)',
          border: BORDER_STYLE,
          borderRadius: '14px',
          padding: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div
          style={{
            display: 'flex',
            gap: '6px',
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
            paddingBottom: '2px',
          }}
        >
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            style={{
              flexShrink: 0,
              padding: '6px 11px',
              borderRadius: '999px',
              border: categoryFilter === 'all' ? '1px solid rgba(239,68,68,0.75)' : BORDER_STYLE,
              backgroundColor: categoryFilter === 'all' ? 'rgba(220,38,38,0.3)' : ELEVATED_BG,
              color: '#fff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Všetko · {summary.totalPieces}
          </button>

          {(Object.keys(CATEGORY_LABELS) as MerchCategory[]).map((cat) => {
            const active = categoryFilter === cat
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                style={{
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 11px',
                  borderRadius: '999px',
                  border: active ? '1px solid rgba(239,68,68,0.75)' : BORDER_STYLE,
                  backgroundColor: active ? 'rgba(220,38,38,0.3)' : ELEVATED_BG,
                  color: '#fff',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '999px',
                    backgroundColor: CATEGORY_COLORS[cat],
                    flexShrink: 0,
                  }}
                />
                {CATEGORY_LABELS[cat]} · {categoryStats[cat].pieces}
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => setOnlyLowStock((v) => !v)}
            style={{
              flexShrink: 0,
              padding: '6px 11px',
              borderRadius: '999px',
              border: '1px solid rgba(239,68,68,0.45)',
              backgroundColor: onlyLowStock ? 'rgba(239,68,68,0.28)' : ELEVATED_BG,
              color: '#FCA5A5',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Nízky · {summary.lowCount}
          </button>
        </div>

        {/* Max. 2 riadky na mobile */}
        <div
          style={{
            backgroundColor: ELEVATED_BG,
            border: BORDER_STYLE,
            borderRadius: '11px',
            padding: '9px 11px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '7px', minWidth: 0 }}>
              <span style={{ fontSize: '11px', color: '#86EFAC', fontWeight: 700, whiteSpace: 'nowrap' }}>
                {activeBreakdown.label}
              </span>
              <span style={{ fontSize: '18px', fontWeight: 900, color: '#22C55E', whiteSpace: 'nowrap' }}>
                {formatEur(activeBreakdown.value)}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', whiteSpace: 'nowrap' }}>
              <span style={{ color: '#E4E4E7', fontWeight: 700 }}>{activeBreakdown.pieces} ks</span>
              {categoryFilter !== 'all' && (
                <span style={{ color: 'var(--text-secondary)' }}>
                  {activeBreakdown.sharePct}% z {formatEur(summary.totalValue)}
                </span>
              )}
              <span style={{ color: activeBreakdown.low > 0 ? '#FCA5A5' : '#86EFAC', fontWeight: 700 }}>
                {activeBreakdown.low} nízky
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              overflowX: 'auto',
              fontSize: '11px',
              color: 'var(--text-secondary)',
              whiteSpace: 'nowrap',
            }}
          >
            {summary.totalValue > 0 && (
              <div
                aria-hidden="true"
                style={{
                  display: 'flex',
                  width: '68px',
                  height: '6px',
                  borderRadius: '999px',
                  overflow: 'hidden',
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  flexShrink: 0,
                }}
              >
                {(Object.keys(CATEGORY_LABELS) as MerchCategory[]).map((cat) => {
                  const pct = (categoryStats[cat].value / summary.totalValue) * 100
                  if (pct <= 0) return null
                  return (
                    <span
                      key={cat}
                      style={{
                        width: `${pct}%`,
                        backgroundColor: CATEGORY_COLORS[cat],
                      }}
                    />
                  )
                })}
              </div>
            )}
            {topValueChips.length > 0 ? (
              topValueChips.map((chip, idx) => (
                <span key={chip.cat} style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  {idx > 0 && <span style={{ opacity: 0.4 }}>·</span>}
                  <strong style={{ color: '#E4E4E7', fontWeight: 700 }}>{CATEGORY_LABELS[chip.cat]}:</strong>
                  <span style={{ color: '#86EFAC' }}>{formatEur(chip.value)}</span>
                </span>
              ))
            ) : (
              <span>Zatiaľ žiadne kusy na sklade</span>
            )}
          </div>
        </div>
      </section>

      {/* 2. Pridanie položky */}
      <form
        onSubmit={handleCreate}
        style={{
          backgroundColor: CARD_BG,
          border: BORDER_STYLE,
          borderRadius: '14px',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 700 }}>
          <Package size={16} />
          Pridať merch položku
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '8px' }}>
          <div>
            <label htmlFor="merch-title" style={LABEL_STYLE}>Názov</label>
            <input
              id="merch-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="napr. Tričko Paradox"
              style={FIELD_STYLE}
            />
          </div>
          <div>
            <label htmlFor="merch-category" style={LABEL_STYLE}>Kategória</label>
            <select
              id="merch-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as MerchCategory)}
              style={FIELD_STYLE}
            >
              {(Object.keys(CATEGORY_LABELS) as MerchCategory[]).map((k) => (
                <option key={k} value={k}>
                  {CATEGORY_SINGULAR[k]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))', gap: '8px' }}>
          <div>
            <label htmlFor="merch-variant" style={LABEL_STYLE}>Veľkosť</label>
            <input
              id="merch-variant"
              value={variant}
              onChange={(e) => setVariant(e.target.value)}
              placeholder="L"
              style={FIELD_STYLE}
            />
          </div>
          <div>
            <label htmlFor="merch-stock" style={LABEL_STYLE}>Počet kusov</label>
            <input
              id="merch-stock"
              type="number"
              min={0}
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
              style={FIELD_STYLE}
            />
          </div>
          <div>
            <label htmlFor="merch-min" style={LABEL_STYLE}>Min. stav</label>
            <input
              id="merch-min"
              type="number"
              min={0}
              value={minStock}
              onChange={(e) => setMinStock(e.target.value)}
              style={FIELD_STYLE}
            />
          </div>
          <div>
            <label htmlFor="merch-price" style={LABEL_STYLE}>Cena (€ / ks)</label>
            <input
              id="merch-price"
              value={priceEur}
              onChange={(e) => setPriceEur(e.target.value)}
              placeholder="12,00"
              style={FIELD_STYLE}
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          style={{ padding: '10px', borderRadius: '10px', border: 'none', backgroundColor: '#DC2626', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
        >
          {saving ? 'Ukladám...' : 'Uložiť do skladu'}
        </button>
      </form>

      {/* 3. Vyhľadávanie a jednotlivé položky */}
      <div style={{ position: 'relative' }}>
        <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Hľadať tričko, CD, veľkosť..."
          style={{ width: '100%', boxSizing: 'border-box', backgroundColor: ELEVATED_BG, border: BORDER_STYLE, borderRadius: '10px', padding: '9px 12px 9px 34px', color: '#fff' }}
        />
      </div>

      {error && <div style={{ color: '#FCA5A5', fontSize: '13px' }}>{error}</div>}

      {loading ? (
        <div style={{ color: 'var(--text-secondary)' }}>Načítavam sklad...</div>
      ) : filteredItems.length === 0 ? (
        <div style={{ color: 'var(--text-secondary)', fontSize: '13px', padding: '8px 2px' }}>
          Žiadne položky pre zvolený filter.
        </div>
      ) : (
        filteredItems.map((item) => {
          const isLow = item.stock_qty <= item.min_stock
          const isConfirming = confirmDeleteId === item.id
          const isEditing = editingId === item.id && editDraft !== null
          const unitPrice = Number(item.price_eur) || 0
          const rowTotal = unitPrice * (Number(item.stock_qty) || 0)

          return (
            <div
              key={item.id}
              style={{
                backgroundColor: CARD_BG,
                border: `1px solid ${isLow ? 'rgba(239,68,68,0.42)' : 'rgba(255,255,255,0.14)'}`,
                borderLeft: `4px solid ${isLow ? '#EF4444' : CATEGORY_COLORS[item.category]}`,
                borderRadius: '12px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, fontSize: '15px' }}>{item.title}</span>
                    {item.variant && (
                      <span style={{ fontSize: '11px', padding: '2px 7px', borderRadius: '999px', backgroundColor: ELEVATED_BG, border: BORDER_STYLE }}>
                        {item.variant}
                      </span>
                    )}
                    {isLow && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '11px', color: '#FCA5A5', fontWeight: 700 }}>
                        <AlertTriangle size={12} /> Nízky stav
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '6px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                    <span>
                      {CATEGORY_SINGULAR[item.category]} · {formatEur(unitPrice)}/ks · spolu{' '}
                      <strong style={{ color: '#86EFAC' }}>{formatEur(rowTotal)}</strong>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#FDE68A', fontWeight: 700 }}>
                      <User size={11} /> {getAuthor(item.updated_by)}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                  <button
                    type="button"
                    disabled={busyId === item.id || item.stock_qty <= 0}
                    onClick={() => void handleAdjust(item, -1)}
                    style={{ width: '32px', height: '32px', borderRadius: '8px', border: BORDER_STYLE, backgroundColor: ELEVATED_BG, color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
                  >
                    <Minus size={14} />
                  </button>
                  <span style={{ minWidth: '34px', textAlign: 'center', fontWeight: 900, fontSize: '16px', color: isLow ? '#EF4444' : '#22C55E' }}>
                    {item.stock_qty}
                  </span>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleAdjust(item, 1)}
                    style={{ width: '32px', height: '32px', borderRadius: '8px', border: BORDER_STYLE, backgroundColor: ELEVATED_BG, color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
                  >
                    <Plus size={14} />
                  </button>

                  <button
                    type="button"
                    aria-label="Upraviť položku"
                    disabled={busyId === item.id}
                    onClick={() => (isEditing ? cancelEdit() : startEdit(item))}
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      border: isEditing ? '1px solid #FDE68A' : BORDER_STYLE,
                      backgroundColor: isEditing ? 'rgba(253,230,138,0.16)' : ELEVATED_BG,
                      color: isEditing ? '#FDE68A' : '#fff',
                      display: 'grid',
                      placeItems: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <Pencil size={14} />
                  </button>

                  {isConfirming ? (
                    <>
                      <button type="button" onClick={() => void handleDelete(item.id)} style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid #EF4444', backgroundColor: 'rgba(220,38,38,0.28)', color: '#FCA5A5', display: 'grid', placeItems: 'center' }}>
                        <Check size={14} />
                      </button>
                      <button type="button" onClick={() => setConfirmDeleteId(null)} style={{ width: '32px', height: '32px', borderRadius: '8px', border: BORDER_STYLE, backgroundColor: ELEVATED_BG, color: '#fff', display: 'grid', placeItems: 'center' }}>
                        <X size={14} />
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setConfirmDeleteId(item.id)} style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid rgba(239,68,68,0.35)', backgroundColor: 'rgba(239,68,68,0.12)', color: '#FCA5A5', display: 'grid', placeItems: 'center' }}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              {isEditing && editDraft && (
                <div
                  style={{
                    backgroundColor: ELEVATED_BG,
                    border: BORDER_STYLE,
                    borderRadius: '10px',
                    padding: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={LABEL_STYLE}>Názov</label>
                      <input
                        value={editDraft.title}
                        onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                        style={FIELD_STYLE}
                      />
                    </div>
                    <div>
                      <label style={LABEL_STYLE}>Kategória</label>
                      <select
                        value={editDraft.category}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, category: e.target.value as MerchCategory })
                        }
                        style={FIELD_STYLE}
                      >
                        {(Object.keys(CATEGORY_LABELS) as MerchCategory[]).map((k) => (
                          <option key={k} value={k}>
                            {CATEGORY_SINGULAR[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))', gap: '8px' }}>
                    <div>
                      <label style={LABEL_STYLE}>Veľkosť</label>
                      <input
                        value={editDraft.variant}
                        onChange={(e) => setEditDraft({ ...editDraft, variant: e.target.value })}
                        placeholder="L"
                        style={FIELD_STYLE}
                      />
                    </div>
                    <div>
                      <label style={LABEL_STYLE}>Počet kusov</label>
                      <input
                        type="number"
                        min={0}
                        value={editDraft.stockQty}
                        onChange={(e) => setEditDraft({ ...editDraft, stockQty: e.target.value })}
                        style={FIELD_STYLE}
                      />
                    </div>
                    <div>
                      <label style={LABEL_STYLE}>Min. stav</label>
                      <input
                        type="number"
                        min={0}
                        value={editDraft.minStock}
                        onChange={(e) => setEditDraft({ ...editDraft, minStock: e.target.value })}
                        style={FIELD_STYLE}
                      />
                    </div>
                    <div>
                      <label style={LABEL_STYLE}>Cena (€ / ks)</label>
                      <input
                        value={editDraft.priceEur}
                        onChange={(e) => setEditDraft({ ...editDraft, priceEur: e.target.value })}
                        style={FIELD_STYLE}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '8px',
                        border: BORDER_STYLE,
                        backgroundColor: CARD_BG,
                        color: '#fff',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Zrušiť
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id || !editDraft.title.trim()}
                      onClick={() => void handleSaveEdit(item)}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: '#22C55E',
                        color: '#0A0A0C',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Uložiť zmeny
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}

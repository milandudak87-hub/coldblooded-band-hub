import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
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
  tank: '#DC2626',
  cd: '#F87171',
  pin: '#A1A1AA',
  pick: '#991B1B',
  keychain: '#D4D4D8',
  other: '#71717A',
}

const CARD_BG = 'var(--bg-card, rgba(16, 16, 20, 0.96))'
const ELEVATED_BG = 'var(--bg-elevated, rgba(24, 24, 29, 0.98))'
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
  padding: '10px',
  color: '#fff',
  fontSize: '14px',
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

  const [createOpen, setCreateOpen] = useState(false)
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
      .slice(0, 3)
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
      setCreateOpen(false)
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
    setConfirmDeleteId(null)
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
      cancelEdit()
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
      cancelEdit()
    }
    setBusyId(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '14px' }}>
      {/* 1. Kategórie + 2-riadkový grafický prehľad */}
      <section
        style={{
          background:
            'linear-gradient(160deg, rgba(153, 27, 27, 0.25) 0%, rgba(16, 16, 20, 0.98) 62%)',
          border: BORDER_STYLE,
          borderRadius: '14px',
          padding: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            style={{
              minHeight: '34px',
              padding: '6px 11px',
              borderRadius: '999px',
              border: categoryFilter === 'all' ? '1px solid #EF4444' : BORDER_STYLE,
              backgroundColor: categoryFilter === 'all' ? 'rgba(220,38,38,0.28)' : ELEVATED_BG,
              color: '#fff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              fontVariantNumeric: 'tabular-nums',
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
                  minHeight: '34px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 11px',
                  borderRadius: '999px',
                  border: active ? '1px solid #EF4444' : BORDER_STYLE,
                  backgroundColor: active ? 'rgba(220,38,38,0.28)' : ELEVATED_BG,
                  color: '#fff',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span
                  style={{
                    width: '6px',
                    height: '6px',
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
              minHeight: '34px',
              padding: '6px 11px',
              borderRadius: '999px',
              border: '1px solid rgba(239,68,68,0.5)',
              backgroundColor: onlyLowStock ? 'rgba(220,38,38,0.34)' : ELEVATED_BG,
              color: '#FCA5A5',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            Nízky · {summary.lowCount}
          </button>
        </div>

        {/* Riadok 1: hodnota + kusy + nízky stav | Riadok 2: stacked bar + top kategórie */}
        <div
          style={{
            backgroundColor: ELEVATED_BG,
            border: BORDER_STYLE,
            borderRadius: '11px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '7px',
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
              <span style={{ fontSize: '11px', color: '#A1A1AA', fontWeight: 700, whiteSpace: 'nowrap' }}>
                {activeBreakdown.label}
              </span>
              <span
                style={{
                  fontSize: '19px',
                  fontWeight: 900,
                  color: '#34D399',
                  whiteSpace: 'nowrap',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatEur(activeBreakdown.value)}
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '11.5px',
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <span style={{ color: '#F4F4F5', fontWeight: 700 }}>{activeBreakdown.pieces} ks</span>
              {categoryFilter !== 'all' && (
                <span style={{ color: '#A1A1AA' }}>
                  {activeBreakdown.sharePct}% z {formatEur(summary.totalValue)}
                </span>
              )}
              <span style={{ color: activeBreakdown.low > 0 ? '#FCA5A5' : '#A1A1AA', fontWeight: 700 }}>
                {activeBreakdown.low} nízky
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            {summary.totalValue > 0 && (
              <div
                aria-hidden="true"
                style={{
                  display: 'flex',
                  flex: '1 1 90px',
                  minWidth: '72px',
                  height: '6px',
                  borderRadius: '999px',
                  overflow: 'hidden',
                  backgroundColor: 'rgba(255,255,255,0.08)',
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

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                overflowX: 'auto',
                fontSize: '11px',
                color: '#A1A1AA',
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {topValueChips.length > 0 ? (
                topValueChips.map((chip, idx) => (
                  <span key={chip.cat}>
                    {idx > 0 && <span style={{ opacity: 0.45, marginRight: '6px' }}>·</span>}
                    <strong style={{ color: '#E4E4E7', fontWeight: 700 }}>{CATEGORY_LABELS[chip.cat]}:</strong>{' '}
                    <span style={{ color: '#D4D4D8' }}>{formatEur(chip.value)}</span>
                  </span>
                ))
              ) : (
                <span>Zatiaľ žiadne kusy na sklade</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Vyhľadávanie + zbaliteľné pridanie položky */}
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#A1A1AA',
            }}
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Hľadať tričko, CD, veľkosť..."
            style={{
              width: '100%',
              boxSizing: 'border-box',
              backgroundColor: ELEVATED_BG,
              border: BORDER_STYLE,
              borderRadius: '10px',
              padding: '10px 12px 10px 34px',
              color: '#fff',
              fontSize: '14px',
            }}
          />
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen((v) => !v)}
          style={{
            flexShrink: 0,
            minHeight: '40px',
            padding: '0 12px',
            borderRadius: '10px',
            border: '1px solid rgba(239,68,68,0.55)',
            backgroundColor: createOpen ? 'rgba(220,38,38,0.28)' : ELEVATED_BG,
            color: '#fff',
            fontSize: '12.5px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          <Package size={15} color="#EF4444" />
          Pridať
          {createOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {createOpen && (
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
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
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

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' }}>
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
                inputMode="numeric"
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
                inputMode="numeric"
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
                inputMode="decimal"
                value={priceEur}
                onChange={(e) => setPriceEur(e.target.value)}
                placeholder="12,00"
                style={FIELD_STYLE}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving || !title.trim()}
            style={{
              minHeight: '42px',
              padding: '10px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#DC2626',
              color: '#fff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {saving ? 'Ukladám...' : 'Uložiť do skladu'}
          </button>
        </form>
      )}

      {error && <div style={{ color: '#FCA5A5', fontSize: '13px' }}>{error}</div>}

      {/* 3. Položky */}
      {loading ? (
        <div style={{ color: '#A1A1AA' }}>Načítavam sklad...</div>
      ) : filteredItems.length === 0 ? (
        <div style={{ color: '#A1A1AA', fontSize: '13px', padding: '8px 2px' }}>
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
                border: `1px solid ${isLow ? 'rgba(239,68,68,0.45)' : 'rgba(255,255,255,0.14)'}`,
                borderLeft: `4px solid ${isLow ? '#EF4444' : CATEGORY_COLORS[item.category]}`,
                borderRadius: '12px',
                padding: '12px',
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
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ minWidth: '170px', flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, fontSize: '15px', color: '#FAFAFA' }}>{item.title}</span>
                    {item.variant && (
                      <span
                        style={{
                          fontSize: '11px',
                          padding: '2px 7px',
                          borderRadius: '999px',
                          backgroundColor: ELEVATED_BG,
                          border: BORDER_STYLE,
                          color: '#E4E4E7',
                        }}
                      >
                        {item.variant}
                      </span>
                    )}
                    {isLow && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          fontSize: '11px',
                          color: '#FCA5A5',
                          fontWeight: 700,
                        }}
                      >
                        <AlertTriangle size={12} /> Nízky stav
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                      marginTop: '6px',
                      fontSize: '12px',
                      color: '#A1A1AA',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    <span>
                      {CATEGORY_SINGULAR[item.category]} · {formatEur(unitPrice)}/ks · spolu{' '}
                      <strong style={{ color: '#34D399' }}>{formatEur(rowTotal)}</strong>
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        color: '#FDE68A',
                        fontWeight: 600,
                      }}
                    >
                      <User size={11} /> {getAuthor(item.updated_by)}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      aria-label="Znížiť počet kusov"
                      disabled={busyId === item.id || item.stock_qty <= 0}
                      onClick={() => void handleAdjust(item, -1)}
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '9px',
                        border: BORDER_STYLE,
                        backgroundColor: ELEVATED_BG,
                        color: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Minus size={15} />
                    </button>
                    <span
                      style={{
                        minWidth: '34px',
                        textAlign: 'center',
                        fontWeight: 900,
                        fontSize: '16px',
                        color: isLow ? '#EF4444' : '#F4F4F5',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {item.stock_qty}
                    </span>
                    <button
                      type="button"
                      aria-label="Zvýšiť počet kusov"
                      disabled={busyId === item.id}
                      onClick={() => void handleAdjust(item, 1)}
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '9px',
                        border: BORDER_STYLE,
                        backgroundColor: ELEVATED_BG,
                        color: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Plus size={15} />
                    </button>
                  </div>

                  <button
                    type="button"
                    aria-label="Upraviť položku"
                    disabled={busyId === item.id}
                    onClick={() => (isEditing ? cancelEdit() : startEdit(item))}
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '9px',
                      border: isEditing ? '1px solid #FDE68A' : BORDER_STYLE,
                      backgroundColor: isEditing ? 'rgba(253,230,138,0.16)' : ELEVATED_BG,
                      color: isEditing ? '#FDE68A' : '#E4E4E7',
                      display: 'grid',
                      placeItems: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <Pencil size={15} />
                  </button>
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
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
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

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' }}>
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
                        inputMode="numeric"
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
                        inputMode="numeric"
                        min={0}
                        value={editDraft.minStock}
                        onChange={(e) => setEditDraft({ ...editDraft, minStock: e.target.value })}
                        style={FIELD_STYLE}
                      />
                    </div>
                    <div>
                      <label style={LABEL_STYLE}>Cena (€ / ks)</label>
                      <input
                        inputMode="decimal"
                        value={editDraft.priceEur}
                        onChange={(e) => setEditDraft({ ...editDraft, priceEur: e.target.value })}
                        style={FIELD_STYLE}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                      marginTop: '2px',
                    }}
                  >
                    {isConfirming ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          style={{
                            minHeight: '34px',
                            padding: '0 10px',
                            borderRadius: '8px',
                            border: '1px solid #EF4444',
                            backgroundColor: 'rgba(220,38,38,0.32)',
                            color: '#FCA5A5',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Check size={14} /> Potvrdiť zmazanie
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          style={{
                            minHeight: '34px',
                            padding: '0 8px',
                            borderRadius: '8px',
                            border: BORDER_STYLE,
                            backgroundColor: CARD_BG,
                            color: '#fff',
                            fontSize: '12px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        style={{
                          minHeight: '34px',
                          padding: '0 10px',
                          borderRadius: '8px',
                          border: '1px solid rgba(239,68,68,0.4)',
                          backgroundColor: 'rgba(239,68,68,0.12)',
                          color: '#FCA5A5',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                        }}
                      >
                        <Trash2 size={14} /> Vymazať
                      </button>
                    )}

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={cancelEdit}
                        style={{
                          minHeight: '34px',
                          padding: '0 12px',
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
                          minHeight: '34px',
                          padding: '0 14px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: '#DC2626',
                          color: '#fff',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Uložiť zmeny
                      </button>
                    </div>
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

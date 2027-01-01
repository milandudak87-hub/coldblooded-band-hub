import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  Check,
  Minus,
  Package,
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

type ProfileRow = Profile & {
  display_name?: string | null
}

const CATEGORY_LABELS: Record<MerchCategory, string> = {
  tshirt: 'Tričko',
  tank: 'Tielko',
  cd: 'CD',
  pin: 'Odznak',
  pick: 'Brnkátko',
  keychain: 'Kľúčenka',
  other: 'Iné',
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

  const summary = useMemo(() => {
    let totalPieces = 0
    let lowCount = 0
    let totalValue = 0

    for (const item of items) {
      const qty = Number(item.stock_qty) || 0
      const min = Number(item.min_stock) || 0
      const price = Number(item.price_eur) || 0
      totalPieces += qty
      totalValue += qty * price
      if (qty <= min) lowCount += 1
    }
    return { totalPieces, lowCount, totalValue }
  }, [items])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (onlyLowStock && item.stock_qty > item.min_stock) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.variant.toLowerCase().includes(q) ||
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

  const handleDelete = async (id: string) => {
    setBusyId(id)
    setError(null)
    const { error: dErr } = await supabase.from('merch_items').delete().eq('id', id)
    if (dErr) {
      setError(`Vymazanie zlyhalo: ${dErr.message}`)
    } else {
      setItems((prev) => prev.filter((row) => row.id !== id))
      setConfirmDeleteId(null)
    }
    setBusyId(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '16px' }}>
      {/* Súhrn skladu */}
      <div
        style={{
          backgroundColor: CARD_BG,
          border: BORDER_STYLE,
          borderRadius: '14px',
          padding: '14px',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '8px',
        }}
      >
        <div style={{ backgroundColor: ELEVATED_BG, borderRadius: '10px', padding: '10px', border: BORDER_STYLE }}>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Kusov spolu</div>
          <div style={{ fontSize: '20px', fontWeight: 800 }}>{summary.totalPieces}</div>
        </div>
        <div style={{ backgroundColor: ELEVATED_BG, borderRadius: '10px', padding: '10px', border: BORDER_STYLE }}>
          <div style={{ fontSize: '11px', color: '#FCA5A5' }}>Nízky stav</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: summary.lowCount > 0 ? '#EF4444' : '#22C55E' }}>
            {summary.lowCount}
          </div>
        </div>
        <div style={{ backgroundColor: ELEVATED_BG, borderRadius: '10px', padding: '10px', border: BORDER_STYLE }}>
          <div style={{ fontSize: '11px', color: '#86EFAC' }}>Hodnota</div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: '#22C55E' }}>
            {formatEur(summary.totalValue)}
          </div>
        </div>
      </div>

      {/* Pridanie položky */}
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
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
          <div>
            <label htmlFor="merch-variant" style={LABEL_STYLE}>Veľkosť / verzia</label>
            <input
              id="merch-variant"
              value={variant}
              onChange={(e) => setVariant(e.target.value)}
              placeholder="L, digipack"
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

      {/* Filtre */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Hľadať tričko, CD, veľkosť..."
            style={{ width: '100%', boxSizing: 'border-box', backgroundColor: ELEVATED_BG, border: BORDER_STYLE, borderRadius: '10px', padding: '9px 12px 9px 34px', color: '#fff' }}
          />
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            style={{ padding: '5px 10px', borderRadius: '999px', border: BORDER_STYLE, backgroundColor: categoryFilter === 'all' ? 'rgba(255,255,255,0.18)' : ELEVATED_BG, color: '#fff', fontSize: '12px', fontWeight: 700 }}
          >
            Všetko
          </button>
          {(Object.keys(CATEGORY_LABELS) as MerchCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              style={{ padding: '5px 10px', borderRadius: '999px', border: BORDER_STYLE, backgroundColor: categoryFilter === cat ? 'rgba(255,255,255,0.18)' : ELEVATED_BG, color: '#fff', fontSize: '12px', fontWeight: 700 }}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOnlyLowStock((v) => !v)}
            style={{ padding: '5px 10px', borderRadius: '999px', border: '1px solid rgba(239,68,68,0.45)', backgroundColor: onlyLowStock ? 'rgba(239,68,68,0.25)' : ELEVATED_BG, color: '#FCA5A5', fontSize: '12px', fontWeight: 700 }}
          >
            Len nízky stav
          </button>
        </div>
      </div>

      {error && <div style={{ color: '#FCA5A5', fontSize: '13px' }}>{error}</div>}

      {/* Položky */}
      {loading ? (
        <div style={{ color: 'var(--text-secondary)' }}>Načítavam sklad...</div>
      ) : (
        filteredItems.map((item) => {
          const isLow = item.stock_qty <= item.min_stock
          const isConfirming = confirmDeleteId === item.id

          return (
            <div
              key={item.id}
              style={{
                backgroundColor: CARD_BG,
                border: `1px solid ${isLow ? 'rgba(239,68,68,0.42)' : 'rgba(255,255,255,0.14)'}`,
                borderLeft: `4px solid ${isLow ? '#EF4444' : '#22C55E'}`,
                borderRadius: '12px',
                padding: '12px 14px',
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
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  <span>{CATEGORY_LABELS[item.category]} · {formatEur(Number(item.price_eur) || 0)}</span>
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
          )
        })
      )}
    </div>
  )
}

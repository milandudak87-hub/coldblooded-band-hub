import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Search,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Profile } from '../types'

interface BandFinancesProps {
  currentUserId: string
}

type TransactionType = 'income' | 'expense'
type FilterType = 'all' | TransactionType

interface BandTransaction {
  id: string
  user_id: string
  type: TransactionType
  amount: number | string
  note: string
  created_at: string
}

type ProfileRow = Profile & {
  display_name?: string | null
}

const CARD_BG = 'var(--bg-card, rgba(20, 20, 23, 0.92))'
const ELEVATED_BG = 'var(--bg-elevated, rgba(24, 24, 28, 0.96))'
const BORDER_STYLE = '1px solid var(--border-subtle, rgba(255, 255, 255, 0.14))'

function formatEur(value: number): string {
  return value.toLocaleString('sk-SK', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatDateTime(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return isoDate
  return date.toLocaleString('sk-SK', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function BandFinances({ currentUserId }: BandFinancesProps) {
  const [transactions, setTransactions] = useState<BandTransaction[]>([])
  const [profiles, setProfiles] = useState<Record<string, ProfileRow>>({})
  const [type, setType] = useState<TransactionType>('income')
  const [filter, setFilter] = useState<FilterType>('all')
  const [search, setSearch] = useState('')
  const [amountInput, setAmountInput] = useState('')
  const [noteInput, setNoteInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    const loadData = async () => {
      setLoading(true)
      setError(null)

      const [{ data: profileRows, error: pErr }, { data: txRows, error: tErr }] =
        await Promise.all([
          supabase.from('profiles').select('id, full_name, display_name, role'),
          supabase
            .from('band_transactions')
            .select('id, user_id, type, amount, note, created_at')
            .order('created_at', { ascending: false }),
        ])

      if (!active) return

      if (pErr || tErr) {
        const parts = [
          pErr ? `profiles (${pErr.code ?? 'err'}): ${pErr.message}` : null,
          tErr ? `band_transactions (${tErr.code ?? 'err'}): ${tErr.message}` : null,
        ].filter(Boolean)
        setError(`Nepodarilo sa načítať financie — ${parts.join(' | ')}`)
      }

      if (profileRows) {
        const map: Record<string, ProfileRow> = {}
        for (const p of profileRows as ProfileRow[]) {
          map[p.id] = p
        }
        setProfiles(map)
      }

      if (txRows) {
        setTransactions(txRows as BandTransaction[])
      }

      setLoading(false)
    }

    void loadData()

    const channel = supabase
      .channel('band-hub-finances')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'band_transactions' },
        (payload: { new: BandTransaction }) => {
          const newTx = payload.new
          setTransactions((prev) => {
            if (prev.some((t) => t.id === newTx.id)) return prev
            return [newTx, ...prev]
          })
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'band_transactions' },
        (payload: { old: { id?: string } }) => {
          const deletedId = payload.old?.id
          if (!deletedId) return
          setTransactions((prev) => prev.filter((t) => t.id !== deletedId))
        }
      )
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [])

  const getAuthorLabel = (userId: string): string => {
    const sender = profiles[userId]
    const name = sender?.full_name?.trim() || sender?.display_name?.trim()
    if (userId === currentUserId) {
      return name ? `Ty · ${name}` : 'Ty'
    }
    return name || 'Člen kapely'
  }

  const { balance, totalIncome, totalExpense } = useMemo(() => {
    let income = 0
    let expense = 0
    for (const tx of transactions) {
      const val = Math.abs(Number(tx.amount) || 0)
      if (tx.type === 'income') income += val
      else expense += val
    }
    return {
      balance: income - expense,
      totalIncome: income,
      totalExpense: expense,
    }
  }, [transactions])

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase()
    return transactions.filter((tx) => {
      if (filter !== 'all' && tx.type !== filter) return false
      if (!q) return true
      const author = getAuthorLabel(tx.user_id).toLowerCase()
      return tx.note.toLowerCase().includes(q) || author.includes(q)
    })
  }, [transactions, filter, search, profiles, currentUserId])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return

    const normalized = amountInput.replace(',', '.').trim()
    const parsedAmount = Number(normalized)
    const note = noteInput.trim()

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Zadaj platnú sumu väčšiu ako 0.')
      return
    }
    if (!note) {
      setError('Doplň poznámku, na čo bol príjem alebo výber.')
      return
    }

    setSaving(true)
    setError(null)

    const { data, error: insertError } = await supabase
      .from('band_transactions')
      .insert({
        user_id: currentUserId,
        type,
        amount: parsedAmount,
        note,
      })
      .select('id, user_id, type, amount, note, created_at')
      .single()

    if (insertError) {
      setError(
        `Položku sa nepodarilo uložiť (${insertError.code ?? 'err'}): ${insertError.message}`
      )
    } else {
      if (data) {
        const inserted = data as BandTransaction
        setTransactions((prev) =>
          prev.some((t) => t.id === inserted.id) ? prev : [inserted, ...prev]
        )
      }
      setAmountInput('')
      setNoteInput('')
    }

    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    if (deletingId) return
    setDeletingId(id)
    setError(null)

    const { error: deleteError } = await supabase
      .from('band_transactions')
      .delete()
      .eq('id', id)

    if (deleteError) {
      setError(
        `Položku sa nepodarilo vymazať (${deleteError.code ?? 'err'}): ${deleteError.message}`
      )
    } else {
      setTransactions((prev) => prev.filter((t) => t.id !== id))
      setConfirmDeleteId(null)
    }

    setDeletingId(null)
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflowY: 'auto',
        padding: '16px',
        gap: '14px',
      }}
    >
      {/* Súhrn kasy */}
      <div
        style={{
          backgroundColor: CARD_BG,
          border: BORDER_STYLE,
          borderRadius: '14px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            color: 'var(--text-secondary)',
          }}
        >
          <Wallet size={18} />
          <span style={{ fontSize: '13px', fontWeight: 700, textTransform: 'uppercase' }}>
            Kapelná kasa
          </span>
        </div>

        <div
          style={{
            fontSize: '30px',
            fontWeight: 800,
            color: balance > 0 ? '#22C55E' : balance < 0 ? '#EF4444' : '#FFFFFF',
          }}
        >
          {formatEur(balance)}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div
            style={{
              backgroundColor: 'rgba(34, 197, 94, 0.08)',
              borderRadius: '10px',
              padding: '10px 12px',
              border: '1px solid rgba(34, 197, 94, 0.32)',
            }}
          >
            <div style={{ fontSize: '12px', color: '#86EFAC' }}>Príjmy / Vklady</div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: '#22C55E' }}>
              +{formatEur(totalIncome)}
            </div>
          </div>
          <div
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
              borderRadius: '10px',
              padding: '10px 12px',
              border: '1px solid rgba(239, 68, 68, 0.32)',
            }}
          >
            <div style={{ fontSize: '12px', color: '#FCA5A5' }}>Výdavky / Výbery</div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: '#EF4444' }}>
              -{formatEur(totalExpense)}
            </div>
          </div>
        </div>
      </div>

      {/* Formulár */}
      <form
        onSubmit={handleSubmit}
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
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button
            type="button"
            onClick={() => setType('income')}
            style={{
              padding: '10px',
              borderRadius: '10px',
              border: `1px solid ${type === 'income' ? '#22C55E' : 'rgba(255, 255, 255, 0.14)'}`,
              backgroundColor:
                type === 'income' ? 'rgba(34, 197, 94, 0.18)' : ELEVATED_BG,
              color: type === 'income' ? '#86EFAC' : '#FFFFFF',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <ArrowDownLeft size={16} color="#22C55E" />
            Vklad (+)
          </button>

          <button
            type="button"
            onClick={() => setType('expense')}
            style={{
              padding: '10px',
              borderRadius: '10px',
              border: `1px solid ${type === 'expense' ? '#EF4444' : 'rgba(255, 255, 255, 0.14)'}`,
              backgroundColor:
                type === 'expense' ? 'rgba(239, 68, 68, 0.2)' : ELEVATED_BG,
              color: type === 'expense' ? '#FCA5A5' : '#FFFFFF',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <ArrowUpRight size={16} color="#EF4444" />
            Výber (-)
          </button>
        </div>

        <input
          type="text"
          inputMode="decimal"
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
          placeholder="Suma v € (napr. 150 alebo 45.50)"
          style={{
            backgroundColor: ELEVATED_BG,
            border: BORDER_STYLE,
            borderRadius: '10px',
            padding: '11px 12px',
            fontSize: '15px',
            color: '#FFFFFF',
            outline: 'none',
          }}
        />

        <input
          type="text"
          value={noteInput}
          onChange={(e) => setNoteInput(e.target.value)}
          placeholder="Poznámka (napr. záloha na koncert, struny, skúšobňa)"
          style={{
            backgroundColor: ELEVATED_BG,
            border: BORDER_STYLE,
            borderRadius: '10px',
            padding: '11px 12px',
            fontSize: '15px',
            color: '#FFFFFF',
            outline: 'none',
          }}
        />

        <button
          type="submit"
          disabled={saving}
          style={{
            padding: '12px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: type === 'income' ? '#16A34A' : '#DC2626',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '15px',
            cursor: saving ? 'not-allowed' : 'pointer',
            opacity: saving ? 0.6 : 1,
          }}
        >
          {saving
            ? 'Ukladám...'
            : type === 'income'
              ? 'Zapísať vklad'
              : 'Zapísať výber'}
        </button>
      </form>

      {error && (
        <div
          style={{
            backgroundColor: 'rgba(220, 38, 38, 0.16)',
            border: '1px solid #EF4444',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '14px',
            color: '#FFFFFF',
          }}
        >
          {error}
        </div>
      )}

      {/* História a filtre */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-secondary)' }}>
            História pohybov ({filteredTransactions.length})
          </div>

          <div style={{ display: 'flex', gap: '6px' }}>
            {(
              [
                { id: 'all', label: 'Všetko' },
                { id: 'income', label: 'Vklady' },
                { id: 'expense', label: 'Výbery' },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '999px',
                    border: active
                      ? '1px solid rgba(255,255,255,0.45)'
                      : '1px solid rgba(255,255,255,0.14)',
                    backgroundColor: active
                      ? 'rgba(255,255,255,0.16)'
                      : 'rgba(255,255,255,0.04)',
                    color: '#FFFFFF',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>

        <div style={{ position: 'relative' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-secondary)',
            }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrovať podľa poznámky alebo člena..."
            style={{
              width: '100%',
              boxSizing: 'border-box',
              backgroundColor: ELEVATED_BG,
              border: BORDER_STYLE,
              borderRadius: '10px',
              padding: '9px 12px 9px 34px',
              fontSize: '13px',
              color: '#FFFFFF',
              outline: 'none',
            }}
          />
        </div>

        {loading && (
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Načítavam pohyby...</p>
        )}

        {!loading && filteredTransactions.length === 0 && (
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
            Žiadne finančné záznamy pre zvolený filter.
          </p>
        )}

        {filteredTransactions.map((tx) => {
          const isIncome = tx.type === 'income'
          const isMine = tx.user_id === currentUserId
          const author = getAuthorLabel(tx.user_id)
          const amountNum = Math.abs(Number(tx.amount) || 0)
          const isConfirming = confirmDeleteId === tx.id
          const accentColor = isIncome ? '#22C55E' : '#EF4444'

          return (
            <div
              key={tx.id}
              style={{
                backgroundColor: isIncome
                  ? 'rgba(20, 32, 25, 0.92)'
                  : 'rgba(34, 20, 22, 0.92)',
                border: `1px solid ${
                  isIncome ? 'rgba(34, 197, 94, 0.30)' : 'rgba(239, 68, 68, 0.32)'
                }`,
                borderLeft: `4px solid ${accentColor}`,
                borderRadius: '12px',
                padding: '12px 14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: '15px',
                    wordBreak: 'break-word',
                    color: '#FFFFFF',
                  }}
                >
                  {tx.note}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginTop: '6px',
                    flexWrap: 'wrap',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      fontSize: '12px',
                      fontWeight: 800,
                      backgroundColor: isMine
                        ? 'rgba(245, 158, 11, 0.22)'
                        : 'rgba(255, 255, 255, 0.12)',
                      border: isMine
                        ? '1px solid rgba(245, 158, 11, 0.55)'
                        : '1px solid rgba(255, 255, 255, 0.22)',
                      color: isMine ? '#FDE68A' : '#F3F4F6',
                    }}
                  >
                    <User size={12} />
                    {author}
                  </span>

                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {formatDateTime(tx.created_at)}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: '15px',
                    whiteSpace: 'nowrap',
                    color: accentColor,
                  }}
                >
                  {isIncome ? '+' : '-'}
                  {formatEur(amountNum)}
                </div>

                {isConfirming ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <button
                      type="button"
                      disabled={deletingId === tx.id}
                      onClick={() => void handleDelete(tx.id)}
                      title="Potvrdiť vymazanie"
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '8px',
                        border: '1px solid #EF4444',
                        backgroundColor: 'rgba(220, 38, 38, 0.28)',
                        color: '#FCA5A5',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: deletingId === tx.id ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <Check size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      title="Zrušiť"
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '8px',
                        border: BORDER_STYLE,
                        backgroundColor: ELEVATED_BG,
                        color: '#FFFFFF',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(tx.id)}
                    title="Vymazať pohyb"
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '8px',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      backgroundColor: 'rgba(239, 68, 68, 0.12)',
                      color: '#FCA5A5',
                      display: 'grid',
                      placeItems: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

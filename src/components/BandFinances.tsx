import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Profile } from '../types'

interface BandFinancesProps {
  currentUserId: string
}

type TransactionType = 'income' | 'expense'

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
  const [amountInput, setAmountInput] = useState('')
  const [noteInput, setNoteInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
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
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [])

  const { balance, totalIncome, totalExpense } = useMemo(() => {
    let income = 0
    let expense = 0
    for (const tx of transactions) {
      const val = Number(tx.amount) || 0
      if (tx.type === 'income') income += val
      else expense += val
    }
    return {
      balance: income - expense,
      totalIncome: income,
      totalExpense: expense,
    }
  }, [transactions])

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

    const { error: insertError } = await supabase.from('band_transactions').insert({
      user_id: currentUserId,
      type,
      amount: parsedAmount,
      note,
    })

    if (insertError) {
      setError(
        `Položku sa nepodarilo uložiť (${insertError.code ?? 'err'}): ${insertError.message}`
      )
    } else {
      setAmountInput('')
      setNoteInput('')
    }

    setSaving(false)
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
            color: balance >= 0 ? '#FFFFFF' : 'var(--accent-red)',
          }}
        >
          {formatEur(balance)}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div
            style={{
              backgroundColor: ELEVATED_BG,
              borderRadius: '10px',
              padding: '10px 12px',
              border: BORDER_STYLE,
            }}
          >
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Príjmy</div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: '#22C55E' }}>
              +{formatEur(totalIncome)}
            </div>
          </div>
          <div
            style={{
              backgroundColor: ELEVATED_BG,
              borderRadius: '10px',
              padding: '10px 12px',
              border: BORDER_STYLE,
            }}
          >
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Výdavky</div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--accent-red)' }}>
              -{formatEur(totalExpense)}
            </div>
          </div>
        </div>
      </div>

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
                type === 'income' ? 'rgba(34, 197, 94, 0.16)' : ELEVATED_BG,
              color: '#FFFFFF',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <ArrowDownLeft size={16} color="#22C55E" />
            Pridať
          </button>

          <button
            type="button"
            onClick={() => setType('expense')}
            style={{
              padding: '10px',
              borderRadius: '10px',
              border: `1px solid ${type === 'expense' ? 'var(--accent-red)' : 'rgba(255, 255, 255, 0.14)'}`,
              backgroundColor:
                type === 'expense' ? 'rgba(220, 38, 38, 0.18)' : ELEVATED_BG,
              color: '#FFFFFF',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <ArrowUpRight size={16} color="var(--accent-red)" />
            Vybrať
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
            backgroundColor: type === 'income' ? '#16A34A' : 'var(--accent-red)',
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
              ? 'Zapísať príjem'
              : 'Zapísať výber'}
        </button>
      </form>

      {error && (
        <div
          style={{
            backgroundColor: 'rgba(220, 38, 38, 0.16)',
            border: '1px solid var(--accent-red)',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '14px',
            color: '#FFFFFF',
          }}
        >
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-secondary)' }}>
          História pohybov
        </div>

        {loading && (
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Načítavam pohyby...</p>
        )}

        {!loading && transactions.length === 0 && (
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
            Zatiaľ žiadne finančné záznamy.
          </p>
        )}

        {transactions.map((tx) => {
          const isIncome = tx.type === 'income'
          const sender = profiles[tx.user_id]
          const author =
            tx.user_id === currentUserId
              ? 'Ty'
              : sender?.full_name || sender?.display_name || 'Člen kapely'
          const amountNum = Number(tx.amount) || 0

          return (
            <div
              key={tx.id}
              style={{
                backgroundColor: CARD_BG,
                border: BORDER_STYLE,
                borderRadius: '12px',
                padding: '12px 14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '15px', wordBreak: 'break-word' }}>
                  {tx.note}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {author} · {formatDateTime(tx.created_at)}
                </div>
              </div>

              <div
                style={{
                  fontWeight: 800,
                  fontSize: '15px',
                  whiteSpace: 'nowrap',
                  color: isIncome ? '#22C55E' : 'var(--accent-red)',
                }}
              >
                {isIncome ? '+' : '-'}
                {formatEur(amountNum)}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

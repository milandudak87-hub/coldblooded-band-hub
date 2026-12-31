import { useEffect, useMemo, useState } from 'react'
import { Check, Lock, RotateCcw } from 'lucide-react'
import { supabase } from '../lib/supabase'

interface BandRentProps {
  currentUserId: string
}

type MemberKey = 'mino' | 'michal' | 'misko'

interface RentRow {
  id: string
  year: number
  month: number
  member_key: MemberKey
  member_name: string
  amount: number
  due_day: number
  paid: boolean
  paid_at: string | null
}

const ADMIN_USER_ID = 'ef147703-7091-4d10-91db-36f7d837e4e6'

const MEMBERS: Array<{
  key: MemberKey
  name: string
  color: string
  defaultDueDay: number
  defaultAmount: number
}> = [
  { key: 'mino', name: 'Miňo (gitara)', color: '#FB7185', defaultDueDay: 28, defaultAmount: 0 },
  { key: 'michal', name: 'Michal (gitara)', color: '#38BDF8', defaultDueDay: 29, defaultAmount: 0 },
  { key: 'misko', name: 'Miško (bicie)', color: '#F59E0B', defaultDueDay: 30, defaultAmount: 0 },
]

const MONTH_NAMES = [
  'Január',
  'Február',
  'Marec',
  'Apríl',
  'Máj',
  'Jún',
  'Júl',
  'August',
  'September',
  'Október',
  'November',
  'December',
]

function clampDueDay(year: number, month: number, day: number): number {
  const maxDay = new Date(year, month, 0).getDate()
  return Math.max(1, Math.min(day, maxDay))
}

function formatDueDate(year: number, month: number, day: number): string {
  const safeDay = clampDueDay(year, month, day)
  return `${String(safeDay).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`
}

export function BandRent({ currentUserId }: BandRentProps) {
  const isAdmin = currentUserId === ADMIN_USER_ID
  const currentYear = new Date().getFullYear()

  const [year, setYear] = useState<number>(currentYear)
  const [rows, setRows] = useState<RentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)

  const yearOptions = useMemo(
    () => [currentYear - 1, currentYear, currentYear + 1, currentYear + 2],
    [currentYear]
  )

  const loadYearRows = async (targetYear: number) => {
    setLoading(true)
    setErrorText(null)

    const { data, error } = await supabase
      .from('band_rent_payments')
      .select('id, year, month, member_key, member_name, amount, due_day, paid, paid_at')
      .eq('year', targetYear)
      .order('month', { ascending: true })

    if (error) {
      setErrorText(error.message)
      setLoading(false)
      return
    }

    const existing = (data ?? []) as RentRow[]

    if (existing.length === 0 && isAdmin) {
      const seedPayload = []
      for (let month = 1; month <= 12; month += 1) {
        for (const member of MEMBERS) {
          seedPayload.push({
            year: targetYear,
            month,
            member_key: member.key,
            member_name: member.name,
            amount: member.defaultAmount,
            due_day: clampDueDay(targetYear, month, member.defaultDueDay),
            paid: false,
            paid_at: null,
            updated_by: currentUserId,
          })
        }
      }

      const { error: insertError } = await supabase
        .from('band_rent_payments')
        .upsert(seedPayload, { onConflict: 'year,month,member_key' })

      if (insertError) {
        setErrorText(insertError.message)
        setLoading(false)
        return
      }

      const { data: seeded } = await supabase
        .from('band_rent_payments')
        .select('id, year, month, member_key, member_name, amount, due_day, paid, paid_at')
        .eq('year', targetYear)
        .order('month', { ascending: true })

      setRows((seeded ?? []) as RentRow[])
      setLoading(false)
      return
    }

    setRows(existing)
    setLoading(false)
  }

  useEffect(() => {
    loadYearRows(year)

    const channel = supabase
      .channel(`band-rent-${year}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'band_rent_payments',
          filter: `year=eq.${year}`,
        },
        () => {
          loadYearRows(year)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, isAdmin])

  const rowMap = useMemo(() => {
    const map = new Map<string, RentRow>()
    for (const r of rows) {
      map.set(`${r.month}-${r.member_key}`, r)
    }
    return map
  }, [rows])

  const stats = useMemo(() => {
    let totalSlots = 0
    let paidSlots = 0
    let paidAmount = 0
    let totalAmount = 0

    for (let month = 1; month <= 12; month += 1) {
      for (const m of MEMBERS) {
        totalSlots += 1
        const r = rowMap.get(`${month}-${m.key}`)
        const amt = Number(r?.amount ?? m.defaultAmount) || 0
        totalAmount += amt
        if (r?.paid) {
          paidSlots += 1
          paidAmount += amt
        }
      }
    }
    return { totalSlots, paidSlots, paidAmount, totalAmount }
  }, [rowMap])

  const upsertRow = async (
    month: number,
    memberKey: MemberKey,
    patch: Partial<Pick<RentRow, 'paid' | 'paid_at' | 'due_day' | 'amount'>>
  ) => {
    if (!isAdmin) return
    const key = `${month}-${memberKey}`
    setSavingKey(key)
    setErrorText(null)

    const memberMeta = MEMBERS.find((m) => m.key === memberKey)!
    const current = rowMap.get(key)

    const nextPaid = patch.paid !== undefined ? patch.paid : (current?.paid ?? false)
    const nextDueDay = clampDueDay(
      year,
      month,
      patch.due_day !== undefined ? patch.due_day : (current?.due_day ?? memberMeta.defaultDueDay)
    )
    const nextAmount =
      patch.amount !== undefined ? patch.amount : Number(current?.amount ?? memberMeta.defaultAmount)

    const payload = {
      year,
      month,
      member_key: memberKey,
      member_name: memberMeta.name,
      due_day: nextDueDay,
      amount: nextAmount,
      paid: nextPaid,
      paid_at: nextPaid ? (current?.paid_at ?? new Date().toISOString()) : null,
      updated_by: currentUserId,
      updated_at: new Date().toISOString(),
    }

    const { data, error } = await supabase
      .from('band_rent_payments')
      .upsert(payload, { onConflict: 'year,month,member_key' })
      .select('id, year, month, member_key, member_name, amount, due_day, paid, paid_at')
      .single()

    if (error) {
      setErrorText(error.message)
    } else if (data) {
      const saved = data as RentRow
      setRows((prev) => {
        const filtered = prev.filter((item) => item.id !== saved.id && !(item.month === month && item.member_key === memberKey))
        return [...filtered, saved]
      })
    }

    setSavingKey(null)
  }

  return (
    <div
      style={{
        height: '100%',
        overflowY: 'auto',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <div
        style={{
          backgroundColor: 'rgba(14, 14, 18, 0.55)',
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
          border: '1px solid rgba(255,255,255,0.14)',
          borderRadius: '16px',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div>
            <div style={{ fontSize: '17px', fontWeight: 800 }}>Nájom – prehľad {year}</div>
            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.75)' }}>
              Zaplatené: <strong>{stats.paidSlots} / {stats.totalSlots}</strong> ·{' '}
              {stats.paidAmount.toFixed(2)} € / {stats.totalAmount.toFixed(2)} €
            </div>
          </div>

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            aria-label="Rok"
            style={{
              backgroundColor: 'rgba(28, 28, 34, 0.9)',
              color: '#FFFFFF',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '10px',
              padding: '8px 12px',
              fontWeight: 700,
            }}
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '12px',
            color: isAdmin ? '#4ADE80' : 'rgba(255,255,255,0.7)',
          }}
        >
          <Lock size={14} />
          {isAdmin
            ? 'Máš plné práva – môžeš zaškrtávať platby, termíny aj sumy.'
            : 'Režim len na čítanie – úpravy má povolené iba správca.'}
        </div>
      </div>

      {errorText && (
        <div
          style={{
            backgroundColor: 'rgba(127, 29, 29, 0.8)',
            border: '1px solid rgba(248, 113, 113, 0.6)',
            borderRadius: '12px',
            padding: '10px 12px',
            fontSize: '13px',
          }}
        >
          {errorText}
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '24px', color: 'rgba(255,255,255,0.75)' }}>
          Načítavam prehľad nájmu...
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {MONTH_NAMES.map((monthName, idx) => {
            const month = idx + 1
            const monthPaidCount = MEMBERS.filter(
              (m) => rowMap.get(`${month}-${m.key}`)?.paid
            ).length

            return (
              <div
                key={month}
                style={{
                  backgroundColor: 'rgba(14, 14, 18, 0.48)',
                  backdropFilter: 'blur(4px)',
                  WebkitBackdropFilter: 'blur(4px)',
                  border: '1px solid rgba(255,255,255,0.13)',
                  borderRadius: '14px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 800, fontSize: '14px' }}>{monthName}</span>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      backgroundColor:
                        monthPaidCount === 3
                          ? 'rgba(34, 197, 94, 0.22)'
                          : 'rgba(255, 255, 255, 0.08)',
                      color: monthPaidCount === 3 ? '#4ADE80' : 'rgba(255,255,255,0.8)',
                    }}
                  >
                    {monthPaidCount}/3 zaplatené
                  </span>
                </div>

                {MEMBERS.map((member) => {
                  const key = `${month}-${member.key}`
                  const row = rowMap.get(key)
                  const paid = Boolean(row?.paid)
                  const dueDay = row?.due_day ?? member.defaultDueDay
                  const amount = Number(row?.amount ?? member.defaultAmount)
                  const busy = savingKey === key

                  return (
                    <div
                      key={member.key}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr auto auto auto',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        backgroundColor: paid
                          ? 'rgba(20, 83, 45, 0.35)'
                          : 'rgba(255, 255, 255, 0.04)',
                        border: `1px solid ${paid ? 'rgba(74, 222, 128, 0.35)' : 'rgba(255,255,255,0.08)'}`,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: member.color }}>
                          {member.name}
                        </div>
                        <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.72)' }}>
                          Termín: {formatDueDate(year, month, dueDay)}
                        </div>
                      </div>

                      {isAdmin ? (
                        <input
                          type="number"
                          min={1}
                          max={31}
                          value={dueDay}
                          disabled={busy}
                          onChange={(e) =>
                            upsertRow(month, member.key, { due_day: Number(e.target.value) })
                          }
                          title="Deň v mesiaci"
                          style={{
                            width: '54px',
                            backgroundColor: 'rgba(15,15,20,0.85)',
                            color: '#FFFFFF',
                            border: '1px solid rgba(255,255,255,0.18)',
                            borderRadius: '8px',
                            padding: '5px 6px',
                            fontSize: '12px',
                            textAlign: 'center',
                          }}
                        />
                      ) : (
                        <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.65)' }}>
                          {dueDay}.
                        </span>
                      )}

                      {isAdmin ? (
                        <input
                          type="number"
                          min={0}
                          step="1"
                          value={amount}
                          disabled={busy}
                          onChange={(e) =>
                            upsertRow(month, member.key, { amount: Number(e.target.value) })
                          }
                          title="Suma (€)"
                          style={{
                            width: '68px',
                            backgroundColor: 'rgba(15,15,20,0.85)',
                            color: '#FFFFFF',
                            border: '1px solid rgba(255,255,255,0.18)',
                            borderRadius: '8px',
                            padding: '5px 6px',
                            fontSize: '12px',
                            textAlign: 'right',
                          }}
                        />
                      ) : (
                        <span style={{ fontSize: '12px', fontWeight: 700, minWidth: '52px', textAlign: 'right' }}>
                          {amount.toFixed(0)} €
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={!isAdmin || busy}
                        onClick={() => upsertRow(month, member.key, { paid: !paid })}
                        aria-label={paid ? 'Označiť ako nezaplatené' : 'Označiť ako zaplatené'}
                        style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '9px',
                          border: paid
                            ? '1px solid rgba(74, 222, 128, 0.7)'
                            : '1px solid rgba(255, 255, 255, 0.22)',
                          backgroundColor: paid
                            ? 'rgba(22, 163, 74, 0.85)'
                            : 'rgba(255, 255, 255, 0.06)',
                          color: '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: isAdmin ? 'pointer' : 'not-allowed',
                          opacity: isAdmin ? 1 : 0.65,
                        }}
                      >
                        {paid ? <Check size={17} /> : <RotateCcw size={14} style={{ opacity: 0.45 }} />}
                      </button>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

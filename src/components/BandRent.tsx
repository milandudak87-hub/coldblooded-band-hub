import { useEffect, useMemo, useState } from 'react'
import { Check, Lock, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react'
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
const MONTHLY_RENT_TOTAL_EUR = 100
const MEMBER_COUNT = 3
const DEFAULT_MEMBER_SHARE = Number((MONTHLY_RENT_TOTAL_EUR / MEMBER_COUNT).toFixed(2))

const MEMBERS: Array<{
  key: MemberKey
  name: string
  shortName: string
  color: string
  defaultDueDay: number
  defaultAmount: number
}> = [
  {
    key: 'mino',
    name: 'Miňo (gitara)',
    shortName: 'Miňo',
    color: '#FB7185',
    defaultDueDay: 28,
    defaultAmount: DEFAULT_MEMBER_SHARE,
  },
  {
    key: 'michal',
    name: 'Michal (gitara)',
    shortName: 'Michal',
    color: '#38BDF8',
    defaultDueDay: 29,
    defaultAmount: DEFAULT_MEMBER_SHARE,
  },
  {
    key: 'misko',
    name: 'Miško (bicie)',
    shortName: 'Miško',
    color: '#F59E0B',
    defaultDueDay: 30,
    defaultAmount: DEFAULT_MEMBER_SHARE,
  },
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

const ORDERED_MONTHS = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]

function clampDueDay(year: number, month: number, day: number): number {
  const maxDay = new Date(year, month, 0).getDate()
  return Math.max(1, Math.min(day, maxDay))
}

function formatDueDate(year: number, month: number, day: number): string {
  const safeDay = clampDueDay(year, month, day)
  return `${String(safeDay).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`
}

function shiftMonthPeriod(
  year: number,
  month: number,
  deltaMonths: number
): { year: number; month: number } {
  const total = year * 12 + (month - 1) + deltaMonths
  const nextYear = Math.floor(total / 12)
  const nextMonth = (total % 12) + 1
  return { year: nextYear, month: nextMonth }
}

export function BandRent({ currentUserId }: BandRentProps) {
  const isAdmin = currentUserId === ADMIN_USER_ID
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1

  const [year, setYear] = useState<number>(currentYear)
  const [rows, setRows] = useState<RentRow[]>([])
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)

  const yearOptions = useMemo(
    () => [currentYear - 1, currentYear, currentYear + 1, currentYear + 2],
    [currentYear]
  )

  const previousPeriod = useMemo(
    () => shiftMonthPeriod(currentYear, currentMonth, -1),
    [currentYear, currentMonth]
  )

  const nextPeriod = useMemo(
    () => shiftMonthPeriod(currentYear, currentMonth, 1),
    [currentYear, currentMonth]
  )

  const quickCheckPeriods = useMemo(() => {
    if (year === currentYear) {
      return [
        { year: previousPeriod.year, month: previousPeriod.month, label: 'Mesiac späť' },
        { year: currentYear, month: currentMonth, label: 'Aktuálny' },
        { year: nextPeriod.year, month: nextPeriod.month, label: '1 mesiac dopredu' },
      ]
    }
    return [
      { year, month: 12, label: 'Koniec roka' },
      { year, month: 11, label: 'Mesiac späť' },
    ]
  }, [year, currentYear, currentMonth, previousPeriod, nextPeriod])

  const loadRowsForView = async (targetYear: number) => {
    setLoading(true)
    setErrorText(null)

    const yearsSet = new Set<number>([targetYear])
    if (targetYear === currentYear) {
      yearsSet.add(previousPeriod.year)
      yearsSet.add(nextPeriod.year)
    }
    const yearsToFetch = Array.from(yearsSet)

    const { data, error } = await supabase
      .from('band_rent_payments')
      .select('id, year, month, member_key, member_name, amount, due_day, paid, paid_at')
      .in('year', yearsToFetch)
      .order('month', { ascending: true })

    if (error) {
      setErrorText(error.message)
      setLoading(false)
      return
    }

    const existing = (data ?? []) as RentRow[]
    const hasTargetYear = existing.some((r) => r.year === targetYear)

    if (!hasTargetYear && isAdmin) {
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
        .in('year', yearsToFetch)
        .order('month', { ascending: true })

      setRows((seeded ?? []) as RentRow[])
      setLoading(false)
      return
    }

    setRows(existing)
    setLoading(false)
  }

  useEffect(() => {
    loadRowsForView(year)

    const channel = supabase
      .channel(`band-rent-${year}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'band_rent_payments' },
        () => {
          loadRowsForView(year)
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
      map.set(`${r.year}-${r.month}-${r.member_key}`, r)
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
        const r = rowMap.get(`${year}-${month}-${m.key}`)
        const amt = Number(r?.amount ?? m.defaultAmount) || 0
        totalAmount += amt
        if (r?.paid) {
          paidSlots += 1
          paidAmount += amt
        }
      }
    }
    return { totalSlots, paidSlots, paidAmount, totalAmount }
  }, [rowMap, year])

  const upsertRow = async (
    targetYear: number,
    month: number,
    memberKey: MemberKey,
    patch: Partial<Pick<RentRow, 'paid' | 'paid_at' | 'due_day' | 'amount'>>
  ) => {
    if (!isAdmin) return
    const key = `${targetYear}-${month}-${memberKey}`
    setSavingKey(key)
    setErrorText(null)

    const memberMeta = MEMBERS.find((m) => m.key === memberKey)!
    const current = rowMap.get(key)

    const nextPaid = patch.paid !== undefined ? patch.paid : (current?.paid ?? false)
    const nextDueDay = clampDueDay(
      targetYear,
      month,
      patch.due_day !== undefined ? patch.due_day : (current?.due_day ?? memberMeta.defaultDueDay)
    )
    const nextAmount =
      patch.amount !== undefined ? patch.amount : Number(current?.amount ?? memberMeta.defaultAmount)

    const payload = {
      year: targetYear,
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
        const filtered = prev.filter(
          (item) =>
            item.id !== saved.id &&
            !(item.year === targetYear && item.month === month && item.member_key === memberKey)
        )
        return [...filtered, saved]
      })
      setAmountDrafts((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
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
          backgroundColor: 'rgba(14, 14, 18, 0.58)',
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
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <div>
            <div style={{ fontSize: '17px', fontWeight: 800 }}>Nájom – prehľad {year}</div>
            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.75)' }}>
              Zaplatené: <strong>{stats.paidSlots} / {stats.totalSlots}</strong> ·{' '}
              {stats.paidAmount.toFixed(2)} € / {stats.totalAmount.toFixed(2)} € · podiel{' '}
              <strong>{DEFAULT_MEMBER_SHARE.toFixed(2)} €</strong>/člen (100 € / 3)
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
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
            gap: '8px',
          }}
        >
          {quickCheckPeriods.map((period) => {
            const unpaidMembers = MEMBERS.filter(
              (m) => !rowMap.get(`${period.year}-${period.month}-${m.key}`)?.paid
            )
            const allPaid = unpaidMembers.length === 0

            return (
              <div
                key={`${period.year}-${period.month}`}
                style={{
                  borderRadius: '12px',
                  padding: '10px 12px',
                  backgroundColor: allPaid
                    ? 'rgba(20, 83, 45, 0.36)'
                    : 'rgba(127, 29, 29, 0.32)',
                  border: `1px solid ${
                    allPaid ? 'rgba(74, 222, 128, 0.45)' : 'rgba(248, 113, 113, 0.45)'
                  }`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 800 }}>
                    {MONTH_NAMES[period.month - 1]} {period.year}
                  </span>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      color: 'rgba(255,255,255,0.72)',
                      textTransform: 'uppercase',
                    }}
                  >
                    {period.label}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: allPaid ? '#4ADE80' : '#FCA5A5',
                  }}
                >
                  {allPaid ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                  {allPaid
                    ? 'Všetko zaplatené (3/3)'
                    : `Chýba ${unpaidMembers.length}/3: ${unpaidMembers
                        .map((m) => m.shortName)
                        .join(', ')}`}
                </div>
              </div>
            )
          })}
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
          {ORDERED_MONTHS.map((month) => {
            const monthName = MONTH_NAMES[month - 1]
            const isPrevMonthCard =
              year === previousPeriod.year && month === previousPeriod.month
            const isNextMonthCard =
              year === nextPeriod.year && month === nextPeriod.month
            const monthPaidCount = MEMBERS.filter(
              (m) => rowMap.get(`${year}-${month}-${m.key}`)?.paid
            ).length

            return (
              <div
                key={month}
                style={{
                  backgroundColor: 'rgba(14, 14, 18, 0.5)',
                  backdropFilter: 'blur(4px)',
                  WebkitBackdropFilter: 'blur(4px)',
                  border: isPrevMonthCard
                    ? '1px solid rgba(244, 63, 94, 0.55)'
                    : isNextMonthCard
                      ? '1px solid rgba(56, 189, 248, 0.45)'
                      : '1px solid rgba(255,255,255,0.13)',
                  borderRadius: '14px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 800, fontSize: '14px' }}>{monthName}</span>
                    {isPrevMonthCard && (
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: '999px',
                          backgroundColor: 'rgba(244, 63, 94, 0.22)',
                          color: '#FDA4AF',
                        }}
                      >
                        MESIAC SPÄŤ
                      </span>
                    )}
                    {isNextMonthCard && (
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: '999px',
                          backgroundColor: 'rgba(56, 189, 248, 0.2)',
                          color: '#7DD3FC',
                        }}
                      >
                        +1 MESIAC
                      </span>
                    )}
                  </div>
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
                  const key = `${year}-${month}-${member.key}`
                  const row = rowMap.get(key)
                  const paid = Boolean(row?.paid)
                  const dueDay = row?.due_day ?? member.defaultDueDay
                  const amount = Number(row?.amount ?? member.defaultAmount)
                  const draftAmount = amountDrafts[key] ?? String(amount)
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
                        border: `1px solid ${
                          paid ? 'rgba(74, 222, 128, 0.35)' : 'rgba(255,255,255,0.08)'
                        }`,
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
                            upsertRow(year, month, member.key, {
                              due_day: Number(e.target.value),
                            })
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
                          step="0.01"
                          value={draftAmount}
                          disabled={busy}
                          onChange={(e) =>
                            setAmountDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          onBlur={() => {
                            const parsed = Number(draftAmount)
                            const safeAmount =
                              Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
                            if (safeAmount !== amount) {
                              upsertRow(year, month, member.key, { amount: safeAmount })
                            }
                          }}
                          title="Suma (€)"
                          style={{
                            width: '72px',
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
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: 700,
                            minWidth: '58px',
                            textAlign: 'right',
                          }}
                        >
                          {amount.toFixed(2)} €
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={!isAdmin || busy}
                        onClick={() => upsertRow(year, month, member.key, { paid: !paid })}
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
                        {paid ? (
                          <Check size={17} />
                        ) : (
                          <RotateCcw size={14} style={{ opacity: 0.45 }} />
                        )}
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

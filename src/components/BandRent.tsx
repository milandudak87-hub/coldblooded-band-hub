import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Lock, RotateCcw } from 'lucide-react'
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

interface MonthPeriod {
  year: number
  month: number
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
    name: 'Miňo',
    shortName: 'Miňo',
    color: '#FB7185',
    defaultDueDay: 28,
    defaultAmount: DEFAULT_MEMBER_SHARE,
  },
  {
    key: 'michal',
    name: 'Michal',
    shortName: 'Michal',
    color: '#38BDF8',
    defaultDueDay: 29,
    defaultAmount: DEFAULT_MEMBER_SHARE,
  },
  {
    key: 'misko',
    name: 'Miško',
    shortName: 'Miško',
    color: '#F59E0B',
    defaultDueDay: 30,
    defaultAmount: DEFAULT_MEMBER_SHARE,
  },
]

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Máj',
  'Jún',
  'Júl',
  'Aug',
  'Sep',
  'Okt',
  'Nov',
  'Dec',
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

function periodKey(year: number, month: number): string {
  return `${year}-${month}`
}

function clampDueDay(year: number, month: number, day: number): number {
  const maxDay = new Date(year, month, 0).getDate()
  return Math.max(1, Math.min(day, maxDay))
}

function shiftMonthPeriod(
  year: number,
  month: number,
  deltaMonths: number
): MonthPeriod {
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

  const previousPeriod = useMemo(
    () => shiftMonthPeriod(currentYear, currentMonth, -1),
    [currentYear, currentMonth]
  )
  const nextPeriod = useMemo(
    () => shiftMonthPeriod(currentYear, currentMonth, 1),
    [currentYear, currentMonth]
  )

  const [year, setYear] = useState<number>(currentYear)
  const [rows, setRows] = useState<RentRow[]>([])
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({})
  const [expandedPeriods, setExpandedPeriods] = useState<Record<string, boolean>>(() => ({
    [periodKey(currentYear, currentMonth)]: true,
    [periodKey(previousPeriod.year, previousPeriod.month)]: true,
  }))
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)

  const yearOptions = useMemo(
    () => [currentYear - 1, currentYear, currentYear + 1, currentYear + 2],
    [currentYear]
  )

  const quickCheckPeriods = useMemo(() => {
    if (year === currentYear) {
      return [
        { year: previousPeriod.year, month: previousPeriod.month, tag: 'Späť' },
        { year: currentYear, month: currentMonth, tag: 'Teraz' },
        { year: nextPeriod.year, month: nextPeriod.month, tag: '+1M' },
      ]
    }
    return [
      { year, month: 11, tag: 'Nov' },
      { year, month: 12, tag: 'Dec' },
    ]
  }, [year, currentYear, currentMonth, previousPeriod, nextPeriod])

  const orderedPeriods = useMemo<MonthPeriod[]>(() => {
    if (year === currentYear) {
      const list: MonthPeriod[] = [
        { year: currentYear, month: currentMonth },
        { year: previousPeriod.year, month: previousPeriod.month },
      ]
      const seen = new Set(list.map((p) => periodKey(p.year, p.month)))

      for (let m = 12; m >= 1; m -= 1) {
        const key = periodKey(year, m)
        if (!seen.has(key)) {
          seen.add(key)
          list.push({ year, month: m })
        }
      }
      return list
    }

    return [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((m) => ({ year, month: m }))
  }, [year, currentYear, currentMonth, previousPeriod])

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
    void loadRowsForView(year)

    const channel = supabase
      .channel(`band-rent-${year}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'band_rent_payments' },
        () => {
          void loadRowsForView(year)
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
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

  const togglePeriod = (targetYear: number, month: number) => {
    const key = periodKey(targetYear, month)
    setExpandedPeriods((prev) => ({ ...prev, [key]: !prev[key] }))
  }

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
        minHeight: '100%',
        padding: '10px',
        paddingBottom: '88px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      {/* Kompaktná hlavička + 3-stĺpcový pás */}
      <div
        style={{
          backgroundColor: 'rgba(14, 14, 18, 0.72)',
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
          border: '1px solid rgba(255,255,255,0.14)',
          borderRadius: '14px',
          padding: '10px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '15px', fontWeight: 800 }}>Nájom {year}</div>
            <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.75)' }}>
              <strong>{stats.paidSlots}/{stats.totalSlots}</strong> · {stats.paidAmount.toFixed(0)}/{stats.totalAmount.toFixed(0)} € · {DEFAULT_MEMBER_SHARE.toFixed(2)} €/člen
            </div>
          </div>

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            aria-label="Rok"
            style={{
              backgroundColor: 'rgba(28, 28, 34, 0.95)',
              color: '#FFFFFF',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '9px',
              padding: '6px 9px',
              fontSize: '13px',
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
            gridTemplateColumns: `repeat(${quickCheckPeriods.length}, minmax(0, 1fr))`,
            gap: '6px',
          }}
        >
          {quickCheckPeriods.map((period) => {
            const unpaid = MEMBERS.filter(
              (m) => !rowMap.get(`${period.year}-${period.month}-${m.key}`)?.paid
            )
            const allPaid = unpaid.length === 0

            return (
              <button
                key={`${period.year}-${period.month}`}
                type="button"
                onClick={() => {
                  setYear(period.year)
                  setExpandedPeriods((prev) => ({
                    ...prev,
                    [periodKey(period.year, period.month)]: true,
                  }))
                }}
                style={{
                  borderRadius: '10px',
                  padding: '7px 8px',
                  backgroundColor: allPaid
                    ? 'rgba(20, 83, 45, 0.42)'
                    : 'rgba(127, 29, 29, 0.36)',
                  border: `1px solid ${
                    allPaid ? 'rgba(74, 222, 128, 0.45)' : 'rgba(248, 113, 113, 0.45)'
                  }`,
                  color: '#FFFFFF',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 800 }}>
                  <span>{MONTH_SHORT[period.month - 1]}</span>
                  <span style={{ opacity: 0.7, fontSize: '9px' }}>{period.tag}</span>
                </div>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    marginTop: '2px',
                    color: allPaid ? '#4ADE80' : '#FCA5A5',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {allPaid ? 'OK 3/3' : `Chýba ${unpaid.map((m) => m.shortName).join(', ')}`}
                </div>
              </button>
            )
          })}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            fontSize: '11px',
            color: isAdmin ? '#4ADE80' : 'rgba(255,255,255,0.7)',
          }}
        >
          <Lock size={12} />
          {isAdmin ? 'Admin práva (len ty môžeš upravovať)' : 'Len na čítanie'}
        </div>
      </div>

      {errorText && (
        <div
          style={{
            backgroundColor: 'rgba(127, 29, 29, 0.85)',
            border: '1px solid rgba(248, 113, 113, 0.6)',
            borderRadius: '10px',
            padding: '8px 10px',
            fontSize: '12px',
          }}
        >
          {errorText}
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '20px', fontSize: '13px', opacity: 0.75 }}>
          Načítavam...
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {orderedPeriods.map((period) => {
            const pKey = periodKey(period.year, period.month)
            const isOpen = Boolean(expandedPeriods[pKey])
            const monthPaidCount = MEMBERS.filter(
              (m) => rowMap.get(`${period.year}-${period.month}-${m.key}`)?.paid
            ).length
            const monthSum = MEMBERS.reduce((sum, m) => {
              const r = rowMap.get(`${period.year}-${period.month}-${m.key}`)
              return sum + (Number(r?.amount ?? m.defaultAmount) || 0)
            }, 0)

            const isPrev =
              period.year === previousPeriod.year && period.month === previousPeriod.month
            const isCurr = period.year === currentYear && period.month === currentMonth
            const isNext = period.year === nextPeriod.year && period.month === nextPeriod.month

            return (
              <div
                key={pKey}
                style={{
                  backgroundColor: 'rgba(14, 14, 18, 0.64)',
                  border: isPrev
                    ? '1px solid rgba(244, 63, 94, 0.55)'
                    : isCurr
                      ? '1px solid rgba(255, 255, 255, 0.35)'
                      : isNext
                        ? '1px solid rgba(56, 189, 248, 0.45)'
                        : '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  overflow: 'hidden',
                }}
              >
                <button
                  type="button"
                  onClick={() => togglePeriod(period.year, period.month)}
                  style={{
                    width: '100%',
                    padding: '9px 11px',
                    background: 'transparent',
                    border: 'none',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                    {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    <span style={{ fontWeight: 800, fontSize: '13px' }}>
                      {MONTH_NAMES[period.month - 1]}
                      {period.year !== year ? ` ${period.year}` : ''}
                    </span>
                    {(isPrev || isCurr || isNext) && (
                      <span
                        style={{
                          fontSize: '9px',
                          fontWeight: 800,
                          padding: '1px 6px',
                          borderRadius: '999px',
                          backgroundColor: isPrev
                            ? 'rgba(244, 63, 94, 0.25)'
                            : isNext
                              ? 'rgba(56, 189, 248, 0.25)'
                              : 'rgba(255, 255, 255, 0.16)',
                        }}
                      >
                        {isPrev ? 'SPÄŤ' : isNext ? '+1M' : 'TERAZ'}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
                    <span style={{ opacity: 0.72 }}>{monthSum.toFixed(0)} €</span>
                    <span
                      style={{
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '999px',
                        backgroundColor:
                          monthPaidCount === 3
                            ? 'rgba(34, 197, 94, 0.24)'
                            : 'rgba(255, 255, 255, 0.09)',
                        color: monthPaidCount === 3 ? '#4ADE80' : '#FCA5A5',
                      }}
                    >
                      {monthPaidCount}/3
                    </span>
                  </div>
                </button>

                {isOpen && (
                  <div
                    style={{
                      padding: '0 8px 8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '5px',
                    }}
                  >
                    {MEMBERS.map((member) => {
                      const key = `${period.year}-${period.month}-${member.key}`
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
                            gridTemplateColumns: 'minmax(0, 1fr) 42px 62px 32px',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '6px 8px',
                            borderRadius: '9px',
                            backgroundColor: paid
                              ? 'rgba(20, 83, 45, 0.36)'
                              : 'rgba(255, 255, 255, 0.04)',
                            border: `1px solid ${
                              paid ? 'rgba(74, 222, 128, 0.35)' : 'rgba(255,255,255,0.08)'
                            }`,
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '12px', fontWeight: 700, color: member.color }}>
                              {member.name}
                            </div>
                            <div style={{ fontSize: '10px', opacity: 0.72 }}>
                              {String(dueDay).padStart(2, '0')}.{String(period.month).padStart(2, '0')}.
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
                                upsertRow(period.year, period.month, member.key, {
                                  due_day: Number(e.target.value),
                                })
                              }
                              aria-label={`Deň ${member.name}`}
                              style={{
                                width: '100%',
                                backgroundColor: 'rgba(15,15,20,0.9)',
                                color: '#FFFFFF',
                                border: '1px solid rgba(255,255,255,0.18)',
                                borderRadius: '6px',
                                padding: '4px 2px',
                                fontSize: '11px',
                                textAlign: 'center',
                              }}
                            />
                          ) : (
                            <span style={{ fontSize: '11px', textAlign: 'center', opacity: 0.75 }}>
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
                                  upsertRow(period.year, period.month, member.key, { amount: safeAmount })
                                }
                              }}
                              aria-label={`Suma ${member.name}`}
                              style={{
                                width: '100%',
                                backgroundColor: 'rgba(15,15,20,0.9)',
                                color: '#FFFFFF',
                                border: '1px solid rgba(255,255,255,0.18)',
                                borderRadius: '6px',
                                padding: '4px 4px',
                                fontSize: '11px',
                                textAlign: 'right',
                              }}
                            />
                          ) : (
                            <span style={{ fontSize: '11px', fontWeight: 700, textAlign: 'right' }}>
                              {amount.toFixed(2)} €
                            </span>
                          )}

                          <button
                            type="button"
                            disabled={!isAdmin || busy}
                            onClick={() =>
                              upsertRow(period.year, period.month, member.key, { paid: !paid })
                            }
                            aria-label={paid ? 'Označiť ako nezaplatené' : 'Označiť ako zaplatené'}
                            style={{
                              width: '32px',
                              height: '32px',
                              borderRadius: '8px',
                              border: paid
                                ? '1px solid rgba(74, 222, 128, 0.75)'
                                : '1px solid rgba(255, 255, 255, 0.22)',
                              backgroundColor: paid
                                ? 'rgba(22, 163, 74, 0.88)'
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
                              <Check size={15} />
                            ) : (
                              <RotateCcw size={13} style={{ opacity: 0.45 }} />
                            )}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

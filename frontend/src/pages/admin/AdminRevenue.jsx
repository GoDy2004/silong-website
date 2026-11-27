import { useEffect, useState } from 'react'
import { Plus, ChevronRight, ChevronDown, Check } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import api from '../../utils/api'
import Modal from '../../components/shared/Modal'

const fmtPHP = n => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`

export default function AdminRevenue() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showAlloc, setShowAlloc] = useState(false)
  const [allocError, setAllocError] = useState('')
  // Collapsed by default. The panel's job is the verdict; the arithmetic is
  // there for whoever wants to check it, which is not every page load.
  const [showWorking, setShowWorking] = useState(false)
  const [ngos, setNgos] = useState([])
  const [allocForm, setAllocForm] = useState({ ngo_id: '', amount: '', description: '', allocation_date: new Date().toISOString().split('T')[0] })
  const [saving, setSaving] = useState(false)

  const fetchAll = () => {
    setLoading(true)
    Promise.all([
      api.get('/admin/revenue'),
      api.get('/admin/ngos')
    ]).then(([r, n]) => { setData(r.data); setNgos(n.data) }).finally(() => setLoading(false))
  }

  useEffect(() => { fetchAll() }, [])

  // Revenue is not entered by hand. It is written by the system itself:
  // approving a GCash purchase records a coin_purchase, and a completed
  // rewarded advertisement records an advertisement. The figure matters
  // because it is the ceiling on both sponsorship and allocation, so a form
  // that let an administrator type straight into it was a way to raise that
  // ceiling without any money arriving.

  const handleAllocate = async (e) => {
    e.preventDefault(); setSaving(true); setAllocError('')
    try {
      await api.post('/admin/allocations', allocForm)
      setShowAlloc(false)
      setAllocForm({ ngo_id: '', amount: '', description: '', allocation_date: new Date().toISOString().split('T')[0] })
      fetchAll()
    } catch (err) {
      // Shown in the form rather than an alert() so the admin can correct
      // the amount without retyping the whole thing.
      setAllocError(err.response?.data?.error || 'Failed to allocate funds')
    }
    finally { setSaving(false) }
  }

  // Prepare chart data
  const monthlyMap = {}
  data?.monthly?.forEach(m => {
    if (!monthlyMap[m.month]) monthlyMap[m.month] = { month: m.month }
    monthlyMap[m.month][m.source] = parseFloat(m.total)
  })
  const chartData = Object.values(monthlyMap).sort((a, b) => a.month.localeCompare(b.month)).slice(-6)

  const srcMap = {}
  data?.records?.forEach(r => { srcMap[r.source] = parseFloat(r.total) })

  // Sponsorships are an obligation, not income: every sponsored sapling is
  // a tree a partner NGO has to be paid to plant.
  //
  // Shortfall is measured against what is AVAILABLE for saplings, not
  // against total money in. A slice of every peso is held back for
  // hosting, so counting the full total here would show headroom that
  // next month's Railway bill has already claimed.
  const c = data?.commitments || {}
  const moneyIn = Number(data?.grandTotal || 0)
  const operatingSlice = Number(c.operating_slice_php || 0)
  const availableForSaplings = c.available_for_saplings_php !== undefined
    ? Number(c.available_for_saplings_php)
    : moneyIn - operatingSlice
  // What has really been spoken for is the LARGER of two figures, not the
  // sponsorships alone: a sponsorship promises a tree and an allocation pays
  // a partner to plant one, so they are two stages of the same peso.
  // Subtracting both would charge every sponsorship twice; subtracting only
  // the promises — which is what this page used to do — missed every peso
  // handed to an NGO, so allocating funds moved nothing on the page.
  const committed = Number(c.committed_php || 0)
  const allocated = Number(c.allocated_php || 0)
  const spokenFor = c.spoken_for_php !== undefined
    ? Number(c.spoken_for_php)
    : Math.max(committed, allocated)
  const shortfall = spokenFor - availableForSaplings
  const covered = shortfall <= 0

  const hostingMonthly = Number(c.hosting_php_monthly || 0)
  const monthsCovered = c.hosting_months_covered
  // Under one month of hosting in hand means the slice is not yet paying
  // for the server and the gap is coming out of somebody's pocket.
  const hostingThin = hostingMonthly > 0 && Number(monthsCovered || 0) < 1

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-gray-900">Revenue</h1>
          <p className="text-gray-500 mt-1">Where the money comes from, and what has been promised against it</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => setShowAlloc(true)} className="btn-primary flex items-center gap-2">
            <Plus size={16} /> Allocate Funds
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-24"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>
      ) : (
        <>
          {/* Summary Cards */}
          {/* Three sources, three columns. Was four while donations
              existed; left at four it leaves an empty cell. */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
            {[
              { label: 'Advertisement', value: fmtPHP(srcMap.advertisement), note: 'Rewarded ads watched in game', color: 'bg-blue-50 border-blue-200 text-blue-700' },
              { label: 'Coin Purchases', value: fmtPHP(srcMap.coin_purchase), note: 'GCash payments approved', color: 'bg-earth-50 border-earth-200 text-earth-700' },
              { label: 'Money In', value: fmtPHP(data?.grandTotal), note: 'Ad revenue and coin purchases', color: 'bg-forest-50 border-forest-200 text-forest-700' },
              // No "Committed to Saplings" card. These cards answer one
              // question — where did the money come from — and a card
              // answering a different question made the row hard to read.
              // Commitments belong in the panel below, which is about whether
              // the money covers them.
            ].map(s => (
              <div key={s.label} className={`rounded-xl border p-5 ${s.color}`}>
                <p className="text-sm font-medium opacity-80">{s.label}</p>
                <p className="text-3xl font-bold mt-1">{s.value}</p>
                {s.note && <p className="text-xs mt-1 opacity-70">{s.note}</p>}
              </div>
            ))}
          </div>

          {/* Funding position.
              One question, answered in a sentence: can we pay for the trees
              we promised? Everything needed to check that sentence is behind
              the toggle, because an admin opening this page wants the verdict,
              not the derivation. */}
          <div className={`card mb-8 border ${covered ? 'border-forest-200' : 'border-amber-200'}`}>
            <h2 className="font-display text-lg font-bold text-gray-900">
              Can we pay for the trees we promised?
            </h2>

            <p className={`font-display text-3xl font-bold mt-2 ${
              covered ? 'text-forest-700' : 'text-amber-700'
            }`}>
              {covered
                ? `Yes — ${fmtPHP(Math.abs(shortfall))} to spare`
                : `Not yet — ${fmtPHP(shortfall)} short`}
            </p>

            <p className="text-gray-600 mt-2">
              {fmtPHP(availableForSaplings)} available for saplings,{' '}
              {fmtPHP(spokenFor)} spoken for
              {allocated >= committed
                ? ` (${fmtPHP(allocated)} paid to partner NGOs)`
                : ` (${Number(c.saplings_sponsored || 0).toLocaleString()} saplings promised to players)`}.
              {hostingMonthly > 0 && monthsCovered !== null && monthsCovered !== undefined && (
                hostingThin
                  ? ` The server is only paid for ${Number(monthsCovered).toFixed(1)} of a month ahead.`
                  : ` The server is paid for ${Number(monthsCovered).toFixed(1)} months ahead.`
              )}
            </p>

            {!covered && (
              <p className="text-sm text-amber-800 bg-amber-50 rounded-lg px-3 py-2 mt-4">
                Players have been promised more trees than the available money pays for.
                Closing this means more ad revenue, more coin purchases, or limiting how
                many sponsorships earned coins can fund.
              </p>
            )}

            {hostingThin && (
              <p className="text-sm text-amber-800 bg-amber-50 rounded-lg px-3 py-2 mt-2">
                The {Number(c.operating_percent || 0)}% kept for running costs is not yet
                covering the server. Until monthly income passes{' '}
                {fmtPHP(c.break_even_revenue_php_monthly)}, the difference is being paid
                out of pocket.
              </p>
            )}

            <button type="button" onClick={() => setShowWorking(v => !v)}
              className="flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-800 mt-4">
              {showWorking ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              How this is worked out
            </button>

            {showWorking && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                {/* The waterfall, in the order the money actually moves. */}
                <dl className="text-sm max-w-md">
                  {[
                    ['Money in', fmtPHP(moneyIn), 'Ad revenue and verified coin purchases'],
                    ['Less running costs',
                      `−${fmtPHP(operatingSlice)}`,
                      `${Number(c.operating_percent || 0)}% of everything in — hosting is ${fmtPHP(hostingMonthly)}/month`],
                  ].map(([label, value, note]) => (
                    <div key={label} className="flex justify-between gap-6 py-2">
                      <dt className="text-gray-600">
                        {label}
                        <span className="block text-xs text-gray-400">{note}</span>
                      </dt>
                      <dd className="font-semibold text-gray-900 whitespace-nowrap">{value}</dd>
                    </div>
                  ))}

                  <div className="flex justify-between gap-6 py-2 border-t border-gray-200 mt-1">
                    <dt className="font-medium text-gray-900">
                      Available for saplings
                      <span className="block text-xs text-gray-400">
                        {c.sapling_cost_php
                          ? `${Math.floor(availableForSaplings / Number(c.sapling_cost_php)).toLocaleString()} trees at ${fmtPHP(c.sapling_cost_php)} each`
                          : ''}
                      </span>
                    </dt>
                    <dd className="font-bold text-forest-700 whitespace-nowrap">
                      {fmtPHP(availableForSaplings)}
                    </dd>
                  </div>

                  {/* Both obligations are shown, then the larger one is the
                      figure actually subtracted — otherwise the arithmetic
                      below looks as though a line has been ignored. */}
                  <div className="flex justify-between gap-6 py-2">
                    <dt className="text-gray-500">
                      Promised to players
                      <span className="block text-xs text-gray-400">
                        {(c.saplings_sponsored || 0).toLocaleString()} saplings sponsored in game
                      </span>
                    </dt>
                    <dd className={`whitespace-nowrap ${committed >= allocated ? 'font-semibold text-gray-900' : 'text-gray-400'}`}>
                      {fmtPHP(committed)}
                    </dd>
                  </div>

                  <div className="flex justify-between gap-6 py-2">
                    <dt className="text-gray-500">
                      Paid to partner NGOs
                      <span className="block text-xs text-gray-400">
                        Allocated from the Allocate Funds button
                      </span>
                    </dt>
                    <dd className={`whitespace-nowrap ${allocated > committed ? 'font-semibold text-gray-900' : 'text-gray-400'}`}>
                      {fmtPHP(allocated)}
                    </dd>
                  </div>

                  <div className="flex justify-between gap-6 py-2">
                    <dt className="text-gray-600">
                      Less spoken for
                      <span className="block text-xs text-gray-400">
                        The larger of the two above — a sponsorship and the
                        allocation that pays for it are the same peso
                      </span>
                    </dt>
                    <dd className="font-semibold text-gray-900 whitespace-nowrap">
                      −{fmtPHP(spokenFor)}
                    </dd>
                  </div>

                  <div className="flex justify-between gap-6 py-2 border-t border-gray-200 mt-1">
                    <dt className="font-medium text-gray-900">
                      {covered ? 'Spare' : 'Short by'}
                    </dt>
                    <dd className={`font-bold whitespace-nowrap ${
                      covered ? 'text-forest-700' : 'text-amber-700'
                    }`}>
                      {fmtPHP(Math.abs(shortfall))}
                    </dd>
                  </div>
                </dl>

                <p className="text-xs text-gray-500 mt-4 max-w-2xl leading-relaxed">
                  Sponsorships are not income. The coins behind them were either bought
                  (already counted as a coin purchase) or earned by playing, which brought in
                  nothing — so they are a promise to pay an NGO, not money received.
                  Of the money received, {fmtPHP(c.allocated_php)} has actually been paid to
                  NGOs so far and {(c.saplings_planted || 0).toLocaleString()} saplings are
                  planted and verified.
                  {c.break_even_revenue_php_monthly
                    ? ` Running costs pay for themselves above ${fmtPHP(c.break_even_revenue_php_monthly)}/month coming in.`
                    : ''}
                </p>
              </div>
            )}
          </div>

          {/* Chart */}
          {chartData.length > 0 && (
            <div className="card mb-8">
              <h2 className="font-display text-lg font-bold text-gray-900 mb-5">Monthly Revenue (Last 6 Months)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `₱${v.toLocaleString()}`} />
                    <Tooltip formatter={v => fmtPHP(v)} />
                    <Legend />
                    <Bar dataKey="advertisement" name="Ads" fill="#2a78d6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="coin_purchase" name="Coin purchases" fill="#eb6834" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Recent Allocations */}
          <div className="card">
            <h2 className="font-display text-lg font-bold text-gray-900 mb-4">Recent Fund Allocations</h2>
            {data?.allocations?.length === 0 ? (
              <p className="text-gray-400 text-sm text-center py-8">No allocations yet</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-gray-100">
                    <tr>
                      {['NGO', 'Amount', 'Date', 'Description', 'Status'].map(h => <th key={h} className="table-header">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {data?.allocations?.map(a => (
                      <tr key={a.allocation_id} className="hover:bg-gray-50">
                        <td className="table-cell font-medium">{a.ngo_name}</td>
                        <td className="table-cell font-semibold text-forest-700">{fmtPHP(a.amount)}</td>
                        <td className="table-cell text-sm">{new Date(a.allocation_date).toLocaleDateString('en-PH')}</td>
                        <td className="table-cell text-sm text-gray-500">{a.description || '—'}</td>
                        {/* Whether the partner has seen the project. Until they
                            acknowledge it, nobody can say the allocation was
                            actually received by anyone. */}
                        <td className="table-cell text-sm">
                          {a.acknowledged_at ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                              <Check size={12} /> Acknowledged
                            </span>
                          ) : (
                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                              Awaiting NGO
                            </span>
                          )}
                          {a.acknowledged_at && (
                            <span className="block text-xs text-gray-400 mt-1">
                              {new Date(a.acknowledged_at).toLocaleDateString('en-PH')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {showAlloc && (
        <Modal title="Allocate Funds to NGO" onClose={() => { setShowAlloc(false); setAllocError('') }}>
          <form onSubmit={handleAllocate} className="space-y-4">
            {allocError && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
                {allocError}
              </div>
            )}
            <div>
              <label className="label">NGO Partner</label>
              <select className="input" required value={allocForm.ngo_id} onChange={e => setAllocForm({ ...allocForm, ngo_id: e.target.value })}>
                <option value="">Select NGO...</option>
                {ngos.filter(n => n.status === 'active').map(n => (
                  <option key={n.ngo_id} value={n.ngo_id}>{n.ngo_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Amount (₱)</label>
              <input type="number" step="0.01" className="input" required min="1"
                max={data?.commitments?.unallocated_php ?? undefined}
                value={allocForm.amount} onChange={e => setAllocForm({ ...allocForm, amount: e.target.value })} />
              {/* The server refuses anything above this. Showing it here
                  means the admin sees the ceiling before typing a number
                  rather than after being rejected. */}
              <p className="text-xs text-gray-500 mt-1">
                {fmtPHP(data?.commitments?.unallocated_php ?? 0)} left to allocate
                {' '}&middot; {fmtPHP(data?.commitments?.allocated_php ?? 0)} already paid out
              </p>
            </div>
            <div>
              <label className="label">Allocation Date</label>
              <input type="date" className="input" required value={allocForm.allocation_date}
                onChange={e => setAllocForm({ ...allocForm, allocation_date: e.target.value })} />
            </div>
            <div>
              <label className="label">Description</label>
              <textarea className="input" rows={2} value={allocForm.description}
                onChange={e => setAllocForm({ ...allocForm, description: e.target.value })} />
            </div>
            <div className="flex gap-3">
              <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Allocating...' : 'Allocate Funds'}</button>
              <button type="button" onClick={() => setShowAlloc(false)} className="btn-secondary flex-1">Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
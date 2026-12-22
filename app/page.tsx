'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'

type Quote = {
  id: string
  quote_number: string
  title: string | null
  status: string
  total: number
  created_at: string
  customers: { name: string } | { name: string }[] | null
}

export default function Dashboard() {
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null)
    })
  }, [])

  useEffect(() => {
    if (!userId) return

    async function load() {
      const { data } = await supabase
        .from('quotes')
        .select(`
          id,
          quote_number,
          title,
          status,
          total,
          created_at,
          customers ( name )
        `)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })

      if (data) setQuotes(data as Quote[])
      setLoading(false)
    }
    load()
  }, [userId])

  const openQuotes = quotes.filter(q => 
    ['draft', 'awaiting_response', 'scheduled'].includes(q.status)
  )
  const outstandingValue = openQuotes.reduce((sum, q) => sum + Number(q.total), 0)
  const acceptedValue = quotes
    .filter(q => q.status === 'accepted' || q.status === 'completed')
    .reduce((sum, q) => sum + Number(q.total), 0)

  const getCustomerName = (customers: Quote['customers']) => {
    if (!customers) return '—'
    if (Array.isArray(customers)) return customers[0]?.name || '—'
    return customers.name || '—'
  }

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <h1 className="text-3xl font-bold mb-8">QuotePilot Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        <div className="bg-white border rounded-lg p-6">
          <div className="text-sm text-gray-500">Open Quotes</div>
          <div className="text-3xl font-bold mt-1">{openQuotes.length}</div>
        </div>
        <div className="bg-white border rounded-lg p-6">
          <div className="text-sm text-gray-500">Outstanding Value</div>
          <div className="text-3xl font-bold mt-1">${outstandingValue.toFixed(2)}</div>
        </div>
        <div className="bg-white border rounded-lg p-6">
          <div className="text-sm text-gray-500">Accepted / Completed</div>
          <div className="text-3xl font-bold mt-1">${acceptedValue.toFixed(2)}</div>
        </div>
      </div>

      <div className="flex gap-4 mb-10">
        <Link href="/quotes" className="bg-blue-600 text-white px-5 py-2.5 rounded hover:bg-blue-700">
          + New Quote
        </Link>
        <Link href="/customers" className="bg-gray-800 text-white px-5 py-2.5 rounded hover:bg-gray-900">
          Customers
        </Link>
        <Link href="/quotes-list" className="border px-5 py-2.5 rounded hover:bg-gray-50">
          All Quotes
        </Link>
      </div>

      <h2 className="text-xl font-semibold mb-4">Recent Quotes</h2>
      {loading ? (
        <p>Loading...</p>
      ) : quotes.length === 0 ? (
        <p className="text-gray-500">No quotes yet.</p>
      ) : (
        <div className="border rounded overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left p-3">Quote #</th>
                <th className="text-left p-3">Customer</th>
                <th className="text-left p-3">Title</th>
                <th className="text-left p-3">Status</th>
                <th className="text-right p-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {quotes.slice(0, 8).map((quote) => (
                <tr key={quote.id} className="border-t hover:bg-gray-50">
                  <td className="p-3">
                    <Link href={`/quotes/${quote.id}`} className="text-blue-600 hover:underline">
                      {quote.quote_number}
                    </Link>
                  </td>
                  <td className="p-3">{getCustomerName(quote.customers)}</td>
                  <td className="p-3">{quote.title || '—'}</td>
                  <td className="p-3 capitalize">{quote.status.replace('_', ' ')}</td>
                  <td className="p-3 text-right">${Number(quote.total).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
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

  const getCustomerName = (customers: Quote['customers']) => {
    if (!customers) return '—'
    if (Array.isArray(customers)) return customers[0]?.name || '—'
    return customers.name || '—'
  }

  useEffect(() => {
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
        .order('created_at', { ascending: false })

      if (data) setQuotes(data as Quote[])
      setLoading(false)
    }
    load()
  }, [])

  const openQuotes = quotes.filter(q =>
    ['draft', 'awaiting_response', 'scheduled'].includes(q.status)
  )
  const outstandingValue = openQuotes.reduce((sum, q) => sum + Number(q.total), 0)
  const acceptedValue = quotes
    .filter(q => q.status === 'accepted' || q.status === 'completed')
    .reduce((sum, q) => sum + Number(q.total), 0)

  return (
    <div className="max-w-7xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-bold mb-8">Dashboard</h1>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        <div className="bg-white rounded-xl border shadow-sm p-6">
          <div className="text-sm font-medium text-gray-500">Open Quotes</div>
          <div className="text-4xl font-bold mt-2">{openQuotes.length}</div>
        </div>
        <div className="bg-white rounded-xl border shadow-sm p-6">
          <div className="text-sm font-medium text-gray-500">Outstanding Value</div>
          <div className="text-4xl font-bold mt-2">${outstandingValue.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-xl border shadow-sm p-6">
          <div className="text-sm font-medium text-gray-500">Accepted / Completed</div>
          <div className="text-4xl font-bold mt-2">${acceptedValue.toFixed(2)}</div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-3 mb-10">
        <Link
          href="/quotes"
          className="bg-blue-600 text-white px-5 py-2.5 rounded-lg hover:bg-blue-700 transition shadow-sm"
        >
          + New Quote
        </Link>
        <Link
          href="/customers"
          className="bg-gray-900 text-white px-5 py-2.5 rounded-lg hover:bg-gray-800 transition"
        >
          Customers
        </Link>
        <Link
          href="/quotes-list"
          className="border border-gray-300 px-5 py-2.5 rounded-lg hover:bg-gray-50 transition"
        >
          View All Quotes
        </Link>
      </div>

      {/* Recent Quotes */}
      <h2 className="text-xl font-semibold mb-4">Recent Quotes</h2>
      {loading ? (
        <p className="text-gray-500">Loading...</p>
      ) : quotes.length === 0 ? (
        <p className="text-gray-500">No quotes yet.</p>
      ) : (
        <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-6 py-3 text-sm font-medium text-gray-500">Quote #</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-gray-500">Customer</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-gray-500">Title</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-gray-500">Status</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-gray-500">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {quotes.slice(0, 8).map((quote) => (
                <tr key={quote.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <Link href={`/quotes/${quote.id}`} className="text-blue-600 hover:underline font-medium">
                      {quote.quote_number}
                    </Link>
                  </td>
                  <td className="px-6 py-4">{getCustomerName(quote.customers)}</td>
                  <td className="px-6 py-4">{quote.title || '—'}</td>
                  <td className="px-6 py-4 capitalize text-sm">{quote.status.replace('_', ' ')}</td>
                  <td className="px-6 py-4 text-right font-medium">${Number(quote.total).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
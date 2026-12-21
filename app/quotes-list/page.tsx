'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

type Quote = {
  id: string
  quote_number: string
  title: string | null
  status: string
  total: number
  created_at: string
  customers: { name: string } | { name: string }[] | null
}

export default function QuotesListPage() {
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  const getCustomerName = (customers: Quote['customers']) => {
    if (!customers) return '—'
    if (Array.isArray(customers)) return customers[0]?.name || '—'
    return customers.name || '—'
  }

  const getDaysOpen = (createdAt: string, status: string) => {
    if (['accepted', 'declined', 'completed', 'cancelled'].includes(status)) {
      return '—'
    }
    const created = new Date(createdAt)
    const now = new Date()
    const diffTime = Math.abs(now.getTime() - created.getTime())
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    return diffDays
  }

  useEffect(() => {
    async function loadQuotes() {
      const { data, error } = await supabase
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

      if (!error && data) {
        setQuotes(data as Quote[])
      }
      setLoading(false)
    }

    loadQuotes()
  }, [])

  const statusColor = (status: string) => {
    switch (status) {
      case 'accepted': return 'bg-green-100 text-green-800'
      case 'declined': return 'bg-red-100 text-red-800'
      case 'awaiting_response': return 'bg-yellow-100 text-yellow-800'
      case 'scheduled': return 'bg-blue-100 text-blue-800'
      case 'completed': return 'bg-emerald-100 text-emerald-800'
      case 'invoiced': return 'bg-purple-100 text-purple-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Quotes</h1>
        <Link
          href="/quotes"
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
        >
          + New Quote
        </Link>
      </div>

      {loading ? (
        <p>Loading quotes...</p>
      ) : quotes.length === 0 ? (
        <p className="text-gray-500">No quotes yet. Create your first one.</p>
      ) : (
        <div className="overflow-x-auto border rounded">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left p-3">Quote #</th>
                <th className="text-left p-3">Customer</th>
                <th className="text-left p-3">Title</th>
                <th className="text-left p-3">Status</th>
                <th className="text-right p-3">Total</th>
                <th className="text-left p-3">Date</th>
                <th className="text-left p-3">Days Open</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((quote) => {
                const daysOpen = getDaysOpen(quote.created_at, quote.status)
                const isOld = typeof daysOpen === 'number' && daysOpen > 3

                return (
                  <tr
                    key={quote.id}
                    onClick={() => router.push(`/quotes/${quote.id}`)}
                    className={`border-t hover:bg-blue-50 cursor-pointer ${isOld ? 'bg-yellow-50' : ''}`}
                  >
                    <td className="p-3 font-medium">{quote.quote_number}</td>
                    <td className="p-3">{getCustomerName(quote.customers)}</td>
                    <td className="p-3">{quote.title || '—'}</td>
                    <td className="p-3">
                      <span className={`px-2 py-1 rounded text-xs ${statusColor(quote.status)}`}>
                        {quote.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-3 text-right font-medium">
                      ${Number(quote.total).toFixed(2)}
                    </td>
                    <td className="p-3 text-sm text-gray-600">
                      {new Date(quote.created_at).toLocaleDateString()}
                    </td>
                    <td className="p-3 text-sm font-medium">
                      {daysOpen}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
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

export default function QuotesList() {
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null)
    })
  }, [])

  useEffect(() => {
    if (!userId) return

    async function loadQuotes() {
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
    loadQuotes()
  }, [userId])

  const getCustomerName = (customers: Quote['customers']) => {
    if (!customers) return '—'
    if (Array.isArray(customers)) return customers[0]?.name || '—'
    return customers.name || '—'
  }

  if (loading) return <div className="p-8">Loading quotes...</div>

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">All Quotes</h1>

      <div className="border rounded overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="text-left p-4">Quote #</th>
              <th className="text-left p-4">Customer</th>
              <th className="text-left p-4">Title</th>
              <th className="text-left p-4">Status</th>
              <th className="text-right p-4">Total</th>
            </tr>
          </thead>
          <tbody>
            {quotes.map((quote) => (
              <tr 
                key={quote.id} 
                className="border-t hover:bg-gray-50 cursor-pointer"
                onClick={() => router.push(`/quotes/${quote.id}`)}
              >
                <td className="p-4 font-medium">{quote.quote_number}</td>
                <td className="p-4">{getCustomerName(quote.customers)}</td>
                <td className="p-4">{quote.title || '—'}</td>
                <td className="p-4 capitalize">{quote.status.replace('_', ' ')}</td>
                <td className="p-4 text-right font-medium">${Number(quote.total).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
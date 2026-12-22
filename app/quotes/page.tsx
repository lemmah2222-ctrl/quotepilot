'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useRouter } from 'next/navigation'

type Customer = {
  id: string
  name: string
}

type LineItem = {
  description: string
  quantity: number
  unit_price: number
}

export default function NewQuotePage() {
  const router = useRouter()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [customerId, setCustomerId] = useState('')
  const [title, setTitle] = useState('')
  const [lineItems, setLineItems] = useState<LineItem[]>([
    { description: '', quantity: 1, unit_price: 0 }
  ])
  const [saving, setSaving] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null)
    })
  }, [])

  useEffect(() => {
    if (!userId) return

    async function loadCustomers() {
      const { data } = await supabase
        .from('customers')
        .select('id, name')
        .eq('user_id', userId)
        .order('name')

      if (data) setCustomers(data)
    }
    loadCustomers()
  }, [userId])

  function updateLineItem(index: number, field: keyof LineItem, value: string | number) {
    const updated = [...lineItems]
    updated[index] = { ...updated[index], [field]: value }
    setLineItems(updated)
  }

  function addLineItem() {
    setLineItems([...lineItems, { description: '', quantity: 1, unit_price: 0 }])
  }

  function removeLineItem(index: number) {
    setLineItems(lineItems.filter((_, i) => i !== index))
  }

  const subtotal = lineItems.reduce((sum, item) => sum + (Number(item.quantity) * Number(item.unit_price)), 0)
  const taxRate = 0.13
  const taxAmount = subtotal * taxRate
  const total = subtotal + taxAmount

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!userId || !customerId) {
      setMessage('Please select a customer')
      return
    }
    setSaving(true)
    setMessage('')

    const quoteNumber = `Q-${Date.now().toString().slice(-6)}`

    const { data: quote, error: quoteError } = await supabase
      .from('quotes')
      .insert({
        quote_number: quoteNumber,
        customer_id: customerId,
        title: title || null,
        status: 'draft',
        subtotal,
        tax_amount: taxAmount,
        total,
        user_id: userId,
      })
      .select()
      .single()

    if (quoteError || !quote) {
      setMessage('Error creating quote: ' + (quoteError?.message || 'Unknown'))
      setSaving(false)
      return
    }

    const itemsToInsert = lineItems
      .filter(item => item.description.trim())
      .map((item, index) => ({
        quote_id: quote.id,
        description: item.description,
        quantity: Number(item.quantity),
        unit_price: Number(item.unit_price),
        line_total: Number(item.quantity) * Number(item.unit_price),
        sort_order: index,
      }))

    if (itemsToInsert.length > 0) {
      const { error: itemsError } = await supabase
        .from('quote_line_items')
        .insert(itemsToInsert)

      if (itemsError) {
        setMessage('Quote created but error saving line items')
        setSaving(false)
        return
      }
    }

    router.push(`/quotes/${quote.id}`)
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">New Quote</h1>

      {message && (
        <div className="mb-4 p-3 bg-red-100 text-red-700 rounded">{message}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="block text-sm font-medium mb-1">Customer</label>
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            required
            className="w-full border p-2 rounded"
          >
            <option value="">Select a customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Title (optional)</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full border p-2 rounded"
            placeholder="e.g. Roof Replacement"
          />
        </div>

        <div>
          <h2 className="text-lg font-semibold mb-3">Line Items</h2>
          {lineItems.map((item, index) => (
            <div key={index} className="grid grid-cols-12 gap-2 mb-2 items-center">
              <input
                type="text"
                value={item.description}
                onChange={(e) => updateLineItem(index, 'description', e.target.value)}
                placeholder="Description"
                className="col-span-6 border p-2 rounded"
              />
              <input
                type="number"
                value={item.quantity}
                onChange={(e) => updateLineItem(index, 'quantity', e.target.value)}
                className="col-span-2 border p-2 rounded"
                min="0"
                step="0.01"
              />
              <input
                type="number"
                value={item.unit_price}
                onChange={(e) => updateLineItem(index, 'unit_price', e.target.value)}
                className="col-span-3 border p-2 rounded"
                min="0"
                step="0.01"
              />
              <button
                type="button"
                onClick={() => removeLineItem(index)}
                className="col-span-1 text-red-500 text-xl"
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={addLineItem}
            className="text-blue-600 hover:text-blue-800 mt-2"
          >
            + Add Line Item
          </button>
        </div>

        <div className="bg-gray-50 p-4 rounded border text-right space-y-1">
          <div>Subtotal: ${subtotal.toFixed(2)}</div>
          <div>Tax (13%): ${taxAmount.toFixed(2)}</div>
          <div className="text-xl font-bold">Total: ${total.toFixed(2)}</div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="bg-blue-600 text-white px-8 py-3 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Quote'}
        </button>
      </form>
    </div>
  )
}
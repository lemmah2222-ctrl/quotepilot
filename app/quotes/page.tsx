'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

type Customer = {
  id: string
  name: string
}

type LineItem = {
  description: string
  quantity: number
  unit_price: number
}

export default function QuotesPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [selectedCustomer, setSelectedCustomer] = useState('')
  const [title, setTitle] = useState('')
  const [lineItems, setLineItems] = useState<LineItem[]>([
    { description: '', quantity: 1, unit_price: 0 }
  ])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const COMPANY_ID = 'f8698771-013b-4166-8ff3-866438fc7c5e' // ← replace with your real company UUID

  useEffect(() => {
    async function loadCustomers() {
      const { data, error } = await supabase
        .from('customers')
        .select('id, name')
        .order('name')

      if (error) {
        console.error(error)
        setMessage('Error loading customers')
      } else if (data) {
        setCustomers(data)
      }
    }
    loadCustomers()
  }, [])

  function updateLineItem(index: number, field: keyof LineItem, value: string | number) {
    const updated = [...lineItems]
    updated[index] = { ...updated[index], [field]: value }
    setLineItems(updated)
  }

  function addLineItem() {
    setLineItems([...lineItems, { description: '', quantity: 1, unit_price: 0 }])
  }

  function removeLineItem(index: number) {
    if (lineItems.length === 1) return
    setLineItems(lineItems.filter((_, i) => i !== index))
  }

  const subtotal = lineItems.reduce((sum, item) => sum + (Number(item.quantity) * Number(item.unit_price)), 0)
  const taxRate = 0.13
  const taxAmount = subtotal * taxRate
  const total = subtotal + taxAmount

  async function handleSave() {
    if (!selectedCustomer) {
      setMessage('Please select a customer')
      return
    }
    if (lineItems.every(item => !item.description.trim())) {
      setMessage('Please add at least one line item')
      return
    }

    setLoading(true)
    setMessage('')

    const quoteNumber = `Q-${Date.now().toString().slice(-6)}`

    const { data: quote, error: quoteError } = await supabase
      .from('quotes')
      .insert({
        company_id: COMPANY_ID,
        customer_id: selectedCustomer,
        quote_number: quoteNumber,
        title: title || null,
        status: 'draft',
        tax_rate: taxRate,
        subtotal,
        tax_amount: taxAmount,
        total,
      })
      .select()
      .single()

    if (quoteError || !quote) {
      setMessage('Error creating quote: ' + (quoteError?.message || 'Unknown error'))
      setLoading(false)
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

    const { error: itemsError } = await supabase
      .from('quote_line_items')
      .insert(itemsToInsert)

    if (itemsError) {
      setMessage('Quote created but error saving line items: ' + itemsError.message)
    } else {
      setMessage(`Quote ${quoteNumber} saved successfully!`)
      setSelectedCustomer('')
      setTitle('')
      setLineItems([{ description: '', quantity: 1, unit_price: 0 }])
    }

    setLoading(false)
  }

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">Create Quote</h1>

      {message && (
        <div className={`mb-4 p-3 rounded ${message.includes('Error') ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
          {message}
        </div>
      )}

      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Customer</label>
            <select
              value={selectedCustomer}
              onChange={(e) => setSelectedCustomer(e.target.value)}
              className="w-full border p-2 rounded"
            >
              <option value="">Select a customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Quote Title (optional)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Roof Replacement"
              className="w-full border p-2 rounded"
            />
          </div>
        </div>

        <div>
          <h2 className="text-xl font-semibold mb-3">Line Items</h2>
          <div className="space-y-3">
            {lineItems.map((item, index) => (
              <div key={index} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Description"
                  value={item.description}
                  onChange={(e) => updateLineItem(index, 'description', e.target.value)}
                  className="col-span-6 border p-2 rounded"
                />
                <input
                  type="number"
                  placeholder="Qty"
                  value={item.quantity}
                  onChange={(e) => updateLineItem(index, 'quantity', e.target.value)}
                  className="col-span-2 border p-2 rounded"
                  min="0"
                  step="0.01"
                />
                <input
                  type="number"
                  placeholder="Unit Price"
                  value={item.unit_price}
                  onChange={(e) => updateLineItem(index, 'unit_price', e.target.value)}
                  className="col-span-3 border p-2 rounded"
                  min="0"
                  step="0.01"
                />
                <button
                  type="button"
                  onClick={() => removeLineItem(index)}
                  className="col-span-1 text-red-500 hover:text-red-700 text-xl"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={addLineItem}
            className="mt-3 text-blue-600 hover:text-blue-800"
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
          onClick={handleSave}
          disabled={loading}
          className="bg-green-600 text-white px-8 py-3 rounded hover:bg-green-700 disabled:opacity-50"
        >
          {loading ? 'Saving...' : 'Save Quote'}
        </button>
      </div>
    </div>
  )
}
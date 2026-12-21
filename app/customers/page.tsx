'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

type Customer = {
  id: string
  name: string
  email: string | null
  phone: string | null
  created_at: string
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(false)

  async function fetchCustomers() {
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .order('created_at', { ascending: false })

    if (!error && data) {
      setCustomers(data)
    }
  }

  useEffect(() => {
    fetchCustomers()
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return

    setLoading(true)

    const { error } = await supabase.from('customers').insert({
      name,
      email: email || null,
      phone: phone || null,
      company_id: 'f8698771-013b-4166-8ff3-866438fc7c5e', // temporary placeholder
    })

    if (!error) {
      setName('')
      setEmail('')
      setPhone('')
      fetchCustomers()
    } else {
      alert('Error adding customer: ' + error.message)
    }

    setLoading(false)
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">Customers</h1>

      {/* Add Customer Form */}
      <form onSubmit={handleSubmit} className="mb-8 p-6 bg-gray-50 rounded-lg border">
        <h2 className="text-xl font-semibold mb-4">Add New Customer</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input
            type="text"
            placeholder="Customer name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="border p-2 rounded"
            required
          />
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="border p-2 rounded"
          />
          <input
            type="tel"
            placeholder="Phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="border p-2 rounded"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="mt-4 bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? 'Adding...' : 'Add Customer'}
        </button>
      </form>

      {/* Customer List */}
      <div>
        <h2 className="text-xl font-semibold mb-4">All Customers ({customers.length})</h2>
        {customers.length === 0 ? (
          <p className="text-gray-500">No customers yet. Add one above.</p>
        ) : (
          <div className="space-y-3">
            {customers.map((customer) => (
              <div key={customer.id} className="border p-4 rounded bg-white">
                <div className="font-medium">{customer.name}</div>
                <div className="text-sm text-gray-600">
                  {customer.email && <span>{customer.email} • </span>}
                  {customer.phone && <span>{customer.phone}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
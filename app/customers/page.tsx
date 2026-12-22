'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

type Customer = {
  id: string
  name: string
  email: string | null
  phone: string | null
  billing_address: string | null
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [billingAddress, setBillingAddress] = useState('')
  const [saving, setSaving] = useState(false)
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
        .from('customers')
        .select('*')
        .eq('user_id', userId)
        .order('name')

      if (data) setCustomers(data)
      setLoading(false)
    }
    load()
  }, [userId])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!userId) {
      alert('Not logged in')
      return
    }
    setSaving(true)

    const { data, error } = await supabase.from('customers').insert({
      name,
      email: email || null,
      phone: phone || null,
      billing_address: billingAddress || null,
      user_id: userId,
    }).select()

    if (error) {
      alert('Error: ' + error.message)
      console.error(error)
    } else {
      setName('')
      setEmail('')
      setPhone('')
      setBillingAddress('')
      // Reload list
      const { data: list } = await supabase
        .from('customers')
        .select('*')
        .eq('user_id', userId)
        .order('name')
      if (list) setCustomers(list)
    }
    setSaving(false)
  }

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">Customers</h1>

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg border mb-8 space-y-4">
        <h2 className="text-xl font-semibold">Add Customer</h2>
        <input
          type="text"
          placeholder="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="w-full border p-2 rounded"
        />
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border p-2 rounded"
        />
        <input
          type="text"
          placeholder="Phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full border p-2 rounded"
        />
        <textarea
          placeholder="Billing Address"
          value={billingAddress}
          onChange={(e) => setBillingAddress(e.target.value)}
          className="w-full border p-2 rounded"
          rows={2}
        />
        <button
          type="submit"
          disabled={saving}
          className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Add Customer'}
        </button>
      </form>

      {loading ? (
        <p>Loading...</p>
      ) : (
        <div className="border rounded overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left p-3">Name</th>
                <th className="text-left p-3">Email</th>
                <th className="text-left p-3">Phone</th>
                <th className="text-left p-3">Address</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className="p-3">{c.name}</td>
                  <td className="p-3">{c.email || '—'}</td>
                  <td className="p-3">{c.phone || '—'}</td>
                  <td className="p-3">{c.billing_address || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
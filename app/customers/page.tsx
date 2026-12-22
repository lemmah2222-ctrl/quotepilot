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
  const [editingId, setEditingId] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null)
    })
  }, [])

  async function loadCustomers() {
    if (!userId) return
    const { data } = await supabase
      .from('customers')
      .select('*')
      .eq('user_id', userId)
      .order('name')

    if (data) setCustomers(data)
    setLoading(false)
  }

  useEffect(() => {
    loadCustomers()
  }, [userId])

  function startEdit(customer: Customer) {
    setEditingId(customer.id)
    setName(customer.name)
    setEmail(customer.email || '')
    setPhone(customer.phone || '')
    setBillingAddress(customer.billing_address || '')
  }

  function cancelEdit() {
    setEditingId(null)
    setName('')
    setEmail('')
    setPhone('')
    setBillingAddress('')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!userId) {
      alert('Not logged in')
      return
    }
    setSaving(true)

    if (editingId) {
      // Update existing
      const { error } = await supabase
        .from('customers')
        .update({
          name,
          email: email || null,
          phone: phone || null,
          billing_address: billingAddress || null,
        })
        .eq('id', editingId)

      if (error) {
        alert('Error: ' + error.message)
      } else {
        cancelEdit()
        loadCustomers()
      }
    } else {
      // Create new
      const { error } = await supabase.from('customers').insert({
        name,
        email: email || null,
        phone: phone || null,
        billing_address: billingAddress || null,
        user_id: userId,
      })

      if (error) {
        alert('Error: ' + error.message)
      } else {
        cancelEdit()
        loadCustomers()
      }
    }
    setSaving(false)
  }

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">Customers</h1>

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg border mb-8 space-y-4">
        <h2 className="text-xl font-semibold">
          {editingId ? 'Edit Customer' : 'Add Customer'}
        </h2>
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
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : editingId ? 'Update Customer' : 'Add Customer'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={cancelEdit}
              className="border px-6 py-2 rounded hover:bg-gray-50"
            >
              Cancel
            </button>
          )}
        </div>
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
                <th className="text-left p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className="p-3">{c.name}</td>
                  <td className="p-3">{c.email || '—'}</td>
                  <td className="p-3">{c.phone || '—'}</td>
                  <td className="p-3">{c.billing_address || '—'}</td>
                  <td className="p-3">
                    <button
                      onClick={() => startEdit(c)}
                      className="text-blue-600 hover:underline"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
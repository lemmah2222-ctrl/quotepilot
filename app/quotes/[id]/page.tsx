'use client'

import { useEffect, useState, Suspense } from 'react'
import { supabase } from '@/lib/supabase'
import { useParams } from 'next/navigation'
import Link from 'next/link'

type LineItem = {
  id?: string
  description: string
  quantity: number
  unit_price: number
  line_total?: number
}

type Quote = {
  id: string
  quote_number: string
  title: string | null
  status: string
  subtotal: number
  tax_amount: number
  total: number
  notes: string | null
  created_at: string
  customers: { name: string; email: string | null; phone: string | null } | null
  quote_line_items: LineItem[]
  inspection_requested?: boolean
  inspection_date_set?: boolean
  report_completed?: boolean
  report_sent?: boolean
  accepted_notes?: string | null
  declined_notes?: string | null
  materials_notes?: string | null
  scheduled_notes?: string | null
  completed_notes?: string | null
  invoiced_notes?: string | null
  paid_notes?: string | null
  page3_content?: string | null
  page4_content?: string | null
}

type Photo = {
  id?: string
  name: string
  url: string
  caption?: string | null
  category?: string | null
  include_in_report?: boolean
}

type Category = {
  id: string
  name: string
}

const STATUSES = [
  'draft',
  'awaiting_response',
  'accepted',
  'declined',
  'scheduled',
  'completed',
  'invoiced',
  'cancelled'
]

const COMMON_CAPTIONS = [
  'Mortar on hips & ridges are cracking and falling out.',
  'Hip & Ridge transition areas are open allowing water intrusion.',
  'Broken tile on the West End.',
  'Mortar Sliding out',
  'Loose mortar',
  'Crack tile.',
  'Long hip',
  'Mortar on hips & ridge',
]

function QuoteDetailPageContent() {
  const params = useParams()
  const id = params?.id as string

  const [quote, setQuote] = useState<Quote | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [newCategory, setNewCategory] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) return
    loadQuote()
    loadPhotos()
    loadCategories()
  }, [id])

  async function loadQuote() {
    const { data } = await supabase
      .from('quotes')
      .select(`
        *,
        customers ( name, email, phone ),
        quote_line_items (*)
      `)
      .eq('id', id)
      .single()
    if (data) setQuote(data as unknown as Quote)
    setLoading(false)
  }

  async function loadPhotos() {
    const { data } = await supabase
      .from('photos')
      .select('*')
      .eq('quote_id', id)
    if (data) {
      const list = data.map(r => ({
        id: r.id,
        name: r.file_name,
        url: supabase.storage.from('job-photos').getPublicUrl(`${id}/${r.file_name}`).data.publicUrl,
        caption: r.caption,
        category: r.category,
        include_in_report: r.include_in_report
      }))
      setPhotos(list)
    }
  }

  async function loadCategories() {
    const { data } = await supabase
      .from('photo_categories')
      .select('*')
      .order('name')
    if (data) setCategories(data)
  }

  async function addCategory() {
    if (!newCategory.trim()) return
    const { data: { user } } = await supabase.auth.getUser()
    await supabase.from('photo_categories').insert({
      name: newCategory.trim(),
      user_id: user?.id
    })
    setNewCategory('')
    loadCategories()
  }

  async function updatePhotoMeta(photo: Photo, updates: Partial<Photo>) {
    if (!photo.id) return
    await supabase.from('photos').update(updates).eq('id', photo.id)
    loadPhotos()
  }

  async function updateCaption(photo: Photo, caption: string) {
    updatePhotoMeta(photo, { caption })
  }

  if (loading) return <div className="p-8">Loading...</div>
  if (!quote) return <div className="p-8">Quote not found</div>

  const grouped = photos.reduce((g, p) => {
    const cat = p.category || 'Uncategorized'
    if (!g[cat]) g[cat] = []
    g[cat].push(p)
    return g
  }, {} as Record<string, Photo[]>)

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <Link href="/quotes" className="text-blue-600 hover:underline">← Back to Quotes</Link>

      <div className="mt-4 flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold">{quote.quote_number}</h1>
          <p className="text-gray-600">{quote.title || 'Untitled'}</p>
          <p className="text-sm text-gray-500">{quote.customers?.name}</p>
        </div>
        <Link
          href={`/report/${id}`}
          className="bg-red-700 text-white px-4 py-2 rounded hover:bg-red-800"
        >
          View Report
        </Link>
      </div>

      {/* Invoice Buttons */}
      <div className="mt-6 flex gap-3">
        <button
          onClick={() => alert('Drone Invoice – coming next')}
          className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 text-sm"
        >
          Generate Drone Invoice
        </button>
        <button
          onClick={() => alert('Repair Invoice – coming next')}
          className="bg-purple-600 text-white px-4 py-2 rounded hover:bg-purple-700 text-sm"
        >
          Generate Repair Invoice
        </button>
      </div>

      {/* Page 3 & 4 content */}
      <div className="mt-8 grid md:grid-cols-2 gap-6">
        <div>
          <label className="block font-medium mb-1">Page 3 – Inspection Results</label>
          <textarea
            value={quote.page3_content || ''}
            onChange={(e) => setQuote({ ...quote, page3_content: e.target.value })}
            onBlur={async (e) => {
              await supabase.from('quotes').update({ page3_content: e.target.value }).eq('id', id)
            }}
            rows={8}
            className="w-full border rounded p-2 text-sm"
            placeholder="Enter inspection results / repair overview..."
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Page 4 – Options</label>
          <textarea
            value={quote.page4_content || ''}
            onChange={(e) => setQuote({ ...quote, page4_content: e.target.value })}
            onBlur={async (e) => {
              await supabase.from('quotes').update({ page4_content: e.target.value }).eq('id', id)
            }}
            rows={8}
            className="w-full border rounded p-2 text-sm"
            placeholder="Enter options..."
          />
        </div>
      </div>

      {/* Photos */}
      <div className="mt-10">
        <h2 className="text-xl font-bold mb-4">Job Photos</h2>

        <div className="flex gap-2 mb-4">
          <input
            type="text"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="Add new category..."
            className="border p-2 rounded flex-1"
          />
          <button onClick={addCategory} className="bg-gray-800 text-white px-4 py-2 rounded">Add</button>
        </div>

        <div className="mb-6">
          <label className="block mb-1">Upload Photo</label>
          <input
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (!file) return
              const fileName = `${Date.now()}-${file.name}`
              await supabase.storage.from('job-photos').upload(`${id}/${fileName}`, file)
              const { data: { user } } = await supabase.auth.getUser()
              await supabase.from('photos').insert({
                quote_id: id,
                file_name: fileName,
                user_id: user?.id
              })
              loadPhotos()
            }}
          />
        </div>

        {Object.entries(grouped).map(([category, categoryPhotos]) => (
          <div key={category} className="mb-8">
            <h3 className="font-semibold mb-3 capitalize">{category}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {categoryPhotos.map((photo) => (
                <div key={photo.name} className="border rounded p-3">
                  <img src={photo.url} alt="" className="w-full h-48 object-cover rounded" />
                  <div className="mt-2 space-y-2">
                    <select
                      value={photo.category || ''}
                      onChange={(e) => updatePhotoMeta(photo, { category: e.target.value })}
                      className="w-full border p-2 rounded text-sm"
                    >
                      <option value="">No category</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.name}>{cat.name}</option>
                      ))}
                    </select>

                    {/* Caption dropdown + free text */}
                    <select
                      value={COMMON_CAPTIONS.includes(photo.caption || '') ? photo.caption || '' : ''}
                      onChange={(e) => updateCaption(photo, e.target.value)}
                      className="w-full border p-2 rounded text-sm"
                    >
                      <option value="">Select a common caption...</option>
                      {COMMON_CAPTIONS.map((cap) => (
                        <option key={cap} value={cap}>{cap}</option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={photo.caption || ''}
                      onChange={(e) => updateCaption(photo, e.target.value)}
                      onBlur={(e) => updateCaption(photo, e.target.value)}
                      placeholder="Or type a custom caption..."
                      className="w-full border p-2 rounded text-sm"
                    />

                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={photo.include_in_report || false}
                        onChange={(e) => updatePhotoMeta(photo, { include_in_report: e.target.checked })}
                      />
                      Include in report / invoice
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function QuoteDetailPage() {
  return (
    <Suspense fallback={<div className="p-8">Loading...</div>}>
      <QuoteDetailPageContent />
    </Suspense>
  )
}
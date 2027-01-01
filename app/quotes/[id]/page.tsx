'use client'

import { useEffect, useState, Suspense } from 'react'
import { supabase } from '@/lib/supabase'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import jsPDF from 'jspdf'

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
  customers: { name: string; email: string | null; phone: string | null; billing_address: string | null } | null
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

  // Invoice modal state
  const [showInvoiceModal, setShowInvoiceModal] = useState(false)
  const [invoiceType, setInvoiceType] = useState<'drone' | 'repair' | null>(null)
  const [invoiceDescription, setInvoiceDescription] = useState('')
  const [invoiceAmount, setInvoiceAmount] = useState('')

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
        customers ( name, email, phone, billing_address ),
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

  function openInvoiceModal(type: 'drone' | 'repair') {
    setInvoiceType(type)
    if (type === 'drone') {
      setInvoiceDescription('Complete Drone Roof Inspection, Report and Repairs Quotation')
      setInvoiceAmount('125.00')
    } else {
      const page3 = quote?.page3_content || ''
      const quoteNum = quote?.quote_number || ''

      let netAmount = ''
      const patterns = [
        /Price:\s*\$?([\d,]+\.?\d*)\s*plus GST/i,
        /\$([\d,]+\.?\d*)\s*plus GST/i,
        /less \$[\d,]+\.?\d*.*?Price:\s*\$?([\d,]+\.?\d*)/i,
      ]
      for (const pattern of patterns) {
        const match = page3.match(pattern)
        if (match) {
          netAmount = match[1].replace(/,/g, '')
          break
        }
      }

      let pricingSentence = ''
      const sentenceMatch = page3.match(/(Price to complete[\s\S]*?GST\.?)|(Complete concrete[\s\S]*?GST\.?)/i)
      if (sentenceMatch) {
        pricingSentence = sentenceMatch[0].trim()
      }

      let description = `Complete concrete roof tile and accessories repairs according to quotation ${quoteNum}.`
      if (pricingSentence) {
        description += ' ' + pricingSentence
      } else {
        description += ' ' + page3.slice(-150).trim()
      }

      setInvoiceDescription(description)
      setInvoiceAmount(netAmount || quote?.total?.toString() || '0.00')
    }
    setShowInvoiceModal(true)
  }

  const amountNum = parseFloat(invoiceAmount) || 0
  const gst = amountNum * 0.05
  const total = amountNum + gst

  async function saveInvoice() {
    if (!invoiceType || !quote) return
    const { error } = await supabase.from('invoices').insert({
      quote_id: id,
      type: invoiceType,
      description: invoiceDescription,
      amount: amountNum,
      gst_amount: gst,
      total: total,
    })
    if (error) {
      alert('Error saving invoice: ' + error.message)
    } else {
      alert('Invoice saved!')
      setShowInvoiceModal(false)
    }
  }

  async function sendInvoice() {
    if (!quote || !invoiceType || !quote.customers?.email) {
      alert('Customer email is missing')
      return
    }

    // Save first
    const { error: saveError } = await supabase.from('invoices').insert({
      quote_id: id,
      type: invoiceType,
      description: invoiceDescription,
      amount: amountNum,
      gst_amount: gst,
      total: total,
    })

    if (saveError) {
      alert('Error saving invoice: ' + saveError.message)
      return
    }

    // Call API to send email
    const res = await fetch('/api/send-invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quoteId: id,
        type: invoiceType,
        description: invoiceDescription,
        amount: amountNum,
        customerEmail: quote.customers.email,
        customerName: quote.customers.name,
        quoteNumber: quote.quote_number,
      }),
    })

    if (res.ok) {
      alert('Invoice sent!')
      setShowInvoiceModal(false)
    } else {
      const err = await res.json()
      alert('Failed to send invoice: ' + (err.error || 'Unknown error'))
    }
  }

  function generateInvoicePDF() {
    if (!quote || !invoiceType) return

    const doc = new jsPDF()
    const customer = quote.customers

    try { doc.addImage('/logo.png', 'PNG', 14, 10, 30, 10) } catch (e) {}
    doc.setFontSize(18)
    doc.setFont('helvetica', 'bold')
    doc.text('INVOICE', 150, 16)

    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text('269 7th Street S.W.', 14, 28)
    doc.text('Medicine Hat, AB T1A 4K2', 14, 33)
    doc.text('Tel: 403-952-1173   Email: certiroofs@shaw.ca', 14, 40)

    doc.text(`Invoice No: ${quote.quote_number}`, 140, 28)
    doc.text(`Date: ${new Date().toLocaleDateString()}`, 140, 33)

    doc.setDrawColor(0)
    doc.setLineWidth(0.5)
    doc.line(14, 46, 196, 46)

    let y = 56
    doc.setFont('helvetica', 'bold')
    doc.text('To:', 14, y)
    doc.setFont('helvetica', 'normal')
    doc.text(customer?.name || '', 28, y)
    y += 5
    if (customer?.billing_address) {
      const addrLines = doc.splitTextToSize(customer.billing_address, 70)
      doc.text(addrLines, 28, y)
      y += addrLines.length * 5
    }
    if (customer?.phone) { doc.text(customer.phone, 28, y); y += 5 }
    if (customer?.email) doc.text(customer.email, 28, y)

    doc.setFont('helvetica', 'bold')
    doc.text('Project:', 110, 56)
    doc.setFont('helvetica', 'normal')
    doc.text(customer?.name || '', 130, 56)
    if (customer?.billing_address) {
      const rightAddr = doc.splitTextToSize(customer.billing_address, 65)
      doc.text(rightAddr, 130, 61)
    }

    y = 90
    doc.setFont('helvetica', 'bold')
    doc.text('Description', 14, y)
    doc.text('Amount', 160, y)
    y += 6
    doc.setLineWidth(0.3)
    doc.line(14, y, 196, y)
    y += 8

    doc.setFont('helvetica', 'normal')
    const descLines = doc.splitTextToSize(invoiceDescription, 130)
    doc.text(descLines, 14, y)

    const amountNumLocal = parseFloat(invoiceAmount) || 0
    const gstLocal = amountNumLocal * 0.05
    const totalLocal = amountNumLocal + gstLocal

    doc.text(`$${amountNumLocal.toFixed(2)}`, 160, y)
    y += descLines.length * 5 + 10

    doc.text('Price:', 140, y)
    doc.text(`$${amountNumLocal.toFixed(2)}`, 160, y)
    y += 6
    doc.text('GST:', 140, y)
    doc.text(`$${gstLocal.toFixed(2)}`, 160, y)
    y += 10

    doc.setFontSize(9)
    doc.text('Payment can be made either by cheque or eTransfer to certiroofs@shaw.ca', 14, y + 20)

    y = 250
    doc.setLineWidth(0.5)
    doc.line(14, y, 196, y)
    doc.setFontSize(10)
    doc.setFont('helvetica', 'bold')
    doc.text('DUE AND PAYABLE UPON RECEIPT OF THIS INVOICE.', 14, y + 8)
    doc.text('2% Accumulating interest per month charged on all overdue accounts.', 14, y + 14)
    doc.text('Total Amount:', 130, y + 8)
    doc.text(`$${totalLocal.toFixed(2)}`, 160, y + 8)

    doc.save(`${quote.quote_number}-${invoiceType}-Invoice.pdf`)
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
          onClick={() => openInvoiceModal('drone')}
          className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 text-sm"
        >
          Generate Drone Invoice
        </button>
        <button
          onClick={() => openInvoiceModal('repair')}
          className="bg-purple-600 text-white px-4 py-2 rounded hover:bg-purple-700 text-sm"
        >
          Generate Repair Invoice
        </button>
      </div>

      {/* Invoice Modal */}
      {showInvoiceModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 max-w-lg w-full">
            <h2 className="text-xl font-bold mb-4">
              {invoiceType === 'drone' ? 'Drone Inspection Invoice' : 'Repair Invoice'}
            </h2>

            <label className="block text-sm font-medium mb-1">Description</label>
            <textarea
              value={invoiceDescription}
              onChange={(e) => setInvoiceDescription(e.target.value)}
              rows={4}
              className="w-full border rounded p-2 text-sm mb-4"
            />

            <label className="block text-sm font-medium mb-1">Amount (before GST)</label>
            <input
              type="number"
              step="0.01"
              value={invoiceAmount}
              onChange={(e) => setInvoiceAmount(e.target.value)}
              className="w-full border rounded p-2 text-sm mb-4"
            />

            <div className="text-sm space-y-1 mb-4 bg-gray-50 p-3 rounded">
              <div className="flex justify-between"><span>Subtotal:</span> <span>${amountNum.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>GST (5%):</span> <span>${gst.toFixed(2)}</span></div>
              <div className="flex justify-between font-bold"><span>Total:</span> <span>${total.toFixed(2)}</span></div>
            </div>

            <div className="flex gap-3 justify-end flex-wrap">
              <button
                onClick={() => setShowInvoiceModal(false)}
                className="px-4 py-2 border rounded text-sm"
              >
                Cancel
              </button>
              <button
                onClick={generateInvoicePDF}
                className="bg-gray-700 text-white px-4 py-2 rounded text-sm hover:bg-gray-800"
              >
                Download PDF
              </button>
              <button
                onClick={sendInvoice}
                className="bg-green-600 text-white px-4 py-2 rounded text-sm hover:bg-green-700"
              >
                Send Invoice
              </button>
              <button
                onClick={saveInvoice}
                className="bg-blue-600 text-white px-4 py-2 rounded text-sm hover:bg-blue-700"
              >
                Save Invoice
              </button>
            </div>
          </div>
        </div>
      )}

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
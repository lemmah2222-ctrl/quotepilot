'use client'

import { useEffect, useState, Suspense } from 'react'
import { supabase } from '@/lib/supabase'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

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
}

type Photo = {
  name: string
  url: string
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

function QuoteDetailPageContent() {
  const params = useParams()
  const id = params?.id as string

  const [quote, setQuote] = useState<Quote | null>(null)
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState('')
  const [lineItems, setLineItems] = useState<LineItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (!id) return

    async function loadQuote() {
      const { data, error } = await supabase
        .from('quotes')
        .select(`
          *,
          customers ( name, email, phone ),
          quote_line_items ( * )
        `)
        .eq('id', id)
        .single()

      if (!error && data) {
        setQuote(data as Quote)
        setTitle(data.title || '')
        setStatus(data.status)
        setLineItems(data.quote_line_items || [])
      }
      setLoading(false)
    }

    loadQuote()
    loadPhotos()
  }, [id])

  async function loadPhotos() {
    if (!id) return
    const { data } = await supabase.storage
      .from('job-photos')
      .list(id)

    if (data) {
      const photoList = data
        .filter(file => file.name !== '.emptyFolderPlaceholder')
        .map(file => ({
          name: file.name,
          url: supabase.storage.from('job-photos').getPublicUrl(`${id}/${file.name}`).data.publicUrl
        }))
      setPhotos(photoList)
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files || !id) return
    setUploading(true)

    const file = e.target.files[0]
    const fileExt = file.name.split('.').pop()
    const fileName = `${Date.now()}.${fileExt}`
    const filePath = `${id}/${fileName}`

    const { error } = await supabase.storage
      .from('job-photos')
      .upload(filePath, file)

    if (error) {
      alert('Upload failed: ' + error.message)
    } else {
      loadPhotos()
    }
    setUploading(false)
    e.target.value = ''
  }

  async function deletePhoto(fileName: string) {
    if (!confirm('Delete this photo?')) return
    const { error } = await supabase.storage
      .from('job-photos')
      .remove([`${id}/${fileName}`])

    if (!error) {
      loadPhotos()
    } else {
      alert('Could not delete photo')
    }
  }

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

  async function saveChanges() {
    if (!id) return
    setSaving(true)
    setMessage('')

    const { error: quoteError } = await supabase
      .from('quotes')
      .update({
        title: title || null,
        status,
        subtotal,
        tax_amount: taxAmount,
        total,
      })
      .eq('id', id)

    if (quoteError) {
      setMessage('Error updating quote: ' + quoteError.message)
      setSaving(false)
      return
    }

    await supabase.from('quote_line_items').delete().eq('quote_id', id)

    const itemsToInsert = lineItems
      .filter(item => item.description.trim())
      .map((item, index) => ({
        quote_id: id,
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
        setMessage('Quote updated but error saving line items: ' + itemsError.message)
        setSaving(false)
        return
      }
    }

    setMessage('Quote updated successfully!')
    setSaving(false)
  }

  async function convertToInvoice() {
    if (!id) return
    setSaving(true)
    setMessage('')

    const { error } = await supabase
      .from('quotes')
      .update({ status: 'invoiced' })
      .eq('id', id)

    if (!error) {
      setStatus('invoiced')
      setMessage('Converted to Invoice')
      downloadInvoicePDF()
    } else {
      setMessage('Error converting to invoice')
    }
    setSaving(false)
  }

  function downloadPDF() {
    if (!quote) return

    const doc = new jsPDF()

    try {
      doc.addImage('/logo.png', 'PNG', 14, 10, 50, 15)
    } catch (e) {}

    doc.setFontSize(14)
    doc.setFont('helvetica', 'bold')
    doc.text('CertiRoofs Inc.', 70, 18)
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text('Professional Roofing Services', 70, 24)

    doc.setFontSize(18)
    doc.setFont('helvetica', 'bold')
    doc.text('QUOTE', 150, 20)
    doc.setFontSize(11)
    doc.setFont('helvetica', 'normal')
    doc.text(quote.quote_number, 150, 27)

    doc.setFontSize(11)
    doc.text(`Customer: ${quote.customers?.name || ''}`, 14, 50)
    if (quote.customers?.email) doc.text(`Email: ${quote.customers.email}`, 14, 56)
    if (quote.customers?.phone) doc.text(`Phone: ${quote.customers.phone}`, 14, 62)
    doc.text(`Date: ${new Date(quote.created_at).toLocaleDateString()}`, 140, 50)
    if (title) {
      doc.setFont('helvetica', 'bold')
      doc.text(title, 14, 72)
    }

    const tableData = lineItems.map(item => [
      item.description,
      item.quantity.toString(),
      `$${Number(item.unit_price).toFixed(2)}`,
      `$${(Number(item.quantity) * Number(item.unit_price)).toFixed(2)}`
    ])

    autoTable(doc, {
      startY: 80,
      head: [['Description', 'Qty', 'Unit Price', 'Total']],
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [185, 28, 28] },
    })

    const finalY = (doc as any).lastAutoTable.finalY + 12
    doc.setFontSize(11)
    doc.setFont('helvetica', 'normal')
    doc.text(`Subtotal: $${subtotal.toFixed(2)}`, 140, finalY)
    doc.text(`Tax: $${taxAmount.toFixed(2)}`, 140, finalY + 7)
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text(`Total: $${total.toFixed(2)}`, 140, finalY + 16)

    doc.setFontSize(9)
    doc.setFont('helvetica', 'italic')
    doc.text('Thank you for choosing CertiRoofs Inc.', 14, 280)

    doc.save(`${quote.quote_number}-CertiRoofs.pdf`)
  }

  function downloadInvoicePDF() {
    if (!quote) return

    const doc = new jsPDF()

    try {
      doc.addImage('/logo.png', 'PNG', 14, 10, 50, 15)
    } catch (e) {}

    doc.setFontSize(14)
    doc.setFont('helvetica', 'bold')
    doc.text('CertiRoofs Inc.', 70, 18)
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text('Professional Roofing Services', 70, 24)

    doc.setFontSize(18)
    doc.setFont('helvetica', 'bold')
    doc.text('INVOICE', 145, 20)
    doc.setFontSize(11)
    doc.setFont('helvetica', 'normal')
    doc.text(quote.quote_number.replace('Q-', 'INV-'), 145, 27)

    doc.setFontSize(11)
    doc.text(`Customer: ${quote.customers?.name || ''}`, 14, 50)
    if (quote.customers?.email) doc.text(`Email: ${quote.customers.email}`, 14, 56)
    if (quote.customers?.phone) doc.text(`Phone: ${quote.customers.phone}`, 14, 62)
    doc.text(`Invoice Date: ${new Date().toLocaleDateString()}`, 140, 50)
    if (title) {
      doc.setFont('helvetica', 'bold')
      doc.text(title, 14, 72)
    }

    const tableData = lineItems.map(item => [
      item.description,
      item.quantity.toString(),
      `$${Number(item.unit_price).toFixed(2)}`,
      `$${(Number(item.quantity) * Number(item.unit_price)).toFixed(2)}`
    ])

    autoTable(doc, {
      startY: 80,
      head: [['Description', 'Qty', 'Unit Price', 'Total']],
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [185, 28, 28] },
    })

    const finalY = (doc as any).lastAutoTable.finalY + 12
    doc.setFontSize(11)
    doc.setFont('helvetica', 'normal')
    doc.text(`Subtotal: $${subtotal.toFixed(2)}`, 140, finalY)
    doc.text(`Tax: $${taxAmount.toFixed(2)}`, 140, finalY + 7)
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text(`Amount Due: $${total.toFixed(2)}`, 140, finalY + 16)

    doc.setFontSize(9)
    doc.setFont('helvetica', 'italic')
    doc.text('Payment due within 30 days. Thank you for your business!', 14, 280)

    doc.save(`${quote.quote_number.replace('Q-', 'INV-')}-Invoice.pdf`)
  }

  if (loading) return <div className="p-8">Loading...</div>
  if (!quote) return <div className="p-8">Quote not found</div>

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="mb-6 flex justify-between items-center">
        <Link href="/quotes-list" className="text-blue-600 hover:underline">
          ← Back to Quotes
        </Link>
        <div className="flex gap-3">
          <button
            onClick={downloadPDF}
            className="bg-gray-800 text-white px-4 py-2 rounded hover:bg-gray-900"
          >
            Download Quote PDF
          </button>
          <button
            onClick={convertToInvoice}
            disabled={saving || status === 'invoiced'}
            className="bg-purple-600 text-white px-4 py-2 rounded hover:bg-purple-700 disabled:opacity-50"
          >
            {status === 'invoiced' ? 'Invoiced' : 'Convert to Invoice'}
          </button>
        </div>
      </div>

      {message && (
        <div className={`mb-4 p-3 rounded ${message.includes('Error') ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
          {message}
        </div>
      )}

      <div className="mb-6">
        <h1 className="text-3xl font-bold">{quote.quote_number}</h1>
        <p className="text-gray-600 mt-1">
          Customer: {quote.customers?.name}
          {quote.customers?.email && ` • ${quote.customers.email}`}
          {quote.customers?.phone && ` • ${quote.customers.phone}`}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <label className="block text-sm font-medium mb-1">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full border p-2 rounded"
          />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full border p-2 rounded"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s.replace('_', ' ')}</option>
            ))}
          </select>
        </div>
      </div>

      <h2 className="text-xl font-semibold mb-3">Line Items</h2>
      <div className="space-y-3 mb-4">
        {lineItems.map((item, index) => (
          <div key={index} className="grid grid-cols-12 gap-2 items-center">
            <input
              type="text"
              value={item.description}
              onChange={(e) => updateLineItem(index, 'description', e.target.value)}
              className="col-span-6 border p-2 rounded"
              placeholder="Description"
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
      </div>
      <button
        type="button"
        onClick={addLineItem}
        className="text-blue-600 hover:text-blue-800 mb-6 block"
      >
        + Add Line Item
      </button>

      <div className="bg-gray-50 p-4 rounded border text-right space-y-1 mb-6">
        <div>Subtotal: ${subtotal.toFixed(2)}</div>
        <div>Tax (13%): ${taxAmount.toFixed(2)}</div>
        <div className="text-xl font-bold">Total: ${total.toFixed(2)}</div>
      </div>

      <button
        onClick={saveChanges}
        disabled={saving}
        className="bg-green-600 text-white px-8 py-3 rounded hover:bg-green-700 disabled:opacity-50 mb-10"
      >
        {saving ? 'Saving...' : 'Save Changes'}
      </button>

      {/* Photo Upload Section */}
      <div className="border-t pt-8">
        <h2 className="text-2xl font-semibold mb-4">Job Photos</h2>
        
        <div className="mb-6">
          <label className="block mb-2 font-medium">Upload Photo</label>
          <input
            type="file"
            accept="image/*"
            onChange={handlePhotoUpload}
            disabled={uploading}
            className="block"
          />
          {uploading && <p className="text-sm text-gray-500 mt-1">Uploading...</p>}
        </div>

        {photos.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {photos.map((photo) => (
              <div key={photo.name} className="border rounded overflow-hidden relative group">
                <img
                  src={photo.url}
                  alt={photo.name}
                  className="w-full h-48 object-cover"
                />
                <button
                  onClick={() => deletePhoto(photo.name)}
                  className="absolute top-2 right-2 bg-red-600 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500">No photos uploaded yet.</p>
        )}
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
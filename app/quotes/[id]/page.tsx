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

type Finding = {
  id?: string
  description: string
  quantity: string
  location?: string
  severity?: string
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

function QuoteDetailPageContent() {
  const params = useParams()
  const id = params?.id as string

  const [quote, setQuote] = useState<Quote | null>(null)
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState('')
  const [lineItems, setLineItems] = useState<LineItem[]>([])
  const [findings, setFindings] = useState<Finding[]>([])
  const [page3Content, setPage3Content] = useState('')
  const [page4Content, setPage4Content] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [uploading, setUploading] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [newCategory, setNewCategory] = useState('')

  // Checklist + notes
  const [inspectionRequested, setInspectionRequested] = useState(false)
  const [inspectionDateSet, setInspectionDateSet] = useState(false)
  const [reportCompleted, setReportCompleted] = useState(false)
  const [reportSent, setReportSent] = useState(false)
  const [acceptedNotes, setAcceptedNotes] = useState('')
  const [declinedNotes, setDeclinedNotes] = useState('')
  const [materialsNotes, setMaterialsNotes] = useState('')
  const [scheduledNotes, setScheduledNotes] = useState('')
  const [completedNotes, setCompletedNotes] = useState('')
  const [invoicedNotes, setInvoicedNotes] = useState('')
  const [paidNotes, setPaidNotes] = useState('')

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null)
    })
  }, [])

  useEffect(() => {
    if (!id) return
    loadQuote()
    loadPhotos()
    loadCategories()
  }, [id, userId])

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
      setInspectionRequested(data.inspection_requested || false)
      setInspectionDateSet(data.inspection_date_set || false)
      setReportCompleted(data.report_completed || false)
      setReportSent(data.report_sent || false)
      setAcceptedNotes(data.accepted_notes || '')
      setDeclinedNotes(data.declined_notes || '')
      setMaterialsNotes(data.materials_notes || '')
      setScheduledNotes(data.scheduled_notes || '')
      setCompletedNotes(data.completed_notes || '')
      setInvoicedNotes(data.invoiced_notes || '')
      setPaidNotes(data.paid_notes || '')
      setPage3Content(data.page3_content || '')
      setPage4Content(data.page4_content || '')

      const { data: findingsData } = await supabase
        .from('inspection_findings')
        .select('*')
        .eq('quote_id', id)
        .order('sort_order')

      setFindings(findingsData || [])
    }
    setLoading(false)
  }

  async function loadCategories() {
    const { data } = await supabase
      .from('photo_categories')
      .select('*')
      .order('name')

    if (data) setCategories(data)
  }

  async function addCategory() {
    if (!newCategory.trim() || !userId) return
    const { data, error } = await supabase
      .from('photo_categories')
      .insert({ name: newCategory.trim(), user_id: userId })
      .select()
      .single()

    if (!error && data) {
      setCategories([...categories, data])
      setNewCategory('')
    }
  }

  async function loadPhotos() {
    if (!id) return

    const { data: files } = await supabase.storage
      .from('job-photos')
      .list(id)

    const { data: photoRecords } = await supabase
      .from('photos')
      .select('*')
      .eq('quote_id', id)

    if (files) {
      const photoList = files
        .filter(file => file.name !== '.emptyFolderPlaceholder')
        .map(file => {
          const record = photoRecords?.find(p => p.file_name === file.name)
          return {
            id: record?.id,
            name: file.name,
            url: supabase.storage.from('job-photos').getPublicUrl(`${id}/${file.name}`).data.publicUrl,
            caption: record?.caption || '',
            category: record?.category || '',
            include_in_report: record?.include_in_report || false
          }
        })
      setPhotos(photoList)
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files || !id || !userId) return
    setUploading(true)

    const file = e.target.files[0]
    const fileExt = file.name.split('.').pop()
    const fileName = `${Date.now()}.${fileExt}`
    const filePath = `${id}/${fileName}`

    const { error: uploadError } = await supabase.storage
      .from('job-photos')
      .upload(filePath, file)

    if (uploadError) {
      alert('Upload failed: ' + uploadError.message)
    } else {
      await supabase.from('photos').insert({
        quote_id: id,
        file_name: fileName,
        user_id: userId,
        caption: '',
        category: '',
        include_in_report: false
      })
      loadPhotos()
    }
    setUploading(false)
    e.target.value = ''
  }

  async function updateCaption(photo: Photo, newCaption: string) {
    if (photo.id) {
      await supabase.from('photos').update({ caption: newCaption }).eq('id', photo.id)
    }
    setPhotos(photos.map(p => p.name === photo.name ? { ...p, caption: newCaption } : p))
  }

  async function updatePhotoMeta(photo: Photo, updates: Partial<Photo>) {
    if (photo.id) {
      await supabase.from('photos').update(updates).eq('id', photo.id)
    }
    setPhotos(photos.map(p => p.name === photo.name ? { ...p, ...updates } : p))
  }

  async function deletePhoto(photo: Photo) {
    if (!confirm('Delete this photo?')) return
    await supabase.storage.from('job-photos').remove([`${id}/${photo.name}`])
    if (photo.id) {
      await supabase.from('photos').delete().eq('id', photo.id)
    }
    loadPhotos()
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

  function updateFinding(index: number, field: keyof Finding, value: string) {
    const updated = [...findings]
    updated[index] = { ...updated[index], [field]: value }
    setFindings(updated)
  }

  function addFinding() {
    setFindings([...findings, { description: '', quantity: '' }])
  }

  function removeFinding(index: number) {
    setFindings(findings.filter((_, i) => i !== index))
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
        inspection_requested: inspectionRequested,
        inspection_date_set: inspectionDateSet,
        report_completed: reportCompleted,
        report_sent: reportSent,
        accepted_notes: acceptedNotes || null,
        declined_notes: declinedNotes || null,
        materials_notes: materialsNotes || null,
        scheduled_notes: scheduledNotes || null,
        completed_notes: completedNotes || null,
        invoiced_notes: invoicedNotes || null,
        paid_notes: paidNotes || null,
        page3_content: page3Content || null,
        page4_content: page4Content || null,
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
      await supabase.from('quote_line_items').insert(itemsToInsert)
    }

    await supabase.from('inspection_findings').delete().eq('quote_id', id)

    const findingsToInsert = findings
      .filter(f => f.description.trim())
      .map((f, index) => ({
        quote_id: id,
        user_id: userId,
        description: f.description.trim(),
        quantity: f.quantity || null,
        location: f.location || null,
        severity: f.severity || null,
        sort_order: index,
      }))

    if (findingsToInsert.length > 0 && userId) {
      await supabase.from('inspection_findings').insert(findingsToInsert)
    }

    setMessage('Quote updated successfully!')
    setSaving(false)
  }

  async function convertToInvoice() {
    if (!id) return
    setSaving(true)
    const { error } = await supabase.from('quotes').update({ status: 'invoiced' }).eq('id', id)
    if (!error) {
      setStatus('invoiced')
      setMessage('Converted to Invoice')
      downloadInvoicePDF()
    }
    setSaving(false)
  }

  function downloadPDF() {
    if (!quote) return
    const doc = new jsPDF()
    try { doc.addImage('/logo.png', 'PNG', 14, 10, 50, 15) } catch (e) {}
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
    try { doc.addImage('/logo.png', 'PNG', 14, 10, 50, 15) } catch (e) {}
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

  const groupedPhotos = photos.reduce((groups, photo) => {
    const cat = photo.category || 'Uncategorized'
    if (!groups[cat]) groups[cat] = []
    groups[cat].push(photo)
    return groups
  }, {} as Record<string, Photo[]>)

  if (loading) return <div className="p-8">Loading...</div>
  if (!quote) return <div className="p-8">Quote not found</div>

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="mb-6 flex justify-between items-center">
        <Link href="/quotes-list" className="text-blue-600 hover:underline">← Back to Quotes</Link>
        <div className="flex gap-3 flex-wrap">
          <Link href={`/report/${id}`} className="bg-teal-600 text-white px-4 py-2 rounded hover:bg-teal-700">
            View Report
          </Link>
          <button onClick={downloadPDF} className="bg-gray-800 text-white px-4 py-2 rounded hover:bg-gray-900">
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

      {/* Progress + Notes */}
      <div className="bg-gray-50 border rounded-lg p-5 mb-8 space-y-4">
        <h2 className="text-lg font-semibold">Progress</h2>

        <label className={`flex items-center gap-3 p-2 rounded ${inspectionRequested ? 'bg-green-100' : ''}`}>
          <input type="checkbox" checked={inspectionRequested} onChange={(e) => setInspectionRequested(e.target.checked)} />
          <span>Inspection Request</span>
        </label>
        <label className={`flex items-center gap-3 p-2 rounded ${inspectionDateSet ? 'bg-green-100' : ''}`}>
          <input type="checkbox" checked={inspectionDateSet} onChange={(e) => setInspectionDateSet(e.target.checked)} />
          <span>Inspection Date</span>
        </label>
        <label className={`flex items-center gap-3 p-2 rounded ${reportCompleted ? 'bg-green-100' : ''}`}>
          <input type="checkbox" checked={reportCompleted} onChange={(e) => setReportCompleted(e.target.checked)} />
          <span>Roof Report / Quotation Completed</span>
        </label>
        <label className={`flex items-center gap-3 p-2 rounded ${reportSent ? 'bg-green-100' : ''}`}>
          <input type="checkbox" checked={reportSent} onChange={(e) => setReportSent(e.target.checked)} />
          <span>Roof Report / Quotation Sent Out</span>
        </label>

        <div className={`p-3 rounded border ${status === 'accepted' ? 'bg-green-50 border-green-200' : 'bg-white'}`}>
          <div className="font-medium mb-2">Accepted</div>
          <textarea value={acceptedNotes} onChange={(e) => setAcceptedNotes(e.target.value)} placeholder="Notes..." className="w-full border p-2 rounded text-sm" rows={2} />
        </div>

        <div className={`p-3 rounded border ${status === 'declined' ? 'bg-red-50 border-red-200' : 'bg-white'}`}>
          <div className="font-medium mb-2">Declined</div>
          <textarea value={declinedNotes} onChange={(e) => setDeclinedNotes(e.target.value)} placeholder="Notes..." className="w-full border p-2 rounded text-sm" rows={2} />
        </div>

        <div className="p-3 rounded border bg-white">
          <div className="font-medium mb-2">Material & Tools List</div>
          <textarea value={materialsNotes} onChange={(e) => setMaterialsNotes(e.target.value)} placeholder="Notes..." className="w-full border p-2 rounded text-sm" rows={2} />
        </div>

        <div className={`p-3 rounded border ${status === 'scheduled' ? 'bg-blue-50 border-blue-200' : 'bg-white'}`}>
          <div className="font-medium mb-2">Scheduled</div>
          <textarea value={scheduledNotes} onChange={(e) => setScheduledNotes(e.target.value)} placeholder="Notes..." className="w-full border p-2 rounded text-sm" rows={2} />
        </div>

        <div className={`p-3 rounded border ${status === 'completed' ? 'bg-green-50 border-green-200' : 'bg-white'}`}>
          <div className="font-medium mb-2">Completed</div>
          <textarea value={completedNotes} onChange={(e) => setCompletedNotes(e.target.value)} placeholder="Notes..." className="w-full border p-2 rounded text-sm" rows={2} />
        </div>

        <div className={`p-3 rounded border ${status === 'invoiced' ? 'bg-purple-50 border-purple-200' : 'bg-white'}`}>
          <div className="font-medium mb-2">Invoiced</div>
          <textarea value={invoicedNotes} onChange={(e) => setInvoicedNotes(e.target.value)} placeholder="Notes..." className="w-full border p-2 rounded text-sm" rows={2} />
        </div>

        <div className="p-3 rounded border bg-white">
          <div className="font-medium mb-2">Paid</div>
          <textarea value={paidNotes} onChange={(e) => setPaidNotes(e.target.value)} placeholder="Notes..." className="w-full border p-2 rounded text-sm" rows={2} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <label className="block text-sm font-medium mb-1">Title</label>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full border p-2 rounded" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full border p-2 rounded">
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
            <input type="text" value={item.description} onChange={(e) => updateLineItem(index, 'description', e.target.value)} className="col-span-6 border p-2 rounded" placeholder="Description" />
            <input type="number" value={item.quantity} onChange={(e) => updateLineItem(index, 'quantity', e.target.value)} className="col-span-2 border p-2 rounded" min="0" step="0.01" />
            <input type="number" value={item.unit_price} onChange={(e) => updateLineItem(index, 'unit_price', e.target.value)} className="col-span-3 border p-2 rounded" min="0" step="0.01" />
            <button type="button" onClick={() => removeLineItem(index)} className="col-span-1 text-red-500 text-xl">×</button>
          </div>
        ))}
      </div>
      <button type="button" onClick={addLineItem} className="text-blue-600 hover:text-blue-800 mb-6 block">+ Add Line Item</button>

      {/* Inspection Findings */}
      <h2 className="text-xl font-semibold mb-3 mt-8">Inspection Findings</h2>
      <div className="space-y-3 mb-4">
        {findings.map((finding, index) => (
          <div key={index} className="grid grid-cols-12 gap-2 items-center">
            <input
              type="text"
              value={finding.description}
              onChange={(e) => updateFinding(index, 'description', e.target.value)}
              className="col-span-6 border p-2 rounded"
              placeholder="Deficiency / finding description"
            />
            <input
              type="text"
              value={finding.quantity}
              onChange={(e) => updateFinding(index, 'quantity', e.target.value)}
              className="col-span-2 border p-2 rounded"
              placeholder="Qty (e.g. 15 lin ft)"
            />
            <input
              type="text"
              value={finding.location || ''}
              onChange={(e) => updateFinding(index, 'location', e.target.value)}
              className="col-span-3 border p-2 rounded"
              placeholder="Location (optional)"
            />
            <button
              type="button"
              onClick={() => removeFinding(index)}
              className="col-span-1 text-red-500 text-xl"
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <button type="button" onClick={addFinding} className="text-blue-600 hover:text-blue-800 mb-6 block">
        + Add Finding
      </button>

      {/* Page 3 & Page 4 Content */}
      <div className="mt-10 space-y-6">
        <div>
          <h2 className="text-xl font-semibold mb-2">Page 3 – Inspection Results / Repair Overview</h2>
          <textarea
            value={page3Content}
            onChange={(e) => setPage3Content(e.target.value)}
            placeholder="Type the full content for Page 3 of the report here (deficiencies, quantities, pricing, etc.)..."
            className="w-full border p-3 rounded text-sm"
            rows={12}
          />
        </div>

        <div>
          <h2 className="text-xl font-semibold mb-2">Page 4 – Options</h2>
          <textarea
            value={page4Content}
            onChange={(e) => setPage4Content(e.target.value)}
            placeholder="Type the full content for Page 4 of the report here (options, alternative repairs, additional pricing, etc.)..."
            className="w-full border p-3 rounded text-sm"
            rows={12}
          />
        </div>
      </div>

      <div className="bg-gray-50 p-4 rounded border text-right space-y-1 mb-6 mt-8">
        <div>Subtotal: ${subtotal.toFixed(2)}</div>
        <div>Tax (13%): ${taxAmount.toFixed(2)}</div>
        <div className="text-xl font-bold">Total: ${total.toFixed(2)}</div>
      </div>

      <button onClick={saveChanges} disabled={saving} className="bg-green-600 text-white px-8 py-3 rounded hover:bg-green-700 disabled:opacity-50 mb-10">
        {saving ? 'Saving...' : 'Save Changes'}
      </button>

      <div className="border-t pt-8">
        <h2 className="text-2xl font-semibold mb-4">Job Photos</h2>

        <div className="mb-6 flex gap-2 max-w-md">
          <input
            type="text"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="Add new category..."
            className="flex-1 border p-2 rounded text-sm"
          />
          <button onClick={addCategory} className="bg-gray-800 text-white px-4 py-2 rounded text-sm hover:bg-gray-900">
            Add
          </button>
        </div>
        
        <div className="mb-6">
          <label className="block mb-2 font-medium">Upload Photo</label>
          <input type="file" accept="image/*" onChange={handlePhotoUpload} disabled={uploading} className="block" />
          {uploading && <p className="text-sm text-gray-500 mt-1">Uploading...</p>}
        </div>

        {photos.length > 0 ? (
          <div className="space-y-10">
            {Object.entries(groupedPhotos).map(([category, categoryPhotos]) => (
              <div key={category}>
                <h3 className="text-xl font-semibold mb-4 capitalize border-b pb-2">{category}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {categoryPhotos.map((photo) => (
                    <div key={photo.name} className="border rounded-lg overflow-hidden">
                      <div className="relative group">
                        <img src={photo.url} alt={photo.caption || photo.name} className="w-full h-64 object-cover" />
                        {photo.category && (
                          <div className="absolute top-2 left-2 bg-black/70 text-white text-xs px-2 py-1 rounded">
                            {photo.category}
                          </div>
                        )}
                        <button
                          onClick={() => deletePhoto(photo)}
                          className="absolute top-2 right-2 bg-red-600 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          Delete
                        </button>
                      </div>
                      <div className="p-3 space-y-2">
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
                        <input
                          type="text"
                          defaultValue={photo.caption || ''}
                          onBlur={(e) => updateCaption(photo, e.target.value)}
                          placeholder="Add a caption..."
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
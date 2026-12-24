'use client'

import { useEffect, useState, Suspense } from 'react'
import { supabase } from '@/lib/supabase'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

type Photo = {
  name: string
  url: string
  caption?: string | null
  category?: string | null
}

type Quote = {
  id: string
  quote_number: string
  title: string | null
  created_at: string
  customers: { name: string; email: string | null; phone: string | null; billing_address: string | null } | { name: string; email: string | null; phone: string | null; billing_address: string | null }[] | null
  subtotal: number
  tax_amount: number
  total: number
}

const getCustomer = (customers: Quote['customers']) => {
  if (!customers) return null
  if (Array.isArray(customers)) return customers[0] || null
  return customers
}

function ReportPageContent() {
  const params = useParams()
  const id = params?.id as string

  const [quote, setQuote] = useState<Quote | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) return

    async function load() {
      const { data: quoteData } = await supabase
        .from('quotes')
        .select(`
          id, quote_number, title, created_at, subtotal, tax_amount, total,
          customers ( name, email, phone, billing_address )
        `)
        .eq('id', id)
        .single()

      if (quoteData) setQuote(quoteData as unknown as Quote)

      const { data: photoRecords } = await supabase
        .from('photos')
        .select('*')
        .eq('quote_id', id)
        .eq('include_in_report', true)

      if (photoRecords) {
        const photoList = photoRecords.map(record => ({
          name: record.file_name,
          url: supabase.storage.from('job-photos').getPublicUrl(`${id}/${record.file_name}`).data.publicUrl,
          caption: record.caption,
          category: record.category
        }))
        setPhotos(photoList)
      }
      setLoading(false)
    }

    load()
  }, [id])

  const grouped = photos.reduce((groups, photo) => {
    const cat = photo.category || 'Uncategorized'
    if (!groups[cat]) groups[cat] = []
    groups[cat].push(photo)
    return groups
  }, {} as Record<string, Photo[]>)

  const customer = quote ? getCustomer(quote.customers) : null

  function downloadReportPDF() {
    if (!quote || !customer) return

    const doc = new jsPDF()

    // Logo + Company name on the left
    try { doc.addImage('/logo.png', 'PNG', 14, 10, 35, 10) } catch (e) {}
    doc.setFontSize(14)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(185, 28, 28)
    doc.text('CertiRoofs Inc.', 14, 28)
    doc.setTextColor(0, 0, 0)

    // Address under company name
    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    doc.text('269 7th Street S.W., Medicine Hat, AB T1A 4K2', 14, 33)
    doc.text('Tel: 403-952-1173  •  certiroofs@shaw.ca', 14, 37)

    // Title on the right
    doc.setFontSize(16)
    doc.setFont('helvetica', 'bold')
    doc.text('Roof Inspection Report', 110, 22)

    // Red divider line
    doc.setDrawColor(185, 28, 28)
    doc.setLineWidth(0.8)
    doc.line(14, 42, 196, 42)

    // Project info
    let y = 52
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text(`Date: ${new Date(quote.created_at).toLocaleDateString()}`, 14, y)
    doc.text(`Reference: ${quote.quote_number}`, 120, y)
    y += 7

    doc.text(`Customer: ${customer.name}`, 14, y)
    if (quote.title) doc.text(`Project: ${quote.title}`, 120, y)
    y += 7

    if (customer.billing_address) {
      const addressLines = doc.splitTextToSize(`Address: ${customer.billing_address}`, 100)
      doc.text(addressLines, 14, y)
      y += addressLines.length * 5 + 2
    }

    if (customer.phone) {
      doc.text(`Tel: ${customer.phone}`, 14, y)
      y += 6
    }
    if (customer.email) {
      doc.text(`Email: ${customer.email}`, 14, y)
      y += 6
    }

    y += 8

    // Findings
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('Inspection Results / Repair Overview', 14, y)
    y += 8

    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const findingsText = "The following deficiencies were observed during the roof inspection. The recommended repairs are intended to address current deficiencies and help extend the service life of the roofing system."
    const splitFindings = doc.splitTextToSize(findingsText, 180)
    doc.text(splitFindings, 14, y)
    y += splitFindings.length * 5 + 10

    // Pricing
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('Pricing', 14, y)
    y += 10

    doc.setFontSize(11)
    doc.setFont('helvetica', 'normal')
    doc.text(`Subtotal: $${Number(quote.subtotal).toFixed(2)}`, 140, y)
    y += 7
    doc.text(`Tax: $${Number(quote.tax_amount).toFixed(2)}`, 140, y)
    y += 7
    doc.setFont('helvetica', 'bold')
    doc.text(`Total: $${Number(quote.total).toFixed(2)}`, 140, y)

    // Footer
    doc.setFontSize(8)
    doc.setFont('helvetica', 'italic')
    doc.text(`Copyright ${new Date().getFullYear()} - CertiRoofs Inc. - All Rights Reserved.`, 14, 280)

    doc.save(`${quote.quote_number}-Inspection-Report.pdf`)
  }

  if (loading) return <div className="p-8">Loading report...</div>
  if (!quote) return <div className="p-8">Quote not found</div>

  return (
    <div className="bg-white min-h-screen">
      {/* Header */}
      <div className="border-b-4 border-red-700">
        <div className="max-w-5xl mx-auto px-8 py-6 flex justify-between items-start">
          <div>
            <div className="flex items-center gap-3">
              <div className="text-red-700 text-3xl font-bold">CR</div>
              <div>
                <h1 className="text-2xl font-bold">CertiRoofs Inc.</h1>
                <p className="text-sm text-gray-600">269 7th Street S.W.<br />Medicine Hat, AB T1A 4K2</p>
              </div>
            </div>
          </div>
          <div className="text-right">
            <h2 className="text-2xl font-bold text-red-700">Roof Inspection Report</h2>
            <p className="text-sm mt-1">Tel: 403-952-1173<br />Email: certiroofs@shaw.ca</p>
          </div>
        </div>
      </div>

      {/* Project Info */}
      <div className="max-w-5xl mx-auto px-8 py-6 grid grid-cols-2 gap-8 text-sm">
        <div className="space-y-1">
          <p><span className="font-medium">Date:</span> {new Date(quote.created_at).toLocaleDateString()}</p>
          <p><span className="font-medium">Name:</span> {customer?.name || '—'}</p>
          {customer?.billing_address && <p><span className="font-medium">Address:</span> {customer.billing_address}</p>}
          {customer?.phone && <p><span className="font-medium">Tel:</span> {customer.phone}</p>}
          {customer?.email && <p><span className="font-medium">Email:</span> {customer.email}</p>}
        </div>
        <div className="space-y-1 text-right">
          <p><span className="font-medium">Project:</span> {quote.title || customer?.name}</p>
          <p><span className="font-medium">C.R. Reference:</span> {quote.quote_number}</p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-8 flex justify-between items-center">
        <Link href={`/quotes/${id}`} className="text-blue-600 hover:underline text-sm">← Back to Quote</Link>
        <button
          onClick={downloadReportPDF}
          className="bg-gray-800 text-white px-5 py-2 rounded hover:bg-gray-900 text-sm"
        >
          Download Report PDF
        </button>
      </div>

      {/* Inspection Results */}
      <div className="max-w-5xl mx-auto px-8 py-8">
        <h2 className="text-2xl font-bold border-b-2 border-gray-300 pb-2 mb-6">Inspection Results / Repair Overview</h2>
        
        <div className="prose max-w-none">
          <p className="text-gray-700">
            The following deficiencies were observed during the roof inspection. The recommended repairs are intended to address current deficiencies and help extend the service life of the roofing system.
          </p>
          <div className="mt-6 p-4 bg-gray-50 border rounded">
            <p className="text-gray-500 italic">Detailed findings can be added here (or pulled from notes/line items later).</p>
          </div>
        </div>
      </div>

      {/* Photos */}
      {photos.length > 0 && (
        <div className="max-w-5xl mx-auto px-8 pb-12">
          <h2 className="text-2xl font-bold border-b-2 border-gray-300 pb-2 mb-6">Photos</h2>
          <div className="space-y-10">
            {Object.entries(grouped).map(([category, categoryPhotos]) => (
              <div key={category}>
                <h3 className="text-xl font-semibold mb-4 capitalize">{category}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {categoryPhotos.map((photo) => (
                    <div key={photo.name} className="border rounded overflow-hidden">
                      <img src={photo.url} alt={photo.caption || ''} className="w-full h-72 object-cover" />
                      {photo.caption && (
                        <div className="p-3 text-sm bg-gray-50 border-t">{photo.caption}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pricing Summary */}
      <div className="max-w-5xl mx-auto px-8 pb-12">
        <h2 className="text-2xl font-bold border-b-2 border-gray-300 pb-2 mb-6">Pricing</h2>
        <div className="text-right space-y-1 text-lg">
          <div>Subtotal: ${Number(quote.subtotal).toFixed(2)}</div>
          <div>Tax: ${Number(quote.tax_amount).toFixed(2)}</div>
          <div className="text-2xl font-bold">Total: ${Number(quote.total).toFixed(2)}</div>
        </div>
      </div>

      <div className="text-center text-xs text-gray-500 py-6 border-t">
        Copyright {new Date().getFullYear()} - CertiRoofs Inc. - All Rights Reserved.
      </div>
    </div>
  )
}

export default function ReportPage() {
  return (
    <Suspense fallback={<div className="p-8">Loading...</div>}>
      <ReportPageContent />
    </Suspense>
  )
}
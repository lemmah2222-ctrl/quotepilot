'use client'

import { useEffect, useState, Suspense } from 'react'
import { supabase } from '@/lib/supabase'
import { useParams } from 'next/navigation'
import Link from 'next/link'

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

      <div className="max-w-5xl mx-auto px-8">
        <Link href={`/quotes/${id}`} className="text-blue-600 hover:underline text-sm">← Back to Quote</Link>
      </div>

      {/* Inspection Results */}
      <div className="max-w-5xl mx-auto px-8 py-8">
        <h2 className="text-2xl font-bold border-b-2 border-gray-300 pb-2 mb-6">Inspection Results / Repair Overview</h2>
        
        <div className="prose max-w-none">
          <p className="text-gray-700">
            The following deficiencies were observed during the roof inspection. The recommended repairs are intended to address current deficiencies and help extend the service life of the roofing system.
          </p>
          {/* Placeholder for future detailed findings */}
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
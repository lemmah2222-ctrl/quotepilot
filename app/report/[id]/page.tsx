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
  customers: { name: string } | { name: string }[] | null
}

const getCustomerName = (customers: Quote['customers']) => {
  if (!customers) return '—'
  if (Array.isArray(customers)) return customers[0]?.name || '—'
  return customers.name || '—'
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
        .select(`id, quote_number, title, customers ( name )`)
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

  if (loading) return <div className="p-8">Loading report...</div>
  if (!quote) return <div className="p-8">Quote not found</div>

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="mb-6">
        <Link href={`/quotes/${id}`} className="text-blue-600 hover:underline">← Back to Quote</Link>
      </div>

      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold">Inspection Report</h1>
        <p className="text-xl mt-2">{quote.quote_number}</p>
        <p className="text-gray-600">{getCustomerName(quote.customers)}</p>
        {quote.title && <p className="mt-1">{quote.title}</p>}
      </div>

      {photos.length === 0 ? (
        <p className="text-center text-gray-500">No photos marked for the report yet.</p>
      ) : (
        <div className="space-y-10">
          {Object.entries(grouped).map(([category, categoryPhotos]) => (
            <div key={category}>
              <h2 className="text-2xl font-semibold mb-4 capitalize border-b pb-2">{category}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {categoryPhotos.map((photo) => (
                  <div key={photo.name} className="border rounded-lg overflow-hidden">
                    <img src={photo.url} alt={photo.caption || ''} className="w-full h-64 object-cover" />
                    {photo.caption && (
                      <div className="p-3 text-sm text-gray-700">{photo.caption}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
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
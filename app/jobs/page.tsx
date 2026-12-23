'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'

type Job = {
  id: string
  quote_number: string
  title: string | null
  status: string
  total: number
  created_at: string
  customers: { name: string } | { name: string }[] | null
  photos?: { url: string; category: string | null }[]
}

const getCustomerName = (customers: Job['customers']) => {
  if (!customers) return '—'
  if (Array.isArray(customers)) return customers[0]?.name || '—'
  return customers.name || '—'
}

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null)
    })
  }, [])

  useEffect(() => {
    if (!userId) return

    async function loadJobs() {
      const { data } = await supabase
        .from('quotes')
        .select(`
          id,
          quote_number,
          title,
          status,
          total,
          created_at,
          customers ( name )
        `)
        .eq('user_id', userId)
        .in('status', ['accepted', 'scheduled', 'completed', 'invoiced'])
        .order('created_at', { ascending: false })

      if (data) {
        const jobsWithPhotos = await Promise.all(
          data.map(async (job) => {
            const { data: photoRecords } = await supabase
              .from('photos')
              .select('file_name, category')
              .eq('quote_id', job.id)
              .limit(6)

            const photos = photoRecords?.map(p => ({
              url: supabase.storage.from('job-photos').getPublicUrl(`${job.id}/${p.file_name}`).data.publicUrl,
              category: p.category
            })) || []

            return { ...job, photos }
          })
        )
        setJobs(jobsWithPhotos as Job[])
      }
      setLoading(false)
    }

    loadJobs()
  }, [userId])

  if (loading) return <div className="p-8">Loading jobs...</div>

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">Jobs</h1>

      {jobs.length === 0 ? (
        <p className="text-gray-500">No active jobs yet. Accept a quote to turn it into a job.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {jobs.map((job) => (
            <Link key={job.id} href={`/quotes/${job.id}`}>
              <div className="border rounded-lg overflow-hidden hover:shadow-lg transition-shadow cursor-pointer">
                {job.photos && job.photos.length > 0 ? (
                  <div className="grid grid-cols-3 gap-1 h-40">
                    {job.photos.slice(0, 3).map((photo, i) => (
                      <div key={i} className="relative">
                        <img
                          src={photo.url}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                        {photo.category && (
                          <div className="absolute bottom-1 left-1 bg-black/70 text-white text-xs px-1 rounded">
                            {photo.category}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-40 bg-gray-100 flex items-center justify-center text-gray-400">
                    No photos
                  </div>
                )}

                <div className="p-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <h2 className="font-semibold text-lg">{job.quote_number}</h2>
                      <p className="text-sm text-gray-600">{getCustomerName(job.customers)}</p>
                      {job.title && <p className="text-sm mt-1">{job.title}</p>}
                    </div>
                    <span className={`text-xs px-2 py-1 rounded capitalize ${
                      job.status === 'completed' || job.status === 'invoiced' ? 'bg-green-100 text-green-800' :
                      job.status === 'scheduled' ? 'bg-blue-100 text-blue-800' :
                      'bg-yellow-100 text-yellow-800'
                    }`}>
                      {job.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="mt-3 text-right font-medium">
                    ${Number(job.total).toFixed(2)}
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
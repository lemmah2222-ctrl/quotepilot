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
  photos?: { name: string; url: string }[]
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
          (data as Job[]).map(async (job) => {
            const { data: files } = await supabase.storage
              .from('job-photos')
              .list(job.id)

            const photos = files
              ?.filter(f => f.name !== '.emptyFolderPlaceholder')
              .slice(0, 3)
              .map(file => ({
                name: file.name,
                url: supabase.storage.from('job-photos').getPublicUrl(`${job.id}/${file.name}`).data.publicUrl
              })) || []

            return { ...job, photos }
          })
        )
        setJobs(jobsWithPhotos)
      }
      setLoading(false)
    }
    loadJobs()
  }, [userId])

  const getCustomerName = (customers: Job['customers']) => {
    if (!customers) return '—'
    if (Array.isArray(customers)) return customers[0]?.name || '—'
    return customers.name || '—'
  }

  if (loading) return <div className="p-8">Loading jobs...</div>

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <h1 className="text-3xl font-bold mb-2">Jobs</h1>
      <p className="text-gray-600 mb-6">Accepted and active jobs</p>

      {jobs.length === 0 ? (
        <p className="text-gray-500">No jobs yet. Accept a quote to turn it into a job.</p>
      ) : (
        <div className="grid gap-6">
          {jobs.map((job) => (
            <Link
              key={job.id}
              href={`/quotes/${job.id}`}
              className="block border rounded-lg p-5 hover:bg-gray-50 transition-colors"
            >
              <div className="flex justify-between items-start mb-4">
                <div>
                  <div className="font-semibold text-lg">{job.quote_number}</div>
                  <div className="text-gray-700">{job.title || 'Untitled Job'}</div>
                  <div className="text-sm text-gray-500 mt-1">
                    Customer: {getCustomerName(job.customers)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="capitalize text-sm bg-green-100 text-green-800 px-3 py-1 rounded-full">
                    {job.status.replace('_', ' ')}
                  </div>
                  <div className="font-medium mt-2">${Number(job.total).toFixed(2)}</div>
                </div>
              </div>

              {job.photos && job.photos.length > 0 && (
                <div className="flex gap-2 mt-3">
                  {job.photos.map((photo) => (
                    <img
                      key={photo.name}
                      src={photo.url}
                      alt=""
                      className="w-20 h-20 object-cover rounded"
                    />
                  ))}
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
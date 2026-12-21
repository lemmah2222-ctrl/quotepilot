'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function TestPage() {
  const [status, setStatus] = useState('Checking connection...')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function testConnection() {
      const { data, error } = await supabase
        .from('companies')
        .select('*')
        .limit(1)

      if (error) {
        setError(error.message)
        setStatus('Connection failed')
      } else {
        setStatus('Connection successful!')
      }
    }

    testConnection()
  }, [])

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-4">Supabase Connection Test</h1>
      <p className="text-lg">{status}</p>
      {error && <p className="text-red-500 mt-2">Error: {error}</p>}
    </div>
  )
}
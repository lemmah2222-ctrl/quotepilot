import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import jsPDF from 'jspdf'
import { Resend } from 'resend'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const resend = new Resend(process.env.RESEND_API_KEY)

export async function POST(req: Request) {
  const body = await req.json()
  const { quoteId, type, description, amount, customerEmail, customerName, quoteNumber } = body

  // Generate PDF (simplified version — you can expand it)
  const doc = new jsPDF()
  doc.setFontSize(16)
  doc.text('INVOICE', 150, 16)
  doc.setFontSize(10)
  doc.text(`Invoice No: ${quoteNumber}`, 140, 28)
  doc.text(`To: ${customerName}`, 14, 50)
  doc.text(description, 14, 70)
  doc.text(`Amount: $${amount}`, 14, 90)
  const pdfBuffer = doc.output('arraybuffer')

  // Send email
  const { error } = await resend.emails.send({
    from: 'CertiRoofs <invoices@certiroofs.com>', // change to your verified domain
    to: customerEmail,
    subject: `Invoice ${quoteNumber} from CertiRoofs Inc.`,
    html: `<p>Hi ${customerName},</p><p>Please find your invoice attached.</p>`,
    attachments: [
      {
        filename: `${quoteNumber}-${type}-Invoice.pdf`,
        content: Buffer.from(pdfBuffer),
      },
    ],
  })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Mark as sent
  await supabase
    .from('invoices')
    .update({ sent_at: new Date().toISOString(), sent_to_email: customerEmail })
    .eq('quote_id', quoteId)
    .eq('type', type)
    .order('created_at', { ascending: false })
    .limit(1)

  return NextResponse.json({ success: true })
}
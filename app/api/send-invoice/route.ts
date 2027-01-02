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
  const { quoteId, type, description, amount, customerEmail, customerName, quoteNumber, billingAddress, phone } = body

  const amountNum = parseFloat(amount) || 0
  const gst = amountNum * 0.05
  const total = amountNum + gst

  const doc = new jsPDF()

  // Header
  try { doc.addImage('/logo.png', 'PNG', 14, 10, 30, 10) } catch (e) {}
  doc.setFontSize(18)
  doc.setFont('helvetica', 'bold')
  doc.text('INVOICE', 150, 16)

  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.text('269 7th Street S.W.', 14, 28)
  doc.text('Medicine Hat, AB T1A 4K2', 14, 33)
  doc.text('Tel: 403-952-1173   Email: certiroofs@shaw.ca', 14, 40)

  doc.text(`Invoice No: ${quoteNumber}`, 140, 28)
  doc.text(`Date: ${new Date().toLocaleDateString()}`, 140, 33)

  doc.setDrawColor(0)
  doc.setLineWidth(0.5)
  doc.line(14, 46, 196, 46)

  // To / Project
  let y = 56
  doc.setFont('helvetica', 'bold')
  doc.text('To:', 14, y)
  doc.setFont('helvetica', 'normal')
  doc.text(customerName || '', 28, y)
  y += 5
  if (billingAddress) {
    const addrLines = doc.splitTextToSize(billingAddress, 70)
    doc.text(addrLines, 28, y)
    y += addrLines.length * 5
  }
  if (phone) { doc.text(phone, 28, y); y += 5 }
  if (customerEmail) doc.text(customerEmail, 28, y)

  doc.setFont('helvetica', 'bold')
  doc.text('Project:', 110, 56)
  doc.setFont('helvetica', 'normal')
  doc.text(customerName || '', 130, 56)
  if (billingAddress) {
    const rightAddr = doc.splitTextToSize(billingAddress, 65)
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
  const descLines = doc.splitTextToSize(description || '', 130)
  doc.text(descLines, 14, y)

  doc.text(`$${amountNum.toFixed(2)}`, 160, y)
  y += descLines.length * 5 + 10

  doc.text('Price:', 140, y)
  doc.text(`$${amountNum.toFixed(2)}`, 160, y)
  y += 6
  doc.text('GST:', 140, y)
  doc.text(`$${gst.toFixed(2)}`, 160, y)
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
  doc.text(`$${total.toFixed(2)}`, 160, y + 8)

  const pdfBuffer = doc.output('arraybuffer')

  const { error } = await resend.emails.send({
    from: 'CertiRoofs <invoices@certiroofs.ca>',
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

  await supabase
    .from('invoices')
    .update({ sent_at: new Date().toISOString(), sent_to_email: customerEmail })
    .eq('quote_id', quoteId)
    .eq('type', type)
    .order('created_at', { ascending: false })
    .limit(1)

  return NextResponse.json({ success: true })
}
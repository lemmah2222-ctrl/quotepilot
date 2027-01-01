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
  is_cover_photo?: boolean
  is_main_aerial?: boolean
  is_nsew_aerial?: boolean
}

type Finding = {
  id: string
  description: string
  quantity: string | null
  location: string | null
  severity: string | null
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
  page3_content?: string | null
  page4_content?: string | null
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
  const [findings, setFindings] = useState<Finding[]>([])
  const [loading, setLoading] = useState(true)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return

    async function load() {
      const { data: quoteData } = await supabase
        .from('quotes')
        .select(`
          id, quote_number, title, created_at, subtotal, tax_amount, total,
          page3_content, page4_content,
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
        // Fetch category flags once
        const { data: categories } = await supabase
          .from('photo_categories')
          .select('name, is_cover_photo, is_main_aerial, is_nsew_aerial')

        const categoryFlags = new Map(
          (categories || []).map(c => [c.name, c])
        )

        const photoList = photoRecords.map(record => {
          const flags = categoryFlags.get(record.category) || {}
          return {
            name: record.file_name,
            url: supabase.storage.from('job-photos').getPublicUrl(`${id}/${record.file_name}`).data.publicUrl,
            caption: record.caption,
            category: record.category,
            is_cover_photo: flags.is_cover_photo || false,
            is_main_aerial: flags.is_main_aerial || false,
            is_nsew_aerial: flags.is_nsew_aerial || false,
          }
        })

        setPhotos(photoList)
      }

      const { data: findingsData } = await supabase
        .from('inspection_findings')
        .select('*')
        .eq('quote_id', id)
        .order('sort_order')

      if (findingsData) setFindings(findingsData)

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

  const aerialPhotos = {
    N: photos.find(p => p.is_nsew_aerial === true && (p.caption || '').trim().toUpperCase() === 'N'),
    S: photos.find(p => p.is_nsew_aerial === true && (p.caption || '').trim().toUpperCase() === 'S'),
    E: photos.find(p => p.is_nsew_aerial === true && (p.caption || '').trim().toUpperCase() === 'E'),
    W: photos.find(p => p.is_nsew_aerial === true && (p.caption || '').trim().toUpperCase() === 'W'),
  }

  function downloadReportPDF() {
    if (!quote || !customer) return

    const doc = new jsPDF()

    const drawHeader = (pageNumber?: number) => {
      try { doc.addImage('/logo.png', 'PNG', 14, 8, 40, 12) } catch (e) {}
      doc.setFontSize(8)
      doc.setFont('helvetica', 'normal')
      doc.text('269 7th Street S.W.', 14, 24)
      doc.text('Medicine Hat, AB T1A 4K2', 14, 28)
      doc.setFontSize(14)
      doc.setFont('helvetica', 'bold')
      doc.text('Roof Inspection Report', 110, 18)
      doc.setFontSize(8)
      doc.setFont('helvetica', 'normal')
      doc.text('Tel: 403-952-1173', 140, 24)
      doc.text('Email: certiroofs@shaw.ca', 140, 28)
      if (pageNumber) {
        doc.setFontSize(9)
        doc.text(String(pageNumber), 190, 12)
      }
      doc.setDrawColor(185, 28, 28)
      doc.setLineWidth(0.6)
      doc.line(14, 34, 196, 34)
    }

    const drawFooter = () => {
      doc.setFontSize(7)
      doc.setFont('helvetica', 'italic')
      doc.text(`Copyright ${new Date().getFullYear()} - CertiRoofs Inc. - All Rights Reserved. Do not scan or otherwise copy.`, 14, 285)
    }

    // PAGE 1
    drawHeader(1)
    let y = 42
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text(`Date: ${new Date(quote.created_at).toLocaleDateString()}`, 14, y)
    doc.text(`Project: ${quote.title || customer.name}`, 120, y)
    y += 7
    doc.text(`To: ${customer.name}`, 14, y)
    y += 6
    if (customer.billing_address) {
      const addr = doc.splitTextToSize(customer.billing_address, 80)
      doc.text(addr, 14, y)
      y += addr.length * 5 + 2
    }
    if (customer.phone) { doc.text(`Tel: ${customer.phone}`, 14, y); y += 5 }
    if (customer.email) { doc.text(`Email: ${customer.email}`, 14, y); y += 5 }
    doc.text(`C.R. Reference: ${quote.quote_number}`, 120, 55)

    const coverPhoto = photos.find(p => p.is_cover_photo === true) || photos[0]
    if (coverPhoto) {
      try { doc.addImage(coverPhoto.url, 'JPEG', 14, y + 4, 182, 110) } catch (e) {}
    }
    drawFooter()

    // PAGE 2
    doc.addPage()
    drawHeader(2)
    y = 46
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.text('Trade Qualifications:', 14, y)
    y += 10
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const quals = [
      'Certificate Of Qualification— Roofer. Province Of Alberta. Apprenticeship And Trade Certification Branch.',
      '',
      'Certificate Of Qualification—Roofing, Damp & Waterproofing. Province Of British Columbia.',
      'Ministry Of Advanced Education, Training & Technology. Red Seal.',
      '',
      'Certificate Of Qualification—Roofing, Damp & Waterproofing. Interprovincial—Canada.',
      'Ministry Of Advanced Education, Training & Technology. Red Seal.',
    ]
    quals.forEach(line => {
      if (line) {
        const lines = doc.splitTextToSize(line, 180)
        doc.text(lines, 14, y)
        y += lines.length * 5 + 2
      } else y += 4
    })
    y += 8
    try { doc.addImage('/haag-1.png', 'PNG', 20, y, 45, 45) } catch (e) {}
    try { doc.addImage('/haag-2.png', 'PNG', 75, y, 45, 45) } catch (e) {}
    try { doc.addImage('/haag-3.png', 'PNG', 130, y, 45, 45) } catch (e) {}
    y += 55
    try { doc.addImage('/tile-roofing.png', 'PNG', 20, y, 50, 40) } catch (e) {}
    doc.setFontSize(9)
    doc.text('Certified - Approved Installer.', 80, y + 20)
    drawFooter()

    // PAGE 3
    doc.addPage()
    drawHeader(3)
    y = 46
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('Inspection Results / Repair Overview (1)', 14, y)
    y += 10
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    if (quote.page3_content) {
      const lines = doc.splitTextToSize(quote.page3_content, 180)
      doc.text(lines, 14, y)
    } else {
      doc.setFont('helvetica', 'italic')
      doc.text('No content entered for Page 3 yet.', 14, y)
    }
    drawFooter()

    // PAGE 4
    doc.addPage()
    drawHeader(4)
    y = 46
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('OPTIONS:', 14, y)
    y += 10
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    if (quote.page4_content) {
      const lines = doc.splitTextToSize(quote.page4_content, 180)
      doc.text(lines, 14, y)
    } else {
      doc.setFont('helvetica', 'italic')
      doc.text('No content entered for Page 4 yet.', 14, y)
    }
    drawFooter()

    // PAGE 5
    doc.addPage()
    drawHeader(5)
    y = 46
    doc.setFontSize(16)
    doc.setFont('helvetica', 'bold')
    doc.text('CertiRoofs Inc. – Terms & Conditions', 14, y)
    y += 8
    doc.setFontSize(11)
    doc.setFont('helvetica', 'italic')
    doc.text('(Concrete Roof Tile Repair & Maintenance)', 14, y)
    y += 14
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('1. Quotation Validity', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const validity = 'This quotation is valid for 30 days from the date shown. Pricing, material availability, and scheduling are subject to change after this period unless renewed in writing by CertiRoofs Inc.'
    doc.text(doc.splitTextToSize(validity, 180), 14, y)
    y += 20
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('2. Scope of Work', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const scope = 'Work will be completed strictly as described in the quotation and in the Concrete Roof Tile Repairs & Replacement Scope outlined below. Any additional repairs, materials, or services requested or required due to unforeseen conditions will be billed as extra work at agreed rates and must be approved by the client prior to commencement.'
    doc.text(doc.splitTextToSize(scope, 180), 14, y)
    y += 28
    doc.setFontSize(14)
    doc.setFont('helvetica', 'bold')
    doc.text('Concrete Roof Tile Repairs & Replacement', 14, y)
    y += 6
    doc.text('– Scope of Work', 14, y)
    y += 12
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('3. Field Tile Repairs (Cracked Tiles)', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const fieldRepairs = 'Cracked field concrete roof tiles will be cleaned and repaired using polyurethane sealant applied along or inside the crack. The sealant will be tooled smooth on the tile face for a clean finish. This repair is cosmetic and intended to restore water-shedding capability; it is not a structural replacement.'
    doc.text(doc.splitTextToSize(fieldRepairs, 180), 14, y)
    y += 28
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('4. Field Tile Replacement (Broken Tiles)', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const fieldReplace = 'Field concrete roof tiles that are broken will be removed and replaced with matching or closest-available replacement tiles. Exact colour or profile matches cannot be guaranteed due to aging, discontinued profiles, or manufacturer variations.'
    doc.text(doc.splitTextToSize(fieldReplace, 180), 14, y)
    drawFooter()

    // PAGE 6
    doc.addPage()
    drawHeader(6)
    y = 46
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('5. Hip Cut Tile Repairs & Replacement', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text('Hip cut concrete roof tiles will be repaired only if:', 14, y)
    y += 6
    doc.text('• The tile is cracked or broken in one piece, and', 20, y)
    y += 5
    doc.text('• The broken piece is present and reusable', 20, y)
    y += 8
    const hipText = 'If the tile is broken into multiple pieces or the piece is missing, the tile will be replaced with a new hip-cut tile.'
    doc.text(doc.splitTextToSize(hipText, 180), 14, y)
    y += 16
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('6. Valley Cut Tile Repairs & Replacement', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text('Valley cut concrete roof tiles will be repaired only if:', 14, y)
    y += 6
    doc.text('• The tile is cracked or broken in one piece, and', 20, y)
    y += 5
    doc.text('• The broken piece is present and reusable', 20, y)
    y += 8
    const valleyText = 'If the tile is broken into multiple pieces or the piece is missing, the tile will be replaced with a new valley-cut tile.'
    doc.text(doc.splitTextToSize(valleyText, 180), 14, y)
    y += 16
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('7. Hip & Ridge Cap Tile Repairs', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const hipRidge = 'Cracked hip or ridge cap tiles will be cleaned and repaired using polyurethane sealant applied along or inside the crack and tooled smooth on the face. This repair is cosmetic and intended to restore water-shedding function.'
    doc.text(doc.splitTextToSize(hipRidge, 180), 14, y)
    y += 20
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('8. Mortar Bed Repairs (Localized)', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const mortar = 'Where mortar has become dislodged, the area will be cleaned and any sound, intact mortar pieces will be reinstalled using polyurethane sealant and tooled for a clean finish. Loose, crumbled, or deteriorated mortar that cannot be reused will be removed and replaced as required.'
    doc.text(doc.splitTextToSize(mortar, 180), 14, y)
    drawFooter()

    // PAGE 7
    doc.addPage()
    drawHeader(7)
    y = 46
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('12. Hidden or Concealed Damage', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const hiddenIntro = 'Concrete tile roofing systems often conceal underlying components that cannot be evaluated without removing tiles. Hidden damage may include:'
    doc.text(doc.splitTextToSize(hiddenIntro, 180), 14, y)
    y += 16
    doc.text('• Compromised or deteriorated underlayment', 20, y)
    y += 5
    doc.text('• Damaged, rotted, or displaced wood battens', 20, y)
    y += 5
    doc.text('• Slipped, fractured, or improperly installed tiles', 20, y)
    y += 5
    doc.text('• Moisture intrusion, mold, or structural deficiencies', 20, y)
    y += 10
    doc.text('These conditions are outside the scope of the initial quotation.', 14, y)
    y += 14
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('13. Notification of Additional Findings', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const notify = 'If hidden or concealed damage is identified during repairs, CertiRoofs Inc. will promptly notify the property owner and provide a revised scope of work and pricing before proceeding.'
    doc.text(doc.splitTextToSize(notify, 180), 14, y)
    y += 18
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('14. Exclusions From Original Quotation', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const exclusions = 'Repairs, materials, or labour required to address hidden or previously concealed damage are not included in the original quotation and will be billed as additional work once approved.'
    doc.text(doc.splitTextToSize(exclusions, 180), 14, y)
    y += 18
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('15. Authorization to Proceed', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const auth = 'No additional repairs outside the original quotation will be performed without the property owner’s approval. CertiRoofs Inc. will maintain full transparency regarding pricing, scope, and timelines for any supplemental work.'
    doc.text(doc.splitTextToSize(auth, 180), 14, y)
    drawFooter()

    // PAGE 8
    doc.addPage()
    drawHeader(8)
    y = 46
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('9. Optional Full Mortar Bed Restoration (Flexim Skim Coat)', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text('If the customer elects a full mortar bed restoration, the process will include:', 14, y)
    y += 6
    doc.text('• Cleaning all existing mortar beds', 20, y)
    y += 5
    doc.text('• Removing loose debris', 20, y)
    y += 5
    doc.text('• Applying a continuous Flexim roof mortar skim coat over all mortar beds', 20, y)
    y += 5
    doc.text('• Tool finishing for a uniform appearance', 20, y)
    y += 8
    doc.text('This is a cosmetic restoration and does not replace underlying structural components.', 14, y)
    y += 14
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('10. Tile Availability & Substitutions', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const tileAvail = 'If original tile profiles are discontinued or unavailable, CertiRoofs Inc. will source the closest possible match. Replacement tiles may vary in colour, texture, or profile.'
    doc.text(doc.splitTextToSize(tileAvail, 180), 14, y)
    y += 18
    doc.setFontSize(14)
    doc.setFont('helvetica', 'bold')
    doc.text('Hidden Damage & Limited Visibility', 14, y)
    y += 10
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('11. Limited Visibility of Aerial Inspections', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const limited = 'CertiRoofs Inc. conducts initial assessments using aerial drone technology. While this method provides a high-resolution overview of the roof system, certain areas may not be fully visible or accessible, including:'
    doc.text(doc.splitTextToSize(limited, 180), 14, y)
    y += 18
    doc.text('• Overhangs and sections beneath primary roof planes', 20, y)
    y += 5
    doc.text('• Areas obstructed by overlapping or interlocking tiles', 20, y)
    y += 5
    doc.text('• Components concealed under the roofing system (underlayment, battens, flashings, structural elements)', 20, y)
    y += 8
    doc.text('Some deficiencies may only become apparent once physical repair work begins.', 14, y)
    drawFooter()

    // PAGE 9
    doc.addPage()
    drawHeader(9)
    y = 46
    doc.setFontSize(14)
    doc.setFont('helvetica', 'bold')
    doc.text('General Terms', 14, y)
    y += 12
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('16. Tile Breakage & Material Limitations', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const breakage = 'Concrete roof tiles become brittle with age. While CertiRoofs Inc. takes every precaution to minimize breakage, incidental tile breakage is unavoidable during roof access and repair. Replacement tiles will be matched as closely as possible; exact matches cannot be guaranteed.'
    doc.text(doc.splitTextToSize(breakage, 180), 14, y)
    y += 22
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('17. Roof Access Requirements', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const access = 'The client must ensure safe and unobstructed access to the work area, including removal of vehicles, furniture, fragile items, and securing pets. CertiRoofs Inc. is not responsible for delays caused by restricted access.'
    doc.text(doc.splitTextToSize(access, 180), 14, y)
    y += 20
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('18. Weather Conditions', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const weather = 'Roofing work is weather-dependent. CertiRoofs Inc. may postpone or reschedule work due to rain, snow, high winds, or unsafe conditions. Such delays do not constitute breach of contract.'
    doc.text(doc.splitTextToSize(weather, 180), 14, y)
    y += 20
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('19. Warranty', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const warranty = 'CertiRoofs Inc. provides a 1-year workmanship warranty on repairs performed unless otherwise stated. Warranty excludes:'
    doc.text(doc.splitTextToSize(warranty, 180), 14, y)
    y += 12
    doc.text('• Pre-existing conditions', 20, y)
    y += 5
    doc.text('• Future tile breakage unrelated to our work', 20, y)
    y += 5
    doc.text('• Damage caused by weather events, ice damming, animals, or third-party contractors', 20, y)
    y += 5
    doc.text('• Issues arising from homeowner modifications or lack of maintenance', 20, y)
    drawFooter()

    // PAGE 10
    doc.addPage()
    drawHeader(10)
    y = 46
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('20. Liability & Property Protection', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const liability = 'CertiRoofs Inc. will take reasonable measures to protect landscaping, gutters, and surrounding property. Minor scuffs, debris, or incidental marks may occur due to the nature of roof work. CertiRoofs Inc. is not responsible for:'
    doc.text(doc.splitTextToSize(liability, 180), 14, y)
    y += 18
    doc.text('• Pre-existing damage', 20, y)
    y += 5
    doc.text('• Fragile landscaping or items left in work areas', 20, y)
    y += 5
    doc.text('• Interior leaks caused by pre-existing roof conditions', 20, y)
    y += 14
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('21. Safety Compliance', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const safety = 'All work will be performed in accordance with Alberta safety regulations and CertiRoofs Inc. safety policies. Clients and occupants must avoid the work area while work is in progress.'
    doc.text(doc.splitTextToSize(safety, 180), 14, y)
    y += 18
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text('22. Acceptance of Terms', 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const acceptance = 'Approval of the quotation, verbally or in writing, constitutes acceptance of these Terms & Conditions and authorizes CertiRoofs Inc. to proceed with the work.'
    doc.text(doc.splitTextToSize(acceptance, 180), 14, y)
    drawFooter()

    // PAGE 11
    doc.addPage()
    drawHeader(11)
    y = 46
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text(`Date: ${new Date(quote.created_at).toLocaleDateString()}`, 14, y)
    doc.text(`Project: ${quote.title || customer.name}`, 120, y)
    y += 6
    doc.text(`To: ${customer.name}`, 14, y)
    y += 5
    if (customer.billing_address) {
      const addr = doc.splitTextToSize(customer.billing_address, 70)
      doc.text(addr, 14, y)
      y += addr.length * 5
    }
    if (customer.phone) { doc.text(`Tel: ${customer.phone}`, 14, y); y += 5 }
    if (customer.email) { doc.text(`Email: ${customer.email}`, 14, y); y += 5 }
    doc.text(`C.R. Reference: ${quote.quote_number}`, 120, 60)

    y = 90
    const mainAerial = photos.find(p => p.is_main_aerial === true)

    if (mainAerial) {
      try {
        doc.addImage(mainAerial.url, 'JPEG', 14, y, 182, 100)
        doc.link(14, y, 182, 100, { url: mainAerial.url })
      } catch (e) {}
    } else {
      doc.setFontSize(10)
      doc.setFont('helvetica', 'italic')
      doc.text('Main Aerial Photo (Category: Main Aerial Link, Caption: Link)', 14, y)
    }

    doc.setFontSize(10)
    doc.setTextColor(0, 0, 255)
    doc.textWithLink('Aerial Photo', 80, y - 8, { url: mainAerial?.url || '#' })
    doc.setTextColor(0, 0, 0)
    doc.text('← Click on Link', 110, y - 8)
    drawFooter()

    // PAGE 12 + Photo Pages
    doc.addPage()
    drawHeader(12)
    let startY = 50
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.text('Aerial Photos', 105, startY, { align: 'center' })
    startY += 12

    const maxWidth = 75
    const maxHeight = 55
    const directions = [
      { caption: 'N', label: 'North' },
      { caption: 'S', label: 'South' },
      { caption: 'E', label: 'East' },
      { caption: 'W', label: 'West' },
    ]

    const addCorrectedImage = (url: string, centerX: number, yPos: number): Promise<{ h: number; x: number; w: number }> => {
      return new Promise((resolve) => {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.onload = () => {
          const canvas = document.createElement('canvas')
          const ctx = canvas.getContext('2d')!
          const needsRotation = img.width > img.height
          if (needsRotation) {
            canvas.width = img.height
            canvas.height = img.width
            ctx.translate(canvas.width / 2, canvas.height / 2)
            ctx.rotate(Math.PI / 2)
            ctx.drawImage(img, -img.width / 2, -img.height / 2)
          } else {
            canvas.width = img.width
            canvas.height = img.height
            ctx.drawImage(img, 0, 0)
          }
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
          const ratio = Math.min(maxWidth / canvas.width, maxHeight / canvas.height)
          const w = canvas.width * ratio
          const h = canvas.height * ratio
          const x = centerX - w / 2
          try { doc.addImage(dataUrl, 'JPEG', x, yPos, w, h) } catch (e) {}
          resolve({ h, x, w })
        }
        img.onerror = () => resolve({ h: 0, x: centerX, w: 0 })
        img.src = url
      })
    }

    const addOrientedPhoto = (url: string, boxX: number, boxY: number, boxW: number, boxH: number): Promise<void> => {
      return new Promise((resolve) => {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.onload = () => {
          const canvas = document.createElement('canvas')
          const ctx = canvas.getContext('2d')!
          const needsRotation = img.width > img.height
          if (needsRotation) {
            canvas.width = img.height
            canvas.height = img.width
            ctx.translate(canvas.width / 2, canvas.height / 2)
            ctx.rotate(Math.PI / 2)
            ctx.drawImage(img, -img.width / 2, -img.height / 2)
          } else {
            canvas.width = img.width
            canvas.height = img.height
            ctx.drawImage(img, 0, 0)
          }
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
          const ratio = Math.min(boxW / canvas.width, boxH / canvas.height)
          const w = canvas.width * ratio
          const h = canvas.height * ratio
          const x = boxX + (boxW - w) / 2
          const y = boxY + (boxH - h) / 2
          try {
            doc.addImage(dataUrl, 'JPEG', x, y, w, h)
            doc.link(x, y, w, h, { url })
          } catch (e) {}
          resolve()
        }
        img.onerror = () => resolve()
        img.src = url
      })
    }

    const processAerials = async () => {
      const positions = [
        { x: 55, y: startY },
        { x: 155, y: startY },
        { x: 55, y: startY + 72 },
        { x: 155, y: startY + 72 },
      ]

      for (let i = 0; i < directions.length; i++) {
        const dir = directions[i]
        const pos = positions[i]
        const photo = photos.find(p =>
          p.is_nsew_aerial === true &&
          (p.caption || '').trim().toUpperCase() === dir.caption
        )

        let usedHeight = maxHeight
        let imgX = pos.x
        let imgW = maxWidth

        if (photo) {
          const result = await addCorrectedImage(photo.url, pos.x, pos.y)
          usedHeight = result.h || maxHeight
          imgX = result.x
          imgW = result.w
          doc.link(imgX, pos.y, imgW, usedHeight, { url: photo.url })
        }

        doc.setFontSize(10)
        doc.setFont('helvetica', 'bold')
        doc.text(dir.label, pos.x, pos.y + usedHeight + 6, { align: 'center' })
      }

      drawFooter()

      // PHOTO PAGES with better fitting + centered captions
      const photoCategories = Object.keys(grouped).filter(cat => {
        const sample = grouped[cat]?.[0]
        return !sample?.is_cover_photo &&
               !sample?.is_main_aerial &&
               !sample?.is_nsew_aerial
      })

      let pageNum = 13

      for (const category of photoCategories) {
        const categoryPhotos = grouped[category] || []
        for (let i = 0; i < categoryPhotos.length; i += 4) {
          doc.addPage()
          drawHeader(pageNum)
          pageNum++

          const batch = categoryPhotos.slice(i, i + 4)
          const positions = [
            { x: 14, y: 50 },
            { x: 110, y: 50 },
            { x: 14, y: 150 },
            { x: 110, y: 150 },
          ]

          for (let idx = 0; idx < batch.length; idx++) {
            const photo = batch[idx]
            const pos = positions[idx]
            if (!pos) continue

            await addOrientedPhoto(photo.url, pos.x, pos.y, 85, 60)

            doc.setFontSize(9)
            doc.setFont('helvetica', 'normal')
            const caption = photo.caption || category
            const captionLines = doc.splitTextToSize(caption, 85)
            doc.text(captionLines, pos.x + 42.5, pos.y + 65, { align: 'center' })
          }

          drawFooter()
        }
      }

      doc.save(`${quote.quote_number}-Inspection-Report.pdf`)
    }

    processAerials()
  }

  if (loading) return <div className="p-8">Loading report...</div>
  if (!quote) return <div className="p-8">Quote not found</div>

  return (
    <div className="bg-white min-h-screen">
      {lightboxUrl && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={() => setLightboxUrl(null)}>
          <div className="relative max-w-5xl max-h-[90vh]">
            <img src={lightboxUrl} alt="Full size" className="max-w-full max-h-[90vh] object-contain rounded" onClick={(e) => e.stopPropagation()} />
            <button onClick={() => setLightboxUrl(null)} className="absolute -top-3 -right-3 bg-white text-black rounded-full w-8 h-8 flex items-center justify-center font-bold shadow">×</button>
          </div>
        </div>
      )}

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

      <div className="max-w-5xl mx-auto px-8 flex justify-between items-center gap-3">
        <Link href={`/quotes/${id}`} className="text-blue-600 hover:underline text-sm">← Back to Quote</Link>
        <div className="flex gap-2">
          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href)
              alert('Report link copied!')
            }}
            className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 text-sm"
          >
            Copy Report Link
          </button>
          <button
            onClick={downloadReportPDF}
            className="bg-gray-800 text-white px-5 py-2 rounded hover:bg-gray-900 text-sm"
          >
            Download Report PDF
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-8 py-8">
        <h2 className="text-2xl font-bold border-b-2 border-gray-300 pb-2 mb-6">Inspection Results / Repair Overview</h2>
        <p className="text-gray-700 mb-6">
          The following deficiencies were observed during the roof inspection. The recommended repairs are intended to address current deficiencies and help extend the service life of the roofing system.
        </p>
        {findings.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="text-left p-3 font-semibold">Description</th>
                  <th className="text-left p-3 font-semibold w-32">Quantity</th>
                  <th className="text-left p-3 font-semibold w-40">Location</th>
                </tr>
              </thead>
              <tbody>
                {findings.map((f) => (
                  <tr key={f.id} className="border-b">
                    <td className="p-3">{f.description}</td>
                    <td className="p-3">{f.quantity || '—'}</td>
                    <td className="p-3">{f.location || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-gray-500 italic">No detailed findings have been entered yet.</p>
        )}
      </div>

      {(aerialPhotos.N || aerialPhotos.S || aerialPhotos.E || aerialPhotos.W) && (
        <div className="max-w-5xl mx-auto px-8 pb-12">
          <h2 className="text-2xl font-bold border-b-2 border-gray-300 pb-2 mb-6">Aerial Photos</h2>
          <div className="grid grid-cols-2 gap-6">
            {(['N', 'S', 'E', 'W'] as const).map((dir) => {
              const photo = aerialPhotos[dir]
              const label = { N: 'North', S: 'South', E: 'East', W: 'West' }[dir]
              return photo ? (
                <div key={dir} className="text-center">
                  <img
                    src={photo.url}
                    alt={label}
                    className="w-full h-64 object-cover rounded border cursor-pointer"
                    onClick={() => setLightboxUrl(photo.url)}
                  />
                  <p className="mt-2 font-medium">{label}</p>
                </div>
              ) : null
            })}
          </div>
        </div>
      )}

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
                      <img
                        src={photo.url}
                        alt={photo.caption || ''}
                        className="w-full h-72 object-cover cursor-pointer"
                        onClick={() => setLightboxUrl(photo.url)}
                      />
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
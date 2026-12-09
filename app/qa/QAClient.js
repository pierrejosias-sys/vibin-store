'use client'

import { useState } from 'react'
import Link from 'next/link'
import SiteHeader from '../components/SiteHeader'
import SiteFooter from '../components/SiteFooter'

export default function FAQPage() {
  const [openIndex, setOpenIndex] = useState(0)

  const faqs = [
    { q: 'How do I track my order?', a: 'Once your order ships, you\'ll receive an email with tracking info. Keep that email — it has your tracking link.' },
    { q: 'What is your return policy?', a: 'Returns are accepted within 30 days of delivery. Items must be unworn with tags attached. You cover return shipping unless the item is defective or we sent the wrong item. See the Returns page to start.' },
    { q: 'How do I find my size?', a: 'Check the size options on the product page. Between sizes? Size up for a looser fit, or email hello@vibinapparel.com and we will help you pick.' },
    { q: 'Do you ship internationally?', a: 'Not yet. We currently ship to US addresses only.' },
    { q: 'How do I become an ambassador?', a: 'Create an account on the Login page, then visit the Ambassador page to get your unique referral link and start earning.' },
    { q: 'Are your clothes sustainable?', a: 'We use quality materials built to last. Our pieces are designed in Jacksonville, FL with attention to durability and timeless style.' },
    { q: 'How do I contact support?', a: 'Email us at hello@vibinapparel.com (returns: returns@vibinapparel.com). We typically respond within 24 hours.' },
    { q: 'Can I change my order after placing it?', a: 'Contact us within 1 hour of ordering and we\'ll do our best to accommodate changes before shipping.' },
    { q: 'Do you restock sold out items?', a: 'Numbered Drop 01 pieces are never restocked or re-run. For other pieces, you can sign up on the product page to get an email if an item comes back in stock.' },
    { q: 'How do I use a discount code?', a: 'Enter your code in the promotion code field on the secure checkout page. One code per order.' },
  ]

  return (
    <>
      <SiteHeader />

      <div className="faq-hero">
        <h1>Questions &amp; <em>Answers</em></h1>
        <p>Everything you need to know</p>
      </div>

      <div className="faq-list">
        {faqs.map((faq, i) => (
          <div
            key={i}
            className={`faq-item ${openIndex === i ? 'on' : ''}`}
            onClick={() => setOpenIndex(openIndex === i ? -1 : i)}
          >
            <div className="faq-q">{faq.q}</div>
            <div className="faq-a">{faq.a}</div>
          </div>
        ))}
      </div>

      <div className="faq-cta">
        <p>Still have questions?</p>
        <Link href="/contact">Contact Us →</Link>
      </div>

      <SiteFooter />
    </>
  )
}

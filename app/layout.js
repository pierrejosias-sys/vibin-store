import { CartProvider } from './lib/cart-context'
import './globals.css'
// Site-wide styles (nav, promo bar, footer, fonts). Previously only imported by some pages, so a
// direct load of /product/*, /shop, /cart, /drop/* etc. rendered unstyled.
import './styles.css'
// Shared header/footer, 404, search and product-tile styles (loaded after styles.css).
import './site-chrome.css'
import { FREE_SHIPPING_LABEL } from './lib/shipping'
import { DROP_01 } from './lib/drop-public.mjs'
import { windowLabelShort } from './lib/drop-copy.mjs'
import SupportChat from './components/SupportChat'

export const metadata = {
  metadataBase: new URL('https://vibinapparel.com'),
  title: {
    default: 'Vibin Apparel — USA Streetwear SS26',
    template: '%s — Vibin Apparel'
  },
  description: 'Vibin Apparel is a USA streetwear brand built on heavyweight cotton, intentional design, and SS26 drops. Move different. Shop The Foundation collection.',
  keywords: ['Vibin Apparel', 'USA streetwear', 'Jacksonville streetwear', 'SS26', 'heavyweight cotton tees', 'Drop 01', 'The Foundation', 'move different', 'lifestyle streetwear'],
  authors: [{ name: 'Vibin Apparel', url: 'https://vibinapparel.com' }],
  creator: 'Vibin Apparel',
  publisher: 'Vibin Apparel',
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large' }
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://vibinapparel.com',
    siteName: 'Vibin Apparel',
    title: 'Vibin Apparel — USA Streetwear SS26',
    description: `Heavyweight cotton streetwear built for those who move different. SS26 Drop 01: The Foundation, pre-order ${windowLabelShort(DROP_01)}. Free shipping on orders ${FREE_SHIPPING_LABEL}+.`,
    images: [{ url: '/og-default.jpg', width: 1200, height: 630, alt: 'Vibin Apparel SS26 Drop 01 — The Foundation Collection' }]
  },
  twitter: {
    card: 'summary_large_image',
    site: '@vibinapparel',
    creator: '@vibinapparel',
    title: 'Vibin Apparel — USA Streetwear SS26',
    description: `Heavyweight cotton streetwear built for those who move different. SS26 Drop 01: The Foundation, pre-order ${windowLabelShort(DROP_01)}.`,
    images: ['/og-default.jpg']
  },
  alternates: { canonical: 'https://vibinapparel.com' }
}

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': 'https://vibinapparel.com/#organization',
      name: 'Vibin Apparel',
      alternateName: 'VIBIN',
      url: 'https://vibinapparel.com',
      logo: 'https://vibinapparel.com/brand/signature-logo.png',
      slogan: 'Move different.',
      foundingDate: '2019',
      email: 'hello@vibinapparel.com',
      address: { '@type': 'PostalAddress', addressLocality: 'Jacksonville', addressRegion: 'FL', addressCountry: 'US' },
      sameAs: [
        'https://www.instagram.com/vibinappareldotcom',
        'https://www.tiktok.com/@vibinappareldotcom'
      ]
    },
    {
      '@type': 'WebSite',
      '@id': 'https://vibinapparel.com/#website',
      name: 'Vibin Apparel',
      url: 'https://vibinapparel.com',
      publisher: { '@id': 'https://vibinapparel.com/#organization' },
      inLanguage: 'en-US'
    }
  ]
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        {/* GA4 in <head> verbatim: Google Search Console's GA verification
            requires the gtag snippet in the head of the homepage. */}
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-E940K3FNHJ" />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', 'G-E940K3FNHJ');`
          }}
        />
      </head>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }} />
        <CartProvider>
          {children}
        </CartProvider>
        <SupportChat />
      </body>
    </html>
  )
}

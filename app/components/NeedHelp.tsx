'use client'

import { Mail } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { SUPPORT_GMAIL, WHATSAPP_DISPLAY, WHATSAPP_URL } from '@/lib/contactInfo'

/**
 * "Need help?" at the bottom of the complaint form and the exchange screens
 * (account and guest). The order number, when known, is already in the e-mail
 * subject and the WhatsApp message.
 */
export default function NeedHelp({ orderNumber }: { orderNumber?: string | null }) {
  const t = useTranslations('needHelp')
  const subject = orderNumber ? t('subjectOrder', { number: orderNumber }) : t('subject')
  const message = orderNumber ? t('messageOrder', { number: orderNumber }) : t('message')

  const button: React.CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '10px 14px', borderRadius: 12,
    textDecoration: 'none', fontWeight: 800, fontSize: 13.5, flex: '1 1 220px', minWidth: 0,
  }

  return (
    <aside aria-labelledby="need-help-title" className="ct-help" style={{
      border: '1.5px solid #f1f5f9', borderTop: '3px solid #db142e', borderRadius: 14, background: '#fff', padding: 14,
      display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'start',
    }}>
      <style>{`.ct-help a:focus-visible { outline: 3px solid #0f172a; outline-offset: 2px }`}</style>
      <div>
        <p id="need-help-title" style={{ margin: 0, fontSize: 14.5, fontWeight: 900, color: '#0f172a', lineHeight: 1.4 }}>{t('title')}</p>
        <p style={{ margin: '3px 0 0', fontSize: 12.5, color: '#475569', lineHeight: 1.5 }}>{t('body')}</p>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <a href={`${WHATSAPP_URL}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer"
          style={{ ...button, background: '#198f41', color: '#fff' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden style={{ flexShrink: 0 }}>
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.18 8.18 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.25-8.23 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.22-8.23 8.22Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.15.17-.25.25-.42.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.57.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z" />
          </svg>
          <span style={{ minWidth: 0 }}>WhatsApp <bdi dir="ltr">{WHATSAPP_DISPLAY}</bdi></span>
        </a>
        <a href={`mailto:${SUPPORT_GMAIL}?subject=${encodeURIComponent(subject)}`}
          style={{ ...button, background: '#fff', color: '#db142e', border: '1.5px solid #db142e' }}>
          <Mail size={20} aria-hidden style={{ flexShrink: 0 }} />
          <bdi dir="ltr" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{SUPPORT_GMAIL}</bdi>
        </a>
      </div>
    </aside>
  )
}

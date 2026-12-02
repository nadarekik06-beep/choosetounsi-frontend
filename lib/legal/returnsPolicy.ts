import type { Locale } from '@/i18n/config'
import type { LegalDoc } from './types'
import { SUPPORT_GMAIL, WHATSAPP_DISPLAY } from '@/lib/contactInfo'
import { exchangeFee } from '@/lib/exchangeInfo'
import type { ExchangeInfo } from '@/types/exchange'

// Customer-facing exchange and refund policy.
// The exchange window, the exchange fee, the free-when-faulty rule and the photo count come from the
// admin settings (GET /api/exchange-info): none of them is written here. When they cannot be read, the
// text says the total is shown before confirming. Refund facts (check them when the platform changes):
// 48 h from the real delivered date, 2 to 3 photos, cash refund by the delivery agent at pick-up,
// amount fixed before the pick-up, inspection by the shop, some categories excluded for "changed my mind".

const UPDATED = '02/12/2026'

/** Keeps phone numbers and e-mails left-to-right inside Arabic text. */
const ltr = (s: string) => `⁦${s}⁩`

const fr = (x: ExchangeInfo | null): LegalDoc => {
  const on = x?.enabled !== false
  const fee = x ? ` (**${exchangeFee(x.exchange_fee, 'fr')}**)` : ''
  const fill = (s: string) => s
    .replace('{refund}', String(x?.refund_window_hours ?? 48)).replace('{hours}', String(x?.window_hours ?? ''))
    .replace('{min}', String(x?.min_photos ?? '')).replace('{max}', String(x?.max_photos ?? '')).replace('{fee}', fee)

  return {
  title: 'Politique d’échange et de remboursement',
  intro: on ? 'Échange simple : un autre article de la même boutique, au même prix ou plus cher. Remboursement selon le motif.' : 'Remboursement selon le motif. Les échanges ne sont pas disponibles pour le moment.',
  updated: `Dernière mise à jour : ${UPDATED}`,
  tocTitle: 'Sommaire',
  sections: [
    {
      id: 'delai', heading: '1. Combien de temps ai-je ?',
      items: [fill('**Remboursement** : vous avez **{refund} heures après la livraison de votre colis**.'), ...(on ? [fill(x ? '**Échange** : vous avez **{hours} heures après la livraison de votre colis**.' : '**Échange** : le bouton « Échange » est affiché sur votre article tant que le délai est ouvert.')] : [])],
      note: 'Le délai est compté à partir de la date réelle de livraison, colis par colis.',
    },
    {
      id: 'echange', heading: '2. L’échange',
      ...(on ? {
        items: [
          ...[
            'Vous pouvez choisir **n’importe quel article en stock de la même boutique**, **au même prix que celui que vous avez payé ou plus cher** : une autre taille, une autre couleur ou un autre produit.',
            'L’article à échanger doit être **inutilisé, dans son état et son emballage d’origine**.',
            'Vous payez **la différence de prix et les frais d’échange{fee}**, **en espèces au livreur** quand il vous apporte le nouvel article. Le total vous est montré avant de confirmer.',
          ].map(fill),
          ...(x?.waive_fee_seller_fault ? ['**Aucuns frais d’échange** si l’article reçu est erroné, défectueux ou non conforme : vous ne payez que l’éventuelle différence de prix. Le remplacement par le même article ne coûte rien.'] : []),
          ...[
            'Choose’Tounsi et la boutique confirment votre demande, puis le livreur vous apporte le nouvel article et reprend l’ancien en même temps.',
            'Si aucun article de la boutique ne convient, ou si votre choix n’est plus disponible, contactez-nous : nous cherchons une solution avec vous.',
          ],
        ],
      } : { body: ['Les échanges ne sont pas disponibles pour le moment.'] }),
    },
    {
      id: 'motifs', heading: '3. Le remboursement selon le motif',
      items: [
        '**La taille ne me va pas** : le remboursement n’est possible que si l’échange est impossible (article en rupture).',
        '**Article défectueux ou endommagé** : remboursement possible. Vous ne payez aucun frais de retour.',
        '**Mauvais article ou non conforme à la description** : remboursement possible, sans frais de retour pour vous.',
        '**J’ai changé d’avis** : remboursement si l’article est neuf, non porté et avec ses étiquettes. Les frais de retour sont déduits de votre remboursement, et le montant exact vous est montré avant l’envoi de la demande.',
      ],
    },
    {
      id: 'photos', heading: '4. Les photos',
      body: ['Pour une **demande de remboursement**, ajoutez **2 à 3 photos** de l’article. La boutique les examine et accepte la demande avant que l’enlèvement soit organisé.', ...(on ? [fill(x ? 'Pour une **demande d’échange**, ajoutez **de {min} à {max} photos** : notre équipe confirme la demande.' : 'Pour une **demande d’échange**, ajoutez au moins une photo : notre équipe confirme la demande.')] : [])],
    },
    {
      id: 'remboursement', heading: '5. Comment suis-je remboursé(e) ?',
      items: [
        'Le remboursement se fait **en espèces, par le livreur, au moment où il récupère l’article chez vous**.',
        'Son **montant est calculé et fixé avant l’enlèvement** : c’est exactement la somme que le livreur vous remet.',
        'Seule la partie des articles retournés vous est remboursée : si vous gardez d’autres articles, le total de la commande est recalculé comme si les articles retournés n’avaient jamais été commandés.',
      ],
    },
    {
      id: 'controle', heading: '6. Le contrôle de l’article retourné',
      body: ['Quand l’article arrive chez la boutique, elle vérifie qu’il est conforme. Si ce n’est pas le cas, notre équipe examine les photos et décide au cas par cas. Si l’article vous est renvoyé, le colis est livré contre remboursement en espèces : le livreur vous demande le montant du remboursement que vous avez déjà reçu, plus les frais de livraison, et vous pouvez voir les photos et le motif depuis le suivi de votre demande. Si vous refusez le colis, l’article retourne chez la boutique et notre équipe décide de nouveau.'],
    },
    {
      id: 'exclusions', heading: '7. Articles non repris en cas de changement d’avis',
      body: ['Pour des raisons d’hygiène ou de nature du produit, le retour « j’ai changé d’avis » n’est pas possible pour certaines catégories : sous-vêtements et lingerie, maillots de bain, cosmétiques et beauté, hygiène intime, produits alimentaires, articles personnalisés. L’échange ou le remboursement reste possible si le produit est défectueux ou non conforme.'],
    },
    {
      id: 'aide', heading: '8. Besoin d’aide ?',
      body: [`Écrivez-nous sur WhatsApp (${WHATSAPP_DISPLAY}) ou à ${SUPPORT_GMAIL}, ou ouvrez le chat d’assistance du site.`],
    },
  ],
  }
}

const en = (x: ExchangeInfo | null): LegalDoc => {
  const on = x?.enabled !== false
  const fee = x ? ` (**${exchangeFee(x.exchange_fee, 'en')}**)` : ''
  const fill = (s: string) => s
    .replace('{refund}', String(x?.refund_window_hours ?? 48)).replace('{hours}', String(x?.window_hours ?? ''))
    .replace('{min}', String(x?.min_photos ?? '')).replace('{max}', String(x?.max_photos ?? '')).replace('{fee}', fee)

  return {
  title: 'Exchange and refund policy',
  intro: on ? 'Easy exchange: another item from the same shop, at the same price or higher. Refund depending on the reason.' : 'Refund depending on the reason. Exchanges are not available at the moment.',
  updated: `Last updated: ${UPDATED}`,
  tocTitle: 'Contents',
  sections: [
    {
      id: 'delai', heading: '1. How long do I have?',
      items: [fill('**Refund**: you have **{refund} hours after your parcel is delivered**.'), ...(on ? [fill(x ? '**Exchange**: you have **{hours} hours after your parcel is delivered**.' : '**Exchange**: the “Exchange” button stays on your item while the period is open.')] : [])],
      note: 'The time is counted from the real delivery date, parcel by parcel.',
    },
    {
      id: 'echange', heading: '2. Exchanges',
      ...(on ? {
        items: [
          ...[
            'You can choose **any item in stock from the same shop**, **at the same price you paid or higher**: another size, another colour or another product.',
            'The item you exchange must be **unused, in its original condition and packaging**.',
            'You pay **the price difference and the exchange fee{fee}**, **in cash to the delivery agent** when they bring the new item. The total is shown before you confirm.',
          ].map(fill),
          ...(x?.waive_fee_seller_fault ? ['**No exchange fee** if the item you received is wrong, defective or not as described: you only pay any price difference. A replacement with the same item costs nothing.'] : []),
          ...[
            'Choose’Tounsi and the shop confirm your request, then the delivery agent brings your new item and collects the old one at the same time.',
            'If no item of the shop suits you, or your choice is no longer available, contact us: we will find a solution with you.',
          ],
        ],
      } : { body: ['Exchanges are not available at the moment.'] }),
    },
    {
      id: 'motifs', heading: '3. Refunds, depending on the reason',
      items: [
        '**The size doesn’t fit**: a refund is only possible if the exchange is impossible (item out of stock).',
        '**Defective or damaged item**: refund possible. You pay no return fee.',
        '**Wrong item or not as described**: refund possible, with no return fee for you.',
        '**I changed my mind**: refund if the item is new, unworn and still has its tags. The return fee is deducted from your refund, and the exact amount is shown before you send the request.',
      ],
    },
    {
      id: 'photos', heading: '4. Photos',
      body: ['For a **refund request**, add **2 to 3 photos** of the item. The shop reviews them and accepts the request before the pick-up is organised.', ...(on ? [fill(x ? 'For an **exchange request**, add **{min} to {max} photos**: our team confirms the request.' : 'For an **exchange request**, add at least one photo: our team confirms the request.')] : [])],
    },
    {
      id: 'remboursement', heading: '5. How am I refunded?',
      items: [
        'The refund is made **in cash, by the courier, when he collects the item from you**.',
        'Its **amount is calculated and fixed before the pick-up**: it is exactly the sum the courier hands you.',
        'Only the returned items are refunded: if you keep other items, the order total is recalculated as if the returned items had never been ordered.',
      ],
    },
    {
      id: 'controle', heading: '6. Checking the returned item',
      body: ['When the item reaches the shop, the shop checks that it is in order. If it is not, our team reviews the photos and decides case by case. If the item is sent back to you, the parcel is delivered cash on delivery: the courier asks for the refund you already received plus the delivery fee, and you can see the photos and the reason from your request tracking. If you refuse the parcel, the item goes back to the shop and our team decides again.'],
    },
    {
      id: 'exclusions', heading: '7. Items not taken back when you change your mind',
      body: ['For hygiene or product reasons, "I changed my mind" returns are not possible for some categories: underwear and lingerie, swimwear, cosmetics and beauty, intimate hygiene, food, personalised items. Exchange or refund remains possible if the product is defective or not as described.'],
    },
    {
      id: 'aide', heading: '8. Need help?',
      body: [`Write to us on WhatsApp (${WHATSAPP_DISPLAY}) or at ${SUPPORT_GMAIL}, or open the support chat on the site.`],
    },
  ],
  }
}

const ar = (x: ExchangeInfo | null): LegalDoc => {
  const on = x?.enabled !== false
  const fee = x ? ` (**${exchangeFee(x.exchange_fee, 'ar')}**)` : ''
  const fill = (s: string) => s
    .replace('{refund}', String(x?.refund_window_hours ?? 48)).replace('{hours}', String(x?.window_hours ?? ''))
    .replace('{min}', String(x?.min_photos ?? '')).replace('{max}', String(x?.max_photos ?? '')).replace('{fee}', fee)

  return {
  title: 'سياسة الاستبدال والاسترجاع',
  intro: on ? 'تبديل سهل: منتج آخر من نفس المتجر، بنفس السعر أو أعلى. استرجاع المبلغ حسب السبب.' : 'استرجاع المبلغ حسب السبب. التبديل غير متوفر حاليا.',
  updated: `آخر تحديث: ${UPDATED}`,
  tocTitle: 'المحتويات',
  sections: [
    {
      id: 'delai', heading: '1. كم من الوقت لدي؟',
      items: [fill('**استرجاع المبلغ**: لديك **{refund} ساعة بعد تسليم طردك**.'), ...(on ? [fill(x ? '**التبديل**: لديك **{hours} ساعة بعد تسليم طردك**.' : '**التبديل**: يظهر زر «التبديل» على منتجك ما دامت المهلة مفتوحة.')] : [])],
      note: 'تحسب المهلة من تاريخ التسليم الفعلي، طردا بطرد.',
    },
    {
      id: 'echange', heading: '2. التبديل',
      ...(on ? {
        items: [
          ...[
            'يمكنك اختيار **أي منتج متوفر من نفس المتجر**، **بنفس السعر الذي دفعته أو أعلى**: مقاس آخر أو لون آخر أو منتج آخر.',
            'يجب أن يكون المنتج المراد تبديله **غير مستعمل، في حالته وتغليفه الأصليين**.',
            'تدفع **فرق السعر ومصاريف التبديل{fee}**، **نقدا لعامل التوصيل** عندما يأتيك بالمنتج الجديد. يظهر لك المبلغ الجملي قبل التأكيد.',
          ].map(fill),
          ...(x?.waive_fee_seller_fault ? ['**لا مصاريف تبديل** إذا كان المنتج الذي استلمته خاطئا أو معيبا أو غير مطابق: تدفع فرق السعر فقط إن وجد. استبداله بنفس المنتج مجاني.'] : []),
          ...[
            'تؤكد Choose’Tounsi والمتجر طلبك، ثم يأتيك عامل التوصيل بالمنتج الجديد ويأخذ القديم في نفس الوقت.',
            'إذا لم يناسبك أي منتج في المتجر، أو لم يعد اختيارك متوفرا، اتصل بنا لنجد معك حلا.',
          ],
        ],
      } : { body: ['التبديل غير متوفر حاليا.'] }),
    },
    {
      id: 'motifs', heading: '3. استرجاع المبلغ حسب السبب',
      items: [
        '**المقاس لا يناسبني**: لا يمكن استرجاع المبلغ إلا إذا تعذر التبديل (نفاد المخزون).',
        '**منتج معيب أو متضرر**: استرجاع المبلغ ممكن. لا تدفع أي مصاريف إرجاع.',
        '**منتج خاطئ أو غير مطابق للوصف**: استرجاع المبلغ ممكن دون مصاريف إرجاع عليك.',
        '**غيّرت رأيي**: استرجاع المبلغ إذا كان المنتج جديدا وغير مستعمل وبه بطاقاته. تخصم مصاريف الإرجاع من المبلغ، ويعرض عليك المبلغ الدقيق قبل إرسال الطلب.',
      ],
    },
    {
      id: 'photos', heading: '4. الصور',
      body: ['في **طلب استرجاع المبلغ**، أضف **من صورتين إلى 3 صور** للمنتج. يراجعها المتجر ويقبل الطلب قبل تنظيم الاستلام.', ...(on ? [fill(x ? 'في **طلب التبديل**، أضف **من {min} إلى {max} صور**: يؤكد فريقنا الطلب.' : 'في **طلب التبديل**، أضف صورة على الأقل: يؤكد فريقنا الطلب.')] : [])],
    },
    {
      id: 'remboursement', heading: '5. كيف أسترجع مبلغي؟',
      items: [
        'يتم الاسترجاع **نقدًا عن طريق الموزّع، عند استلامه المنتج منك**.',
        '**يُحسب المبلغ ويُحدَّد قبل الاستلام**: هو بالضبط المبلغ الذي يسلّمه لك الموزّع.',
        'تُسترجع فقط قيمة المنتجات المُرجَعة: إذا احتفظت بمنتجات أخرى، يُعاد حساب مجموع الطلب كما لو أن المنتجات المُرجَعة لم تُطلب أبدًا.',
      ],
    },
    {
      id: 'controle', heading: '6. فحص المنتج المرجع',
      body: ['عند وصول المنتج إلى المتجر، يتحقق من مطابقته. إن لم يكن مطابقًا، يراجع فريقنا الصور ويقرر حالة بحالة. وإذا أُعيد المنتج إليك، يُسلَّم الطرد مقابل الدفع نقدًا عند الاستلام: يطلب منك الموزّع المبلغ الذي استرجعته مسبقًا مضافًا إليه تكلفة التوصيل، ويمكنك الاطلاع على الصور والسبب من صفحة تتبع طلبك. وإذا رفضت الطرد، يعود المنتج إلى المتجر ويقرر فريقنا من جديد.'],
    },
    {
      id: 'exclusions', heading: '7. منتجات لا تقبل عند تغيير الرأي',
      body: ['لأسباب تتعلق بالنظافة أو بطبيعة المنتج، لا يمكن الإرجاع بسبب «غيّرت رأيي» في بعض الفئات: الملابس الداخلية، ملابس السباحة، مستحضرات التجميل، النظافة الحميمة، المواد الغذائية، المنتجات المخصصة. يبقى الاستبدال أو الاسترجاع ممكنًا إذا كان المنتج معيبًا أو غير مطابق.'],
    },
    {
      id: 'aide', heading: '8. هل تحتاج مساعدة؟',
      body: [`راسلنا على واتساب (${ltr(WHATSAPP_DISPLAY)}) أو على ${ltr(SUPPORT_GMAIL)}، أو افتح محادثة الدعم في الموقع.`],
    },
  ],
  }
}

const DOCS: Record<Locale, (x: ExchangeInfo | null) => LegalDoc> = { fr, en, ar }

export const returnsPolicy = (locale: Locale, exchange: ExchangeInfo | null): LegalDoc => DOCS[locale](exchange)

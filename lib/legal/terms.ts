import type { Locale } from '@/i18n/config'
import type { LegalDoc, LegalSection } from './types'
import type { ExchangeInfo } from '@/types/exchange'
import { SOCIAL_HANDLE, SUPPORT_GMAIL, WHATSAPP_DISPLAY } from '@/lib/contactInfo'

// TODO(legal): plain-language text, to be reviewed against Tunisian law before it is relied on:
//   e-commerce (loi n° 2000-83), consumer protection (loi n° 92-117, legal withdrawal period),
//   personal data (loi organique n° 2004-63, INPDP), minimum age, competent court and the legal
//   identity of the operator.
// Keep it customer-facing: no provider names, technical details, internal rules or fees/rates.
// Facts it relies on (check them when the platform changes): cash on delivery only, refunds within
// 48 h of the real delivered date (Complaint::COMPLAINT_WINDOW_HOURS) with 2-3 photos, cash refund at
// pickup (amount fixed before), return fee deducted only when the buyer changes their mind,
// changed-mind exclusions per category, exchanges per the admin settings (same shop, same price or
// higher, difference + fee paid to the delivery agent), delivery fees (if any) shown before the order
// is confirmed.

const UPDATED = '02/12/2026'

/** Keeps phone numbers, e-mails and handles left-to-right inside Arabic text. */
const ltr = (s: string) => `⁦${s}⁩`

const fr: LegalDoc = {
  title: 'Conditions d’utilisation',
  intro: 'Bienvenue sur ChooseTounsi ! Ces conditions expliquent simplement comment fonctionne notre plateforme, pour les acheteurs comme pour les vendeurs. En créant un compte ou en passant commande, vous les acceptez.',
  updated: `Dernière mise à jour : ${UPDATED}`,
  tocTitle: 'Sommaire',
  sections: [
    {
      id: 'chooseTounsi', heading: '1. Qu’est-ce que ChooseTounsi ?',
      body: ['ChooseTounsi est une marketplace qui met en relation des acheteurs et des vendeurs tunisiens. Nous livrons partout en Tunisie.'],
      items: [
        'Chaque boutique est responsable de ses produits : leur description, leurs photos et leur préparation.',
        'Certains produits sont vendus directement par ChooseTounsi, par exemple ceux de notre marque WearTounsi. Dans ce cas, c’est nous le vendeur.',
        'Le nom de la boutique est toujours indiqué sur la fiche du produit.',
      ],
    },
    {
      id: 'compte', heading: '2. Votre compte',
      items: [
        'Donnez des informations exactes (nom, téléphone, adresse) : elles servent à vous livrer.',
        'Gardez votre mot de passe secret. Ce qui est fait avec votre compte est de votre responsabilité.',
        'Un seul compte par personne.',
        'En cas de fraude ou d’abus, nous pouvons suspendre ou fermer un compte.',
      ],
    },
    {
      id: 'commander', heading: '3. Commander',
      items: [
        'Les prix sont affichés en dinars tunisiens (DT).',
        'Avant de confirmer, vous voyez le total de votre commande.',
        'Une fois votre commande confirmée, le vendeur la prépare et la remet à notre partenaire de livraison.',
        'Si vous commandez dans plusieurs boutiques, vous recevez un colis par boutique.',
        'Vous suivez chaque étape dans « Mes commandes » et par e-mail.',
        'Vous voulez annuler ? Contactez-nous vite, avant que le colis parte.',
      ],
    },
    {
      id: 'payer', heading: '4. Payer',
      body: [
        'Vous payez **à la livraison, en espèces, directement au livreur**. Vous ne payez rien en ligne.',
        'Si vous refusez le colis à la livraison, vous ne payez rien.',
        'D’autres moyens de paiement seront bientôt disponibles.',
      ],
    },
    {
      id: 'livraison', heading: '5. Livraison',
      items: [
        'Nous livrons partout en Tunisie, à l’adresse indiquée dans votre commande.',
        'Les frais de livraison éventuels sont affichés avant la validation de la commande.',
        'Les frais de livraison facturés à part ne sont pas remboursés, sauf retour complet du colis pour un article erroné ou défectueux.',
        'Restez joignable : le livreur peut vous appeler.',
        'Vous recevez un message quand le colis part et quand il est livré.',
        'Les délais sont donnés à titre indicatif.',
      ],
    },
    { id: 'reclamations', heading: '' },   // built by claims(): the exchange rules are the admin's
    {
      id: 'devenir-vendeur', heading: '7. Devenir vendeur',
      body: ['C’est gratuit et simple. Connectez-vous (ou créez un compte), puis cliquez sur **« Devenir vendeur »** sur la page d’accueil. Votre demande se fait en 3 étapes :'],
      steps: [
        '**Votre activité** : nom, téléphone, nom de la boutique, jusqu’à 5 catégories, gamme de prix (facultatif).',
        '**Localisation** : adresse exacte de votre local, zone, point exact sur la carte, personne à contacter, code postal.',
        '**Photos et description** : photo de profil, 1 à 5 photos de produits, description et réseaux sociaux (facultatifs).',
      ],
      after: [
        '**L’équipe ChooseTounsi vérifie chaque demande** avant d’ouvrir la boutique. Une fois votre demande acceptée, vous accédez à votre **Espace vendeur**.',
        'Des formules d’abonnement et une commission sur les ventes existent. Tous les détails sont affichés dans votre Espace vendeur.',
      ],
      note: '⚠️ Votre adresse et votre point sur la carte doivent être exacts : c’est là que le livreur vient chercher vos colis. Une mauvaise adresse retarde vos commandes.',
    },
    {
      id: 'engagements', heading: '8. Les engagements des vendeurs',
      body: ['En tant que vendeur, vous vous engagez à :'],
      items: [
        'vendre des produits authentiques, conformes à leurs photos et à leur description ;',
        'afficher le bon prix et garder votre stock à jour ;',
        'préparer vos commandes à temps et les remettre au livreur ;',
        'garder votre adresse de retrait à jour ;',
        'traiter les réclamations de vos clients honnêtement et accepter les retours justifiés ;',
        'respecter vos obligations de commerçant.',
      ],
      after: ['Chaque produit est vérifié par notre équipe avant d’être publié.'],
    },
    {
      id: 'interdit', heading: '9. Ce qui est interdit',
      items: [
        'Vendre des produits illégaux, dangereux ou contrefaits.',
        'Publier de faux avis ou de fausses réclamations.',
        'Donner de fausses informations (identité, adresse, produit).',
        'Toute fraude ou tentative de tromper un acheteur, un vendeur ou ChooseTounsi.',
      ],
      after: ['Nous pouvons retirer un produit ou un contenu, et suspendre le compte concerné.'],
    },
    {
      id: 'avis', heading: '10. Avis et contenus publiés',
      items: [
        'Vos avis doivent être honnêtes et porter sur un produit que vous avez vraiment acheté.',
        'Restez respectueux : pas d’insultes ni de contenu choquant.',
        'Nous pouvons retirer un avis, une photo ou un texte trompeur, injurieux ou illégal.',
      ],
      after: ['Nous pouvons modifier ces conditions. La date de la dernière mise à jour est toujours indiquée en haut de la page.'],
    },
    {
      id: 'contact', heading: '11. Nous contacter',
      body: ['Une question ? Nous sommes là pour vous aider :'],
      items: [
        'Page **Contact**',
        `WhatsApp : **${WHATSAPP_DISPLAY}**`,
        `E-mail : **${SUPPORT_GMAIL}**`,
        `Instagram et TikTok : **${SOCIAL_HANDLE}**`,
      ],
      after: ['En cas de désaccord, contactez-nous d’abord : nous cherchons toujours une solution à l’amiable.'],
    },
  ],
}

const en: LegalDoc = {
  title: 'Terms of Use',
  intro: 'Welcome to ChooseTounsi! These terms explain, in simple words, how our platform works for buyers and sellers. By creating an account or placing an order, you accept them.',
  updated: `Last updated: ${UPDATED}`,
  tocTitle: 'Contents',
  sections: [
    {
      id: 'chooseTounsi', heading: '1. What is ChooseTounsi?',
      body: ['ChooseTounsi is a marketplace that connects buyers with Tunisian sellers. We deliver all over Tunisia.'],
      items: [
        'Each shop is responsible for its own products: their description, photos and preparation.',
        'Some products are sold directly by ChooseTounsi, for example our WearTounsi brand. In that case, we are the seller.',
        'The shop’s name is always shown on the product page.',
      ],
    },
    {
      id: 'compte', heading: '2. Your account',
      items: [
        'Give accurate details (name, phone, address): we use them to deliver to you.',
        'Keep your password secret. You are responsible for what is done with your account.',
        'One account per person.',
        'In case of fraud or abuse, we may suspend or close an account.',
      ],
    },
    {
      id: 'commander', heading: '3. Ordering',
      items: [
        'Prices are shown in Tunisian dinars (DT).',
        'Before you confirm, you see your order total.',
        'Once your order is confirmed, the seller prepares it and hands it to our delivery partner.',
        'If you order from several shops, you get one parcel per shop.',
        'You can follow every step in “My orders” and by e-mail.',
        'Want to cancel? Contact us quickly, before the parcel leaves.',
      ],
    },
    {
      id: 'payer', heading: '4. Paying',
      body: [
        'You pay **on delivery, in cash, directly to the courier**. You pay nothing online.',
        'If you refuse the parcel at delivery, you pay nothing.',
        'Other payment methods are coming soon.',
      ],
    },
    {
      id: 'livraison', heading: '5. Delivery',
      items: [
        'We deliver all over Tunisia, to the address given in your order.',
        'Any delivery fees are shown before you place your order.',
        'Delivery fees charged separately are not refunded, except when the whole parcel is returned because an item is wrong or defective.',
        'Keep your phone close: the courier may call you.',
        'You get a message when your parcel leaves and when it is delivered.',
        'Delivery times are an estimate.',
      ],
    },
    { id: 'reclamations', heading: '' },   // built by claims(): the exchange rules are the admin's
    {
      id: 'devenir-vendeur', heading: '7. Becoming a seller',
      body: ['It is free and simple. Log in (or create an account), then click **“Become a vendor”** on the home page. Your application takes 3 steps:'],
      steps: [
        '**Your business**: name, phone, shop name, up to 5 categories, price range (optional).',
        '**Location**: exact address of your premises, area, exact point on the map, contact person, postal code.',
        '**Photos and description**: profile photo, 1 to 5 product photos, description and social media (optional).',
      ],
      after: [
        '**The ChooseTounsi team checks every application** before opening the shop. Once you are accepted, you get access to your **Seller space**.',
        'Subscription plans and a commission on sales exist. All the details are shown in your Seller space.',
      ],
      note: '⚠️ Your address and map point must be exact: that is where the courier picks up your parcels. A wrong address delays your orders.',
    },
    {
      id: 'engagements', heading: '8. What sellers commit to',
      body: ['As a seller, you commit to:'],
      items: [
        'sell authentic products that match their photos and description;',
        'show the right price and keep your stock up to date;',
        'prepare your orders on time and hand them to the courier;',
        'keep your pickup address up to date;',
        'handle your customers’ complaints honestly and accept justified returns;',
        'meet your obligations as a trader.',
      ],
      after: ['Every product is checked by our team before it is published.'],
    },
    {
      id: 'interdit', heading: '9. What is not allowed',
      items: [
        'Selling illegal, dangerous or counterfeit products.',
        'Posting fake reviews or fake complaints.',
        'Giving false information (identity, address, product).',
        'Any fraud or attempt to deceive a buyer, a seller or ChooseTounsi.',
      ],
      after: ['We may remove a product or content and suspend the account concerned.'],
    },
    {
      id: 'avis', heading: '10. Reviews and published content',
      items: [
        'Your reviews must be honest and about a product you really bought.',
        'Stay respectful: no insults or shocking content.',
        'We may remove a misleading, abusive or illegal review, photo or text.',
      ],
      after: ['We may update these terms. The date of the last update is always shown at the top of the page.'],
    },
    {
      id: 'contact', heading: '11. Contact us',
      body: ['A question? We are here to help:'],
      items: [
        '**Contact** page',
        `WhatsApp: **${WHATSAPP_DISPLAY}**`,
        `E-mail: **${SUPPORT_GMAIL}**`,
        `Instagram and TikTok: **${SOCIAL_HANDLE}**`,
      ],
      after: ['If you disagree with something, contact us first: we always look for a friendly solution.'],
    },
  ],
}

const ar: LegalDoc = {
  title: 'شروط الاستخدام',
  intro: 'مرحبًا بك في ChooseTounsi! تشرح هذه الشروط بكلمات بسيطة كيف تعمل منصّتنا، للمشترين وللبائعين. بإنشاء حساب أو تقديم طلب، فأنت توافق عليها.',
  updated: `آخر تحديث: ${UPDATED}`,
  tocTitle: 'المحتويات',
  sections: [
    {
      id: 'chooseTounsi', heading: '1. ما هي ChooseTounsi؟',
      body: ['ChooseTounsi منصّة بيع تربط المشترين بالبائعين التونسيين. نوصّل إلى كامل تراب الجمهورية.'],
      items: [
        'كل متجر مسؤول عن منتجاته: وصفها وصورها وتحضيرها.',
        'بعض المنتجات تبيعها ChooseTounsi مباشرة، مثل منتجات علامتنا WearTounsi. في هذه الحالة، نحن البائع.',
        'اسم المتجر مذكور دائمًا في صفحة المنتج.',
      ],
    },
    {
      id: 'compte', heading: '2. حسابك',
      items: [
        'قدّم معلومات صحيحة (الاسم، الهاتف، العنوان): نستعملها لتوصيل طلباتك.',
        'احتفظ بكلمة السرّ لنفسك. أنت مسؤول عن كل ما يتمّ بحسابك.',
        'حساب واحد لكل شخص.',
        'في حالة الاحتيال أو التجاوز، يمكننا تعليق الحساب أو غلقه.',
      ],
    },
    {
      id: 'commander', heading: '3. الطلب',
      items: [
        'الأسعار معروضة بالدينار التونسي (DT).',
        'قبل التأكيد، ترى المبلغ الجملي لطلبك.',
        'بعد تأكيد طلبك، يحضّره البائع ويسلّمه إلى شريك التوصيل.',
        'إذا طلبت من عدّة متاجر، تتسلّم طردًا من كل متجر.',
        'تتابع كل مرحلة في «طلباتي» وعبر البريد الإلكتروني.',
        'تريد الإلغاء؟ اتصل بنا بسرعة، قبل خروج الطرد.',
      ],
    },
    {
      id: 'payer', heading: '4. الدفع',
      body: [
        'تدفع **عند الاستلام، نقدًا، مباشرة لعون التوصيل**. لا تدفع أي شيء عبر الإنترنت.',
        'إذا رفضت الطرد عند التوصيل، فلا تدفع شيئًا.',
        'طرق دفع أخرى ستكون متوفّرة قريبًا.',
      ],
    },
    {
      id: 'livraison', heading: '5. التوصيل',
      items: [
        'نوصّل إلى كامل تراب الجمهورية، إلى العنوان المذكور في طلبك.',
        'تظهر معاليم التوصيل، إن وجدت، قبل تأكيد الطلب.',
        'معاليم التوصيل المفوترة على حدة لا تُسترجع، إلا عند إرجاع الطرد كاملاً بسبب منتج خاطئ أو معيب.',
        'ابقَ متاحًا على هاتفك: قد يتصل بك عون التوصيل.',
        'تصلك رسالة عند خروج الطرد وعند توصيله.',
        'آجال التوصيل تقريبية.',
      ],
    },
    { id: 'reclamations', heading: '' },   // built by claims(): the exchange rules are the admin's
    {
      id: 'devenir-vendeur', heading: '7. كيف تصبح بائعًا',
      body: ['الأمر مجاني وبسيط. سجّل دخولك (أو أنشئ حسابًا)، ثم اضغط على **«كن بائعاً»** في الصفحة الرئيسية. يتمّ طلبك في 3 مراحل:'],
      steps: [
        '**نشاطك**: الاسم، الهاتف، اسم المتجر، حتى 5 أصناف، مجال الأسعار (اختياري).',
        '**الموقع**: العنوان الدقيق لمحلّك، المنطقة، النقطة الدقيقة على الخريطة، الشخص الذي نتصل به، الرمز البريدي.',
        '**الصور والوصف**: صورة الملف الشخصي، من 1 إلى 5 صور للمنتجات، وصف وحسابات التواصل الاجتماعي (اختيارية).',
      ],
      after: [
        '**يراجع فريق ChooseTounsi كل طلب** قبل فتح المتجر. بعد قبول طلبك، تدخل إلى **فضاء البائع**.',
        'توجد اشتراكات وعمولة على المبيعات. كل التفاصيل معروضة في فضاء البائع.',
      ],
      note: '⚠️ يجب أن يكون عنوانك ونقطتك على الخريطة دقيقين: هناك يأتي عون التوصيل لأخذ طرودك. العنوان الخاطئ يؤخّر طلباتك.',
    },
    {
      id: 'engagements', heading: '8. التزامات البائعين',
      body: ['بصفتك بائعًا، تلتزم بـ:'],
      items: [
        'بيع منتجات أصلية مطابقة لصورها ووصفها؛',
        'عرض السعر الصحيح وتحيين مخزونك؛',
        'تحضير طلباتك في الوقت وتسليمها لعون التوصيل؛',
        'تحيين عنوان استلام الطرود؛',
        'معالجة شكاوى حرفائك بنزاهة وقبول الإرجاعات المبرّرة؛',
        'احترام التزاماتك كتاجر.',
      ],
      after: ['يراجع فريقنا كل منتج قبل نشره.'],
    },
    {
      id: 'interdit', heading: '9. الممنوعات',
      items: [
        'بيع منتجات غير قانونية أو خطيرة أو مقلّدة.',
        'نشر تقييمات مزيّفة أو شكاوى كاذبة.',
        'تقديم معلومات خاطئة (الهوية، العنوان، المنتج).',
        'كل احتيال أو محاولة لخداع مشترٍ أو بائع أو ChooseTounsi.',
      ],
      after: ['يمكننا حذف منتج أو محتوى وتعليق الحساب المعني.'],
    },
    {
      id: 'avis', heading: '10. التقييمات والمحتوى المنشور',
      items: [
        'يجب أن تكون تقييماتك صادقة وتخصّ منتجًا اشتريته فعلًا.',
        'حافظ على الاحترام: لا شتائم ولا محتوى صادم.',
        'يمكننا حذف تقييم أو صورة أو نصّ مضلّل أو مسيء أو غير قانوني.',
      ],
      after: ['قد نعدّل هذه الشروط. تاريخ آخر تحديث مذكور دائمًا في أعلى الصفحة.'],
    },
    {
      id: 'contact', heading: '11. اتصل بنا',
      body: ['عندك سؤال؟ نحن هنا لمساعدتك:'],
      items: [
        'صفحة **الاتصال**',
        `واتساب: **${ltr(WHATSAPP_DISPLAY)}**`,
        `البريد الإلكتروني: **${ltr(SUPPORT_GMAIL)}**`,
        `إنستغرام وتيك توك: **${ltr(SOCIAL_HANDLE)}**`,
      ],
      after: ['في حالة خلاف، اتصل بنا أوّلًا: نبحث دائمًا عن حلّ ودّي.'],
    },
  ],
}

// Section 6. The exchange window, the photo count and the free-when-faulty rule come from the admin
// settings (GET /api/exchange-info); no amount is written here (see the note at the top).
const fill = (s: string, x: ExchangeInfo | null) => s
  .replace('{refund}', String(x?.refund_window_hours ?? 48)).replace('{hours}', String(x?.window_hours ?? ''))
  .replace('{min}', String(x?.min_photos ?? '')).replace('{max}', String(x?.max_photos ?? ''))

const CLAIMS: Record<Locale, (x: ExchangeInfo | null, on: boolean) => LegalSection> = {
  fr: (x, on) => ({
    id: 'reclamations', heading: '6. Échanges, retours et remboursements',
    body: [on ? '**Échange :** un autre article de la même boutique, au même prix ou plus cher. **Remboursement** selon le motif.' : '**Remboursement** selon le motif. Les échanges ne sont pas disponibles pour le moment.'],
    items: [
      ...(on ? ['**Échange** : vous pouvez choisir n’importe quel article en stock de la même boutique, au même prix que celui que vous avez payé ou plus cher. L’article à échanger doit être inutilisé, dans son état et son emballage d’origine.', 'Pour un échange, vous payez **la différence de prix et les frais d’échange**, en espèces au livreur quand il apporte le nouvel article. Le total est affiché avant que vous confirmiez.'] : []),
      ...(on && x?.waive_fee_seller_fault ? ['**Aucuns frais d’échange** si l’article reçu est erroné, défectueux ou non conforme à la description.'] : []),
      '**Remboursement, la taille ne me va pas** : uniquement si l’échange est impossible (article en rupture de stock).',
      '**Remboursement, article défectueux, endommagé, erroné ou non conforme** : possible, sans frais de retour pour vous.',
      '**Remboursement, j’ai changé d’avis** : possible si l’article est neuf, non porté et avec ses étiquettes. Les frais de retour sont déduits du remboursement ; leur montant exact est affiché avant l’envoi de la demande.',
      '**Pas de retour pour changement d’avis** (hygiène et nature du produit) : sous-vêtements et lingerie, maillots de bain, cosmétiques et beauté, hygiène intime, produits alimentaires, articles personnalisés. Pour ces produits, l’échange ou le remboursement n’est possible que s’ils sont défectueux ou non conformes.',
    ],
    steps: [
      fill(!on ? '**Allez dans « Mes réclamations »** dans les **{refund} heures après la livraison de votre colis** (date réelle de livraison).' : x ? '**Utilisez « Signaler un problème / Échanger »** sur l’article, ou allez dans « Mes réclamations » : sous **{refund} heures** après la livraison de votre colis pour un remboursement, sous **{hours} heures** pour un échange (date réelle de livraison).' : '**Utilisez « Signaler un problème / Échanger »** sur l’article, ou allez dans « Mes réclamations » : sous **{refund} heures** après la livraison pour un remboursement ; pour un échange, tant que le bouton est affiché.', x),
      on ? '**Choisissez l’article concerné** et le motif ; pour un échange, choisissez aussi l’article de remplacement.' : '**Choisissez les articles concernés** et le motif.',
      fill(!on ? '**Ajoutez 2 à 3 photos** de l’article et décrivez le problème.' : x ? '**Ajoutez des photos** de l’article et décrivez le problème : 2 à 3 photos pour un remboursement, de {min} à {max} pour un échange.' : '**Ajoutez des photos** de l’article et décrivez le problème : 2 à 3 photos pour un remboursement, au moins une pour un échange.', x),
      on ? '**Remboursement** : le vendeur examine vos photos et notre équipe valide ; s’il refuse, notre équipe réexamine la demande. **Échange** : Choose’Tounsi et la boutique confirment, puis la boutique prépare le nouvel article.' : '**Le vendeur examine vos photos** et accepte la demande ; notre équipe la valide. S’il refuse, notre équipe réexamine votre demande.',
      on ? '**Le livreur** récupère l’article ; pour un échange, il apporte le nouvel article et reprend l’ancien en même temps.' : '**Un livreur vient récupérer l’article** (ou apporte le nouvel article et reprend l’ancien, en cas d’échange).',
      '**Vous êtes remboursé en espèces par le livreur**, au moment où il récupère l’article. Le montant est calculé et affiché avant l’envoi de la demande, puis fixé avant l’enlèvement : c’est exactement la somme que le livreur vous remet.',
    ],
    after: [
      ...(on ? ['Si aucun article ne convient pour un échange, ou si votre choix n’est plus disponible, contactez-nous : nous cherchons une solution avec vous.'] : []),
      'Quand l’article arrive chez la boutique, elle le contrôle. S’il n’est pas conforme à ce que vous avez décrit, notre équipe examine les photos et décide au cas par cas. Si l’article vous est renvoyé, il est livré en paiement à la livraison : le livreur vous demande le remboursement déjà reçu plus les frais de livraison. Si vous refusez le colis, l’article retourne chez la boutique.',
      'Un même article ne peut pas être retourné deux fois. Le détail complet est sur la page « Échange et remboursement ».',
    ],
  }),
  en: (x, on) => ({
    id: 'reclamations', heading: '6. Exchanges, returns and refunds',
    body: [on ? '**Exchange:** another item from the same shop, at the same price or higher. **Refund** depending on the reason.' : '**Refund** depending on the reason. Exchanges are not available at the moment.'],
    items: [
      ...(on ? ['**Exchange**: you can choose any item in stock from the same shop, at the price you paid or higher. The item you exchange must be unused, in its original condition and packaging.', 'For an exchange you pay **the price difference and the exchange fee**, in cash to the delivery agent when they bring the new item. The total is shown before you confirm.'] : []),
      ...(on && x?.waive_fee_seller_fault ? ['**No exchange fee** if the item you received is wrong, defective or not as described.'] : []),
      '**Refund, the size doesn’t fit**: only if the exchange is impossible (item out of stock).',
      '**Refund, defective, damaged, wrong item or not as described**: possible, with no return fee for you.',
      '**Refund, I changed my mind**: possible if the item is new, unworn and still has its tags. The return fee is deducted from the refund; the exact amount is shown before you send the request.',
      '**No “changed my mind” returns** (hygiene and product nature): underwear and lingerie, swimwear, cosmetics and beauty, intimate hygiene, food, personalised items. For these, exchange or refund is only possible if the product is defective or not as described.',
    ],
    steps: [
      fill(!on ? '**Go to “My complaints”** within **{refund} hours of your parcel’s delivery** (real delivery date).' : x ? '**Use “Report a problem / Exchange”** on the item, or go to “My complaints”: within **{refund} hours** of your parcel’s delivery for a refund, within **{hours} hours** for an exchange (real delivery date).' : '**Use “Report a problem / Exchange”** on the item, or go to “My complaints”: within **{refund} hours** of delivery for a refund; for an exchange, while the button is shown.', x),
      on ? '**Choose the item concerned** and the reason; for an exchange, also choose the replacement.' : '**Choose the items concerned** and the reason.',
      fill(!on ? '**Add 2 to 3 photos** of the item and describe the problem.' : x ? '**Add photos** of the item and describe the problem: 2 to 3 photos for a refund, {min} to {max} for an exchange.' : '**Add photos** of the item and describe the problem: 2 to 3 photos for a refund, at least one for an exchange.', x),
      on ? '**Refund**: the seller reviews your photos and our team validates; if they refuse, our team looks at the request again. **Exchange**: Choose’Tounsi and the shop confirm, then the shop prepares the new item.' : '**The seller reviews your photos** and accepts the request; our team validates it. If they refuse, our team looks at your request again.',
      on ? '**The delivery agent** collects the item; for an exchange, they bring the new item and take the old one back at the same time.' : '**A courier collects the item** (or brings the new item and takes the old one back, for an exchange).',
      '**You are refunded in cash by the courier**, when they collect the item. The amount is calculated and shown before you send the request, then fixed before the pick-up: it is exactly the sum the courier hands you.',
    ],
    after: [
      ...(on ? ['If no item suits you for an exchange, or your choice is no longer available, contact us: we will find a solution with you.'] : []),
      'When the item reaches the shop, the shop checks it. If it is not as you described, our team reviews the photos and decides case by case. If the item is sent back to you, it is delivered cash on delivery: the courier asks for the refund you already received plus the delivery fee. If you refuse the parcel, the item goes back to the shop.',
      'The same item cannot be returned twice. The full details are on the “Exchange and refund” page.',
    ],
  }),
  ar: (x, on) => ({
    id: 'reclamations', heading: '6. الاستبدال والإرجاع والاسترجاع',
    body: [on ? '**التبديل:** منتج آخر من نفس المتجر، بنفس السعر أو أعلى. **استرجاع المبلغ** حسب السبب.' : '**استرجاع المبلغ** حسب السبب. التبديل غير متوفر حاليا.'],
    items: [
      ...(on ? ['**التبديل**: يمكنك اختيار أي منتج متوفر من نفس المتجر، بالسعر الذي دفعته أو أعلى. يجب أن يكون المنتج المراد تبديله غير مستعمل، في حالته وتغليفه الأصليين.', 'في التبديل تدفع **فرق السعر ومصاريف التبديل**، نقدا لعون التوصيل عندما يأتيك بالمنتج الجديد. يظهر المبلغ الجملي قبل التأكيد.'] : []),
      ...(on && x?.waive_fee_seller_fault ? ['**لا مصاريف تبديل** إذا كان المنتج الذي استلمته خاطئا أو معيبا أو غير مطابق للوصف.'] : []),
      '**استرجاع المبلغ، المقاس لا يناسبني**: فقط إذا تعذر التبديل (نفاد المخزون).',
      '**استرجاع المبلغ، منتج معيب أو متضرر أو خاطئ أو غير مطابق**: ممكن، دون مصاريف إرجاع عليك.',
      '**استرجاع المبلغ، غيرت رأيي**: ممكن إذا كان المنتج جديدا وغير مستعمل وبه بطاقاته. تخصم مصاريف الإرجاع من المبلغ المسترجع، ويعرض المبلغ الدقيق قبل إرسال الطلب.',
      '**لا إرجاع بسبب تغيير الرأي** (لأسباب النظافة وطبيعة المنتج): الملابس الداخلية، ملابس السباحة، مستحضرات التجميل، النظافة الحميمة، المواد الغذائية، المنتجات المخصصة. في هذه المنتجات لا يكون الاستبدال أو الاسترجاع ممكنًا إلا إذا كان المنتج معيبًا أو غير مطابق.',
    ],
    steps: [
      fill(!on ? '**ادخل إلى «شكاواي»** في أجل **{refund} ساعة بعد تسليم طردك** (تاريخ التسليم الفعلي).' : x ? '**استعمل «الإبلاغ عن مشكلة / تبديل»** على المنتج، أو ادخل إلى «شكاواي»: في أجل **{refund} ساعة** من تسليم طردك لاسترجاع المبلغ، و**{hours} ساعة** للتبديل (تاريخ التسليم الفعلي).' : '**استعمل «الإبلاغ عن مشكلة / تبديل»** على المنتج، أو ادخل إلى «شكاواي»: في أجل **{refund} ساعة** من التسليم لاسترجاع المبلغ؛ وللتبديل ما دام الزر ظاهرا.', x),
      on ? '**اختر المنتج المعني** والسبب؛ وفي التبديل اختر أيضا المنتج البديل.' : '**اختر المنتجات المعنية** والسبب.',
      fill(!on ? '**أضف من صورتين إلى 3 صور** للمنتج واشرح المشكلة.' : x ? '**أضف صورا** للمنتج واشرح المشكلة: من صورتين إلى 3 لاسترجاع المبلغ، ومن {min} إلى {max} للتبديل.' : '**أضف صورا** للمنتج واشرح المشكلة: من صورتين إلى 3 لاسترجاع المبلغ، وصورة على الأقل للتبديل.', x),
      on ? '**استرجاع المبلغ**: يراجع البائع صورك ويصادق فريقنا؛ وإذا رفض، يعيد فريقنا دراسة الطلب. **التبديل**: تؤكد Choose’Tounsi والمتجر طلبك، ثم يحضر المتجر المنتج الجديد.' : '**يراجع البائع صورك** ويقبل الطلب، ثم يصادق عليه فريقنا. إذا رفض، يعيد فريقنا دراسة طلبك.',
      on ? '**عون التوصيل** يستلم المنتج؛ وفي التبديل يأتيك بالمنتج الجديد ويأخذ القديم في نفس الوقت.' : '**يأتي عون توصيل لاستلام المنتج** (أو يحضر المنتج الجديد ويستلم القديم في حالة الاستبدال).',
      '**تسترجع أموالك نقدًا من عون التوصيل** عند استلامه للمنتج. يُحسب المبلغ ويُعرض قبل إرسال الطلب، ثم يُحدَّد قبل الاستلام: هو بالضبط المبلغ الذي يسلّمه لك عون التوصيل.',
    ],
    after: [
      ...(on ? ['إذا لم يناسبك أي منتج للتبديل، أو لم يعد اختيارك متوفرا، اتصل بنا لنجد معك حلا.'] : []),
      'عند وصول المنتج إلى المتجر، يفحصه المتجر. إن لم يكن مطابقًا لما وصفته، يراجع فريقنا الصور ويقرر حالة بحالة. وإذا أُعيد المنتج إليك، يُسلَّم مقابل الدفع نقدًا عند الاستلام: يطلب منك عون التوصيل المبلغ الذي استرجعته مسبقًا مضافًا إليه تكلفة التوصيل. وإذا رفضت الطرد، يعود المنتج إلى المتجر.',
      'لا يمكن إرجاع المنتج نفسه مرتين. التفاصيل الكاملة في صفحة «الاستبدال والاسترجاع».',
    ],
  }),
}

const DOCS: Record<Locale, LegalDoc> = { fr, en, ar }

export function terms(locale: Locale, exchange: ExchangeInfo | null): LegalDoc {
  const doc = DOCS[locale]
  const claims = CLAIMS[locale](exchange, exchange?.enabled !== false)
  return { ...doc, sections: doc.sections.map(s => (s.id === 'reclamations' ? claims : s)) }
}

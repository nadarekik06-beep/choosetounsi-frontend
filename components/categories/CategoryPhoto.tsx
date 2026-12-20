'use client'

import { useState } from 'react'
import Image from 'next/image'
import CatIcon from '@/app/components/layout/CategoryIcon'

/** Square category photo (from the backend resolver); tinted line icon when there is none or it fails to load. */
export default function CategoryPhoto({ src, slug, name, sizes, iconSize = 30, rounded = '16px' }: {
  src: string | null; slug: string; name: string; sizes: string; iconSize?: number; rounded?: string
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const ok = !!src && failed !== src
  return (
    <span className="cg-photo" style={{ borderRadius: rounded }}>
      {ok ? (
        <Image src={src!} alt="" fill sizes={sizes} unoptimized className="cg-photo__img" onError={() => setFailed(src)} />
      ) : (
        <span className="cg-photo__icon"><CatIcon slug={slug} name={name} size={iconSize} /></span>
      )}
    </span>
  )
}

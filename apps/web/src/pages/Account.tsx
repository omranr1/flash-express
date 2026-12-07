import { useState } from 'react'
import { ChevronLeft, FileText, LogOut, MessageCircle, Phone } from 'lucide-react'
import { formatLibyanPhone, normalizeLibyanPhone } from '@flash/shared'
import { Card, Dialog, PageHeader } from '@flash/ui'
import { api, keys, queryClient, useConfig, useMe } from '../api'

export function Account() {
  const { data: me } = useMe()
  const { data: config } = useConfig()
  const [showTerms, setShowTerms] = useState(false)

  const logout = async () => {
    await api.post('/auth/logout').catch(() => undefined)
    queryClient.clear()
    queryClient.setQueryData(keys.me, null)
  }

  const support = config?.supportPhone ? normalizeLibyanPhone(config.supportPhone) : null

  return (
    <div className="space-y-6">
      <PageHeader title="حسابي" />
      <Card className="flex items-center gap-4 p-5">
        <span className="grid size-14 place-items-center rounded-full bg-brand text-xl font-bold">{me?.name.trim().charAt(0)}</span>
        <div>
          <p className="text-lg font-semibold">{me?.name}</p>
          <p className="ltr text-muted">{me && formatLibyanPhone(me.phone)}</p>
        </div>
      </Card>

      <Card as="div" className="divide-y divide-line">
        {support && (
          <>
            <a href={`https://wa.me/${support.replace('+', '')}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-5 py-4 hover:bg-wash/60">
              <MessageCircle className="size-5" />
              <span className="flex-1">تواصل معنا على واتساب</span>
              <ChevronLeft className="size-4 text-subtle" />
            </a>
            <a href={`tel:${support}`} className="flex items-center gap-3 px-5 py-4 hover:bg-wash/60">
              <Phone className="size-5" />
              <span className="flex-1">اتصل بنا</span>
              <span className="ltr text-sm text-muted">{formatLibyanPhone(support)}</span>
            </a>
          </>
        )}
        <button type="button" onClick={() => setShowTerms(true)} className="flex w-full items-center gap-3 px-5 py-4 text-start hover:bg-wash/60">
          <FileText className="size-5" />
          <span className="flex-1">الشروط والأحكام</span>
          <ChevronLeft className="size-4 text-subtle" />
        </button>
        <button type="button" onClick={logout} className="flex w-full items-center gap-3 px-5 py-4 text-start text-danger hover:bg-danger-soft/60">
          <LogOut className="size-5" />
          <span className="flex-1">تسجيل الخروج</span>
        </button>
      </Card>

      <Dialog open={showTerms} onClose={() => setShowTerms(false)} title="الشروط والأحكام" size="lg">
        <p className="text-sm leading-7 whitespace-pre-line text-ink-2">{config?.terms}</p>
      </Dialog>
    </div>
  )
}
